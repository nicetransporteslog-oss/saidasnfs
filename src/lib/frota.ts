import { formatarPlaca } from "./placas";

/** Placas oficiais da frota e suas cores fixas (usadas no Kanban e na tabela). */
export type PlacaFrota = {
  /** Texto exibido, exatamente como informado pela operação. */
  placa: string;
  /** Chave de comparação: maiúscula, sem espaços e sem hífens. */
  chave: string;
  nome: string;
  cor: string;
};

export const COR_NEUTRA = "#475569";

/** Remove espaços, hífens e qualquer pontuação antes de comparar placas. */
export function normalizarPlaca(valor: string | null | undefined): string {
  return (valor ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const Entradas: Array<[string, string, string]> = [
  ["BYY3J82", "Azul Royal", "#1D4ED8"],
  ["DIP5A99", "Verde Esmeralda", "#059669"],
  ["TIZ9B37", "Roxo", "#7C3AED"],
  ["TKE4H18", "Verde-Água / Teal", "#0D9488"],
  ["TLV3A89", "Rosa / Magenta", "#DB2777"],
  ["GDI0C87", "Verde Lima Escuro", "#65A30D"],
  ["SUU-0I44", "Laranja Intenso", "#EA580C"],
  ["GDY5H31", "Azul Céu", "#0284C7"],
  ["FCV6G15", "Fúcsia", "#C026D3"],
  ["HMT7D53", "Dourado / Âmbar", "#D97706"],
  ["GEN0F35", "Azul Petróleo", "#0F766E"],
  ["ELO1A63", "Vermelho Carmesim", "#DC2626"],
  ["FYQ-1G19", "Índigo / Azul Marinho", "#3730A3"],
  ["STT5A83", "Vinho / Ameixa", "#9D174D"],
  ["SWF5E05", "Verde Floresta", "#15803D"],
];

export const FROTA: PlacaFrota[] = Entradas.map(([placa, nome, cor]) => ({
  placa,
  chave: normalizarPlaca(placa),
  nome,
  cor,
}));

/** Índice que também reconhece as variantes canônicas (ex.: SUU-0144 e SUU-0I44 são a mesma placa). */
const POR_CHAVE = new Map<string, PlacaFrota>();
for (const p of FROTA) {
  POR_CHAVE.set(p.chave, p);
  POR_CHAVE.set(normalizarPlaca(formatarPlaca(p.placa)), p);
}

/** Chave da placa já na forma canônica usada pelo restante do app. */
export function chavePlaca(valor: string | null | undefined): string {
  const texto = String(valor ?? "");
  const direta = normalizarPlaca(texto);
  const canonica = normalizarPlaca(formatarPlaca(texto));
  return POR_CHAVE.get(direta)?.chave ?? POR_CHAVE.get(canonica)?.chave ?? (direta || canonica);
}

/** Retorna os dados visuais da placa; placas de fora da frota ficam neutras. */
export function dadosPlaca(valor: string | null | undefined): PlacaFrota {
  const chave = chavePlaca(valor);
  const conhecida = POR_CHAVE.get(chave);
  if (conhecida) return conhecida;
  return {
    placa: (valor ?? "").trim().toUpperCase() || "SEM PLACA",
    chave,
    nome: "Placa não cadastrada na frota",
    cor: COR_NEUTRA,
  };
}

export const corPlaca = (valor: string | null | undefined): string => dadosPlaca(valor).cor;
