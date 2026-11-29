/** Processamento de imagem no navegador: PDF -> canvas, recorte do código e captura de tela. */
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { regiaoCodigoBarras, soDigitos } from "./danfe";

const TAMANHO_MAXIMO = 22 * 1024 * 1024;
const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/webp"];
const LADO_MAXIMO = 1800;

export type OrigemImagem = "imagem" | "pdf" | "tela" | "area de transferência" | "câmera";
export type ImagemProcessada = { canvas: HTMLCanvasElement; origem: OrigemImagem };

const ehPdf = (arquivo: File) => arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name);

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Este navegador não permitiu processar a imagem.");
  return ctx;
}

function mensagemArquivo(arquivo: File): string {
  if (arquivo.size > TAMANHO_MAXIMO) return "Arquivo muito grande. Use uma imagem ou PDF de até 22 MB.";
  if (!ehPdf(arquivo) && !TIPOS_IMAGEM.includes(arquivo.type) && !/\.(jpe?g|png|webp)$/i.test(arquivo.name)) {
    return "Formato não aceito. Envie JPG, PNG, WEBP ou PDF.";
  }
  return "";
}

async function bitmapParaCanvas(arquivo: File): Promise<HTMLCanvasElement> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(arquivo);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    context2d(canvas).drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas;
  }
  const url = URL.createObjectURL(arquivo);
  try {
    return await urlParaCanvas(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pdfParaCanvas(arquivo: File): Promise<HTMLCanvasElement> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const documento = await pdfjs.getDocument({ data: bytes }).promise;
  try {
    const pagina = await documento.getPage(1);
    const viewport = pagina.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    await pagina.render({ canvas, canvasContext: context2d(canvas), viewport }).promise;
    return canvas;
  } finally {
    void documento.destroy();
  }
}

export async function arquivoParaCanvas(arquivo: File, origem: OrigemImagem = "imagem"): Promise<ImagemProcessada> {
  const aviso = mensagemArquivo(arquivo);
  if (aviso) throw new Error(aviso);
  return { canvas: ehPdf(arquivo) ? await pdfParaCanvas(arquivo) : await bitmapParaCanvas(arquivo), origem };
}

export async function urlParaCanvas(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const imagem = new Image();
    imagem.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = imagem.naturalWidth;
      canvas.height = imagem.naturalHeight;
      context2d(canvas).drawImage(imagem, 0, 0);
      resolve(canvas);
    };
    imagem.onerror = () => reject(new Error("Não foi possível abrir a imagem. Selecione outro arquivo."));
    imagem.src = url;
  });
}

/** Reduz a imagem antes de enviar ao modelo, mantendo fundo branco para PDFs transparentes. */
export function canvasParaJpeg(canvas: HTMLCanvasElement, qualidade = 0.84): string {
  const escala = Math.min(1, LADO_MAXIMO / Math.max(canvas.width, canvas.height));
  const saida = document.createElement("canvas");
  saida.width = Math.max(1, Math.round(canvas.width * escala));
  saida.height = Math.max(1, Math.round(canvas.height * escala));
  const ctx = context2d(saida);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, saida.width, saida.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, saida.width, saida.height);
  return saida.toDataURL("image/jpeg", qualidade);
}

/** Congela o quadro atual da câmera em um canvas para o mesmo fluxo de OCR. */
export function videoParaCanvas(video: HTMLVideoElement): HTMLCanvasElement {
  if (!video.videoWidth || !video.videoHeight) throw new Error("Aguarde a imagem da câmera antes de capturar.");
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  context2d(canvas).drawImage(video, 0, 0);
  return canvas;
}

/** Recorta o topo direito, amplia e aumenta o contraste para facilitar a leitura do código. */
export function recortarCodigoBarras(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const { x, y, largura, altura } = regiaoCodigoBarras(canvas.width, canvas.height);
  const recorte = document.createElement("canvas");
  recorte.width = largura * 2;
  recorte.height = altura * 2;
  const ctx = context2d(recorte);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, recorte.width, recorte.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, x, y, largura, altura, 0, 0, recorte.width, recorte.height);

  const imagem = ctx.getImageData(0, 0, recorte.width, recorte.height);
  const dados = imagem.data;
  let soma = 0;
  for (let i = 0; i < dados.length; i += 4) soma += (dados[i] ?? 0) * 0.3 + (dados[i + 1] ?? 0) * 0.59 + (dados[i + 2] ?? 0) * 0.11;
  const media = soma / (dados.length / 4);
  for (let i = 0; i < dados.length; i += 4) {
    const brilho = (dados[i] ?? 0) * 0.3 + (dados[i + 1] ?? 0) * 0.59 + (dados[i + 2] ?? 0) * 0.11;
    const valor = Math.max(0, Math.min(255, Math.round((brilho - media) * 1.45 + 150)));
    dados[i] = valor;
    dados[i + 1] = valor;
    dados[i + 2] = valor;
  }
  ctx.putImageData(imagem, 0, 0);
  return recorte;
}

