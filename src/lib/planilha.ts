/** Arquivos de planilha do aplicativo: sempre CSV e XLSX, para importar e exportar. */

export function baixarCsv(nome: string, cabecalho: string[], linhas: Array<Array<string | number | null>>) {
  const escapar = (valor: string | number | null) => `"${String(valor ?? "").replace(/"/g, '""')}"`;
  const csv = [cabecalho, ...linhas].map((linha) => linha.map(escapar).join(";")).join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome.endsWith(".csv") ? nome : `${nome}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function baixarXlsx(nome: string, cabecalho: string[], linhas: Array<Array<string | number | null>>) {
  const { gerarXlsx, compartilharXlsx } = await import("@/lib/exportar-xlsx");
  const texto = linhas.map((linha) => linha.map((valor) => (valor == null ? "" : String(valor))));
  await compartilharXlsx(nome.endsWith(".xlsx") ? nome : `${nome}.xlsx`, gerarXlsx(cabecalho, texto));
}

export function parseCsv(texto: string): string[][] {
  const limpo = String(texto ?? "").replace(/^\ufeff/, "");
  if (!limpo.trim()) return [];
  const primeiraLinha = limpo.split(/\r?\n/)[0] ?? "";
  const delimitador = (primeiraLinha.match(/;/g)?.length ?? 0) >= (primeiraLinha.match(/,/g)?.length ?? 0) ? ";" : ",";
  const linhas: string[][] = [];
  let linha: string[] = [];
  let celula = "";
  let aspas = false;
  for (let i = 0; i < limpo.length; i += 1) {
    const c = limpo[i];
    if (aspas) {
      if (c === '"') {
        if (limpo[i + 1] === '"') { celula += '"'; i += 1; }
        else aspas = false;
      } else celula += c;
    } else if (c === '"') aspas = true;
    else if (c === delimitador) { linha.push(celula); celula = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && limpo[i + 1] === "\n") i += 1;
      linha.push(celula); celula = "";
      if (linha.some((valor) => valor.trim())) linhas.push(linha);
      linha = [];
    } else celula += c;
  }
  linha.push(celula);
  if (linha.some((valor) => valor.trim())) linhas.push(linha);
  return linhas;
}

/** Lê .csv ou .xlsx e devolve as linhas como texto. */
export async function lerPlanilha(arquivo: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(arquivo.name)) {
    const { lerXlsx } = await import("@/lib/importar-xlsx");
    return lerXlsx(arquivo);
  }
  return parseCsv(await arquivo.text());
}

export const ACEITA_PLANILHA = ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
