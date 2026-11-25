import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { carregarViagens, gravarViagem, apagarViagem, carregarListasNuvem, gravarListas, meuPapel } from "@/lib/viagens-db";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Pencil, Save, X, Share2, LogOut, UserCog, Users, Truck, Plus, Trash2, LayoutDashboard, ClipboardList, Scale, Weight, Printer, Download, Sun, Moon, ListChecks, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { baixarImagemViagem, compartilharViagem, imprimirViagem } from "@/lib/compartilhar";
import { FichaViagem } from "@/components/FichaViagem";
import { Logs } from "@/components/Logs";
import { registrarLog } from "@/lib/logs";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { CampoData, ListaSuspensa, LocalPicker, Upload } from "@/components/campos";
import { Ajudante, Motorista, PlacaVeiculo } from "@/components/Identificacao";
import { pesoPorProduto, atualizarViagens, pesoPorDia, pesoPorCaminhao, pesoViagem, diferencaViagem, kgComSinal, pesoLiquido, TIPOS, concluidas, nfsValidas, contaNf, pesoPorMes, abastecimentoAcumulado, pesoProdutoMesVeiculo, pesoProdutoLocal, veiculosMaisViagens, normalizarLista, kg, listasPadrao, comPadroes, formatarPlaca, ordenarAlfabetico, situacoesNota, aplicarSituacoesNota, semNumeroNF, type Listas, type Viagem, type NF } from "@/lib/viagens";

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
const fmtMes = (m: string) => m.split("-").reverse().join("/");
const dinheiro = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const cfg = { peso: { label: "Peso NFs (kg)", color: "var(--chart-1)" } } satisfies ChartConfig;
const ROTULOS_LISTAS: Record<keyof Listas, string> = {
  veiculo: "Veículos", motorista: "Motoristas", ajudante: "Ajudantes", produto: "Produtos",
  local: "Locais", faturadaPor: "Faturada por", abastecimento: "Abastecimento",
  formaPagamento: "Forma de pagamento", situacao: "Situações",
};
const detalhesViagem = (v: Viagem) =>
  `${fmtDataCheio(v.data)} · ${v.veiculo || "sem veículo"} · ${v.motorista || "sem motorista"} · ${v.nfs.length} nota(s) · ${kg(pesoViagem(v))}`;
const descreverEdicao = (antes: Viagem, depois: Viagem) => {
  const pares: [string, unknown, unknown][] = [
    ["Data", antes.data, depois.data], ["Produto", antes.produto, depois.produto],
    ["Veículo", antes.veiculo, depois.veiculo], ["Motorista", antes.motorista, depois.motorista],
    ["Ajudante", antes.ajudante, depois.ajudante], ["Paletes", antes.paletes, depois.paletes],
    ["Entrada", antes.entrada, depois.entrada], ["Saída", antes.saida, depois.saida],
    ["Celular", antes.celular, depois.celular], ["Cartão", antes.cartao, depois.cartao],
    ["Rastreado", antes.rastreado, depois.rastreado], ["Viagem longa", antes.viagemLonga, depois.viagemLonga],
  ];
  const partes = pares
    .filter(([, a, b]) => String(a ?? "") !== String(b ?? ""))
    .map(([nome, a, b]) => `${nome}: ${String(a ?? "") || "—"} → ${String(b ?? "") || "—"}`);
  const notasAntes = antes.nfs.map((n) => n.nf).filter(Boolean).join(", ");
  const notasDepois = depois.nfs.map((n) => n.nf).filter(Boolean).join(", ");
  if (notasAntes !== notasDepois) partes.push(`Notas: ${notasAntes || "—"} → ${notasDepois || "—"}`);
  return partes.length ? partes.join(" | ") : `Dados gerais de ${depois.veiculo || "viagem"}`;
};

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
      <div className="banner-carga relative w-full overflow-hidden rounded-xl border-2 border-border bg-[radial-gradient(ellipse_at_50%_45%,#3a3a3a_0%,#262626_72%)]">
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

