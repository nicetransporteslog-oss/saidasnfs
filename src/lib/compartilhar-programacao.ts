import { DIVISOES_PROGRAMACAO, pesoCarregado, type EntregaProgramacao, type LinhaProgramacao, type TipoProgramacao } from "./programacao";

type ProgramacaoCompartilhavel = {
  data: string;
  linhas: LinhaProgramacao[];
  tipos: TipoProgramacao[];
};

const dataBR = (iso: string) => (iso || "").split("-").reverse().join("/");
const texto = (valor: unknown) => String(valor ?? "").trim();

/** Aceita também o formato antigo (string) para não quebrar dados já salvos. */
function entregaLike(entrega: EntregaProgramacao | string): EntregaProgramacao {
  return typeof entrega === "string" ? { local: entrega, peso: "" } : entrega;
}

function pesoLegivel(valor: string): string {
  const numero = Number(String(valor ?? "").replace(",", "."));
  return numero > 0 ? `${numero.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} KG` : "";
}

function entregaLegivel(entrega: EntregaProgramacao | string): string {
  const { local, peso } = entregaLike(entrega);
  const nome = texto(local);
  const kg = pesoLegivel(peso);
  if (nome && kg) return `${nome} (${kg})`;
  return nome || (kg ? `PESO ${kg}` : "");
}

/** Resumo compacto para WhatsApp: mantém tipo, local/peso das divisões e observação de cada veículo. */
export function textoProgramacao(data: string, linhas: LinhaProgramacao[], tipos: TipoProgramacao[]): string {
  const corpo = linhas.map((linha) => {
    const tipo = tipos.find((t) => t.nome === linha.tipoLocal)?.nome || "—";
    const entregas = linha.entregas
      .map((valor, i) => (entregaLegivel(valor) ? `${i + 1}: ${entregaLegivel(valor)}` : ""))
      .filter(Boolean)
      .join(" | ") || "—";
    const pessoa = [texto(linha.motorista), texto(linha.ajudante)].filter(Boolean).join(" / ") || "—";
    return `🚚 ${linha.placa} · ${tipo}\n👤 ${pessoa}\nEntregas: ${entregas}${texto(linha.observacao) ? `\nObs.: ${texto(linha.observacao)}` : ""}`;
  }).join("\n\n");

  return `*NC Service — Programação ${dataBR(data)}*\n\n${corpo}`;
}

function arredondado(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const raio = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + raio, y);
  g.lineTo(x + w - raio, y);
  g.quadraticCurveTo(x + w, y, x + w, y + raio);
  g.lineTo(x + w, y + h - raio);
  g.quadraticCurveTo(x + w, y + h, x + w - raio, y + h);
  g.lineTo(x + raio, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - raio);
  g.lineTo(x, y + raio);
  g.quadraticCurveTo(x, y, x + raio, y);
  g.closePath();
}

function cortar(g: CanvasRenderingContext2D, valor: string, largura: number): string {
  const s = texto(valor).toLocaleUpperCase("pt-BR");
  if (!s) return "—";
  if (g.measureText(s).width <= largura) return s;
  let fim = s.length;
  while (fim > 1 && g.measureText(`${s.slice(0, fim)}…`).width > largura) fim -= 1;
  return `${s.slice(0, fim)}…`;
}

/** Quebra o conteúdo de uma divisão/observação em até duas linhas curtas. */
function duasLinhas(g: CanvasRenderingContext2D, valor: string, largura: number): [string, string] {
  const s = texto(valor).toLocaleUpperCase("pt-BR");
  if (!s) return ["—", ""];
  const palavras = s.split(/\s+/);
  const primeira: string[] = [];
  const primeiraLargura = () => g.measureText(primeira.join(" ")).width;
  for (const palavra of palavras) {
    const tentativa = [...primeira, palavra].join(" ");
    if (primeira.length && g.measureText(tentativa).width > largura) break;
    primeira.push(palavra);
  }
  const linha1 = primeira.join(" ");
  const resto = palavras.slice(primeira.length).join(" ");
  return [cortar(g, linha1, largura), resto ? cortar(g, resto, largura) : ""];
}

