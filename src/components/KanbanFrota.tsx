import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, GripVertical, Info, Kanban, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { CampoData, InputComSugestoes } from "@/components/campos";
import { registrarLog } from "@/lib/logs";
import { cn } from "@/lib/utils";
import { formatarPlaca, kg, pesoViagem, TIPOS, type Listas, type NF, type Viagem } from "@/lib/viagens";

const CHAVE_KANBAN = "nc-kanban-frota-v1";

/** Placas exatas da frota; a normalização só é usada para casar com os cadastros existentes. */
export const PLACAS_FROTA = [
  "BYY3J82", "DIP5A99", "TIZ9B37", "TKE4H18", "TLV3A89",
  "GDI0C87", "SUU-0I44", "GDY5H31", "FCV6G15", "HMT7D53",
  "GEN0F35", "ELO1A63", "FYQ-1G19", "STT5A83", "SWF5E05",
] as const;

export const FASES = ["Aguardando Nota", "Em Rota", "Finalizado", "Manutenção"] as const;
export type FaseKanban = (typeof FASES)[number];

type NfKanban = NF & { valor?: number | undefined };
type VeiculoKanban = {
  placa: string;
  fase: FaseKanban;
  motorista: string;
  ajudante: string;
  nfs: NfKanban[];
  faseAlteradaEm?: string | undefined;
};
type DiaKanban = { veiculos: VeiculoKanban[] };
type EstadoKanban = Record<string, DiaKanban>;

const COR_FASE: Record<FaseKanban, { borda: string; fundo: string; texto: string; ponto: string }> = {
  "Aguardando Nota": { borda: "border-amber-400/60", fundo: "bg-amber-400/10", texto: "text-amber-300", ponto: "bg-amber-400" },
  "Em Rota": { borda: "border-sky-400/60", fundo: "bg-sky-400/10", texto: "text-sky-300", ponto: "bg-sky-400" },
  "Finalizado": { borda: "border-emerald-400/60", fundo: "bg-emerald-400/10", texto: "text-emerald-300", ponto: "bg-emerald-400" },
  "Manutenção": { borda: "border-rose-400/60", fundo: "bg-rose-400/10", texto: "text-rose-300", ponto: "bg-rose-400" },
};

const hojeISO = () => new Date().toISOString().slice(0, 10);

