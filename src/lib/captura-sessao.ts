/**
 * Sincroniza capturas entre janelas sem window.opener, postMessage entre janelas
 * ou qualquer referência direta: todas usam o mesmo identificador de sessão.
 * BroadcastChannel entrega em tempo real; localStorage cobre janelas que
 * recebem o foco depois e navegadores sem BroadcastChannel.
 */

const CHAVE_SESSAO = "nc-captura-sessao-id-v1";
const CHAVE_ULTIMA = "nc-captura-ultima-operacao-v1";
const CANAL = "nc-captura-sessao-v1";
const PARAMETROS_SESSAO = ["captureSessionId", "captureSession", "captura"];
const SESSAO_VALIDA = /^[A-Za-z0-9_-]{6,80}$/;
/** Base64 ocupa mais espaço que o binário; deixa folga para não estourar a cota do navegador. */
const LIMITE_ARMAZENADO = 2_500_000;

export type OrigemCapturaCompartilhada = "imagem" | "pdf" | "tela" | "area de transferência" | "câmera" | "xml";

export type CapturaCompartilhada = {
  operacaoId: string;
  sessaoId: string;
  imagem: string;
  origem: OrigemCapturaCompartilhada;
  texto?: string | undefined;
  paginas?: string[] | undefined;
  aviso?: string | undefined;
  criadoEm: string;
};

export type ResultadoPublicacao = {
  operacaoId: string;
  sessaoId: string;
  transmitido: boolean;
  armazenado: boolean;
};

type OuvinteCaptura = (captura: CapturaCompartilhada) => void;

const ouvintes = new Set<OuvinteCaptura>();
let canal: BroadcastChannel | null = null;
let sessaoEmMemoria = "";
/** Evita que a janela que capturou processe de novo a própria mensagem. */
let operacoesLocais = new Set<string>();

function idAleatorio(): string {
  const cryptoApi = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function novaOperacaoId(): string {
  return idAleatorio();
}

function ler(chave: string): string {
  try { return localStorage.getItem(chave) ?? ""; } catch { return ""; }
}

function escrever(chave: string, valor: string): boolean {
  try { localStorage.setItem(chave, valor); return true; } catch { return false; }
}

function chavePendente(sessaoId: string): string {
  return `${CHAVE_PENDENTE_BASE}:${sessaoId}`;
}
const CHAVE_PENDENTE_BASE = "nc-captura-pendente-v1";

/** A sessão pode vir da URL (software terceiro) ou do armazenamento compartilhado da origem. */
export function captureSessionId(): string {
  if (sessaoEmMemoria) return sessaoEmMemoria;
  if (typeof window === "undefined") return "sem-janela";
  let naUrl = "";
  try {
    const parametros = new URLSearchParams(window.location.search);
    for (const nome of PARAMETROS_SESSAO) {
      const valor = parametros.get(nome)?.trim() ?? "";
      if (SESSAO_VALIDA.test(valor)) { naUrl = valor; break; }
    }
  } catch { /* URL indisponível */ }
  const salvo = ler(CHAVE_SESSAO);
  const sessao = naUrl || (SESSAO_VALIDA.test(salvo) ? salvo : idAleatorio());
  if (salvo !== sessao) escrever(CHAVE_SESSAO, sessao);
  sessaoEmMemoria = sessao;
  return sessao;
}

function obterCanal(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!canal) {
    canal = new BroadcastChannel(CANAL);
    canal.onmessage = (evento: MessageEvent) => {
      const dados = evento.data as { tipo?: string; captura?: CapturaCompartilhada } | null;
      if (dados?.tipo !== "captura" || !dados.captura) return;
      for (const ouvinte of Array.from(ouvintes)) aoCaptura(dados.captura, ouvinte);
    };
  }
  return canal;
}

function parseCaptura(valor: string): CapturaCompartilhada | null {
  try {
    const dados = JSON.parse(valor) as Partial<CapturaCompartilhada> | null;
    if (!dados || typeof dados.operacaoId !== "string" || typeof dados.sessaoId !== "string") return null;
    if (typeof dados.imagem !== "string" || !dados.imagem.startsWith("data:image/")) return null;
    return dados as CapturaCompartilhada;
  } catch { return null; }
}