function CartaoViagemPainel({ v }: { v: Viagem }) {
  const peso = pesoViagem(v);
  const diferenca = diferencaViagem(v);
  const campo = (rotulo: string, valor: ReactNode) => (
    <div>
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="text-base font-bold text-foreground">{valor}</p>
    </div>
  );
  const mini = (rotulo: string, valor: ReactNode) => (
    <div className="min-w-0">
      <p className="text-[10px] font-black uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="truncate text-xs font-bold text-foreground" title={String(valor)}>{valor}</p>
    </div>
  );
  const simNao = (valor: boolean) => (valor ? "SIM" : "NÃO");
  const abast = [
    v.litrosCombustivel ? `${v.litrosCombustivel} L` : "",
    v.valorAbastecido ? `R$ ${Number(v.valorAbastecido).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "",
    v.kmAbastecido ? `${v.kmAbastecido} km` : "",
    v.localAbastecimento || "",
    v.formaPagamento || "",
  ].filter(Boolean).join(" · ");
  return (
    <Card className="cartao-azul">
      <div className="cartao-azul-cabecalho">
        <div className="flex items-center gap-2">
          <PlacaVeiculo texto={v.veiculo} compacta />
          <div>
            <p className="font-display text-base font-black uppercase">{fmtDataCheio(v.data)}</p>
            <p className="text-sm opacity-80">{v.produto || "SEM PRODUTO"} · <Motorista nome={v.motorista || "—"} /></p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-black uppercase tracking-wider opacity-75">Peso total NFs</p>
          <p className="font-display text-2xl font-black text-primary">{kg(peso)}</p>
        </div>
      </div>
      <CardContent className="cartao-azul-corpo space-y-2 text-sm">
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
          {campo("Ajudante", <Ajudante nome={v.ajudante || "—"} />)}
          {campo("Paletes", String(v.paletes || 0))}
          {campo("Entrada", kg(v.entrada))}
          {campo("Saída", kg(v.saida))}
          {campo("Peso líquido", kg(pesoLiquido(v)))}
          {campo("Diferença", <span className={diferenca >= 0 ? "text-blue-500" : "text-red-500"}>{kgComSinal(diferenca)}</span>)}
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t pt-2 sm:grid-cols-4 lg:grid-cols-8">
          {mini("Paletes", String(v.paletes || 0))}
          {mini("Celular", simNao(!!v.celular))}
          {mini("Cartão", simNao(!!v.cartao))}
          {mini("Rastreado", simNao(!!v.rastreado))}
          {mini("Viagem longa", simNao(!!v.viagemLonga))}
          {mini("Perfil", v.perfil || "—")}
          {mini("NF acomp.", v.nfAcompanhar || "—")}
          {mini("Faturada por", v.faturadaPor || "—")}
        </div>
        {abast && <p className="truncate border-t pt-2 text-xs font-semibold text-muted-foreground" title={abast}>Abastecimento: {abast}</p>}
        {v.obs && <p className="break-words text-xs text-muted-foreground"><strong>Obs.:</strong> {v.obs}</p>}
        <div className="divide-y rounded-md border">
          {v.nfs.map((n, i) => (
            <div key={i} className={`flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 ${contaNf(n) ? "" : "text-muted-foreground line-through"}`}>
              <span className="font-semibold">NF {n.nf || "—"} <span className="font-normal text-muted-foreground">· Qtd {n.qtde || 0} · {n.local || n.tipo}</span></span>
              <span className="font-bold">{kg(Number(n.peso) || 0)}</span>
            </div>
          ))}
          {v.nfs.length === 0 && <p className="px-2 py-1.5 text-muted-foreground">Sem notas fiscais.</p>}
        </div>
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
  const [modoClaro, setModoClaro] = useState(() => localStorage.getItem("nc-tema") === "claro");
  const nav = useNavigate(); const qc = useQueryClient();
  const erro = (e: unknown) => toast.error("Não foi possível salvar: " + (e instanceof Error ? e.message : "erro"));
  useEffect(() => {
    meuPapel().then((p) => { setAdmin(p === "admin"); setSemAcesso(p === null); });
    carregarViagens().then((lista) => setVs(lista.map((v) => ({ ...v, nfs: v.nfs.map((n) => ({ ...n, id: n.id ?? crypto.randomUUID() })) })))).catch(() => {});
    carregarListasNuvem().then(setListas).catch(() => {});
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("tema-claro", modoClaro);
    localStorage.setItem("nc-tema", modoClaro ? "claro" : "escuro");
  }, [modoClaro]);
  const mudarListas = (l0: Listas) => {
    const l = comPadroes(l0);
    const entradas: string[] = [];
    const saidas: string[] = [];
    for (const chave of Object.keys(l) as (keyof Listas)[]) {
      const antes = new Set(listas[chave] ?? []);
      const depois = new Set(l[chave] ?? []);
      const adicionados = [...depois].filter((x) => !antes.has(x));
      const removidos = [...antes].filter((x) => !depois.has(x));
      if (adicionados.length) entradas.push(`${ROTULOS_LISTAS[chave]}: ${adicionados.join(", ")}`);
      if (removidos.length) saidas.push(`${ROTULOS_LISTAS[chave]}: ${removidos.join(", ")}`);
    }
    if (entradas.length) void registrarLog("Adicionou às listas", entradas.join(" | "));
    if (saidas.length) void registrarLog("Removeu das listas", saidas.join(" | "), "EXCLUSAO");
    setListas(l); gravarListas(l).catch(erro);
  };
  /** Ignores registros antigos da aba de programação, que foi removida. */
  const viagens = useMemo(() => vs.filter((v) => !v.ehProgramacao), [vs]);
  const adicionarSituacao = (s: string) => {
    if (listas.situacao.some((x) => x.toLocaleUpperCase("pt-BR") === s.toLocaleUpperCase("pt-BR"))) return;
    mudarListas({ ...listas, situacao: ordenarAlfabetico([...listas.situacao, s]) });
  };
  const alterarSituacao = async (v: Viagem, n: NF, sit: string[]) => {
    const nova: Viagem = { ...v, nfs: v.nfs.map((x) => (x.id === n.id ? aplicarSituacoesNota(x, sit) : x)) };
    try {
      await gravarViagem(nova); setVs((p) => atualizarViagens(p, nova));
      void registrarLog("Alterou situação da nota", `NF ${n.nf || "—"} · ${v.veiculo || "—"} · ${sit.join(" / ") || "sem situação"}`);
    }
    catch (e) { erro(e); }
  };
  const sair = async () => { await registrarLog("Saiu do sistema", "", "ACESSO"); await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); nav({ to: "/auth", replace: true }); };
  if (semAcesso) return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-center"><p>Seu acesso ao app foi desativado. Fale com o administrador.</p><Button onClick={sair}>Sair</Button></div>;

  return (
    <div className="min-h-screen bg-background pb-36 md:pb-8">
      <header className="sticky top-0 z-30 bg-secondary text-secondary-foreground shadow-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <div className="rounded-lg bg-accent p-2 text-accent-foreground"><Truck className="h-6 w-6" /></div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold uppercase leading-none tracking-wide text-neon-blue">NC Service</h1>
            <p className="truncate text-xs opacity-70">Transportes · Controle de cargas</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => setModoClaro((v) => !v)} aria-label={modoClaro ? "Ativar modo escuro" : "Ativar modo claro"} title={modoClaro ? "Modo escuro" : "Modo claro"} className="hover:bg-sidebar-accent hover:text-secondary-foreground">
              {modoClaro ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              <span className="hidden sm:inline">{modoClaro ? "Escuro" : "Claro"}</span>
            </Button>
            {admin && <Button asChild size="sm" variant="ghost" className="hover:bg-sidebar-accent hover:text-secondary-foreground"><Link to="/equipe"><UserCog className="h-4 w-4" /><span className="hidden sm:inline">Equipe</span></Link></Button>}
            <Button size="sm" variant="ghost" onClick={sair} className="hover:bg-sidebar-accent hover:text-secondary-foreground"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Sair</span></Button>
          </div>
        </div>
        <div className="hazard" />
      </header>
      <Tabs value={tab} onValueChange={(t) => { setTab(t); if (t !== "novo") setEditando(null); }} className="mx-auto max-w-6xl px-4 pt-4">
        <TabsList className="fixed inset-x-0 bottom-0 z-20 grid h-28 w-full grid-cols-3 rounded-none border-t-2 border-white bg-neutral-800 p-1 shadow-[0_-4px_12px_-6px_var(--border)] md:static md:h-12 md:grid-cols-6 md:rounded-xl md:border-2 md:p-1.5 md:shadow-sm">
          <TabsTrigger value="dash" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-white data-[state=active]:border-sky-300 data-[state=active]:bg-sky-300 data-[state=active]:text-slate-900 md:flex-row md:gap-2 md:text-sm"><LayoutDashboard className="h-4 w-4" />Painel</TabsTrigger>
          <TabsTrigger value="notas" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-white data-[state=active]:border-sky-300 data-[state=active]:bg-sky-300 data-[state=active]:text-slate-900 md:flex-row md:gap-2 md:text-sm"><ListChecks className="h-4 w-4" />Notas</TabsTrigger>
          <TabsTrigger value="novo" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-white data-[state=active]:border-sky-300 data-[state=active]:bg-sky-300 data-[state=active]:text-slate-900 md:flex-row md:gap-2 md:text-sm"><Plus className="h-4 w-4" />Cadastro</TabsTrigger>
          <TabsTrigger value="lista" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-white data-[state=active]:border-sky-300 data-[state=active]:bg-sky-300 data-[state=active]:text-slate-900 md:flex-row md:gap-2 md:text-sm"><ClipboardList className="h-4 w-4" />Registros</TabsTrigger>
          <TabsTrigger value="listas" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-white data-[state=active]:border-sky-300 data-[state=active]:bg-sky-300 data-[state=active]:text-slate-900 md:flex-row md:gap-2 md:text-sm"><Users className="h-4 w-4" />Listas</TabsTrigger>
          <TabsTrigger value="logs" className="h-full flex-col gap-0.5 text-[11px] border-2 border-transparent text-white data-[state=active]:border-sky-300 data-[state=active]:bg-sky-300 data-[state=active]:text-slate-900 md:flex-row md:gap-2 md:text-sm"><ScrollText className="h-4 w-4" />Logs</TabsTrigger>
        </TabsList>
        <TabsContent value="dash"><Dashboard vs={viagens} /></TabsContent>
        <TabsContent value="notas"><Notas vs={viagens} listas={listas} onAlterarSituacao={alterarSituacao} onAdicionarSituacao={adicionarSituacao} /></TabsContent>
        <TabsContent value="novo"><Cadastro key={editando?.id ?? "nova"} listas={listas} inicial={editando} onCancel={() => { setEditando(null); setTab("lista"); }}
          onAdicionarLista={(chave, valor) => {
            if (listas[chave].some((x) => x.toLocaleUpperCase("pt-BR") === valor.toLocaleUpperCase("pt-BR"))) return;
            mudarListas({ ...listas, [chave]: ordenarAlfabetico([...listas[chave], valor]) });
          }}
          onSave={async (v) => {
          try {
            await gravarViagem(v); setVs((p) => atualizarViagens(p, v));
            void registrarLog(editando ? "Editou viagem" : "Cadastrou viagem", editando ? descreverEdicao(editando, v) : detalhesViagem(v), editando ? "EDICAO" : "CRIACAO");
            toast.success(editando ? "Edição salva com sucesso" : "Viagem cadastrada com sucesso"); setTab("lista"); setEditando(null);
          }
          catch (e) { erro(e); throw e; }
        }} /></TabsContent>
        <TabsContent value="lista">
          <Lista vs={viagens} onEdit={(v) => { setEditando(v); setTab("novo"); window.scrollTo({ top: 0, behavior: "smooth" }); }} onDel={(id) => {
            const alvo = viagens.find((v) => v.id === id);
            return apagarViagem(id).then(async () => {
              await registrarLog("Excluiu viagem", alvo ? detalhesViagem(alvo) : `ID ${id}`, "EXCLUSAO");
              setVs((p) => p.filter((x) => x.id !== id));
            }).catch(erro);
          }} />
        </TabsContent>
        <TabsContent value="listas"><GerenciarListas listas={listas} onChange={mudarListas} /></TabsContent>
        <TabsContent value="logs"><Logs ativo={tab === "logs"} /></TabsContent>
      </Tabs>
    </div>
  );
}

function Dashboard({ vs }: { vs: Viagem[] }) {
  const meses = useMemo(() => [...new Set(vs.map((v) => v.data.slice(0, 7)))].sort(), [vs]);
  const [mes, setMes] = useState("todos");
  const [cam, setCam] = useState("todos");
  const [produto, setProduto] = useState("todos");
  const [local, setLocal] = useState("todos");
  const [dia, setDia] = useState<string | null>(null);
  const conc = concluidas(vs);
  const produtos = pesoPorProduto(conc).map((p) => p.produto);
  const locais = normalizarLista(conc.flatMap((v) => v.nfs.map((n) => n.local)));
  const base = conc.filter((v) => (mes === "todos" || v.data.startsWith(mes)) && (cam === "todos" || v.veiculo.toUpperCase().includes(cam.toUpperCase().trim())) && (produto === "todos" || (v.produto.trim().toUpperCase() || "SEM PRODUTO").includes(produto.toUpperCase().trim())) && (local === "todos" || v.nfs.some((n) => n.local.trim().toUpperCase() === local)));
  const porDia = pesoPorDia(base);
  const dias = [...new Set(base.map((v) => v.data))].sort().reverse();
  const filtrado = dia ? base.filter((v) => v.data === dia) : base;
  const porCam = pesoPorCaminhao(filtrado);
  const todosCam = pesoPorCaminhao(conc).map((c) => c.veiculo);
  const total = filtrado.reduce((s, v) => s + pesoViagem(v), 0);
  const nfs = filtrado.reduce((s, v) => s + nfsValidas(v).length, 0);
  const abastecimentos = abastecimentoAcumulado(base);
  const pesoProdMesVeic = pesoProdutoMesVeiculo(base);
  const totalAbastecido = abastecimentos.reduce((s, a) => s + a.valor, 0);
  const totalLitros = abastecimentos.reduce((s, a) => s + a.litros, 0);
  const totalPesoAcumulado = pesoProdMesVeic.reduce((s, p) => s + p.peso, 0);
  const pesoProdLocal = pesoProdutoLocal(filtrado);
  const totalPesoProdLocal = pesoProdLocal.reduce((s, p) => s + p.peso, 0);
  const rankVeiculos = veiculosMaisViagens(filtrado);

  const veiculoFoco = (cam !== "todos" ? porCam.find((c) => c.veiculo === cam) : null) ?? porCam[0];
  const pesoExibido = veiculoFoco?.peso ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <ListaSuspensa
          ariaLabel="Filtrar mês" placeholder="Todos os meses" rotuloBusca="Pesquisar mês..."
          valor={mes === "todos" ? "" : mes} opcoes={meses.map((m) => m.split("-").reverse().join("/"))}
          aoMudar={(v) => { const m = v ? v.split("/").reverse().join("-") : "todos"; setMes(m); setDia(null); }}
          className="sm:w-44"
        />
        <ListaSuspensa
          ariaLabel="Filtrar caminhão" placeholder="Todos os caminhões" rotuloBusca="Pesquisar caminhão..."
          valor={cam === "todos" ? "" : cam} opcoes={todosCam}
          aoMudar={(v) => { setCam(v || "todos"); setDia(null); }}
          renderizar={(o) => <PlacaVeiculo texto={o} compacta />}
          className="sm:w-44"
        />
        <ListaSuspensa
          ariaLabel="Filtrar dia" placeholder="Todos os dias" rotuloBusca="Pesquisar dia..."
          valor={dia ?? ""} opcoes={dias.map(fmtDataCheio)}
          aoMudar={(v) => setDia(v ? v.split("/").reverse().join("-") : null)}
          className="sm:w-44"
        />
        <ListaSuspensa
          ariaLabel="Filtrar produto" placeholder="Todos os produtos" rotuloBusca="Pesquisar produto..."
          valor={produto === "todos" ? "" : produto} opcoes={produtos}
          aoMudar={(v) => { setProduto(v || "todos"); setDia(null); }}
          className="sm:w-44"
        />
        <ListaSuspensa
          ariaLabel="Filtrar local" placeholder="Todos os locais" rotuloBusca="Pesquisar local..."
          valor={local === "todos" ? "" : local} opcoes={locais}
          aoMudar={(v) => { setLocal(v || "todos"); setDia(null); }}
          className="sm:w-44"
        />
        <button
          type="button"
          onClick={() => { setMes("todos"); setCam("todos"); setProduto("todos"); setLocal("todos"); setDia(null); }}
          className="cartao-azul col-span-2 flex h-10 w-full items-center justify-center gap-2 px-3 text-xs font-black uppercase transition hover:bg-primary hover:text-primary-foreground sm:col-span-1 sm:w-44"
          title="Limpar pesquisa"
        >
          <X className="h-4 w-4" />Limpar pesquisa
        </button>
        <p className="col-span-2 w-full text-xs text-muted-foreground sm:order-last">Todas as viagens. NFs reagendadas, canceladas e devolução não entram.</p>
      </div>

      {/* Cards de resumo: Peso NFs, Viagens, Notas e Veículos */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([
          ["Peso total NFs", kg(total), Weight],
          ["Notas fiscais", nfs, ClipboardList],
          ["Viagens", filtrado.length, Scale],
          ["Veículos", new Set(filtrado.map((v) => v.veiculo.toUpperCase().trim())).size, Truck],
        ] as const).map(([l, v, Ic]) => (
          <Card key={l} className="cartao-azul">
            <div className="cartao-azul-cabecalho">
              <p className="text-xs font-black uppercase tracking-wide">{l}</p>
              <span className="rounded-md bg-white/20 p-1.5"><Ic className="h-4 w-4" /></span>
            </div>
            <CardContent className="cartao-azul-corpo flex h-full flex-col justify-between gap-2">
              <p className="font-display text-3xl font-black leading-none">{v}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Abastecimento acumulado por mês e veículo */}
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-display uppercase">Abastecimento acumulado por mês e veículo</CardTitle>
              <p className="text-xs text-muted-foreground">Valor em R$ e litros por mês e placa</p>
            </div>
            <div className="flex flex-wrap gap-2 text-right">
              <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold">{totalAbastecido > 0 ? dinheiro(totalAbastecido) : "R$ 0,00"}</span>
              <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold">{totalLitros.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} L</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="cartao-azul-corpo overflow-x-auto">
          {abastecimentos.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhum abastecimento registrado neste período.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2">Mês</th>
                  <th>Veículo</th>
                  <th className="text-right">Abastec.</th>
                  <th className="text-right">Litros</th>
                  <th className="text-right">Valor total</th>
                </tr>
              </thead>
              <tbody>
                {abastecimentos.map((a) => (
                  <tr key={`${a.mes}-${a.veiculo}`} className="border-t">
                    <td className="py-2 font-semibold">{fmtMes(a.mes)}</td>
                    <td><PlacaVeiculo texto={a.veiculo} compacta /></td>
                    <td className="text-right">{a.abastecimentos}</td>
                    <td className="text-right">{a.litros.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</td>
                    <td className="text-right font-semibold">{dinheiro(a.valor)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 font-black">
                <tr>
                  <td colSpan={4} className="py-2 text-right">Total geral</td>
                  <td className="text-right">{dinheiro(totalAbastecido)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Peso acumulado por produto, mês e veículo */}
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-display uppercase">Peso acumulado por produto, mês e veículo</CardTitle>
              <p className="text-xs text-muted-foreground">Peso das NFs por produto, mês e placa</p>
            </div>
            <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold">{kg(totalPesoAcumulado)}</span>
          </div>
        </CardHeader>
        <CardContent className="cartao-azul-corpo overflow-x-auto">
          {pesoProdMesVeic.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhum peso registrado neste período.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2">Produto</th>
                  <th>Mês</th>
                  <th>Veículo</th>
                  <th className="text-right">Viagens</th>
                  <th className="text-right">NFs</th>
                  <th className="text-right">Peso acumulado</th>
                </tr>
              </thead>
              <tbody>
                {pesoProdMesVeic.map((p) => (
                  <tr key={`${p.produto}-${p.mes}-${p.veiculo}`} className="border-t">
                    <td className="py-2 font-semibold">{p.produto}</td>
                    <td>{fmtMes(p.mes)}</td>
                    <td><PlacaVeiculo texto={p.veiculo} compacta /></td>
                    <td className="text-right">{p.viagens}</td>
                    <td className="text-right">{p.nfs}</td>
                    <td className="text-right font-semibold">{kg(p.peso)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 font-black">
                <tr>
                  <td colSpan={5} className="py-2 text-right">Total geral</td>
                  <td className="text-right">{kg(totalPesoAcumulado)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Peso acumulado por produto e local */}
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-display uppercase">Peso acumulado por produto e local</CardTitle>
              <p className="text-xs text-muted-foreground">Soma das NFs por local e produto</p>
            </div>
            <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold">{kg(totalPesoProdLocal)}</span>
          </div>
        </CardHeader>
        <CardContent className="cartao-azul-corpo overflow-x-auto">
          {pesoProdLocal.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhum peso registrado neste período.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2">Local</th>
                  <th>Produto</th>
                  <th className="text-right">Viagens</th>
                  <th className="text-right">NFs</th>
                  <th className="text-right">Peso acumulado</th>
                </tr>
              </thead>
              <tbody>
                {pesoProdLocal.map((p) => (
                  <tr key={`${p.local}-${p.produto}`} className="border-t">
                    <td className="py-2 font-semibold">{p.local}</td>
                    <td>{p.produto}</td>
                    <td className="text-right">{p.viagens}</td>
                    <td className="text-right">{p.nfs}</td>
                    <td className="text-right font-semibold">{kg(p.peso)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 font-black">
                <tr>
                  <td colSpan={4} className="py-2 text-right">Total geral</td>
                  <td className="text-right">{kg(totalPesoProdLocal)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Veículos que mais têm viagens, com motorista, local e ajudantes */}
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-display uppercase">Veículos com mais viagens</CardTitle>
              <p className="text-xs text-muted-foreground">Ordenado por quantidade de viagens no período</p>
            </div>
            <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold">{rankVeiculos.reduce((s, c) => s + c.viagens, 0)} viagem(s)</span>
          </div>
        </CardHeader>
        <CardContent className="cartao-azul-corpo overflow-x-auto">
          {rankVeiculos.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhum veículo registrado neste período.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2">Veículo</th>
                  <th className="text-right">Viagens</th>
                  <th className="text-right">NFs</th>
                  <th>Motorista(s)</th>
                  <th>Local(is)</th>
                  <th>Ajudante(s)</th>
                  <th className="text-right">Peso NFs</th>
                </tr>
              </thead>
              <tbody>
                {rankVeiculos.map((c) => (
                  <tr key={c.veiculo} className="border-t">
                    <td className="py-2"><PlacaVeiculo texto={c.veiculo} compacta /></td>
                    <td className="text-right font-bold">{c.viagens}</td>
                    <td className="text-right">{c.nfs}</td>
                    <td>{c.motoristas.length ? c.motoristas.join(", ") : "—"}</td>
                    <td>{c.locais.length ? c.locais.join(", ") : "—"}</td>
                    <td>{c.ajudantes.length ? c.ajudantes.join(", ") : "—"}</td>
                    <td className="text-right font-semibold">{kg(c.peso)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Peso por caminhão */}
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-display uppercase">Peso por caminhão — Atego 2425 (16t)</CardTitle>
              <p className="text-xs text-muted-foreground">Ocupação do baú proporcional à capacidade de 16 toneladas</p>
            </div>
            {dia && <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold text-foreground">Dia: {fmtDataCheio(dia)}</span>}
          </div>
        </CardHeader>
        <CardContent className="cartao-azul-corpo space-y-4">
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
                      cam === c.veiculo
                        ? "cartao-selecionado"
                        : "border-border bg-card hover:bg-muted"
                    }`}
                  >
                    <PlacaVeiculo texto={c.veiculo} compacta />
                    <span className={`${cam === c.veiculo ? "text-sm font-black text-[#111]" : "text-xs font-bold text-foreground"}`}>{kg(c.peso)}</span>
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
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <CardTitle className="font-display uppercase">Resumo por caminhão</CardTitle>
        </CardHeader>
        <CardContent className="cartao-azul-corpo overflow-x-auto">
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

    </div>
  );
}

