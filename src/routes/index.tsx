import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Truck, Plus, Trash2, LayoutDashboard, ClipboardList, Scale } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { carregar, salvar, pesoPorDia, pesoPorCaminhao, pesoViagem, diferenca, kg, type Viagem, type NF } from "@/lib/viagens";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Saídas — Painel de pesos de NF" },
      { name: "description", content: "Cadastre saídas e acompanhe o peso das NFs por dia e por caminhão." },
      { property: "og:title", content: "Saídas — Painel de pesos de NF" },
      { property: "og:description", content: "Cadastre saídas e acompanhe o peso das NFs por dia e por caminhão." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: App,
});

const fmtData = (d: string) => d.split("-").reverse().slice(0, 2).join("/");
const cfg = { peso: { label: "Peso (kg)", color: "var(--chart-1)" } } satisfies ChartConfig;

function App() {
  const [vs, setVs] = useState<Viagem[]>([]);
  const [ok, setOk] = useState(false);
  const [tab, setTab] = useState("dash");
  useEffect(() => { setVs(carregar()); setOk(true); }, []);
  useEffect(() => { if (ok) salvar(vs); }, [vs, ok]);

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-8">
      <header className="bg-secondary text-secondary-foreground">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4">
          <div className="rounded-lg bg-primary p-2 text-primary-foreground"><Truck className="h-6 w-6" /></div>
          <div>
            <h1 className="font-display text-2xl font-bold uppercase tracking-wide">Saídas</h1>
            <p className="text-xs opacity-70">Controle de cargas e pesos de NF</p>
          </div>
        </div>
        <div className="hazard" />
      </header>
      <Tabs value={tab} onValueChange={setTab} className="mx-auto max-w-6xl px-4 pt-4">
        <TabsList className="fixed inset-x-0 bottom-0 z-20 grid h-16 grid-cols-3 rounded-none border-t bg-card md:static md:h-10 md:w-fit md:rounded-lg md:border-0 md:bg-muted">
          <TabsTrigger value="dash" className="flex-col gap-0.5 md:flex-row md:gap-2"><LayoutDashboard className="h-4 w-4" />Painel</TabsTrigger>
          <TabsTrigger value="novo" className="flex-col gap-0.5 md:flex-row md:gap-2"><Plus className="h-4 w-4" />Cadastro</TabsTrigger>
          <TabsTrigger value="lista" className="flex-col gap-0.5 md:flex-row md:gap-2"><ClipboardList className="h-4 w-4" />Registros</TabsTrigger>
        </TabsList>
        <TabsContent value="dash"><Dashboard vs={vs} /></TabsContent>
        <TabsContent value="novo"><Cadastro onSave={(v) => { setVs((p) => [...p, v]); toast.success("Viagem salva"); setTab("lista"); }} /></TabsContent>
        <TabsContent value="lista"><Lista vs={vs} onDel={(id) => setVs((p) => p.filter((x) => x.id !== id))} /></TabsContent>
      </Tabs>
    </div>
  );
}

