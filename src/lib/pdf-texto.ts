/** Extração determinística dos campos da DANFE a partir do texto interno do PDF. */
import { numeroBr, primeirasPalavras, soDigitos, type DadosDanfe, type TipoDocumentoOcr } from "./danfe";

const campoTexto = (valor: string) => ({ valor, confianca: valor ? 1 : 0 });
const campoNumero = (valor: number) => ({ valor, confianca: valor > 0 ? 1 : 0 });

const vazio = (): DadosDanfe => ({
  tipoDocumento: { valor: "NOTA", confianca: 0 },
  faturadoPor: campoTexto(""),
  numeroNota: campoTexto(""),
  localEntrega: campoTexto(""),
  quantidade: campoNumero(0),
  pesoBruto: campoNumero(0),
  codigoBarras: campoTexto(""),
});

/**
 * O texto do pdf.js é contínuo (sem quebras de linha confiáveis). Localizamos o
 * sufixo da razão social e voltamos pelas palavras até o primeiro código/número.
 */
function razaoSocialEm(trecho: string): string {
  const sufixos = /\b(LTDA|EIRELI|ME|EPP|S\.?A\.?)\b\.?/gi;
  let ultimo: RegExpExecArray | null = null;
  for (const achado of trecho.matchAll(sufixos)) ultimo = achado;
  if (!ultimo || ultimo.index === undefined) return "";

  const sufixo = ultimo[0] ?? "";
  const tokens = trecho.slice(0, ultimo.index).trim().split(/\s+/);
  const palavras: string[] = [];
  for (let indice = tokens.length - 1; indice >= 0; indice--) {
    const token = tokens[indice] ?? "";
    if (!/^\p{L}[\p{L}.&'-]*$/u.test(token)) break;
    palavras.unshift(token);
    if (palavras.length >= 6) break;
  }
  const nome = `${palavras.join(" ")} ${sufixo}`.replace(/\s+/g, " ").trim();
  return /[\p{L}]{2}/u.test(nome) ? nome : "";
}

/**
 * O texto interno da DANFE é mais confiável que o OCR da imagem. Esta leitura
 * determina os campos diretamente dos rótulos impressos, sem depender do gateway.
 */
export function dadosDanfeDeTextoPdf(textoBruto: string): DadosDanfe {
  const texto = String(textoBruto ?? "").replace(/\s+/g, " ").trim();
  if (!texto) return vazio();

  const chave = soDigitos(/\b\d{44}\b/.exec(texto)?.[0] ?? /\b(?:\d{4}\s+){10}\d{4}\b/.exec(texto)?.[0] ?? "");
  const numero = /(?:No\.?|N[ºo])\s*0*(\d+)\b/i.exec(texto)?.[1] ?? "";
  const ehDanfe = chave.length === 44 || /\bDANFE\b|\bNF-e\b|\bNOTA FISCAL ELETRÔNICA\b|\bIDENTIFICAÇÃO DO EMITENTE\b/i.test(texto);
  if (!ehDanfe) return { ...vazio(), tipoDocumento: { valor: "ORÇAMENTO", confianca: 0 } };

  const blocoEmitente = texto.split(/Identificação do emitente/i)[1]?.split(/CHAVE DE ACESSO/i)[0] ?? texto.split(/CHAVE DE ACESSO/i)[0] ?? texto;
  const emitente = razaoSocialEm(blocoEmitente);
  const depoisDaChave = texto.split(/\bCHAVE DE ACESSO\b/i)[1] ?? texto;
  const antesDoDestinatario = depoisDaChave.split(/DESTINATÁRIO\s*\/\s*REMETENTE/i)[0] ?? "";
  const depoisDoDestinatario = depoisDaChave.split(/DESTINATÁRIO\s*\/\s*REMETENTE/i)[1] ?? "";
  const destinatario =
    razaoSocialEm(antesDoDestinatario) ||
    razaoSocialEm(depoisDoDestinatario.split(/ENDEREÇO|CALCULO DO IMPOSTO/i)[0] ?? "");

  const trechoVolumes = texto.split(/PESO BRUTO/i)[1]?.split(/DADOS DO PRODUTO/i)[0] ?? "";
  const pesoBruto = numeroBr(/\d{1,3}(?:\.\d{3})*,\d{2}|\d+\.\d{2}/.exec(trechoVolumes)?.[0] ?? "");
  const quantidade = Number(/\b(\d+)\s+(?:A GRANEL|UN|KG|CX|PCTE)\b/i.exec(texto)?.[1] ?? 0);

  const tipo: TipoDocumentoOcr = "NOTA";
  return {
    tipoDocumento: { valor: tipo, confianca: 1 },
    faturadoPor: campoTexto(primeirasPalavras(emitente, 1)[0] ?? ""),
    numeroNota: campoTexto(numero),
    localEntrega: campoTexto(primeirasPalavras(destinatario || emitente, 2).join(" ")),
    quantidade: campoNumero(quantidade),
    pesoBruto: campoNumero(pesoBruto),
    codigoBarras: campoTexto(chave),
  };
}