function jaEntregue(operacaoId: string): boolean {
  try {
    const registro = JSON.parse(ler(CHAVE_ULTIMA) || "{}") as Record<string, unknown>;
    return typeof registro[operacaoId] === "number";
  } catch { return false; }
}

function marcarEntregue(operacaoId: string): void {
  try {
    const registro = JSON.parse(ler(CHAVE_ULTIMA) || "{}") as Record<string, number>;
    registro[operacaoId] = Date.now();
    const maisRecentes = Object.entries(registro).sort((a, b) => b[1] - a[1]).slice(0, 24);
    escrever(CHAVE_ULTIMA, JSON.stringify(Object.fromEntries(maisRecentes)));
  } catch { /* a entrega em tempo real já resolveu; sem dedup persistente */ }
}

function aoCaptura(captura: CapturaCompartilhada, ouvinte: OuvinteCaptura): void {
  if (captura.sessaoId !== captureSessionId()) return;
  if (operacoesLocais.has(captura.operacaoId)) return;
  if (jaEntregue(captura.operacaoId)) return;
  marcarEntregue(captura.operacaoId);
  try { void ouvinte(captura); } catch { /* o leitor mostra o erro próprio */ }
}

function lerPendente(sessaoId: string): CapturaCompartilhada | null {
  return parseCaptura(ler(chavePendente(sessaoId)));
}

export function publicarCaptura(
  captura: Omit<CapturaCompartilhada, "sessaoId" | "criadoEm"> & { criadoEm?: string },
): ResultadoPublicacao {
  const sessaoId = captureSessionId();
  const mensagem: CapturaCompartilhada = { ...captura, sessaoId, criadoEm: captura.criadoEm ?? new Date().toISOString() };
  if (operacoesLocais.size > 40) operacoesLocais = new Set();
  operacoesLocais.add(mensagem.operacaoId);

  let transmitido = false;
  try {
    const canal = obterCanal();
    if (canal) {
      canal.postMessage({ tipo: "captura", captura: mensagem });
      transmitido = true;
    }
  } catch { /* cai para o armazenamento compartilhado */ }

  let armazenado = false;
  const serializado = JSON.stringify(mensagem);
  if (serializado.length <= LIMITE_ARMAZENADO) armazenado = escrever(chavePendente(sessaoId), serializado);

  return { operacaoId: mensagem.operacaoId, sessaoId, transmitido, armazenado };
}

/** Entrega imediata (BroadcastChannel), por storage event e ao recuperar o foco. */
export function assinarCaptura(ouvinte: OuvinteCaptura): () => void {
  if (typeof window === "undefined") return () => {};
  const sessao = captureSessionId();
  ouvintes.add(ouvinte);
  obterCanal();

  const peloArmazenamento = (evento: StorageEvent) => {
    if (evento.key && evento.key !== chavePendente(sessao)) return;
    const captura = parseCaptura(evento.newValue ?? "");
    if (captura) aoCaptura(captura, ouvinte);
  };
  const peloFoco = () => {
    const captura = lerPendente(sessao);
    if (!captura) return;
    aoCaptura(captura, ouvinte);
    if (jaEntregue(captura.operacaoId)) {
      try { localStorage.removeItem(chavePendente(sessao)); } catch { /* outra janela limpa depois */ }
    }
  };
  const visibilidade = () => { if (document.visibilityState !== "hidden") peloFoco(); };

  window.addEventListener("storage", peloArmazenamento);
  window.addEventListener("focus", peloFoco);
  document.addEventListener("visibilitychange", visibilidade);
  peloFoco();

  return () => {
    ouvintes.delete(ouvinte);
    window.removeEventListener("storage", peloArmazenamento);
    window.removeEventListener("focus", peloFoco);
    document.removeEventListener("visibilitychange", visibilidade);
  };
}

/** Permite gerar um link com a mesma sessão para abrir o app em outra janela. */
export function urlComSessao(url: string): string {
  try {
    const destino = new URL(url, typeof window === "undefined" ? undefined : window.location.href);
    destino.searchParams.set("captureSessionId", captureSessionId());
    return destino.toString();
  } catch { return url; }
}
