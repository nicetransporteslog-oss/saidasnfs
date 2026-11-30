import { formatarPlaca } from "./placas";

/** Placas exatas da programação diária (mantidas na ordem informada). */
export const PLACAS_PROGRAMACAO = [
  "BYY3J82", "DIP5A99", "TIZ9B37", "TKE4H18", "TLV3A89",
  "GDI0C87", "SUU-0I44", "GDY5H31", "FCV6G15", "HMT7D53",
  "GEN0F35", "ELO1A63", "FYQ-1G19", "STT5A83", "SWF5E05",
] as const;

/** Quatro divisões de entrega exibidas por veículo. */
export const DIVISOES_PROGRAMACAO = ["ENTREGA 1", "ENTREGA 2", "ENTREGA 3", "ENTREGA 4"] as const;

export type TipoProgramacao = {
  id: string;
  nome: string;
  fundo: string;
  texto: string;
  padrao: boolean;
};

/** Cada divisão de entrega guarda o local escolhido e o peso carregado naquele ponto. */
export type EntregaProgramacao = { local: string; peso: string };

export type LinhaProgramacao = {
  placa: string;
  motorista: string;
  ajudante: string;
  tipoLocal: string;
  entregas: EntregaProgramacao[];
  observacao: string;
};

/** Aceita o formato antigo (somente texto) ao carregar programações já salvas. */
function normalizarEntregas(valor: unknown): EntregaProgramacao[] {
  const bruto = Array.isArray(valor) ? valor : [];
  return DIVISOES_PROGRAMACAO.map((_, i) => {
    const item = bruto[i];
    if (typeof item === "string") return { local: item, peso: "" };
    if (item && typeof item === "object") {
      const entrega = item as Partial<EntregaProgramacao>;
      return {
        local: typeof entrega.local === "string" ? entrega.local : "",
        peso: typeof entrega.peso === "string" ? entrega.peso : "",
      };
    }
    return { local: "", peso: "" };
  });
}

/** Dias isolados por data ISO; cada dia guarda uma linha por placa canônica. */
export type EstadoProgramacao = Record<string, Record<string, LinhaProgramacao>>;

export const CHAVE_TIPOS_PROGRAMACAO = "nc-programacao-tipos-v1";
export const CHAVE_DIAS_PROGRAMACAO = "nc-programacao-dias-v1";

export const TIPOS_PROGRAMACAO_PADRAO: TipoProgramacao[] = [
  { id: "DIRETA", nome: "DIRETA", fundo: "#0b2a4a", texto: "#ffffff", padrao: true },
  { id: "DISTRIBUICAO", nome: "DISTRIBUICAO", fundo: "#1d4ed8", texto: "#ffffff", padrao: true },
  { id: "PROLIND", nome: "PROLIND", fundo: "#166534", texto: "#ffffff", padrao: true },
  { id: "MANUTENCAO", nome: "MANUTENCAO", fundo: "#9f1239", texto: "#ffffff", padrao: true },
];

const nomeValido = (valor: unknown): valor is string => typeof valor === "string" && valor.trim().length > 0;
const corValida = (valor: unknown): valor is string => typeof valor === "string" && /^#[0-9a-f]{6}$/i.test(valor);

/** Mantém os tipos padrão mesmo se uma versão antiga do navegador tiver menos tipos salvos. */
export function carregarTiposProgramacao(): TipoProgramacao[] {
  let salvos: TipoProgramacao[] = [];
  try {
    const bruto = localStorage.getItem(CHAVE_TIPOS_PROGRAMACAO);
    if (bruto) {
      const parsed = JSON.parse(bruto) as unknown;
      if (Array.isArray(parsed)) salvos = parsed.filter((t): t is TipoProgramacao => {
        if (!t || typeof t !== "object") return false;
        const x = t as Partial<TipoProgramacao>;
        return nomeValido(x.nome) && corValida(x.fundo) && corValida(x.texto) && typeof x.id === "string";
      }).map((t) => ({ ...t, padrao: !!t.padrao }));
    }
  } catch { /* armazenamento indisponível ou corrompido */ }

  const porId = new Map(salvos.map((t) => [t.id, t]));
  const tipos = TIPOS_PROGRAMACAO_PADRAO.map((padrao) => {
    const salvo = porId.get(padrao.id);
    porId.delete(padrao.id);
    return salvo ? { ...padrao, nome: salvo.nome, fundo: salvo.fundo, texto: salvo.texto } : padrao;
  });
  return [...tipos, ...porId.values()];
}

export function salvarTiposProgramacao(tipos: TipoProgramacao[]): void {
  try { localStorage.setItem(CHAVE_TIPOS_PROGRAMACAO, JSON.stringify(tipos)); }
  catch { /* sem armazenamento local */ }
}

export function carregarDiasProgramacao(): EstadoProgramacao {
  try {
    const bruto = localStorage.getItem(CHAVE_DIAS_PROGRAMACAO);
    if (!bruto) return {};
    const parsed = JSON.parse(bruto) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const estado: EstadoProgramacao = {};
    for (const [data, dia] of Object.entries(parsed as Record<string, unknown>)) {
      if (!dia || typeof dia !== "object" || Array.isArray(dia)) continue;
      estado[data] = {};
      for (const [placa, linha] of Object.entries(dia as Record<string, unknown>)) {
        if (!linha || typeof linha !== "object") continue;
        const l = linha as Partial<LinhaProgramacao>;
        estado[data][placa] = {
          placa: nomeValido(l.placa) ? l.placa : placa,
          motorista: typeof l.motorista === "string" ? l.motorista : "",
          ajudante: typeof l.ajudante === "string" ? l.ajudante : "",
          tipoLocal: nomeValido(l.tipoLocal) ? l.tipoLocal : "",
          entregas: normalizarEntregas(l.entregas),
          observacao: typeof l.observacao === "string" ? l.observacao : "",
        };
      }
    }
    return estado;
  } catch { return {}; }
}

