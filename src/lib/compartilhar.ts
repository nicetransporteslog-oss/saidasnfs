import { kg, pesoViagem, pesoLiquido, diferenca, contaNf, nfsValidas, type Viagem, type NF } from "./viagens";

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
  const notas = v.nfs.map((n) => `• NF ${n.nf} — Entrega ${numeroEntrega(n)} — Qtd ${n.qtde || 0} — ${kg(Number(n.peso) || 0)}${n.local ? ` — ${n.local}` : ""} (${n.tipo})${contaNf(n) ? "" : " [não conta]"}`).join("\n");
  return `*NC Service — Viagem ${dataBR(v.data)}*
Veículo: ${v.veiculo}
Motorista: ${v.motorista || "—"}
Ajudante: ${v.ajudante || "—"}
Produto: ${v.produto || "—"}

*Notas fiscais*
${notas || "—"}

Peso total NFs: ${kg(r.peso)}
Entrada: ${kg(v.entrada)} | Saída: ${kg(v.saida)}
Peso líquido: ${kg(r.liquido)}
Diferença: ${kg(r.diferenca)}
Entregas: ${r.entregas} | Quantidade nas notas: ${r.qtd}
Paletes: ${v.paletes || 0}
Situação: ${v.viagem ? "Concluída" : "Em aberto"}${v.obs ? `\n\nObs.: ${v.obs}` : ""}`;
}

function css(nome: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || fallback;
}

/** Desenha a ficha em formato retrato (A4) e devolve um PNG. */
export async function imagemViagem(v: Viagem): Promise<Blob> {
  const r = resumo(v);
  const W = 820;
  const H = 1060 + v.nfs.length * 58 + (v.obs ? 90 : 0);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;

  const verde = css("--primary", "#0d4d2c");
  const dourado = css("--chart-2", "#b8860b");
  const cinzaEscuro = css("--secondary", "#1f2937");
  const fundo = "#ffffff";
  const texto = "#111827";
  const cinza = "#64748b";
  const linha = "#cbd5e1";

  g.fillStyle = fundo; g.fillRect(0, 0, W, H);
  g.fillStyle = verde; g.fillRect(0, 0, W, 150);
  g.fillStyle = dourado; g.fillRect(0, 150, W * 0.35, 8); g.fillStyle = cinzaEscuro; g.fillRect(W * 0.35, 150, W, 8);
  g.fillStyle = "#ffffff"; g.font = "bold 52px 'Barlow Condensed', sans-serif"; g.fillText("NC SERVICE", 50, 82);
  g.font = "bold 26px Barlow, sans-serif"; g.fillText(`FICHA DE VIAGEM · ${dataBR(v.data)}`, 50, 124);

  let y = 220;
  const campo = (rot: string, val: string, x: number, destaque = false) => {
    g.fillStyle = cinza; g.font = "bold 18px Barlow, sans-serif"; g.fillText(rot.toUpperCase(), x, y);
    g.fillStyle = destaque ? verde : texto; g.font = `bold ${destaque ? 30 : 26}px Barlow, sans-serif`; g.fillText(val || "—", x, y + 36);
  };
  campo("Veículo", v.veiculo, 50); campo("Produto", v.produto, 430); y += 92;
  campo("Motorista", v.motorista, 50); campo("Ajudante", v.ajudante, 430); y += 92;
  campo("Peso entrada", kg(v.entrada), 50, true); campo("Peso saída", kg(v.saida), 430, true); y += 92;
  campo("Peso líquido", kg(r.liquido), 50, true); campo("Diferença", kg(r.diferenca), 430, true); y += 110;

  g.fillStyle = cinzaEscuro; g.font = "bold 26px 'Barlow Condensed', sans-serif"; g.fillText("NOTAS FISCAIS", 50, y);
  y += 30;
  g.fillStyle = "#e2e8f0"; g.fillRect(50, y, W - 100, 40);
  g.fillStyle = texto; g.font = "bold 18px Barlow, sans-serif";
  g.fillText("NF", 62, y + 27); g.fillText("ENTREGA", 190, y + 27); g.fillText("QTD", 330, y + 27); g.fillText("LOCAL", 420, y + 27); g.fillText("PESO", W - 62 - g.measureText("PESO").width, y + 27);
  y += 40;

  for (const n of v.nfs) {
    y += 58;
    g.fillStyle = linha; g.fillRect(50, y + 8, W - 100, 2);
    g.globalAlpha = contaNf(n) ? 1 : 0.45;
    g.fillStyle = texto; g.font = "22px Barlow, sans-serif";
    g.fillText((n.nf || "—").slice(0, 12), 62, y);
    g.fillText(`Entrega ${numeroEntrega(n)}`.slice(0, 16), 190, y);
    g.fillText(String(Number(n.qtde) || 0), 330, y);
    g.fillText((n.local || n.tipo || "—").slice(0, 26), 420, y);
    g.font = "bold 22px Barlow, sans-serif";
    const p = kg(Number(n.peso) || 0); g.fillText(p, W - 62 - g.measureText(p).width, y);
    g.globalAlpha = 1;
  }

  y += 70;
  g.fillStyle = verde; g.fillRect(50, y, W - 100, 76);
  g.fillStyle = "#ffffff"; g.font = "bold 26px Barlow, sans-serif"; g.fillText("PESO TOTAL DAS NFs", 70, y + 48);
  const total = kg(r.peso); g.fillText(total, W - 70 - g.measureText(total).width, y + 48);
  y += 120;
  g.fillStyle = verde; g.font = "bold 24px Barlow, sans-serif";
  g.fillText(`ENTREGAS: ${r.entregas}    ·    QUANTIDADE NAS NOTAS: ${r.qtd}`, 50, y);
  if (v.obs) {
    y += 70; g.fillStyle = cinza; g.font = "20px Barlow, sans-serif"; g.fillText(`Obs.: ${v.obs}`.slice(0, 82), 50, y);
  }
  return new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
}

