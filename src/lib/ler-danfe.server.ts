/** Chamada server-only ao AI Gateway do Lovable para extrair campos de DANFE ou orçamento. */
import { normalizarRespostaDanfe, type DadosDanfe } from "./danfe";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODELO = "google/gemini-3.8-flash";
const TEMPO_LIMITE_MS = 50_000;

const INSTRUCOES = `Você lê documentos de expediente brasileiros e identifica se são DANFE (NF-e) ou ORÇAMENTO. Leia a imagem e devolva SOMENTE um objeto JSON válido, sem texto antes ou depois.
Use exatamente estas chaves, todas com "valor" (string) e "confianca" (número de 0 a 1):
{
  "tipoDocumento": {"valor": "NOTA ou ORÇAMENTO", "confianca": 0.0},
  "naturezaOperacao": {"valor": "...", "confianca": 0.0},
  "faturadoPor": {"valor": "...", "confianca": 0.0},
  "numeroNota": {"valor": "...", "confianca": 0.0},
  "numeroAdicional": {"valor": "...", "confianca": 0.0},
  "localEntrega": {"valor": "...", "confianca": 0.0},
  "localAdicional": {"valor": "...", "confianca": 0.0},
  "quantidade": {"valor": "...", "confianca": 0.0},
  "pesoBruto": {"valor": "...", "confianca": 0.0},
  "codigoBarras": {"valor": "...", "confianca": 0.0}
}
Regras gerais:
- "tipoDocumento": use "ORÇAMENTO" se o cabeçalho mostrar "Orçamento", "Orçamento 5", "Número 5", "Qtde. de Volumes" ou "Peso Bruto Volume"; use "NOTA" para DANFE/NF-e com chave de acesso ou código de barras.
- "numeroNota": em DANFE, somente o número da NF; em orçamento, o número do orçamento (ex.: "Orçamento 5" => "5"), sem prefixos.
- "faturadoPor": leia a primeira linha de texto logo abaixo de "Identificação do emitente" (ou "Emitente"); ignore CNPJ, endereço e rótulos. Devolva somente a PRIMEIRA PALAVRA dessa linha (ex.: "METAPERFIL SERVICOS LTDA" => "METAPERFIL"). Se houver o rótulo explícito "Faturado por:", use a primeira palavra após ele. Em orçamento, aplique a mesma regra ao bloco do emitente.
- "naturezaOperacao": transcreva o campo "Natureza da operação" da DANFE. Se contiver "REMESSA" devolva "REMESSA"; se contiver "VENDA" devolva "VENDA"; em orçamento use valor vazio.
- "localEntrega": use a mesma linha da razão social do emitente/local de entrega, ignore código numérico no início e devolva somente as DUAS PRIMEIRAS PALAVRAS (ex.: "00513 METAPERFIL SERVICOS DE PINTURA LTDA" => "METAPERFIL SERVICOS"). Não transcreva o restante.
- "numeroAdicional": no bloco "Dados adicionais" no fim da nota, extraia o número que aparece após "Remessa", "Pedido", "Número" ou "Nr.". Somente dígitos. Se não houver, use valor vazio e confiança 0.
- "localAdicional": no mesmo bloco "Dados adicionais" no fim da nota, extraia o local citado. Se houver código numérico na frente, transcreva o código e as DUAS PRIMEIRAS PALAVRAS (ex.: "00513 METAPERFIL SERVICOS LTDA"). Se não houver, valor vazio.
- "quantidade": em orçamento, o valor de "Qtde. de Volumes"; em DANFE, "Quant."/quantidade de volumes.
- "pesoBruto": em orçamento, o valor de "Peso Bruto Volume"; em DANFE, o peso bruto. Converta para número com ponto decimal: "7.768,07" => "7768.07" e "469,660" => "469.660" (ou "469.66").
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

/** Envia a imagem em base64 ao gateway; a chave do projeto nunca sai do servidor. */
export async function analisarDanfeComVisao(imagem: string): Promise<DadosDanfe> {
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
              { type: "text", text: "Identifique o tipo e extraia os campos deste documento conforme as instruções." },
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
