/** Lê um .xlsx simples (primeira planilha) e devolve as linhas como texto. */

async function descompactar(dados: Uint8Array, metodo: number): Promise<Uint8Array> {
  if (metodo === 0) return dados;
  const fluxo = new Blob([dados as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

async function lerZip(arquivo: File): Promise<Map<string, string>> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const visao = new DataView(bytes.buffer);
  const arquivos = new Map<string, string>();
  let pos = 0;
  while (pos + 30 <= bytes.length && visao.getUint32(pos, true) === 0x04034b50) {
    const metodo = visao.getUint16(pos + 8, true);
    const tamanho = visao.getUint32(pos + 18, true);
    const nomeTam = visao.getUint16(pos + 26, true);
    const extraTam = visao.getUint16(pos + 28, true);
    const nome = new TextDecoder().decode(bytes.slice(pos + 30, pos + 30 + nomeTam));
    const inicio = pos + 30 + nomeTam + extraTam;
    const conteudo = await descompactar(bytes.slice(inicio, inicio + tamanho), metodo);
    arquivos.set(nome, new TextDecoder().decode(conteudo));
    pos = inicio + tamanho;
  }
  return arquivos;
}

const textos = (xml: string) =>
  [...xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) =>
    m[1]!.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&"),
  );

export async function lerXlsx(arquivo: File): Promise<string[][]> {
  const arquivos = await lerZip(arquivo);
  const compartilhadas = arquivos.has("xl/sharedStrings.xml")
    ? [...arquivos.get("xl/sharedStrings.xml")!.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textos(m[1]!).join(""))
    : [];
  const nomePlanilha =
    [...arquivos.keys()].find((nome) => /^xl\/worksheets\/sheet\d+\.xml$/.test(nome)) ?? "";
  const xml = arquivos.get(nomePlanilha) ?? "";
  const linhas: string[][] = [];
  for (const linha of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const celulas: string[] = [];
    for (const celula of linha[1]!.matchAll(/<c\s+([^>]*)>([\s\S]*?)<\/c>/g)) {
      const atributos = celula[1]!;
      const ref = /r="([A-Z]+)\d+"/.exec(atributos)?.[1] ?? "";
      let indice = 0;
      for (const letra of ref) indice = indice * 26 + (letra.charCodeAt(0) - 64);
      indice -= 1;
      const tipo = /t="([^"]+)"/.exec(atributos)?.[1] ?? "";
      const valor = /<v>([^<]*)<\/v>/.exec(celula[2]!)?.[1] ?? "";
      celulas[indice] =
        tipo === "s"
          ? (compartilhadas[Number(valor)] ?? "")
          : tipo === "inlineStr"
            ? textos(celula[2]!).join("")
            : valor;
    }
    linhas.push(celulas.map((c) => c ?? ""));
  }
  return linhas;
}
