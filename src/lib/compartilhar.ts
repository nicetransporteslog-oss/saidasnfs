import { kg, pesoViagem, pesoLiquido, diferenca, contaNf, nfsValidas, formatarPlaca, type Viagem, type NF } from "./viagens";

const dataBR = (d: string) => d.split("-").reverse().join("/");
const numeroEntrega = (n: NF) => (n.tipo.match(/\d+/) ?? [])[0] ?? "—";

function resumo(v: Viagem) {
  const validas = nfsValidas(v);
  return {
    validas,
    entregas: [...new Set(validas.map(numeroEntrega).filter((n) => n !== "—"))].join(" / ") || "—",
    qtd: validas.reduce((s, n) => s + (Number(n.qtde) || 0), 0),
    peso: pesoViagem(v),
    liquido: pesoLiquido(v),
    diferenca: diferenca(v.entrada, v.saida, pesoViagem(v)),
  };
}

export function textoViagem(v: Viagem) {
  const r = resumo(v);
  const notas = v.nfs.map((n) => `• NF ${n.nf} — Qtd ${n.qtde || 0} — ${kg(Number(n.peso) || 0)}${n.local ? ` — ${n.local}` : ""} (${n.tipo})${n.faturadaPor ? ` — Faturada por: ${n.faturadaPor}` : ""}${n.conferida ? " ✓ conferida" : ""}${n.parcial ? " (Parcial)" : ""}${n.concluida ? " ✓ concluída" : ""}${n.obs ? ` — Obs.: ${n.obs}` : ""}${contaNf(n) ? "" : " [não conta]"} — Entrega ${numeroEntrega(n)}`).join("\n");
  return `*NC Service — Viagem ${dataBR(v.data)}*
🚚 Veículo: ${formatarPlaca(v.veiculo)}
👤 Motorista: ${v.motorista || "—"}
👷 Ajudante: ${v.ajudante || "—"}
Produto: ${v.produto || "—"}

*Notas fiscais*
${notas || "—"}

Peso total NFs: ${kg(r.peso)}
Entrada: ${kg(v.entrada)} | Saída: ${kg(v.saida)}
Peso líquido: ${kg(r.liquido)}
Diferença: ${kg(r.diferenca)}
Entregas: ${r.entregas} | Quantidade nas notas: ${r.qtd}
Paletes: ${v.paletes || 0}
Situação: ${v.viagem ? "Concluída" : "Em aberto"}`;
}

function css(nome: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || fallback;
}

/** Ícone de placa no mesmo estilo da interface, desenhado direto no canvas. */
function desenharPlaca(g: CanvasRenderingContext2D, x: number, y: number, cor: string) {
  g.fillStyle = "#ffffff"; g.fillRect(x, y, 26, 16);
  g.strokeStyle = "#202020"; g.lineWidth = 1.5; g.strokeRect(x, y, 26, 16);
  g.fillStyle = cor; g.fillRect(x + 1.5, y + 1.5, 23, 5);
  g.fillStyle = "#ffffff"; g.font = "bold 5px Barlow, sans-serif"; g.fillText("BRASIL", x + 3, y + 5.5);
}

