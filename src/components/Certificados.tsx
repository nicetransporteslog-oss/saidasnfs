import { useEffect, useMemo, useRef, useState } from "react";
import { BrushCleaning, FileBadge, ImagePlus, Loader2, Pencil, Printer, RotateCcw, ScanText, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CampoData, ListaSuspensa } from "@/components/campos";
import { isoParaBR, dateParaIso } from "@/lib/datas";
import { lerEmitenteDoLogo } from "@/lib/emitente-ocr";
import { descricaoLocal, fantasiaLocal, indexarEnderecos, type EnderecoEntrega } from "@/lib/enderecos";
import { carregarBackupNuvem, carregarCertificadosNuvem, gravarBackupNuvem, gravarCertificadosNuvem } from "@/lib/viagens-db";
import type { Listas } from "@/lib/viagens";
import {
  LOGOS_EMITENTES,
  MODELOS_CERTIFICADO,
  carregarCertificados,
  dataCompacta,
  emitenteDoLogo,
  guardarCertificados,
  logoPorId,
  modeloPorId,
  proximoNumero,
  reservarSequencia,
  type CertificadoDados,
  type CertificadoSalvo,
  type EmitenteCertificado,
  type ModeloCertificado,
} from "@/lib/certificados";

const SEM_LOGO = "sem-logo";
const TAMANHO_MAXIMO_LOGO = 450 * 1024;

const hoje = () => dateParaIso(new Date());

