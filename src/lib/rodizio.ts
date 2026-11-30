/**
 * Rodízio municipal de São Paulo (CET / Decreto 58.584/18):
 * segunda 1 e 2 · terça 3 e 4 · quarta 5 e 6 · quinta 7 e 8 · sexta 9 e 0.
 * Aplicável inclusive a caminhões, no Centro Expandido, das 7h às 10h e das 17h às 20h, exceto feriados.
 */
export const DIAS_SEMANA = ["DOMINGO", "SEGUNDA-FEIRA", "TERÇA-FEIRA", "QUARTA-FEIRA", "QUINTA-FEIRA", "SEXTA-FEIRA", "SÁBADO"] as const;
export const HORARIOS_RODIZIO = "07h às 10h · 17h às 20h";
export const FONTE_RODIZIO = "https://www.cetsp.com.br/consultas/rodizio-municipal/como-funciona.aspx";

const FINAIS_POR_DIA: Record<number, readonly number[]> = {
  1: [1, 2],
  2: [3, 4],
  3: [5, 6],
  4: [7, 8],
  5: [9, 0],
};

/** Data ISO no fuso local, para não trocar o dia quando o navegador estiver em UTC. */
export function isoLocal(data: Date): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
}

export function dataBR(iso: string): string {
  const partes = iso.split("-");
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : iso;
}

/** Último dígito da placa — funciona nos formatos Antigo (ABC-1234) e Mercosul (ABC1D23). */
export function digitoFinal(placa: string): number | null {
  const digitos = String(placa ?? "").match(/\d/g) ?? [];
  return digitos.length ? Number(digitos[digitos.length - 1]) : null;
}

/** 0 = domingo; sábado, domingo e feriados ficam sem restrição. */
export function finaisDoDia(diaSemana: number): readonly number[] {
  return FINAIS_POR_DIA[diaSemana] ?? [];
}

export function finaisPorData(iso: string): readonly number[] {
  const [ano, mes, dia] = iso.split("-").map(Number);
  if (!ano || !mes || !dia) return [];
  return finaisDoDia(new Date(ano, mes - 1, dia).getDay());
}

export function diaSemanaPorData(iso: string): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  if (!ano || !mes || !dia) return "";
  return DIAS_SEMANA[new Date(ano, mes - 1, dia).getDay()] ?? "";
}

export function placaEmRodizio(placa: string, iso: string): boolean {
  const digito = digitoFinal(placa);
  return digito !== null && finaisPorData(iso).includes(digito);
}

export function placasEmRodizio(placas: readonly string[], iso: string): string[] {
  return placas.filter((placa) => placaEmRodizio(placa, iso));
}

/** Próxima data com rodízio (ignora o dia atual e pulsa fins de semana). */
export function proximoDiaComRodizio(iso: string): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  if (!ano || !mes || !dia) return iso;
  const data = new Date(ano, mes - 1, dia);
  for (let i = 1; i <= 7; i += 1) {
    data.setDate(data.getDate() + 1);
    const candidato = isoLocal(data);
    if (finaisPorData(candidato).length) return candidato;
  }
  return iso;
}
