import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Camera, Check, CircleAlert, ClipboardPaste, Copy, Download, FileText, LoaderCircle, MonitorUp, RefreshCw, ScanLine, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InputComSugestoes } from "@/components/campos";
import { Label } from "@/components/ui/label";
import { extrairDanfe } from "@/lib/ler-danfe.functions";
import { arquivoParaCanvas, arquivoParaTextoXml, baixarDataUrl, canvasParaJpeg, capturarTela, copiarTexto, ehXml, lerCodigoBarras, recortarCodigoBarras, urlParaCanvas, videoParaCanvas, type OrigemImagem } from "@/lib/imagem";
import { chaveResumida, detectarTipoDocumento, eBaixaConfianca, soDigitos, sugerirLocal, type CampoConfianca, type DadosDanfe, type LocalSugerido, type TipoDocumentoOcr } from "@/lib/danfe";
import { dadosDanfeDeXml, xmlSomenteProtocolo } from "@/lib/xml";
import { assinarCaptura, captureSessionId, novaOperacaoId, publicarCaptura, type CapturaCompartilhada } from "@/lib/captura-sessao";
import { dadosDanfeDeTextoPdf } from "@/lib/pdf-texto";
import type { Listas } from "@/lib/viagens";

export type ResultadoLeitura = {
  dados: DadosDanfe;
  tipoDocumento: TipoDocumentoOcr;
  imagem: string;
  recorte: string;
  codigo: string;
  origem: OrigemImagem;
};

type Props = {
  listas: Listas;
  onAplicar: (resultado: ResultadoLeitura) => void | Promise<void>;
  titulo?: string;
  descricao?: string;
  somenteCodigo?: boolean;
  rotuloAplicar?: string;
  aoFechar?: () => void;
};

function clonarDados(dados: DadosDanfe): DadosDanfe {
  return {
    tipoDocumento: { ...dados.tipoDocumento },
    faturadoPor: { ...dados.faturadoPor },
    numeroNota: { ...dados.numeroNota },
    localEntrega: { ...dados.localEntrega },
    quantidade: { ...dados.quantidade },
    pesoBruto: { ...dados.pesoBruto },
    codigoBarras: { ...dados.codigoBarras },
  };
}

/** O texto interno da DANFE é mais confiável que a visão: prevalece sobre os campos lidos na imagem. */
function completarComTextoPdf(dados: DadosDanfe, texto: string): DadosDanfe {
  if (!texto.trim()) return dados;
  const lidoNoPdf = dadosDanfeDeTextoPdf(texto);
  if (lidoNoPdf.tipoDocumento.confianca <= 0) return dados;
  const resultado = clonarDados(dados);
  resultado.tipoDocumento = lidoNoPdf.tipoDocumento;
  for (const campo of ["faturadoPor", "numeroNota", "localEntrega", "codigoBarras"] as const) {
    if (lidoNoPdf[campo].valor) resultado[campo] = lidoNoPdf[campo];
  }
  for (const campo of ["quantidade", "pesoBruto"] as const) {
    if (lidoNoPdf[campo].valor) resultado[campo] = lidoNoPdf[campo];
  }
  return resultado;
}

const mensagem = (erro: unknown) => (erro instanceof Error ? erro.message : "Não foi possível concluir a leitura.");

