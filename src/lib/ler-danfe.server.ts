/** Chamada server-only ao AI Gateway do Lovable para extrair campos de DANFE, orçamento e XML. */
import { normalizarRespostaDanfe, type DadosDanfe } from "./danfe";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODELO = "google/gemini-3.8-flash";
const TEMPO_LIMITE_MS = 50_000;

export type FormatoDocumento = "pdf" | "xml" | "imagem";
export type ResultadoGateway = { dados: DadosDanfe; resumo: string };

const INSTRUCOES = `Você é um especialista em extração e leitura de documentos (OCR e parsing estruturado). Analise o arquivo enviado aplicando a regra adequada ao formato dele e retorne apenas os dados encontrados, sem inventar ou presumir valores ausentes.

Regras por formato:
1. XML: não aplique OCR visual; faça o parse direto das tags, atributos e valores estruturados do XML, preservando a hierarquia e os nomes/códigos originais.
2. PDF (nativo ou escaneado): leia todas as páginas em ordem. Se houver texto selecionável e imagem/escaneamento, cruze ambos para não perder tabelas, rodapés ou blocos laterais.
3. PNG e JPEG: aplique leitura OCR de alta precisão considerando possíveis rotações, baixa resolução, compressão, carimbos ou fundos coloridos/escuros.

Diretrizes gerais de leitura:
- Preserve números, datas, valores monetários, unidades de medida, códigos, chaves, placas e identificadores exatamente como aparecem no documento (respeitando separadores decimais e de milhar do original).
- Se um campo estiver ilegível, rasurado, cortado ou ausente, use valor vazio "" e confiança 0 em vez de adivinhar.
- Em tabelas ou listas de itens, mantenha a correspondência exata entre cada linha, coluna, quantidade e valor.
- Ao final, inclua em "resumo" um texto curto indicando: (a) formato detectado, (b) nível de legibilidade e (c) campos que exigem conferência humana.

Formato de saída:
Retorne primeiro um JSON válido e limpo, sem texto antes ou depois, com exatamente estas chaves no nível raiz (todas com "valor" e "confianca" de 0 a 1, exceto "resumo" que é uma string):
{
  "tipoDocumento": {"valor": "NOTA", "confianca": 0.0},
  "faturadoPor": {"valor": "...", "confianca": 0.0},
  "numeroNota": {"valor": "...", "confianca": 0.0},
  "localEntrega": {"valor": "...", "confianca": 0.0},
  "quantidade": {"valor": "...", "confianca": 0.0},
  "pesoBruto": {"valor": "...", "confianca": 0.0},
  "codigoBarras": {"valor": "...", "confianca": 0.0},
  "resumo": "..."
}

Regras específicas dos campos de expediente:
- "tipoDocumento": use "NOTA" para QUALQUER DANFE/NF-e, mesmo que a chave ou o código de barras estejam ilegíveis — basta ver "DANFE", "NF-e", "Nota Fiscal Eletrônica", "CHAVE DE ACESSO", "IDENTIFICAÇÃO DO EMITENTE" ou a tag <infNFe>. Use "ORÇAMENTO" somente se o documento mostrar "Orçamento", "Proposta" ou "Pedido". Nunca classifique uma DANFE como orçamento só porque não leu a chave.
- "numeroNota": em DANFE/NF-e, o número da nota ao lado de "Nº"/"nNF" (ex.: "000002906" => "2906"; no XML, preserve os dígitos originais). Em orçamento, o número do orçamento. Nunca inclua série, prefixos ou o CNPJ.
- "faturadoPor": no bloco "Identificação do emitente", NUNCA use "DATA DE RECEBIMENTO", datas, endereço, telefone, CEP ou CNPJ. A razão social é o NOME DA EMPRESA, geralmente o texto que termina em LTDA/EIRELI/S.A./ME/EPP e que pode vir depois do endereço. No XML, use <emit><xNome>. Exemplo: bloco com "Rua Antonio de Andrade 72", "Fone (11) 3744-4731", "ACS Aluminio Ltda" => "ACS Aluminio Ltda". Transcreva a razão social completa; o sistema escolhe a primeira palavra.
- "localEntrega": em DANFE, use a razão social de "DESTINATÁRIO / REMETENTE" -> "NOME / RAZÃO SOCIAL"; o bloco "INFORMAÇÕES DO LOCAL DE ENTREGA" costuma estar vazio, então nunca use o emitente no lugar do destinatário. A fonte da DANFE separa letras dentro das palavras: junte os pedaços (ex.: "HRF COM ERCIO E FUNDICAO EM ALUM INIO LTDA" => "HRF COMERCIO E FUNDICAO EM ALUMINIO LTDA"). No XML, use <dest><xNome>. Ignore apenas código numérico no início (ex.: "00513 MR METAIS LTDA" => "MR METAIS LTDA"). Confira letras parecidas (M/H, O/Q, I/L, 0/O, 1/I). Transcreva a razão social completa; o sistema escolhe as duas primeiras palavras.
- "quantidade": em orçamento, "Qtde. de Volumes"; em DANFE, "Quantidade" do quadro "TRANSPORTADOR / VOLUMES TRANSPORTADOS" ou a soma de <qVol> no XML.
- "pesoBruto": em orçamento, "Peso Bruto Volume"; em DANFE, "PESO BRUTO" do quadro de volumes (nunca o peso líquido); no XML, a soma de <pesoB>. Copie o número como impresso, no formato brasileiro com vírgula decimal ("7.768,070" => "7.768,070"); no XML oficial o decimal vem com ponto ("469.660").
- "codigoBarras": somente a chave de acesso de 44 dígitos ou código de barras realmente visível; no XML, <chNFe> ou o Id de <infNFe>. Remova apenas espaços de formatação. Se não houver código, use valor vazio e confiança 0 — nunca invente uma chave para orçamento.`;

