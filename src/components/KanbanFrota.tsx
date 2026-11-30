import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { CampoData } from "@/components/campos";
import { PlacaVeiculo } from "@/components/Identificacao";
import {
  carregarDiasProgramacao, chavePlaca, faseProgramacao, formatarPeso, linhaVazia,
  pesoCarregado, PLACAS_PROGRAMACAO, type LinhaProgramacao,
} from "@/lib/programacao";
import { kg, type NF, type Viagem } from "@/lib/viagens";
import { cn } from "@/lib/utils";

const FASES = ["Aguardando Nota", "Em Rota", "Finalizado", "Manutenção"] as const;
type Fase = (typeof FASES)[number];
type EstadoFases = Record<string, Record<string, Fase>>;
type LinhaKanban = LinhaProgramacao & { nfs: NF[] };

const CHAVE_FASES = "nc-kanban-fases-v1";
const hojeISO = () => new Date().toISOString().slice(0, 10);

const COR_FASE: Record<Fase, { borda: string; fundo: string; texto: string; ponto: string }> = {
  "Aguardando Nota": { borda: "border-amber-400/60", fundo: "bg-amber-400/10", texto: "text-amber-700 dark:text-amber-300", ponto: "bg-amber-400" },
  "Em Rota": { borda: "border-sky-400/60", fundo: "bg-sky-400/10", texto: "text-sky-700 dark:text-sky-300", ponto: "bg-sky-400" },
  "Finalizado": { borda: "border-emerald-400/60", fundo: "bg-emerald-400/10", texto: "text-emerald-700 dark:text-emerald-300", ponto: "bg-emerald-400" },
  "Manutenção": { borda: "border-rose-400/60", fundo: "bg-rose-400/10", texto: "text-rose-700 dark:text-rose-300", ponto: "bg-rose-400" },
};

