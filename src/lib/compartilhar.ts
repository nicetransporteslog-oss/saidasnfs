import { kg, pesoViagem, pesoLiquido, diferencaViagem, contaNf, formatarPlaca, nfsValidas, ordenarNotasPorEntrega, semNumeroNF, type Viagem, type NF } from "./viagens";

const dataBR = (d: string) => d.split("-").reverse().join("/");
const numeroEntrega = (n: NF) => (n.tipo.match(/\d+/) ?? [])[0] ?? "—";
const simNao = (valor: boolean) => (valor ? "SIM" : "NÃO");
const reais = (n: number) => `R$ ${Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const resumoAbastecimento = (v: Viagem) => [
  v.litrosCombustivel ? `${v.litrosCombustivel} L` : "",
  v.valorAbastecido ? reais(v.valorAbastecido) : "",
  v.kmAbastecido ? `${v.kmAbastecido} km` : "",
  v.localAbastecimento || "",
  v.formaPagamento || "",
].filter(Boolean).join(" · ");

function resumo(v: Viagem) {
  return {
    peso: pesoViagem(v),
    qtd: nfsValidas(v).reduce((s, n) => s + (Number(n.qtde) || 0), 0),
    liquido: pesoLiquido(v),
    diferenca: diferencaViagem(v),
  };
}

export function textoViagem(v: Viagem) {
  const r = resumo(v);
  const notas = ordenarNotasPorEntrega(v.nfs).map((n) => `• NF ${n.nf} — Qtd ${n.qtde || 0} — ${kg(Number(n.peso) || 0)}${n.local ? ` — ${n.local}` : ""} (${n.tipo})${n.faturadaPor ? ` — Faturada por: ${n.faturadaPor}` : ""}${n.parcial ? " (Parcial)" : ""}${n.concluida ? " ✓ concluída" : ""}${n.obs ? ` — Obs.: ${n.obs}` : ""}${contaNf(n) ? "" : " [não conta]"} — Entrega ${numeroEntrega(n)} — OK: ${n.conferida ? "✓" : "☐"}`).join("\n");
  return `*NC Service — Viagem ${dataBR(v.data)}*
🚚 Veículo: ${formatarPlaca(v.veiculo)}
👤 Motorista: ${v.motorista || "—"}
👷 Ajudante: ${v.ajudante || "—"}
Produto: ${v.produto || "—"}

*Notas fiscais*
${notas || "—"}

