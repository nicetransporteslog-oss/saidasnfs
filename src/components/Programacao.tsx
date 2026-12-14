import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Download, History, MapPin, Printer, Settings2, Share2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CampoData, ListaSuspensa } from "@/components/campos";
import { PlacaVeiculo } from "@/components/Identificacao";
import { indexarEnderecos, montarTrechosRota, normalizarChave, type EnderecoEntrega } from "@/lib/enderecos";
import { formatarPlaca, type Listas, type Viagem } from "@/lib/viagens";
import {
  carregarDiasProgramacao, carregarTiposProgramacao, chavePlaca, DIVISOES_PROGRAMACAO,
  duplicatasNoDia, entregaVazia, formatarPeso, linhaVazia, pessoaDuplicada, pesoCarregado,
  PLACAS_PROGRAMACAO, renomearTipoEmDias, salvarDiasProgramacao, salvarTiposProgramacao, tipoEmUso,
  type EstadoProgramacao, type EntregaProgramacao, type LinhaProgramacao, type TipoProgramacao,
} from "@/lib/programacao";
import {
  carregarBackupsProgramacao, datasComBackup, registrarBackupsProgramacao, ultimoBackupPorData,
  type BackupProgramacao,
} from "@/lib/programacao-backups";
import { cn } from "@/lib/utils";

const hojeISO = () => new Date().toISOString().slice(0, 10);
const dataBR = (iso: string) => (iso || "").split("-").reverse().join("/");

/** Converte #RRGGBB em rgba para usar a cor do tipo como fundo suave do card. */
const comAlpha = (hex: string, alpha: number) => {
  const valor = Number.parseInt(hex.replace("#", ""), 16);
  return `rgba(${(valor >> 16) & 255}, ${(valor >> 8) & 255}, ${valor & 255}, ${alpha})`;
};