function deslocarData(iso: string, dias: number): string {
  const data = new Date(`${iso}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

function carregarFases(): EstadoFases {
  try {
    const bruto = localStorage.getItem(CHAVE_FASES);
    if (!bruto) return {};
    const parsed: unknown = JSON.parse(bruto);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as EstadoFases;
  } catch { return {}; }
}

function resumoEntregas(linha: LinhaKanban): string {
  const itens = linha.entregas.map((entrega, i) => {
    const local = entrega.local.trim();
    if (!local) return "";
    const peso = Number(String(entrega.peso).replace(",", "."));
    return `${i + 1}:${local}${peso > 0 ? ` ${formatarPeso(peso)}` : ""}`;
  }).filter(Boolean);
  return itens.length ? itens.join(" · ") : "—";
}

function CartaoVeiculo({ linha, fase, arrastando, onArrastar, onFimArraste, onMudarFase, onDetalhes }: {
  linha: LinhaKanban;
  fase: Fase;
  arrastando: boolean;
  onArrastar: () => void;
  onFimArraste: () => void;
  onMudarFase: (fase: Fase) => void;
  onDetalhes: () => void;
}) {
  const cor = COR_FASE[fase];
  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", chavePlaca(linha.placa));
        e.dataTransfer.effectAllowed = "move";
        onArrastar();
      }}
      onDragEnd={onFimArraste}
      className={cn("cursor-grab rounded-lg border-2 bg-card/90 p-2 font-bold shadow-sm", cor.borda, arrastando && "opacity-50")}
    >
      <div className="relative flex justify-center">
        <PlacaVeiculo texto={linha.placa} compacta />
        <button
          type="button"
          className="absolute right-0 top-0 rounded-md border border-primary/40 bg-primary/10 p-1 text-primary hover:bg-primary/20"
          onClick={onDetalhes}
          aria-label={`Ver detalhes de ${linha.placa}`}
          title="Ver notas e detalhes"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <select
        draggable={false}
        aria-label={`Mudar fase de ${linha.placa}`}
        title="Mudar fase do veículo"
        className="mt-1 h-7 w-full rounded-md border border-primary/40 bg-primary/10 px-1 text-center text-[10px] font-bold text-foreground"
        value={fase}
        onMouseDown={(e) => e.stopPropagation()}
        onChange={(e) => onMudarFase(e.target.value as Fase)}
      >
        {FASES.map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
      </select>
      <div className="mt-1 space-y-0.5 text-[10px] font-bold uppercase leading-tight text-foreground">
        <p className="truncate">Motorista: {linha.motorista || "—"}</p>
        <p className="truncate">Ajudante: {linha.ajudante || "—"}</p>
        <p className="truncate" title={resumoEntregas(linha)}>Entregas: {resumoEntregas(linha)}</p>
      </div>
    </article>
  );
}

function ModalDetalhes({ linha, fase, onMudarFase, onFechar }: {
  linha: LinhaKanban;
  fase: Fase;
  onMudarFase: (fase: Fase) => void;
  onFechar: () => void;
}) {
  const cor = COR_FASE[fase];
  const pesoNfs = linha.nfs.reduce((total, n) => total + (Number(n.peso) || 0), 0);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="max-h-[85vh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-xl border-2 border-primary/60 bg-card p-3 font-bold shadow-2xl" role="dialog" aria-modal="true" aria-label={`Detalhes do veículo ${linha.placa}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border/60 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <PlacaVeiculo texto={linha.placa} compacta />
            <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-black uppercase", cor.borda, cor.texto)}>{fase}</span>
            <span className="text-[11px] font-bold text-muted-foreground">{linha.nfs.length} NF · {kg(pesoNfs)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Label className="text-[10px] font-black">Opção Kanban</Label>
            <select
              aria-label={`Opção Kanban de ${linha.placa}`}
              className="h-8 rounded-md border border-input bg-background px-2 text-[11px] font-bold text-foreground"
              value={fase}
              onChange={(e) => onMudarFase(e.target.value as Fase)}
            >
              {FASES.map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
            </select>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onFechar} aria-label="Fechar"><X className="h-4 w-4" /></Button>
          </div>
        </div>

        <section className="space-y-1.5">
          <h3 className="text-[11px] font-black uppercase text-primary">Programação</h3>
          <div className="grid gap-1 rounded-md border border-border/60 bg-background/40 p-2 text-[11px] sm:grid-cols-2">
            <p className="flex items-center gap-2">Placa: <PlacaVeiculo texto={linha.placa} mini /></p>
            <p>Motorista: <strong className="uppercase">{linha.motorista || "—"}</strong></p>
            <p>Ajudante: <strong className="uppercase">{linha.ajudante || "—"}</strong></p>
            <p>Tipo/local: <strong className="uppercase">{linha.tipoLocal || "—"}</strong></p>
            <p>Peso carregado: <strong>{formatarPeso(pesoCarregado(linha))}</strong></p>
            {linha.observacao && <p className="sm:col-span-2">Observação: <strong className="uppercase">{linha.observacao}</strong></p>}
          </div>
        </section>

        <section className="space-y-1.5">
          <h3 className="text-[11px] font-black uppercase text-primary">Entregas</h3>
          <div className="grid gap-1 sm:grid-cols-2">
            {linha.entregas.map((entrega, i) => (
              <div key={i} className="rounded-md border border-border/60 bg-background/40 p-2 text-[11px]">
                <strong className="uppercase">{`ENTREGA ${i + 1}`}</strong>
                <p>Local: <strong className="uppercase">{entrega.local || "—"}</strong></p>
                <p>Peso: <strong>{entrega.peso ? formatarPeso(Number(String(entrega.peso).replace(",", "."))) : "—"}</strong></p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-1.5">
          <h3 className="text-[11px] font-black uppercase text-primary">Notas fiscais</h3>
          {linha.nfs.length === 0 && <p className="rounded-md border border-dashed border-border/60 p-4 text-center text-[11px] text-muted-foreground">Nenhuma nota fiscal para este veículo na data.</p>}
          {linha.nfs.map((n, i) => (
            <div key={n.id ?? `${n.nf}-${i}`} className="space-y-0.5 rounded-md border border-border/60 bg-background/40 p-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <PlacaVeiculo texto={linha.placa} mini />
                <p><strong className="uppercase">NF {n.nf || "—"}</strong> · {kg(n.peso)} · {n.qtde || 0} volume(s)</p>
              </div>
              {n.cliente && <p>Cliente: <strong className="uppercase">{n.cliente}</strong></p>}
              {n.local && <p>Destino: <strong className="uppercase">{n.local}</strong></p>}
              {n.tipo && <p>Tipo: <strong className="uppercase">{n.tipo}</strong></p>}
              {!!n.situacoes?.length && <p>Situação: <strong className="uppercase">{n.situacoes.join(" / ")}</strong></p>}
              {n.obs && <p>Obs.: <strong className="uppercase">{n.obs}</strong></p>}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

/** Quadro diário da frota, alimentado pela programação salva e pelas NFs do dia. */
export default function KanbanFrota({ viagens }: { viagens: Viagem[] }) {
  const [data, setData] = useState(hojeISO);
  const [dias, setDias] = useState(() => carregarDiasProgramacao());
  const [fases, setFases] = useState<EstadoFases>(carregarFases);
  const [detalhes, setDetalhes] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [faseSobre, setFaseSobre] = useState<Fase | null>(null);

  useEffect(() => { setDias(carregarDiasProgramacao()); }, [data, viagens]);
  useEffect(() => {
    try { localStorage.setItem(CHAVE_FASES, JSON.stringify(fases)); }
    catch { /* armazenamento indisponível */ }
  }, [fases]);

  const linhas = useMemo<LinhaKanban[]>(() => PLACAS_PROGRAMACAO.map((placa) => {
    const chave = chavePlaca(placa);
    const salva = dias[data]?.[chave] ?? linhaVazia(placa);
    const origem = viagens.find((v) => v.data === data && chavePlaca(v.veiculo) === chave);
    return {
      ...salva,
      placa,
      motorista: salva.motorista || origem?.motorista || "",
      ajudante: salva.ajudante || origem?.ajudante || "",
      nfs: origem?.nfs ?? [],
    };
  }), [dias, data, viagens]);

  const faseAtual = (placa: string): Fase => {
    const salva = fases[data]?.[chavePlaca(placa)];
    if (salva) return salva;
    const linha = linhas.find((l) => chavePlaca(l.placa) === chavePlaca(placa));
    const derivada = linha ? faseProgramacao(linha) : "Vazio";
    if (derivada === "Manutenção" || derivada === "Finalizado" || derivada === "Em Rota") return derivada;
    return "Aguardando Nota";
  };
  const mudarFase = (chave: string, fase: Fase) => {
    setFases((anterior) => ({
      ...anterior,
      [data]: { ...(anterior[data] ?? {}), [chave]: fase },
    }));
  };

  const veiculoDetalhes = detalhes ? linhas.find((l) => chavePlaca(l.placa) === detalhes) : undefined;

  return (
    <div className="space-y-3">
      <Card className="cartao-azul">
        <div className="cartao-azul-cabecalho">
          <div className="flex items-center gap-2"><CalendarDays className="h-5 w-5" /><p className="font-display text-sm font-black uppercase tracking-wide">Kanban Frota</p></div>
          <span className="text-xs opacity-80">{PLACAS_PROGRAMACAO.length} veículos · arraste ou use o seletor para mudar a fase</span>
        </div>
        <CardContent className="cartao-azul-corpo p-2">
          <div className="flex flex-wrap items-end gap-1.5">
            <div className="space-y-0.5"><Label className="text-[10px]">Data do quadro</Label><CampoData value={data} onChange={setData} className="h-8 w-36 text-xs" /></div>
            <Button type="button" variant="outline" className="h-8 w-8" onClick={() => setData((d) => deslocarData(d, -1))} title="Dia anterior" aria-label="Dia anterior"><ChevronLeft className="h-3 w-3" /></Button>
            <Button type="button" variant="outline" className="h-8 w-8" onClick={() => setData((d) => deslocarData(d, 1))} title="Próximo dia" aria-label="Próximo dia"><ChevronRight className="h-3 w-3" /></Button>
            <Button type="button" variant="ghost" className="h-8 px-2 text-xs" onClick={() => setData(hojeISO())}>Hoje</Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        {FASES.map((fase) => {
          const itens = linhas.filter((l) => faseAtual(l.placa) === fase);
          const cor = COR_FASE[fase];
          const peso = itens.reduce((total, l) => total + l.nfs.reduce((soma, n) => soma + (Number(n.peso) || 0), 0), 0);
          return (
            <section
              key={fase}
              className={cn("flex min-h-[240px] flex-col rounded-lg border-2", cor.borda, cor.fundo, faseSobre === fase && "ring-2 ring-primary")}
              onDragOver={(e) => e.preventDefault()}
              onDragEnter={() => setFaseSobre(fase)}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFaseSobre(null); }}
              onDrop={(e) => {
                e.preventDefault();
                const chave = e.dataTransfer.getData("text/plain") || arrastando;
                if (chave && linhas.some((l) => chavePlaca(l.placa) === chave && faseAtual(l.placa) !== fase)) mudarFase(chave, fase);
                setArrastando(null);
                setFaseSobre(null);
              }}
            >
              <header className={cn("flex items-center justify-between gap-2 border-b-2 px-2 py-1", cor.borda)}>
                <div className="flex min-w-0 items-center gap-1">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", cor.ponto)} />
                  <h2 className={cn("truncate text-[10px] font-black uppercase tracking-wide", cor.texto)}>{fase}</h2>
                </div>
                <p className="shrink-0 font-display text-[11px] font-black text-foreground">{itens.length} <span className="text-[9px] font-bold text-muted-foreground">{kg(peso)}</span></p>
              </header>
              <div className="flex-1 space-y-1 p-1">
                {itens.length === 0 && <p className="py-6 text-center text-[10px] text-muted-foreground">Nenhum veículo nesta fase.</p>}
                {itens.map((linha) => (
                  <CartaoVeiculo
                    key={linha.placa}
                    linha={linha}
                    fase={fase}
                    arrastando={arrastando === chavePlaca(linha.placa)}
                    onArrastar={() => setArrastando(chavePlaca(linha.placa))}
                    onFimArraste={() => { setArrastando(null); setFaseSobre(null); }}
                    onMudarFase={(nova) => mudarFase(chavePlaca(linha.placa), nova)}
                    onDetalhes={() => setDetalhes(chavePlaca(linha.placa))}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {veiculoDetalhes && (
        <ModalDetalhes
          linha={veiculoDetalhes}
          fase={faseAtual(veiculoDetalhes.placa)}
          onMudarFase={(fase) => mudarFase(chavePlaca(veiculoDetalhes.placa), fase)}
          onFechar={() => setDetalhes(null)}
        />
      )}
    </div>
  );
}
