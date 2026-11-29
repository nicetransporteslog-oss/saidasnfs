/** Helpers puros da leitura de DANFE: normalização, confiança e correspondência de local. */

export type CampoConfianca<T = string> = { valor: T; confianca: number };

/** Tipo de documento aceito pelo Cadastro; o OCR também usa estes valores. */
export type TipoDocumentoOcr = "NOTA" | "ORÇAMENTO";

export type DadosDanfe = {
  tipoDocumento: CampoConfianca<TipoDocumentoOcr>;
  faturadoPor: CampoConfianca<string>;
  numeroNota: CampoConfianca<string>;
  localEntrega: CampoConfianca<string>;
  quantidade: CampoConfianca<number>;
  pesoBruto: CampoConfianca<number>;
  codigoBarras: CampoConfianca<string>;
};

export type TipoCorrespondenciaLocal = "exata" | "aproximada" | "nova";
export type LocalSugerido = { valor: string; tipo: TipoCorrespondenciaLocal; sugestoes: string[] };

export type NotaDaDanfe = {
  tipoDocumento: TipoDocumentoOcr;
  nf: string;
  qtde: number;
  peso: number;
  local: string;
  faturadaPor: string;
  codigoBarras: string;
  correspondenciaLocal: TipoCorrespondenciaLocal;
  sugestoesLocal: string[];
  camposBaixaConfianca: (keyof DadosDanfe)[];
};

export const LIMIAR_BAIXA_CONFIANCA = 0.7;

export const normalizarTexto = (valor: unknown): string =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleUpperCase("pt-BR");

/** Palavras com letras, ignorando pontuação e prefixos numéricos (ex.: "00513 METAPERFIL SERVICOS"). */
export const primeirasPalavras = (valor: unknown, quantidade = 1): string[] =>
  String(valor ?? "").trim().split(/[\s,;:()[\]/\-–—]+/).filter((parte) => /\p{L}/u.test(parte)).slice(0, Math.max(1, quantidade));

/** Primeira palavra útil — usada em "Faturado por" e em valores novos de local. */
export const primeiraPalavra = (valor: unknown): string => primeirasPalavras(valor, 1)[0] ?? "";

export const soDigitos = (valor: unknown): string => String(valor ?? "").replace(/\D/g, "");

export const eChaveNfe = (valor: unknown): boolean => soDigitos(valor).length === 44;

export const chaveResumida = (valor: unknown): string => {
  const digitos = soDigitos(valor);
  return digitos.length > 12 ? `NF ${digitos.slice(-12)}` : digitos || "—";
};

/** Reconhece o tipo mesmo quando o modelo devolve "orçamento", "orcamento", "NF-e" etc. */
export function normalizarTipoDocumento(valor: unknown): TipoDocumentoOcr | "" {
  const texto = normalizarTexto(valor);
  if (!texto) return "";
  if (/ORCAMENTO|PROPOSTA|PEDIDO/.test(texto)) return "ORÇAMENTO";
  if (/DANFE|NFE|NOTA FISCAL|NOTA/.test(texto)) return "NOTA";
  return "";
}

/**
 * Sem código de barras o documento é orçamento; um cabeçalho de orçamento prevalece
 * mesmo que o modelo tenha lido uma chave por engano.
 */
export function detectarTipoDocumento(
  dados: Pick<DadosDanfe, "tipoDocumento" | "codigoBarras">,
  codigoLocal = "",
): TipoDocumentoOcr {
  const declarado = normalizarTipoDocumento(dados.tipoDocumento?.valor);
  if (declarado === "ORÇAMENTO") return "ORÇAMENTO";
  /**
   * Uma DANFE continua sendo nota mesmo que o código de barras não tenha sido
   * detectado; sem isso, um PDF de NF-e com chave ilegível vira orçamento.
   */
  if (declarado === "NOTA" && (dados.tipoDocumento?.confianca ?? 0) >= 0.5) return "NOTA";
  const codigo = soDigitos(codigoLocal) || soDigitos(dados.codigoBarras?.valor);
  return codigo.length >= 8 ? "NOTA" : "ORÇAMENTO";
}

/** Converte números brasileiros e Americanos para float: 7.768,07 -> 7768.07; 1.234 -> 1234. */
export function numeroBr(valor: unknown): number {
  const bruto = String(valor ?? "").trim();
  const texto = bruto.replace(/[^\d.,]/g, "");
  if (!/\d/.test(texto)) return 0;
  const virgula = texto.lastIndexOf(",");
  const ponto = texto.lastIndexOf(".");
  if (virgula > ponto) return Number(texto.replace(/\./g, "").replace(",", ".")) || 0;
  if (ponto > virgula) {
    const partes = texto.split(".");
    const decimais = partes[partes.length - 1] ?? "";
    if (partes.length > 2 || decimais.length === 3) return Number(texto.replace(/\./g, "")) || 0;
    return Number(texto) || 0;
  }
  return Number(texto.replace(/\./g, "")) || 0;
}

function distanciaLevenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(
        (atual[j - 1] ?? 0) + 1,
        (anterior[j] ?? 0) + 1,
        (anterior[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    anterior = atual;
  }
  return anterior[b.length] ?? 0;
}

/**
 * Compara as duas primeiras palavras do texto lido com as duas primeiras de cada opção.
 * Assim "00513 METAPERFIL SERVICOS..." encontra "METAPERFIL SERVICOS" na suspensa,
 * sem depender de acento, caixa ou do código numérico no início.
 */
export function sugerirLocal(texto: unknown, opcoes: string[] = []): LocalSugerido {
  const palavras = primeirasPalavras(texto, 2);
  const alvo = normalizarTexto(palavras.join(" "));
  if (!alvo) return { valor: "", tipo: "nova", sugestoes: [] };

  const chaveDaOpcao = (opcao: string) => normalizarTexto(primeirasPalavras(opcao, 2).join(" "));
  const exata = opcoes.find((opcao) => chaveDaOpcao(opcao) === alvo);
  if (exata) return { valor: exata, tipo: "exata", sugestoes: [exata] };

  /** A DANFE separa letras dentro das palavras ("COM ERCIO"); compara também sem espaços. */
  const compacto = (valor: string) => valor.replace(/\s+/g, "");
  const alvoCompacto = compacto(alvo);
  const primeiraAlvo = alvo.split(" ")[0] ?? alvo;
  const ordenadas = opcoes
    .map((opcao) => {
      const chave = chaveDaOpcao(opcao);
      const primeiraOpcao = chave.split(" ")[0] ?? chave;
      const chaveCompacta = compacto(chave);
      const distanciaCompacta = alvoCompacto.length >= 4
        ? distanciaLevenshtein(alvoCompacto, chaveCompacta.slice(0, alvoCompacto.length))
        : Number.MAX_SAFE_INTEGER;
      return {
        opcao,
        distancia: Math.min(
          distanciaLevenshtein(alvo, chave),
          distanciaLevenshtein(primeiraAlvo, primeiraOpcao) + 1,
          distanciaCompacta,
        ),
      };
    })
    .filter((x) => x.opcao.trim())
    .sort((a, b) => a.distancia - b.distancia || a.opcao.localeCompare(b.opcao, "pt-BR"));
  const limite = Math.max(2, Math.ceil(alvo.length / 3));
  const sugestoes = ordenadas.filter((x) => x.distancia <= limite).slice(0, 3).map((x) => x.opcao);
  return {
    valor: sugestoes[0] ?? palavras.join(" ").toLocaleUpperCase("pt-BR"),
    tipo: sugestoes.length ? "aproximada" : "nova",
    sugestoes,
  };
}

/**
 * Compara a razão social gravada na nota com o local escolhido na suspensa de
 * entrega. Usa as duas primeiras palavras, sem acento, caixa ou prefixo numérico,
 * para que "00513 METAPERFIL SERVIÇOS DE PINTURA LTDA" encontre "METAPERFIL SERVICOS".
 */
export function correspondeRazaoSocial(razaoSocial: unknown, localSuspensa: unknown): boolean {
  const chave = (valor: unknown) => normalizarTexto(primeirasPalavras(valor, 2).join(" "));
  const alvo = chave(localSuspensa);
  const origem = chave(razaoSocial);
  if (!alvo || !origem) return false;
  const compacto = (valor: string) => valor.replace(/\s+/g, "");
  const alvoCompacto = compacto(alvo);
  const origemCompacta = compacto(origem);
  return origem === alvo || origem.startsWith(alvo) || alvo.startsWith(origem)
    || origemCompacta.startsWith(alvoCompacto) || alvoCompacto.startsWith(origemCompacta);
}

const confiancaValidada = (valor: unknown, preenchido: boolean): number => {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return preenchido ? 0.5 : 0;
  return Math.min(1, Math.max(0, numero));
};

/** O prompt pode devolver "ilegível", "null" ou "-"; isso nunca deve virar dado preenchido. */
function textoOuVazio(valor: unknown): string {
  const texto = String(valor ?? "").trim();
  return /^(ileg[ií]vel|leg[ií]vel|null|n\/?a|-|--)$/i.test(texto) ? "" : texto;
}

function campoTexto(valor: unknown): CampoConfianca<string> {
  if (valor && typeof valor === "object") {
    const obj = valor as Record<string, unknown>;
    const texto = textoOuVazio(obj["valor"]);
    return { valor: texto, confianca: confiancaValidada(obj["confianca"], !!texto) };
  }
  const texto = textoOuVazio(valor);
  return { valor: texto, confianca: confiancaValidada(undefined, !!texto) };
}

function campoTipo(valor: unknown): CampoConfianca<TipoDocumentoOcr> {
  const campo = campoTexto(valor);
  const tipo = normalizarTipoDocumento(campo.valor);
  return { valor: tipo || "NOTA", confianca: tipo ? campo.confianca : 0 };
}

function campoNumero(valor: unknown): CampoConfianca<number> {
  if (valor && typeof valor === "object") {
    const obj = valor as Record<string, unknown>;
    const numero = numeroBr(obj["valor"]);
    return { valor: numero, confianca: confiancaValidada(obj["confianca"], numero > 0) };
  }
  const numero = numeroBr(valor);
  return { valor: numero, confianca: confiancaValidada(undefined, numero > 0) };
}

/** Aceita tanto as chaves em inglês do prompt quanto nomes em português, sem quebrar em JSON parcial. */
const obter = (obj: Record<string, unknown>, ...chaves: string[]): unknown => {
  for (const chave of chaves) if (obj[chave] !== undefined && obj[chave] !== null) return obj[chave];
  return undefined;
};

/** A DANFE imprime "000.002.906"; o Cadastro usa "2906". Mantém textos com letras como estão. */
function numeroDocumentoLimpo(campo: CampoConfianca<string>): CampoConfianca<string> {
  const valor = campo.valor.replace(/^\s*(?:n[º°o.]*|nf-?e?|or[çc]amento)\s*/i, "").trim();
  if (/^[\d.\s/-]+$/.test(valor) && /\d/.test(valor)) {
    const digitos = valor.replace(/\D/g, "");
    return { ...campo, valor: String(Number(digitos)) };
  }
  return { ...campo, valor };
}

/** Transforma a resposta do modelo em um objeto tipado, com confiança sempre entre 0 e 1. */
export function normalizarRespostaDanfe(resposta: unknown): DadosDanfe {
  const obj = resposta && typeof resposta === "object" ? (resposta as Record<string, unknown>) : {};
  const faturadoPor = campoTexto(obter(obj, "faturadoPor", "faturado_por", "Faturado por"));
  const localEntrega = campoTexto(obter(obj, "localEntrega", "local_entrega", "Local de entrega", "razaoSocial", "Razão social", "Razao social", "local", "Local"));
  return {
    tipoDocumento: campoTipo(obter(obj, "tipoDocumento", "tipo_documento", "tipo", "documento")),
    /** O texto vem do bloco do emitente; o Cadastro guarda somente a primeira palavra. */
    faturadoPor: { ...faturadoPor, valor: primeiraPalavra(faturadoPor.valor) },
    numeroNota: numeroDocumentoLimpo(campoTexto(obter(obj, "numeroNota", "numero_nota", "numeroOrcamento", "numero_orcamento", "Número da nota", "Numero da nota", "Número", "Numero", "numero"))),
    /** Para a suspensa, interessam apenas as duas primeiras palavras da razão social. */
    localEntrega: { ...localEntrega, valor: primeirasPalavras(localEntrega.valor, 2).join(" ") },
    quantidade: campoNumero(obter(obj, "quantidade", "qtdeVolumes", "qtde_volumes", "Quantidade", "Qtde. de Volumes", "Qtde de Volumes")),
    pesoBruto: campoNumero(obter(obj, "pesoBruto", "peso_bruto", "pesoBrutoVolume", "peso_bruto_volume", "Peso bruto", "Peso Bruto Volume")),
    codigoBarras: campoTexto(obter(obj, "codigoBarras", "codigo_barras", "Código de barras", "Codigo de barras")),
  };
}

export const eBaixaConfianca = (campo: CampoConfianca<unknown>): boolean => campo.confianca < LIMIAR_BAIXA_CONFIANCA;

export function camposBaixaConfianca(dados: DadosDanfe): (keyof DadosDanfe)[] {
  /** O tipo tem aviso próprio no leitor; ele não entra na lista de campos amarelos. */
  return (Object.keys(dados) as (keyof DadosDanfe)[]).filter((chave) => chave !== "tipoDocumento" && eBaixaConfianca(dados[chave]));
}

/** Converte os campos lidos nos valores usados pelo Cadastro, já com a sugestão de local aplicada. */
export function mapearDanfeParaNota(dados: DadosDanfe, opcoesLocal: string[] = []): NotaDaDanfe {
  const local = sugerirLocal(dados.localEntrega.valor, opcoesLocal);
  return {
    tipoDocumento: detectarTipoDocumento(dados),
    nf: dados.numeroNota.valor.trim(),
    qtde: dados.quantidade.valor,
    peso: dados.pesoBruto.valor,
    local: local.valor,
    /** Mesmo se o usuário digitar mais texto na revisão, o Cadastro guarda só a primeira palavra. */
    faturadaPor: normalizarTexto(primeiraPalavra(dados.faturadoPor.valor)),
    codigoBarras: soDigitos(dados.codigoBarras.valor),
    correspondenciaLocal: local.tipo,
    sugestoesLocal: local.sugestoes,
    camposBaixaConfianca: camposBaixaConfianca(dados),
  };
}

/** Recorte superior direito da DANFE, onde fica o código de barras/chave de acesso. */
export function regiaoCodigoBarras(largura: number, altura: number) {
  return {
    x: Math.floor(largura * 0.52),
    y: Math.floor(altura * 0.02),
    largura: Math.max(1, Math.floor(largura * 0.46)),
    altura: Math.max(1, Math.floor(altura * 0.42)),
  };
}
