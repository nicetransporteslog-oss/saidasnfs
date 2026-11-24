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
