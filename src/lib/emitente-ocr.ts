/**
 * Leitura do nome/endereço do emitente a partir da imagem do logo (OCR).
 *
 * Tenta, nesta ordem:
 * 1. TextDetector do navegador (Chrome/Android), quando existe.
 * 2. Tesseract.js carregado sob demanda, para ler o texto do logo.
 * Se nada for lido, devolve só o nome padrão e endereço vazio: a tela pede
 * para completar uma vez e guarda o vínculo. Nunca inventa endereço.
 */
export type EmitenteLido = { nome: string; endereco: string };

type TextoDetectado = { rawValue?: string };
type DetectorTexto = { detect: (imagem: ImageBitmap) => Promise<TextoDetectado[]> };
type TesseractGlobal = {
  recognize: (imagem: string, idioma: string) => Promise<{ data: { text: string } }>;
};

const limparLinhas = (textos: string[]) =>
  textos
    .flatMap((t) => t.split(/\r?\n/))
    .map((t) => t.replace(/\s+/g, " ").trim())
    .filter((t) => t.length >= 3 && /[A-Za-zÀ-ÿ]/.test(t));

const montarEmitente = (linhas: string[], nomePadrao: string): EmitenteLido => {
  if (linhas.length === 0) return { nome: nomePadrao.trim(), endereco: "" };
  const indiceEndereco = linhas.findIndex((l) =>
    /\b(rua|r\.|avenida|av\.|alameda|rodovia|estrada|cep|bairro|n[º°o]\.?)\b/i.test(l),
  );
  if (indiceEndereco > 0) {
    return {
      nome: linhas.slice(0, indiceEndereco).join(" "),
      endereco: linhas.slice(indiceEndereco).join(" — "),
    };
  }
  return { nome: linhas[0] || nomePadrao.trim(), endereco: linhas.slice(1).join(" — ") };
};

let tesseractPromise: Promise<TesseractGlobal | null> | null = null;
const carregarTesseract = (): Promise<TesseractGlobal | null> => {
  if (!tesseractPromise) {
    tesseractPromise = new Promise((resolve) => {
      const existente = (globalThis as { Tesseract?: TesseractGlobal }).Tesseract;
      if (existente) return resolve(existente);
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      script.onload = () =>
        resolve((globalThis as { Tesseract?: TesseractGlobal }).Tesseract ?? null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return tesseractPromise;
};

export async function lerEmitenteDoLogo(
  imagem: string,
  nomePadrao = "",
): Promise<EmitenteLido> {
  const padrao: EmitenteLido = { nome: nomePadrao.trim(), endereco: "" };
  if (!imagem) return padrao;
  try {
    const Detector = (globalThis as { TextDetector?: new () => DetectorTexto }).TextDetector;
    if (Detector) {
      const resposta = await fetch(imagem);
      if (resposta.ok) {
        const bitmap = await createImageBitmap(await resposta.blob());
        const detectados = await new Detector().detect(bitmap);
        const linhas = limparLinhas(detectados.map((d) => d.rawValue ?? ""));
        if (linhas.length > 0) return montarEmitente(linhas, nomePadrao);
      }
    }
  } catch {
    /* segue para o OCR abaixo */
  }
  try {
    const tesseract = await carregarTesseract();
    if (!tesseract) return padrao;
    const resultado = await tesseract.recognize(imagem, "por");
    const linhas = limparLinhas([resultado.data.text]);
    return linhas.length > 0 ? montarEmitente(linhas, nomePadrao) : padrao;
  } catch {
    return padrao;
  }
}
