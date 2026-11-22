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
  const notas = v.nfs.map((n) => `• NF ${n.nf} — Entrega ${numeroEntrega(n)} — Qtd ${n.qtde || 0} — ${kg(Number(n.peso) || 0)}${n.local ? ` — ${n.local}` : ""} (${n.tipo})${n.concluida ? " ✓ concluída" : ""}${n.obs ? ` — Obs.: ${n.obs}` : ""}${contaNf(n) ? "" : " [não conta]"}`).join("\n");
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

/** Desenha a ficha diretamente em uma folha A4 paisagem (1123 x 794 px), com entregas após o peso. */
export async function imagemViagem(v: Viagem): Promise<Blob> {
  const r = resumo(v);
  const W = 1123;
  const H = 794;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;

  const verde = css("--primary", "#0d4d2c");
  const dourado = css("--chart-2", "#b8860b");
  const cinzaEscuro = css("--secondary", "#1f2937");
  const texto = "#111827";
  const cinza = "#64748b";
  const linha = "#cbd5e1";

  g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  g.fillStyle = verde; g.fillRect(0, 0, W, 110);
  g.fillStyle = dourado; g.fillRect(0, 110, W * 0.35, 8); g.fillStyle = cinzaEscuro; g.fillRect(W * 0.35, 110, W, 8);
  g.fillStyle = "#ffffff"; g.font = "bold 46px 'Barlow Condensed', sans-serif"; g.fillText("NC SERVICE", 50, 60);
  g.font = "bold 22px Barlow, sans-serif"; g.fillText(`FICHA DE VIAGEM · ${dataBR(v.data)}`, 50, 94);

  let y = 160;
  const campo = (rot: string, val: string, x: number, destaque = false) => {
    g.fillStyle = cinza; g.font = "bold 16px Barlow, sans-serif"; g.fillText(rot.toUpperCase(), x, y);
    g.fillStyle = destaque ? verde : texto; g.font = `bold ${destaque ? 26 : 22}px Barlow, sans-serif`; g.fillText((val || "—").slice(0, 22), x, y + 32);
  };
  campo("Veículo", v.veiculo, 50); campo("Produto", v.produto, 320); campo("Motorista", v.motorista, 590); campo("Ajudante", v.ajudante, 860);
  y += 80;
  campo("Peso entrada", kg(v.entrada), 50, true); campo("Peso saída", kg(v.saida), 320, true);
  campo("Peso líquido", kg(r.liquido), 590, true); campo("Diferença", kg(r.diferenca), 860, true);
  y += 54;
  g.fillStyle = linha; g.fillRect(50, y, W - 100, 2);
  y += 26;

  g.fillStyle = cinzaEscuro; g.font = "bold 22px 'Barlow Condensed', sans-serif"; g.fillText("NOTAS FISCAIS", 50, y);
  y += 20;
  const alturaCabecalho = 32;
  g.fillStyle = "#e2e8f0"; g.fillRect(50, y, W - 100, alturaCabecalho);
  g.fillStyle = texto; g.font = "bold 17px Barlow, sans-serif";
  const baseCabecalho = y + 22;
  g.fillText("NF", 62, baseCabecalho); g.fillText("ENTREGA", 220, baseCabecalho); g.fillText("QTD", 390, baseCabecalho);
  g.fillText("LOCAL", 500, baseCabecalho); g.fillText("PESO", W - 70 - g.measureText("PESO").width, baseCabecalho);
  y += alturaCabecalho;

  // Altura das linhas se adapta para que tudo caiba em uma unica pagina A4 paisagem.
  const limiteLinhas = H - 174;
  const espacoLinhas = Math.max(60, limiteLinhas - y);
  const altLinha = Math.max(5, Math.min(40, espacoLinhas / Math.max(v.nfs.length, 1)));
  const tamFonte = Math.max(8, Math.min(20, Math.round(altLinha * 0.72)));

  for (const n of v.nfs) {
    g.fillStyle = linha; g.fillRect(50, y + altLinha - 1, W - 100, 1);
    g.globalAlpha = contaNf(n) ? 1 : 0.45;
    g.fillStyle = texto; g.font = `${tamFonte}px Barlow, sans-serif`;
    const baseLinha = y + Math.max(8, Math.min(altLinha - 1, Math.round(altLinha * 0.75)));
    g.fillText((n.nf || "—").slice(0, 14), 62, baseLinha);
    g.fillText(`Entrega ${numeroEntrega(n)}${n.concluida ? " ✓" : ""}`.slice(0, 20), 220, baseLinha);
    g.fillText(String(Number(n.qtde) || 0), 390, baseLinha);
    g.fillText(`${n.local || n.tipo || "—"}${n.obs ? ` · Obs: ${n.obs}` : ""}`.slice(0, 42), 500, baseLinha);
    g.font = `bold ${tamFonte}px Barlow, sans-serif`;
    const p = kg(Number(n.peso) || 0); g.fillText(p, W - 70 - g.measureText(p).width, baseLinha);
    g.globalAlpha = 1;
    y += altLinha;
  }
  if (v.nfs.length === 0) {
    g.fillStyle = cinza; g.font = "17px Barlow, sans-serif"; g.fillText("Sem notas fiscais.", 62, y + 22); y += 36;
  }

  y += 16;
  g.fillStyle = verde; g.fillRect(50, y, W - 100, 56);
  g.fillStyle = "#ffffff"; g.font = "bold 24px Barlow, sans-serif"; g.fillText("PESO TOTAL DAS NFs", 70, y + 36);
  const total = kg(r.peso); g.fillText(total, W - 70 - g.measureText(total).width, y + 36);
  y += 56;

  y += 30;
  g.fillStyle = verde; g.font = "bold 21px Barlow, sans-serif";
  g.fillText(`ENTREGAS: ${r.entregas}    ·    QUANTIDADE NAS NOTAS: ${r.qtd}`, 50, y);

  if (v.obs) {
    y += 30; g.fillStyle = cinza; g.font = "17px Barlow, sans-serif"; g.fillText(`Obs.: ${v.obs}`.slice(0, 130), 50, y);
  }

  g.fillStyle = cinza; g.font = "15px Barlow, sans-serif"; g.fillText("NC Service · Ficha de viagem · Página 1/1", 50, H - 18);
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

/** Abre uma página A4 retrato pronta para salvar como PDF, usando a mesma ficha da imagem. */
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
  // Computador: baixa a imagem retrato e abre o WhatsApp com o texto.
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank");
}