export function salvarDiasProgramacao(estado: EstadoProgramacao): void {
  try { localStorage.setItem(CHAVE_DIAS_PROGRAMACAO, JSON.stringify(estado)); }
  catch { /* sem armazenamento local */ }
}

export function chavePlaca(placa: string): string {
  return formatarPlaca(placa) || placa;
}

export function entregaVazia(): EntregaProgramacao {
  return { local: "", peso: "" };
}

export function linhaVazia(placa: string): LinhaProgramacao {
  return { placa, motorista: "", ajudante: "", tipoLocal: "", entregas: DIVISOES_PROGRAMACAO.map(() => entregaVazia()), observacao: "" };
}

/** Soma dos pesos carregados nas quatro divisões, em kg. */
export function pesoCarregado(linha: LinhaProgramacao): number {
  return linha.entregas.reduce((total, entrega) => total + (Number(String(entrega.peso).replace(",", ".")) || 0), 0);
}

export type CampoPessoa = "motorista" | "ajudante";

/** Comparação tolerante a caixa, espaços e acentos para identificar a mesma pessoa. */
function chavePessoa(valor: string): string {
  return String(valor ?? "").trim().toLocaleUpperCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Retorna `PLACA (função)` quando o nome já está alocado no dia — em outro
 * veículo ou na outra função do mesmo veículo. O valor atual do próprio campo
 * é ignorado para não bloquear uma edição que não alterou nada.
 */
export function pessoaDuplicada(
  linhas: LinhaProgramacao[],
  campo: CampoPessoa,
  nome: string,
  placaAtual?: string,
): string | null {
  const alvo = chavePessoa(nome);
  if (!alvo) return null;
  const outro: CampoPessoa = campo === "motorista" ? "ajudante" : "motorista";
  for (const linha of linhas) {
    const mesmoVeiculo = !!placaAtual && chavePlaca(linha.placa) === chavePlaca(placaAtual);
    if (!mesmoVeiculo && chavePessoa(linha[campo]) === alvo) return `${linha.placa} (${campo})`;
    if (chavePessoa(linha[outro]) === alvo) return `${linha.placa} (${outro})`;
  }
  return null;
}

/** Pessoas alocadas em mais de um veículo (ou função) no mesmo dia. */
export function duplicatasNoDia(linhas: LinhaProgramacao[]): { nome: string; placas: string[] }[] {
  const usos = new Map<string, { nome: string; placas: string[] }>();
  for (const linha of linhas) {
    for (const campo of ["motorista", "ajudante"] as const) {
      const nome = String(linha[campo] ?? "").trim();
      if (!nome) continue;
      const chave = chavePessoa(nome);
      const atual = usos.get(chave) ?? { nome: nome.toLocaleUpperCase("pt-BR"), placas: [] };
      if (!atual.placas.includes(linha.placa)) atual.placas.push(linha.placa);
      usos.set(chave, atual);
    }
  }
  return [...usos.values()].filter((uso) => uso.placas.length > 1);
}

/** Fases usadas para derivar a coluna inicial do Kanban a partir da programação. */
export const FASES_PROGRAMACAO = ["Vazio", "Aguardando Nota", "Em Rota", "Finalizado", "Manutenção"] as const;
export type FaseProgramacao = (typeof FASES_PROGRAMACAO)[number];

/**
 * Classifica o preenchimento da linha como no Kanban:
 * tipo isolado → Aguardando Nota; motorista + ajudante + tipo → Em Rota;
 * quatro divisões preenchidas → Finalizado; tipo MANUTENCAO → Manutenção.
 */
export function faseProgramacao(linha: LinhaProgramacao): FaseProgramacao {
  const tipo = linha.tipoLocal.trim().toLocaleUpperCase("pt-BR");
  if (tipo.includes("MANUTEN")) return "Manutenção";
  const temMotorista = !!linha.motorista.trim();
  const temAjudante = !!linha.ajudante.trim();
  const divisoesPreenchidas = linha.entregas.filter((e) => !!e.local.trim() || !!e.peso.trim()).length;
  if (!tipo && !temMotorista && !temAjudante && divisoesPreenchidas === 0) return "Vazio";
  if (divisoesPreenchidas >= DIVISOES_PROGRAMACAO.length) return "Finalizado";
  if (temMotorista && temAjudante && tipo) return "Em Rota";
  return "Aguardando Nota";
}

export function formatarPeso(kg: number): string {
  return kg ? `${kg.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} KG` : "—";
}

/** Renomeia um tipo em todos os dias salvos para não perder veículos que o usam. */
export function renomearTipoEmDias(estado: EstadoProgramacao, anterior: string, novo: string): EstadoProgramacao {
  if (anterior === novo) return estado;
  const resultado: EstadoProgramacao = {};
  for (const [data, dia] of Object.entries(estado)) {
    resultado[data] = {};
    for (const [placa, linha] of Object.entries(dia)) {
      resultado[data][placa] = linha.tipoLocal === anterior ? { ...linha, tipoLocal: novo } : linha;
    }
  }
  return resultado;
}

export function tipoEmUso(estado: EstadoProgramacao, nome: string): boolean {
  return Object.values(estado).some((dia) => Object.values(dia).some((linha) => linha.tipoLocal === nome));
}
