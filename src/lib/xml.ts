/** Leitura direta de XML de NF-e (e de orçamentos simples), sem envio ao gateway. */
import { normalizarTexto, numeroBr, primeiraPalavra, primeirasPalavras, soDigitos, type DadosDanfe, type TipoDocumentoOcr } from "./danfe";

const TAMANHO_MAXIMO = 5 * 1024 * 1024;

function primeiroTexto(documento: Document, ...nomes: string[]): string {
  for (const nome of nomes) {
    const nos = Array.from(documento.getElementsByTagNameNS("*", nome));
    for (const no of nos) {
      const texto = no.textContent?.trim();
      if (texto) return texto;
    }
  }
  return "";
}

function textoDentro(documento: Document, nomePai: string, nomeFilho: string): string {
  for (const pai of Array.from(documento.getElementsByTagNameNS("*", nomePai))) {
    for (const filho of Array.from(pai.getElementsByTagNameNS("*", nomeFilho))) {
      const texto = filho.textContent?.trim();
      if (texto) return texto;
    }
  }
  return "";
}

function atributoDoPrimeiro(documento: Document, nomeElemento: string, nomeAtributo: string): string {
  for (const no of Array.from(documento.getElementsByTagNameNS("*", nomeElemento))) {
    for (const atributo of Array.from(no.attributes)) {
      if (atributo.localName === nomeAtributo) return atributo.value.trim();
    }
  }
  return "";
}

function somaNumeros(documento: Document, nome: string): number {
  let total = 0;
  for (const no of Array.from(documento.getElementsByTagNameNS("*", nome))) {
    const texto = (no.textContent ?? "").trim().replace(/[^\d.,]/g, "");
    if (!texto) continue;
    /** No XML oficial da NF-e o ponto é sempre decimal ("469.660"); a vírgula aparece só em XML feito à mão. */
    const valor = texto.includes(",")
      ? Number(texto.replace(/\./g, "").replace(",", "."))
      : Number(texto);
    if (Number.isFinite(valor)) total += valor;
  }
  return total;
}

const campoTexto = (valor: string) => ({ valor, confianca: valor ? 1 : 0 });
const campoNumero = (valor: number) => ({ valor, confianca: valor > 0 ? 1 : 0 });

/**
 * Converte o XML da NF-e nos mesmos campos da leitura por imagem.
 * Dados estruturados não passam pelo OCR: a chave, o número, o emitente e o
 * destinatário vêm das tags do XML, com a mesma normalização usada na visão.
 */
export function dadosDanfeDeXml(xml: string): DadosDanfe {
  const conteudo = String(xml ?? "").replace(/^\uFEFF/, "").trim();
  if (!conteudo) throw new Error("O arquivo XML está vazio.");
  if (conteudo.length > TAMANHO_MAXIMO) throw new Error("XML muito grande. Envie um XML de até 5 MB.");

  const documento = new DOMParser().parseFromString(conteudo, "application/xml");
  if (documento.getElementsByTagName("parsererror").length > 0) {
    throw new Error("O arquivo XML não é válido. Confira se é o XML da nota.");
  }

  const ehNfe = documento.getElementsByTagNameNS("*", "infNFe").length > 0;
  const chave = soDigitos(primeiroTexto(documento, "chNFe") || atributoDoPrimeiro(documento, "infNFe", "Id"));
  const numero = primeiroTexto(documento, "nNF", "numeroNota", "numeroOrcamento", "numero", "Número", "Numero");
  const emitente = textoDentro(documento, "emit", "xNome") || primeiroTexto(documento, "faturadoPor", "faturado_por");
  const destinatario = textoDentro(documento, "dest", "xNome")
    || primeiroTexto(documento, "localEntrega", "local_entrega", "Local de entrega", "razaoSocial", "Razao social", "cliente");
  const razaoSocial = destinatario || emitente;
  const quantidade = ehNfe ? somaNumeros(documento, "qVol") : numeroBr(primeiroTexto(documento, "qtdeVolumes", "quantidade", "qtde"));
  const peso = ehNfe ? somaNumeros(documento, "pesoB") : numeroBr(primeiroTexto(documento, "pesoBruto", "peso_bruto"));
  const tipo: TipoDocumentoOcr = ehNfe || chave.length === 44 ? "NOTA" : "ORÇAMENTO";

  const digitsNumero = numero.replace(/\D/g, "");
  /** A DANFE mostra "000002906", mas o Cadastro usa "2906". */
  const numeroNormalizado = /^\d+$/.test(digitsNumero) ? String(Number(digitsNumero)) : digitsNumero;
  const dados: DadosDanfe = {
    tipoDocumento: { valor: tipo, confianca: 1 },
    faturadoPor: campoTexto(primeiraPalavra(emitente)),
    numeroNota: campoTexto(numeroNormalizado),
    localEntrega: campoTexto(primeirasPalavras(razaoSocial, 2).join(" ")),
    quantidade: campoNumero(Number.isFinite(quantidade) ? quantidade : 0),
    pesoBruto: campoNumero(Number.isFinite(peso) ? peso : 0),
    /** Em orçamento não há chave oficial: não inventar uma a partir do XML. */
    codigoBarras: campoTexto(tipo === "NOTA" && chave.length === 44 ? chave : ""),
  };

  if (!normalizarTexto(dados.localEntrega.valor) && !normalizarTexto(dados.numeroNota.valor) && !dados.codigoBarras.valor) {
    throw new Error("Não encontrei número, emitente ou destinatário neste XML. Confira o arquivo ou informe os campos manualmente.");
  }
  return dados;
}