type RespostaGateway = {
  choices?: { message?: { content?: unknown } }[];
};

function extrairJson(texto: string): Record<string, unknown> {
  const limpo = texto.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const inicio = limpo.indexOf("{");
  const fim = limpo.lastIndexOf("}");
  if (inicio < 0 || fim <= inicio) throw new Error("A leitura não retornou um resultado válido.");
  return JSON.parse(limpo.slice(inicio, fim + 1)) as Record<string, unknown>;
}

function erroAmigavel(status: number, detalhes: string): Error {
  if (status === 429) return new Error("Muitas leituras ao mesmo tempo. Aguarde um momento e tente novamente.");
  if (status === 402) return new Error("Os créditos de IA do projeto acabaram. Avise o administrador.");
  if (status === 401 || status === 403) return new Error("A leitura do documento não está disponível. Vincule o AI Gateway no Lovable.");
  const resumo = detalhes.slice(0, 160);
  return new Error(resumo ? `Não foi possível ler o documento: ${resumo}` : "Não foi possível ler o documento. Tente novamente.");
}

/** Envia o texto e as imagens das páginas ao gateway; a chave do projeto nunca sai do servidor. */
export async function analisarDanfeComVisao(
  imagens: string[],
  texto = "",
  formato: FormatoDocumento = "imagem",
): Promise<ResultadoGateway> {
  const chave = process.env["LOVABLE_API_KEY"];
  if (!chave) throw new Error("A leitura de documentos não está configurada. Vincule o AI Gateway no Lovable.");

  const instrucaoFormato =
    formato === "xml"
      ? "Formato detectado: XML. Faça parse direto das tags e atributos abaixo; NÃO use OCR visual e NÃO invente campos ausentes.\n\n"
      : formato === "pdf"
        ? "Formato detectado: PDF. O texto selecionável de todas as páginas vem primeiro, em ordem; as imagens das páginas vêm logo depois. Cruze texto e imagem para não perder tabelas, rodapés ou blocos laterais.\n\n"
        : "Formato detectado: imagem. Aplique OCR de alta precisão, atenção a rotação, baixa resolução, carimbos e fundos escuros.\n\n";
  const partesUsuario: unknown[] = [
    {
      type: "text",
      text: texto.trim()
        ? `${instrucaoFormato}Conteúdo do arquivo:\n${texto.trim().slice(0, 50_000)}\n\nExtraia os campos conforme as instruções.`
        : `${instrucaoFormato}Extraia os campos conforme as instruções.`,
    },
    ...imagens.map((imagem) => ({ type: "image_url", image_url: { url: imagem, detail: "high" } })),
  ];

  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TEMPO_LIMITE_MS);
  try {
    const resposta = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${chave}`,
        "Lovable-API-Key": chave,
        "X-Lovable-AIG-SDK": "tanstack-ai",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELO,
        temperature: 0,
        messages: [
          { role: "system", content: INSTRUCOES },
          { role: "user", content: partesUsuario },
        ],
      }),
      signal: controlador.signal,
    });

    if (!resposta.ok) throw erroAmigavel(resposta.status, await resposta.text().catch(() => ""));

    const corpo = (await resposta.json()) as RespostaGateway;
    const conteudo = corpo.choices?.[0]?.message?.content;
    const textoResposta = Array.isArray(conteudo)
      ? conteudo.map((parte) => (typeof parte === "object" && parte && "text" in parte ? String(parte.text ?? "") : "")).join("")
      : typeof conteudo === "string"
        ? conteudo
        : "";
    if (!textoResposta.trim()) throw new Error("A leitura não retornou campos. Tente reprocessar o documento.");
    const objeto = extrairJson(textoResposta);
    const resumo = typeof objeto["resumo"] === "string" ? objeto["resumo"].trim() : "";
    return { dados: normalizarRespostaDanfe(objeto), resumo };
  } catch (erro) {
    if (erro instanceof Error && erro.name === "AbortError") throw new Error("A leitura demorou demais. Tente novamente com uma imagem menor.");
    throw erro;
  } finally {
    clearTimeout(temporizador);
  }
}