/** Desenha a programação inteira em uma folha A4 retrato (794 x 1123 px a 96 dpi). */
export async function imagemProgramacao({ data, linhas, tipos }: ProgramacaoCompartilhavel): Promise<Blob> {
  if (document.fonts?.ready) await document.fonts.ready;
  const W = 794;
  const H = 1123;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const azul = "#0b2a4a";
  const borda = "#cbd5e1";
  const cinza = "#475569";
  const M = 18;
  const x0 = M;
  const y0 = M;
  const cw = W - M * 2;
  const ch = H - M * 2;

  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H);
  arredondado(g, x0, y0, cw, ch, 10);
  g.fillStyle = "#ffffff"; g.fill();
  g.strokeStyle = azul; g.lineWidth = 2; g.stroke();

  const cabecalho = 58;
  g.save();
  arredondado(g, x0, y0, cw, cabecalho + 10, 10);
  g.clip();
  g.fillStyle = azul;
  g.fillRect(x0, y0, cw, cabecalho);
  g.restore();

  g.fillStyle = "#ffffff";
  g.font = "bold 19px 'Barlow Condensed', sans-serif";
  g.fillText("PROGRAMAÇÃO DE ENTREGAS", x0 + 14, y0 + 25);
  g.font = "bold 12px Barlow, sans-serif";
  g.fillText(dataBR(data), x0 + 14, y0 + 45);
  g.textAlign = "right";
  g.font = "bold 10px Barlow, sans-serif";
  g.fillText("NC SERVICE · FROTA", x0 + cw - 14, y0 + 43);
  g.textAlign = "left";

  const x = x0 + 8;
  const colunas = [
    { rotulo: "PLACA", x: x, w: 74 },
    { rotulo: "MOTORISTA", x: x + 74, w: 100 },
    { rotulo: "AJUDANTE", x: x + 174, w: 100 },
    { rotulo: "TIPO / LOCAL", x: x + 274, w: 78 },
    ...DIVISOES_PROGRAMACAO.map((d, i) => ({ rotulo: `D${i + 1}`, x: x + 352 + i * 68, w: 68 })),
    { rotulo: "OBSERVAÇÃO", x: x + 624, w: 118 },
  ];

  const cabecalhoTabelaY = y0 + cabecalho + 10;
  const alturaCabecalhoTabela = 25;
  g.fillStyle = "#eef2f7";
  g.fillRect(x, cabecalhoTabelaY, x + 742 - x, alturaCabecalhoTabela);
  g.font = "bold 8px Barlow, sans-serif";
  for (const coluna of colunas) {
    g.fillStyle = azul;
    g.fillText(cortar(g, coluna.rotulo, coluna.w - 6), coluna.x + 3, cabecalhoTabelaY + 16);
  }
  g.strokeStyle = borda; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x, cabecalhoTabelaY + alturaCabecalhoTabela); g.lineTo(x + 742, cabecalhoTabelaY + alturaCabecalhoTabela); g.stroke();

  const inicioLinhas = cabecalhoTabelaY + alturaCabecalhoTabela;
  const fimLinhas = y0 + ch - 30;
  const alturaLinha = (fimLinhas - inicioLinhas) / 15;

  linhas.slice(0, 15).forEach((linha, i) => {
    const y = inicioLinhas + i * alturaLinha;
    if (i % 2 === 1) {
      g.fillStyle = "#f8fafc";
      g.fillRect(x, y, 742, alturaLinha);
    }

    g.fillStyle = "#0f172a";
    g.font = "bold 10px 'Barlow Condensed', sans-serif";
    g.fillText(cortar(g, linha.placa, 70), x + 3, y + 20);
    g.font = "8.5px Barlow, sans-serif";
    g.fillStyle = cinza;
    g.fillText(cortar(g, linha.motorista, 94), x + 77, y + 19);
    g.fillText(cortar(g, linha.ajudante, 94), x + 177, y + 19);
    const totalPeso = pesoCarregado(linha);
    if (totalPeso > 0) {
      g.fillStyle = "#1d4ed8";
      g.font = "bold 8px Barlow, sans-serif";
      g.fillText(cortar(g, pesoLegivel(String(totalPeso)), 70), x + 3, y + 42);
      g.fillStyle = cinza;
      g.font = "8.5px Barlow, sans-serif";
    }

    const tipo = tipos.find((t) => t.nome === linha.tipoLocal);
    const nomeTipo = cortar(g, tipo?.nome || "—", 68);
    g.font = "bold 8px Barlow, sans-serif";
    const larguraBadge = Math.min(74, g.measureText(nomeTipo).width + 10);
    arredondado(g, x + 277, y + 9, larguraBadge, 17, 4);
    g.fillStyle = tipo?.fundo || "#e2e8f0";
    g.fill();
    g.fillStyle = tipo?.texto || "#0f172a";
    g.fillText(nomeTipo, x + 282, y + 21);

    g.font = "8px Barlow, sans-serif";
    g.fillStyle = "#0f172a";
    linha.entregas.slice(0, 4).forEach((valor, j) => {
      const entrega = entregaLike(valor);
      const colunaX = x + 355 + j * 68;
      g.fillStyle = "#0f172a";
      g.fillText(cortar(g, entrega.local, 62), colunaX, y + 18);
      const kg = pesoLegivel(entrega.peso);
      if (kg) {
        g.fillStyle = "#1d4ed8";
        g.fillText(cortar(g, kg, 62), colunaX, y + 30);
      } else {
        const [, resto] = duasLinhas(g, entrega.local, 62);
        if (resto) g.fillText(cortar(g, resto, 62), colunaX, y + 30);
      }
    });

    g.font = "8px Barlow, sans-serif";
    g.fillStyle = cinza;
    const [obs1, obs2] = duasLinhas(g, linha.observacao, 112);
    g.fillText(cortar(g, obs1, 112), x + 627, y + 18);
    if (obs2) g.fillText(cortar(g, obs2, 112), x + 627, y + 30);

    g.fillStyle = "#e2e8f0";
    g.fillRect(x, y + alturaLinha - 1, 742, 1);
  });

  g.fillStyle = cinza;
  g.font = "8px Barlow, sans-serif";
  g.fillText("Documento gerado automaticamente · 1 de 1", x, y0 + ch - 10);
  g.textAlign = "right";
  g.fillText(dataBR(data), x + 742, y0 + ch - 10);
  g.textAlign = "left";

  return new Promise((resolve) => c.toBlob((b) => resolve(b!), "image/png"));
}