function Dashboard({ vs }: { vs: Viagem[] }) {
  const meses = useMemo(() => [...new Set(vs.map((v) => v.data.slice(0, 7)))].sort(), [vs]);
  const [mes, setMes] = useState("todos");
  const [cam, setCam] = useState("todos");
  const [dia, setDia] = useState<string | null>(null);
  const base = vs.filter((v) => (mes === "todos" || v.data.startsWith(mes)) && (cam === "todos" || v.veiculo.toUpperCase().trim() === cam));
  const porDia = pesoPorDia(base);
  const filtrado = dia ? base.filter((v) => v.data === dia) : base;
  const porCam = pesoPorCaminhao(filtrado);
  const todosCam = pesoPorCaminhao(vs).map((c) => c.veiculo);
  const total = filtrado.reduce((s, v) => s + pesoViagem(v), 0);
  const nfs = filtrado.reduce((s, v) => s + v.nfs.length, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Select value={mes} onValueChange={(v) => { setMes(v); setDia(null); }}>
          <SelectTrigger className="w-40 bg-card"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="todos">Todos os meses</SelectItem>{meses.map((m) => <SelectItem key={m} value={m}>{m.split("-").reverse().join("/")}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={cam} onValueChange={(v) => { setCam(v); setDia(null); }}>
          <SelectTrigger className="w-44 bg-card"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="todos">Todos os caminhões</SelectItem>{todosCam.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
        </Select>
        {dia && <Button variant="outline" onClick={() => setDia(null)}>Dia {fmtData(dia)} ✕</Button>}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Peso total", kg(total)], ["NFs", nfs], ["Viagens", filtrado.length], ["Média/viagem", kg(filtrado.length ? total / filtrado.length : 0)]].map(([l, v]) => (
          <Card key={l as string} className="border-l-4 border-l-primary"><CardContent className="p-4">
            <p className="text-xs uppercase text-muted-foreground">{l}</p>
            <p className="font-display text-2xl font-bold">{v}</p>
          </CardContent></Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card><CardHeader><CardTitle className="font-display uppercase">Peso por dia</CardTitle><p className="text-xs text-muted-foreground">Toque numa barra para filtrar o dia</p></CardHeader>
          <CardContent><ChartContainer config={cfg} className="h-64 w-full">
            <BarChart data={porDia.map((d) => ({ ...d, label: fmtData(d.data) }))} onClick={(e) => { const p = e?.activePayload?.[0]?.payload; if (p) setDia(p.data === dia ? null : p.data); }}>
              <CartesianGrid vertical={false} /><XAxis dataKey="label" /><YAxis width={50} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="peso" fill="var(--color-peso)" radius={4} className="cursor-pointer" />
            </BarChart></ChartContainer></CardContent></Card>
        <Card><CardHeader><CardTitle className="font-display uppercase">Peso por caminhão {dia && `— ${fmtData(dia)}`}</CardTitle></CardHeader>
          <CardContent><ChartContainer config={{ peso: { label: "Peso (kg)", color: "var(--chart-2)" } }} className="h-64 w-full">
            <BarChart data={porCam} layout="vertical" onClick={(e) => { const p = e?.activePayload?.[0]?.payload; if (p) setCam(cam === p.veiculo ? "todos" : p.veiculo); }}>
              <CartesianGrid horizontal={false} /><XAxis type="number" /><YAxis type="category" dataKey="veiculo" width={80} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="peso" fill="var(--color-peso)" radius={4} className="cursor-pointer" />
            </BarChart></ChartContainer></CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle className="font-display uppercase">Evolução acumulada</CardTitle></CardHeader>
        <CardContent><ChartContainer config={cfg} className="h-48 w-full">
          <LineChart data={porDia.reduce<{ label: string; peso: number }[]>((a, d) => [...a, { label: fmtData(d.data), peso: (a.at(-1)?.peso ?? 0) + d.peso }], [])}>
            <CartesianGrid vertical={false} /><XAxis dataKey="label" /><YAxis width={60} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Line dataKey="peso" stroke="var(--color-peso)" strokeWidth={3} dot={false} />
          </LineChart></ChartContainer></CardContent></Card>
      <Card><CardHeader><CardTitle className="font-display uppercase">Resumo por caminhão</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr><th className="py-2">Caminhão</th><th>Viagens</th><th>NFs</th><th className="text-right">Peso</th></tr></thead>
          <tbody>{porCam.map((c) => <tr key={c.veiculo} className="border-t"><td className="py-2 font-semibold">{c.veiculo}</td><td>{c.viagens}</td><td>{c.nfs}</td><td className="text-right">{kg(c.peso)}</td></tr>)}</tbody>
        </table></CardContent></Card>
    </div>
  );
}

const nfVazia = (): NF => ({ nf: "", qtde: 0, peso: 0, cliente: "", local: "", tipo: "ENTREGA", conferida: false });

function Cadastro({ onSave }: { onSave: (v: Viagem) => void }) {
  const hoje = new Date().toISOString().slice(0, 10);
  const vazio = (): Omit<Viagem, "id"> => ({ data: hoje, produto: "", veiculo: "", motorista: "", ajudante: "", paletes: 0, perfil: "", entrada: "", saida: "", celular: false, cartao: false, rastreado: false, viagem: false, nfAcompanhar: "", nfs: [nfVazia()] });
  const [f, setF] = useState(vazio);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const setNf = (i: number, k: keyof NF, v: string | number | boolean) => setF((p) => ({ ...p, nfs: p.nfs.map((n, j) => (j === i ? { ...n, [k]: v } : n)) }));
  const peso = f.nfs.reduce((s, n) => s + (Number(n.peso) || 0), 0);
  const campo = (label: string, k: "produto" | "veiculo" | "motorista" | "ajudante" | "perfil" | "nfAcompanhar") => (
    <div className="space-y-1"><Label>{label}</Label><Input value={f[k]} onChange={(e) => set(k, k === "veiculo" ? e.target.value.toUpperCase() : e.target.value)} /></div>
  );
  const salvarForm = () => {
    if (!f.data || !f.veiculo) { toast.error("Informe data e veículo"); return; }
    onSave({ ...f, id: crypto.randomUUID(), nfs: f.nfs.filter((n) => n.nf || n.peso) });
    setF(vazio());
  };
  return (
    <div className="space-y-4">
      <Card><CardHeader><CardTitle className="font-display uppercase">Dados da viagem</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="space-y-1"><Label>Data</Label><Input type="date" value={f.data} onChange={(e) => set("data", e.target.value)} /></div>
          {campo("Veículo (placa)", "veiculo")}{campo("Motorista", "motorista")}{campo("Ajudante", "ajudante")}
          {campo("Produto", "produto")}{campo("Perfil", "perfil")}
          <div className="space-y-1"><Label>Paletes</Label><Input type="number" inputMode="numeric" value={f.paletes || ""} onChange={(e) => set("paletes", Number(e.target.value))} /></div>
          {campo("NF p/ acompanhar", "nfAcompanhar")}
          <div className="space-y-1"><Label>Entrada</Label><Input type="time" value={f.entrada} onChange={(e) => set("entrada", e.target.value)} /></div>
          <div className="space-y-1"><Label>Saída</Label><Input type="time" value={f.saida} onChange={(e) => set("saida", e.target.value)} /></div>
          <div className="space-y-1"><Label>Diferença</Label><Input readOnly value={diferenca(f.entrada, f.saida)} className="bg-muted" /></div>
          <div className="space-y-1"><Label>Peso líquido</Label><Input readOnly value={kg(peso)} className="bg-muted font-semibold" /></div>
          {(["celular", "cartao", "rastreado", "viagem"] as const).map((k) => (
            <label key={k} className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-sm capitalize">{k === "cartao" ? "Cartão" : k}<Switch checked={f[k]} onCheckedChange={(c) => set(k, c)} /></label>
          ))}
        </CardContent></Card>
      <Card><CardHeader className="flex-row items-center justify-between"><CardTitle className="font-display uppercase">Notas fiscais</CardTitle>
        <Button size="sm" variant="outline" onClick={() => set("nfs", [...f.nfs, nfVazia()])}><Plus className="h-4 w-4" />NF</Button></CardHeader>
        <CardContent className="space-y-3">
          {f.nfs.map((n, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-3 md:grid-cols-7">
              <Input placeholder="NF" value={n.nf} onChange={(e) => setNf(i, "nf", e.target.value)} />
              <Input placeholder="Qtde" type="number" inputMode="decimal" value={n.qtde || ""} onChange={(e) => setNf(i, "qtde", Number(e.target.value))} />
              <Input placeholder="Peso (kg)" type="number" inputMode="decimal" value={n.peso || ""} onChange={(e) => setNf(i, "peso", Number(e.target.value))} />
              <Input placeholder="Cliente (entrega venda)" value={n.cliente} onChange={(e) => setNf(i, "cliente", e.target.value)} className="col-span-2 md:col-span-1" />
              <Input placeholder="Local de entrega" value={n.local} onChange={(e) => setNf(i, "local", e.target.value)} />
              <Select value={n.tipo} onValueChange={(v) => setNf(i, "tipo", v)}><SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="ENTREGA">Entrega</SelectItem><SelectItem value="COLETA">Coleta</SelectItem></SelectContent></Select>
              <div className="col-span-2 flex items-center justify-between gap-2 md:col-span-1">
                <label className="flex items-center gap-2 text-xs">Conferida<Switch checked={n.conferida} onCheckedChange={(c) => setNf(i, "conferida", c)} /></label>
                <Button size="icon" variant="ghost" onClick={() => set("nfs", f.nfs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between rounded-lg bg-secondary p-4 text-secondary-foreground">
            <span className="flex items-center gap-2"><Scale className="h-5 w-5" />Peso total das NFs</span>
            <span className="font-display text-2xl font-bold">{kg(peso)}</span>
          </div>
        </CardContent></Card>
      <Button size="lg" className="w-full" onClick={salvarForm}>Salvar viagem</Button>
    </div>
  );
}

function Lista({ vs, onDel }: { vs: Viagem[]; onDel: (id: string) => void }) {
  const [q, setQ] = useState("");
  const l = [...vs].sort((a, b) => b.data.localeCompare(a.data)).filter((v) => JSON.stringify(v).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <Input placeholder="Buscar placa, motorista, NF, cliente..." value={q} onChange={(e) => setQ(e.target.value)} className="bg-card" />
      {l.length === 0 && <p className="py-8 text-center text-muted-foreground">Nenhum registro.</p>}
      {l.map((v) => (
        <Card key={v.id}><CardContent className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-display text-lg font-bold">{v.veiculo} · {v.data.split("-").reverse().join("/")}</p>
              <p className="text-sm text-muted-foreground">{v.motorista}{v.ajudante && ` / ${v.ajudante}`} · {v.nfs.length} NF(s)</p>
            </div>
            <div className="text-right"><p className="font-display text-xl font-bold text-primary">{kg(pesoViagem(v))}</p>
              <Button size="sm" variant="ghost" onClick={() => confirm("Excluir viagem?") && onDel(v.id)}><Trash2 className="h-4 w-4" /></Button></div>
          </div>
          <div className="mt-2 space-y-1 text-sm">{v.nfs.map((n, i) => <div key={i} className="flex justify-between border-t pt-1"><span>NF {n.nf} · {n.cliente} {n.conferida && "✓"}</span><span>{kg(n.peso)}</span></div>)}</div>
        </CardContent></Card>
      ))}
    </div>
  );
}
