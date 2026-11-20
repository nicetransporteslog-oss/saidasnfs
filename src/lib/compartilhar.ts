import { kg, pesoViagem, pesoLiquido, diferenca, contaNf, type Viagem } from "./viagens";

const dataBR = (d: string) => d.split("-").reverse().join("/");

export function textoViagem(v: Viagem) {
  const notas = v.nfs.map((n) => `• NF ${n.nf} — Qtd ${n.qtde || 0} — ${kg(Number(n.peso) || 0)}${n.local ? ` — ${n.local}` : ""} (${n.tipo})${contaNf(n) ? "" : " [não conta]"}`).join("\n");
  return `*NC Service — Viagem ${dataBR(v.data)}*\nVeículo: ${v.veiculo}\nMotorista: ${v.motorista || "—"}\nAjudante: ${v.ajudante || "—"}\nProduto: ${v.produto || "—"}\n\n*Notas fiscais*\n${notas || "—"}\n\nPeso total NFs: ${kg(pesoViagem(v))}\nEntrada: ${kg(v.entrada)} | Saída: ${kg(v.saida)}\nPeso líquido: ${kg(pesoLiquido(v))}\nDiferença: ${kg(diferenca(v.entrada, v.saida, pesoViagem(v)))}\nPaletes: ${v.paletes || 0}\nSituação: ${v.viagem ? "Concluída" : "Em aberto"}${v.obs ? `\n\nObs.: ${v.obs}` : ""}`;
}

function css(nome: string) { return getComputedStyle(document.documentElement).getPropertyValue(nome).trim(); }

/** Desenha um cartão com os dados da viagem e devolve uma imagem PNG. */
export async function imagemViagem(v: Viagem): Promise<Blob> {
  const W = 1080, linhas = v.nfs.length, H = 900 + linhas * 64 + (v.obs ? 170 : 40);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const navy = css("--secondary"), laranja = css("--accent"), azul = css("--primary"), fundo = css("--background"), texto = css("--foreground"), cinza = css("--muted-foreground"), card = css("--card");
  g.fillStyle = fundo; g.fillRect(0, 0, W, H);
  g.fillStyle = navy; g.fillRect(0, 0, W, 170);
  g.fillStyle = laranja; g.fillRect(0, 170, W * 0.33, 10); g.fillStyle = azul; g.fillRect(W * 0.33, 170, W, 10);
  g.fillStyle = card; g.font = "bold 64px 'Barlow Condensed', sans-serif"; g.fillText("NC SERVICE", 60, 95);
  g.font = "32px Barlow, sans-serif"; g.globalAlpha = 0.75; g.fillText(`Viagem ${dataBR(v.data)}`, 60, 145); g.globalAlpha = 1;
  let y = 250;
  const campo = (rot: string, val: string, x: number) => { g.fillStyle = cinza; g.font = "26px Barlow, sans-serif"; g.fillText(rot.toUpperCase(), x, y); g.fillStyle = texto; g.font = "bold 40px Barlow, sans-serif"; g.fillText(val || "—", x, y + 48); };
  campo("Veículo", v.veiculo, 60); campo("Produto", v.produto, 560); y += 120;
  campo("Motorista", v.motorista, 60); campo("Ajudante", v.ajudante, 560); y += 120;
  campo("Entrada", kg(v.entrada), 60); campo("Saída", kg(v.saida), 560); y += 120;
  campo("Peso líquido", kg(pesoLiquido(v)), 60); campo("Diferença", kg(diferenca(v.entrada, v.saida, pesoViagem(v))), 560); y += 130;
  g.fillStyle = navy; g.font = "bold 36px 'Barlow Condensed', sans-serif"; g.fillText("NOTAS FISCAIS", 60, y); y += 20;
  for (const n of v.nfs) {
    y += 64; g.fillStyle = css("--border"); g.fillRect(60, y - 46, W - 120, 2);
    g.fillStyle = texto; g.font = "32px Barlow, sans-serif"; g.globalAlpha = contaNf(n) ? 1 : 0.45; g.fillText(`NF ${n.nf} · Qtd ${n.qtde || 0} · ${n.local || n.tipo}`.slice(0, 46), 60, y);
    g.font = "bold 32px Barlow, sans-serif"; const p = kg(Number(n.peso) || 0); g.fillText(p, W - 60 - g.measureText(p).width, y); g.globalAlpha = 1;
  }
  y += 50;
  g.fillStyle = azul; g.fillRect(60, y, W - 120, 90);
  g.fillStyle = card; g.font = "bold 40px Barlow, sans-serif"; g.fillText("PESO TOTAL NFs", 90, y + 58);
  const t = kg(pesoViagem(v)); g.fillText(t, W - 90 - g.measureText(t).width, y + 58);
  if (v.obs) { y += 150; g.fillStyle = cinza; g.font = "28px Barlow, sans-serif"; g.fillText(`Obs.: ${v.obs}`.slice(0, 70), 60, y); }
  return new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
}

export async function compartilharViagem(v: Viagem) {
  const texto = textoViagem(v);
  const blob = await imagemViagem(v);
  const file = new File([blob], `viagem-${v.veiculo}-${v.data}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: texto }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  // Computador: baixa a imagem e abre o WhatsApp com o texto.
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank");
}
