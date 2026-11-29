/** Helpers puros da leitura de DANFE: normalização, confiança e correspondência de local. */

export type CampoConfianca<T = string> = { valor: T; confianca: number };

/** Tipo de documento aceito pelo Cadastro; o OCR também usa estes valores. */
export type TipoDocumentoOcr = "NOTA" | "ORÇAMENTO";

export type DadosDanfe = {
  tipoDocumento: CampoConfianca<TipoDocumentoOcr>;
  naturezaOperacao: CampoConfianca<string>;
  faturadoPor: CampoConfianca<string>;
  numeroNota: CampoConfianca<string>;
  numeroAdicional: CampoConfianca<string>;
  localEntrega: CampoConfianca<string>;
  localAdicional: CampoConfianca<string>;
  quantidade: CampoConfianca<number>;
  pesoBruto: CampoConfianca<number>;
  codigoBarras: CampoConfianca<string>;
};

export type TipoCorrespondenciaLocal = "exata" | "aproximada" | "nova";
export type LocalSugerido = { valor: string; tipo: TipoCorrespondenciaLocal; sugestoes: string[] };

export type NotaDaDanfe = {
  tipoDocumento: TipoDocumentoOcr;
  naturezaOperacao: string;
  nf: string;
  numeroBase: string;
  numeroAdicional: string;
  qtde: number;
  peso: number;
  local: string;
  localPrincipal: string;
  localAdicional: string;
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

  const primeiraAlvo = alvo.split(" ")[0] ?? alvo;
  const ordenadas = opcoes
    .map((opcao) => {
      const chave = chaveDaOpcao(opcao);
      const primeiraOpcao = chave.split(" ")[0] ?? chave;
      return {
        opcao,
        distancia: Math.min(
          distanciaLevenshtein(alvo, chave),
          distanciaLevenshtein(primeiraAlvo, primeiraOpcao) + 1,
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

/** Classifica a "Natureza da operação" da DANFE como venda, remessa ou indefinida. */
export const normalizarNaturezaOperacao = (valor: unknown): "VENDA" | "REMESSA" | "" => {
  const texto = normalizarTexto(valor);
  if (!texto) return "";
  if (/REMESSA/.test(texto)) return "REMESSA";
  if (/VENDA/.test(texto)) return "VENDA";
  return "";
};

export const eRemessa = (dados: Pick<DadosDanfe, "naturezaOperacao">): boolean =>
  normalizarNaturezaOperacao(dados.naturezaOperacao?.valor) === "REMESSA";

const semZeros = (valor: unknown): string => soDigitos(valor).replace(/^0+(?=\d)/, "");

/** Número final da nota: em remessa vira "número/número adicional" dos Dados adicionais. */
export function numeroNotaFinal(dados: Pick<DadosDanfe, "numeroNota" | "numeroAdicional" | "naturezaOperacao">): string {
  const base = semZeros(dados.numeroNota?.valor) || dados.numeroNota?.valor?.trim() || "";
  if (!eRemessa(dados)) return base;
  const adicional = semZeros(dados.numeroAdicional?.valor);
  if (!adicional) return base;
  return base ? `${base}/${adicional}` : adicional;
}

/** Local da suspensa cujo código numérico é igual ou parecido com o número lido nos Dados adicionais. */
export function sugerirLocalPorNumero(texto: unknown, opcoes: string[] = []): string {
  const alvo = semZeros(texto);
  if (alvo.length < 2) return "";
  const codigo = (opcao: string) => semZeros(opcao);
  const exata = opcoes.find((opcao) => codigo(opcao) === alvo);
  if (exata) return exata;
  const parecida = opcoes.find((opcao) => {
    const candidato = codigo(opcao);
    return candidato.length >= 2 && (candidato.startsWith(alvo) || alvo.startsWith(candidato));
  });
  return parecida ?? "";
}

export type LocaisFinais = {
  local: string;
  localPrincipal: string;
  localAdicional: string;
  localPorNumero: string;
  correspondencia: TipoCorrespondenciaLocal;
  sugestoes: string[];
};

/**
 * Em remessa, o local encontrado na suspensa vem primeiro e o texto extraído dos
 * Dados adicionais vem depois, separados por " / ".
 */
export function locaisFinais(dados: Pick<DadosDanfe, "localEntrega" | "localAdicional">, opcoesLocal: string[] = []): LocaisFinais {
  const principal = sugerirLocal(dados.localEntrega?.valor, opcoesLocal);
  const extraido = String(dados.localAdicional?.valor ?? "").trim();
  if (!extraido) {
    return {
      local: principal.valor,
      localPrincipal: principal.valor,
      localAdicional: "",
      localPorNumero: "",
      correspondencia: principal.tipo,
      sugestoes: principal.sugestoes,
    };
  }
  const porNumero = sugerirLocalPorNumero(extraido, opcoesLocal);
  const porNome = sugerirLocal(extraido, opcoesLocal);
  const primeiro = porNumero || (porNome.tipo === "nova" ? principal.valor : porNome.valor);
  const segundo = normalizarTexto(extraido);
  return {
    local: segundo ? `${primeiro} / ${segundo}` : principal.valor,
    localPrincipal: principal.valor,
    localAdicional: segundo,
    localPorNumero: porNumero,
    correspondencia: porNumero || porNome.tipo !== "nova" ? "aproximada" : "nova",
    sugestoes: [...new Set([...principal.sugestoes, ...(porNumero ? [porNumero] : []), ...porNome.sugestoes])],
  };
}

const confiancaValidada = (valor: unknown, preenchido: boolean): number => {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return preenchido ? 0.5 : 0;
  return Math.min(1, Math.max(0, numero));
};

function campoTexto(valor: unknown): CampoConfianca<string> {
  if (valor && typeof valor === "object") {
    const obj = valor as Record<string, unknown>;
    const texto = String(obj["valor"] ?? "").trim();
    return { valor: texto, confianca: confiancaValidada(obj["confianca"], !!texto) };
  }
  const texto = String(valor ?? "").trim();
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

/** Transforma a resposta do modelo em um objeto tipado, com confiança sempre entre 0 e 1. */
export function normalizarRespostaDanfe(resposta: unknown): DadosDanfe {
  const obj = resposta && typeof resposta === "object" ? (resposta as Record<string, unknown>) : {};
  const faturadoPor = campoTexto(obter(obj, "faturadoPor", "faturado_por", "Faturado por"));
  const localEntrega = campoTexto(obter(obj, "localEntrega", "local_entrega", "Local de entrega", "razaoSocial", "Razão social", "Razao social", "local", "Local"));
  return {
    tipoDocumento: campoTipo(obter(obj, "tipoDocumento", "tipo_documento", "tipo", "documento")),
    naturezaOperacao: campoTexto(obter(obj, "naturezaOperacao", "natureza_operacao", "Natureza da operação", "Natureza da operacao", "natureza")),
    /** O texto vem do bloco do emitente; o Cadastro guarda somente a primeira palavra. */
    faturadoPor: { ...faturadoPor, valor: primeiraPalavra(faturadoPor.valor) },
    numeroNota: campoTexto(obter(obj, "numeroNota", "numero_nota", "numeroOrcamento", "numero_orcamento", "Número da nota", "Numero da nota", "Número", "Numero", "numero")),
    numeroAdicional: campoTexto(obter(obj, "numeroAdicional", "numero_adicional", "Número adicional", "Numero adicional", "numeroRemessa", "numero_remessa")),
    /** Para a suspensa, interessam apenas as duas primeiras palavras da razão social. */
    localEntrega: { ...localEntrega, valor: primeirasPalavras(localEntrega.valor, 2).join(" ") },
    localAdicional: campoTexto(obter(obj, "localAdicional", "local_adicional", "Local adicional", "localDestino", "local_destino")),
    quantidade: campoNumero(obter(obj, "quantidade", "qtdeVolumes", "qtde_volumes", "Quantidade", "Qtde. de Volumes", "Qtde de Volumes")),
    pesoBruto: campoNumero(obter(obj, "pesoBruto", "peso_bruto", "pesoBrutoVolume", "peso_bruto_volume", "Peso bruto", "Peso Bruto Volume")),
    codigoBarras: campoTexto(obter(obj, "codigoBarras", "codigo_barras", "Código de barras", "Codigo de barras")),
  };
}

export const eBaixaConfianca = (campo: CampoConfianca<unknown>): boolean => campo.confianca < LIMIAR_BAIXA_CONFIANCA;

export function camposBaixaConfianca(dados: DadosDanfe): (keyof DadosDanfe)[] {
  /** O tipo tem aviso próprio no leitor; ele não entra na lista de campos amarelos. */
  const semAvisoProprio: (keyof DadosDanfe)[] = ["tipoDocumento", "naturezaOperacao", "numeroAdicional", "localAdicional"];
  return (Object.keys(dados) as (keyof DadosDanfe)[]).filter((chave) => !semAvisoProprio.includes(chave) && eBaixaConfianca(dados[chave]));
}

/** Converte os campos lidos nos valores usados pelo Cadastro, já com a sugestão de local aplicada. */
export function mapearDanfeParaNota(dados: DadosDanfe, opcoesLocal: string[] = []): NotaDaDanfe {
  const local = locaisFinais(dados, opcoesLocal);
  const natureza = normalizarNaturezaOperacao(dados.naturezaOperacao?.valor);
  const numeroBase = semZeros(dados.numeroNota?.valor) || dados.numeroNota?.valor?.trim() || "";
  return {
    tipoDocumento: detectarTipoDocumento(dados),
    naturezaOperacao: natureza,
    nf: numeroNotaFinal(dados),
    numeroBase,
    numeroAdicional: semZeros(dados.numeroAdicional?.valor),
    qtde: dados.quantidade.valor,
    peso: dados.pesoBruto.valor,
    local: local.local,
    localPrincipal: local.localPrincipal,
    localAdicional: local.localAdicional,
    /** Mesmo se o usuário digitar mais texto na revisão, o Cadastro guarda só a primeira palavra. */
    faturadaPor: normalizarTexto(primeiraPalavra(dados.faturadoPor.valor)),
    codigoBarras: soDigitos(dados.codigoBarras.valor),
    correspondenciaLocal: local.correspondencia,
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