function CampoRevisao({ rotulo, campo, observacao, children }: { rotulo: string; campo: CampoConfianca<unknown>; observacao?: string | undefined; children: ReactNode }) {
  const atencao = eBaixaConfianca(campo);
  return (
    <div className={`space-y-1 ${atencao ? "ocr-campo-atencao" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <Label>{rotulo}</Label>
        <span className={`ocr-confianca ${atencao ? "ocr-confianca-baixa" : ""}`} title="Confiança da leitura">
          {campo.valor ? `${Math.round(campo.confianca * 100)}%` : "—"}
        </span>
      </div>
      {children}
      {(atencao || observacao) && (
        <p className="text-[11px] font-semibold text-amber-300">
          {observacao ?? "Confira este campo antes de salvar."}
        </p>
      )}
    </div>
  );
}

/** Captura, OCR e revisão de uma DANFE. Reutilizado no Cadastro, em Notas e na aba de códigos. */
export function LeitorDanfe({ listas, onAplicar, titulo = "Leitura de documento", descricao, somenteCodigo = false, rotuloAplicar = "Aplicar aos campos", aoFechar }: Props) {
  const extrair = useServerFn(extrairDanfe);
  /** Mesma sessão em todas as janelas da origem; não depende de window.opener. */
  const sessaoId = captureSessionId();
  const entradaRef = useRef<HTMLInputElement>(null);
  const entradaCameraRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const montado = useRef(true);
  const [cameraAberta, setCameraAberta] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraErro, setCameraErro] = useState("");
  const [imagem, setImagem] = useState("");
  const [recorte, setRecorte] = useState("");
  const [origem, setOrigem] = useState<OrigemImagem>("imagem");
  const [textoPdf, setTextoPdf] = useState("");
  const [paginasSalvas, setPaginasSalvas] = useState<string[]>([]);
  const [resumo, setResumo] = useState("");
  const [codigoLocal, setCodigoLocal] = useState("");
  const [dados, setDados] = useState<DadosDanfe | null>(null);
  const [revisao, setRevisao] = useState<DadosDanfe | null>(null);
  const [modoDocumento, setModoDocumento] = useState<TipoDocumentoOcr>("NOTA");
  const [modoAutoDetectado, setModoAutoDetectado] = useState(false);
  const [sugestaoLocal, setSugestaoLocal] = useState<LocalSugerido | null>(null);
  const [textoLocalLido, setTextoLocalLido] = useState("");
  const [processando, setProcessando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [erro, setErro] = useState("");
  const [capturaSincronizada, setCapturaSincronizada] = useState("");

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      cameraStreamRef.current?.getTracks().forEach((faixa) => faixa.stop());
      cameraStreamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!cameraAberta || !cameraStream || !videoRef.current) return;
    const video = videoRef.current;
    video.srcObject = cameraStream;
    void video.play().catch(() => setCameraErro("Toque na imagem da câmera para iniciar a prévia."));
    return () => { video.srcObject = null; };
  }, [cameraAberta, cameraStream]);

  const iniciarLeitura = (origemEscolhida: OrigemImagem) => {
    setProcessando(true);
    setErro("");
    setDados(null);
    setRevisao(null);
    setSugestaoLocal(null);
    setTextoLocalLido("");
    setCodigoLocal("");
    setPaginasSalvas([]);
    setResumo("");
    setModoDocumento("NOTA");
    setModoAutoDetectado(false);
    setOrigem(origemEscolhida);
  };

  /** Parte comum da leitura por imagem e por XML: tipo, chave, local e estados de revisão. */
  const finalizarLeitura = (dadosLidos: DadosDanfe, codigoDetectado = "", origemEscolhida: OrigemImagem = "imagem") => {
    const normalizado = clonarDados(dadosLidos);
    if (codigoDetectado && (!normalizado.codigoBarras.valor || normalizado.codigoBarras.confianca < 0.85)) {
      normalizado.codigoBarras = { valor: codigoDetectado, confianca: 1 };
    }
    const codigoLido = soDigitos(normalizado.codigoBarras.valor);
    const tipoDetectado = detectarTipoDocumento(normalizado, codigoDetectado || codigoLido);
    /** Em orçamento sem leitura local, uma chave inventada pela visão não vira código salvo. */
    if (tipoDetectado === "ORÇAMENTO" && !codigoDetectado) normalizado.codigoBarras = { valor: "", confianca: 0 };
    const codigoFinal = soDigitos(normalizado.codigoBarras.valor) || codigoDetectado;
    if (codigoFinal) setCodigoLocal(codigoFinal);
    normalizado.tipoDocumento = { valor: tipoDetectado, confianca: 1 };

    /** A razão social lida é procurada na suspensa; o local encontrado passa a ser o valor do campo. */
    const textoLocal = normalizado.localEntrega.valor;
    const localEncontrado = sugerirLocal(textoLocal, listas.local);
    setTextoLocalLido(textoLocal);
    setSugestaoLocal(localEncontrado);
    if (localEncontrado.tipo !== "nova" && localEncontrado.valor) {
      normalizado.localEntrega = { ...normalizado.localEntrega, valor: localEncontrado.valor };
    }
    setDados(normalizado);
    setRevisao(clonarDados(normalizado));
    setModoDocumento(tipoDetectado);
    setModoAutoDetectado(true);
    if (tipoDetectado === "ORÇAMENTO") toast.success("Orçamento lido. Confira os campos antes de salvar.");
    else if (normalizado.numeroNota.valor || codigoFinal) {
      toast.success(`${origemEscolhida === "xml" ? "XML da nota lido" : "DANFE lida"}. Confira os campos antes de salvar.`);
    } else toast.warning("Leitura concluída, mas nenhum campo foi reconhecido. Preencha manualmente.");
  };

  const analisarCanvas = async (
    canvas: HTMLCanvasElement,
    origemEscolhida: OrigemImagem,
    textoExtra = "",
    imagens: string[] = [],
    opcoes: { compartilhar?: boolean; aviso?: string } = {},
  ) => {
    iniciarLeitura(origemEscolhida);
    setTextoPdf(textoExtra);
    let temporizador: number | undefined;
    let codigoDetectado = "";
    try {
      const jpeg = canvasParaJpeg(canvas);
      const imagensEnvio = imagens.length ? imagens : [jpeg];
      if (opcoes.compartilhar !== false) {
        const publicada = publicarCaptura({
          operacaoId: novaOperacaoId(),
          imagem: imagensEnvio[0] ?? jpeg,
          origem: origemEscolhida,
          texto: textoExtra,
          paginas: imagensEnvio,
          aviso: opcoes.aviso,
        });
        setCapturaSincronizada(publicada.transmitido || publicada.armazenado
          ? `Sessão ${publicada.sessaoId.slice(0, 8)}: captura enviada às demais janelas.`
          : "Captura lida aqui; não foi possível sincronizar com outras janelas. Use Ctrl+V no painel principal.");
      }
      setPaginasSalvas(imagensEnvio);
      const corte = recortarCodigoBarras(canvas);
      codigoDetectado = await lerCodigoBarras(corte, canvas);
      setImagem(jpeg);
      setRecorte(corte.toDataURL("image/jpeg", 0.92));
      setCodigoLocal(codigoDetectado);

      const limite = new Promise<never>((_, rejeitar) => {
        temporizador = window.setTimeout(() => rejeitar(new Error("A leitura demorou demais. Tente novamente com uma imagem menor.")), 65_000);
      });
      const formato = origemEscolhida === "pdf" ? "pdf" : "imagem";
      const resposta = await Promise.race([extrair({ data: { imagens: imagensEnvio, texto: textoExtra, formato } }), limite]);
      setResumo(resposta.resumo);
      finalizarLeitura(completarComTextoPdf(resposta.dados, textoExtra), codigoDetectado, origemEscolhida);
    } catch (e) {
      /** Mesmo se o gateway falhar, o texto interno da DANFE ainda permite preencher os campos. */
      if (textoExtra.trim()) {
        const lidoNoPdf = dadosDanfeDeTextoPdf(textoExtra);
        if (lidoNoPdf.tipoDocumento.confianca > 0) {
          finalizarLeitura(lidoNoPdf, codigoDetectado, origemEscolhida);
          toast.warning("Leitura feita pelo texto do PDF. Confira os campos antes de salvar.");
          return;
        }
      }
      const texto = mensagem(e);
      setErro(texto);
      toast.error(texto);
    } finally {
      if (temporizador !== undefined) window.clearTimeout(temporizador);
      if (montado.current) setProcessando(false);
    }
  };

  /** XML é parseado no navegador; se o layout for diferente, o gateway faz o parse estruturado (sem OCR). */
  const analisarXml = async (arquivo: File) => {
    iniciarLeitura("xml");
    setImagem("");
    setRecorte("");
    setTextoPdf("");
    let temporizador: number | undefined;
    try {
      const conteudo = await arquivoParaTextoXml(arquivo);
      const somenteProtocolo = xmlSomenteProtocolo(conteudo);
      let dados: DadosDanfe | null = null;
      try {
        const local = dadosDanfeDeXml(conteudo);
        /** Se ficou sem número/chave ou sem as duas razões sociais, o layout é outro: usa o parsing estruturado. */
        const insuficiente = (!local.numeroNota.valor && !local.codigoBarras.valor) || (!local.faturadoPor.valor && !local.localEntrega.valor);
        /** No XML de protocolo não há emitente nem volumes: o gateway não pode inventar o que o arquivo não tem. */
        if (!insuficiente || somenteProtocolo) dados = local;
      } catch {
        /* o XML pode estar em outro layout; tenta o gateway abaixo */
      }
      if (!dados) {
        const limite = new Promise<never>((_, rejeitar) => {
          temporizador = window.setTimeout(() => rejeitar(new Error("A leitura do XML demorou demais.")), 65_000);
        });
        const resposta = await Promise.race([extrair({ data: { texto: conteudo, formato: "xml" } }), limite]);
        setResumo(resposta.resumo);
        dados = resposta.dados;
        toast.info("XML lido por parsing estruturado. Confira os campos antes de salvar.");
      }
      finalizarLeitura(dados, "", "xml");
      if (somenteProtocolo) {
        const aviso = "XML de protocolo: número e chave vieram da chave de acesso. Razão social, quantidade e peso bruto não estão neste arquivo — envie o XML completo da NF-e (com <infNFe>) ou preencha manualmente.";
        setResumo(aviso);
        toast.warning(aviso, { duration: 10000 });
      }
    } catch (e) {
      const texto = mensagem(e);
      setErro(texto);
      toast.error(texto);
    } finally {
      if (temporizador !== undefined) window.clearTimeout(temporizador);
      if (montado.current) setProcessando(false);
    }
  };

  const processarArquivo = async (arquivo: File, origemEscolhida: OrigemImagem) => {
    try {
      if (ehXml(arquivo)) { await analisarXml(arquivo); return; }
      const processada = await arquivoParaCanvas(arquivo, origemEscolhida);
      await analisarCanvas(processada.canvas, processada.origem, processada.texto ?? "", processada.paginas ?? []);
    } catch (e) {
      const texto = mensagem(e);
      setErro(texto);
      toast.error(texto);
    }
  };

  /** Recebe capturas de outra janela sem postMessage/opener; a referência é atualizada a cada render. */
  const processarCapturaRemotaRef = useRef<(captura: CapturaCompartilhada) => Promise<void>>(async () => {});
  useEffect(() => {
    processarCapturaRemotaRef.current = async (captura) => {
      const canvas = await urlParaCanvas(captura.imagem);
      await analisarCanvas(canvas, captura.origem, captura.texto ?? "", captura.paginas ?? [], { compartilhar: false });
      setCapturaSincronizada(`Sessão ${captura.sessaoId.slice(0, 8)}: captura recebida de outra janela.`);
    };
  });
  useEffect(() => assinarCaptura((captura) => {
    void processarCapturaRemotaRef.current(captura).catch((e) => {
      const texto = mensagem(e);
      setErro(texto);
      toast.error(texto);
    });
  }), []);

  useEffect(() => {
    const colar = (evento: ClipboardEvent) => {
      const item = Array.from(evento.clipboardData?.items ?? []).find((x) => x.type.startsWith("image/"));
      const arquivo = item?.getAsFile();
      if (!arquivo) return;
      evento.preventDefault();
      void processarArquivo(arquivo, "area de transferência");
    };
    document.addEventListener("paste", colar);
    return () => document.removeEventListener("paste", colar);
  }, [listas.local]);

  const capturar = async () => {
    try {
      const captura = await capturarTela();
      /** Janela externa, aba do navegador ou tela inteira: o resultado é o mesmo canvas. */
      await analisarCanvas(captura.canvas, "tela", "", [], { aviso: captura.aviso });
      if (captura.aviso) toast.info(captura.aviso);
    } catch (e) {
      const texto = mensagem(e);
      setErro(texto);
      toast.error(texto);
    }
  };

  /** Alternativa à captura direta quando o sistema bloqueia a janela de outro programa. */
  const colarImagem = async () => {
    try {
      if (!navigator.clipboard?.read) {
        toast.info("Leitura automática indisponível. Copie o print e pressione Ctrl+V ou use Enviar arquivo.");
        return;
      }
      const itens = await navigator.clipboard.read();
      for (const item of itens) {
        const tipo = item.types.find((nome) => nome.startsWith("image/"));
        if (!tipo) continue;
        const blob = await item.getType(tipo);
        const extensao = tipo === "image/png" ? "png" : tipo === "image/webp" ? "webp" : "jpg";
        await processarArquivo(new File([blob], `print-capturado.${extensao}`, { type: tipo }), "area de transferência");
        return;
      }
      toast.info("A área de transferência não contém imagem. Copie o print e pressione Ctrl+V.");
    } catch (e) {
      const texto = mensagem(e);
      if (/permission|denied|not allowed|negad/i.test(texto)) {
        toast.info("O navegador negou a leitura da área de transferência. Pressione Ctrl+V ou use Enviar arquivo.");
      } else {
        toast.info("Não foi possível ler a área de transferência automaticamente. Pressione Ctrl+V ou use Enviar arquivo.");
      }
    }
  };

  const fecharCamera = () => {
    cameraStreamRef.current?.getTracks().forEach((faixa) => faixa.stop());
    cameraStreamRef.current = null;
    setCameraStream(null);
    setCameraAberta(false);
    setCameraErro("");
  };

  const abrirCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.info("Câmera ao vivo indisponível. Abrindo a câmera do aparelho para escolher a foto.");
      entradaCameraRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraErro("");
      setCameraStream(stream);
      setCameraAberta(true);
    } catch {
      toast.info("Não foi possível abrir a câmera ao vivo. Escolha uma foto da câmera/galeria.");
      entradaCameraRef.current?.click();
    }
  };

  const capturarFoto = async () => {
    try {
      const video = videoRef.current;
      if (!video) throw new Error("Câmera não iniciada. Tente novamente.");
      const canvas = videoParaCanvas(video);
      fecharCamera();
      await analisarCanvas(canvas, "câmera");
    } catch (e) {
      const texto = mensagem(e);
      setCameraErro(texto);
      toast.error(texto);
    }
  };

  const reprocessar = async () => {
    if (!imagem) return;
    try {
      const canvas = await urlParaCanvas(imagem);
      await analisarCanvas(canvas, origem, textoPdf, paginasSalvas);
    } catch (e) {
      const texto = mensagem(e);
      setErro(texto);
      toast.error(texto);
    }
  };

  const mudarTexto = (chave: "faturadoPor" | "numeroNota" | "localEntrega" | "codigoBarras", valor: string) =>
    setRevisao((anterior) => (anterior ? { ...anterior, [chave]: { valor, confianca: 1 } } : anterior));

  const mudarNumero = (chave: "quantidade" | "pesoBruto", valor: string) =>
    setRevisao((anterior) => (anterior ? { ...anterior, [chave]: { valor: Number(valor) || 0, confianca: 1 } } : anterior));

  const mudarModo = (tipo: TipoDocumentoOcr) => {
    setModoDocumento(tipo);
    setModoAutoDetectado(false);
    setRevisao((anterior) => (anterior ? { ...anterior, tipoDocumento: { valor: tipo, confianca: 1 } } : anterior));
  };

  const copiarCodigo = async () => {
    const codigo = soDigitos(revisao?.codigoBarras.valor ?? "") || codigoLocal;
    if (!codigo) { toast.error("Não há código lido para copiar."); return; }
    try { await copiarTexto(codigo); toast.success("Código copiado"); }
    catch { toast.error("Não foi possível copiar o código."); }
  };

  const aplicar = async () => {
    if (!revisao) return;
    const codigo = soDigitos(revisao.codigoBarras.valor) || codigoLocal;
    setAplicando(true);
    try {
      await onAplicar({
        dados: clonarDados(revisao),
        tipoDocumento: modoDocumento,
        imagem,
        recorte,
        codigo,
        origem,
      });
    } finally {
      if (montado.current) setAplicando(false);
    }
  };

  const codigoAtual = soDigitos(revisao?.codigoBarras.valor ?? "") || codigoLocal;
  const semCodigoOrcamento = modoDocumento === "ORÇAMENTO" && !codigoAtual;
  const localDaListaAplicado = !!sugestaoLocal && sugestaoLocal.tipo !== "nova" && !!textoLocalLido
    && textoLocalLido.toLocaleUpperCase("pt-BR") !== sugestaoLocal.valor.toLocaleUpperCase("pt-BR");
  const observacaoLocal = !textoLocalLido
    ? undefined
    : localDaListaAplicado
      ? `Lido na nota: ${textoLocalLido}. Local encontrado na suspensa: ${sugestaoLocal?.valor}. Confira antes de salvar.`
      : sugestaoLocal?.tipo === "nova"
        ? "Sem correspondência na lista. O texto lido foi mantido; escolha, digite ou adicione um novo local."
        : undefined;

  return (
    <Card className="ocr-leitor border-2 border-primary/40 bg-card/60">
      <CardContent className="space-y-3 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <p className="font-display text-sm font-black uppercase text-primary">{titulo}</p>
              <p className="text-[11px] text-muted-foreground">{descricao ?? "Envie, cole (Ctrl+V), capture a janela de outro programa ou informe o XML da nota. JPG, PNG, WEBP, PDF e XML."}</p>
            </div>
          </div>
          {aoFechar && <Button size="icon" variant="ghost" className="h-8 w-8" title="Fechar leitura" aria-label="Fechar leitura" onClick={aoFechar}><X className="h-4 w-4" /></Button>}
        </div>
        {capturaSincronizada && <p className="text-[11px] font-medium text-muted-foreground" role="status" aria-live="polite">{capturaSincronizada}</p>}

        <div className="flex flex-wrap gap-2">
          <input ref={entradaRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf,application/xml,text/xml,.xml" className="hidden" disabled={processando}
            onChange={(evento) => {
              const arquivo = evento.target.files?.[0];
              evento.target.value = "";
              if (arquivo) void processarArquivo(arquivo, ehXml(arquivo) ? "xml" : arquivo.type === "application/pdf" ? "pdf" : "imagem");
            }} />
          <input ref={entradaCameraRef} type="file" accept="image/*" capture="environment" className="hidden" disabled={processando}
            onChange={(evento) => { const arquivo = evento.target.files?.[0]; evento.target.value = ""; if (arquivo) void processarArquivo(arquivo, "câmera"); }} />
          <Button type="button" size="sm" variant="outline" disabled={processando || cameraAberta} onClick={() => void abrirCamera()}><Camera className="h-4 w-4" />Usar câmera</Button>
          <Button type="button" size="sm" variant="outline" disabled={processando} onClick={() => entradaRef.current?.click()}><Upload className="h-4 w-4" />Enviar arquivo</Button>
          <Button type="button" size="sm" variant="outline" disabled={processando} onClick={() => void colarImagem()} title="Lê a imagem da área de transferência; se o navegador negar, use Ctrl+V"><ClipboardPaste className="h-4 w-4" />Colar imagem</Button>
          <Button type="button" size="sm" variant="outline" disabled={processando} title={`Escolha a janela com a nota visível · sessão ${sessaoId.slice(0, 8)}`} onClick={() => void capturar()}><MonitorUp className="h-4 w-4" />Capturar janela/tela</Button>
          {imagem && <Button type="button" size="sm" variant="ghost" disabled={processando} onClick={() => void reprocessar()}><RefreshCw className="h-4 w-4" />Reprocessar</Button>}
        </div>

        {processando && (
          <div className="ocr-processando" role="status" aria-live="polite">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Lendo o documento e procurando código de barras...
          </div>
        )}
        {erro && !processando && (
          <div className="ocr-erro" role="alert"><CircleAlert className="h-4 w-4 shrink-0" /><span>{erro}</span></div>
        )}

        {dados && revisao && (
          <div className="space-y-2">
            <div className={`ocr-modo ${modoDocumento === "ORÇAMENTO" ? "ocr-modo-orcamento" : "ocr-modo-nota"}`} role="status" aria-live="polite">
              {modoDocumento === "ORÇAMENTO" ? <FileText className="h-4 w-4 shrink-0" /> : <ScanLine className="h-4 w-4 shrink-0" />}
              <div>
                <p className="font-black">
                  {modoDocumento === "ORÇAMENTO"
                    ? modoAutoDetectado ? "Modo Orçamento detectado automaticamente" : "Modo Orçamento selecionado manualmente"
                    : modoAutoDetectado ? "Modo Nota Fiscal detectado automaticamente" : "Modo Nota Fiscal selecionado manualmente"}
                </p>
                <p className="text-[11px] font-medium opacity-90">
                  {modoDocumento === "ORÇAMENTO"
                    ? codigoAtual ? "Há código lido; a chave também pode ser salva. Os campos seguem como orçamento." : "Sem código de barras: os campos vão para Orçamentos, sem enviar à biblioteca de códigos."
                    : "DANFE/NF-e: número, local, quantidade, peso e chave de acesso."}
                </p>
              </div>
            </div>
            {resumo && (
              <p className="rounded-md border border-amber-400/40 bg-amber-500/10 p-2 text-[11px] font-medium text-amber-200">
                Resumo da leitura: {resumo}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase text-muted-foreground">Tipo do documento</span>
              <div className="inline-flex overflow-hidden rounded-md border-2">
                {(["NOTA", "ORÇAMENTO"] as const).map((tipo) => (
                  <Button key={tipo} type="button" size="sm" variant="ghost" aria-pressed={modoDocumento === tipo}
                    className={`rounded-none px-3 text-xs font-black ${modoDocumento === tipo ? "bg-primary text-primary-foreground" : ""}`}
                    onClick={() => mudarModo(tipo)}>
                    {tipo === "NOTA" ? "Nota fiscal" : "Orçamento"}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )}

        {imagem && (
          <div className={`grid gap-3 ${semCodigoOrcamento ? "md:grid-cols-1" : "md:grid-cols-2"}`}>
            <div className="space-y-1">
              <p className="text-[11px] font-black uppercase text-muted-foreground">Prévia do documento · {origem}</p>
              <img src={imagem} alt="Prévia do documento enviado" className="ocr-preview" />
            </div>
            {!semCodigoOrcamento && (
              <div className="space-y-1">
                <p className="text-[11px] font-black uppercase text-muted-foreground">Código de barras (recorte superior)</p>
                {recorte ? <img src={recorte} alt="Recorte do código de barras" className="ocr-preview" /> : <div className="ocr-preview grid place-items-center text-xs text-muted-foreground">Sem recorte</div>}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="ocr-badge ocr-badge-ok" title={codigoAtual}>{codigoAtual ? chaveResumida(codigoAtual) : "Código não lido"}</span>
                  <Button type="button" size="sm" variant="ghost" disabled={!codigoAtual} onClick={() => void copiarCodigo()}><Copy className="h-3.5 w-3.5" />Copiar</Button>
                  {recorte && <Button type="button" size="sm" variant="ghost" onClick={() => baixarDataUrl(recorte, `codigo-barras-${codigoAtual || "documento"}.jpg`)}><Download className="h-3.5 w-3.5" />Baixar recorte</Button>}
                </div>
              </div>
            )}
          </div>
        )}

        {origem === "xml" && codigoAtual && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black uppercase text-muted-foreground">Chave do XML</span>
            <span className="ocr-badge ocr-badge-ok" title={codigoAtual}>{chaveResumida(codigoAtual)}</span>
            <Button type="button" size="sm" variant="ghost" disabled={!codigoAtual} onClick={() => void copiarCodigo()}><Copy className="h-3.5 w-3.5" />Copiar</Button>
          </div>
        )}

        {dados && revisao && (
          <div className={`grid gap-3 ${somenteCodigo ? "sm:grid-cols-1" : "sm:grid-cols-2 xl:grid-cols-3"}`}>
            {!somenteCodigo && (
              <CampoRevisao rotulo="Faturado por" campo={revisao.faturadoPor} observacao="Primeira palavra do texto abaixo de Identificação do emitente.">
                <InputComSugestoes sugestoes={listas.faturadaPor} value={revisao.faturadoPor.valor} onChange={(e) => mudarTexto("faturadoPor", e.target.value.toLocaleUpperCase("pt-BR"))} placeholder="Faturado por" />
              </CampoRevisao>
            )}
            <CampoRevisao rotulo={modoDocumento === "ORÇAMENTO" ? "Número do orçamento" : "Número da nota"} campo={revisao.numeroNota}
              observacao={somenteCodigo ? "Número usado para localizar e conferir o registro na aba Notas." : undefined}>
              <Input value={revisao.numeroNota.valor} onChange={(e) => mudarTexto("numeroNota", e.target.value)} placeholder={modoDocumento === "ORÇAMENTO" ? "Ex.: 5" : "Número da NF"} />
            </CampoRevisao>
            {!somenteCodigo && (
              <>
                <CampoRevisao rotulo={modoDocumento === "ORÇAMENTO" ? "Qtde. de volumes" : "Quantidade"} campo={revisao.quantidade}>
                  <Input type="number" inputMode="decimal" value={revisao.quantidade.valor || ""} onChange={(e) => mudarNumero("quantidade", e.target.value)} placeholder="0" />
                </CampoRevisao>
                <CampoRevisao rotulo={modoDocumento === "ORÇAMENTO" ? "Peso bruto volume (kg)" : "Peso bruto (kg)"} campo={revisao.pesoBruto}>
                  <Input type="number" inputMode="decimal" value={revisao.pesoBruto.valor || ""} onChange={(e) => mudarNumero("pesoBruto", e.target.value)} placeholder="0,00" />
                </CampoRevisao>
                <CampoRevisao rotulo="Local de entrega" campo={revisao.localEntrega} observacao={observacaoLocal}>
                  <InputComSugestoes sugestoes={listas.local} value={revisao.localEntrega.valor} onChange={(e) => mudarTexto("localEntrega", e.target.value.toLocaleUpperCase("pt-BR"))} placeholder="Local de entrega" />
                  {localDaListaAplicado && (
                    <button type="button" className="ocr-sugestao mt-1" onClick={() => mudarTexto("localEntrega", textoLocalLido)}>
                      Usar texto lido: {textoLocalLido}
                    </button>
                  )}
                </CampoRevisao>
              </>
            )}
            <CampoRevisao rotulo="Código de barras / chave de acesso" campo={revisao.codigoBarras}
              observacao={semCodigoOrcamento ? "Opcional em orçamento; preencha apenas se houver código visível." : undefined}>
              <Input value={revisao.codigoBarras.valor} onChange={(e) => mudarTexto("codigoBarras", soDigitos(e.target.value))} placeholder="Somente dígitos" inputMode="numeric" />
            </CampoRevisao>
            {!somenteCodigo && sugestaoLocal && sugestaoLocal.sugestoes.length > 0 && revisao.localEntrega.valor !== sugestaoLocal.valor && (
              <div className="sm:col-span-2 xl:col-span-3">
                <p className="text-[11px] font-bold text-muted-foreground">Local mais próximo das listas:</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {sugestaoLocal.sugestoes.map((opcao) => (
                    <button key={opcao} type="button" className="ocr-sugestao" onClick={() => mudarTexto("localEntrega", opcao)}><Check className="h-3 w-3" />{opcao}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {cameraAberta && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4" role="dialog" aria-label="Câmera para leitura do documento">
            <div className="w-full max-w-2xl space-y-2 rounded-xl border-2 border-primary bg-card p-3 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <Label>Aponte a câmera para o documento</Label>
                <Button size="sm" variant="ghost" onClick={fecharCamera}>Fechar</Button>
              </div>
              <video ref={videoRef} muted playsInline autoPlay className="max-h-[60vh] w-full rounded-md bg-black" onClick={() => void videoRef.current?.play()} />
              {cameraErro && <p className="text-xs font-semibold text-amber-300" role="alert">{cameraErro}</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={processando} onClick={() => void capturarFoto()}><Camera className="h-4 w-4" />Capturar e ler</Button>
                <Button type="button" variant="outline" disabled={processando} onClick={() => entradaCameraRef.current?.click()}><Upload className="h-4 w-4" />Escolher foto</Button>
              </div>
            </div>
          </div>
        )}

        {revisao && (
          <div className="flex flex-wrap items-center gap-2 border-t border-primary/20 pt-3">
            <Button type="button" disabled={aplicando || processando} onClick={() => void aplicar()}>
              {aplicando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {rotuloAplicar}
            </Button>
            <span className="text-[11px] text-muted-foreground">Todos os campos podem ser editados antes de salvar.</span>
          </div>
        )}
        {!dados && !processando && !imagem && (
          <p className="flex items-center gap-2 text-[11px] text-muted-foreground"><Camera className="h-3.5 w-3.5" />Envie JPG, PNG, WEBP, PDF ou o XML da nota; também funcionam Ctrl+V, câmera e captura da janela com a DANFE.</p>
        )}
      </CardContent>
    </Card>
  );
}