function deslocarData(iso: string, dias: number): string {
  const data = new Date(`${iso}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

function hora(iso?: string): string {
  if (!iso) return "";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function pesoVeiculo(v: VeiculoKanban): number {
  return pesoViagem(v);
}

function nfVazia(): NfKanban {
  return { nf: "", qtde: 0, peso: 0, cliente: "", local: "", tipo: "", conferida: false, valor: 0, obs: "" };
}

function viagensDoDia(viagens: Viagem[], data: string): Viagem[] {
  return viagens.filter((v) => v.data === data);
}

function inicializarDia(viagens: Viagem[], data: string): DiaKanban {
  const doDia = viagensDoDia(viagens, data);
  return {
    veiculos: PLACAS_FROTA.map((placa) => {
      const origem = doDia.find((v) => formatarPlaca(v.veiculo) === formatarPlaca(placa));
      return {
        placa,
        fase: "Aguardando Nota" as FaseKanban,
        motorista: origem?.motorista ?? "",
        ajudante: origem?.ajudante ?? "",
        nfs: (origem?.nfs ?? []).map((n) => ({ ...n })),
      };
    }),
  };
}

/** Preenche motorista/ajudante/NFs a partir dos cadastros quando o dia ainda não foi editado. */
function sincronizarComCadastros(dia: DiaKanban, viagens: Viagem[], data: string): DiaKanban {
  const doDia = viagensDoDia(viagens, data);
  let alterou = false;
  const veiculos = dia.veiculos.map((v) => {
    const origem = doDia.find((x) => formatarPlaca(x.veiculo) === formatarPlaca(v.placa));
    if (!origem) return v;
    const motorista = v.motorista || origem.motorista;
    const ajudante = v.ajudante || origem.ajudante;
    const nfs = v.nfs.length === 0 && origem.nfs.length ? origem.nfs.map((n) => ({ ...n })) : v.nfs;
    if (motorista === v.motorista && ajudante === v.ajudante && nfs === v.nfs) return v;
    alterou = true;
    return { ...v, motorista, ajudante, nfs };
  });
  return alterou ? { veiculos } : dia;
}

type ModalNfProps = {
  nf: NfKanban;
  aoSalvar: (nf: NfKanban) => void;
  aoFechar: () => void;
};

function ModalNf({ nf, aoSalvar, aoFechar }: ModalNfProps) {
  const [form, setForm] = useState<NfKanban>(() => ({ ...nf }));
  const set = <K extends keyof NfKanban>(chave: K, valor: NfKanban[K]) => setForm((anterior) => ({ ...anterior, [chave]: valor }));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) aoFechar(); }}>
      <div className="w-full max-w-lg space-y-3 rounded-xl border-2 border-primary/60 bg-card p-4 shadow-2xl" role="dialog" aria-modal="true" aria-label="Dados da nota fiscal">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-black uppercase text-primary">{form.id ? "Editar NF" : "Adicionar NF"}</h3>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={aoFechar} aria-label="Fechar"><X className="h-4 w-4" /></Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label>Número da NF</Label><Input value={form.nf} onChange={(e) => set("nf", e.target.value.toLocaleUpperCase("pt-BR"))} /></div>
          <div className="space-y-1"><Label>Tipo / Coleta</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={form.tipo ?? ""} onChange={(e) => set("tipo", e.target.value)}>
              <option value="">Sem status</option>
              {TIPOS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="space-y-1"><Label>Cliente</Label><Input value={form.cliente} onChange={(e) => set("cliente", e.target.value.toLocaleUpperCase("pt-BR"))} /></div>
          <div className="space-y-1"><Label>Destino</Label><Input value={form.local} onChange={(e) => set("local", e.target.value.toLocaleUpperCase("pt-BR"))} /></div>
          <div className="space-y-1"><Label>Peso (kg)</Label><Input type="number" inputMode="decimal" value={form.peso || ""} onChange={(e) => set("peso", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Volumes</Label><Input type="number" inputMode="decimal" value={form.qtde || ""} onChange={(e) => set("qtde", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Valor (R$)</Label><Input type="number" inputMode="decimal" value={form.valor || ""} onChange={(e) => set("valor", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Conferida</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={form.conferida ? "sim" : "nao"} onChange={(e) => set("conferida", e.target.value === "sim")}>
              <option value="nao">Não</option><option value="sim">Sim</option>
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2"><Label>Observação</Label><Textarea rows={2} value={form.obs ?? ""} onChange={(e) => set("obs", e.target.value.toLocaleUpperCase("pt-BR"))} /></div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={aoFechar}>Cancelar</Button>
          <Button onClick={() => aoSalvar({ ...form, id: form.id || crypto.randomUUID() })}>Salvar NF</Button>
        </div>
      </div>
    </div>
  );
}

type ModalNfsProps = {
  veiculo: VeiculoKanban;
  aoFechar: () => void;
  onAdicionarNf: () => void;
  onEditarNf: (indice: number) => void;
  onRemoverNf: (indice: number) => void;
};

/** Painel com todas as informações do veículo e das NFs, sem ocupar espaço no quadro. */
function ModalNfs({ veiculo, aoFechar, onAdicionarNf, onEditarNf, onRemoverNf }: ModalNfsProps) {
  const cor = COR_FASE[veiculo.fase];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) aoFechar(); }}>
      <div className="max-h-[85vh] w-full max-w-2xl space-y-2 overflow-y-auto rounded-xl border-2 border-primary/60 bg-card p-3 shadow-2xl" role="dialog" aria-modal="true" aria-label={`NFs do veículo ${veiculo.placa}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border/60 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-black uppercase text-foreground">{veiculo.placa}</span>
            <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-black uppercase", cor.borda, cor.texto)}>{veiculo.fase}</span>
            <span className="text-[11px] font-bold text-muted-foreground">{veiculo.nfs.length} NFs · {kg(pesoVeiculo(veiculo))}</span>
            {veiculo.faseAlteradaEm && <span className="text-[10px] text-muted-foreground">Fase alterada às {hora(veiculo.faseAlteradaEm)}</span>}
          </div>
          <div className="flex items-center gap-1">
            <Button size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={onAdicionarNf}><Plus className="h-3 w-3" />NF</Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={aoFechar} aria-label="Fechar"><X className="h-4 w-4" /></Button>
          </div>
        </div>
        {veiculo.nfs.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">Nenhuma NF neste dia.</p>}
        {veiculo.nfs.map((n, i) => (
          <div key={n.id ?? i} className="grid gap-1 rounded-md border border-border/60 bg-background/60 p-2 text-[11px] sm:grid-cols-2">
            <p className="sm:col-span-2">
              <span className="font-black uppercase text-foreground">{n.nf || "SEM NF"}</span>
              <span className="ml-2 font-bold text-foreground">{kg(n.peso)}</span>
              {n.tipo && <span className="ml-2 text-muted-foreground">{n.tipo}</span>}
              {n.conferida && <span className="ml-2 font-bold text-emerald-400">CONFERIDA</span>}
            </p>
            <p className="truncate text-muted-foreground" title={n.cliente}>Cliente: <span className="font-bold text-foreground">{n.cliente || "—"}</span></p>
            <p className="truncate text-muted-foreground" title={n.local}>Destino: <span className="font-bold text-foreground">{n.local || "—"}</span></p>
            <p className="text-muted-foreground">Volumes: <span className="font-bold text-foreground">{n.qtde || 0}</span></p>
            <p className="text-muted-foreground">Valor: <span className="font-bold text-foreground">{n.valor ? `R$ ${n.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "—"}</span></p>
            {n.obs && <p className="text-muted-foreground sm:col-span-2">Obs: <span className="font-bold text-foreground">{n.obs}</span></p>}
            <div className="flex justify-end gap-1 sm:col-span-2">
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => onEditarNf(i)} aria-label={`Editar NF ${n.nf || i + 1}`}><Pencil className="h-3 w-3" /></Button>
              <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" onClick={() => onRemoverNf(i)} aria-label={`Remover NF ${n.nf || i + 1}`}><Trash2 className="h-3 w-3" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

type CartaoProps = {
  veiculo: VeiculoKanban;
  motoristas: string[];
  ajudantes: string[];
  arrastando: boolean;
  onArrastar: () => void;
  onFimArraste: () => void;
  onFase: (fase: FaseKanban) => void;
  onEditar: (patch: Partial<VeiculoKanban>) => void;
  onVerDetalhes: () => void;
  onAdicionarNf: () => void;
};

/** Cartão compacto: duas linhas com placa, peso, NFs, fase, motorista e ajudante. */
function CartaoVeiculo({ veiculo, motoristas, ajudantes, arrastando, onArrastar, onFimArraste, onFase, onEditar, onVerDetalhes, onAdicionarNf }: CartaoProps) {
  const cor = COR_FASE[veiculo.fase];
  const alterado = veiculo.faseAlteradaEm ? hora(veiculo.faseAlteradaEm) : "";
  const numeros = veiculo.nfs.map((n) => n.nf).filter(Boolean).join(" · ") || "Sem NFs";
  return (
    <article
      draggable
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", veiculo.placa); e.dataTransfer.effectAllowed = "move"; onArrastar(); }}
      onDragEnd={onFimArraste}
      title={alterado ? `Fase alterada às ${alterado} · ${numeros}` : numeros}
      className={cn("rounded border-2 bg-card/85 p-1 shadow-sm", cor.borda, arrastando && "opacity-50")}
    >
      <div className="flex items-center gap-1">
        <GripVertical className="h-3 w-3 shrink-0 text-muted-foreground/50" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-display text-[10px] font-black uppercase tracking-wide text-foreground">{veiculo.placa}</span>
        <span className="shrink-0 font-display text-[10px] font-black text-foreground" title="Peso total das NFs">{kg(pesoVeiculo(veiculo))}</span>
        <button type="button" className="shrink-0 text-muted-foreground hover:text-primary" onClick={onVerDetalhes} aria-label={`Ver detalhes de ${veiculo.placa}`} title="Ver todas as NFs"><Info className="h-3 w-3" /></button>
      </div>
      <div className="mt-0.5 flex items-center gap-1">
        <select
          aria-label={`Fase do veículo ${veiculo.placa}`}
          className="h-[22px] w-[104px] shrink-0 rounded border border-input bg-background px-0.5 text-[9px] font-bold text-foreground"
          value={veiculo.fase}
          onChange={(e) => onFase(e.target.value as FaseKanban)}
        >
          {FASES.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <InputComSugestoes sugestoes={motoristas} className="h-[22px] min-w-0 flex-1 px-1 text-[9px] uppercase" placeholder="MOTORISTA" aria-label={`Motorista de ${veiculo.placa}`} value={veiculo.motorista} onChange={(e) => onEditar({ motorista: e.target.value.toLocaleUpperCase("pt-BR") })} />
        <InputComSugestoes sugestoes={ajudantes} className="h-[22px] min-w-0 flex-1 px-1 text-[9px] uppercase" placeholder="AJUDANTE" aria-label={`Ajudante de ${veiculo.placa}`} value={veiculo.ajudante} onChange={(e) => onEditar({ ajudante: e.target.value.toLocaleUpperCase("pt-BR") })} />
        <button type="button" className={cn("shrink-0 text-[9px] font-black uppercase", cor.texto)} onClick={onVerDetalhes} title={numeros}>{veiculo.nfs.length}NF</button>
        <button type="button" className="shrink-0 text-primary hover:text-primary/80" onClick={onAdicionarNf} aria-label={`Adicionar NF a ${veiculo.placa}`} title="Adicionar NF"><Plus className="h-3 w-3" /></button>
      </div>
      {alterado && <span className="sr-only">Fase alterada às {alterado}</span>}
    </article>
  );
}

export default function KanbanFrota({ viagens, listas }: { viagens: Viagem[]; listas: Listas }) {
  const [data, setData] = useState(hojeISO);
  const [estado, setEstado] = useState<EstadoKanban>({});
  const [carregado, setCarregado] = useState(false);
  const [busca, setBusca] = useState("");
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [faseSobre, setFaseSobre] = useState<FaseKanban | null>(null);
  const [modal, setModal] = useState<{ placa: string; indice: number | undefined; nf: NfKanban } | null>(null);
  const [detalhes, setDetalhes] = useState<string | null>(null);

  useEffect(() => {
    try {
      const bruto = localStorage.getItem(CHAVE_KANBAN);
      if (bruto) {
        const parsed = JSON.parse(bruto) as EstadoKanban;
        if (parsed && typeof parsed === "object") setEstado(parsed);
      }
    } catch { /* armazenamento indisponível ou corrompido */ }
    setCarregado(true);
  }, []);

  useEffect(() => {
    if (!carregado) return;
    try { localStorage.setItem(CHAVE_KANBAN, JSON.stringify(estado)); } catch { /* sem armazenamento local */ }
  }, [estado, carregado]);

  useEffect(() => {
    if (!carregado) return;
    setEstado((anterior) => {
      if (anterior[data]) return anterior;
      return { ...anterior, [data]: inicializarDia(viagens, data) };
    });
  }, [data, carregado, viagens]);

  useEffect(() => {
    if (!carregado) return;
    setEstado((anterior) => {
      const dia = anterior[data];
      if (!dia) return anterior;
      const sincronizado = sincronizarComCadastros(dia, viagens, data);
      return sincronizado === dia ? anterior : { ...anterior, [data]: sincronizado };
    });
  }, [viagens, data, carregado]);

  const dia = estado[data] ?? inicializarDia(viagens, data);
  const veiculos = dia.veiculos;

  const atualizarVeiculo = (placa: string, patch: Partial<VeiculoKanban>) => {
    setEstado((anterior) => {
      const atual = anterior[data] ?? inicializarDia(viagens, data);
      return {
        ...anterior,
        [data]: {
          ...atual,
          veiculos: atual.veiculos.map((v) => v.placa === placa ? { ...v, ...patch } : v),
        },
      };
    });
  };

  const mudarFase = (placa: string, fase: FaseKanban) => {
    atualizarVeiculo(placa, { fase, faseAlteradaEm: new Date().toISOString() });
    void registrarLog("Moveu veículo no Kanban", `${placa} → ${fase}`, "EDICAO");
  };

  const salvarNf = (placa: string, nf: NfKanban, indice?: number | undefined) => {
    const atual = estado[data] ?? inicializarDia(viagens, data);
    const veiculo = atual.veiculos.find((v) => v.placa === placa);
    if (!veiculo) return;
    const nfs = [...veiculo.nfs];
    if (indice === undefined) nfs.push(nf);
    else nfs[indice] = nf;
    atualizarVeiculo(placa, { nfs });
    setModal(null);
    toast.success(indice === undefined ? "NF adicionada ao veículo." : "NF atualizada.");
  };

  const removerNf = (placa: string, indice: number) => {
    const atual = estado[data] ?? inicializarDia(viagens, data);
    const veiculo = atual.veiculos.find((v) => v.placa === placa);
    if (!veiculo) return;
    atualizarVeiculo(placa, { nfs: veiculo.nfs.filter((_, i) => i !== indice) });
    toast.success("NF removida do veículo.");
  };

  const abrirNf = (placa: string) => setModal({ placa, indice: undefined, nf: nfVazia() });
  const editarNf = (placa: string, indice: number) => {
    const nf = veiculos.find((v) => v.placa === placa)?.nfs[indice];
    if (nf) setModal({ placa, indice, nf: { ...nf } });
  };

  const termo = busca.trim().toLocaleUpperCase("pt-BR");
  const visiveis = useMemo(() => veiculos.filter((v) => !termo || [v.placa, v.motorista, v.ajudante, ...v.nfs.map((n) => n.nf)].some((valor) => valor.toLocaleUpperCase("pt-BR").includes(termo))), [veiculos, termo]);

  const totalDia = veiculos.reduce((soma, v) => soma + pesoVeiculo(v), 0);
  const resumo = FASES.map((fase) => {
    const itens = veiculos.filter((v) => v.fase === fase);
    return { fase, quantidade: itens.length, peso: itens.reduce((soma, v) => soma + pesoVeiculo(v), 0) };
  });
  const veiculoDetalhes = detalhes ? veiculos.find((v) => v.placa === detalhes) : undefined;

  return (
    <div className="space-y-4">
      <Card className="cartao-azul">
        <div className="cartao-azul-cabecalho">
          <div className="flex items-center gap-2"><Kanban className="h-5 w-5" /><p className="font-display text-sm font-black uppercase tracking-wide">Kanban Frota</p></div>
          <span className="text-xs opacity-80">Acompanhamento diário dos veículos</span>
        </div>
        <CardContent className="cartao-azul-corpo space-y-1.5 p-2">
          <div className="flex flex-wrap items-end gap-1.5">
            <div className="space-y-0.5"><Label className="text-[10px]">Data do quadro</Label><CampoData value={data} onChange={setData} className="h-8 w-36 text-xs" /></div>
            <Button type="button" variant="outline" className="h-8 w-8" onClick={() => setData((d) => deslocarData(d, -1))} title="Dia anterior" aria-label="Dia anterior"><ChevronLeft className="h-3 w-3" /></Button>
            <Button type="button" variant="outline" className="h-8 w-8" onClick={() => setData((d) => deslocarData(d, 1))} title="Próximo dia" aria-label="Próximo dia"><ChevronRight className="h-3 w-3" /></Button>
            <Button type="button" variant="ghost" className="h-8 px-2 text-xs" onClick={() => setData(hojeISO())}>Hoje</Button>
            <div className="min-w-[180px] flex-1 space-y-0.5"><Label className="text-[10px]">Busca rápida</Label>
              <div className="relative"><Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" /><Input className="h-8 pl-7 text-xs" placeholder="Placa, motorista, ajudante ou NF..." value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 lg:grid-cols-6">
            <div className="rounded border-2 border-primary/40 bg-card px-1.5 py-1">
              <span className="block truncate text-[9px] font-black uppercase text-muted-foreground">Veículos</span>
              <p className="font-display text-sm font-black text-foreground">{veiculos.length}</p>
            </div>
            {resumo.map(({ fase, quantidade, peso }) => (
              <div key={fase} className={cn("rounded border-2 px-1.5 py-1", COR_FASE[fase].borda, COR_FASE[fase].fundo)}>
                <span className={cn("block truncate text-[9px] font-black uppercase", COR_FASE[fase].texto)} title={fase}>{fase}</span>
                <p className="font-display text-sm font-black text-foreground">{quantidade} <span className="text-[9px] font-bold text-muted-foreground">{kg(peso)}</span></p>
              </div>
            ))}
            <div className="rounded border-2 border-primary/40 bg-card px-1.5 py-1">
              <span className="block truncate text-[9px] font-black uppercase text-muted-foreground">Peso total</span>
              <p className="font-display text-sm font-black text-foreground">{kg(totalDia)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        {FASES.map((fase) => {
          const itens = visiveis.filter((v) => v.fase === fase);
          const todos = veiculos.filter((v) => v.fase === fase);
          const cor = COR_FASE[fase];
          return (
            <section
              key={fase}
              className={cn("flex min-h-[280px] flex-col rounded-lg border-2 xl:max-h-[calc(100vh-250px)]", cor.borda, cor.fundo, faseSobre === fase && "ring-2 ring-primary")}
              onDragOver={(e) => e.preventDefault()}
              onDragEnter={() => setFaseSobre(fase)}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFaseSobre(null); }}
              onDrop={(e) => {
                e.preventDefault();
                const placa = e.dataTransfer.getData("text/plain") || arrastando;
                if (placa && veiculos.some((v) => v.placa === placa && v.fase !== fase)) mudarFase(placa, fase);
                setArrastando(null);
                setFaseSobre(null);
              }}
            >
              <header className={cn("flex items-center justify-between gap-2 border-b-2 px-2 py-1", cor.borda)}>
                <div className="flex min-w-0 items-center gap-1"><span className={cn("h-2 w-2 shrink-0 rounded-full", cor.ponto)} /><h2 className={cn("truncate text-[10px] font-black uppercase tracking-wide", cor.texto)} title={fase}>{fase}</h2></div>
                <p className="shrink-0 font-display text-[11px] font-black text-foreground">{todos.length} <span className="text-[9px] font-bold text-muted-foreground">{kg(todos.reduce((soma, v) => soma + pesoVeiculo(v), 0))}</span></p>
              </header>
              <div className="flex-1 space-y-1 overflow-y-auto p-1">
                {itens.length === 0 && <p className="py-6 text-center text-[10px] text-muted-foreground">{busca ? "Nenhum veículo encontrado nesta fase." : "Nenhum veículo nesta fase."}</p>}
                {itens.map((v) => (
                  <CartaoVeiculo
                    key={v.placa}
                    veiculo={v}
                    motoristas={listas.motorista}
                    ajudantes={listas.ajudante}
                    arrastando={arrastando === v.placa}
                    onArrastar={() => setArrastando(v.placa)}
                    onFimArraste={() => { setArrastando(null); setFaseSobre(null); }}
                    onFase={(faseNova) => mudarFase(v.placa, faseNova)}
                    onEditar={(patch) => atualizarVeiculo(v.placa, patch)}
                    onVerDetalhes={() => setDetalhes(v.placa)}
                    onAdicionarNf={() => abrirNf(v.placa)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {veiculoDetalhes && (
        <ModalNfs
          veiculo={veiculoDetalhes}
          aoFechar={() => setDetalhes(null)}
          onAdicionarNf={() => { setDetalhes(null); abrirNf(veiculoDetalhes.placa); }}
          onEditarNf={(indice) => { setDetalhes(null); editarNf(veiculoDetalhes.placa, indice); }}
          onRemoverNf={(indice) => removerNf(veiculoDetalhes.placa, indice)}
        />
      )}

      {modal && (
        <ModalNf
          key={`${modal.placa}-${modal.indice ?? "novo"}`}
          nf={modal.nf}
          aoFechar={() => setModal(null)}
          aoSalvar={(nf) => salvarNf(modal.placa, nf, modal.indice)}
        />
      )}
    </div>
  );
}