export async function baixarImagemProgramacao(dados: ProgramacaoCompartilhavel) {
  const blob = await imagemProgramacao(dados);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `programacao-${dados.data}.png`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function blobParaDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error("Não foi possível ler a imagem"));
    leitor.readAsDataURL(blob);
  });
}

/** Abre o conteúdo em uma página A4 retrato pronta para salvar como PDF. */
export async function imprimirProgramacao(dados: ProgramacaoCompartilhavel): Promise<void> {
  const janela = window.open("", "_blank", "width=900,height=1100");
  if (!janela) throw new Error("Pop-up bloqueado");
  try {
    const imagem = await blobParaDataUrl(await imagemProgramacao(dados));
    janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Programação ${dados.data}</title>
    <style>
      @page { size: A4 portrait; margin: 0; }
      html, body { margin: 0; padding: 0; width: 210mm; height: 297mm; background: #fff; overflow: hidden; }
      img { display: block; width: 210mm; height: 297mm; }
      @media print { img { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    </style></head><body>
    <img src="${imagem}" alt="Programação de entregas">
    <script>window.onload = function () { window.focus(); window.print(); };<\/script>
    </body></html>`);
    janela.document.close();
  } catch (e) {
    janela.close();
    throw e;
  }
}

export async function compartilharProgramacao(dados: ProgramacaoCompartilhavel) {
  const textoResumo = textoProgramacao(dados.data, dados.linhas, dados.tipos);
  const blob = await imagemProgramacao(dados);
  const file = new File([blob], `programacao-${dados.data}.png`, { type: "image/png" });

  if (navigator.canShare?.({ files: [file], text: textoResumo })) {
    try { await navigator.share({ files: [file], text: textoResumo }); return; }
    catch (e) { if ((e as Error).name === "AbortError") return; }
  }

  try { await navigator.clipboard?.writeText(textoResumo); } catch { /* clipboard indisponível */ }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = file.name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  window.open(`https://wa.me/?text=${encodeURIComponent(textoResumo.slice(0, 1500))}`, "_blank");
}
