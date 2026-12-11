/** Imagem do resumo de peso expedido por dia, no padrão visual do dashboard, em A4 paisagem. */

export type LinhaPesoDia = { data: string; peso: number; nfs: number; viagens: number; veiculos: number };
export type ResumoPesoDia = {
  linhas: LinhaPesoDia[];
  totalPeso: number;
  totalNfs: number;
  totalQtde: number;
  viagens: number;
  clientes: number;
  motoristas: number;
};

const fmt = (n: number, dec = 0) => Number(n).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Saudação de acordo com o horário local, usada na legenda da imagem. */
export function frasePorHorario() {
  const h = new Date().getHours();
  const saudacao = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  return `${saudacao}! Segue informações de peso expedido.`;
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

export async function imagemPesoPorDia(r: ResumoPesoDia): Promise<Blob> {
  if (document.fonts?.ready) await document.fonts.ready;

  const W = 1123;
  const H = 794;
  const M = 32;
  const inicioTabela = 300;
  const limiteTabela = H - 70;
  const alturaLinha = Math.max(9, Math.min(28, (limiteTabela - inicioTabela - 42) / Math.max(r.linhas.length, 1)));
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const branco = "#ffffff";
  const cinza = "#c7d2dd";
  const laranja = "#f07d00";
  const ciano = "#3e97ff";
  const magenta = "#f1416c";

  // Fundo escuro com brilho vibrante, igual ao dashboard.
  g.fillStyle = "#080b1a"; g.fillRect(0, 0, W, H);
  const brilho1 = g.createRadialGradient(W, 0, 10, W, 0, 620);
  brilho1.addColorStop(0, "rgba(241,65,108,0.28)"); brilho1.addColorStop(1, "rgba(241,65,108,0)");
  g.fillStyle = brilho1; g.fillRect(0, 0, W, H);
  const brilho2 = g.createRadialGradient(0, 120, 10, 0, 120, 620);
  brilho2.addColorStop(0, "rgba(62,151,255,0.20)"); brilho2.addColorStop(1, "rgba(62,151,255,0)");
  g.fillStyle = brilho2; g.fillRect(0, 0, W, H);

  // Cabeçalho.
  const cabecalho = g.createLinearGradient(0, 0, W, 130);
  cabecalho.addColorStop(0, "#002e5f"); cabecalho.addColorStop(0.58, "#083c72"); cabecalho.addColorStop(1, "#0b3f78");
  g.save();
  caminhoArredondado(g, 0, 0, W, 130, 18);
  g.fillStyle = cabecalho; g.fill();
  g.restore();
  g.fillStyle = branco;
  g.font = "bold 34px 'Barlow Condensed', 'Segoe UI', sans-serif";
  g.fillText("PESO EXPEDIDO POR DIA", M, 56);
  g.font = "bold 18px 'Barlow', 'Segoe UI', sans-serif";
  g.fillText(frasePorHorario(), M, 90);
  const primeiro = r.linhas[0];
  const ultimo = r.linhas[r.linhas.length - 1];
  const periodo = primeiro && ultimo ? `${dataBR(primeiro.data)} a ${dataBR(ultimo.data)}` : "Sem dados no filtro";
  g.font = "13px 'Barlow', 'Segoe UI', sans-serif";
  g.fillStyle = "rgba(255,255,255,0.88)";
  g.fillText(`NC Service · Dashboard de Expedição · ${periodo}`, M, 116);
  g.fillStyle = laranja;
  g.fillRect(M, 124, 120, 4);
  g.fillStyle = ciano;
  g.fillRect(M + 126, 124, 70, 4);
  g.fillStyle = magenta;
  g.fillRect(M + 202, 124, 45, 4);

  // Cards com os totais do período.
  const cartoes = [
    { rotulo: "PESO TOTAL", valor: `${fmt(r.totalPeso, 2)} kg`, cor: laranja },
    { rotulo: "VIAGENS", valor: fmt(r.viagens), cor: ciano },
    { rotulo: "NOTAS FISCAIS", valor: fmt(r.totalNfs), cor: "#ffc700" },
    { rotulo: "VOLUMES", valor: fmt(r.totalQtde), cor: "#50cd89" },
  ];
  const larguraCartao = (W - M * 2 - 3 * 14) / 4;
  cartoes.forEach((cartao, i) => {
    const x = M + i * (larguraCartao + 14);
    g.save();
    caminhoArredondado(g, x, 170, larguraCartao, 80, 12);
    g.fillStyle = "rgba(255,255,255,0.09)"; g.fill();
    g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 1; g.stroke();
    g.restore();
    g.fillStyle = cartao.cor;
    g.fillRect(x, 170, 4, 80);
    g.fillStyle = cinza;
    g.font = "bold 11px 'Barlow', 'Segoe UI', sans-serif";
    g.fillText(cartao.rotulo, x + 14, 192);
    g.fillStyle = branco;
    g.font = "bold 22px 'Barlow Condensed', 'Segoe UI', sans-serif";
    g.fillText(cartao.valor, x + 14, 226);
  });
  g.fillStyle = cinza;
  g.font = "13px 'Barlow', 'Segoe UI', sans-serif";
  g.fillText(`Clientes atendidos: ${fmt(r.clientes)}   ·   Motoristas ativos: ${fmt(r.motoristas)}`, M, 272);

  // Tabela dia a dia.
  const direita = W - M;
  const xData = M;
  const xPeso = M + 300;
  const xViagens = M + 560;
  const xNfs = M + 760;
  const xVeiculos = M + 940;
  const dir = (s: string, px: number, py: number) => g.fillText(s, px - g.measureText(s).width, py);

  g.fillStyle = "rgba(255,255,255,0.10)";
  g.fillRect(M, inicioTabela, W - M * 2, 42);
  g.fillStyle = branco;
  g.font = "bold 12px 'Barlow', 'Segoe UI', sans-serif";
  g.fillText("DATA", xData + 12, inicioTabela + 27);
  dir("PESO (KG)", xPeso, inicioTabela + 27);
  dir("VIAGENS", xViagens, inicioTabela + 27);
  dir("NFS", xNfs, inicioTabela + 27);
  dir("VEÍCULOS", xVeiculos, inicioTabela + 27);

  r.linhas.forEach((linha, i) => {
    const y = inicioTabela + 42 + i * alturaLinha;
    if (i % 2 === 0) { g.fillStyle = "rgba(255,255,255,0.045)"; g.fillRect(M, y, W - M * 2, alturaLinha); }
    const base = y + Math.max(11, Math.min(alturaLinha - 2, alturaLinha * 0.7));
    g.font = "bold 12px 'Barlow', 'Segoe UI', sans-serif";
    g.fillStyle = branco;
    g.fillText(dataBR(linha.data), xData + 12, base);
    g.fillStyle = i === 0 ? "#ffffff" : "#eef2f5";
    g.font = "bold 13px 'Barlow Condensed', 'Segoe UI', sans-serif";
    dir(fmt(linha.peso, 2), xPeso, base);
    g.font = "12px 'Barlow', 'Segoe UI', sans-serif";
    dir(fmt(linha.viagens), xViagens, base);
    dir(fmt(linha.nfs), xNfs, base);
    dir(fmt(linha.veiculos), xVeiculos, base);
    g.strokeStyle = "rgba(255,255,255,0.07)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(M, y + alturaLinha); g.lineTo(direita, y + alturaLinha); g.stroke();
  });
  if (r.linhas.length === 0) {
    g.fillStyle = cinza; g.font = "16px 'Barlow', 'Segoe UI', sans-serif";
    g.fillText("Nenhum dia com viagens no filtro selecionado.", M + 12, inicioTabela + 80);
  }

  const rodape = H - 34;
  g.strokeStyle = "rgba(255,255,255,0.18)"; g.lineWidth = 1;
  g.beginPath(); g.moveTo(M, rodape - 18); g.lineTo(direita, rodape - 18); g.stroke();
  g.fillStyle = branco;
  g.font = "bold 17px 'Barlow Condensed', 'Segoe UI', sans-serif";
  g.fillText(`TOTAL DO PERÍODO: ${fmt(r.totalPeso, 2)} kg`, M, rodape + 8);
  g.fillStyle = cinza;
  g.font = "13px 'Barlow', 'Segoe UI', sans-serif";
  dir(`NC Service · ${new Date().toLocaleDateString("pt-BR")}`, direita, rodape + 8);

  return new Promise((resolve) => c.toBlob((b) => resolve(b!), "image/png"));
}