function deslocarData(iso: string, dias: number): string {
  const data = new Date(`${iso}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

type TipoRascunho = { nome: string; fundo: string; texto: string };

function EditorTipo({ tipo, emUso, onSalvar, onExcluir }: {
  tipo: TipoProgramacao;
  emUso: boolean;
  onSalvar: (id: string, rascunho: TipoRascunho) => void;
  onExcluir: (id: string) => void;
}) {
  const [rascunho, setRascunho] = useState<TipoRascunho>({ nome: tipo.nome, fundo: tipo.fundo, texto: tipo.texto });
  const alterou = rascunho.nome !== tipo.nome || rascunho.fundo !== tipo.fundo || rascunho.texto !== tipo.texto;
  const podeExcluir = !tipo.padrao && !emUso;
  return (
    <div className="grid gap-2 rounded-lg border border-border/60 bg-background/50 p-2 sm:grid-cols-[1fr_auto_auto_auto_auto] sm:items-center">
      <Input aria-label={`Nome do tipo ${tipo.nome}`} className="h-8 text-xs font-bold uppercase" value={rascunho.nome} onChange={(e) => setRascunho((r) => ({ ...r, nome: e.target.value.toLocaleUpperCase("pt-BR") }))} />
      <label className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
        <input type="color" aria-label={`Cor de fundo do tipo ${tipo.nome}`} className="h-8 w-9 cursor-pointer rounded border border-input bg-transparent" value={rascunho.fundo} onChange={(e) => setRascunho((r) => ({ ...r, fundo: e.target.value }))} />Fundo
      </label>
      <label className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
        <input type="color" aria-label={`Cor do texto do tipo ${tipo.nome}`} className="h-8 w-9 cursor-pointer rounded border border-input bg-transparent" value={rascunho.texto} onChange={(e) => setRascunho((r) => ({ ...r, texto: e.target.value }))} />Texto
      </label>
      <span className="min-w-20 rounded px-2 py-1 text-center text-[11px] font-black uppercase" style={{ backgroundColor: rascunho.fundo, color: rascunho.texto }}>Prévia</span>
      <div className="flex items-center gap-1">
        <Button size="sm" className="h-8" disabled={!alterou || !rascunho.nome.trim()} onClick={() => onSalvar(tipo.id, { ...rascunho, nome: rascunho.nome.trim() })}>Salvar</Button>
        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" disabled={!podeExcluir} title={tipo.padrao ? "Tipo padrão não pode ser excluído" : emUso ? "Tipo em uso por veículos" : "Excluir tipo"} aria-label={`Excluir tipo ${tipo.nome}`} onClick={() => onExcluir(tipo.id)}><Trash2 className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

export default function Programacao({ viagens, enderecos, listas, onAdicionarLocal, onAdicionarPessoa }: {
  viagens: Viagem[];
  enderecos: EnderecoEntrega[];
  listas: Listas;
  /** Persiste na lista mestra um local digitado que ainda não exista. */
  onAdicionarLocal?: (valor: string) => void;
  /** Persiste na lista mestra um motorista/ajudante digitado que ainda não exista. */
  onAdicionarPessoa?: (campo: "motorista" | "ajudante", valor: string) => void;
}) {
  const [data, setData] = useState(hojeISO);
  const [tipos, setTipos] = useState<TipoProgramacao[]>([]);
  const [dias, setDias] = useState<EstadoProgramacao>({});
  const [carregado, setCarregado] = useState(false);
  const [modoObs, setModoObs] = useState<Record<string, boolean>>({});
  const [gerenciar, setGerenciar] = useState(false);
  const [novo, setNovo] = useState<TipoRascunho>({ nome: "", fundo: "#002e5f", texto: "#ffffff" });
  const [ocupado, setOcupado] = useState(false);
  const [backupsAbertos, setBackupsAbertos] = useState(false);
  const [backupData, setBackupData] = useState(data);
  const [backups, setBackups] = useState<BackupProgramacao[]>([]);
  const [focoPlaca, setFocoPlaca] = useState<string | null>(null);
  const indiceEnderecos = useMemo(() => indexarEnderecos(enderecos), [enderecos]);

  /** Abre no Google Maps a rota das entregas do card, saindo da origem fixa em Arujá. */
  const abrirMapsDaLinha = (linha: LinhaProgramacao) => {
    const vistos = new Set<string>();
    const paradas = linha.entregas
      .map((entrega) => entrega.local.trim())
      .filter(Boolean)
      .map((local) => indiceEnderecos.get(normalizarChave(local)))
      .filter((endereco): endereco is EnderecoEntrega => !!endereco)
      .filter((endereco) => {
        if (vistos.has(endereco.id)) return false;
        vistos.add(endereco.id);
        return true;
      });
    const trechos = montarTrechosRota(paradas);
    if (!trechos.length) {
      toast.error("Nenhum endereço cadastrado para as entregas deste veículo.");
      return;
    }
    window.open(trechos[0]!.url, "_blank", "noopener,noreferrer");
    if (trechos.length > 1) {
      toast.info(`Rota dividida em ${trechos.length} trechos. Abrimos o trecho 1; os demais estão na aba Rota.`);
    }
  };

  useEffect(() => {
    if (!focoPlaca) return;
    const timer = setTimeout(() => setFocoPlaca(null), 1800);
    return () => clearTimeout(timer);
  }, [focoPlaca]);

  useEffect(() => {
    setTipos(carregarTiposProgramacao());
    setDias(carregarDiasProgramacao());
    setCarregado(true);
  }, []);

  useEffect(() => { if (carregado) salvarTiposProgramacao(tipos); }, [tipos, carregado]);
  useEffect(() => {
    if (!carregado) return;
    salvarDiasProgramacao(dias);
    registrarBackupsProgramacao(dias);
  }, [dias, carregado]);

  const doDia = useMemo(() => viagens.filter((v) => v.data === data), [viagens, data]);
  const linhas = useMemo(() => PLACAS_PROGRAMACAO.map((placa) => {
    const salva = dias[data]?.[chavePlaca(placa)];
    if (salva) return salva;
    const origem = doDia.find((v) => formatarPlaca(v.veiculo) === chavePlaca(placa));
    return {
      ...linhaVazia(placa),
      motorista: origem?.motorista ?? "",
      ajudante: origem?.ajudante ?? "",
      tipoLocal: tipos[0]?.nome ?? "",
    };
  }), [dias, data, doDia, tipos]);
  const duplicatas = useMemo(() => duplicatasNoDia(linhas), [linhas]);

  const atualizar = (linha: LinhaProgramacao, patch: Partial<LinhaProgramacao>) => {
    for (const campo of ["motorista", "ajudante"] as const) {
      if (!(campo in patch)) continue;
      const nome = String(patch[campo] ?? "").trim();
      if (!nome) continue;
      const duplicata = pessoaDuplicada(linhas, campo, nome, linha.placa);
      if (duplicata) {
        toast.warning(`${campo === "motorista" ? "Motorista" : "Ajudante"} ${nome} já está sendo usado em ${duplicata} nesta data`);
      }
    }
    const chave = chavePlaca(linha.placa);
    setDias((anterior) => {
      const dia = anterior[data] ?? {};
      return { ...anterior, [data]: { ...dia, [chave]: { ...(dia[chave] ?? linha), ...patch, placa: linha.placa } } };
    });
  };

  const atualizarEntrega = (linha: LinhaProgramacao, indice: number, patch: Partial<EntregaProgramacao>) => {
    const entregas = linha.entregas.map((entrega, i) => i === indice ? { ...(entrega ?? entregaVazia()), ...patch } : (entrega ?? entregaVazia()));
    while (entregas.length < DIVISOES_PROGRAMACAO.length) entregas.push(entregaVazia());
    atualizar(linha, { entregas });
  };

  const alternarModo = (linha: LinhaProgramacao) => {
    const chave = chavePlaca(linha.placa);
    setModoObs((anterior) => ({ ...anterior, [chave]: !anterior[chave] }));
  };

  /** Limpa local e peso de uma divisão de entrega. */
  const limparEntrega = (linha: LinhaProgramacao, indice: number) => {
    const entrega = linha.entregas[indice] ?? entregaVazia();
    if (!entrega.local && !entrega.peso) { toast.info(`${DIVISOES_PROGRAMACAO[indice]} de ${linha.placa} já está vazia`); return; }
    atualizarEntrega(linha, indice, { local: "", peso: "" });
    toast.success(`${DIVISOES_PROGRAMACAO[indice]} de ${linha.placa} limpa`);
  };

  /** Limpa todos os dados do veículo na data atual, mantendo o restante do dia. */
  const limparLinha = (linha: LinhaProgramacao) => {
    const temDados = !!linha.motorista || !!linha.ajudante || !!linha.tipoLocal || !!linha.observacao.trim()
      || linha.entregas.some((e) => !!e.local || !!e.peso);
    if (!temDados) { toast.info(`${linha.placa} já está vazio em ${dataBR(data)}`); return; }
    if (!confirm(`Limpar todas as informações de ${linha.placa} em ${dataBR(data)}?`)) return;
    const chave = chavePlaca(linha.placa);
    setDias((anterior) => {
      const dia = anterior[data] ?? {};
      return { ...anterior, [data]: { ...dia, [chave]: linhaVazia(linha.placa) } };
    });
    setModoObs((anterior) => ({ ...anterior, [chave]: false }));
    setFocoPlaca(chave);
    toast.success(`Card de ${linha.placa} limpo`);
  };

  /** Atalho do índice de placas: rola até o card e destaca por alguns instantes. */
  const irParaVeiculo = (placa: string) => {
    const chave = chavePlaca(placa);
    document.getElementById(`programacao-${chave}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setFocoPlaca(chave);
  };

  const adicionarTipo = () => {
    const nome = novo.nome.trim();
    if (!nome) { toast.error("Informe o nome do tipo/local"); return; }
    if (tipos.some((t) => t.nome === nome)) { toast.error("Já existe um tipo com esse nome"); return; }
    setTipos((anteriores) => [...anteriores, { id: crypto.randomUUID(), nome, fundo: novo.fundo, texto: novo.texto, padrao: false }]);
    setNovo({ nome: "", fundo: "#002e5f", texto: "#ffffff" });
    toast.success("Tipo/local criado");
  };

  const salvarTipo = (id: string, rascunho: TipoRascunho) => {
    const anterior = tipos.find((t) => t.id === id);
    if (!anterior) return;
    if (tipos.some((t) => t.id !== id && t.nome === rascunho.nome)) { toast.error("Já existe um tipo com esse nome"); return; }
    if (rascunho.nome !== anterior.nome) setDias((estado) => renomearTipoEmDias(estado, anterior.nome, rascunho.nome));
    setTipos((anteriores) => anteriores.map((t) => t.id === id ? { ...t, ...rascunho } : t));
    toast.success("Tipo/local atualizado em todos os veículos");
  };

  const excluirTipo = (id: string) => {
    const tipo = tipos.find((t) => t.id === id);
    if (!tipo || tipo.padrao) return;
    if (tipoEmUso(dias, tipo.nome) || linhas.some((l) => l.tipoLocal === tipo.nome)) {
      toast.error("Não é possível excluir: tipo em uso por veículos");
      return;
    }
    setTipos((anteriores) => anteriores.filter((t) => t.id !== id));
    toast.success("Tipo/local excluído");
  };

  const abrirBackup = (backup: BackupProgramacao) => {
    setData(backup.data);
    setBackupData(backup.data);
    setDias((anterior) => ({ ...anterior, [backup.data]: backup.dia }));
    setBackupsAbertos(false);
    toast.success(`Programação de ${dataBR(backup.data)} restaurada`);
  };

  const compartilhar = async (acao: "pdf" | "imagem" | "whatsapp") => {
    try {
      setOcupado(true);
      const modulo = await import("@/lib/compartilhar-programacao");
      const dados = { data, linhas, tipos };
      if (acao === "pdf") await modulo.imprimirProgramacao(dados);
      else if (acao === "imagem") await modulo.baixarImagemProgramacao(dados);
      else await modulo.compartilharProgramacao(dados);
    } catch {
      toast.error("Não foi possível gerar a programação");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="space-y-3">
      <Card className="cartao-azul">
        <div className="cartao-azul-cabecalho">
          <div className="flex items-center gap-2"><CalendarDays className="h-5 w-5" /><p className="font-display text-sm font-black uppercase tracking-wide">Programação de entregas</p></div>
          <span className="text-xs opacity-80">{PLACAS_PROGRAMACAO.length} veículos · {DIVISOES_PROGRAMACAO.length} divisões por veículo</span>
        </div>
        <CardContent className="cartao-azul-corpo space-y-2 p-2">
          <div className="flex flex-wrap items-end gap-1.5">
            <div className="space-y-0.5"><Label className="text-[10px]">Data</Label><CampoData value={data} onChange={setData} className="h-8 w-36 text-xs" /></div>
            <Button type="button" variant="outline" className="h-8 w-8" onClick={() => setData((d) => deslocarData(d, -1))} title="Dia anterior" aria-label="Dia anterior"><ChevronLeft className="h-3 w-3" /></Button>
            <Button type="button" variant="outline" className="h-8 w-8" onClick={() => setData((d) => deslocarData(d, 1))} title="Próximo dia" aria-label="Próximo dia"><ChevronRight className="h-3 w-3" /></Button>
            <Button type="button" variant="ghost" className="h-8 px-2 text-xs" onClick={() => setData(hojeISO())}>Hoje</Button>
            <div className="ml-auto flex flex-wrap items-center gap-1.5 no-print">
              <Button type="button" variant="outline" className="h-8 gap-1 px-2 text-[11px]" onClick={() => { setBackups(carregarBackupsProgramacao()); setBackupData(data); setBackupsAbertos(true); }}><History className="h-3.5 w-3.5" />Backups</Button>
              <Button type="button" variant="outline" className="h-8 gap-1 px-2 text-[11px]" onClick={() => setGerenciar(true)}><Settings2 className="h-3.5 w-3.5" />Gerenciar Tipos</Button>
              <Button type="button" className="h-8 gap-1 px-2 text-[11px]" disabled={ocupado} onClick={() => void compartilhar("pdf")}><Printer className="h-3.5 w-3.5" />PDF</Button>
              <Button type="button" className="h-8 gap-1 px-2 text-[11px]" disabled={ocupado} onClick={() => void compartilhar("imagem")}><Download className="h-3.5 w-3.5" />Imagem</Button>
              <Button type="button" className="h-8 gap-1 px-2 text-[11px]" disabled={ocupado} onClick={() => void compartilhar("whatsapp")}><Share2 className="h-3.5 w-3.5" />WhatsApp</Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tipos.map((tipo) => (
              <span key={tipo.id} className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase" style={{ backgroundColor: tipo.fundo, color: tipo.texto }}>{tipo.nome}</span>
            ))}
          </div>
          <div className="no-print flex flex-wrap items-center gap-1 rounded-md border border-border/50 bg-background/40 p-1">
            <span className="px-1 text-[9px] font-black uppercase text-muted-foreground">Veículos</span>
            {linhas.map((linha) => {
              const tipo = tipos.find((t) => t.nome === linha.tipoLocal);
              const preenchidas = linha.entregas.filter((e) => e.local.trim()).length;
              return (
                <button
                  key={linha.placa}
                  type="button"
                  onClick={() => irParaVeiculo(linha.placa)}
                  title={`${chavePlaca(linha.placa)} · ${linha.motorista || "sem motorista"}${linha.ajudante ? ` · ${linha.ajudante}` : ""} · ${preenchidas}/${DIVISOES_PROGRAMACAO.length} entregas`}
                  className={cn("rounded border px-2 py-1 text-[11px] font-black uppercase transition-colors hover:opacity-80", !tipo && "border-border/60 bg-muted text-foreground", focoPlaca === chavePlaca(linha.placa) && "ring-2 ring-primary")}
                  style={tipo ? { borderColor: tipo.fundo, backgroundColor: tipo.fundo, color: tipo.texto } : undefined}
                >
                  {chavePlaca(linha.placa)}
                  <span className="ml-1 text-[10px] font-bold opacity-70">{preenchidas}/{DIVISOES_PROGRAMACAO.length}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {duplicatas.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border-2 border-amber-400/70 bg-amber-400/10 p-2 text-[11px] font-bold text-amber-800 no-print" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Atenção: pessoa repetida em {dataBR(data)} — {duplicatas.map((d) => `${d.nome} (${d.placas.join(", ")})`).join("; ")}.
            Ajuste para não duplicar motorista ou ajudante no mesmo dia.
          </span>
        </div>
      )}

      <div className="grid items-start gap-2 lg:grid-cols-2 2xl:grid-cols-3">
        {linhas.map((linha) => {
          const chave = chavePlaca(linha.placa);
          const tipo = tipos.find((t) => t.nome === linha.tipoLocal);
          const comObs = !!linha.observacao.trim();
          const emObs = !!modoObs[chave];
          const preenchidas = linha.entregas.filter((e) => e.local.trim()).length;
          const corFundo = tipo ? comAlpha(tipo.fundo, 0.18) : undefined;
          return (
            <article
              key={linha.placa}
              id={`programacao-${chave}`}
              className={cn("@container scroll-mt-4 overflow-hidden rounded-xl border-[3px] bg-card/90 font-bold shadow-lg transition-shadow", !tipo && "border-primary/40", focoPlaca === chave && "ring-4 ring-primary/70")}
              style={tipo ? { borderColor: tipo.fundo } : undefined}
            >
              <div className="flex items-center justify-between gap-1 px-2 py-1" style={{ backgroundColor: tipo?.fundo ?? "#334155", color: tipo?.texto ?? "#ffffff" }}>
                <span className="text-[10px] font-black uppercase tracking-wider">Veículo</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => abrirMapsDaLinha(linha)}
                    className="flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2 py-0.5 text-[10px] font-black uppercase text-sky-700 shadow-sm hover:bg-sky-50"
                    title={`Abrir no Google Maps a rota das entregas de ${linha.placa} em ${dataBR(data)}`}
                    aria-label={`Abrir rota de ${linha.placa} no Google Maps`}
                  >
                    <MapPin className="h-3 w-3" />Maps
                  </button>
                  <button
                    type="button"
                    onClick={() => limparLinha(linha)}
                    className="flex items-center gap-1 rounded-md border border-red-300 bg-white px-2 py-0.5 text-[10px] font-black uppercase text-red-600 shadow-sm hover:bg-red-50"
                    title={`Limpar todas as informações de ${linha.placa} em ${dataBR(data)}`}
                    aria-label={`Limpar card de ${linha.placa}`}
                  >
                    <Trash2 className="h-3 w-3" />Limpar
                  </button>
                </div>
              </div>
              <div className="p-2" style={tipo ? { backgroundColor: corFundo } : undefined}>
              <div className="mb-1.5 flex flex-col items-center border-b border-border/50 pb-1.5 text-center">
                <PlacaVeiculo texto={linha.placa} />
                <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                  {tipo && <span className="rounded px-2 py-0.5 text-[10px] font-black uppercase" style={{ backgroundColor: tipo.fundo, color: tipo.texto }}>{tipo.nome}</span>}
                  <span className="rounded border border-border/60 bg-background/70 px-2 py-0.5 text-[10px] font-black uppercase text-foreground">{preenchidas}/{DIVISOES_PROGRAMACAO.length} entregas</span>
                  {pesoCarregado(linha) > 0 && (
                    <span className="text-[10px] font-black text-primary" title={`Peso carregado: ${formatarPeso(pesoCarregado(linha))}`}>
                      Peso: {formatarPeso(pesoCarregado(linha))}
                    </span>
                  )}
                </div>
              </div>
              <div className="grid gap-1.5 @md:grid-cols-3 @md:items-end">
                <div className="min-w-0 space-y-0.5 rounded p-1" style={linha.motorista ? { backgroundColor: corFundo } : undefined}>
                  <Label className="text-[10px] font-black">Motorista</Label>
                  <ListaSuspensa
                    valor={linha.motorista}
                    opcoes={listas.motorista}
                    aoMudar={(motorista) => atualizar(linha, { motorista })}
                    aoAdicionar={(valor) => onAdicionarPessoa?.("motorista", valor)}
                    permitirNovo
                    compacto
                    negrito
                    className="justify-center text-center text-[11px]"
                    placeholder="Selecione o motorista"
                    rotuloBusca="Pesquisar motorista..."
                    rotuloNovo="Novo motorista"
                    mensagemSucesso="Motorista adicionado com sucesso"
                    ariaLabel={`Motorista de ${linha.placa}`}
                  />
                </div>
                <div className="min-w-0 space-y-0.5 rounded p-1" style={linha.ajudante ? { backgroundColor: corFundo } : undefined}>
                  <Label className="text-[10px] font-black">Ajudante</Label>
                  <ListaSuspensa
                    valor={linha.ajudante}
                    opcoes={listas.ajudante}
                    aoMudar={(ajudante) => atualizar(linha, { ajudante })}
                    aoAdicionar={(valor) => onAdicionarPessoa?.("ajudante", valor)}
                    permitirNovo
                    compacto
                    negrito
                    className="justify-center text-center text-[11px]"
                    placeholder="Selecione o ajudante"
                    rotuloBusca="Pesquisar ajudante..."
                    rotuloNovo="Novo ajudante"
                    mensagemSucesso="Ajudante adicionado com sucesso"
                    ariaLabel={`Ajudante de ${linha.placa}`}
                  />
                </div>
                <div className="min-w-0 space-y-0.5 rounded p-1" style={linha.tipoLocal ? { backgroundColor: corFundo } : undefined}>
                  <Label className="text-[10px] font-black">Tipo / Local</Label>
                  <div className="flex items-center gap-1">
                    <select aria-label={`Tipo/local de ${linha.placa}`} className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-1.5 text-[10px] font-bold text-foreground" value={linha.tipoLocal} onChange={(e) => atualizar(linha, { tipoLocal: e.target.value })}>
                      <option value="">Sem tipo</option>
                      {tipos.map((t) => <option key={t.id} value={t.nome} style={{ backgroundColor: t.fundo, color: t.texto }}>{t.nome}</option>)}
                    </select>
                    {tipo && <span className="shrink-0 rounded px-1.5 py-1 text-[9px] font-black uppercase" style={{ backgroundColor: tipo.fundo, color: tipo.texto }}>{tipo.nome}</span>}
                  </div>
                </div>
              </div>

              <div className="mt-1.5 flex items-center gap-1 border-t border-border/50 pt-1.5">
                <button type="button" onClick={() => emObs && alternarModo(linha)} className={cn("rounded px-2 py-1 text-[11px] font-black uppercase", !emObs ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>Entregas ({DIVISOES_PROGRAMACAO.length} divisões)</button>
                <button type="button" onClick={() => !emObs && alternarModo(linha)} className={cn("flex items-center gap-1 rounded px-2 py-1 text-[11px] font-black uppercase", emObs ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                  Observação {comObs && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-label="Observação preenchida" />}
                </button>
                {comObs && !emObs && <span className="ml-auto truncate text-[10px] font-bold text-muted-foreground" title={linha.observacao}>{linha.observacao}</span>}
              </div>

              {emObs ? (
                <div className="mt-1.5 space-y-1">
                  <Textarea rows={2} aria-label={`Observação de ${linha.placa}`} className="text-[12px] font-bold uppercase" placeholder="Janela de descarga, restrição de acesso, pendência de nota, motivo da manutenção..." value={linha.observacao} onChange={(e) => atualizar(linha, { observacao: e.target.value.toLocaleUpperCase("pt-BR") })} />
                  <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[10px] font-bold" onClick={() => alternarModo(linha)}>Voltar às entregas</Button>
                </div>
              ) : (
                <div className="mt-1.5 grid gap-1.5 @md:grid-cols-2 @4xl:grid-cols-4">
                  {DIVISOES_PROGRAMACAO.map((rotulo, i) => {
                    const entrega = linha.entregas[i] ?? entregaVazia();
                    return (
                      <div key={rotulo} className="min-w-0 space-y-0.5 rounded-md border-2 border-border/70 bg-background/60 p-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="w-5" aria-hidden="true" />
                          <Label className="flex-1 text-center text-[12px] font-black uppercase text-primary">{rotulo}</Label>
                          <button
                            type="button"
                            onClick={() => limparEntrega(linha, i)}
                            className={cn("rounded border border-destructive/50 bg-destructive/10 p-0.5 text-destructive hover:bg-destructive/25", !entrega.local && !entrega.peso && "opacity-30")}
                            title={`Limpar ${rotulo} de ${linha.placa}`}
                            aria-label={`Limpar ${rotulo} de ${linha.placa}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <ListaSuspensa
                          valor={entrega.local}
                          opcoes={listas.local}
                          aoMudar={(local) => atualizarEntrega(linha, i, { local })}
                          aoAdicionar={onAdicionarLocal}
                          permitirNovo
                          compacto
                          negrito
                          className="justify-center text-center"
                          placeholder="Selecione o local"
                          rotuloBusca="Pesquisar local..."
                          rotuloNovo="Novo local"
                          mensagemSucesso="Local adicionado com sucesso"
                          ariaLabel={`Local da ${rotulo} de ${linha.placa}`}
                        />
                        <div className="flex items-center gap-1">
                          <Label className="shrink-0 text-[10px] font-black">Peso (kg)</Label>
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            aria-label={`Peso carregado na ${rotulo} de ${linha.placa}`}
                            className="h-7 min-w-0 flex-1 text-center text-[12px] font-bold"
                            placeholder="0"
                            value={entrega.peso}
                            onChange={(e) => atualizarEntrega(linha, i, { peso: e.target.value })}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              </div>
            </article>
          );
        })}
      </div>

      {backupsAbertos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 no-print" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setBackupsAbertos(false); }}>
          <div className="max-h-[85vh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-xl border-2 border-primary/60 bg-card p-3 shadow-2xl" role="dialog" aria-modal="true" aria-label="Backups da programação">
            <div className="flex items-center justify-between gap-2 border-b-2 border-border/60 pb-2">
              <h3 className="flex items-center gap-2 font-display text-sm font-black uppercase text-primary"><History className="h-4 w-4" />Backups da programação</h3>
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setBackupsAbertos(false)} aria-label="Fechar"><X className="h-4 w-4" /></Button>
            </div>
            <div className="flex flex-wrap items-end gap-1.5">
              <div className="space-y-0.5"><Label className="text-[10px]">Pesquisar dia</Label><CampoData value={backupData} onChange={setBackupData} className="h-8 w-40 text-xs" /></div>
              <Button type="button" className="h-8 px-3 text-xs" onClick={() => {
                const encontrado = ultimoBackupPorData(backupData, backups);
                if (!encontrado) { toast.error("Nenhum backup encontrado para essa data"); return; }
                abrirBackup(encontrado);
              }}>Buscar dia</Button>
            </div>
            <p className="text-[10px] text-muted-foreground">Uma versão é salva automaticamente sempre que um dia preenchido é alterado. Escolha uma data para ver a programação novamente.</p>
            <div className="space-y-1">
              {datasComBackup(backups).length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">Nenhum backup ainda. Preencha um dia para criar o primeiro.</p>}
              {datasComBackup(backups).map((iso) => {
                const versoes = backups.filter((b) => b.data === iso);
                const maisRecente = versoes[0]!;
                return (
                  <div key={iso} className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 bg-background/40 p-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black uppercase text-foreground">{dataBR(iso)}</p>
                      <p className="text-[10px] text-muted-foreground">{versoes.length} versão(ões) · última em {new Date(maisRecente.criadoEm).toLocaleString("pt-BR")}</p>
                    </div>
                    <Button type="button" size="sm" className="h-7 text-[11px]" onClick={() => abrirBackup(maisRecente)}>Abrir</Button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {gerenciar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 no-print" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setGerenciar(false); }}>
          <div className="max-h-[85vh] w-full max-w-3xl space-y-3 overflow-y-auto rounded-xl border-2 border-primary/60 bg-card p-3 shadow-2xl" role="dialog" aria-modal="true" aria-label="Gerenciar tipos e locais">
            <div className="flex items-center justify-between gap-2 border-b-2 border-border/60 pb-2">
              <h3 className="font-display text-sm font-black uppercase text-primary">Gerenciar Tipos/Locais</h3>
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setGerenciar(false)} aria-label="Fechar"><X className="h-4 w-4" /></Button>
            </div>
            <div className="space-y-2">
              {tipos.map((tipo) => <EditorTipo key={tipo.id} tipo={tipo} emUso={tipoEmUso(dias, tipo.nome) || linhas.some((l) => l.tipoLocal === tipo.nome)} onSalvar={salvarTipo} onExcluir={excluirTipo} />)}
            </div>
            <div className="space-y-2 rounded-lg border-2 border-primary/40 bg-background/40 p-2">
              <p className="text-xs font-black uppercase text-muted-foreground">Novo tipo/local</p>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto] sm:items-center">
                <Input aria-label="Nome do novo tipo" placeholder="Ex.: COLETA, TRANSFERÊNCIA, DEDICADO" className="h-8 text-xs uppercase" value={novo.nome} onChange={(e) => setNovo((n) => ({ ...n, nome: e.target.value.toLocaleUpperCase("pt-BR") }))} />
                <label className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground"><input type="color" aria-label="Cor de fundo do novo tipo" className="h-8 w-9 cursor-pointer rounded border border-input bg-transparent" value={novo.fundo} onChange={(e) => setNovo((n) => ({ ...n, fundo: e.target.value }))} />Fundo</label>
                <label className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground"><input type="color" aria-label="Cor do texto do novo tipo" className="h-8 w-9 cursor-pointer rounded border border-input bg-transparent" value={novo.texto} onChange={(e) => setNovo((n) => ({ ...n, texto: e.target.value }))} />Texto</label>
                <span className="min-w-20 rounded px-2 py-1 text-center text-[11px] font-black uppercase" style={{ backgroundColor: novo.fundo, color: novo.texto }}>Prévia</span>
                <Button className="h-8" onClick={adicionarTipo}>Adicionar</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
