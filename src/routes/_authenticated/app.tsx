import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { carregarViagens, gravarViagem, apagarViagem, carregarListasNuvem, gravarListas, meuPapel } from "@/lib/viagens-db";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Pencil, Save, X, Share2, LogOut, UserCog, Users, Truck, Plus, Trash2, LayoutDashboard, ClipboardList, Scale, Search, Weight, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { compartilharViagem } from "@/lib/compartilhar";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { LocalPicker, Upload } from "@/components/campos";
import { pesoPorProduto, pesquisarNotas, pesoNotasPesquisa, atualizarViagens, pesoPorDia, pesoPorCaminhao, pesoViagem, diferenca, pesoLiquido, TIPOS, concluidas, nfsValidas, contaNf, pesoPorMes, kg, listasPadrao, comPadroes, type Listas, type Viagem, type NF } from "@/lib/viagens";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "NC Service — Painel de pesos de NF" },
      { name: "description", content: "Cadastre saídas e acompanhe o peso das NFs por dia e por caminhão." },
      { property: "og:title", content: "NC Service — Painel de pesos de NF" },
      { property: "og:description", content: "Cadastre saídas e acompanhe o peso das NFs por dia e por caminhão." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: App,
});

const fmtData = (d: string) => d.split("-").reverse().slice(0, 2).join("/");
const fmtDataCheio = (d: string) => d.split("-").reverse().join("/");
const cfg = { peso: { label: "Peso NFs (kg)", color: "var(--chart-1)" } } satisfies ChartConfig;

function PlacaVeiculo({ texto, compacta = false }: { texto: string; compacta?: boolean }) {
  return <span className={`inline-flex min-w-[112px] flex-col overflow-hidden rounded-md border-2 border-[#202020] bg-white align-middle text-center shadow-sm ${compacta ? "min-w-[96px]" : ""}`}>
    <span className="flex h-4 items-center justify-between bg-primary px-2 text-[8px] font-bold tracking-[0.18em] text-primary-foreground"><span>BRASIL</span><span className="text-[7px] tracking-normal">🇧🇷</span></span>
    <span className={`px-2 font-mono font-black leading-tight tracking-[0.12em] text-[#111] ${compacta ? "text-sm" : "text-base"}`}>{texto}</span>
  </span>;
}

