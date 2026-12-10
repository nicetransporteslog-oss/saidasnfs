import {
  DIVISOES_PROGRAMACAO, pesoCarregado,
  type EntregaProgramacao, type LinhaProgramacao, type TipoProgramacao,
} from "./programacao";

type ProgramacaoCompartilhavel = {
  data: string;
  linhas: LinhaProgramacao[];
  tipos: TipoProgramacao[];
};

const dataBR = (iso: string) => (iso || "").split("-").reverse().join("/");
const texto = (valor: unknown) => String(valor ?? "").trim();

/** Fundo suave com a cor do tipo escolhido para o veículo. */
const comAlpha = (hex: string, alpha: number) => {
  const valor = Number.parseInt(String(hex ?? "").replace("#", ""), 16);
  if (!Number.isFinite(valor)) return "rgba(226,232,240,0.35)";
  return `rgba(${(valor >> 16) & 255}, ${(valor >> 8) & 255}, ${valor & 255}, ${alpha})`;
};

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
    const motorista = `*${texto(linha.motorista) || "—"}*`;
    const ajudante = `*${texto(linha.ajudante) || "—"}*`;
    return `🚚 ${linha.placa} · ${tipo}\n👤 Motorista: ${motorista} · Ajudante: ${ajudante}\nEntregas: ${entregas}${texto(linha.observacao) ? `\nObs.: ${texto(linha.observacao)}` : ""}`;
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