Peso total NFs: ${kg(r.peso)} | Qtde. total de NFs: ${v.nfs.length} | Quantidade de amarrados: ${r.qtd}
Entrada: ${kg(v.entrada)} | Saída: ${kg(v.saida)}
Peso líquido: ${kg(r.liquido)}
Diferença: ${kg(r.diferenca)}
Paletes: ${v.paletes || 0} | Perfil: ${v.perfil || "—"} | NF p/ acompanhar: ${v.nfAcompanhar || "—"}
Celular: ${simNao(!!v.celular)} | Cartão: ${simNao(!!v.cartao)} | Rastreado: ${simNao(!!v.rastreado)} | Viagem longa: ${simNao(!!v.viagemLonga)}
Faturada por: ${v.faturadaPor || "—"}${resumoAbastecimento(v) ? `\nAbastecimento: ${resumoAbastecimento(v)}` : ""}${v.obs ? `\nObs.: ${v.obs}` : ""}`;
}

function css(nome: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || fallback;
}

/** Ícone de placa no mesmo estilo da interface, desenhado direto no canvas. */
function desenharPlaca(g: CanvasRenderingContext2D, x: number, y: number, cor: string) {
  g.fillStyle = "#ffffff"; g.fillRect(x, y, 26, 16);
  g.strokeStyle = "#202020"; g.lineWidth = 1.5; g.strokeRect(x, y, 26, 16);
  g.fillStyle = cor; g.fillRect(x + 1.5, y + 1.5, 23, 5);
  g.fillStyle = "#ffffff"; g.font = "bold 5px Barlow, sans-serif"; g.fillText("FROTA", x + 3, y + 5.5);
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
  const nfs = ordenarNotasPorEntrega(v.nfs);
  const W = 1123;
  const H = 794;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;

  const azul = css("--primary", "#1e40af");
  const dourado = css("--chart-2", "#b8860b");
  const cinzaEscuro = css("--secondary", "#1f2937");
  const texto = "#000000";
  const cinza = "#000000";
  const linha = "#cbd5e1";
  const M = 40;
  const dir = (s: string, x: number, y: number) => g.fillText(s, x - g.measureText(s).width, y);

  g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  g.fillStyle = azul; g.fillRect(0, 0, W, 54);
  g.fillStyle = dourado; g.fillRect(0, 54, W * 0.35, 5); g.fillStyle = cinzaEscuro; g.fillRect(W * 0.35, 54, W, 5);
  g.fillStyle = "#ffffff"; g.font = "bold 34px 'Barlow Condensed', sans-serif"; g.fillText("NC SERVICE", M, 38);
  g.font = "bold 16px Barlow, sans-serif"; dir(`FICHA DE VIAGEM · ${dataBR(v.data)}`, W - M, 37);

  // Uma única linha com os oito campos principais.
  let y = 78;
  const campo = (rot: string, val: string, x: number, destaque = false, icone?: (ix: number, iy: number) => void, cor?: string, tam?: number) => {
    g.fillStyle = cinza; g.font = "bold 11px Barlow, sans-serif"; g.fillText(rot.toUpperCase(), x, y);
    if (icone) icone(x, y + 3);
    g.fillStyle = cor ?? (destaque ? azul : texto); g.font = `bold ${tam ?? (destaque ? 17 : 16)}px Barlow, sans-serif`;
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
  campo("Diferença", kg(r.diferenca), M + largura * 7, false, undefined, "#dc2626", 20);
  y += 34;
  g.fillStyle = linha; g.fillRect(M, y, W - M * 2, 2);
  y += 16;

  // Linha compacta com os dados da viagem que ficavam fora da ficha.
  const chip = (rot: string, val: string, x: number, largura: number, yy: number) => {
    g.fillStyle = cinza; g.font = "bold 9px Barlow, sans-serif";
    const rotulo = `${rot}:`;
    g.fillText(rotulo, x, yy);
    const usado = g.measureText(rotulo).width + 3;
    g.fillStyle = texto; g.font = "bold 11px Barlow, sans-serif";
    let valor = String(val || "—");
    while (g.measureText(valor).width > largura - usado && valor.length > 3) valor = valor.slice(0, -2);
    g.fillText(valor, x + usado, yy);
  };
  const passo = (W - M * 2) / 7;
  chip("PAL", String(v.paletes || 0), M, passo, y);
  chip("PERFIL", v.perfil, M + passo, passo, y);
  chip("NF AC.", v.nfAcompanhar || "", M + passo * 2, passo, y);
  chip("CEL", simNao(!!v.celular), M + passo * 3, passo, y);
  chip("CART", simNao(!!v.cartao), M + passo * 4, passo, y);
  chip("RAST", simNao(!!v.rastreado), M + passo * 5, passo, y);
  chip("V. LONGA", simNao(!!v.viagemLonga), M + passo * 6, passo, y);

  const linhaExtra = [
    v.faturadaPor ? `FATURADA POR: ${v.faturadaPor}` : "",
    resumoAbastecimento(v) ? `ABASTECIMENTO: ${resumoAbastecimento(v)}` : "",
    v.obs ? `OBS: ${v.obs}` : "",
  ].filter(Boolean).join("  |  ");
  g.fillStyle = texto; g.font = "bold 11px Barlow, sans-serif";
  g.fillText(linhaExtra.slice(0, 165), M, y + 17);
  y += 34;

  g.fillStyle = texto; g.font = "bold 16px 'Barlow Condensed', sans-serif";
  g.fillText("NOTAS FISCAIS", M, y);
  y += 8;

  const alturaCabecalho = 20;
  g.fillStyle = "#e2e8f0"; g.fillRect(M, y, W - M * 2, alturaCabecalho);
  g.fillStyle = texto; g.font = "bold 13px Barlow, sans-serif";
  const baseCabecalho = y + 14;
  const xNf = M + 6, xQtd = 150, xFat = 210, xLocal = 385, xPeso = 820, xEnt = 880, xCheck = 1000;
  g.fillText("NF", xNf, baseCabecalho);
  g.fillText("QTD", xQtd, baseCabecalho);
  g.fillText("FATURADA POR", xFat, baseCabecalho);
  g.fillText("LOCAL / OBSERVAÇÃO", xLocal, baseCabecalho);
  dir("PESO", xPeso, baseCabecalho);
  g.fillText("ENTREGA", xEnt, baseCabecalho);
  g.fillText("OK", xCheck, baseCabecalho);
  y += alturaCabecalho;

  // Altura das linhas se adapta para manter tudo em uma única página A4 paisagem.
  const fimNotas = H - 148;
  const altLinha = Math.max(6, Math.min(30, (fimNotas - y) / Math.max(nfs.length, 1)));
  const tamFonte = Math.max(9, Math.min(16, Math.round(altLinha * 0.85)));

  for (const n of nfs) {
    if (semNumeroNF(n)) { g.fillStyle = "#fde047"; g.fillRect(M, y, W - M * 2, altLinha); }
    g.fillStyle = linha; g.fillRect(M, y + altLinha - 1, W - M * 2, 1);
    g.globalAlpha = 1;
    g.fillStyle = texto; g.font = `${tamFonte}px Barlow, sans-serif`;
    const baseLinha = y + Math.max(7, Math.min(altLinha - 1, Math.round(altLinha * 0.8)));
    g.fillText((n.nf || "—").slice(0, 12), xNf, baseLinha);
    g.fillText(String(Number(n.qtde) || 0), xQtd, baseLinha);
    g.fillText((n.faturadaPor || "—").slice(0, 20), xFat, baseLinha);
    g.fillText(`${n.local || n.tipo || "—"}${n.obs ? ` · Obs: ${n.obs}` : ""}`.slice(0, 52), xLocal, baseLinha);
    g.font = `bold ${tamFonte}px Barlow, sans-serif`;
    dir(kg(Number(n.peso) || 0), xPeso, baseLinha);
    g.fillStyle = texto; g.font = `${tamFonte}px Barlow, sans-serif`;
    g.fillText(`Entrega ${numeroEntrega(n)}${n.parcial ? " (Parcial)" : ""}`.slice(0, 16), xEnt, baseLinha);
    const tamanhoCaixa = Math.max(10, Math.min(15, altLinha - 1));
    g.strokeStyle = "#000000"; g.lineWidth = 1.8;
    g.strokeRect(xCheck, baseLinha - tamanhoCaixa + 2, tamanhoCaixa, tamanhoCaixa);
    if (n.conferida) {
      g.beginPath();
      g.moveTo(xCheck + 2, baseLinha - tamanhoCaixa / 2 + 3);
      g.lineTo(xCheck + tamanhoCaixa / 2, baseLinha + 1);
      g.lineTo(xCheck + tamanhoCaixa - 1, baseLinha - tamanhoCaixa + 3);
      g.stroke();
    }
    y += altLinha;
  }
  if (nfs.length === 0) {
    g.fillStyle = cinza; g.font = "16px Barlow, sans-serif"; g.fillText("Sem notas fiscais.", xNf, y + 18);
  }

  // Duas linhas para assinatura do motorista e do ajudante.
  const linhaAssinatura = (rotulo: string, nome: string, yy: number) => {
    g.strokeStyle = "#334155"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(M, yy); g.lineTo(W - M, yy); g.stroke();
    g.fillStyle = texto; g.font = "bold 11px Barlow, sans-serif";
    g.fillText(`${rotulo}: ${nome || "—"}`, M, yy + 13);
  };
  linhaAssinatura("Motorista", v.motorista, H - 124);
  linhaAssinatura("Ajudante", v.ajudante, H - 92);

  // Faixa de totais fixa no canto inferior direito: três linhas compactas, no mesmo formato e proporção.
  g.fillStyle = azul; g.fillRect(M, H - 66, W - M * 2, 48);
  const etiqueta = (textoEtiqueta: string, x: number, base: number) => {
    g.font = "bold 11px Barlow, sans-serif";
    const largura = g.measureText(textoEtiqueta).width;
    g.fillStyle = "#000000"; g.fillRect(x, base - 11, largura + 8, 13);
    g.fillStyle = "#ffffff"; g.fillText(textoEtiqueta, x + 4, base);
    return largura + 8;
  };
  ([
    ["PESO TOTAL DAS NFs:", kg(r.peso)],
    ["QUANTIDADE DE AMARRADOS:", String(r.qtd)],
    ["QTDE. TOTAL DE NFs:", String(v.nfs.length)],
  ] as const).forEach(([rotulo, valor], i) => {
    const base = H - 54 - i * 16;
    g.font = "bold 11px Barlow, sans-serif";
    const larguraRotulo = g.measureText(rotulo).width + 8;
    g.font = "bold 15px Barlow, sans-serif";
    const larguraValor = g.measureText(valor).width;
    const x = W - M - 12 - larguraRotulo - 6 - larguraValor;
    const xValor = x + etiqueta(rotulo, x, base) + 6;
    g.fillStyle = "#fde047"; g.font = "bold 15px Barlow, sans-serif";
    g.fillText(valor, xValor, base + 1);
  });

  g.fillStyle = cinza; g.font = "12px Barlow, sans-serif"; g.fillText("NC Service · Ficha de viagem · Página 1/1", M, H - 8);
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
  const blob = await imagemViagem(v);
  const file = new File([blob], `viagem-${v.veiculo}-${v.data}.png`, { type: "image/png" });
  // Compartilha somente a imagem, sem nenhum texto.
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  // Computador: baixa a imagem paisagem e abre o WhatsApp para anexá-la manualmente.
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  window.open("https://web.whatsapp.com/", "_blank");
}