const nfVazia = (): NF => ({ id: crypto.randomUUID(), nf: "", qtde: 0, peso: 0, cliente: "", local: "", tipo: "ENTREGA 1", conferida: false, concluida: false, parcial: false, tipoDocumento: "NOTA", faturadaPor: "", obs: "" });
/** Só descarta notas realmente vazias: qualquer dado preenchido deve ser salvo. */
const notaVazia = (n: NF) => !n.nf.trim() && !n.qtde && !n.peso && !n.cliente?.trim() && !n.local?.trim() && !n.faturadaPor?.trim() && !n.obs?.trim() && !n.assinada && !n.conferida && !n.concluida && !n.parcial;

function Cadastro({ onSave, listas, inicial, onCancel, onAdicionarLista }: { onSave: (v: Viagem) => Promise<void>; listas: Listas; inicial: Viagem | null; onCancel: () => void; onAdicionarLista: (chave: keyof Listas, valor: string) => void }) {
  const hoje = new Date().toISOString().slice(0, 10);
  const vazio = (): Omit<Viagem, "id"> => ({ data: hoje, produto: "", veiculo: "", motorista: "", ajudante: "", paletes: 0, perfil: "", entrada: 0, saida: 0, celular: false, cartao: false, rastreado: false, viagemLonga: false, nfs: [nfVazia()], fotosCarga: [], romaneio: [], litrosCombustivel: 0, valorAbastecido: 0, kmAbastecido: 0, localAbastecimento: "", formaPagamento: "" });
  const [f, setF] = useState<Omit<Viagem, "id">>(() => inicial
    ? { ...inicial, nfs: [...inicial.nfs.map((n) => ({ ...n, id: n.id ?? crypto.randomUUID() })), nfVazia()] }
    : vazio());
  const [salvando, setSalvando] = useState(false);
  const notasRef = useRef<HTMLDivElement>(null);
  const notaFormRef = useRef<HTMLDivElement>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const setNf = (i: number, k: keyof NF, v: string | number | boolean) => setF((p) => ({ ...p, nfs: p.nfs.map((n, j) => (j === i ? { ...n, [k]: v } : n)) }));
  /** Garante que todo valor novo digitado nas suspensas entre na lista mestra e apareça na próxima vez. */
  const adicionarNaLista = (chave: keyof Listas) => (valor: string) => {
    const v = (valor || "").trim();
    if (!v || listas[chave].some((x) => x.toLocaleUpperCase("pt-BR") === v.toLocaleUpperCase("pt-BR"))) return;
    onAdicionarLista(chave, chave === "veiculo" ? formatarPlaca(v) : v.toUpperCase());
  };
  /** Acrescenta a nova nota sempre no fim, sem alterar os dados já digitados na nota atual. */
  const adicionarNota = () => {
    setF((p) => ({ ...p, nfs: [...p.nfs, nfVazia()] }));
    toast.success("Nota adicionada com sucesso");
    requestAnimationFrame(() => notaFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  /** Limpa somente os dados da última nota (a atual), mantendo a nota na lista e as demais intactas. */
  const limparNotaAtual = () => {
    setF((p) => {
      if (p.nfs.length === 0) return p;
      const i = p.nfs.length - 1;
      return { ...p, nfs: p.nfs.map((n, j) => (j === i ? { ...nfVazia(), id: n.id ?? crypto.randomUUID() } : n)) };
    });
    toast.success("Dados da nota limpos");
  };
  const peso = f.nfs.filter(contaNf).reduce((s, n) => s + (Number(n.peso) || 0), 0);
  const suspensa = (label: string, k: "veiculo" | "motorista" | "ajudante" | "produto") => (
    <div className="space-y-1"><Label>{label}</Label>
      <ListaSuspensa
        ariaLabel={label} valor={f[k] ?? ""} opcoes={listas[k]} aoMudar={(v) => set(k, v)}
        placeholder={listas[k].length ? `Selecione ${label.toLowerCase()}` : "Adicione na aba Listas"}
        rotuloBusca={`Pesquisar ${label.toLowerCase()}...`} permitirNovo rotuloNovo={`Novo ${label.toLowerCase()}`}
        mensagemSucesso="Adicionado com sucesso" aoAdicionar={adicionarNaLista(k)}
        renderizar={k === "veiculo" ? (o) => <PlacaVeiculo texto={o} compacta /> : k === "motorista" ? (o) => <Motorista nome={o} /> : k === "ajudante" ? (o) => <Ajudante nome={o} /> : undefined}
        formatarNovo={k === "veiculo" ? formatarPlaca : undefined}
      />
    </div>
  );
  /** Dropdown alimentado por uma lista cadastrada na aba Listas. */
  const suspensaLista = (label: string, chave: keyof Listas, valor: string, aoMudar: (v: string) => void) => (
    <div className="space-y-1"><Label>{label}</Label>
      <ListaSuspensa
        ariaLabel={label} valor={valor} opcoes={listas[chave]} aoMudar={aoMudar}
        placeholder={listas[chave].length ? `Selecione ${label.toLowerCase()}` : "Adicione na aba Listas"}
        rotuloBusca={`Pesquisar ${label.toLowerCase()}...`} permitirNovo rotuloNovo={`Novo ${label.toLowerCase()}`}
        mensagemSucesso="Adicionado com sucesso" aoAdicionar={adicionarNaLista(chave)}
      />
    </div>
  );
  const salvarForm = async () => {
    if (!f.data || !f.veiculo) { toast.error("Informe data e veículo"); return; }
    setSalvando(true);
    try { await onSave({ ...f, id: inicial?.id ?? crypto.randomUUID(), nfs: f.nfs.filter((n) => !notaVazia(n)) }); }
    catch { /* Preserve form so the user can retry. */ }
    finally { setSalvando(false); }
  };
  /** Formulário reutilizado pela nota em edição (topo) e pelas notas já adicionadas (abaixo). */
  const indiceAtual = f.nfs.length - 1;
  const notaAtual = f.nfs[indiceAtual] ?? nfVazia();
  const adicionadas = f.nfs.slice(0, indiceAtual);
  const renderNota = (n: NF, i: number, atual = false) => (
    <div key={n.id ?? i} className="grid grid-cols-2 items-end gap-3 rounded-lg border-2 bg-card p-3 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
      <div className="col-span-2 flex h-10 flex-wrap items-center gap-2 sm:col-span-3 lg:col-span-6">
        <span className="text-xs font-black uppercase">Documento</span>
        <div className="inline-flex overflow-hidden rounded-md border-2">
          {(["NOTA", "ORÇAMENTO"] as const).map((d) => (
            <button key={d} type="button" aria-label={`Documento ${d === "NOTA" ? "nota" : "orçamento"} ${i + 1}`} onClick={() => setNf(i, "tipoDocumento", d)}
              className={`px-3 py-1 font-black uppercase transition ${(n.tipoDocumento ?? "NOTA") === d ? "cartao-selecionado text-sm" : "bg-card text-xs text-white hover:bg-muted"}`}>
              {d === "NOTA" ? "Nota" : "Orçamento"}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1"><Label htmlFor={`nf-${i}`}>{n.tipoDocumento === "ORÇAMENTO" ? "Orçamento" : "Nota fiscal"}</Label><Input id={`nf-${i}`} value={n.nf} onChange={(e) => setNf(i, "nf", e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`qtde-${i}`}>Quantidade</Label><Input id={`qtde-${i}`} type="number" inputMode="decimal" value={n.qtde || ""} onChange={(e) => setNf(i, "qtde", Number(e.target.value))} /></div>
      <div className="space-y-1"><Label htmlFor={`peso-${i}`}>Peso (kg)</Label><Input id={`peso-${i}`} type="number" inputMode="decimal" value={n.peso || ""} onChange={(e) => setNf(i, "peso", Number(e.target.value))} /></div>
      <div className="col-span-2 min-w-0 space-y-1 lg:col-span-3"><Label>Local de entrega</Label><LocalPicker value={n.local} opcoes={listas.local} onChange={(v) => setNf(i, "local", v)} aoAdicionar={adicionarNaLista("local")} /></div>
      <div className="min-w-0 space-y-1"><Label>Tipo</Label>
        <ListaSuspensa ariaLabel={`Tipo da nota ${i + 1}`} valor={n.tipo} opcoes={TIPOS} aoMudar={(v) => setNf(i, "tipo", v)} placeholder="Selecione o tipo" rotuloBusca="Pesquisar tipo..." />
      </div>
      <div className="min-w-0 space-y-1"><Label>Faturada por</Label>
        <ListaSuspensa
          ariaLabel={`Faturada por da nota ${i + 1}`} valor={n.faturadaPor ?? ""} opcoes={listas.faturadaPor}
          aoMudar={(v) => setNf(i, "faturadaPor", v.toUpperCase())} placeholder="Selecione" rotuloBusca="Pesquisar nome..."
          permitirNovo rotuloNovo="Novo nome" mensagemSucesso="Adicionado com sucesso" aoAdicionar={adicionarNaLista("faturadaPor")}
        />
      </div>
      <div className="col-span-2 flex h-10 flex-wrap items-center justify-between gap-2 sm:col-span-3 lg:col-span-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <label className="flex h-10 items-center gap-2 whitespace-nowrap text-xs font-semibold">Conferida<Switch checked={n.conferida} onCheckedChange={(c) => setNf(i, "conferida", c)} /></label>
          <label className="flex h-10 items-center gap-2 whitespace-nowrap text-xs font-semibold">Concluída<Switch checked={!!n.concluida} onCheckedChange={(c) => setNf(i, "concluida", c)} /></label>
          <label className="flex h-10 items-center gap-2 whitespace-nowrap text-xs font-semibold">Parcial<Switch checked={!!n.parcial} onCheckedChange={(c) => setNf(i, "parcial", c)} /></label>
        </div>
        {atual
          ? <span className="text-[11px] font-semibold text-muted-foreground">Preencha e clique em Adicionar</span>
          : <Button size="icon" variant="outline" className="h-10 w-10 shrink-0" title="Remover nota" aria-label={`Remover nota ${i + 1}`} onClick={() => set("nfs", f.nfs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>}
      </div>
      <div className="col-span-2 sm:col-span-3 lg:col-span-6"><Upload label="NF assinada" multiplo={false} value={n.assinada ? [n.assinada] : []} onChange={(a) => setNf(i, "assinada", a[0] ?? "")} /></div>
      <div className="col-span-2 space-y-1 sm:col-span-3 lg:col-span-6">
        <Label htmlFor={`nf-obs-${i}`}>Observação</Label>
        <Textarea id={`nf-obs-${i}`} rows={2} placeholder="Observação desta nota..." value={n.obs ?? ""} onChange={(e) => setNf(i, "obs", e.target.value)} />
      </div>
    </div>
  );
  return (
    <div className="space-y-4 [&_input]:h-10 [&_button[role=combobox]]:h-10 [&_label]:leading-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {inicial && <Button variant="outline" className="h-10 w-full" disabled={salvando} onClick={onCancel}><X />Cancelar edição</Button>}
        <Button className={`h-10 w-full ${inicial ? "" : "sm:col-span-2"}`} disabled={salvando} onClick={salvarForm}><Save />{salvando ? "Salvando..." : inicial ? "Salvar alterações" : "Salvar viagem"}</Button>
      </div>
      <Card className="cartao-azul"><CardHeader className="cartao-azul-cabecalho"><CardTitle className="font-display uppercase">{inicial ? "Editar viagem" : "Dados da viagem"}</CardTitle></CardHeader>
        <CardContent className="cartao-azul-corpo grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1"><Label>Data</Label><CampoData value={f.data} onChange={(v) => set("data", v)} /></div>
          <div className="space-y-1"><Label>Veículo (placa)</Label>
            <ListaSuspensa
              ariaLabel="Veículo (placa)" valor={f.veiculo} opcoes={listas.veiculo.map(formatarPlaca)} aoMudar={(v) => set("veiculo", formatarPlaca(v))}
              placeholder="ABC-1D23" rotuloBusca="Pesquisar placa..." rotuloNovo="Nova placa" permitirNovo
              mensagemSucesso="Placa adicionada com sucesso" formatarNovo={formatarPlaca}
              renderizar={(o) => <PlacaVeiculo texto={o} compacta />}
            />
          </div>
          {suspensa("Motorista", "motorista")}{suspensa("Ajudante", "ajudante")}
          {suspensa("Produto", "produto")}
          <div className="space-y-1"><Label>Paletes</Label><Input type="number" inputMode="numeric" value={f.paletes || ""} onChange={(e) => set("paletes", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Peso entrada (kg)</Label><Input type="number" inputMode="decimal" value={f.entrada || ""} onChange={(e) => set("entrada", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Peso saída (kg)</Label><Input type="number" inputMode="decimal" value={f.saida || ""} onChange={(e) => set("saida", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label>Diferença (kg)</Label><Input readOnly value={kg(diferencaViagem(f))} className="bg-muted" /></div>
          <div className="space-y-1"><Label>Peso líquido</Label><Input readOnly value={kg(pesoLiquido(f))} className="bg-muted font-semibold" /></div>
          {(["celular", "cartao", "rastreado", "viagemLonga"] as const).map((k) => (
            <label key={k} className="flex min-h-11 items-center justify-between gap-2 rounded-md border-2 border-primary/35 bg-card px-3 text-sm font-semibold">{({ celular: "Celular", cartao: "Cartão", rastreado: "Rastreado", viagemLonga: "Viagem longa" })[k]}<Switch checked={!!f[k]} onCheckedChange={(c) => set(k, c)} /></label>
          ))}
        </CardContent></Card>
      <Card className="cartao-azul"><CardHeader className="cartao-azul-cabecalho"><CardTitle className="font-display uppercase">Fotos e documentos</CardTitle></CardHeader>
        <CardContent className="cartao-azul-corpo grid gap-3 md:grid-cols-2">
          <Upload label="Fotos da carga" value={f.fotosCarga ?? []} onChange={(a) => set("fotosCarga", a)} />
          <Upload label="Romaneio de embarque" value={f.romaneio ?? []} onChange={(a) => set("romaneio", a)} />
        </CardContent></Card>
      <Card className="cartao-azul"><CardHeader className="cartao-azul-cabecalho"><CardTitle className="font-display uppercase">Abastecimento</CardTitle></CardHeader>
        <CardContent className="cartao-azul-corpo grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1"><Label>Litros de combustível abastecidos</Label><Input type="number" inputMode="decimal" value={f.litrosCombustivel || ""} onChange={(e) => set("litrosCombustivel", Number(e.target.value))} placeholder="0" /></div>
          <div className="space-y-1"><Label>Valor abastecido (R$)</Label><Input type="number" inputMode="decimal" value={f.valorAbastecido || ""} onChange={(e) => set("valorAbastecido", Number(e.target.value))} placeholder="0,00" /></div>
          <div className="space-y-1"><Label>KM abastecido</Label><Input type="number" inputMode="decimal" value={f.kmAbastecido || ""} onChange={(e) => set("kmAbastecido", Number(e.target.value))} placeholder="0" /></div>
          {suspensaLista("Local de abastecimento", "abastecimento", f.localAbastecimento ?? "", (v) => set("localAbastecimento", v))}
          {suspensaLista("Forma de pagamento", "formaPagamento", f.formaPagamento ?? "", (v) => set("formaPagamento", v))}
        </CardContent></Card>
      <Card className="cartao-azul"><CardHeader className="cartao-azul-cabecalho"><CardTitle className="font-display uppercase">Notas e orçamentos <span className="ml-1 text-sm">({adicionadas.length})</span></CardTitle>
        <div className="flex items-center gap-2">
          <Button className="h-9" variant="ghost" onClick={limparNotaAtual} title="Limpar dados da nota atual"><X className="h-4 w-4" />Limpar dados</Button>
          <Button className="h-9" variant="outline" onClick={adicionarNota}><Plus className="h-4 w-4" />Adicionar</Button>
        </div>
      </CardHeader>
        <CardContent className="cartao-azul-corpo space-y-4" ref={notasRef}>
          <div ref={notaFormRef} className="space-y-2 rounded-lg border-2 border-primary/50 bg-card/40 p-3">
            <p className="text-xs font-black uppercase tracking-wide text-primary">A ser adicionada</p>
            {renderNota(notaAtual, indiceAtual, true)}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-black uppercase tracking-wide">Adicionadas ({adicionadas.length})</p>
            {adicionadas.length === 0 && <p className="py-3 text-center text-xs text-muted-foreground">Nenhuma nota adicionada ainda.</p>}
            {adicionadas.map((n, i) => renderNota(n, i))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary p-4 text-secondary-foreground">
            <span className="flex items-center gap-2"><Scale className="h-5 w-5" />Peso total das NFs</span>
            <span className="font-display text-2xl font-bold">{kg(peso)}</span>
          </div>
        </CardContent></Card>
    </div>
  );
}

function Lista({ vs, onEdit, onDel }: { vs: Viagem[]; onEdit: (v: Viagem) => void; onDel: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [nota, setNota] = useState("");
  const [data, setData] = useState("");
  const [veic, setVeic] = useState("");
  const [local, setLocal] = useState("");
  const sugestoes = [...vs.flatMap((v) => [v.veiculo, v.motorista, v.ajudante, v.produto, ...v.nfs.map((n) => n.nf), ...v.nfs.map((n) => n.local)])];
  const sugestoesNf = vs.flatMap((v) => v.nfs.map((n) => n.nf));
  const sugestoesVeiculo = vs.map((v) => v.veiculo);
  const sugestoesLocal = ordenarAlfabetico([...new Set(vs.flatMap((v) => v.nfs.map((n) => n.local).filter(Boolean)))]);
  const l = [...vs]
    .sort((a, b) => b.data.localeCompare(a.data))
    .filter((v) => JSON.stringify(v).toLowerCase().includes(q.toLowerCase()))
    .filter((v) => !nota.trim() || v.nfs.some((n) => n.nf.toUpperCase().includes(nota.trim().toUpperCase())))
    .filter((v) => !data || v.data === data)
    .filter((v) => !veic.trim() || v.veiculo.toUpperCase().includes(veic.trim().toUpperCase()))
    .filter((v) => !local.trim() || v.nfs.some((n) => [n.local, n.cliente].some((campo) => campo.toUpperCase().includes(local.trim().toUpperCase()))));
  return (
    <div className="space-y-3">
      <Card className="cartao-azul"><div className="cartao-azul-cabecalho"><p className="font-display text-sm font-black uppercase tracking-wide">Pesquisa e filtros</p><span className="text-xs opacity-80">NF · Data · Veículo · Local</span></div><CardContent className="cartao-azul-corpo grid grid-cols-1 gap-3 md:grid-cols-5">
        <div className="space-y-1"><Label>Nota fiscal</Label>
          <ListaSuspensa ariaLabel="Nota fiscal" valor={nota} opcoes={sugestoesNf} aoMudar={setNota}
            placeholder="Pesquisar nota fiscal..." rotuloBusca="Pesquisar nota fiscal..." permitirNovo rotuloNovo="Número da nota" mensagemSucesso="Nota adicionada com sucesso" />
        </div>
        <div className="space-y-1"><Label>Data</Label><CampoData value={data} onChange={setData} /></div>
        <div className="space-y-1"><Label>Veículo</Label>
          <ListaSuspensa ariaLabel="Veículo" valor={veic} opcoes={sugestoesVeiculo} aoMudar={setVeic}
            placeholder="Pesquisar placa..." rotuloBusca="Pesquisar placa..." permitirNovo rotuloNovo="Nova placa" mensagemSucesso="Placa adicionada com sucesso"
            renderizar={(o) => <PlacaVeiculo texto={o} compacta />} formatarNovo={formatarPlaca} />
        </div>
        <div className="space-y-1"><Label>Local</Label>
          <ListaSuspensa ariaLabel="Local" valor={local} opcoes={sugestoesLocal} aoMudar={setLocal}
            placeholder="Pesquisar local..." rotuloBusca="Pesquisar local..." permitirNovo rotuloNovo="Novo local" mensagemSucesso="Filtro aplicado" />
        </div>
        <Button variant="outline" className="h-10 self-end" onClick={() => { setQ(""); setNota(""); setData(""); setVeic(""); setLocal(""); }}>Limpar</Button>
      </CardContent></Card>
      <ListaSuspensa ariaLabel="Buscar registro" valor={q} opcoes={sugestoes} aoMudar={setQ}
        placeholder="Buscar placa, motorista, NF, cliente, local..." rotuloBusca="Buscar placa, motorista, NF, cliente, local..."
        permitirNovo rotuloNovo="Novo termo" mensagemSucesso="Pesquisa aplicada" />
      {l.length === 0 && <p className="py-8 text-center text-muted-foreground">Nenhum registro.</p>}
      {l.map((v) => (
        <Card key={v.id} className="cartao-azul"><CardContent className="cartao-azul-corpo space-y-3">
          <FichaViagem v={v} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Button size="sm" variant="outline" className="h-10" onClick={() => onEdit(v)}><Pencil className="h-4 w-4" />Editar</Button>
            <Button size="sm" className="h-10" onClick={() => baixarImagemViagem(v).catch(() => toast.error("Não foi possível gerar a imagem"))}><Download className="h-4 w-4" />Imagem</Button>
            <Button size="sm" variant="outline" className="h-10" onClick={() => imprimirViagem(v).catch(() => toast.error("Não foi possível abrir a impressão"))}><Printer className="h-4 w-4" />PDF / Imprimir</Button>
            <Button size="sm" className="h-10" onClick={() => compartilharViagem(v).catch(() => toast.error("Não foi possível compartilhar"))}><Share2 className="h-4 w-4" />WhatsApp</Button>
            <Button size="icon" variant="outline" className="h-10 w-10" onClick={() => confirm("Excluir viagem?") && onDel(v.id)} aria-label="Excluir viagem"><Trash2 className="h-4 w-4" /></Button>
          </div>
        </CardContent></Card>
      ))}
    </div>
  );
}

/** Todas as notas inseridas, com pesquisa no topo e situação editável na última coluna. */
function Notas({ vs, listas, onAlterarSituacao, onAdicionarSituacao }: {
  vs: Viagem[]; listas: Listas;
  onAlterarSituacao: (v: Viagem, n: NF, sit: string[]) => void;
  onAdicionarSituacao: (s: string) => void;
}) {
  const [nota, setNota] = useState("");
  const [veic, setVeic] = useState("");
  const [data, setData] = useState("");
  const sugestoesNotas = ordenarAlfabetico([...new Set(vs.flatMap((v) => v.nfs.map((n) => n.nf)).filter(Boolean))]);
  const sugestoesVeiculos = ordenarAlfabetico([...new Set(vs.map((v) => v.veiculo).filter(Boolean))]);
  const linhas = useMemo(() => vs.flatMap((v) => v.nfs.map((n) => ({ v, n })))
    .filter(({ v, n }) => (!nota.trim() || n.nf.toUpperCase().includes(nota.trim().toUpperCase()))
      && (!veic.trim() || v.veiculo.toUpperCase().includes(veic.trim().toUpperCase()))
      && (!data || v.data === data))
    .sort((a, b) => b.v.data.localeCompare(a.v.data)), [vs, nota, veic, data]);
  const pesoTotal = linhas.filter(({ n }) => contaNf(n)).reduce((s, { n }) => s + (Number(n.peso) || 0), 0);
  const qtdTotal = linhas.filter(({ n }) => contaNf(n)).reduce((s, { n }) => s + (Number(n.qtde) || 0), 0);
  const cab = "px-1.5 py-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground";
  const cel = "px-1.5 py-1 align-middle";
  return (
    <div className="space-y-3">
      <Card className="cartao-azul">
        <div className="cartao-azul-cabecalho"><p className="font-display text-sm font-black uppercase tracking-wide">Pesquisa de notas</p><span className="text-xs opacity-80">Número da nota · Veículo · Data</span></div>
        <CardContent className="cartao-azul-corpo grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="space-y-1"><Label>Número da nota</Label>
            <ListaSuspensa ariaLabel="Número da nota" valor={nota} opcoes={sugestoesNotas} aoMudar={setNota}
              placeholder="Pesquisar nota..." rotuloBusca="Pesquisar nota..." permitirNovo rotuloNovo="Número da nota" mensagemSucesso="Pesquisa aplicada" />
          </div>
          <div className="space-y-1"><Label>Veículo</Label>
            <ListaSuspensa ariaLabel="Veículo das notas" valor={veic} opcoes={sugestoesVeiculos} aoMudar={setVeic}
              placeholder="Pesquisar placa..." rotuloBusca="Pesquisar placa..." permitirNovo rotuloNovo="Nova placa" mensagemSucesso="Pesquisa aplicada"
              renderizar={(o) => <PlacaVeiculo texto={o} compacta />} formatarNovo={formatarPlaca} />
          </div>
          <div className="space-y-1"><Label>Data</Label><CampoData value={data} onChange={setData} /></div>
          <Button variant="outline" className="h-10 self-end" onClick={() => { setNota(""); setVeic(""); setData(""); }}>Limpar pesquisa</Button>
        </CardContent>
      </Card>
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <CardTitle className="font-display uppercase">Notas inseridas <span className="ml-1 text-sm">({linhas.length})</span></CardTitle>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold">Qtde. total nas notas: {qtdTotal}</span>
            <span className="text-sm font-black">{kg(pesoTotal)}</span>
          </div>
        </CardHeader>
        <CardContent className="cartao-azul-corpo overflow-x-auto">
          <table className="w-full min-w-[700px] table-fixed text-[11px] leading-tight">
            <colgroup>
              <col style={{ width: 78 }} />
              <col style={{ width: 104 }} />
              <col style={{ width: 92 }} />
              <col style={{ width: 52 }} />
              <col />
              <col style={{ width: 42 }} />
              <col style={{ width: 72 }} />
              <col style={{ width: 46 }} />
              <col style={{ width: 140 }} />
            </colgroup>
            <thead className="text-left">
              <tr>
                <th className={cab}>Data</th>
                <th className={cab}>Veículo</th>
                <th className={cab}>Motorista</th>
                <th className={cab}>Nota</th>
                <th className={cab}>Cliente / Local</th>
                <th className={`${cab} text-right`}>Qtde</th>
                <th className={`${cab} text-right`}>Peso</th>
                <th className={cab}>Tipo</th>
                <th className={cab}>Situação</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ v, n }) => (
                <tr key={`${v.id}-${n.id}`} className={`border-t ${semNumeroNF(n) ? "nf-sem-numero" : ""}`}>
                  <td className={cel}>{fmtDataCheio(v.data)}</td>
                  <td className={cel}><PlacaVeiculo texto={v.veiculo} mini /></td>
                  <td className={cel}><span className="block truncate" title={v.motorista}>{v.motorista || "—"}</span></td>
                  <td className={`${cel} font-bold`}>{n.nf || "—"}</td>
                  <td className={cel}>
                    <span className="line-clamp-2 break-words font-semibold" title={n.cliente}>{n.cliente || "—"}</span>
                    <span className="block truncate text-[10px] text-muted-foreground" title={n.local || n.tipo}>{n.local || n.tipo}</span>
                  </td>
                  <td className={`${cel} text-right`}>{n.qtde || 0}</td>
                  <td className={`${cel} text-right font-bold`}>{kg(Number(n.peso) || 0)}</td>
                  <td className={cel}>{n.tipoDocumento === "ORÇAMENTO" ? "ORÇ." : "NF"}</td>
                  <td className={cel}>
                    <ListaSuspensa compacto ariaLabel={`Situação da nota ${n.nf}`}
                      valor={situacoesNota(n).join(" / ")} opcoes={listas.situacao}
                      aoMudar={(sel) => onAlterarSituacao(v, n, sel.split(" / ").filter(Boolean))}
                      aoAdicionar={onAdicionarSituacao}
                      placeholder="Pendente" rotuloBusca="Pesquisar situação..." rotuloNovo="Nova situação"
                      permitirNovo multiplo mensagemSucesso="Adicionado com sucesso" />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 font-black">
              <tr>
                <td colSpan={5} className="py-2 text-right">Total</td>
                <td className="text-right">{qtdTotal}</td>
                <td className="text-right">{kg(pesoTotal)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
          {linhas.length === 0 && <p className="py-8 text-center text-muted-foreground">Nenhuma nota encontrada.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function GerenciarListas({ listas, onChange }: { listas: Listas; onChange: (l: Listas) => void }) {
  const [txt, setTxt] = useState<Record<string, string>>({});
  const grupos: [keyof Listas, string][] = [["veiculo", "Veículos (placa)"], ["motorista", "Motoristas"], ["ajudante", "Ajudantes"], ["faturadaPor", "Faturada por"], ["produto", "Produtos"], ["local", "Locais de entrega"], ["abastecimento", "Locais de abastecimento"], ["formaPagamento", "Formas de pagamento"], ["situacao", "Situações de conferência"]];
  const add = (k: keyof Listas) => {
    const v = (txt[k] || "").trim().replace(/\s+/g, " ").toUpperCase();
    if (!v) return; if (listas[k].includes(v)) { toast.error("Já existe na lista"); return; }
    onChange({ ...listas, [k]: ordenarAlfabetico([...listas[k], v]) }); setTxt({ ...txt, [k]: "" }); toast.success("Adicionado com sucesso");
  };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {grupos.map(([k, t]) => (
        <Card key={k} className="cartao-azul min-w-0"><CardHeader className="cartao-azul-cabecalho"><CardTitle>{t}</CardTitle></CardHeader>
          <CardContent className="cartao-azul-corpo space-y-3">
            <div className="flex gap-2"><Input value={txt[k] || ""} placeholder="Novo nome" className="uppercase" onChange={(e) => setTxt({ ...txt, [k]: e.target.value.toUpperCase() })} onKeyDown={(e) => e.key === "Enter" && add(k)} />
              <Button size="icon" className="h-10 w-10 shrink-0" onClick={() => add(k)} aria-label={`Adicionar ${t}`}><Plus className="h-4 w-4" /></Button></div>
            {listas[k].length === 0 && <p className="text-sm text-muted-foreground">Nenhum item ainda.</p>}
            <ul className="space-y-1">{ordenarAlfabetico(listas[k]).map((o) => (
              <li key={o} className="flex items-center justify-between rounded border px-3 py-1.5 text-sm">{k === "veiculo" ? <PlacaVeiculo texto={o} /> : k === "motorista" ? <Motorista nome={o} /> : k === "ajudante" ? <Ajudante nome={o} /> : <span>{o}</span>}
                <Button variant="ghost" size="icon" onClick={() => onChange({ ...listas, [k]: listas[k].filter((x) => x !== o) })} aria-label={`Remover ${o}`}><Trash2 className="h-4 w-4" /></Button></li>))}</ul>
          </CardContent></Card>
      ))}
    </div>
  );
}