// Sequência alfanumérica por cliente: iniciais do cliente + número dele (ex.: AG001).
const codigoPorCliente = (cliente: string, registros: CertificadoSalvo[]) => {
  const nome = cliente.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
  const palavras = nome.split(/[^A-Z0-9]+/).filter(Boolean);
  const iniciais = (palavras.map((p) => p[0]).join("").slice(0, 3) || "CLI");
  const doCliente = registros.filter((r) => (r.cliente || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim() === nome);
  const maior = doCliente.reduce((m, r) => {
    const n = Number(String((r as CertificadoDados).codigoCliente || "").replace(/\D/g, "")) || 0;
    return Math.max(m, n);
  }, doCliente.length);
  let seq = maior + 1;
  const usados = new Set(registros.map((r) => String((r as CertificadoDados).codigoCliente || "").toUpperCase()));
  while (usados.has(`${iniciais}${String(seq).padStart(3, "0")}`)) seq += 1;
  return `${iniciais}${String(seq).padStart(3, "0")}`;
};

const dadosIniciais = (numero: number, base?: CertificadoDados): CertificadoDados => {
  const modelo = base ? modeloPorId(base.modeloId) : MODELOS_CERTIFICADO[0]!;
  return {
    modeloId: modelo.id,
    logoId: base?.logoId ?? modelo.logoId,
    logoPersonalizado: base?.logoPersonalizado ?? "",
    emitenteNome: base?.emitenteNome ?? modelo.emitente.nome,
    emitenteEndereco: base?.emitenteEndereco ?? modelo.emitente.endereco,
    numero,
    data: hoje(),
    produto: "",
    pedido: "",
    cliente: "",
    local: "",
    nf: "",
    dureza: modelo.dureza,
    rastreamento: "F0963",
    fornecedor: "HRF Comércio e Fundição em Alumínio LTDA",
    obs: "Dados transcritos do certificado do fabricante. Testes de dureza realizados pelo durômetro marca WEBSTER MODEL B para dureza rockwell.",
  };
};

type Props = {
  listas: Listas;
  enderecos: EnderecoEntrega[];
  emitentes: Record<string, EmitenteCertificado>;
  onAdicionarLocal: (valor: string) => void;
  onAdicionarProduto: (valor: string) => void;
  onVincularEmitente: (logoId: string, emitente: EmitenteCertificado) => void;
};

export default function Certificados({
  listas,
  enderecos,
  emitentes,
  onAdicionarLocal,
  onAdicionarProduto,
  onVincularEmitente,
}: Props) {
  const [registros, setRegistros] = useState<CertificadoSalvo[]>(carregarCertificados);
  const registrosRef = useRef(registros);
  useEffect(() => { registrosRef.current = registros; }, [registros]);
  const salvarNuvem = (lista: CertificadoSalvo[]) => {
    const sequencia = lista.reduce((maior, c) => Math.max(maior, Number(c.numero) || 0), 0) + 1;
    void gravarCertificadosNuvem(lista.slice(-200), sequencia).catch(() => { /* fica no navegador e tenta de novo depois */ });
  };
  useEffect(() => {
    let ativo = true;
    void (async () => {
      try {
        const nuvem = await carregarCertificadosNuvem();
        if (!ativo) return;
        const locais = registrosRef.current;
        const porId = new Map<string, CertificadoSalvo>();
        (nuvem.registros as CertificadoSalvo[]).forEach((c) => { if (c?.id) porId.set(c.id, c); });
        locais.forEach((c) => { if (c?.id && !porId.has(c.id)) porId.set(c.id, c); });
        const unidos = [...porId.values()].sort((a, b) => (a.numero || 0) - (b.numero || 0));
        if (unidos.length !== locais.length) {
          setRegistros(unidos);
          guardarCertificados(unidos);
        }
        salvarNuvem(unidos);
        const backup = await carregarBackupNuvem();
        const ultimo = backup?.atualizadoEm ? new Date(backup.atualizadoEm).getTime() : 0;
        if (Date.now() - ultimo > 24 * 60 * 60 * 1000) {
          await gravarBackupNuvem({ certificados: unidos.slice(-200) });
        }
      } catch { /* sem nuvem agora: segue com o navegador */ }
    })();
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Listas próprias do certificado: começam vazias e só entram itens
  // digitados aqui, sem puxar as listas de produto/local das viagens.
  const [listasCertificado, setListasCertificado] = useState<{ produto: string[]; local: string[] }>(() => {
    try {
      const bruto = localStorage.getItem("nc-certificados-listas-v1");
      const salvo = bruto ? (JSON.parse(bruto) as { produto?: string[]; local?: string[] }) : null;
      return { produto: salvo?.produto ?? [], local: salvo?.local ?? [] };
    } catch {
      return { produto: [], local: [] };
    }
  });
  const adicionarNaListaCertificado = (campo: "produto" | "local", valor: string) => {
    const limpo = valor.trim();
    if (!limpo) return;
    setListasCertificado((atual) => {
      if (atual[campo].some((item) => item.toLocaleLowerCase("pt-BR") === limpo.toLocaleLowerCase("pt-BR"))) return atual;
      const proximo = { ...atual, [campo]: [...atual[campo], limpo].sort((a, b) => a.localeCompare(b, "pt-BR")) };
      try { localStorage.setItem("nc-certificados-listas-v1", JSON.stringify(proximo)); } catch { /* sem armazenamento local */ }
      return proximo;
    });
  };
  const [dados, setDados] = useState<CertificadoDados>(() => dadosIniciais(proximoNumero(registros)));
  const [paraImprimir, setParaImprimir] = useState<CertificadoSalvo | null>(null);
  const [lendoLogo, setLendoLogo] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const leituraRef = useRef(0);
  const lidosRef = useRef<Record<string, EmitenteCertificado>>({});
  const dadosRef = useRef(dados);
  useEffect(() => {
    dadosRef.current = dados;
  }, [dados]);

  const modelo = useMemo(() => modeloPorId(dados.modeloId), [dados.modeloId]);
  const modeloImpressao = useMemo(
    () => (paraImprimir ? modeloPorId(paraImprimir.modeloId) : modelo),
    [paraImprimir, modelo],
  );
  const indiceEnderecos = useMemo(() => indexarEnderecos(enderecos), [enderecos]);
  // Cliente e local de entrega usam a lista padrão de endereços do sistema.
  const nomesEnderecos = useMemo(
    () =>
      [...new Set(enderecos.map((e) => (e.local || e.cliente || "").trim()).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
      ),
    [enderecos],
  );
  const opcoesLocal = useMemo(
    () => [...new Set([...nomesEnderecos, ...listasCertificado.local])].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [nomesEnderecos, listasCertificado.local],
  );
  const descricao = (local: string) => descricaoLocal(local, indiceEnderecos);
  const sinonimos = (local: string) => fantasiaLocal(local, indiceEnderecos);
  const enderecoLocal = descricao(dados.local);
  const enderecoImpressao = paraImprimir ? descricao(paraImprimir.local) : enderecoLocal;
  const logoSrc = dados.logoPersonalizado || logoPorId(dados.logoId)?.arquivo || "";
  const logoImpressao = paraImprimir
    ? paraImprimir.logoPersonalizado || logoPorId(paraImprimir.logoId)?.arquivo || ""
    : logoSrc;

  const definir = <K extends keyof CertificadoDados>(campo: K, valor: CertificadoDados[K]) => {
    setParaImprimir(null);
    setDados((atual) => {
      const proximo = { ...atual, [campo]: valor };
      dadosRef.current = proximo;
      return proximo;
    });
  };

  /**
   * Lê nome e endereço do logo com OCR quando ainda não há vínculo salvo.
   * Só preenche o que está vazio (exceto na leitura manual), preserva o que a
   * pessoa já digitou e grava o resultado na nuvem quando os dois campos saem.
   */
  const lerDadosDoLogo = async (
    logoId: string,
    imagem: string,
    nomePadrao = "",
    sobrescrever = false,
  ) => {
    const leitura = leituraRef.current + 1;
    leituraRef.current = leitura;
    setLendoLogo(true);
    try {
      const lido = await lerEmitenteDoLogo(imagem, nomePadrao);
      if (leitura !== leituraRef.current) return;
      const atual = dadosRef.current;
      if (atual.logoId !== logoId) return;
      const nome = sobrescrever
        ? lido.nome || atual.emitenteNome
        : atual.emitenteNome.trim()
          ? atual.emitenteNome
          : lido.nome;
      const endereco = sobrescrever
        ? lido.endereco || atual.emitenteEndereco
        : atual.emitenteEndereco.trim()
          ? atual.emitenteEndereco
          : lido.endereco;
      if (!lido.nome && !lido.endereco && !sobrescrever) {
        toast.warning("Não encontrei texto no logo. Preencha o nome e o endereço do emitente.");
        return;
      }
      if (nome !== atual.emitenteNome || endereco !== atual.emitenteEndereco) {
        const proximo = { ...atual, emitenteNome: nome, emitenteEndereco: endereco };
        dadosRef.current = proximo;
        setDados(proximo);
      }
      if (logoId && lido.nome && lido.endereco) {
        lidosRef.current[logoId] = { nome: lido.nome, endereco: lido.endereco };
        onVincularEmitente(logoId, { nome: lido.nome, endereco: lido.endereco });
      } else if (!lido.endereco) {
        toast.info("Nome do emitente lido do logo. Confira e complete o endereço.");
      }
    } catch {
      if (leitura === leituraRef.current) {
        toast.warning("Não foi possível ler o logo automaticamente. Preencha o nome e o endereço do emitente.");
      }
    } finally {
      if (leitura === leituraRef.current) setLendoLogo(false);
    }
  };

  /** Guarda na nuvem o nome/endereço ligado ao logo, para reaproveitar no próximo certificado. */
  const vincularEmitente = (atual: CertificadoDados) => {
    const logoId = atual.logoId;
    if (!logoId) return;
    const nome = atual.emitenteNome.trim();
    const endereco = atual.emitenteEndereco.trim();
    if (!nome && !endereco) return;
    const salvo = emitentes[logoId];
    if (salvo && salvo.nome === nome && salvo.endereco === endereco) return;
    onVincularEmitente(logoId, { nome, endereco });
  };

  const trocarLogo = (id: string) => {
    leituraRef.current += 1;
    setLendoLogo(false);
    const logoId = id === SEM_LOGO ? "" : id;
    setParaImprimir(null);
    const vinculo = logoId ? emitenteDoLogo(logoId, { ...emitentes, ...lidosRef.current }) : null;
    const proximoDados = {
      ...dadosRef.current,
      logoId,
      logoPersonalizado: "",
      emitenteNome: vinculo?.nome ?? (logoId ? logoPorId(logoId)?.nome ?? "" : ""),
      emitenteEndereco: vinculo?.endereco ?? "",
    };
    dadosRef.current = proximoDados;
    setDados(proximoDados);
    if (logoId && !vinculo) {
      const logo = logoPorId(logoId);
      if (logo) void lerDadosDoLogo(logoId, logo.arquivo, logo.nome);
    }
  };

  const trocarModelo = (id: string) => {
    leituraRef.current += 1;
    setLendoLogo(false);
    const proximo = modeloPorId(id);
    const vinculo = proximo.logoId ? emitenteDoLogo(proximo.logoId, { ...emitentes, ...lidosRef.current }) : null;
    setParaImprimir(null);
    const proximoDados = {
      ...dadosRef.current,
      modeloId: proximo.id,
      logoId: proximo.logoId,
      logoPersonalizado: "",
      emitenteNome: vinculo?.nome ?? proximo.emitente.nome,
      emitenteEndereco: vinculo?.endereco ?? proximo.emitente.endereco,
      dureza: proximo.dureza,
    };
    dadosRef.current = proximoDados;
    setDados(proximoDados);
    if (proximo.logoId && !vinculo) {
      const logo = logoPorId(proximo.logoId);
      if (logo) void lerDadosDoLogo(proximo.logoId, logo.arquivo, logo.nome);
    }
  };

  const enviarLogo = (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) {
      toast.error("Escolha um arquivo de imagem (PNG, JPG ou WEBP).");
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_LOGO) {
      toast.error("Use uma imagem de até 450 KB para caber no certificado.");
      return;
    }
    const leitor = new FileReader();
    leitor.onload = () => {
      const imagem = String(leitor.result ?? "");
      definir("logoPersonalizado", imagem);
      const atual = dadosRef.current;
      if (imagem && !atual.emitenteNome.trim() && !atual.emitenteEndereco.trim()) {
        const logo = atual.logoId ? logoPorId(atual.logoId) : undefined;
        void lerDadosDoLogo(atual.logoId, imagem, logo?.nome ?? "");
      }
    };
    leitor.onerror = () => toast.error("Não foi possível ler a imagem.");
    leitor.readAsDataURL(arquivo);
  };

  const emitir = () => {
    if (!dados.produto.trim()) {
      toast.error("Informe o produto antes de emitir.");
      return;
    }
    const numeroAtual = Math.max(1, Math.floor(Number(dados.numero) || 1));
    const registro: CertificadoSalvo = {
      ...dados,
      codigoCliente: dados.codigoCliente || codigoPorCliente(dados.cliente, registros),
      numero: numeroAtual,
      produto: dados.produto.trim(),
      pedido: dados.pedido.trim(),
      cliente: dados.cliente.trim(),
      nf: dados.nf.trim(),
      id: crypto.randomUUID(),
      criadoEm: new Date().toISOString(),
    };
    const lista = editandoId
      ? registros.map((r) => (r.id === editandoId ? { ...registro, id: editandoId, criadoEm: r.criadoEm } : r))
      : [...registros, registro];
    setRegistros(lista);
    guardarCertificados(lista);
    salvarNuvem(lista);
    if (!editandoId) reservarSequencia(numeroAtual);
    // Itens novos entram só nas listas próprias do certificado.
    adicionarNaListaCertificado("produto", registro.produto);
    adicionarNaListaCertificado("local", registro.local);
    vincularEmitente(registro);
    setParaImprimir(editandoId ? { ...registro, id: editandoId } : registro);
    setDados(dadosIniciais(editandoId ? proximoNumero(lista) : numeroAtual + 1, registro));
    toast.success(editandoId ? `Certificado nº ${registro.numero} atualizado.` : `Certificado nº ${registro.numero} emitido.`);
    setEditandoId(null);
    window.setTimeout(() => window.print(), 400);
  };

  const reimprimir = (registro: CertificadoSalvo) => {
    setParaImprimir(registro);
    toast.info(`Abrindo impressão do certificado nº ${registro.numero}.`);
    window.setTimeout(() => window.print(), 300);
  };

  const editarRegistro = (registro: CertificadoSalvo) => {
    const { id: _id, criadoEm: _criadoEm, ...campos } = registro;
    setEditandoId(registro.id);
    setParaImprimir(null);
    dadosRef.current = campos;
    setDados(campos);
    toast.info(`Editando o certificado nº ${registro.numero}. Ajuste e toque em Emitir e imprimir para salvar.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const excluirRegistro = (registro: CertificadoSalvo) => {
    if (!window.confirm(`Excluir o certificado nº ${registro.numero}? Essa ação não tem volta.`)) return;
    const lista = registros.filter((r) => r.id !== registro.id);
    setRegistros(lista);
    guardarCertificados(lista);
    salvarNuvem(lista);
    if (editandoId === registro.id) setEditandoId(null);
    toast.success(`Certificado nº ${registro.numero} excluído.`);
  };

  const limpar = () => {
    setEditandoId(null);
    leituraRef.current += 1;
    setLendoLogo(false);
    setParaImprimir(null);
    const proximo = dadosIniciais(Math.max(1, Math.floor(dados.numero) || 1), dados);
    dadosRef.current = proximo;
    setDados(proximo);
    toast.info("Campos do certificado limpos. A numeração foi mantida.");
  };

  const ultimos = [...registros].reverse().slice(0, 8);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <div className="no-print flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-black uppercase">Certificados de qualidade</h2>
          <p className="text-xs text-muted-foreground">
            Escolha o modelo, ajuste o logo e emita o certificado com numeração sequencial e data atual.
          </p>
        </div>
        <div className="rounded-xl border-2 border-primary/30 bg-primary/10 px-3 py-1.5 text-right">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Próximo certificado</p>
          <p className="font-display text-lg font-black leading-none">
            Nº {dados.numero} / {dataCompacta(dados.data)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
        <div className="no-print space-y-3">
          <section className="space-y-3 rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
            <h3 className="text-[11px] font-black uppercase tracking-wide text-muted-foreground">Modelo e logo</h3>

            <div className="space-y-1">
              <Label>Modelo do certificado</Label>
              <Select value={dados.modeloId} onValueChange={trocarModelo}>
                <SelectTrigger aria-label="Modelo do certificado">
                  <SelectValue placeholder="Escolha o modelo" />
                </SelectTrigger>
                <SelectContent>
                  {MODELOS_CERTIFICADO.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Liga {modelo.liga} · Têmpera {modelo.tempera} · Dureza {modelo.dureza}
              </p>
            </div>

            <div className="space-y-1">
              <Label>Logo do emitente</Label>
              <Select
                value={dados.logoId || SEM_LOGO}
                onValueChange={trocarLogo}
              >
                <SelectTrigger aria-label="Logo do emitente">
                  <SelectValue placeholder="Escolha o logo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_LOGO}>Sem logo</SelectItem>
                  {LOGOS_EMITENTES.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {lendoLogo && (
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />Lendo dados do logo...
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 rounded-xl border bg-background/60 p-2">
              <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white p-1">
                {logoSrc ? (
                  <img src={logoSrc} alt="Logo selecionado" className="max-h-full max-w-full object-contain" />
                ) : (
                  <ImagePlus className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Logo no certificado
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Button type="button" size="sm" variant="outline" onClick={() => arquivoRef.current?.click()}>
                    <Upload className="h-3.5 w-3.5" />Enviar logo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (!logoSrc) {
                        toast.error("Escolha ou envie um logo para ler os dados.");
                        return;
                      }
                      const logo = dados.logoId ? logoPorId(dados.logoId) : undefined;
                      void lerDadosDoLogo(dados.logoId, logoSrc, logo?.nome ?? "", true);
                    }}
                    disabled={!logoSrc || lendoLogo}
                  >
                    {lendoLogo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ScanText className="h-3.5 w-3.5" />
                    )}
                    Ler logo
                  </Button>
                  {dados.logoPersonalizado && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => definir("logoPersonalizado", "")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />Remover
                    </Button>
                  )}
                </div>
                <input
                  ref={arquivoRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    enviarLogo(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label>Nome do emitente</Label>
                <Input
                  value={dados.emitenteNome}
                  onChange={(e) => definir("emitenteNome", e.target.value)}
                  onBlur={() => vincularEmitente(dados)}
                  placeholder="Razão social do emitente"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Endereço do emitente</Label>
                <Input
                  value={dados.emitenteEndereco}
                  onChange={(e) => definir("emitenteEndereco", e.target.value)}
                  onBlur={() => vincularEmitente(dados)}
                  placeholder="Endereço, cidade e CEP"
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
            <h3 className="text-[11px] font-black uppercase tracking-wide text-muted-foreground">Dados do certificado</h3>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Data</Label>
                <CampoData value={dados.data} onChange={(iso) => definir("data", iso)} />
              </div>
              <div className="space-y-1">
                <Label>NF</Label>
                <Input value={dados.nf} onChange={(e) => definir("nf", e.target.value)} placeholder="Número da NF" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Produto</Label>
                <ListaSuspensa
                  valor={dados.produto}
                  opcoes={listasCertificado.produto}
                  aoMudar={(v) => definir("produto", v)}
                  placeholder="Selecione o produto"
                  rotuloBusca="Pesquisar produto..."
                  rotuloNovo="Novo produto"
                  permitirNovo
                  mensagemSucesso="Produto adicionado"
                  aoAdicionar={(valor) => adicionarNaListaCertificado("produto", valor)}
                  ariaLabel="Produto"
                />
              </div>
              <div className="space-y-1">
                <Label>Pedido</Label>
                <Input
                  value={dados.pedido}
                  onChange={(e) => definir("pedido", e.target.value)}
                  placeholder="Número do pedido"
                />
              </div>
              <div className="space-y-1">
                <Label>Cliente</Label>
                <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                <ListaSuspensa
                  valor={dados.cliente}
                  opcoes={nomesEnderecos}
                  aoMudar={(v) => definir("cliente", v)}
                  placeholder="Selecione o cliente"
                  rotuloBusca="Pesquisar cliente, fantasia ou endereço..."
                  rotuloNovo="Novo cliente"
                  permitirNovo
                  mensagemSucesso="Cliente adicionado"
                  aoAdicionar={onAdicionarLocal}
                  ariaLabel="Cliente"
                  descricao={descricao}
                  sinonimos={sinonimos}
                />
                </div>
                <Button type="button" variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-full" aria-label="Limpar nome do cliente" title="Limpar nome do cliente" onClick={() => definir("cliente", "")}>
                  <BrushCleaning className="h-5 w-5" />
                </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={emitir}>
                <Printer className="h-4 w-4" />Emitir e imprimir
              </Button>
              <Button type="button" variant="outline" onClick={limpar}>
                <RotateCcw className="h-4 w-4" />Limpar campos
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              A sequência do certificado é automática por cliente, em código alfanumérico.
            </p>
          </section>

          {ultimos.length > 0 && (
            <section className="rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-muted-foreground">
                <FileBadge className="h-3.5 w-3.5" />Últimos certificados
              </h3>
              <ul className="divide-y">
                {ultimos.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 py-1.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">
                        Nº {r.numero} · {isoParaBR(r.data)} · {r.produto || "Sem produto"}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {r.cliente || "Sem cliente"} · {r.local || "Sem local"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0"
                      onClick={() => editarRegistro(r)}
                      title={`Editar certificado ${r.numero}`}
                      aria-label={`Editar certificado ${r.numero}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0"
                      onClick={() => excluirRegistro(r)}
                      title={`Excluir certificado ${r.numero}`}
                      aria-label={`Excluir certificado ${r.numero}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0"
                      onClick={() => reimprimir(r)}
                      title={`Reimprimir certificado ${r.numero}`}
                      aria-label={`Reimprimir certificado ${r.numero}`}
                    >
                      <Printer className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-black uppercase tracking-wide text-muted-foreground">
              Prévia do certificado — nº {dados.codigoCliente || codigoPorCliente(dados.cliente, registros)}
            </p>
            <span className="text-[11px] text-muted-foreground">A4 · preto e branco · pronto para imprimir ou salvar em PDF</span>
          </div>
          <div className="overflow-x-auto rounded-2xl border bg-white p-1 sm:p-3">
            <div className="certificado-visual mx-auto">
              <FolhaCertificado dados={{ ...dados, codigoCliente: dados.codigoCliente || codigoPorCliente(dados.cliente, registros) }} modelo={modelo} logoSrc={logoSrc} enderecoLocal={enderecoLocal} />
            </div>
          </div>
        </div>
      </div>

      <div className="certificado-impressao" aria-hidden="true">
        <FolhaCertificado
          dados={paraImprimir ?? dados}
          modelo={modeloImpressao}
          logoSrc={logoImpressao}
          enderecoLocal={enderecoImpressao}
        />
      </div>
    </div>
  );
}

function FolhaCertificado({
  dados,
  modelo,
  logoSrc,
  enderecoLocal,
}: {
  dados: CertificadoDados;
  modelo: ModeloCertificado;
  logoSrc: string;
  enderecoLocal?: string;
}) {
  const rotulo = "border border-[#3f3f3f] bg-[#e9edf1] px-2 py-1.5 text-[12px] font-bold uppercase leading-tight";
  const valor = "border border-[#3f3f3f] px-2 py-1.5 text-[12px] leading-tight";

  return (
    <div className="certificado-folha bg-white text-black">
      <div className="flex items-center justify-between gap-4 border-b-2 border-black pb-3">
        {logoSrc ? (
          <img src={logoSrc} alt={dados.emitenteNome || "Logo do emitente"} className="h-[76px] max-w-[280px] object-contain object-left" />
        ) : (
          <div className="flex h-[76px] w-14 items-center justify-center text-[10px] font-bold text-[#666]">LOGO</div>
        )}
        <div className="min-w-0 text-right">
          <p className="text-[12px] font-black uppercase leading-tight">{dados.emitenteNome || "Emitente"}</p>
          <p className="mt-1 text-[10px] leading-tight text-[#333]">{dados.emitenteEndereco}</p>
        </div>
      </div>

      <div className="py-3 text-center">
        <h1 className="text-[20px] font-black uppercase leading-none tracking-[0.12em]">Certificado de Qualidade</h1>
        <p className="mt-1.5 text-[14px] font-bold">
          CERTIFICADO Nº {dados.codigoCliente || dados.numero} / {dataCompacta(dados.data)}
        </p>
      </div>

      <div>
      <p className="mb-2 text-[12px]">
        <strong>Rastreamento da Matéria-Prima:</strong> {dados.rastreamento || "—"} <span className="mx-1.5">/</span>
        <strong>Fornecedor:</strong> {dados.fornecedor || "—"}
      </p>

      <table className="w-full border-collapse table-fixed" style={{ width: "100%" }}>
        <colgroup>
          <col style={{ width: "16%" }} />
          <col style={{ width: "34%" }} />
          <col style={{ width: "16%" }} />
          <col style={{ width: "34%" }} />
        </colgroup>
        <tbody>
          <tr>
            <td className={rotulo}>Produto</td>
            <td className={`${valor} font-bold`}>{dados.produto || "—"}</td>
            <td className={rotulo}>Têmpera</td>
            <td className={valor}>{modelo.tempera}</td>
          </tr>
          <tr>
            <td className={rotulo}>Pedido</td>
            <td className={valor}>{dados.pedido || "—"}</td>
            <td className={rotulo}>Liga</td>
            <td className={valor}>{modelo.liga}</td>
          </tr>
          <tr>
            <td className={rotulo}>NF</td>
            <td className={valor}>{dados.nf || "—"}</td>
            <td className={rotulo}>Dureza</td>
            <td className={valor}>{dados.dureza || "—"}</td>
          </tr>
          <tr>
            <td className={rotulo}>Cliente</td>
            <td className={`${valor} font-bold`} colSpan={3}>{dados.cliente || "—"}</td>
          </tr>
          <tr>
            <td className={rotulo}>Data</td>
            <td className={valor}>{isoParaBR(dados.data) || "—"}</td>
            <td className={rotulo}>Certificado</td>
            <td className={valor}>Nº {dados.codigoCliente || dados.numero}</td>
          </tr>
        </tbody>
      </table>
      </div>

      <div>
      <p className="mb-2 text-center text-[12px] font-black uppercase tracking-wide">Composição Química</p>
      <table className="w-full border-collapse text-center table-fixed" style={{ width: "100%" }}>
        <colgroup>
          <col style={{ width: "36%" }} />
          <col style={{ width: "42%" }} />
          <col style={{ width: "22%" }} />
        </colgroup>
        <thead>
          <tr>
            <th className={`${rotulo} text-left`}>Elementos</th>
            <th className={rotulo}>Especificado (%) — Liga {modelo.liga}</th>
            <th className={rotulo}>Concentração (%)</th>
          </tr>
        </thead>
        <tbody>
          {modelo.elementos.map((e) => (
            <tr key={e.simbolo}>
              <td className={`${valor} text-left`}>
                <strong>{e.simbolo}</strong> {e.nome}
              </td>
              <td className={valor}>{e.especificado}</td>
              <td className={valor}>{e.concentracao}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      <div className="space-y-1.5 text-[11px] leading-snug">
        <p>
          <strong>PROCESSO DE FABRICAÇÃO:</strong> Processo por deformação com tarugo a quente.
        </p>
        <p>
          <strong>ACABAMENTO:</strong> Acabamento nº 2: Rugosidade limite 2,5 micrômetros.
        </p>
        <p>
          <strong>TOLERÂNCIAS DIMENSIONAIS:</strong> De acordo com norma ABNT NBR 8116.
        </p>
        <p>
          <strong>Obs.:</strong> {dados.obs || "—"}
        </p>
      </div>

      <div className="certificado-assinatura mt-4 flex justify-end">
        <div className="w-[280px] border-t border-black pt-1.5 text-center">
          <p className="text-[12px] font-bold">Cleiton Ferreira</p>
          <p className="text-[10px]">Coordenador de Processos e Qualidade</p>
        </div>
      </div>
    </div>
  );
}