/** Desenha a programação inteira em uma folha A4 paisagem (1123 x 794 px a 96 dpi). */
export async function imagemProgramacao({ data, linhas, tipos }: ProgramacaoCompartilhavel): Promise<Blob> {
  if (document.fonts?.ready) await document.fonts.ready;
  const W = 1123;
  const H = 794;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const azul = "#10201d";
  const borda = "#cbd5e1";
  const cinza = "#475569";
  const M = 18;
  const x0 = M;
  const y0 = M;
  const cw = W - M * 2;
  const ch = H - M * 2;
  const larguraTabela = cw - 16;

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
    { rotulo: "MOTORISTA", x: x, w: 120 },
    { rotulo: "AJUDANTE", x: x + 120, w: 120 },
    { rotulo: "TIPO / LOCAL", x: x + 240, w: 105 },
    ...DIVISOES_PROGRAMACAO.map((_, i) => ({ rotulo: `ENTREGA ${i + 1}`, x: x + 345 + i * 150, w: 150 })),
    { rotulo: "OBSERVAÇÃO", x: x + 945, w: 126 },
  ];

  const cabecalhoTabelaY = y0 + cabecalho + 10;
  const alturaCabecalhoTabela = 25;
  g.fillStyle = "#eef2f7";
  g.fillRect(x, cabecalhoTabelaY, larguraTabela, alturaCabecalhoTabela);
  g.font = "bold 9px Barlow, sans-serif";
  g.textAlign = "center";
  for (const coluna of colunas) {
    g.fillStyle = azul;
    g.fillText(cortar(g, coluna.rotulo, coluna.w - 6), coluna.x + coluna.w / 2, cabecalhoTabelaY + 16);
  }
  g.textAlign = "left";
  g.strokeStyle = borda; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x, cabecalhoTabelaY + alturaCabecalhoTabela); g.lineTo(x + larguraTabela, cabecalhoTabelaY + alturaCabecalhoTabela); g.stroke();

  const inicioLinhas = cabecalhoTabelaY + alturaCabecalhoTabela;
  const fimLinhas = y0 + ch - 30;
  const alturaLinha = (fimLinhas - inicioLinhas) / 15;

  linhas.slice(0, 15).forEach((linha, i) => {
    const y = inicioLinhas + i * alturaLinha;
    const tipo = tipos.find((t) => t.nome === linha.tipoLocal);
    g.fillStyle = i % 2 === 1 ? "#f8fafc" : "#ffffff";
    g.fillRect(x, y, larguraTabela, alturaLinha);
    if (tipo) {
      g.fillStyle = comAlpha(tipo.fundo, 0.1);
      g.fillRect(x, y, larguraTabela, alturaLinha);
      g.fillStyle = tipo.fundo;
      g.fillRect(x, y, 3, alturaLinha);
    }

    // Placa em destaque, centralizada acima dos demais dados do veículo.
    g.textAlign = "center";
    g.fillStyle = "#0f172a";
    g.font = "bold 14px 'Barlow Condensed', sans-serif";
    g.fillText(cortar(g, linha.placa, larguraTabela - 220), x + larguraTabela / 2, y + 14);
    const totalPeso = pesoCarregado(linha);
    if (totalPeso > 0) {
      g.textAlign = "right";
      g.fillStyle = "#0f766e";
      g.font = "bold 9px Barlow, sans-serif";
      g.fillText(cortar(g, pesoLegivel(String(totalPeso)), 120), x + larguraTabela - 6, y + 13);
    }
    g.textAlign = "left";
    g.strokeStyle = "#e2e8f0"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y + 18); g.lineTo(x + larguraTabela, y + 18); g.stroke();

    // Motorista e ajudante em destaque, centralizados nas respectivas colunas.
    g.textAlign = "center";
    g.font = "bold 13px Barlow, sans-serif";
    g.fillStyle = azul;
    g.fillText(cortar(g, linha.motorista, 114), x + 60, y + 32);
    g.fillText(cortar(g, linha.ajudante, 114), x + 180, y + 32);

    const nomeTipo = cortar(g, tipo?.nome || "—", 95);
    g.font = "bold 8px Barlow, sans-serif";
    const larguraBadge = Math.min(99, g.measureText(nomeTipo).width + 10);
    const xBadge = x + 240 + (105 - larguraBadge) / 2;
    arredondado(g, xBadge, y + 23, larguraBadge, 16, 4);
    g.fillStyle = tipo?.fundo || "#e2e8f0";
    g.fill();
    g.fillStyle = tipo?.texto || "#0f172a";
    g.fillText(nomeTipo, xBadge + larguraBadge / 2, y + 35);

    // Entregas em negrito, maior e centralizadas em cada coluna.
    g.font = "bold 10px Barlow, sans-serif";
    g.textAlign = "center";
    linha.entregas.slice(0, 4).forEach((valor, j) => {
      const entrega = entregaLike(valor);
      const centro = x + 345 + j * 150 + 75;
      g.fillStyle = "#0f172a";
      g.fillText(cortar(g, entrega.local, 142), centro, y + 30);
      const kg = pesoLegivel(entrega.peso);
      if (kg) {
        g.fillStyle = "#0f766e";
        g.font = "bold 9px Barlow, sans-serif";
        g.fillText(cortar(g, kg, 142), centro, y + 40);
        g.font = "bold 10px Barlow, sans-serif";
      } else {
        const [, resto] = duasLinhas(g, entrega.local, 142);
        if (resto) {
          g.fillStyle = cinza;
          g.font = "bold 8px Barlow, sans-serif";
          g.fillText(cortar(g, resto, 142), centro, y + 40);
          g.font = "bold 10px Barlow, sans-serif";
        }
      }
    });
    g.textAlign = "left";

    g.font = "bold 8px Barlow, sans-serif";
    g.fillStyle = cinza;
    g.textAlign = "center";
    const [obs1, obs2] = duasLinhas(g, linha.observacao, 120);
    g.fillText(cortar(g, obs1, 120), x + 1008, y + 29);
    if (obs2) g.fillText(cortar(g, obs2, 120), x + 1008, y + 39);
    g.textAlign = "left";

    g.fillStyle = "#e2e8f0";
    g.fillRect(x, y + alturaLinha - 1, larguraTabela, 1);
  });

  g.fillStyle = cinza;
  g.font = "8px Barlow, sans-serif";
  g.fillText("Documento gerado automaticamente · 1 de 1", x, y0 + ch - 10);
  g.textAlign = "right";
  g.fillText(dataBR(data), x + larguraTabela, y0 + ch - 10);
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

/** Abre o conteúdo em uma página A4 paisagem pronta para salvar como PDF. */
export async function imprimirProgramacao(dados: ProgramacaoCompartilhavel): Promise<void> {
  const janela = window.open("", "_blank", "width=1200,height=850");
  if (!janela) throw new Error("Pop-up bloqueado");
  try {
    const imagem = await blobParaDataUrl(await imagemProgramacao(dados));
    janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Programação ${dados.data}</title>
    <style>
      @page { size: A4 landscape; margin: 0; }
      html, body { margin: 0; padding: 0; width: 297mm; height: 210mm; background: #fff; overflow: hidden; }
      img { display: block; width: 297mm; height: 210mm; }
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
