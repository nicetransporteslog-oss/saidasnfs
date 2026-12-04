import { formatarPlaca } from "./placas";

/**
 * Endereços de entrega importados de CSV/manual.
 * Ficam no navegador (localStorage) para não depender de mudança no banco.
 */
export type EnderecoEntrega = {
  id: string;
  placa: string;
  local: string;
  endereco: string;
  cidade: string;
  uf: string;
  cliente: string;
  origem: "csv" | "manual";
  importadoEm: string;
};

export type ResultadoImportacao = {
  enderecos: EnderecoEntrega[];
  totalLinhas: number;
  ignoradas: number;
  duplicados: number;
};

export type SituacaoEndereco = "na-lista" | "aproximado" | "fora" | "sem-local" | "sem-endereco";

export type EnderecoComparado = {
  endereco: EnderecoEntrega;
  situacao: SituacaoEndereco;
};

export type ResumoEnderecos = {
  total: number;
  naLista: number;
  aproximado: number;
  fora: number;
  semLocal: number;
  /** Endereços que têm o nome do local, mas ainda não têm rua/endereço. */
  semEndereco: number;
  /** Locais da lista de entrega que não têm nenhum endereço importado. */
  locaisSemEndereco: number;
};

export type ComparacaoEnderecos = {
  itens: EnderecoComparado[];
  semEndereco: string[];
  resumo: ResumoEnderecos;
};

export type TrechoRota = {
  indice: number;
  inicio: number;
  fim: number;
  paradas: EnderecoEntrega[];
  url: string;
};

/** Placas pedidas para a roteirização, já no padrão do sistema (ABC-1D23). */
export const PLACAS_ROTEIRIZACAO: string[] = [...new Set([
  "BYY3J82", "DIP5A99", "TIZ9B37", "TKE4H18", "TLV3A89",
  "GDI0C87", "SUU-0I44", "GDY5H31", "FCV6G15", "HMT7D53",
  "GEN0F35", "ELO1A63", "FYQ-1G19", "STT5A83", "SWF5E05",
].map(formatarPlaca))];

export const CSV_CABECALHO = "placa;local;endereco;cidade;uf;cliente";

export function modeloCsv(): string {
  return [
    CSV_CABECALHO,
    "BYY-3J82;LOCAL DE ENTREGA;RUA EXEMPLO, 100;SAO PAULO;SP;CLIENTE EXEMPLO",
  ].join("\r\n");
}

const CHAVE_ENDERECOS = "nc-enderecos-v1";
const CHAVE_ORDEM_ROTAS = "nc-rotas-ordem-v1";

