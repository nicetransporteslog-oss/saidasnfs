/** Leitura direta de XML de NF-e (e de orçamentos simples), sem OCR e sem envio ao gateway. */
import { normalizarTexto, primeiraPalavra, primeirasPalavras, soDigitos, type DadosDanfe, type TipoDocumentoOcr } from "./danfe";

const TAMANHO_MAXIMO = 5 * 1024 * 1024;

/** Caixa, acentos e pontuação não podem impedir o reconhecimento de uma tag. */
function nomeSimples(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
}

const alvos = (nomes: string[]) => nomes.map(nomeSimples);
const elementos = (documento: Document) => Array.from(documento.getElementsByTagName("*"));
const textoDe = (elemento: Element) => elemento.textContent?.trim() ?? "";

/** Busca mantém a ordem dos nomes: o mais específico sempre vem primeiro. */
function primeiroTexto(documento: Document, ...nomes: string[]): string {
  const todos = elementos(documento);
  for (const nome of alvos(nomes)) {
    for (const elemento of todos) {
      if (nomeSimples(elemento.localName) === nome) {
        const texto = textoDe(elemento);
        if (texto) return texto;
      }
      for (const atributo of Array.from(elemento.attributes)) {
        if (nomeSimples(atributo.localName) === nome && atributo.value.trim()) return atributo.value.trim();
      }
    }
  }
  return "";
}

/** Lê dentro do bloco do emitente/destinatário; aceita texto filho ou atributo. */
function textoDentro(documento: Document, nomesPai: string[], nomesFilho: string[]): string {
  const filhos = alvos(nomesFilho);
  const todos = elementos(documento);
  /** A ordem dos pais importa: <entrega> é o local de entrega, <dest> é apenas o destinatário. */
  for (const nomePai of alvos(nomesPai)) {
    for (const pai of todos) {
      if (nomeSimples(pai.localName) !== nomePai) continue;
      for (const atributo of Array.from(pai.attributes)) {
        if (filhos.includes(nomeSimples(atributo.localName)) && atributo.value.trim()) return atributo.value.trim();
      }
      for (const filho of Array.from(pai.getElementsByTagName("*"))) {
        if (!filhos.includes(nomeSimples(filho.localName))) continue;
        const texto = textoDe(filho);
        if (texto) return texto;
        for (const atributo of Array.from(filho.attributes)) {
          if (filhos.includes(nomeSimples(atributo.localName)) && atributo.value.trim()) return atributo.value.trim();
        }
      }
    }
  }
  return "";
}

/** XMLs simplificados podem deixar o <xNome> do local solto, fora de <dest>/<entrega>. */
function xNomeForaDoEmitente(documento: Document): string {
  const excluidos = alvos(["emit", "emitente", "faturadoPor", "transporta", "autXML", "infRespTec"]);
  for (const elemento of elementos(documento)) {
    if (nomeSimples(elemento.localName) !== "xnome") continue;
    let pai: Element | null = elemento.parentElement;
    let dentroDoEmitente = false;
    while (pai) {
      if (excluidos.includes(nomeSimples(pai.localName))) {
        dentroDoEmitente = true;
        break;
      }
      pai = pai.parentElement;
    }
    if (dentroDoEmitente) continue;
    const texto = textoDe(elemento);
    if (texto) return texto;
  }
  return "";
}

/** A chave da NF-e pode vir no atributo Id de <infNFe> (NFe...) ou em <chNFe>. */
function atributoDe(documento: Document, nomeElemento: string, nomeAtributo: string): string {
  const elementoAlvo = nomeSimples(nomeElemento);
  const atributoAlvo = nomeSimples(nomeAtributo);
  for (const elemento of elementos(documento)) {
    if (nomeSimples(elemento.localName) !== elementoAlvo) continue;
    for (const atributo of Array.from(elemento.attributes)) {
      if (nomeSimples(atributo.localName) === atributoAlvo && atributo.value.trim()) return atributo.value.trim();
    }
  }
  return "";
}

