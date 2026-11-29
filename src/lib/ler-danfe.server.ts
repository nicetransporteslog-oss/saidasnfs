/** Chamada server-only ao AI Gateway do Lovable para extrair campos de DANFE ou orçamento. */
import { normalizarRespostaDanfe, type DadosDanfe } from "./danfe";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODELO = "google/gemini-3.8-flash";
const TEMPO_LIMITE_MS = 50_000;

const INSTRUCOES = `Você lê documentos de expediente brasileiros e identifica se são DANFE (NF-e) ou ORÇAMENTO. Leia a imagem e devolva SOMENTE um objeto JSON válido, sem texto antes ou depois.
Use exatamente estas chaves, todas com "valor" (string) e "confianca" (número de 0 a 1):
{
  "tipoDocumento": {"valor": "NOTA ou ORÇAMENTO", "confianca": 0.0},
  "faturadoPor": {"valor": "...", "confianca": 0.0},
  "numeroNota": {"valor": "...", "confianca": 0.0},
  "localEntrega": {"valor": "...", "confianca": 0.0},
  "quantidade": {"valor": "...", "confianca": 0.0},
  "pesoBruto": {"valor": "...", "confianca": 0.0},
  "codigoBarras": {"valor": "...", "confianca": 0.0}
}
Regras gerais:
- "tipoDocumento": use "NOTA" para QUALQUER DANFE/NF-e, mesmo que a chave de acesso ou o código de barras estejam ilegíveis — basta ver "DANFE", "NF-e", "Nota Fiscal Eletrônica", "CHAVE DE ACESSO" ou "IDENTIFICAÇÃO DO EMITENTE". Use "ORÇAMENTO" somente se o cabeçalho mostrar "Orçamento", "Orçamento 5", "Proposta" ou "Pedido". Nunca classifique uma DANFE como orçamento só porque não leu a chave.
- "numeroNota": em DANFE, somente o número da NF (ao lado de "Nº", ex.: "000.002.906"), nunca a série; em orçamento, o número do orçamento (ex.: "Orçamento 5" => "5"), sem prefixos.
- "faturadoPor": no bloco "Identificação do emitente", NUNCA use "DATA DE RECEBIMENTO", datas, endereço, telefone, CEP, CNPJ ou rótulos. A razão social é o NOME DA EMPRESA desse bloco, geralmente o texto que termina em LTDA/EIRELI/S.A./ME/EPP e que pode vir DEPOIS do endereço. Transcreva a razão social completa, sem cortar. Exemplo: bloco com "Rua Antonio de Andrade 72 Sala", "303 I Ceramica", "Fone (11) 3744-4731", "Sao Caetano do Sul / SP CEP 09540240", "ACS Aluminio Ltda" => "ACS Aluminio Ltda". Se houver o rótulo explícito "Faturado por:", use o texto depois dele. Em orçamento, aplique a mesma regra ao bloco do emitente. O sistema escolhe a primeira palavra.
- "localEntrega": em DANFE, use a razão social de "DESTINATÁRIO / REMETENTE" -> "NOME / RAZÃO SOCIAL". O bloco "INFORMAÇÕES DO LOCAL DE ENTREGA" costuma estar vazio (aparecem só "()", "-", "."); se estiver vazio, NUNCA use o emitente: use o destinatário. A fonte da DANFE separa letras dentro das palavras: junte os pedaços (ex.: "HRF COM ERCIO E FUNDICAO EM ALUM INIO LTDA" => "HRF COMERCIO E FUNDICAO EM ALUMINIO LTDA"). Transcreva a razão social completa, sem cortar, sem abreviar e sem trocar letras parecidas (M/H, O/Q, I/L, 0/O, 1/I). Ignore apenas código numérico no início (ex.: "00513 MR METAIS LTDA" => "MR METAIS LTDA"). O sistema escolhe as duas primeiras palavras; devolver o nome inteiro evita erro de leitura.
- "quantidade": em orçamento, o valor de "Qtde. de Volumes"; em DANFE, "Quant."/quantidade de volumes.
- "pesoBruto": em orçamento, o valor de "Peso Bruto Volume"; em DANFE, o campo "PESO BRUTO" do quadro "TRANSPORTADOR / VOLUMES TRANSPORTADOS" (nunca o peso líquido). Copie o número EXATAMENTE como impresso, no formato brasileiro, com vírgula decimal: "7.768,070" => "7.768,070"; "469,660" => "469,660". Não converta para ponto decimal.
- "codigoBarras": somente chave de acesso de 44 dígitos ou código de barras realmente visível; dígitos sem espaços. Se não houver código, use valor vazio e confiança 0 — nunca invente uma chave para um orçamento.
- Se um campo não estiver legível, use valor vazio e confiança 0. Nunca invente dados.`;

type RespostaGateway = {
  choices?: { message?: { content?: unknown } }[];
};

function extrairJson(texto: string): unknown {
  const limpo = texto.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const inicio = limpo.indexOf("{");
  const fim = limpo.lastIndexOf("}");
  if (inicio < 0 || fim <= inicio) throw new Error("A leitura não retornou um resultado válido.");
  return JSON.parse(limpo.slice(inicio, fim + 1)) as unknown;
}

function erroAmigavel(status: number, detalhes: string): Error {
  if (status === 429) return new Error("Muitas leituras ao mesmo tempo. Aguarde um momento e tente novamente.");
  if (status === 402) return new Error("Os créditos de IA do projeto acabaram. Avise o administrador.");
  if (status === 401 || status === 403) return new Error("A leitura do documento não está disponível. Vincule o AI Gateway no Lovable.");
  const resumo = detalhes.slice(0, 160);
  return new Error(resumo ? `Não foi possível ler o documento: ${resumo}` : "Não foi possível ler o documento. Tente novamente.");
}

/** Envia a imagem e, quando houver, o texto interno do PDF ao gateway; a chave nunca sai do servidor. */
export async function analisarDanfeComVisao(imagem: string, textoPdf = ""): Promise<DadosDanfe> {
  const chave = process.env["LOVABLE_API_KEY"];
  if (!chave) throw new Error("A leitura de documentos não está configurada. Vincule o AI Gateway no Lovable.");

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
          {
            role: "user",
            content: [
              {
                type: "text",
                text: textoPdf.trim()
                  ? `Texto extraído diretamente do PDF (fonte confiável, use-o como base e confira na imagem):\n${textoPdf.trim().slice(0, 50_000)}\n\nExtraia os campos conforme as instruções.`
                  : "Identifique o tipo e extraia os campos deste documento conforme as instruções.",
              },
              { type: "image_url", image_url: { url: imagem, detail: "high" } },
            ],
          },
        ],
      }),
      signal: controlador.signal,
    });

    if (!resposta.ok) throw erroAmigavel(resposta.status, await resposta.text().catch(() => ""));

    const corpo = (await resposta.json()) as RespostaGateway;
    const conteudo = corpo.choices?.[0]?.message?.content;
    const texto = Array.isArray(conteudo)
      ? conteudo.map((parte) => (typeof parte === "object" && parte && "text" in parte ? String(parte.text ?? "") : "")).join("")
      : typeof conteudo === "string"
        ? conteudo
        : "";
    if (!texto.trim()) throw new Error("A leitura não retornou campos. Tente reprocessar a imagem.");
    return normalizarRespostaDanfe(extrairJson(texto));
  } catch (erro) {
    if (erro instanceof Error && erro.name === "AbortError") throw new Error("A leitura demorou demais. Tente novamente com uma imagem menor.");
    throw erro;
  } finally {
    clearTimeout(temporizador);
  }
}