function CaminhaoAtego2425({
  veiculo,
  peso,
  viagens = 1,
  nfs = 0,
  subtitulo = "",
  capacidade = 16000,
}: {
  veiculo: string;
  peso: number;
  viagens?: number;
  nfs?: number;
  subtitulo?: string;
  capacidade?: number;
}) {
  const pct = Math.min(100, Math.round((peso / capacidade) * 100));
  const pctReal = Math.round((peso / capacidade) * 100);
  const sobrecarga = peso > capacidade;
  const saldo = Math.max(0, capacidade - peso);

  return (
    <div className="space-y-3">
      {/* Indicadores do Caminhão */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <div className="flex items-center gap-2">
          <div>
            <p className="text-xs font-black uppercase text-foreground">Mercedes-Benz Atego 2425 (6x2)</p>
            <p className="text-[11px] font-bold text-muted-foreground">
              {subtitulo || "Capacidade máx. de carga: 16.000 kg (16t)"}
            </p>
          </div>
        </div>
      </div>

      {/* Imagem do Atego 2425 com fundo transparente e overlay de carga */}
      <div className="relative w-full overflow-hidden rounded-xl border-2 border-border bg-[radial-gradient(ellipse_at_50%_45%,#334155_0%,#0f172a_72%)]">
        {/* Overlay de preenchimento proporcional ao peso — atrás do caminhão */}
        <div
          className="absolute left-0 bottom-0 bg-foreground/10 transition-all duration-700 ease-out"
          style={{ height: `${pct}%`, width: "100%" }}
        />
        <img
          src={`/caminhoes/${veiculo.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase()}_transparente.png`}
          alt="Mercedes Atego 2425"
          className="relative z-10 w-full h-auto drop-shadow-[0_18px_24px_rgba(0,0,0,0.55)]"
          onError={(e) => {
            const target = e.currentTarget as HTMLImageElement;
            if (!target.src.endsWith("atego_branco_transparente.png")) {
              target.src = "/caminhoes/atego_branco_transparente.png";
            }
          }}
        />
        {/* Informações um pouco acima do centro do baú — sem caixa de botão */}
        <div
          className="pointer-events-none absolute z-20 flex items-center justify-center"
          style={{
            left: "25%",
            top: "15%",
            width: "57%",
            height: "42%",
            background: "radial-gradient(ellipse at center, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.25) 45%, transparent 72%)",
          }}
        >
          <div className="flex w-full flex-col items-center px-2 text-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <p className="text-xs font-black uppercase tracking-[0.35em] text-white/85">Carga no baú</p>
            <p className="font-display text-5xl font-black leading-none text-white sm:text-6xl">{kg(peso)}</p>
            <p className={`mt-1 text-base font-black uppercase tracking-wide sm:text-lg ${sobrecarga ? "text-red-300" : "text-white"}`}>
              {sobrecarga ? `⚠ SOBRECARGA +${kg(peso - capacidade)}` : `${pctReal}% da capacidade`}
            </p>
            <div className="mt-3 flex items-center justify-center gap-5 border-t border-white/30 pt-2 sm:gap-10">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/75">Viagens</p>
                <p className="font-display text-2xl font-black leading-tight text-white sm:text-3xl">{viagens}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/75">Notas fiscais</p>
                <p className="font-display text-2xl font-black leading-tight text-white sm:text-3xl">{nfs}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/75">Saldo livre</p>
                <p className="font-display text-xl font-black leading-tight text-white sm:text-2xl">{kg(saldo)}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TabelaAcumulado({ titulo, linhas, total }: { titulo: string; linhas: [string, string, string][]; total: string }) {
  return (
    <div className="overflow-hidden rounded-lg border-2">
      <p className="border-b-2 bg-muted/60 px-3 py-2 text-sm font-black uppercase tracking-wide text-foreground">{titulo}</p>
      <div className="max-h-72 divide-y overflow-y-auto">
        {linhas.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">Sem dados no mês.</p>
        ) : linhas.map(([nome, detalhe, peso]) => (
          <div key={nome} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
            <div className="min-w-0">
              <p className="truncate text-base font-black">{nome}</p>
              <p className="text-xs font-semibold text-muted-foreground">{detalhe}</p>
            </div>
            <span className="shrink-0 font-display text-lg font-black text-primary">{peso}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t-2 bg-muted/40 px-3 py-2">
        <span className="text-sm font-black uppercase">Total acumulado</span>
        <span className="font-display text-lg font-black text-primary">{total}</span>
      </div>
    </div>
  );
}

function CartaoViagemPainel({ v }: { v: Viagem }) {
  const peso = pesoViagem(v);
  const naoContam = v.nfs.filter((n) => !contaNf(n)).length;
  const campo = (rotulo: string, valor: string) => (
    <div>
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="text-base font-bold text-foreground">{valor}</p>
    </div>
  );
  return (
    <Card className="overflow-hidden border-2">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-secondary px-3 py-2 text-secondary-foreground">
        <div className="flex items-center gap-2">
          <PlacaVeiculo texto={v.veiculo} compacta />
          <div>
            <p className="font-display text-base font-black uppercase">{fmtDataCheio(v.data)}</p>
            <p className="text-sm opacity-80">{v.produto || "SEM PRODUTO"} · {v.motorista || "—"}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-black uppercase tracking-wider opacity-75">Peso total NFs</p>
          <p className="font-display text-2xl font-black text-primary">{kg(peso)}</p>
        </div>
      </div>
      <CardContent className="space-y-2 p-3 text-sm">
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
          {campo("Ajudante", v.ajudante || "—")}
          {campo("Paletes", String(v.paletes || 0))}
          {campo("Entrada", kg(v.entrada))}
          {campo("Saída", kg(v.saida))}
          {campo("Peso líquido", kg(pesoLiquido(v)))}
          {campo("Diferença", kg(diferenca(v.entrada, v.saida, peso)))}
          {campo("Notas", `${nfsValidas(v).length}${naoContam ? ` (+${naoContam} não contam)` : ""}`)}
          {campo("Situação", v.viagem ? "Concluída" : "Em aberto")}
        </div>
        <div className="divide-y rounded-md border">
          {v.nfs.map((n, i) => (
            <div key={i} className={`flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 ${contaNf(n) ? "" : "text-muted-foreground line-through"}`}>
              <span className="font-semibold">NF {n.nf || "—"} <span className="font-normal text-muted-foreground">· Qtd {n.qtde || 0} · {n.local || n.tipo}</span></span>
              <span className="font-bold">{kg(Number(n.peso) || 0)}</span>
            </div>
          ))}
          {v.nfs.length === 0 && <p className="px-2 py-1.5 text-muted-foreground">Sem notas fiscais.</p>}
        </div>
        {v.obs && <p className="rounded-md bg-muted p-2 italic">Obs.: {v.obs}</p>}
      </CardContent>
    </Card>
  );
}

function App() {
  const [vs, setVs] = useState<Viagem[]>([]);
  const [tab, setTab] = useState("dash");
  const [editando, setEditando] = useState<Viagem | null>(null);
  const [listas, setListas] = useState<Listas>(listasPadrao);
  const [admin, setAdmin] = useState(false);
  const [semAcesso, setSemAcesso] = useState(false);
  const nav = useNavigate(); const qc = useQueryClient();
  const erro = (e: unknown) => toast.error("Não foi possível salvar: " + (e instanceof Error ? e.message : "erro"));
  useEffect(() => {
    meuPapel().then((p) => { setAdmin(p === "admin"); setSemAcesso(p === null); });
    carregarViagens().then(setVs).catch(() => {});
    carregarListasNuvem().then(setListas).catch(() => {});
  }, []);
  const mudarListas = (l0: Listas) => { const l = comPadroes(l0); setListas(l); gravarListas(l).catch(erro); };
  const sair = async () => { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); nav({ to: "/auth", replace: true }); };
  if (semAcesso) return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-center"><p>Seu acesso ao app foi desativado. Fale com o administrador.</p><Button onClick={sair}>Sair</Button></div>;

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-8">
      <header className="sticky top-0 z-30 bg-secondary text-secondary-foreground shadow-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <div className="rounded-lg bg-accent p-2 text-accent-foreground"><Truck className="h-6 w-6" /></div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold uppercase leading-none tracking-wide">NC Service</h1>
            <p className="truncate text-xs opacity-70">Transportes · Controle de cargas</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            {admin && <Button asChild size="sm" variant="ghost" className="hover:bg-sidebar-accent hover:text-secondary-foreground"><Link to="/equipe"><UserCog className="h-4 w-4" /><span className="hidden sm:inline">Equipe</span></Link></Button>}
            <Button size="sm" variant="ghost" onClick={sair} className="hover:bg-sidebar-accent hover:text-secondary-foreground"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Sair</span></Button>
          </div>
        </div>
        <div className="hazard" />
      </header>
      <Tabs value={tab} onValueChange={(t) => { setTab(t); if (t !== "novo") setEditando(null); }} className="mx-auto max-w-6xl px-4 pt-4">
        <TabsList className="fixed inset-x-0 bottom-0 z-20 grid h-16 w-full grid-cols-7 rounded-none border-t-2 bg-neutral-800 p-1 shadow-[0_-4px_12px_-6px_var(--border)] md:static md:h-12 md:rounded-xl md:border-2 md:p-1.5 md:shadow-sm">
          <TabsTrigger value="dash" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-neutral-100 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground md:flex-row md:gap-2 md:text-sm"><LayoutDashboard className="h-4 w-4" />Painel</TabsTrigger>
          <TabsTrigger value="novo" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-neutral-100 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground md:flex-row md:gap-2 md:text-sm"><Plus className="h-4 w-4" />Cadastro</TabsTrigger>
          <TabsTrigger value="busca" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-neutral-100 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground md:flex-row md:gap-2 md:text-sm"><Search className="h-4 w-4" />Pesquisa</TabsTrigger>
          <TabsTrigger value="pesos" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-neutral-100 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground md:flex-row md:gap-2 md:text-sm"><Weight className="h-4 w-4" />Por viagem</TabsTrigger>
          <TabsTrigger value="lista" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-neutral-100 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground md:flex-row md:gap-2 md:text-sm"><ClipboardList className="h-4 w-4" />Registros</TabsTrigger>
          <TabsTrigger value="listas" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-neutral-100 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground md:flex-row md:gap-2 md:text-sm"><Users className="h-4 w-4" />Listas</TabsTrigger>
          <TabsTrigger value="comentarios" className="h-full flex-col gap-0.5 text-[10px] border-2 border-transparent text-neutral-100 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground md:flex-row md:gap-2 md:text-sm"><MessageSquare className="h-4 w-4" />Comentários</TabsTrigger>
        </TabsList>
        <TabsContent value="dash"><Dashboard vs={vs} /></TabsContent>
        <TabsContent value="novo"><Cadastro key={editando?.id ?? "nova"} listas={listas} inicial={editando} onCancel={() => { setEditando(null); setTab("pesos"); }} onSave={async (v) => {
          try { await gravarViagem(v); setVs((p) => atualizarViagens(p, v)); toast.success(editando ? "Viagem atualizada" : "Viagem salva"); setTab(editando ? "pesos" : "lista"); setEditando(null); }
          catch (e) { erro(e); throw e; }
        }} /></TabsContent>
        <TabsContent value="pesos"><PorViagem vs={concluidas(vs)} onEdit={(v) => { setEditando(v); setTab("novo"); window.scrollTo({ top: 0, behavior: "smooth" }); }} /></TabsContent>
        <TabsContent value="busca"><Pesquisa vs={vs} /></TabsContent>
        <TabsContent value="lista"><Lista vs={vs} onDel={(id) => apagarViagem(id).then(() => setVs((p) => p.filter((x) => x.id !== id))).catch(erro)} /></TabsContent>
        <TabsContent value="listas"><GerenciarListas listas={listas} onChange={mudarListas} /></TabsContent>
        <TabsContent value="comentarios"><Comentarios vs={vs} onSave={async (v) => { try { await gravarViagem(v); setVs((p) => atualizarViagens(p, v)); toast.success("Comentário salvo"); } catch (e) { erro(e); throw e; } }} /></TabsContent>
      </Tabs>
    </div>
  );
}

function Dashboard({ vs }: { vs: Viagem[] }) {
  const meses = useMemo(() => [...new Set(vs.map((v) => v.data.slice(0, 7)))].sort(), [vs]);
  const [mes, setMes] = useState("todos");
  const [cam, setCam] = useState("todos");
  const [produto, setProduto] = useState("todos");
  const [dia, setDia] = useState<string | null>(null);
  const conc = concluidas(vs);
  const produtos = pesoPorProduto(conc).map((p) => p.produto);
  const base = conc.filter((v) => (mes === "todos" || v.data.startsWith(mes)) && (cam === "todos" || v.veiculo.toUpperCase().trim() === cam) && (produto === "todos" || (v.produto.trim().toUpperCase() || "SEM PRODUTO") === produto));
  const porDia = pesoPorDia(base);
  const dias = [...new Set(base.map((v) => v.data))].sort().reverse();
  const filtrado = dia ? base.filter((v) => v.data === dia) : base;
  const porCam = pesoPorCaminhao(filtrado);
  const porProduto = pesoPorProduto(filtrado);
  const todosCam = pesoPorCaminhao(conc).map((c) => c.veiculo);
  const total = filtrado.reduce((s, v) => s + pesoViagem(v), 0);
  const nfs = filtrado.reduce((s, v) => s + nfsValidas(v).length, 0);

  const mesFoco = mes === "todos" ? (meses[meses.length - 1] ?? "") : mes;
  const acumulado = conc.filter((v) => v.data.startsWith(mesFoco));
  const acumProdutos = pesoPorProduto(acumulado);
  const acumCaminhoes = pesoPorCaminhao(acumulado);
  const acumDias = pesoPorDia(acumulado).slice().reverse();
  const totalMes = acumulado.reduce((s, v) => s + pesoViagem(v), 0);

  const veiculoFoco = (cam !== "todos" ? porCam.find((c) => c.veiculo === cam) : null) ?? porCam[0];
  const pesoExibido = veiculoFoco?.peso ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <Select value={mes} onValueChange={(v) => { setMes(v); setDia(null); }}>
          <SelectTrigger className="h-10 w-full bg-card sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="todos">Todos os meses</SelectItem>{meses.map((m) => <SelectItem key={m} value={m}>{m.split("-").reverse().join("/")}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={cam} onValueChange={(v) => { setCam(v); setDia(null); }}>
          <SelectTrigger className="h-10 w-full bg-card sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="todos">Todos os caminhões</SelectItem>{todosCam.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={dia ?? "todos"} onValueChange={(v) => setDia(v === "todos" ? null : v)}>
          <SelectTrigger className="h-10 w-full bg-card sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="todos">Todos os dias</SelectItem>{dias.map((d) => <SelectItem key={d} value={d}>{fmtDataCheio(d)}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={produto} onValueChange={(v) => { setProduto(v); setDia(null); }}>
          <SelectTrigger aria-label="Filtrar produto" className="h-10 w-full bg-card sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="todos">Todos os produtos</SelectItem>{produtos.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
        </Select>
        <p className="col-span-2 w-full text-xs text-muted-foreground sm:order-last">Todas as viagens. NFs reagendadas, canceladas e devolução não entram.</p>
      </div>

      {/* Acumulado mensal: produto, caminhão e dia */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-display text-xl uppercase">Acumulado mensal</CardTitle>
              <p className="text-sm text-muted-foreground">
                {mesFoco ? mesFoco.split("-").reverse().join("/") : "Sem dados"} · use o filtro de mês acima para trocar
              </p>
            </div>
            <span className="rounded-md border-2 bg-muted px-3 py-1 text-base font-black text-foreground">{kg(totalMes)}</span>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 lg:grid-cols-3">
          <TabelaAcumulado
            titulo="Por produto"
            total={kg(totalMes)}
            linhas={acumProdutos.map((p) => [p.produto, `${p.viagens} viag. · ${p.nfs} NF`, kg(p.peso)])}
          />
          <TabelaAcumulado
            titulo="Por caminhão"
            total={kg(totalMes)}
            linhas={acumCaminhoes.map((c) => [c.veiculo, `${c.viagens} viag. · ${c.nfs} NF`, kg(c.peso)])}
          />
          <TabelaAcumulado
            titulo="Por dia"
            total={kg(totalMes)}
            linhas={acumDias.map((d) => [fmtDataCheio(d.data), `${d.viagens} viag. · ${d.nfs} NF`, kg(d.peso)])}
          />
        </CardContent>
      </Card>

      {/* Cards de resumo: Peso NFs, Viagens, Notas e Veículos */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([
          ["Peso total NFs", kg(total), Weight],
          ["Notas fiscais", nfs, ClipboardList],
          ["Viagens", filtrado.length, Scale],
          ["Veículos", new Set(filtrado.map((v) => v.veiculo.toUpperCase().trim())).size, Truck],
        ] as const).map(([l, v, Ic], i) => (
          <Card key={l} className={`overflow-hidden ${i === 0 ? "bg-secondary text-secondary-foreground" : ""}`}>
            <CardContent className="flex h-full flex-col justify-between gap-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className={`text-sm font-semibold uppercase tracking-wide ${i === 0 ? "opacity-80" : "text-muted-foreground"}`}>{l}</p>
                <span className={`rounded-md p-1.5 ${i === 0 ? "bg-accent text-accent-foreground" : "bg-primary/10 text-primary"}`}><Ic className="h-4 w-4" /></span>
              </div>
              <p className="font-display text-3xl font-black leading-none">{v}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Peso por caminhão */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-display uppercase">Peso por caminhão — Atego 2425 (16t)</CardTitle>
              <p className="text-xs text-muted-foreground">Ocupação do baú proporcional à capacidade de 16 toneladas</p>
            </div>
            {dia && <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold text-foreground">Dia: {fmtDataCheio(dia)}</span>}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {porCam.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Nenhum caminhão registrado com viagens neste período.
            </div>
          ) : (
            <>
              {/* Lista de placas clicáveis */}
              <div className="flex flex-wrap items-center gap-2 pb-1">
                {porCam.map((c) => (
                  <button
                    key={c.veiculo}
                    type="button"
                    onClick={() => setCam(c.veiculo === cam ? "todos" : c.veiculo)}
                    className={`flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 transition ${
                      veiculoFoco?.veiculo === c.veiculo
                        ? "border-primary bg-transparent"
                        : "border-border bg-card hover:bg-muted"
                    }`}
                  >
                    <PlacaVeiculo texto={c.veiculo} compacta />
                    <span className="text-xs font-bold text-foreground">{kg(c.peso)}</span>
                  </button>
                ))}
                {cam !== "todos" && (
                  <Button size="sm" variant="ghost" className="h-8 text-xs font-bold" onClick={() => setCam("todos")}>
                    Ver todos
                  </Button>
                )}
              </div>

              {/* Visualização do caminhão com imagem realista */}
              {veiculoFoco && (
                <CaminhaoAtego2425
                  veiculo={veiculoFoco.veiculo}
                  peso={pesoExibido}
                  viagens={veiculoFoco.viagens}
                  nfs={veiculoFoco.nfs}
                  subtitulo={
                    dia
                      ? `Total de notas no dia ${fmtDataCheio(dia)}`
                      : "Total de notas no período"
                  }
                />
              )}

              {/* Viagens por veículo — todas as informações da viagem */}
              <div className="space-y-4">
                <h3 className="font-display text-base font-black uppercase text-muted-foreground">Viagens por veículo</h3>
                {porCam.map((c) => {
                  const viagensCam = filtrado
                    .filter((v) => v.veiculo.toUpperCase().trim() === c.veiculo)
                    .sort((a, b) => b.data.localeCompare(a.data));
                  return (
                    <div key={c.veiculo} className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 px-2 py-1.5">
                        <PlacaVeiculo texto={c.veiculo} compacta />
                        <span className="text-sm font-bold text-foreground">{c.viagens} viagem(s) · {c.nfs} NFs</span>
                        <span className="ml-auto font-display text-lg font-black text-primary">{kg(c.peso)}</span>
                      </div>
                      {viagensCam.map((v) => <CartaoViagemPainel key={v.id} v={v} />)}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Resumo por caminhão */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display uppercase">Resumo por caminhão</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Caminhão</th>
                <th>Viagens</th>
                <th>NFs</th>
                <th className="text-right">Peso NFs</th>
              </tr>
            </thead>
            <tbody>
              {porCam.map((c) => (
                <tr key={c.veiculo} className="border-t">
                  <td className="py-2"><PlacaVeiculo texto={c.veiculo} compacta /></td>
                  <td>{c.viagens}</td>
                  <td>{c.nfs}</td>
                  <td className="text-right font-semibold">{kg(c.peso)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Seção: Viagens e totais por produto — ao final da página */}
      <section className="space-y-3 border-t py-4">
        <h2 className="font-display text-xl font-semibold uppercase">Viagens e totais por produto</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Produto</th>
                <th>Viagens</th>
                <th>Notas fiscais</th>
                <th className="text-right">Peso NFs</th>
              </tr>
            </thead>
            <tbody>
              {porProduto.map((p) => (
                <tr key={p.produto} className="border-t">
                  <td className="py-2"><Button variant="link" className="h-10 px-0" onClick={() => { setProduto(p.produto); setDia(null); }}>{p.produto}</Button></td>
                  <td>{p.viagens}</td>
                  <td>{p.nfs}</td>
                  <td className="text-right font-semibold">{kg(p.peso)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 font-bold">
                <td className="py-3">Total</td>
                <td>{filtrado.length}</td>
                <td>{nfs}</td>
                <td className="text-right">{kg(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {porProduto.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma viagem neste período.</p>}
        {produto !== "todos" && (
          <div className="divide-y">
            {filtrado.map((v) => (
              <div key={v.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span className="font-semibold">{fmtDataCheio(v.data)} · {v.veiculo} · {v.motorista}</span>
                <span>{v.nfs.length} nota(s) · {kg(pesoViagem(v))}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

const nfVazia = (): NF => ({ nf: "", qtde: 0, peso: 0, cliente: "", local: "", tipo: "ENTREGA 1", conferida: false });

function Cadastro({ onSave, listas, inicial, onCancel }: { onSave: (v: Viagem) => Promise<void>; listas: Listas; inicial: Viagem | null; onCancel: () => void }) {
  const hoje = new Date().toISOString().slice(0, 10);
  const vazio = (): Omit<Viagem, "id"> => ({ data: hoje, produto: "", veiculo: "", motorista: "", ajudante: "", paletes: 0, perfil: "", entrada: 0, saida: 0, celular: false, cartao: false, rastreado: false, viagemLonga: false, nfs: [nfVazia()], fotosCarga: [], romaneio: [] });
  const [f, setF] = useState<Omit<Viagem, "id">>(() => inicial ? { ...inicial, nfs: inicial.nfs.map((n) => ({ ...n })) } : vazio());
  const [salvando, setSalvando] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const setNf = (i: number, k: keyof NF, v: string | number | boolean) => setF((p) => ({ ...p, nfs: p.nfs.map((n, j) => (j === i ? { ...n, [k]: v } : n)) }));
  const peso = f.nfs.filter(contaNf).reduce((s, n) => s + (Number(n.peso) || 0), 0);
  const suspensa = (label: string, k: "veiculo" | "motorista" | "ajudante" | "produto") => (
    <div className="space-y-1"><Label>{label}</Label>
      <Select value={f[k]} onValueChange={(v) => set(k, v)}>
        <SelectTrigger aria-label={label}><SelectValue placeholder={listas[k].length ? "Selecione" : "Adicione na aba Listas"} /></SelectTrigger>
        <SelectContent>{[...new Set([...listas[k], ...(f[k] ? [f[k]] : [])])].map((o) => <SelectItem key={o} value={o}>{k === "veiculo" ? <PlacaVeiculo texto={o} compacta /> : o}</SelectItem>)}</SelectContent>
      </Select></div>
  );
  const salvarForm = async () => {
    if (!f.data || !f.veiculo) { toast.error("Informe data e veículo"); return; }
    setSalvando(true);
    try { await onSave({ ...f, id: inicial?.id ?? crypto.randomUUID(), nfs: f.nfs.filter((n) => n.nf || n.peso) }); }
    catch { /* Preserve form so the user can retry. */ }
    finally { setSalvando(false); }
  };
  return (
    <div className="space-y-4 [&_input]:h-10 [&_button[role=combobox]]:h-10 [&_label]:leading-5">
      <Card><CardHeader><CardTitle className="font-display uppercase">{inicial ? "Editar viagem" : "Dados da viagem"}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1"><Label>Data</Label><Input type="date" value={f.data} onChange={(e) => set("data", e.target.value)} /></div>
          {suspensa("Veículo (placa)", "veiculo")}{suspensa("Motorista", "motorista")}{suspensa("Ajudante", "ajudante")}
          {suspensa("Produto", "produto")}
          <div className="space-y-1"><Label>Paletes</Label><Input type="number" inputMode="numeric" value={f.paletes || ""} onChange={(e) => set("paletes", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Peso entrada (kg)</Label><Input type="number" inputMode="decimal" value={f.entrada || ""} onChange={(e) => set("entrada", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Peso saída (kg)</Label><Input type="number" inputMode="decimal" value={f.saida || ""} onChange={(e) => set("saida", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Diferença (kg)</Label><Input readOnly value={kg(diferenca(f.entrada, f.saida, peso))} className="bg-muted" /></div>
          <div className="space-y-1"><Label>Peso líquido</Label><Input readOnly value={kg(pesoLiquido(f))} className="bg-muted font-semibold" /></div>
          {(["celular", "cartao", "rastreado", "viagemLonga"] as const).map((k) => (
            <label key={k} className="flex min-h-11 items-center justify-between gap-2 rounded-md border-2 border-primary/35 bg-card px-3 text-sm font-semibold">{({ celular: "Celular", cartao: "Cartão", rastreado: "Rastreado", viagemLonga: "Viagem longa" })[k]}<Switch checked={!!f[k]} onCheckedChange={(c) => set(k, c)} /></label>
          ))}
        </CardContent></Card>
      <Card><CardHeader><CardTitle className="font-display uppercase">Fotos e documentos</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <Upload label="Fotos da carga" value={f.fotosCarga ?? []} onChange={(a) => set("fotosCarga", a)} />
          <Upload label="Romaneio de embarque" value={f.romaneio ?? []} onChange={(a) => set("romaneio", a)} />
        </CardContent></Card>
      <Card><CardHeader className="flex-row flex-wrap items-center justify-between gap-3"><CardTitle className="font-display uppercase">Notas fiscais</CardTitle>
        <Button className="h-10" variant="outline" onClick={() => set("nfs", [...f.nfs, nfVazia()])}><Plus className="h-4 w-4" />Nota fiscal</Button></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1"><Label htmlFor="obs">Observações</Label><Textarea id="obs" rows={3} placeholder="Anotações sobre as notas fiscais..." value={f.obs ?? ""} onChange={(e) => set("obs", e.target.value)} /></div>
          {f.nfs.map((n, i) => (
            <div key={i} className="grid grid-cols-2 items-end gap-3 border-t pt-4 sm:grid-cols-3 lg:grid-cols-6">
              <div className="space-y-1"><Label htmlFor={`nf-${i}`}>Nota fiscal</Label><Input id={`nf-${i}`} value={n.nf} onChange={(e) => setNf(i, "nf", e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor={`qtde-${i}`}>Quantidade</Label><Input id={`qtde-${i}`} type="number" inputMode="decimal" value={n.qtde || ""} onChange={(e) => setNf(i, "qtde", Number(e.target.value))} /></div>
              <div className="space-y-1"><Label htmlFor={`peso-${i}`}>Peso (kg)</Label><Input id={`peso-${i}`} type="number" inputMode="decimal" value={n.peso || ""} onChange={(e) => setNf(i, "peso", Number(e.target.value))} /></div>
              <div className="col-span-2 min-w-0 space-y-1 sm:col-span-1"><Label>Local de entrega</Label><LocalPicker value={n.local} opcoes={listas.local} onChange={(v) => setNf(i, "local", v)} /></div>
              <div className="min-w-0 space-y-1"><Label>Tipo</Label><Select value={n.tipo} onValueChange={(v) => setNf(i, "tipo", v)}><SelectTrigger aria-label={`Tipo da nota ${i + 1}`}><SelectValue /></SelectTrigger><SelectContent>{TIPOS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
              <div className="flex h-10 items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs">Conferida<Switch checked={n.conferida} onCheckedChange={(c) => setNf(i, "conferida", c)} /></label>
                <Button size="icon" variant="outline" className="h-10 w-10 shrink-0" title="Remover nota" aria-label={`Remover nota ${i + 1}`} onClick={() => set("nfs", f.nfs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <div className="col-span-2 sm:col-span-3 lg:col-span-6"><Upload label="NF assinada" multiplo={false} value={n.assinada ? [n.assinada] : []} onChange={(a) => setNf(i, "assinada", a[0] ?? "")} /></div>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary p-4 text-secondary-foreground">
            <span className="flex items-center gap-2"><Scale className="h-5 w-5" />Peso total das NFs</span>
            <span className="font-display text-2xl font-bold">{kg(peso)}</span>
          </div>
        </CardContent></Card>
      <div className="grid gap-3 sm:grid-cols-2">
        {inicial && <Button variant="outline" className="h-10 w-full" disabled={salvando} onClick={onCancel}><X />Cancelar edição</Button>}
        <Button className={`h-10 w-full ${inicial ? "" : "sm:col-span-2"}`} disabled={salvando} onClick={salvarForm}><Save />{salvando ? "Salvando..." : inicial ? "Salvar alterações" : "Salvar viagem"}</Button>
      </div>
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
              <div className="flex flex-wrap items-center gap-2"><PlacaVeiculo texto={v.veiculo} /><span className="font-display text-sm font-bold">{v.data.split("-").reverse().join("/")}</span></div>
              <p className="text-sm text-muted-foreground">{v.motorista}{v.ajudante && ` / ${v.ajudante}`} · {v.nfs.length} NF(s)</p>
            </div>
            <p className="font-display text-xl font-bold text-primary">{kg(pesoViagem(v))}</p>
          </div>
          {v.obs && <p className="mt-2 rounded-md bg-muted p-2 text-sm">{v.obs}</p>}
          <div className="mt-2 space-y-1 text-sm">{v.nfs.map((n, i) => <div key={i} className="flex justify-between border-t pt-1"><span>NF {n.nf} · {n.local || n.tipo} {n.conferida && "✓"}</span><span>{kg(n.peso)}</span></div>)}</div>
          <div className="mt-3 flex gap-2 border-t pt-3">
            <Button size="sm" className="h-10 flex-1" onClick={() => compartilharViagem(v).catch(() => toast.error("Não foi possível compartilhar"))}><Share2 className="h-4 w-4" />Compartilhar no WhatsApp</Button>
            <Button size="icon" variant="outline" className="h-10 w-10" onClick={() => confirm("Excluir viagem?") && onDel(v.id)} aria-label="Excluir viagem"><Trash2 className="h-4 w-4" /></Button>
          </div>
        </CardContent></Card>
      ))}
    </div>
  );
}

function Pesquisa({ vs }: { vs: Viagem[] }) {
  const [nota, setNota] = useState("");
  const [data, setData] = useState("");
  const [veic, setVeic] = useState("");
  const rows = pesquisarNotas(vs, nota, data, veic);
  const total = pesoNotasPesquisa(rows);
  return (
    <div className="space-y-3">
      <Card><CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-4">
        <div className="space-y-1"><Label htmlFor="pesquisa-nf">Nota fiscal</Label><Input id="pesquisa-nf" value={nota} onChange={(e) => setNota(e.target.value)} /></div>
        <div className="space-y-1"><Label>Data</Label><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
        <div className="space-y-1"><Label>Veículo</Label><Input value={veic} onChange={(e) => setVeic(e.target.value)} /></div>
        <Button variant="outline" className="h-10 self-end" onClick={() => { setNota(""); setData(""); setVeic(""); }}>Limpar</Button>
      </CardContent></Card>
      <div className="flex justify-between rounded-lg bg-secondary p-3 text-secondary-foreground"><span>{rows.length} nota(s)</span><span className="font-display text-xl font-bold">{kg(total)}</span></div>
      <p className="text-xs text-muted-foreground">Todas as viagens cadastradas, sem notas reagendadas, canceladas ou de devolução.</p>
      {rows.map(({ v, n }, i) => (
        <Card key={v.id + i}><CardContent className="flex justify-between gap-2 p-4 text-sm">
          <div><p className="font-display text-lg font-bold">NF {n.nf}</p>
            <p className="flex flex-wrap items-center gap-2 text-muted-foreground">{v.data.split("-").reverse().join("/")} · <PlacaVeiculo texto={v.veiculo} compacta /> · {v.motorista}</p>
            <p>{n.local} · {n.tipo} {n.conferida && "✓ conferida"}</p></div>
          <div className="text-right"><p className="font-semibold">{kg(n.peso)}</p><p className="text-muted-foreground">Quantidade {n.qtde}</p></div>
        </CardContent></Card>))}
    </div>
  );
}


function Comentarios({ vs, onSave }: { vs: Viagem[]; onSave: (v: Viagem) => Promise<void> }) {
  const [selecionada, setSelecionada] = useState("");
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const ordenadas = [...vs].sort((a, b) => b.data.localeCompare(a.data));
  const viagem = ordenadas.find((v) => v.id === selecionada) ?? ordenadas[0];
  const enviar = async () => {
    if (!viagem || !texto.trim()) { toast.error("Selecione uma viagem e escreva o comentário"); return; }
    setSalvando(true);
    try {
      await onSave({ ...viagem, comentarios: [...(viagem.comentarios ?? []), { id: crypto.randomUUID(), texto: texto.trim(), criadoEm: new Date().toISOString() }] });
      setTexto("");
    } finally { setSalvando(false); }
  };
  return (
    <div className="space-y-4">
      <Card className="border-2 border-primary/35">
        <CardHeader><CardTitle className="font-display uppercase">Novo comentário ou observação</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1"><Label>Viagem</Label>
            <Select value={viagem?.id ?? ""} onValueChange={setSelecionada}>
              <SelectTrigger className="border-2"><SelectValue placeholder="Selecione uma viagem" /></SelectTrigger>
              <SelectContent>{ordenadas.map((v) => <SelectItem key={v.id} value={v.id}><span className="flex items-center gap-2"><PlacaVeiculo texto={v.veiculo} compacta /> · {fmtDataCheio(v.data)} · {v.motorista || "Sem motorista"}</span></SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Textarea rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Digite o comentário, ocorrência ou observação..." />
          <Button className="h-11 w-full sm:w-auto" disabled={!viagem || !texto.trim() || salvando} onClick={enviar}><MessageSquare className="h-4 w-4" />{salvando ? "Salvando..." : "Adicionar comentário"}</Button>
        </CardContent>
      </Card>
      {ordenadas.map((v) => {
        const comentarios = v.comentarios ?? [];
        if (!comentarios.length && !v.obs) return null;
        return <Card key={v.id} className="border-2 border-border">
          <CardHeader><CardTitle className="flex flex-wrap items-center gap-2 text-base"><PlacaVeiculo texto={v.veiculo} compacta /> · {fmtDataCheio(v.data)}</CardTitle><p className="text-sm text-muted-foreground">{v.motorista}{v.viagemLonga ? " · Viagem longa" : ""}</p></CardHeader>
          <CardContent className="space-y-3">
            {v.obs && <div className="rounded-md border-2 border-dashed p-3"><p className="mb-1 text-xs font-bold uppercase text-muted-foreground">Observações</p><p className="whitespace-pre-wrap text-sm">{v.obs}</p></div>}
            {comentarios.map((item) => <div key={item.id} className="rounded-md border-2 border-primary/25 bg-card p-3">
              <p className="whitespace-pre-wrap text-sm">{item.texto}</p>
              <p className="mt-2 text-xs text-muted-foreground">{new Date(item.criadoEm).toLocaleString("pt-BR")}</p>
            </div>)}
          </CardContent>
        </Card>;
      })}
      {!ordenadas.some((v) => v.obs || (v.comentarios?.length ?? 0) > 0) && <p className="py-8 text-center text-muted-foreground">Ainda não há comentários ou observações cadastrados.</p>}
    </div>
  );
}

function GerenciarListas({ listas, onChange }: { listas: Listas; onChange: (l: Listas) => void }) {
  const [txt, setTxt] = useState<Record<string, string>>({});
  const grupos: [keyof Listas, string][] = [["veiculo", "Veículos (placa)"], ["motorista", "Motoristas"], ["ajudante", "Ajudantes"], ["produto", "Produtos"], ["local", "Locais de entrega"]];
  const add = (k: keyof Listas) => {
    const v = (txt[k] || "").trim().replace(/\s+/g, " ").toUpperCase();
    if (!v) return; if (listas[k].includes(v)) { toast.error("Já existe na lista"); return; }
    onChange({ ...listas, [k]: [...listas[k], v].sort() }); setTxt({ ...txt, [k]: "" }); toast.success("Adicionado");
  };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {grupos.map(([k, t]) => (
        <Card key={k} className="min-w-0"><CardHeader><CardTitle>{t}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2"><Input value={txt[k] || ""} placeholder="Novo nome" className="uppercase" onChange={(e) => setTxt({ ...txt, [k]: e.target.value.toUpperCase() })} onKeyDown={(e) => e.key === "Enter" && add(k)} />
              <Button size="icon" className="h-10 w-10 shrink-0" onClick={() => add(k)} aria-label={`Adicionar ${t}`}><Plus className="h-4 w-4" /></Button></div>
            {listas[k].length === 0 && <p className="text-sm text-muted-foreground">Nenhum item ainda.</p>}
            <ul className="space-y-1">{listas[k].map((o) => (
              <li key={o} className="flex items-center justify-between rounded border px-3 py-1.5 text-sm">{k === "veiculo" ? <PlacaVeiculo texto={o} /> : <span>{o}</span>}
                <Button variant="ghost" size="icon" onClick={() => onChange({ ...listas, [k]: listas[k].filter((x) => x !== o) })} aria-label={`Remover ${o}`}><Trash2 className="h-4 w-4" /></Button></li>))}</ul>
          </CardContent></Card>
      ))}
    </div>
  );
}

function PorViagem({ vs, onEdit }: { vs: Viagem[]; onEdit: (v: Viagem) => void }) {
  const l = [...vs].sort((a, b) => b.data.localeCompare(a.data));
  return (
    <div className="space-y-3">
      {l.length === 0 && <p className="py-8 text-center text-muted-foreground">Nenhuma viagem.</p>}
      {l.map((v) => (
        <Card key={v.id}><CardContent className="space-y-2 p-4 text-sm">
          <div className="flex justify-between gap-2"><div>
            <p className="font-display text-lg font-bold">{v.veiculo} · {v.data.split("-").reverse().join("/")}</p>
            <p className="text-muted-foreground">{v.motorista}</p></div>
            <div className="text-right"><p className="text-xs uppercase text-muted-foreground">Peso total NFs</p><p className="font-display text-xl font-bold text-primary">{kg(pesoViagem(v))}</p></div></div>
          {v.nfs.map((n, i) => <div key={i} className={`flex justify-between border-t pt-1 ${contaNf(n) ? "" : "text-muted-foreground line-through"}`}><span>NF {n.nf} · {n.tipo}</span><span>{kg(n.peso)}</span></div>)}
          <div className="grid grid-cols-3 gap-2 border-t pt-2 text-xs"><span>Entrada {kg(v.entrada)}</span><span>Saída {kg(v.saida)}</span><span className="text-right font-semibold">Diferença {kg(diferenca(v.entrada, v.saida, pesoViagem(v)))}</span></div>
          <div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" className="h-10 w-full" onClick={() => onEdit(v)}><Pencil />Editar viagem</Button>
          <Button className="h-10 w-full" onClick={() => compartilharViagem(v).catch(() => toast.error("Não foi possível compartilhar"))}><Share2 className="h-4 w-4" />Imagem no WhatsApp</Button></div>
        </CardContent></Card>))}
    </div>
  );
}