/** Soma apenas o primeiro grupo de tags encontrado, para não contar duas vezes. */
function somaNumeros(documento: Document, ...nomes: string[]): number {
  const todos = elementos(documento);
  for (const nome of alvos(nomes)) {
    const encontrados = todos.filter((elemento) => nomeSimples(elemento.localName) === nome);
    const valores = encontrados.map(textoDe).filter(Boolean);
    /** XMLs customizados podem pôr o número em atributo em vez de texto. */
    if (!valores.length) {
      for (const elemento of todos) {
        for (const atributo of Array.from(elemento.attributes)) {
          if (nomeSimples(atributo.localName) === nome && atributo.value.trim()) valores.push(atributo.value.trim());
        }
      }
    }
    if (!valores.length) continue;
    let total = 0;
    for (const bruto of valores) {
      const texto = bruto.replace(/[^\d.,]/g, "");
      if (!texto) continue;
      /** No XML oficial da NF-e o ponto é decimal ("469.660"); a vírgula aparece só em XML feito à mão. */
      const valor = texto.includes(",") ? Number(texto.replace(/\./g, "").replace(",", ".")) : Number(texto);
      if (Number.isFinite(valor)) total += valor;
    }
    return total;
  }
  return 0;
}

const campoTexto = (valor: string) => ({ valor, confianca: valor ? 1 : 0 });
const campoNumero = (valor: number) => ({ valor, confianca: valor > 0 ? 1 : 0 });

/** A chave de acesso carrega o nNF nas posições 26-34, mesmo sem o corpo da nota. */
function numeroDaChave(chave: string): string {
  return chave.length === 44 ? chave.slice(25, 34) : "";
}

/** XML baixado do portal pode trazer só o protocolo (sem <infNFe>): não há emitente, volumes ou pesos nele. */
export function xmlSomenteProtocolo(xml: string): boolean {
  return !/<\s*(?:\w+:)?infNFe\b/i.test(String(xml ?? "")) && /<\s*(?:\w+:)?(?:protNFe|infProt)\b/i.test(String(xml ?? ""));
}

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

  const ehNfe = elementos(documento).some((elemento) => nomeSimples(elemento.localName) === "infnfe");
  const chave = soDigitos(
    primeiroTexto(documento, "chNFe", "chaveAcesso", "chave_de_acesso", "chave", "codigoBarras", "codigo_barras")
      || atributoDe(documento, "infNFe", "Id")
      || atributoDe(documento, "chNFe", "Id"),
  );
  const numero = primeiroTexto(documento, "nNF", "numeroNota", "numero_nota", "numeroOrcamento", "numero_orcamento", "numero", "Número", "Numero", "nroNota") || numeroDaChave(chave);
  const emitente = textoDentro(documento, ["emit", "emitente", "faturadoPor"], ["xNome", "razaoSocial", "nomeEmpresa", "nome", "faturadoPor"])
    || primeiroTexto(documento, "faturadoPor", "faturado_por", "emitente", "emitenteNome", "razaoSocialEmitente");
  const destinatario = textoDentro(documento, ["entrega", "localEntrega", "dest", "destinatario", "retirada", "cliente"], ["xNome", "razaoSocial", "nomeCliente", "localEntrega", "nome"])
    || primeiroTexto(documento, "localEntrega", "local_entrega", "Local de entrega", "destinatario", "cliente", "razaoSocial", "Razao social")
    || xNomeForaDoEmitente(documento);
  const razaoSocial = destinatario || emitente;
  /** Alguns sistemas escrevem "qV01" (zero e um) em vez de "qVol"; os dois são volumes. */
  const quantidade = somaNumeros(documento, "qVol", "qV01", "qtdeVolumes", "quantidadeVolumes", "quantidade", "qtde", "volumes");
  const peso = somaNumeros(documento, "pesoB", "pesoBruto", "peso_bruto", "peso");
  const tipo: TipoDocumentoOcr = ehNfe || chave.length === 44 ? "NOTA" : "ORÇAMENTO";

  const digitosNumero = numero.replace(/\D/g, "");
  /** A DANFE mostra "000002906", mas o Cadastro usa "2906". */
  const numeroNormalizado = /^\d+$/.test(digitosNumero) ? String(Number(digitosNumero)) : digitosNumero;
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