export async function baixarImagemViagem(v: Viagem) {
  const blob = await imagemViagem(v);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `viagem-${v.veiculo}-${v.data}.png`; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));

/** Abre uma página A4 retrato pronta para salvar como PDF ou imprimir. */
export function imprimirViagem(v: Viagem) {
  const r = resumo(v);
  const linhas = v.nfs.map((n) => `<tr class="${contaNf(n) ? "" : "nao-conta"}">
    <td>${esc(n.nf || "—")}</td><td>Entrega ${esc(numeroEntrega(n))}</td><td>${esc(Number(n.qtde) || 0)}</td>
    <td>${esc(n.local || n.tipo || "—")}</td><td class="dir negrito">${esc(kg(Number(n.peso) || 0))}</td></tr>`).join("");
  const w = window.open("", "_blank", "width=900,height=1200");
  if (!w) throw new Error("Pop-up bloqueado");
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha de viagem ${esc(v.data)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: Barlow, Arial, sans-serif; color: #111827; margin: 0; font-size: 13px; }
    header { background: #0d4d2c; color: #fff; padding: 18px 20px; }
    header h1 { margin: 0; font-size: 26px; letter-spacing: 2px; }
    header p { margin: 4px 0 0; font-size: 14px; }
    .faixa { height: 6px; background: linear-gradient(90deg, #b8860b 0 35%, #1f2937 35% 100%); }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0; border-bottom: 2px solid #1f2937; padding-bottom: 14px; }
    .campo span { display: block; font-size: 9px; font-weight: 700; letter-spacing: 1px; color: #64748b; text-transform: uppercase; }
    .campo strong { display: block; font-size: 15px; color: #0d4d2c; }
    h2 { font-size: 14px; margin: 18px 0 8px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #e2e8f0; font-size: 10px; text-transform: uppercase; text-align: left; padding: 7px 8px; }
    td { border-bottom: 1px solid #cbd5e1; padding: 7px 8px; }
    .dir { text-align: right; } .negrito { font-weight: 700; } .nao-conta { opacity: .5; text-decoration: line-through; }
    .total { margin-top: 14px; background: #0d4d2c; color: #fff; padding: 11px 14px; display: flex; justify-content: space-between; font-weight: 700; }
    .entregas { margin: 14px 0 0; padding: 10px 14px; border: 2px solid #b8860b; color: #0d4d2c; font-weight: 700; }
    .obs { margin-top: 16px; color: #475569; }
    @media print { header { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style></head><body>
  <header><h1>NC SERVICE</h1><p>FICHA DE VIAGEM · ${esc(dataBR(v.data))} · ${esc(v.veiculo)}</p></header>
  <div class="faixa"></div>
  <div class="grid">
    <div class="campo"><span>Motorista</span><strong>${esc(v.motorista || "—")}</strong></div>
    <div class="campo"><span>Produto</span><strong>${esc(v.produto || "—")}</strong></div>
    <div class="campo"><span>Peso entrada</span><strong>${esc(kg(v.entrada))}</strong></div>
    <div class="campo"><span>Peso saída</span><strong>${esc(kg(v.saida))}</strong></div>
    <div class="campo"><span>Peso líquido</span><strong>${esc(kg(r.liquido))}</strong></div>
    <div class="campo"><span>Diferença</span><strong>${esc(kg(r.diferenca))}</strong></div>
  </div>
  <h2>NOTAS FISCAIS</h2>
  <table><thead><tr><th>NF</th><th>Entrega</th><th>Qtd</th><th>Local</th><th class="dir">Peso</th></tr></thead><tbody>${linhas}</tbody></table>
  <div class="total"><span>PESO TOTAL DAS NFs</span><span>${esc(kg(r.peso))}</span></div>
  <p class="entregas">Entregas: ${esc(r.entregas)} &nbsp;·&nbsp; Quantidade nas notas: ${esc(r.qtd)}</p>
  ${v.obs ? `<p class="obs"><strong>Obs.:</strong> ${esc(v.obs)}</p>` : ""}
  <script>window.onload = function () { window.focus(); window.print(); };</script>
  </body></html>`);
  w.document.close();
}

export async function compartilharViagem(v: Viagem) {
  const texto = textoViagem(v);
  const blob = await imagemViagem(v);
  const file = new File([blob], `viagem-${v.veiculo}-${v.data}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: texto }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  // Computador: baixa a imagem retrato e abre o WhatsApp com o texto.
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank");
}