export const novoIdEndereco = () => {
  try {
    return crypto.randomUUID();
  } catch {
    return `end-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
};

/** Caixa alta, sem acentos e sem pontuação: base de toda comparação. */
export const normalizarChave = (valor: unknown) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleUpperCase("pt-BR")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

const textoLimpo = (valor: unknown) => String(valor ?? "").trim().replace(/\s+/g, " ");

const parecePlaca = (valor: string) => {
  const placa = formatarPlaca(valor);
  return /^[A-Z]{3}-\d{4,}$/.test(placa) || /^[A-Z]{3}-\d[A-Z0-9]\d{2}$/.test(placa);
};

type Campo = "placa" | "local" | "endereco" | "cidade" | "uf" | "cliente";

const CAMPOS: Campo[] = ["placa", "local", "endereco", "cidade", "uf", "cliente"];

const normalizarCabecalho = (valor: string) =>
  valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

const ALIASES: Record<Campo, string[]> = {
  placa: ["placa", "placa veiculo", "placa do veiculo", "veiculo", "caminhao", "carro", "frota"],
  local: ["local", "local de entrega", "local da entrega", "local entrega", "destino", "ponto", "ponto de entrega", "nome local", "local destino"],
  endereco: ["endereco", "endereco completo", "endereco de entrega", "rua", "logradouro", "localizacao"],
  cidade: ["cidade", "municipio"],
  uf: ["uf", "estado"],
  cliente: ["cliente", "razao social", "razao social cliente", "empresa", "nome", "nome fantasia"],
};

const aliasesNormalizados: Record<Campo, string[]> = CAMPOS.reduce((acc, campo) => {
  acc[campo] = ALIASES[campo].map(normalizarCabecalho);
  return acc;
}, {} as Record<Campo, string[]>);

/** Descobre o separador olhando a primeira linha com conteúdo. */
function detectarDelimitador(texto: string): string {
  const linha = texto.split(/\r?\n/).find((l) => l.trim()) ?? "";
  let melhor = ";";
  let maior = -1;
  for (const candidato of [";", "\t", ","]) {
    const total = linha.split(candidato).length - 1;
    if (total > maior) {
      maior = total;
      melhor = candidato;
    }
  }
  return melhor;
}

/** Lê CSV respeitando aspas, aspas escapadas ("") e quebras dentro do campo. */
function quebrarLinhas(texto: string, delimitador: string): string[][] {
  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let dentroDeAspas = false;

  for (let i = 0; i < texto.length; i += 1) {
    const caractere = texto[i];
    if (dentroDeAspas) {
      if (caractere === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i += 1;
        } else {
          dentroDeAspas = false;
        }
      } else {
        campo += caractere;
      }
      continue;
    }
    if (caractere === '"') {
      dentroDeAspas = true;
    } else if (caractere === delimitador) {
      linha.push(campo);
      campo = "";
    } else if (caractere === "\n") {
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else if (caractere !== "\r") {
      campo += caractere;
    }
  }
  if (campo.length || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas;
}

function mapearCabecalho(linha: string[]): Partial<Record<Campo, number>> | null {
  const mapa: Partial<Record<Campo, number>> = {};
  let reconhecidos = 0;
  linha.forEach((celula, indice) => {
    const cabecalho = normalizarCabecalho(celula);
    if (!cabecalho) return;
    for (const campo of CAMPOS) {
      if (mapa[campo] !== undefined) continue;
      if (aliasesNormalizados[campo].includes(cabecalho)) {
        mapa[campo] = indice;
        reconhecidos += 1;
        break;
      }
    }
  });
  if (!reconhecidos) return null;
  if (mapa.local === undefined && mapa.endereco === undefined && mapa.cliente === undefined) return null;
  return mapa;
}

function posicoesSemCabecalho(linha: string[]): Partial<Record<Campo, number>> {
  if (linha.length >= 6) return { placa: 0, local: 1, endereco: 2, cidade: 3, uf: 4, cliente: 5 };
  if (linha.length === 5) return { placa: 0, local: 1, endereco: 2, cidade: 3, uf: 4 };
  if (linha.length === 4) return { placa: 0, local: 1, endereco: 2, cidade: 3 };
  if (linha.length === 3) return { placa: 0, local: 1, endereco: 2 };
  if (linha.length === 2) {
    return parecePlaca(linha[0] ?? "") ? { placa: 0, endereco: 1 } : { local: 0, endereco: 1 };
  }
  return { local: 0 };
}

const valorDaColuna = (linha: string[], posicao: number | undefined) =>
  posicao === undefined ? "" : textoLimpo(linha[posicao]);

/** Chave usada para não importar o mesmo endereço duas vezes. */
export function chaveEndereco(endereco: Pick<EnderecoEntrega, "placa" | "local" | "endereco" | "cidade" | "uf">): string {
  return [
    formatarPlaca(endereco.placa),
    normalizarChave(endereco.local),
    normalizarChave(endereco.endereco),
    normalizarChave(endereco.cidade),
    normalizarChave(endereco.uf),
  ].join("|");
}

/**
 * Lê o CSV de endereços. Aceita ";" , "," ou tabulação e cabeçalho opcional.
 * Sem cabeçalho, a ordem esperada é: placa; local; endereço; cidade; uf; cliente.
 */
export function parseCsvEnderecos(
  texto: string,
  opcoes: { origem?: "csv" | "manual"; agora?: string } = {},
): ResultadoImportacao {
  const limpo = String(texto ?? "").replace(/^\uFEFF/, "");
  if (!limpo.trim()) return { enderecos: [], totalLinhas: 0, ignoradas: 0, duplicados: 0 };

  const delimitador = detectarDelimitador(limpo);
  const linhas = quebrarLinhas(limpo, delimitador).filter((linha) => linha.some((celula) => celula.trim()));
  const primeira = linhas[0];
  if (!primeira) return { enderecos: [], totalLinhas: 0, ignoradas: 0, duplicados: 0 };

  const mapaCabecalho = mapearCabecalho(primeira);
  const corpo = mapaCabecalho ? linhas.slice(1) : linhas;
  const mapa = mapaCabecalho ?? posicoesSemCabecalho(primeira);
  const origem = opcoes.origem ?? "csv";
  const importadoEm = opcoes.agora ?? new Date().toISOString();

  const vistos = new Set<string>();
  const enderecos: EnderecoEntrega[] = [];
  let ignoradas = 0;
  let duplicados = 0;

  for (const linha of corpo) {
    const local = valorDaColuna(linha, mapa.local).toLocaleUpperCase("pt-BR");
    const endereco = valorDaColuna(linha, mapa.endereco);
    const cliente = valorDaColuna(linha, mapa.cliente).toLocaleUpperCase("pt-BR");
    if (!local && !endereco) {
      ignoradas += 1;
      continue;
    }
    const registro: EnderecoEntrega = {
      id: novoIdEndereco(),
      placa: formatarPlaca(valorDaColuna(linha, mapa.placa)),
      local,
      endereco,
      cidade: valorDaColuna(linha, mapa.cidade).toLocaleUpperCase("pt-BR"),
      uf: valorDaColuna(linha, mapa.uf).toLocaleUpperCase("pt-BR").slice(0, 2),
      cliente,
      origem,
      importadoEm,
    };
    const chave = chaveEndereco(registro);
    if (vistos.has(chave)) {
      duplicados += 1;
      continue;
    }
    vistos.add(chave);
    enderecos.push(registro);
  }

  return { enderecos, totalLinhas: corpo.length, ignoradas, duplicados };
}

/** Compara um local com um item da lista de locais de entrega (tolerante a abreviações). */
export function correspondeLocal(valor: unknown, referencia: unknown): boolean {
  const alvo = normalizarChave(valor);
  const ref = normalizarChave(referencia);
  if (!alvo || !ref) return false;
  if (alvo === ref) return true;

  const compacto = (v: string) => v.replace(/\s+/g, "");
  if (compacto(alvo).startsWith(compacto(ref)) || compacto(ref).startsWith(compacto(alvo))) return true;

  const tokensAlvo = alvo.split(" ").filter((t) => t.length > 2);
  const tokensRef = ref.split(" ").filter((t) => t.length > 2);
  if (!tokensAlvo.length || !tokensRef.length) return false;
  const iguais = tokensAlvo.filter((t) => tokensRef.includes(t)).length;
  return iguais >= 2 && iguais >= Math.min(tokensAlvo.length, tokensRef.length) * 0.6;
}

export function situacaoEndereco(endereco: EnderecoEntrega, locais: string[]): SituacaoEndereco {
  const alvo = endereco.local || endereco.cliente;
  if (!normalizarChave(alvo)) return "sem-local";
  if (!normalizarChave(endereco.endereco)) return "sem-endereco";
  const referencias = locais.map((local) => String(local).trim()).filter(Boolean);
  if (referencias.some((local) => normalizarChave(local) === normalizarChave(alvo))) return "na-lista";
  if (referencias.some((local) => correspondeLocal(alvo, local))) return "aproximado";
  return "fora";
}

/** Junta a situação de cada endereço com os locais da lista que ainda estão sem endereço. */
export function compararComLocais(enderecos: EnderecoEntrega[], locais: string[]): ComparacaoEnderecos {
  const referencias = locais.map((local) => String(local).trim()).filter(Boolean);
  const itens = enderecos.map((endereco) => ({ endereco, situacao: situacaoEndereco(endereco, referencias) }));
  const semEndereco = referencias.filter(
    (local) => !enderecos.some((endereco) =>
      normalizarChave(endereco.endereco) && correspondeLocal(endereco.local || endereco.cliente, local)),
  );

  const resumo: ResumoEnderecos = {
    total: enderecos.length,
    naLista: itens.filter((item) => item.situacao === "na-lista").length,
    aproximado: itens.filter((item) => item.situacao === "aproximado").length,
    fora: itens.filter((item) => item.situacao === "fora").length,
    semLocal: itens.filter((item) => item.situacao === "sem-local").length,
    semEndereco: itens.filter((item) => item.situacao === "sem-endereco").length,
    locaisSemEndereco: semEndereco.length,
  };

  return { itens, semEndereco, resumo };
}

/** Texto usado na busca do Google Maps (endereço completo quando existir). */
export function consultaMaps(endereco: EnderecoEntrega): string {
  return [endereco.endereco, endereco.cidade, endereco.uf].filter(Boolean).join(", ")
    || endereco.local
    || endereco.cliente
    || endereco.placa;
}

export function linkMapsParada(endereco: EnderecoEntrega): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consultaMaps(endereco))}`;
}

function urlRota(paradas: EnderecoEntrega[]): string {
  const primeira = paradas[0];
  const ultima = paradas[paradas.length - 1];
  if (!primeira || !ultima) return "";
  const origem = consultaMaps(primeira);
  const destino = consultaMaps(ultima);
  const waypoints = paradas.slice(1, -1).map(consultaMaps);
  const parametros = new URLSearchParams({ api: "1", travelmode: "driving", origin: origem, destination: destino });
  if (waypoints.length) parametros.set("waypoints", waypoints.join("|"));
  return `https://www.google.com/maps/dir/?${parametros.toString()}`;
}

/**
 * Google Maps aceita até 9 waypoints por link. Rotas maiores são divididas em
 * trechos que compartilham uma parada para não perder a sequência.
 */
export function montarTrechosRota(paradas: EnderecoEntrega[], maxPorTrecho = 10): TrechoRota[] {
  const lista = paradas.filter((parada) => consultaMaps(parada).trim());
  const unica = lista[0];
  if (!unica) return [];
  if (lista.length === 1) {
    return [{ indice: 1, inicio: 1, fim: 1, paradas: lista, url: linkMapsParada(unica) }];
  }

  const passo = Math.max(2, maxPorTrecho - 1);
  const trechos: TrechoRota[] = [];
  for (let i = 0; i < lista.length; i += passo) {
    const bloco = lista.slice(i, i + maxPorTrecho);
    if (!bloco.length) break;
    trechos.push({
      indice: trechos.length + 1,
      inicio: i + 1,
      fim: i + bloco.length,
      paradas: bloco,
      url: urlRota(bloco),
    });
    if (i + maxPorTrecho >= lista.length) break;
  }
  return trechos;
}

const escaparCsv = (valor: unknown) => `"${String(valor ?? "").replace(/"/g, '""')}"`;

export function enderecosParaCsv(enderecos: EnderecoEntrega[]): string {
  const linhas = [
    ["placa", "local", "endereco", "cidade", "uf", "cliente"],
    ...enderecos.map((endereco) => [
      endereco.placa,
      endereco.local,
      endereco.endereco,
      endereco.cidade,
      endereco.uf,
      endereco.cliente,
    ]),
  ];
  return linhas.map((linha) => linha.map(escaparCsv).join(";")).join("\r\n");
}

function normalizarEnderecoSalvo(valor: unknown): EnderecoEntrega | null {
  if (!valor || typeof valor !== "object") return null;
  const item = valor as Record<string, unknown>;
  const local = textoLimpo(item["local"]);
  const endereco = textoLimpo(item["endereco"]);
  if (!local && !endereco) return null;
  return {
    id: textoLimpo(item["id"]) || novoIdEndereco(),
    placa: formatarPlaca(textoLimpo(item["placa"])),
    local,
    endereco,
    cidade: textoLimpo(item["cidade"]),
    uf: textoLimpo(item["uf"]).slice(0, 2),
    cliente: textoLimpo(item["cliente"]),
    origem: item["origem"] === "manual" ? "manual" : "csv",
    importadoEm: textoLimpo(item["importadoEm"]),
  };
}

export function carregarEnderecosLocais(): EnderecoEntrega[] {
  try {
    const bruto = localStorage.getItem(CHAVE_ENDERECOS);
    if (!bruto) return [];
    const lista = JSON.parse(bruto) as unknown;
    if (!Array.isArray(lista)) return [];
    return lista.map(normalizarEnderecoSalvo).filter((item): item is EnderecoEntrega => item !== null);
  } catch {
    return [];
  }
}

export function salvarEnderecosLocais(enderecos: EnderecoEntrega[]): void {
  try {
    localStorage.setItem(CHAVE_ENDERECOS, JSON.stringify(enderecos));
  } catch {
    /* sem armazenamento local */
  }
}

export function carregarOrdemRotas(): Record<string, string[]> {
  try {
    const bruto = localStorage.getItem(CHAVE_ORDEM_ROTAS);
    if (!bruto) return {};
    const dados = JSON.parse(bruto) as unknown;
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) return {};
    const ordem: Record<string, string[]> = {};
    for (const [placa, ids] of Object.entries(dados as Record<string, unknown>)) {
      if (!Array.isArray(ids)) continue;
      const limpos = ids.filter((id): id is string => typeof id === "string" && id.length > 0);
      if (limpos.length) ordem[formatarPlaca(placa)] = limpos;
    }
    return ordem;
  } catch {
    return {};
  }
}

export function salvarOrdemRotas(ordem: Record<string, string[]>): void {
  try {
    localStorage.setItem(CHAVE_ORDEM_ROTAS, JSON.stringify(ordem));
  } catch {
    /* sem armazenamento local */
  }
}
