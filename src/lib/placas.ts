/**
 * Normalização de placas: padrão ABC-1D23, sem truncar placas longas.
 *
 * Algumas placas chegaram da planilha/imagem com variações de OCR (I por 1,
 * L por I, letras trocadas, hífen deslocado). As variantes abaixo são a mesma
 * placa e passam a ser computadas como uma só em todo o sistema.
 */
const PLACAS_ALIASES: Record<string, string> = {
  "AAW-1980": "AQW-1980",
  "QPJ-8134": "APJ-8134",
  "QLT-4280": "OLT-4280",
  "AU2-164": "AU-2164",
  "FKS-3171": "FKS-3I71",
  "FV6-G15": "FCV-6G15",
  "GDL-0C87": "GDI-0C87",
  "RYK-6B77": "RVK-6B77",
  "RYG-7B214": "RYG-7B24",
  "SUU-0I44": "SUU-0144",
  "SXX-5C914": "SXX-5C94",
};

/** Placa canônica: padroniza o formato e unifica variantes da mesma placa. Preserva "—" e vazios. */
export const formatarPlaca = (texto: string) => {
  const s = String(texto ?? "").trim();
  if (s === "" || s === "—") return s;
  const limpo = s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const placa = limpo.length > 3 ? `${limpo.slice(0, 3)}-${limpo.slice(3)}` : limpo;
  return PLACAS_ALIASES[placa] ?? placa;
};

export const placaCanonica = formatarPlaca;
