/**
 * Leitura do nome/endereço do emitente a partir da imagem do logo.
 *
 * Usa a API TextDetector do navegador quando ela existe (Chrome/Android).
 * Sem ela, devolve só o nome padrão do logo e endereço vazio: a tela pede
 * para completar o endereço uma vez e guarda o vínculo para os próximos
 * certificados. Nunca inventa endereço.
 */
export type EmitenteLido = { nome: string; endereco: string };

type TextoDetectado = { rawValue?: string };
type DetectorTexto = { detect: (imagem: ImageBitmap) => Promise<TextoDetectado[]> };

const linhasUteis = (textos: string[]) =>
  textos
    .map((t) => t.replace(/\s+/g, " ").trim())
    .filter((t) => t.length >= 3);

export async function lerEmitenteDoLogo(
  imagem: string,
  nomePadrao = "",
): Promise<EmitenteLido> {
  const padrao: EmitenteLido = { nome: nomePadrao.trim(), endereco: "" };
  try {
    const Detector = (globalThis as { TextDetector?: new () => DetectorTexto }).TextDetector;
    if (!Detector || !imagem) return padrao;
    const resposta = await fetch(imagem);
    if (!resposta.ok) return padrao;
    const bitmap = await createImageBitmap(await resposta.blob());
    const detectados = await new Detector().detect(bitmap);
    const linhas = linhasUteis(detectados.map((d) => d.rawValue ?? ""));
    if (linhas.length === 0) return padrao;
    const nome = linhas[0] ?? padrao.nome;
    const endereco = linhas.slice(1).join(" — ");
    return { nome: nome || padrao.nome, endereco };
  } catch {
    return padrao;
  }
}
