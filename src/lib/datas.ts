/** Formatação de datas: a interface usa dd/mm/aaaa e o banco guarda ISO (aaaa-mm-dd). */

export const isoParaBR = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";

export const brParaISO = (br: string) => {
  const partes = br.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!partes) return "";
  const [, diaTxt, mesTxt, anoTxt] = partes;
  const dia = Number(diaTxt);
  const mes = Number(mesTxt);
  const ano = Number(anoTxt);
  const data = new Date(ano, mes - 1, dia);
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return "";
  return `${anoTxt}-${mesTxt}-${diaTxt}`;
};

/** Aplica a máscara dd/mm/aaaa enquanto a pessoa digita (aceita também ISO colado). */
export const aplicarMascaraData = (bruto: string) => {
  const valor = /^\d{4}-\d{2}-\d{2}$/.test(bruto.trim()) ? isoParaBR(bruto.trim()) : bruto;
  const d = valor.replace(/\D/g, "").slice(0, 8);
  return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
    : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

/** Nomes dos meses no padrão usado em todas as abas ("novembro de 2026"). */
export const MESES_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export const fmtMes = (iso: string) =>
  `${MESES_PT[Number(iso.slice(5, 7)) - 1] ?? iso.slice(5, 7)} de ${iso.slice(0, 4)}`;

export const mesDeRotulo = (rotulo: string) => {
  const [nome, ano] = rotulo.split(" de ");
  const i = MESES_PT.findIndex((x) => x === (nome || "").toLocaleLowerCase("pt-BR"));
  return i >= 0 && ano ? `${ano}-${String(i + 1).padStart(2, "0")}` : "todos";
};

/** Converte ISO para Date local (sem deslocamento de fuso) e vice-versa. */
export const isoParaDate = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8))) : undefined;

export const dateParaIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
