/** Processamento de imagem no navegador: PDF -> canvas, recorte do código e captura de tela. */
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { regiaoCodigoBarras, soDigitos } from "./danfe";

const TAMANHO_MAXIMO = 22 * 1024 * 1024;
const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/webp"];
/** Mais pixels para não perder a razão social miúda da DANFE ao enviar o arquivo. */
const LADO_MAXIMO = 2400;

export type OrigemImagem = "imagem" | "pdf" | "tela" | "area de transferência" | "câmera" | "xml";
export type ImagemProcessada = { canvas: HTMLCanvasElement; origem: OrigemImagem; texto?: string; paginas?: string[] };

const ehPdf = (arquivo: File) => arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name);
export const ehXml = (arquivo: File) => arquivo.type === "application/xml" || arquivo.type === "text/xml" || /\.xml$/i.test(arquivo.name);

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Este navegador não permitiu processar a imagem.");
  return ctx;
}

function mensagemArquivo(arquivo: File): string {
  if (arquivo.size > TAMANHO_MAXIMO) return "Arquivo muito grande. Use uma imagem, PDF ou XML de até 22 MB.";
  if (!ehPdf(arquivo) && !ehXml(arquivo) && !TIPOS_IMAGEM.includes(arquivo.type) && !/\.(jpe?g|png|webp)$/i.test(arquivo.name)) {
    return "Formato não aceito. Envie JPG, PNG, WEBP, PDF ou XML.";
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

async function pdfParaCanvas(arquivo: File): Promise<{ canvas: HTMLCanvasElement; texto: string; paginas: string[] }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const documento = await pdfjs.getDocument({
    data: bytes,
    /** DANFE escaneada costuma usar JBIG2; sem estes decodificadores a página renderiza em branco. */
    wasmUrl: new URL("pdfjs/", document.baseURI).href,
  }).promise;
  try {
    const paginasTexto: string[] = [];
    const paginas: string[] = [];
    let canvas: HTMLCanvasElement | null = null;
    /** Texto de todas as páginas; imagens das 5 primeiras para cruzar com o OCR. */
    const limiteImagens = Math.min(documento.numPages, 5);
    for (let numero = 1; numero <= documento.numPages; numero++) {
      const pagina = await documento.getPage(numero);
      const conteudo = await pagina.getTextContent();
      const textoPagina = conteudo.items.map((item) => ("str" in item ? item.str : "")).join(" ").trim();
      /** PDF escaneado não tem texto selecionável; não enviamos apenas o rótulo da página. */
      if (textoPagina) paginasTexto.push(`Página ${numero}: ${textoPagina}`);
      if (numero > limiteImagens) continue;
      const viewport = pagina.getViewport({ scale: numero === 1 ? 3 : 2 });
      const paginaCanvas = document.createElement("canvas");
      paginaCanvas.width = Math.max(1, Math.floor(viewport.width));
      paginaCanvas.height = Math.max(1, Math.floor(viewport.height));
      await pagina.render({ canvas: paginaCanvas, canvasContext: context2d(paginaCanvas), viewport }).promise;
      paginas.push(canvasParaJpeg(paginaCanvas, 0.88));
      if (numero === 1) canvas = paginaCanvas;
    }
    if (!canvas) throw new Error("Não foi possível abrir a primeira página do PDF.");
    return { canvas, texto: paginasTexto.join(" ").trim(), paginas };
  } finally {
    void documento.destroy();
  }
}

export async function arquivoParaCanvas(arquivo: File, origem: OrigemImagem = "imagem"): Promise<ImagemProcessada> {
  const aviso = mensagemArquivo(arquivo);
  if (aviso) throw new Error(aviso);
  if (ehXml(arquivo)) throw new Error("XML deve ser lido como dados da nota, não como imagem.");
  if (ehPdf(arquivo)) {
    const pdf = await pdfParaCanvas(arquivo);
    return { canvas: pdf.canvas, origem, texto: pdf.texto, paginas: pdf.paginas };
  }
  return { canvas: await bitmapParaCanvas(arquivo), origem };
}

/** Lê o XML respeitando o encoding declarado; NF-e pode vir em ISO-8859-1. */
export async function arquivoParaTextoXml(arquivo: File): Promise<string> {
  const aviso = mensagemArquivo(arquivo);
  if (aviso) throw new Error(aviso);
  if (!ehXml(arquivo)) throw new Error("Escolha um arquivo XML da nota.");
  const bytes = await arquivo.arrayBuffer();
  const inicio = new Uint8Array(bytes.slice(0, 2));
  /** Alguns sistemas exportam XML em UTF-16; o BOM define a ordem dos bytes. */
  if (inicio[0] === 0xff && inicio[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (inicio[0] === 0xfe && inicio[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  const cabecalho = new TextDecoder("iso-8859-1").decode(bytes.slice(0, 256));
  const declarado = /encoding\s*=\s*["']([\w-]+)["']/i.exec(cabecalho)?.[1]?.toLocaleLowerCase("pt-BR") ?? "utf-8";
  const codificacao = /^(utf-?8|iso-?8859-1|latin1|windows-1252)$/.test(declarado) ? declarado : "utf-8";
  const texto = new TextDecoder(codificacao === "latin1" ? "iso-8859-1" : codificacao).decode(bytes);
  /** Declaração errada é comum: se o UTF-8 gerou caracteres de substituição, tenta windows-1252. */
  if (/^utf-?8$/.test(codificacao) && texto.includes("\uFFFD")) return new TextDecoder("windows-1252").decode(bytes);
  return texto;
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
export function canvasParaJpeg(canvas: HTMLCanvasElement, qualidade = 0.9): string {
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

export type ResultadoCapturaTela = {
  canvas: HTMLCanvasElement;
  /** "window" (janela de outro programa), "browser" (aba) ou "monitor" (tela inteira). */
  superficie: string;
  aviso: string;
};

/** Erro já traduzido para o usuário; não deve ser reembrulhado pelo catch genérico. */
class ErroCaptura extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroCaptura";
  }
}

/** Pede explicitamente uma janela, sem prender a captura à aba atual. */
export function restricoesCapturaJanela(): DisplayMediaStreamOptions {
  return {
    audio: false,
    video: {
      displaySurface: "window",
      preferCurrentTab: false,
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      frameRate: { ideal: 10 },
    } as MediaTrackConstraints & { preferCurrentTab?: boolean },
  };
}

function erroCaptura(erro: unknown): Error {
  if (erro instanceof ErroCaptura) return erro;
  const nome = erro instanceof DOMException ? erro.name : "";
  const texto = erro instanceof Error ? erro.message : "";
  if (nome === "NotAllowedError" || /permission|denied|not allowed/i.test(texto)) {
    return new ErroCaptura("Permissão de captura negada. Permita compartilhar janelas no navegador ou use Ctrl+V / Enviar arquivo.");
  }
  if (nome === "AbortError" || /cancel|abort/i.test(texto)) {
    return new ErroCaptura("Captura cancelada. Você pode enviar o arquivo, colar a imagem ou imprimir a DANFE em PDF.");
  }
  if (nome === "NotFoundError" || /no window|not found/i.test(texto)) {
    return new ErroCaptura("Nenhuma janela foi oferecida pelo navegador. Abra a nota em uma janela visível ou use Ctrl+V / Enviar arquivo.");
  }
  return new ErroCaptura(texto || "Não foi possível iniciar a captura da janela.");
}

async function pedirStream(): Promise<MediaStream> {
  const media = navigator.mediaDevices;
  if (!media?.getDisplayMedia) {
    throw new ErroCaptura("Captura de tela indisponível neste navegador. Use Enviar arquivo ou salve a DANFE em PDF pela impressão.");
  }
  try {
    return await media.getDisplayMedia(restricoesCapturaJanela());
  } catch (erro) {
    const texto = erro instanceof Error ? erro.message : "";
    /** Navegador que não entende as restrições ainda pode capturar com as opções básicas. */
    if (erro instanceof TypeError || /constraint|not supported|unsupported|overconstrained/i.test(texto)) {
      return await media.getDisplayMedia({ video: true, audio: false });
    }
    throw erro;
  }
}

function esperarMetadados(video: HTMLVideoElement, encerrado: Promise<never>): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA && video.videoWidth) return Promise.resolve();
  return Promise.race([
    new Promise<void>((resolve, reject) => {
      const temporizador = window.setTimeout(() => {
        video.removeEventListener("loadedmetadata", pronto);
        video.removeEventListener("error", falha);
        reject(new ErroCaptura("A janela escolhida não respondeu. Verifique se ela está aberta, visível e não minimizada; se persistir, use Ctrl+V."));
      }, 15000);
      const pronto = () => { window.clearTimeout(temporizador); video.removeEventListener("error", falha); resolve(); };
      const falha = () => { window.clearTimeout(temporizador); video.removeEventListener("loadedmetadata", pronto); reject(new ErroCaptura("O navegador não conseguiu ler o vídeo dessa janela. Tente outra janela ou use Ctrl+V.")); };
      video.addEventListener("loadedmetadata", pronto, { once: true });
      video.addEventListener("error", falha, { once: true });
    }),
    encerrado,
  ]);
}

export async function capturarTela(): Promise<ResultadoCapturaTela> {
  let stream: MediaStream | null = null;
  let video: HTMLVideoElement | null = null;
  try {
    stream = await pedirStream();
    const faixa = stream.getVideoTracks()[0];
    if (!faixa || faixa.readyState !== "live" || !stream.getVideoTracks().length) {
      throw new ErroCaptura("O navegador entregou um fluxo vazio. Escolha uma janela com a nota visível ou use Ctrl+V / Enviar arquivo.");
    }
    const encerrado = new Promise<never>((_, rejeitar) => {
      faixa.addEventListener("ended", () => rejeitar(new ErroCaptura("A janela escolhida foi fechada ou minimizada durante a captura. Tente novamente ou use Ctrl+V.")), { once: true });
    });

    video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.srcObject = stream;
    /** Alguns navegadores só entregam quadros se o elemento estiver no documento. */
    video.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1";
    document.body.appendChild(video);

    /** A ordem importa em janela externa: metadata -> play() -> primeiro quadro. */
    await esperarMetadados(video, encerrado);
    try {
      await video.play();
    } catch {
      throw new ErroCaptura("A prévia da janela não pôde ser iniciada. Clique novamente em Capturar janela/tela ou use Ctrl+V.");
    }

    const canvas = document.createElement("canvas");
    const ctx = context2d(canvas);
    const limite = Date.now() + 30000;
    while (Date.now() < limite) {
      if (video.videoWidth && video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0);
        if (!quadroVazio(canvas)) {
          const superficie = String(faixa.getSettings().displaySurface ?? "");
          const aviso = superficie && superficie !== "window"
            ? superficie === "browser"
              ? "Você capturou uma aba. Para ler outro programa, escolha a janela dele na próxima captura."
              : "Você capturou a tela inteira. Para ler outro programa, escolha a janela dele na próxima captura."
            : "";
          return { canvas, superficie, aviso };
        }
      }
      await new Promise((resolve) => window.setTimeout(resolve, 200));
    }
    throw new ErroCaptura("Não recebi a imagem da janela escolhida. Ela pode estar minimizada, em outra área de trabalho ou protegida; use Ctrl+V / Enviar arquivo se persistir.");
  } catch (erro) {
    throw erroCaptura(erro);
  } finally {
    if (video) {
      video.srcObject = null;
      if (video.parentNode) video.parentNode.removeChild(video);
    }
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