/** Tenta o recorte superior e depois a página inteira; falha silenciosamente se não houver código. */
export async function lerCodigoBarras(recorte: HTMLCanvasElement, completa?: HTMLCanvasElement | null): Promise<string> {
  const { BrowserMultiFormatReader } = await import("@zxing/browser");
  const leitor = new BrowserMultiFormatReader();
  for (const canvas of [recorte, completa]) {
    if (!canvas) continue;
    try {
      const texto = leitor.decodeFromCanvas(canvas).getText().trim();
      if (texto) return soDigitos(texto) || texto;
    } catch {
      /* tenta a próxima região */
    }
  }
  return "";
}

type VideoComQuadro = HTMLVideoElement & { requestVideoFrameCallback?: (callback: () => void) => number };

/** Espera metadados, reprodução e um quadro realmente decodificado antes de desenhar. */
function aguardarQuadro(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    let concluido = false;
    const temporizador = window.setTimeout(() => falhar(new Error("A captura de tela demorou para iniciar. Tente novamente.")), 12000);
    const limpar = () => window.clearTimeout(temporizador);
    const concluir = () => { if (!concluido) { concluido = true; limpar(); resolve(); } };
    const falhar = (erro: Error) => { if (!concluido) { concluido = true; limpar(); reject(erro); } };

    const iniciar = () => {
      void video.play().then(() => {
        const comQuadro = video as VideoComQuadro;
        if (typeof comQuadro.requestVideoFrameCallback === "function") {
          comQuadro.requestVideoFrameCallback(() => window.setTimeout(concluir, 150));
        } else {
          requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(concluir, 150)));
        }
      }).catch(() => falhar(new Error("Não foi possível iniciar a captura de tela.")));
    };

    if (video.readyState >= 2 && video.videoWidth) iniciar();
    else video.addEventListener("loadedmetadata", iniciar, { once: true });
  });
}

/** Detecta quadro preto/transparente, comum ao capturar uma janela antes do primeiro desenho. */
function quadroVazio(canvas: HTMLCanvasElement): boolean {
  const mini = document.createElement("canvas");
  mini.width = 32;
  mini.height = 32;
  const ctx = context2d(mini);
  ctx.drawImage(canvas, 0, 0, mini.width, mini.height);
  const dados = ctx.getImageData(0, 0, mini.width, mini.height).data;
  for (let i = 0; i < dados.length; i += 4) {
    if ((dados[i + 3] ?? 0) > 0 && ((dados[i] ?? 0) > 12 || (dados[i + 1] ?? 0) > 12 || (dados[i + 2] ?? 0) > 12)) return false;
  }
  return true;
}

export async function capturarTela(): Promise<HTMLCanvasElement> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error("Captura de tela indisponível neste navegador. Use Enviar arquivo ou salve a DANFE em PDF pela impressão.");
  }
  let stream: MediaStream | null = null;
  let video: HTMLVideoElement | null = null;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.srcObject = stream;
    /** Alguns navegadores só entregam quadros se o elemento estiver no documento. */
    video.style.cssText = "position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    document.body.appendChild(video);

    await aguardarQuadro(video);
    if (!video.videoWidth || !video.videoHeight) throw new Error("Não foi possível capturar a tela. Tente enviar o arquivo.");

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = context2d(canvas);
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      ctx.drawImage(video, 0, 0);
      if (!quadroVazio(canvas)) return canvas;
      await new Promise((resolve) => window.setTimeout(resolve, 300));
    }
    throw new Error("A janela capturada veio em branco. Deixe a nota visível na janela escolhida e tente novamente.");
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "";
    if (/NotAllowed|denied|cancel|abort|permission/i.test(mensagem)) {
      throw new Error("Captura cancelada. Você pode enviar o arquivo, colar a imagem ou imprimir a DANFE em PDF.");
    }
    throw erro;
  } finally {
    if (video?.parentNode) video.parentNode.removeChild(video);
    stream?.getTracks().forEach((faixa) => faixa.stop());
  }
}

export async function copiarTexto(texto: string): Promise<void> {
  if (!navigator.clipboard?.writeText) throw new Error("Área de transferência indisponível neste navegador.");
  await navigator.clipboard.writeText(texto);
}

export function baixarDataUrl(dataUrl: string, nome: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
