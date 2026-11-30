import { kg, kgComSinal, pesoViagem, pesoLiquido, diferencaViagem, contaNf, formatarPlaca, nfsValidas, ordenarNotasPorEntrega, semNumeroNF, type Viagem, type NF } from "./viagens";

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
Diferença: ${kgComSinal(r.diferenca)}
Paletes: ${v.paletes || 0} | Perfil: ${v.perfil || "—"} | NF p/ acompanhar: ${v.nfAcompanhar || "—"}
Celular: ${simNao(!!v.celular)} | Cartão: ${simNao(!!v.cartao)} | Rastreado: ${simNao(!!v.rastreado)} | Viagem longa: ${simNao(!!v.viagemLonga)}
Faturada por: ${v.faturadaPor || "—"}${resumoAbastecimento(v) ? `\nAbastecimento: ${resumoAbastecimento(v)}` : ""}${v.obs ? `\nObs.: ${v.obs}` : ""}`;
}

function caminhoArredondado(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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

function caminhoTopoArredondado(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const raio = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + raio);
  g.quadraticCurveTo(x, y, x + raio, y);
  g.lineTo(x + w - raio, y);
  g.quadraticCurveTo(x + w, y, x + w, y + raio);
  g.lineTo(x + w, y + h);
  g.closePath();
}

/** Corta o texto para caber na largura disponível, com reticências. */
function cortar(g: CanvasRenderingContext2D, valor: string, largura: number): string {
  const s = String(valor ?? "").trim();
  if (!s) return "—";
  if (g.measureText(s).width <= largura) return s;
  let fim = s.length;
  while (fim > 1 && g.measureText(`${s.slice(0, fim)}…`).width > largura) fim -= 1;
  return `${s.slice(0, fim)}…`;
}

/** Quebra observações longas em até duas linhas dentro da folha. */
function quebrar(g: CanvasRenderingContext2D, valor: string, largura: number, limite = 2): string[] {
  const palavras = String(valor ?? "").trim().toLocaleUpperCase("pt-BR").split(/\s+/).filter(Boolean);
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of palavras) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (atual && g.measureText(tentativa).width > largura && linhas.length < limite - 1) {
      linhas.push(atual);
      atual = palavra;
    } else {
      atual = tentativa;
    }
  }
  if (atual) linhas.push(cortar(g, atual, largura));
  return linhas.length ? linhas : ["—"];
}

/** Placa do veículo igual à da interface: moldura preta, faixa azul e bandeira. */
function desenharPlaca(g: CanvasRenderingContext2D, x: number, y: number, texto: string) {
  const w = 92;
  const h = 30;
  g.fillStyle = "#ffffff"; g.fillRect(x, y, w, h);
  g.strokeStyle = "#000000"; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
  g.fillStyle = "#0b2a4a"; g.fillRect(x + 1.5, y + 1.5, w - 3, 10);
  g.fillStyle = "#ffffff"; g.font = "bold 7px Barlow, sans-serif"; g.fillText("FROTA", x + 5, y + 8.5);
  g.fillStyle = "#009c3b"; g.fillRect(x + w - 17, y + 3, 7, 7);
  g.fillStyle = "#ffdf00"; g.fillRect(x + w - 15, y + 4.5, 4, 4);
  g.fillStyle = "#111827"; g.font = "bold 14px ui-monospace, monospace";
  g.fillText(formatarPlaca(texto).slice(0, 9), x + 5, y + 24);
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

/** Desenha a mesma ficha exibida no sistema em uma folha A4 retrato (794 x 1123). */
export async function imagemViagem(v: Viagem): Promise<Blob> {
  if (document.fonts?.ready) await document.fonts.ready;
  const r = resumo(v);
  const nfs = ordenarNotasPorEntrega(v.nfs);
  const W = 794;
  const H = 1123;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;

  const azul = "#0b2a4a";
  const preto = "#000000";
  const branco = "#ffffff";
  const amarelo = "#fde047";
  const vermelho = "#dc2626";
  const cinzaTexto = "#1f2937";
  const M = 16;
  const x0 = M;
  const y0 = M;
  const cw = W - M * 2;
  const ch = H - M * 2;
  const x = x0 + 12;
  const larguraCorpo = cw - 24;
  const direita = x0 + cw - 12;
  const dir = (s: string, px: number, py: number) => g.fillText(s, px - g.measureText(s).width, py);
  const linha = (py: number, cor = azul, espessura = 2) => {
    g.strokeStyle = cor; g.lineWidth = espessura;
    g.beginPath(); g.moveTo(x, py); g.lineTo(x + larguraCorpo, py); g.stroke();
  };

  g.fillStyle = branco; g.fillRect(0, 0, W, H);
  caminhoArredondado(g, x0, y0, cw, ch, 12);
  g.fillStyle = branco; g.fill();

  const alturaCabecalho = 118;
  caminhoTopoArredondado(g, x0, y0, cw, alturaCabecalho, 12);
  g.fillStyle = azul; g.fill();

  // Cabeçalho em três linhas: título, identificação e totais — sempre dentro da A4 retrato.
  g.fillStyle = branco;
  g.font = "bold 19px 'Barlow Condensed', sans-serif";
  g.fillText(`VIAGEM ${dataBR(v.data)}`, x, y0 + 25);
  g.textAlign = "right";
  g.font = "bold 9px Barlow, sans-serif";
  g.fillText("NC SERVICE · FICHA DE VIAGEM", direita, y0 + 24);
  g.textAlign = "left";

  desenharPlaca(g, x, y0 + 36, v.veiculo);
  desenharPessoa(g, x + 110, y0 + 39, branco);
  g.font = "bold 12px Barlow, sans-serif";
  g.fillText(cortar(g, v.motorista || "—", 130), x + 130, y0 + 53);
  desenharPessoa(g, x + 270, y0 + 39, branco, amarelo);
  g.fillText(cortar(g, v.ajudante || "—", 130), x + 290, y0 + 53);
  g.font = "bold 11px Barlow, sans-serif";
  g.fillText(cortar(g, (v.produto || "SEM PRODUTO").toUpperCase(), 160), x + 448, y0 + 53);

  const larguraTotal = (larguraCorpo - 16) / 3;
  ([
    ["Peso total NFs", kg(r.peso)],
    ["Amarrados", String(r.qtd)],
    ["Total de NFs", String(v.nfs.length)],
  ] as const).forEach(([rotulo, valor], i) => {
    const px = x + i * (larguraTotal + 8);
    const base = y0 + 86;
    caminhoArredondado(g, px, base - 16, larguraTotal, 34, 4);
    g.fillStyle = "rgba(0, 0, 0, 0.55)"; g.fill();
    g.fillStyle = branco; g.font = "bold 9px Barlow, sans-serif";
    g.fillText(cortar(g, rotulo.toUpperCase(), larguraTotal - 12), px + 6, base - 2);
    g.font = "bold 18px 'Barlow Condensed', sans-serif";
    g.fillText(cortar(g, valor, larguraTotal - 12), px + 6, base + 14);
  });

  // Corpo: quatro pesos, oito detalhes, observações e a tabela de notas.
  let y = y0 + alturaCabecalho + 14;
  const campo = (rotulo: string, valor: string, px: number, cor = preto, tamanho = 16) => {
    g.fillStyle = preto; g.font = "bold 10px Barlow, sans-serif"; g.fillText(cortar(g, rotulo.toUpperCase(), larguraCorpo / 4 - 6), px, y);
    g.fillStyle = cor; g.font = `bold ${tamanho}px 'Barlow Condensed', sans-serif`; g.fillText(cortar(g, valor || "—", larguraCorpo / 4 - 6), px, y + 18);
  };
  const passo4 = larguraCorpo / 4;
  campo("Peso entrada", kg(v.entrada), x);
  campo("Peso saída", kg(v.saida), x + passo4);
  campo("Peso líquido", kg(r.liquido), x + passo4 * 2);
  campo("Diferença", kgComSinal(r.diferenca), x + passo4 * 3, r.diferenca >= 0 ? "#3b82f6" : vermelho, 22);
  y += 30;
  linha(y);
  y += 14;

  const passo8 = larguraCorpo / 8;
  const detalhe = (rotulo: string, valor: string, px: number, largura = passo8) => {
    g.fillStyle = preto; g.font = "bold 9px Barlow, sans-serif"; g.fillText(cortar(g, rotulo.toUpperCase(), largura - 4), px, y);
    g.fillStyle = preto; g.font = "bold 11px Barlow, sans-serif"; g.fillText(cortar(g, valor || "—", largura - 6), px, y + 14);
  };
  detalhe("Paletes", String(v.paletes || 0), x);
  detalhe("Perfil", v.perfil, x + passo8);
  detalhe("NF p/ acompanhar", v.nfAcompanhar || "", x + passo8 * 2);
  detalhe("Faturada por", v.faturadaPor || "", x + passo8 * 3);
  detalhe("Celular", simNao(!!v.celular), x + passo8 * 4);
  detalhe("Cartão", simNao(!!v.cartao), x + passo8 * 5);
  detalhe("Rastreado", simNao(!!v.rastreado), x + passo8 * 6);
  detalhe("Viagem longa", simNao(!!v.viagemLonga), x + passo8 * 7);
  y += 24;
  linha(y);
  y += 12;

  const abastecimento = resumoAbastecimento(v);
  if (abastecimento) {
    detalhe("Abastecimento", abastecimento, x, larguraCorpo);
    y += 22;
    linha(y);
    y += 12;
  }
  if (v.obs) {
    g.fillStyle = preto; g.font = "bold 10px Barlow, sans-serif";
    for (const parte of quebrar(g, `OBS.: ${v.obs}`, larguraCorpo)) {
      g.fillText(parte, x, y);
      y += 13;
    }
    y += 6;
    linha(y);
    y += 12;
  }

  const alturaCabecalhoTabela = 18;
  g.fillStyle = branco; g.fillRect(x, y, larguraCorpo, alturaCabecalhoTabela);
  const xNf = x + 2;
  const xQtd = x + 62;
  const xFat = x + 118;
  const xLocal = x + 232;
  const xPeso = x + 602;
  const xEnt = x + 616;
  const xCheck = x + 708;
  g.fillStyle = preto; g.font = "bold 10px Barlow, sans-serif";
  g.fillText("NF", xNf, y + 13);
  g.fillText("QTD", xQtd, y + 13);
  g.fillText("FATURADA POR", xFat, y + 13);
  g.fillText("LOCAL / OBSERVAÇÃO", xLocal, y + 13);
  dir("PESO", xPeso, y + 13);
  g.fillText("ENTREGA", xEnt, y + 13);
  g.fillText("OK", xCheck, y + 13);
  linha(y + alturaCabecalhoTabela);
  y += alturaCabecalhoTabela;

  // Altura das linhas se adapta para manter toda a ficha em uma única página A4 retrato.
  const sigY = H - 24 - 62;
  const fimNotas = sigY - 14;
  const altLinha = Math.max(7, Math.min(18, (fimNotas - y) / Math.max(nfs.length, 1)));
  const tamFonte = Math.max(7, Math.min(11, Math.round(altLinha * 0.78)));

  for (const n of nfs) {
    const semNumero = semNumeroNF(n);
    if (semNumero) { g.fillStyle = amarelo; g.fillRect(x, y, larguraCorpo, altLinha); }
    const corLinha = semNumero ? cinzaTexto : preto;
    g.globalAlpha = !contaNf(n) && !semNumero ? 0.55 : 1;
    const baseLinha = y + Math.max(7, Math.min(altLinha - 1, Math.round(altLinha * 0.8)));
    let pxNf = xNf;
    g.fillStyle = corLinha; g.font = `${tamFonte}px Barlow, sans-serif`;
    if (n.tipoDocumento === "ORÇAMENTO") {
      g.fillStyle = azul; g.fillRect(pxNf, baseLinha - tamFonte, 22, tamFonte + 2);
      g.fillStyle = branco; g.font = `bold ${Math.max(6, tamFonte - 2)}px Barlow, sans-serif`;
      g.fillText("Orç", pxNf + 2, baseLinha);
      pxNf += 25;
      g.fillStyle = corLinha; g.font = `${tamFonte}px Barlow, sans-serif`;
    }
    g.fillText((n.nf || "—").slice(0, 12), pxNf, baseLinha);
    g.fillText(String(Number(n.qtde) || 0), xQtd, baseLinha);
    g.fillText(cortar(g, n.faturadaPor || "—", 108), xFat, baseLinha);
    g.fillText(cortar(g, `${n.local || n.tipo || "—"}${n.obs ? ` · Obs.: ${n.obs}` : ""}`, 340), xLocal, baseLinha);
    g.font = `bold ${tamFonte}px Barlow, sans-serif`;
    dir(kg(Number(n.peso) || 0), xPeso, baseLinha);
    const entrega = numeroEntrega(n);
    const textoEntrega = `${entrega !== "—" ? `Entrega ${entrega}` : n.tipo || "—"}${n.parcial ? " Parcial" : ""}${n.concluida ? " ✓" : ""}`.slice(0, 18);
    g.fillStyle = corLinha; g.font = `${tamFonte}px Barlow, sans-serif`;
    g.fillText(cortar(g, textoEntrega, 84), xEnt, baseLinha);

    const caixa = Math.max(10, Math.min(14, altLinha - 1));
    g.strokeStyle = corLinha; g.lineWidth = 1.2;
    g.strokeRect(xCheck, baseLinha - caixa + 2, caixa, caixa);
    if (n.conferida) {
      g.beginPath();
      g.moveTo(xCheck + 2, baseLinha - caixa / 2 + 3);
      g.lineTo(xCheck + caixa / 2, baseLinha + 1);
      g.lineTo(xCheck + caixa - 1, baseLinha - caixa + 3);
      g.stroke();
    }
    if (!contaNf(n) && !semNumero) {
      g.strokeStyle = corLinha; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x + 2, y + altLinha / 2); g.lineTo(x + larguraCorpo - 2, y + altLinha / 2); g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = "rgba(11, 42, 74, 0.35)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y + altLinha); g.lineTo(x + larguraCorpo, y + altLinha); g.stroke();
    y += altLinha;
  }
  if (nfs.length === 0) {
    g.fillStyle = preto; g.font = "12px Barlow, sans-serif"; g.fillText("Sem notas fiscais.", xNf, y + 14);
  }

  // Assinaturas lado a lado, como na ficha exibida no sistema.
  const metade = (larguraCorpo - 24) / 2;
  g.strokeStyle = preto; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, sigY); g.lineTo(x + metade, sigY);
  g.moveTo(x + metade + 24, sigY); g.lineTo(x + larguraCorpo, sigY);
  g.stroke();
  g.fillStyle = preto; g.font = "bold 11px Barlow, sans-serif";
  g.fillText(`MOTORISTA: ${v.motorista || "—"}`, x, sigY + 15);
  g.fillText(`AJUDANTE: ${v.ajudante || "—"}`, x + metade + 24, sigY + 15);

  caminhoArredondado(g, x0, y0, cw, ch, 12);
  g.strokeStyle = azul; g.lineWidth = 2; g.stroke();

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
  const janela = window.open("", "_blank", "width=900,height=1100");
  if (!janela) throw new Error("Pop-up bloqueado");
  try {
    const imagem = await blobParaDataUrl(await imagemViagem(v));
    janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha de viagem ${esc(v.data)}</title>
    <style>
      @page { size: A4 portrait; margin: 0; }
      html, body { margin: 0; padding: 0; width: 210mm; height: 297mm; background: #fff; overflow: hidden; }
      img { display: block; width: 210mm; height: 297mm; }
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
  // Computador: baixa a imagem A4 retrato e abre o WhatsApp para anexá-la manualmente.
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  window.open("https://web.whatsapp.com/", "_blank");
}