/** Ícone de motorista (pessoa) ou ajudante (capacete) desenhado no canvas. */
function desenharPessoa(g: CanvasRenderingContext2D, x: number, y: number, cor: string, capacete?: string) {
  g.fillStyle = cor;
  g.beginPath(); g.arc(x + 7, y + 4, 3.5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(x + 7, y + 14, 6, Math.PI, 0); g.fill();
  g.fillRect(x + 1, y + 14, 12, 5);
  if (capacete) {
    g.fillStyle = capacete;
    g.beginPath(); g.arc(x + 7, y + 3, 5, Math.PI, 0); g.fill();
    g.fillRect(x + 1, y + 2, 12, 2);
  }
}

/** Desenha a ficha em uma única folha A4 paisagem (1123 x 794), compacta para caber ~40 notas. */
export async function imagemViagem(v: Viagem): Promise<Blob> {
  const r = resumo(v);
  const W = 1123;
  const H = 794;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;

  const azul = css("--primary", "#1e40af");
  const dourado = css("--chart-2", "#b8860b");
  const cinzaEscuro = css("--secondary", "#1f2937");
  const texto = "#111827";
  const cinza = "#1f2937";
  const linha = "#cbd5e1";
  const M = 40;
  const dir = (s: string, x: number, y: number) => g.fillText(s, x - g.measureText(s).width, y);

  g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  g.fillStyle = azul; g.fillRect(0, 0, W, 54);
  g.fillStyle = dourado; g.fillRect(0, 54, W * 0.35, 5); g.fillStyle = cinzaEscuro; g.fillRect(W * 0.35, 54, W, 5);
  g.fillStyle = "#000000"; g.font = "bold 32px 'Barlow Condensed', sans-serif"; g.fillText("NC SERVICE", M, 38);
  g.font = "bold 15px Barlow, sans-serif"; dir(`FICHA DE VIAGEM · ${dataBR(v.data)}`, W - M, 37);

  // Uma única linha com os oito campos principais.
  let y = 78;
  const campo = (rot: string, val: string, x: number, destaque = false, icone?: (ix: number, iy: number) => void) => {
    g.fillStyle = cinza; g.font = "bold 10px Barlow, sans-serif"; g.fillText(rot.toUpperCase(), x, y);
    if (icone) icone(x, y + 3);
    g.fillStyle = destaque ? azul : texto; g.font = `bold ${destaque ? 16 : 15}px Barlow, sans-serif`;
    g.fillText((val || "—").slice(0, icone ? 10 : 14), x + (icone ? 31 : 0), y + 17);
  };
  const largura = (W - M * 2) / 8;
  campo("Veículo", formatarPlaca(v.veiculo), M, false, (ix, iy) => desenharPlaca(g, ix, iy, azul));
  campo("Produto", v.produto, M + largura);
  campo("Motorista", v.motorista, M + largura * 2, false, (ix, iy) => desenharPessoa(g, ix, iy, cinzaEscuro));
  campo("Ajudante", v.ajudante, M + largura * 3, false, (ix, iy) => desenharPessoa(g, ix, iy, cinzaEscuro, dourado));
  campo("Entrada", kg(v.entrada), M + largura * 4, true);
  campo("Saída", kg(v.saida), M + largura * 5, true);
  campo("Líquido", kg(r.liquido), M + largura * 6, true);
  campo("Diferença", kg(r.diferenca), M + largura * 7, true);
  y += 34;
  g.fillStyle = linha; g.fillRect(M, y, W - M * 2, 2);
  y += 20;

  g.fillStyle = cinzaEscuro; g.font = "bold 15px 'Barlow Condensed', sans-serif";
  g.fillText(`NOTAS FISCAIS (${v.nfs.length})`, M, y);
  y += 8;

  const alturaCabecalho = 20;
  g.fillStyle = "#e2e8f0"; g.fillRect(M, y, W - M * 2, alturaCabecalho);
  g.fillStyle = texto; g.font = "bold 12px Barlow, sans-serif";
  const baseCabecalho = y + 14;
  const xNf = M + 6, xQtd = 150, xFat = 210, xLocal = 390, xPeso = 830, xCheck = 885, xEnt = 945;
  g.fillText("NF", xNf, baseCabecalho);
  g.fillText("QTD", xQtd, baseCabecalho);
  g.fillText("FATURADA POR", xFat, baseCabecalho);
  g.fillText("LOCAL / OBSERVAÇÃO", xLocal, baseCabecalho);
  dir("PESO", xPeso, baseCabecalho);
  g.fillText("OK", xCheck, baseCabecalho);
  g.fillText("ENTREGA", xEnt, baseCabecalho);
  y += alturaCabecalho;

  // Altura das linhas se adapta para manter tudo em uma única página A4 paisagem.
  const fimNotas = H - 148;
  const altLinha = Math.max(6, Math.min(30, (fimNotas - y) / Math.max(v.nfs.length, 1)));
  const tamFonte = Math.max(7, Math.min(15, Math.round(altLinha * 0.72)));

  for (const n of v.nfs) {
    g.fillStyle = linha; g.fillRect(M, y + altLinha - 1, W - M * 2, 1);
    g.globalAlpha = contaNf(n) ? 1 : 0.45;
    g.fillStyle = texto; g.font = `${tamFonte}px Barlow, sans-serif`;
    const baseLinha = y + Math.max(6, Math.min(altLinha - 1, Math.round(altLinha * 0.75)));
    g.fillText((n.nf || "—").slice(0, 12), xNf, baseLinha);
    g.fillText(String(Number(n.qtde) || 0), xQtd, baseLinha);
    g.fillText((n.faturadaPor || "—").slice(0, 20), xFat, baseLinha);
    g.fillText(`${n.local || n.tipo || "—"}${n.obs ? ` · Obs: ${n.obs}` : ""}`.slice(0, 52), xLocal, baseLinha);
    g.font = `bold ${tamFonte}px Barlow, sans-serif`;
    dir(kg(Number(n.peso) || 0), xPeso, baseLinha);
    const tamanhoCaixa = Math.max(8, Math.min(13, altLinha - 2));
    g.strokeStyle = "#334155"; g.lineWidth = 1.5;
    g.strokeRect(xCheck, baseLinha - tamanhoCaixa + 2, tamanhoCaixa, tamanhoCaixa);
    if (n.conferida) {
      g.beginPath();
      g.moveTo(xCheck + 2, baseLinha - tamanhoCaixa / 2 + 3);
      g.lineTo(xCheck + tamanhoCaixa / 2, baseLinha + 1);
      g.lineTo(xCheck + tamanhoCaixa - 1, baseLinha - tamanhoCaixa + 3);
      g.stroke();
    }
    g.fillStyle = texto; g.font = `${tamFonte}px Barlow, sans-serif`;
    g.fillText(`Entrega ${numeroEntrega(n)}${n.parcial ? " (Parcial)" : ""}`.slice(0, 16), xEnt, baseLinha);
    g.globalAlpha = 1;
    y += altLinha;
  }
  if (v.nfs.length === 0) {
    g.fillStyle = cinza; g.font = "15px Barlow, sans-serif"; g.fillText("Sem notas fiscais.", xNf, y + 18);
  }

  // Duas linhas para assinatura do motorista e do ajudante.
  const linhaAssinatura = (rotulo: string, nome: string, yy: number) => {
    g.strokeStyle = "#334155"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(M, yy); g.lineTo(W - M, yy); g.stroke();
    g.fillStyle = texto; g.font = "bold 10px Barlow, sans-serif";
    g.fillText(`${rotulo}: ${nome || "—"}`, M, yy + 13);
  };
  linhaAssinatura("Motorista", v.motorista, H - 124);
  linhaAssinatura("Ajudante", v.ajudante, H - 92);

  // Faixa de totais fixa no rodapé.
  g.fillStyle = azul; g.fillRect(M, H - 52, W - M * 2, 34);
  g.fillStyle = "#ffffff"; g.font = "bold 18px Barlow, sans-serif";
  g.fillText(`PESO TOTAL DAS NFs: ${kg(r.peso)}`, M + 12, H - 29);
  g.font = "bold 14px Barlow, sans-serif";
  dir(`ENTREGAS: ${r.entregas} · QTD NAS NOTAS: ${r.qtd}`, W - M - 12, H - 29);

  g.fillStyle = cinza; g.font = "11px Barlow, sans-serif"; g.fillText("NC Service · Ficha de viagem · Página 1/1", M, H - 8);
  return new Promise((resolve) => c.toBlob((b) => resolve(b!), "image/png"));
}

export async function baixarImagemViagem(v: Viagem) {
  const blob = await imagemViagem(v);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `viagem-${v.veiculo}-${v.data}.png`; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));

function blobParaDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error("Não foi possível ler a imagem"));
    leitor.readAsDataURL(blob);
  });
}

/** Abre uma página A4 paisagem pronta para salvar como PDF, usando a mesma ficha da imagem. */
export async function imprimirViagem(v: Viagem): Promise<void> {
  const janela = window.open("", "_blank", "width=1200,height=850");
  if (!janela) throw new Error("Pop-up bloqueado");
  try {
    const imagem = await blobParaDataUrl(await imagemViagem(v));
    janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha de viagem ${esc(v.data)}</title>
    <style>
      @page { size: A4 landscape; margin: 0; }
      html, body { margin: 0; padding: 0; width: 297mm; height: 210mm; background: #fff; overflow: hidden; }
      img { display: block; width: 297mm; height: 210mm; }
      @media print { img { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    </style></head><body>
    <img src="${imagem}" alt="Ficha de viagem">
    <script>window.onload = function () { window.focus(); window.print(); };<\/script>
    </body></html>`);
    janela.document.close();
  } catch (e) {
    janela.close();
    throw e;
  }
}

export async function compartilharViagem(v: Viagem) {
  const texto = textoViagem(v);
  const blob = await imagemViagem(v);
  const file = new File([blob], `viagem-${v.veiculo}-${v.data}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: texto }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  // Computador: baixa a imagem paisagem e abre o WhatsApp com o texto.
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank");
}
