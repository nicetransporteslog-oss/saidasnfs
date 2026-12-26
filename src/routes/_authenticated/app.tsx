import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { carregarViagens, gravarViagem, apagarViagem, carregarListasNuvem, gravarListas, carregarCatalogoNuvem, gravarCatalogoNuvem, meuPapel, unificarNomesNuvem, carregarDiretorioNuvem, gravarDiretorioNuvem } from "@/lib/viagens-db";
import { lazy, Suspense, Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BrushCleaning, Check, Pencil, Save, X, Share2, LogOut, UserCog, UserRound, Users, Plus, Trash2, LayoutDashboard, ClipboardList, Contact, Route as RouteIcon, Scale, Printer, Sun, Moon, ListChecks, ScrollText, Search, CloudUpload, LoaderCircle, ScanLine, Kanban, CalendarDays, ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronsLeft, ChevronsRight, Map as MapIcon, MessagesSquare, FileBadge, Bell, Truck, Menu } from "lucide-react";
import { toast } from "sonner";
import { normalizarOrdemMenu, ORDEM_MENU } from "@/lib/menu-ordem";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { registrarLog } from "@/lib/logs";
import { ACEITA_PLANILHA, baixarCsv, baixarXlsx, lerPlanilha } from "@/lib/planilha";
import { CABECALHO_BACKUP, linhaBackup } from "@/lib/backup-planilha";
import { fmtMes, mesDeRotulo } from "@/lib/datas";
import { emailParaUsuario } from "@/lib/usuario";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CampoData, ListaSuspensa, LocalPicker, Upload } from "@/components/campos";
import { BotaoLimpar } from "@/components/BotaoLimpar";
import AvisoRodizio from "@/components/AvisoRodizio";
import type { EmitenteCertificado } from "@/lib/certificados";
import { unirCatalogos } from "@/lib/catalogo";
import { carregarEnderecosLocais, descricaoLocal, fantasiaLocal, indexarEnderecos, salvarEnderecosLocais, semearEnderecosPlanilha, type EnderecoEntrega } from "@/lib/enderecos";
import { carregarDiretorio, salvarDiretorio, normalizarDiretorio, type DiretorioDados } from "@/lib/diretorio";
import { Ajudante, LocalEntrega, Motorista, PlacaVeiculo } from "@/components/Identificacao";
import type { ResultadoLeitura } from "@/components/LeitorDanfe";
import { adicionarCodigo } from "@/lib/codigos-barras";
import { chaveResumida, correspondeRazaoSocial, mapearDanfeParaNota, primeirasPalavras, soDigitos } from "@/lib/danfe";
import { pesoPorProduto, atualizarViagens, pesoPorCaminhao, pesoViagem, diferencaViagem, kgComSinal, pesoLiquido, TIPOS, concluidas, nfsValidas, contaNf, normalizarLista, kg, listasPadrao, comPadroes, formatarPlaca, ordenarAlfabetico, situacoesNota, aplicarSituacoesNota, semNumeroNF, type Listas, type Viagem, type NF, type Abastecimento, type CodigoBarras, type TipoDocumento } from "@/lib/viagens";

/** Módulos pesados carregados sob demanda: gráficos, fichas e logs não travam o primeiro render. */
const DashboardExpedicao = lazy(() => import("@/components/DashboardExpedicao"));
const CadastroPerguntas = lazy(() => import("@/components/CadastroPerguntas"));
const Certificados = lazy(() => import("@/components/Certificados"));
const FichaViagem = lazy(() => import("@/components/FichaViagem").then((m) => ({ default: m.FichaViagem })));
const Enderecos = lazy(() => import("@/components/Enderecos"));
import Roteirizacao from "@/components/Roteirizacao";
const Diretorio = lazy(() => import("@/components/Diretorio"));
const LeitorDanfe = lazy(() => import("@/components/LeitorDanfe").then((m) => ({ default: m.LeitorDanfe })));
const VeiculosAgora = lazy(() => import("@/components/VeiculosAgora"));
const Logs = lazy(() => import("@/components/Logs").then((m) => ({ default: m.Logs })));
const Carregando = () => <div className="py-10 text-center text-sm text-muted-foreground" aria-live="polite">Carregando...</div>;

/** Abastecimentos já conferidos no Cadastro: ficam fora do card do painel até que novos sejam incluídos. */
const CHAVE_ABASTECIMENTOS_LIMPOS = "nc-abastecimentos-limpos-v2";
const carregarAbastecimentosLimpos = (): string[] => {
  try { localStorage.removeItem("nc-abastecimentos-limpos"); } catch { /* sem armazenamento local */ }
  try { return JSON.parse(localStorage.getItem(CHAVE_ABASTECIMENTOS_LIMPOS) ?? "[]") as string[]; }
  catch { return []; }
};

/** Último cadastro salvo, mantido em evidência no topo da aba Registros. */
const CHAVE_ULTIMO_CADASTRO = "nc-ultimo-cadastro";
const carregarUltimoCadastro = (): string => {
  try { return localStorage.getItem(CHAVE_ULTIMO_CADASTRO) ?? ""; }
  catch { return ""; }
};

/**
 * A unificação de nomes percorre todos os motoristas e locais com comparação
 * aproximada; é útil, mas pesada. Guardamos a data da última execução para não
 * atrasar o carregamento dos KPIs a cada visita.
 */
const CHAVE_UNIFICACAO_NOMES = "nc-unificacao-nomes-em";
const INTERVALO_UNIFICACAO_MS = 24 * 60 * 60 * 1000;
const precisaUnificarNomes = (): boolean => {
  try {
    const ultimo = Number(localStorage.getItem(CHAVE_UNIFICACAO_NOMES) ?? "0");
    return !ultimo || Date.now() - ultimo > INTERVALO_UNIFICACAO_MS;
  } catch { return true; }
};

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
const dinheiro = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ROTULOS_LISTAS: Record<keyof Listas, string> = {
  veiculo: "Veículos", motorista: "Motoristas", ajudante: "Ajudantes", produto: "Produtos",
  local: "Locais", localViagem: "Locais de Viagens", faturadaPor: "Faturada por", abastecimento: "Abastecimento",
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
/** O código lido pelo ZXing tem prioridade; a visão só entra quando não há leitura local. */
const codigoBarrasDaLeitura = (resultado: ResultadoLeitura) => soDigitos(resultado.codigo) || soDigitos(resultado.dados.codigoBarras.valor);
const itemCodigoBarras = (resultado: ResultadoLeitura, nf: string, origem: string): CodigoBarras | null => {
  const codigo = codigoBarrasDaLeitura(resultado);
  if (!codigo || !resultado.recorte) return null;
  return { id: crypto.randomUUID(), codigo, imagem: resultado.recorte, criadoEm: new Date().toISOString(), nf: soDigitos(nf), origem };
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
          {campo("Diferença", <span className={diferenca >= 0 ? "text-primary" : "text-red-500"}>{kgComSinal(diferenca)}</span>)}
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
  /** Uma leitura de orçamento troca o rótulo da aba de Notas para Orçamentos. */
  const [modoOrcamentoAtivo, setModoOrcamentoAtivo] = useState(false);
  const [indicadorPronto, setIndicadorPronto] = useState(false);
  const [ordemMenu, setOrdemMenu] = useState(ORDEM_MENU);
  useEffect(() => {
    try { setOrdemMenu(normalizarOrdemMenu(JSON.parse(localStorage.getItem("nc-ordem-menu-v4") ?? "null"))); }
    catch { /* Usa a ordem padrão quando o armazenamento não está disponível. */ }
  }, []);
  const navTabsRef = useRef<HTMLDivElement>(null);
  const primeiraMedicaoNav = useRef(true);
  const [editando, setEditando] = useState<Viagem | null>(null);
  const [listas, setListas] = useState<Listas>(listasPadrao);
  const [enderecos, setEnderecos] = useState<EnderecoEntrega[]>(carregarEnderecosLocais);
  const [emitentes, setEmitentes] = useState<Record<string, EmitenteCertificado>>({});
  /** Só grava o catálogo na nuvem depois que a leitura inicial terminou, para não sobrescrever dados. */
  const [catalogoPronto, setCatalogoPronto] = useState(false);
  const [diretorio, setDiretorio] = useState<DiretorioDados>(carregarDiretorio);
  const listasRef = useRef(listas);
  const [admin, setAdmin] = useState(false);
  const [semAcesso, setSemAcesso] = useState(false);
  const [usuario, setUsuario] = useState("");
  const [menuCelularAberto, setMenuCelularAberto] = useState(false);
  const [menuRecolhido, setMenuRecolhido] = useState(() => localStorage.getItem("nc-menu-recolhido") === "1");
  const [modoClaro, setModoClaro] = useState(() => localStorage.getItem("nc-tema") !== "escuro");
  const [abastecimentosLimpos, setAbastecimentosLimpos] = useState<string[]>(carregarAbastecimentosLimpos);
  const [ultimoCadastroId, setUltimoCadastroId] = useState<string>(carregarUltimoCadastro);
  const [backupEmAndamento, setBackupEmAndamento] = useState(false);
  const nav = useNavigate(); const qc = useQueryClient();
  const erro = (e: unknown) => toast.error("Não foi possível salvar: " + (e instanceof Error ? e.message : "erro"));
  /** Recarrega registros, listas e o catálogo de endereços ao trocar de aba ou ao voltar para a janela. */
  const recarregarDados = () => {
    carregarViagens().then((lista) => setVs(lista.map((v) => ({ ...v, nfs: v.nfs.map((n) => ({ ...n, id: n.id ?? crypto.randomUUID() })) })))).catch(() => {});
    carregarListasNuvem().then(async (l) => {
      const local = carregarEnderecosLocais();
      let base = { enderecos: local, emitentes: {} as Record<string, EmitenteCertificado> };
      try {
        const catalogo = await carregarCatalogoNuvem();
        base = unirCatalogos(catalogo, { enderecos: local, emitentes: {} });
      } catch {
        /* sem catálogo na nuvem: segue com o espelho local */
      }
      const seed = semearEnderecosPlanilha(l.local, base.enderecos);
      const listasComSeed = seed.adicionados ? comPadroes({ ...l, local: seed.locais }) : l;
      listasRef.current = listasComSeed;
      setListas(listasComSeed);
      setEnderecos(seed.enderecos);
      setEmitentes(base.emitentes);
      setCatalogoPronto(true);
      if (seed.adicionados) await gravarListas(listasComSeed).catch(() => {});
    }).catch(() => { /* mantém o que já está na tela */ });
  };
  useEffect(() => {
    meuPapel().then((p) => { setAdmin(p === "admin"); setSemAcesso(p === null); });
    supabase.auth.getSession().then(({ data }) => setUsuario(emailParaUsuario(data.session?.user.email ?? "")));
    /** Primeiro carrega os dados e libera os KPIs; a unificação de nomes vem depois. */
    recarregarDados();
    const unificarEmSegundoPlano = () => {
      if (!precisaUnificarNomes()) return;
      // Marca a tentativa ANTES de rodar: se o aparelho fechar no meio, não
      // repete o trabalho pesado em toda abertura (congelava o celular).
      try { localStorage.setItem(CHAVE_UNIFICACAO_NOMES, String(Date.now())); } catch { /* sem armazenamento local */ }
      void unificarNomesNuvem()
        .then((resultado) => {
          if (resultado.viagens || resultado.listas) recarregarDados();
        })
        .catch(() => { /* mantém o que já foi carregado */ });
    };
    // Só em tempo ocioso e bem depois da abertura, para não travar o toque.
    let tarefaOciosa = 0;
    const agendarUnificacao = () => {
      if (typeof window.requestIdleCallback === "function") {
        tarefaOciosa = window.requestIdleCallback(unificarEmSegundoPlano, { timeout: 10_000 });
      } else {
        tarefaOciosa = window.setTimeout(unificarEmSegundoPlano, 5_000);
      }
    };
    const esperaUnificacao = window.setTimeout(agendarUnificacao, 5_000);
    let ultimoFoco = Date.now();
    const aoFocar = () => {
      const agora = Date.now();
      if (agora - ultimoFoco < 20_000) return;
      ultimoFoco = agora;
      recarregarDados();
    };
    window.addEventListener("focus", aoFocar);
    return () => {
      window.removeEventListener("focus", aoFocar);
      window.clearTimeout(esperaUnificacao);
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(tarefaOciosa);
      else window.clearTimeout(tarefaOciosa);
    };
  }, []);
  useEffect(() => { listasRef.current = listas; }, [listas]);
  useEffect(() => {
    if (!catalogoPronto) return;
    salvarEnderecosLocais(enderecos);
    void gravarCatalogoNuvem({ enderecos, emitentes }).catch(() => { /* mantém o catálogo local */ });
  }, [enderecos, emitentes, catalogoPronto]);
  useEffect(() => { salvarDiretorio(diretorio); }, [diretorio]);
  useEffect(() => {
    let ativo = true;
    carregarDiretorioNuvem()
      .then((dados) => { if (ativo && dados) setDiretorio(normalizarDiretorio(dados)); })
      .catch(() => { /* mantém o diretório local */ });
    return () => { ativo = false; };
  }, []);
  const mudarDiretorio = (dados: DiretorioDados) => {
    setDiretorio(dados);
    void gravarDiretorioNuvem(dados).catch(() => { /* salvo localmente; tenta de novo na próxima alteração */ });
  };
  useEffect(() => {
    try { localStorage.setItem("nc-menu-recolhido", menuRecolhido ? "1" : "0"); } catch { /* sem armazenamento local */ }
  }, [menuRecolhido]);
  useEffect(() => {
    document.documentElement.classList.toggle("tema-claro", modoClaro);
    // Mantém o seletor `dark:` do Tailwind sincronizado: sem esta classe, textos
    // com variantes escuras (como os selos do Kanban) ficam com contraste baixo.
    document.documentElement.classList.toggle("dark", !modoClaro);
    localStorage.setItem("nc-tema", modoClaro ? "claro" : "escuro");
  }, [modoClaro]);
  /** Mede a aba ativa para deslizar a pílula; em layout/recarga ela salta sem animar. */
  useEffect(() => {
    const lista = navTabsRef.current;
    if (!lista) return;
    const mover = (animar: boolean) => {
      const ativo = lista.querySelector<HTMLElement>("[role='tab'][data-state='active']");
      if (!ativo) return;
      lista.style.setProperty("--tab-x", `${ativo.offsetLeft}px`);
      lista.style.setProperty("--tab-w", `${ativo.offsetWidth}px`);
      lista.style.setProperty("--tab-y", `${ativo.offsetTop}px`);
      lista.style.setProperty("--tab-h", `${ativo.offsetHeight}px`);
      if (!animar) {
        lista.classList.add("app-nav-sem-transicao");
        void lista.offsetWidth;
        requestAnimationFrame(() => lista.classList.remove("app-nav-sem-transicao"));
      }
    };
    mover(!primeiraMedicaoNav.current);
    primeiraMedicaoNav.current = false;
    setIndicadorPronto(true);
    const observer = new ResizeObserver(() => mover(false));
    observer.observe(lista);
    return () => observer.disconnect();
  }, [tab, modoOrcamentoAtivo, ordemMenu, menuRecolhido]);
  const aplicarListas = (l0: Listas, registrar = true) => {
    const l = comPadroes(l0);
    const antes = listasRef.current;
    if (registrar) {
      const entradas: string[] = [];
      const saidas: string[] = [];
      for (const chave of Object.keys(l) as (keyof Listas)[]) {
        const ant = new Set(antes[chave] ?? []);
        const dep = new Set(l[chave] ?? []);
        const adicionados = [...dep].filter((x) => !ant.has(x));
        const removidos = [...ant].filter((x) => !dep.has(x));
        if (adicionados.length) entradas.push(`${ROTULOS_LISTAS[chave]}: ${adicionados.join(", ")}`);
        if (removidos.length) saidas.push(`${ROTULOS_LISTAS[chave]}: ${removidos.join(", ")}`);
      }
      if (entradas.length) void registrarLog("Adicionou às listas", entradas.join(" | "));
      if (saidas.length) void registrarLog("Removeu das listas", saidas.join(" | "), "EXCLUSAO");
    }
    listasRef.current = l;
    setListas(l);
    gravarListas(l).catch(erro);
  };
  const mudarListas = (l0: Listas) => aplicarListas(l0);
  /** Aprende o nome/endereço digitado para o logo e mantém na nuvem. */
  const vincularEmitente = (logoId: string, emitente: EmitenteCertificado) =>
    setEmitentes((anteriores) => ({ ...anteriores, [logoId]: emitente }));
  /** Edição rápida da rota: atualiza o catálogo de endereços e a lista de locais. */
  const salvarEnderecoRota = (endereco: EnderecoEntrega) => {
    setEnderecos((anteriores) =>
      anteriores.some((item) => item.id === endereco.id)
        ? anteriores.map((item) => (item.id === endereco.id ? endereco : item))
        : [...anteriores, endereco]);
    adicionarNaLista("local", endereco.local);
  };
  /** Mescla itens vindos de cadastros/registros sem gerar log de "edição manual". */
  const mesclarListas = (parciais: Partial<Listas>) =>
    aplicarListas(comPadroes({ ...listasRef.current, ...parciais }), false);
  /** Adiciona um item novo a uma lista mestra, já no padrão caixa alta / placa formatada. */
  const adicionarNaLista = (chave: keyof Listas, valor: string) => {
    const v = (valor || "").trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");
    if (!v) return;
    const final = chave === "veiculo" ? formatarPlaca(v) : v;
    const chaveComparacao = (texto: string) =>
      texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const alvo = chaveComparacao(final);
    if ((listasRef.current[chave] ?? []).some((x) => chaveComparacao(x) === alvo)) return;
    mesclarListas({ [chave]: [...(listasRef.current[chave] ?? []), final] } as Partial<Listas>);
  };
  /** Toda viagem salva (criação ou edição) alimenta as listas usadas nas pesquisas. */
  const sincronizarListasComViagem = (v: Viagem) => {
    const juntar = (chave: keyof Listas, valores: string[]) => [
      ...(listasRef.current[chave] ?? []),
      ...valores.map((x) => String(x ?? "").trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR")).filter(Boolean),
    ];
    mesclarListas({
      veiculo: juntar("veiculo", v.veiculo ? [formatarPlaca(v.veiculo)] : []),
      motorista: juntar("motorista", [v.motorista]),
      ajudante: juntar("ajudante", [v.ajudante]),
      produto: juntar("produto", [v.produto]),
      local: juntar("local", v.nfs.flatMap((n) => String(n.local || n.cliente || "").split(/\s*(?:\+|\/)\s*/))),
      faturadaPor: juntar("faturadaPor", v.nfs.map((n) => String(n.faturadaPor ?? ""))),
      abastecimento: juntar("abastecimento", [String(v.localAbastecimento ?? "")]),
      formaPagamento: juntar("formaPagamento", [String(v.formaPagamento ?? "")]),
    });
  };
  /** Ignores registros antigos da aba de programação, que foi removida. */
  const viagens = useMemo(() => vs.filter((v) => !v.ehProgramacao), [vs]);
  /** Grava o resultado da leitura na nota e guarda o recorte junto da viagem. */
  const atualizarOcrNota = async (v: Viagem, n: NF, resultado: ResultadoLeitura) => {
    const codigo = codigoBarrasDaLeitura(resultado);
    if (resultado.tipoDocumento === "ORÇAMENTO" && !codigo) {
      toast.info("Orçamento sem código de barras. Abra o Cadastro para salvar os campos lidos.");
      return;
    }
    setModoOrcamentoAtivo(resultado.tipoDocumento === "ORÇAMENTO");
    const agora = new Date().toISOString();
    let codigos = v.codigosBarras ?? [];
    const item = itemCodigoBarras(resultado, n.nf, "Notas");
    if (item) codigos = adicionarCodigo(codigos, item);
    const nova: Viagem = {
      ...v,
      codigosBarras: codigos,
      nfs: v.nfs.map((x) => (x === n ? {
        ...x,
        tipoDocumento: resultado.tipoDocumento,
        ocr: { status: codigo ? "lido" : "sem-codigo", codigo, imagem: resultado.recorte, atualizadoEm: agora },
      } : x)),
    };
    try {
      await gravarViagem(nova);
      setVs((p) => atualizarViagens(p, nova));
      void registrarLog("Leu código da DANFE", `NF ${n.nf || "—"} · ${codigo ? chaveResumida(codigo) : "sem código"}`);
    } catch (e) { erro(e); }
  };
  /** Ao salvar no Cadastro, esvazia o card de combustível: os abastecimentos atuais viram "conferidos". */
  const limparCardAbastecimento = (salva: Viagem, anterior?: Viagem | null) => {
    const chaves = new Set<string>();
    for (const v of [anterior, salva]) {
      if (!v) continue;
      if (v.abastecimentos?.length) v.abastecimentos.forEach((a, i) => chaves.add(`${v.id}|${a.id ?? i}`));
      else if (Number(v.litrosCombustivel) || Number(v.valorAbastecido)) chaves.add(`${v.id}|legado`);
    }
    if (!chaves.size) return;
    setAbastecimentosLimpos((anteriores) => {
      const novo = [...new Set([...anteriores, ...chaves])];
      try { localStorage.setItem(CHAVE_ABASTECIMENTOS_LIMPOS, JSON.stringify(novo)); } catch { /* sem armazenamento local */ }
      return novo;
    });
  };
  const adicionarSituacao = (s: string) => adicionarNaLista("situacao", s);
  const alterarSituacao = async (v: Viagem, n: NF, sit: string[]) => {
    const nova: Viagem = { ...v, nfs: v.nfs.map((x) => (x.id === n.id ? aplicarSituacoesNota(x, sit) : x)) };
    try {
      await gravarViagem(nova); setVs((p) => atualizarViagens(p, nova));
      void registrarLog("Alterou situação da nota", `NF ${n.nf || "—"} · ${v.veiculo || "—"} · ${sit.join(" / ") || "sem situação"}`);
    }
    catch (e) { erro(e); }
  };
  const sair = async () => { await registrarLog("Saiu do sistema", "", "ACESSO"); await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); nav({ to: "/auth", replace: true }); };
  const enviarBackup = async () => {
    setBackupEmAndamento(true);
    try {
      const linhas = vs.map((v) => linhaBackup({ id: v.id, criado_em: v.data, dados: v }));
      const hoje = new Date().toISOString().slice(0, 10);
      await baixarXlsx(`backup-planilha-saidas-${hoje}.xlsx`, [...CABECALHO_BACKUP], linhas);
      baixarCsv(`backup-planilha-saidas-${hoje}.csv`, [...CABECALHO_BACKUP], linhas);
      toast.success(`Backup da planilha baixado: ${vs.length} viagem(ns) em XLSX e CSV.`);
    } catch (e) {
      toast.error("Não foi possível gerar o backup: " + (e instanceof Error ? e.message : "erro desconhecido"));
    } finally {
      setBackupEmAndamento(false);
    }
  };
  if (semAcesso) return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-center"><p>Seu acesso ao app foi desativado. Fale com o administrador.</p><Button onClick={sair}>Sair</Button></div>;

  /** Aba do menu: botão no rodapé no celular e linha alinhada na sidebar no desktop. */
  const classeAba = "h-11 w-full flex-row items-center justify-start gap-2 px-3 text-left text-sm font-bold border-2 border-transparent text-white md:h-8 md:shrink-0 md:flex-row md:items-center md:justify-start md:gap-2 md:whitespace-nowrap md:rounded-lg md:px-2.5 md:text-[14px] md:font-bold md:text-[#3f4254] data-[state=active]:border-[#9cc9ff] data-[state=active]:bg-[#e8f1fb] data-[state=active]:text-[#002e5f]";
  const abasMenu = [
    { valor: "dash", rotulo: "Painel", Icone: LayoutDashboard },
    { valor: "novo", rotulo: "Cadastro", Icone: Plus },
    { valor: "perguntas", rotulo: "Por perguntas", Icone: MessagesSquare },
    { valor: "lista", rotulo: "Registros", Icone: ClipboardList },
    { valor: "roteirizacao", rotulo: "Roteirização", Icone: RouteIcon },
    { valor: "veiculos-agora", rotulo: "Veículos agora", Icone: Truck },
    { valor: "diretorio", rotulo: "Informações", Icone: Contact },
    { valor: "certificados", rotulo: "Certificados", Icone: FileBadge },
    { valor: "logs", rotulo: "Logs", Icone: ScrollText },
    { valor: "listas", rotulo: "Listas", Icone: Users },
    { valor: "enderecos", rotulo: "Endereços", Icone: MapIcon },
  ];

  return (
    <div className="app-casca min-h-screen bg-background pb-6 md:h-[100dvh] md:min-h-0 md:overflow-hidden md:pb-0">
      <header className="sticky top-0 z-30 bg-transparent md:hidden" style={{background:"transparent",boxShadow:"none",backdropFilter:"none"}}>
        <div className="app-topo mx-auto flex w-full max-w-[1920px] items-center gap-3 px-3 py-2.5 sm:px-5 sm:py-3 lg:px-8">
          <Button type="button" size="icon" variant="ghost" onClick={() => setMenuCelularAberto(true)} aria-label="Abrir menu" aria-expanded={menuCelularAberto} className="h-10 w-10 shrink-0"><Menu className="h-6 w-6" /></Button>
          <div className="flex shrink-0 items-center gap-2" title="HERA METAIS">
            <img
              src="/logo-hera.png"
              alt="HERA METAIS"
              className="h-7 w-auto max-w-[76px] object-contain" style={{border:"none",background:"transparent",boxShadow:"none"}}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-normal uppercase leading-none tracking-wide sm:text-2xl" style={{fontWeight:400,color:"#000",textShadow:"none"}}>NC Service</h1>
            <p className="truncate text-[11px] leading-tight opacity-70 sm:text-xs">Transportes · Controle de cargas</p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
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
      <Tabs value={tab} onValueChange={(t) => { setMenuCelularAberto(false); setTab(t); if (t !== "novo") setEditando(null); }} className="mx-auto w-full max-w-[1920px] px-3 pt-4 sm:px-5 lg:px-8 md:flex md:h-full md:min-h-0 md:flex-col md:overflow-hidden md:pb-4">
        <div className="flex w-full flex-col items-stretch gap-4 md:h-full md:min-h-0 md:flex-row lg:gap-6">
          {menuCelularAberto && <button type="button" aria-label="Fechar menu" onClick={() => setMenuCelularAberto(false)} className="fixed inset-0 z-40 bg-black/50 md:hidden" />}
          <aside className={`menu-celular fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] md:static md:z-auto md:w-full md:max-w-none md:shrink-0 ${menuCelularAberto ? "menu-celular-aberto" : ""} ${menuRecolhido ? "md:w-[5.5rem]" : "md:w-56 lg:w-60"}`}>
            <div className="barra-lateral-card flex h-full min-h-0 flex-col gap-2 overflow-hidden p-3 md:flex md:h-full md:min-h-0 md:flex-col md:gap-2 md:overflow-hidden md:p-3">
              <div className={`hidden ${menuRecolhido ? "md:flex flex-col items-center gap-2" : "md:flex items-center gap-1 py-2"}`} title="HERA METAIS">
                {!menuRecolhido && (
                  <div className="min-w-0 flex-1 text-center">
                    <p className="font-display text-xl font-bold uppercase leading-none text-neon-blue">NC Service</p>
                    <p className="mt-1 text-[10px] leading-tight text-muted-foreground">Transportes · Cargas</p>
                  </div>
                )}
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setMenuRecolhido(!menuRecolhido)}
                  title={menuRecolhido ? "Expandir menu" : "Recolher menu"}
                  aria-label={menuRecolhido ? "Expandir menu" : "Recolher menu"}
                  aria-expanded={!menuRecolhido}
                  className="h-8 w-8 shrink-0 rounded-full border border-border/70 bg-white text-[#002e5f] shadow-sm hover:bg-[#e8f1fb] hover:text-[#002e5f]"
                >
                  {menuRecolhido ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
                </Button>
              </div>

              <TabsList ref={navTabsRef} data-pronto={indicadorPronto ? "true" : "false"} className="app-nav flex min-h-0 w-full flex-1 flex-col items-stretch justify-start gap-1 overflow-y-auto rounded-xl p-1 md:static md:flex md:h-auto md:min-h-0 md:w-full md:flex-1 md:flex-col md:items-stretch md:justify-start md:gap-1 md:overflow-y-auto md:rounded-xl md:border-0 md:bg-transparent md:p-1 md:shadow-none">
                <span aria-hidden="true" className="app-nav-indicador" />
                {[...abasMenu].sort((a, b) => ordemMenu.indexOf(a.valor) - ordemMenu.indexOf(b.valor)).map(({ valor, rotulo, Icone }) => (
                  <TabsTrigger
                    key={valor}
                    value={valor}
                    title={rotulo}
                    className={`${classeAba} ${menuRecolhido ? "md:justify-center md:px-0" : ""}`}
                  >
                    <Icone className="h-4 w-4 shrink-0 md:h-[17px] md:w-[17px]" /><span className={`min-w-0 truncate ${menuRecolhido ? "md:hidden" : ""}`}>{rotulo}</span>
                  </TabsTrigger>
                ))}
              </TabsList>

              <div className="barra-lateral-rodape mt-auto block">
                {menuRecolhido ? (
                  <div className="flex flex-col items-center gap-1">
                    <Button size="icon" variant="ghost" onClick={() => setModoClaro((v) => !v)} title={modoClaro ? "Tema escuro" : "Tema claro"} aria-label={modoClaro ? "Ativar tema escuro" : "Ativar tema claro"} className="h-8 w-8 text-muted-foreground hover:text-foreground">
                      {modoClaro ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                    </Button>
                    {admin && <Button asChild size="icon" variant="ghost" title="Equipe" className="h-8 w-8 text-muted-foreground hover:text-foreground"><Link to="/equipe" aria-label="Equipe"><UserCog className="h-4 w-4" /></Link></Button>}
                    <Button size="icon" variant="ghost" onClick={sair} title="Encerrar sessão" aria-label="Encerrar sessão" className="h-8 w-8 text-muted-foreground hover:text-foreground"><LogOut className="h-4 w-4" /></Button>
                  </div>
                ) : (
                  <>
                    <div className="mt-1 flex flex-col gap-0.5">
                      <Button size="sm" variant="ghost" onClick={() => setModoClaro((v) => !v)} className="h-8 justify-start px-2 text-[12px] text-foreground hover:bg-muted hover:text-foreground">
                        {modoClaro ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                        {modoClaro ? "Tema escuro" : "Tema claro"}
                      </Button>
                      {admin && <Button asChild size="sm" variant="ghost" className="h-8 justify-start px-2 text-[12px] text-foreground hover:bg-muted hover:text-foreground"><Link to="/equipe"><UserCog className="h-4 w-4" />Equipe</Link></Button>}
                    </div>
                    <Button size="sm" onClick={sair} className="mt-1 h-9 w-full justify-center text-[12px]"><LogOut className="h-4 w-4" />Encerrar sessão</Button>
                  </>
                )}
              </div>
            </div>
          </aside>
          <div className="painel-principal min-w-0 flex-1 md:h-full md:min-h-0 md:overflow-y-auto md:pb-6 md:pr-1">
        <TabsContent value="dash"><AvisoRodizio /><Suspense fallback={<Carregando />}><Dashboard vs={viagens} listas={listas} motoristas={listas.motorista} locaisViagem={listas.localViagem} abastecimentosLimpos={abastecimentosLimpos} admin={admin} backupEmAndamento={backupEmAndamento} onBackup={enviarBackup} /></Suspense></TabsContent>
        <TabsContent value="novo"><Cadastro key={editando?.id ?? "nova"} listas={listas} enderecos={enderecos} inicial={editando} diasComCadastro={viagens.map((v) => v.data)} onCancel={() => { setEditando(null); setTab("lista"); }}
          onAdicionarLista={adicionarNaLista}
          onModoDocumento={(tipo) => setModoOrcamentoAtivo(tipo === "ORÇAMENTO")}
          onSave={async (v) => {
          try {
            await gravarViagem(v); setVs((p) => atualizarViagens(p, v)); sincronizarListasComViagem(v); limparCardAbastecimento(v, editando);
            setUltimoCadastroId(v.id);
            try { localStorage.setItem(CHAVE_ULTIMO_CADASTRO, v.id); } catch { /* sem armazenamento local */ }
            void registrarLog(editando ? "Editou viagem" : "Cadastrou viagem", editando ? descreverEdicao(editando, v) : detalhesViagem(v), editando ? "EDICAO" : "CRIACAO");
            toast.success(editando ? "Edição salva com sucesso" : "Viagem cadastrada com sucesso"); setTab("lista"); setEditando(null);
          }
          catch (e) { erro(e); throw e; }
        }} /></TabsContent>
        <TabsContent value="perguntas">
          <Suspense fallback={<Carregando />}>
            <CadastroPerguntas
              listas={listas}
              viagens={viagens}
              enderecos={enderecos}
              diasComCadastro={viagens.map((v) => v.data)}
              onAdicionarLista={adicionarNaLista}
              onVerRegistros={() => setTab("lista")}
              onSalvar={async (v) => {
                await gravarViagem(v);
                const confirma = await carregarViagens();
                if (!confirma.some((x) => x.id === v.id)) throw new Error("registro não encontrado após salvar");
                setVs(confirma.map((x) => ({ ...x, nfs: x.nfs.map((n) => ({ ...n, id: n.id ?? crypto.randomUUID() })) })));
                sincronizarListasComViagem(v);
                setUltimoCadastroId(v.id);
                try { localStorage.setItem(CHAVE_ULTIMO_CADASTRO, v.id); } catch { /* sem armazenamento local */ }
                void registrarLog("Cadastrou viagem por perguntas", detalhesViagem(v), "CRIACAO");
              }}
            />
          </Suspense>
        </TabsContent>
        <TabsContent value="lista">
          <Lista vs={viagens} listas={listas} onAdicionarLista={adicionarNaLista} diasComCadastro={viagens.map((v) => v.data)} ultimoId={ultimoCadastroId}
            onEdit={(v) => { setEditando(v); setTab("novo"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
            onImportar={async (importadas) => {
              for (const v of importadas) { await gravarViagem(v); setVs((p) => atualizarViagens(p, v)); }
              void registrarLog("Importou registros CSV/XLSX", `${importadas.length} viagem(ns)`, "CRIACAO");
              return importadas.length;
            }}
            onDel={(id) => {
            const alvo = viagens.find((v) => v.id === id);
            return apagarViagem(id).then(async () => {
              await registrarLog("Excluiu viagem", alvo ? detalhesViagem(alvo) : `ID ${id}`, "EXCLUSAO");
              setVs((p) => p.filter((x) => x.id !== id));
            }).catch(erro);
          }} />
        </TabsContent>
        <TabsContent value="listas"><GerenciarListas listas={listas} onChange={mudarListas} /></TabsContent>
        <TabsContent value="certificados">
          <Suspense fallback={<Carregando />}>
            <Certificados
              listas={listas}
              enderecos={enderecos}
              emitentes={emitentes}
              onAdicionarLocal={(valor) => adicionarNaLista("local", valor)}
              onAdicionarProduto={(valor) => adicionarNaLista("produto", valor)}
              onVincularEmitente={vincularEmitente}
            />
          </Suspense>
        </TabsContent>
        <TabsContent value="diretorio"><Suspense fallback={<Carregando />}><Diretorio dados={diretorio} setDados={mudarDiretorio} /></Suspense></TabsContent>
        <TabsContent value="enderecos"><Suspense fallback={<Carregando />}><Enderecos enderecos={enderecos} setEnderecos={setEnderecos} listas={listas} onAdicionarLocal={(valor) => adicionarNaLista("local", valor)} /></Suspense></TabsContent>
        <TabsContent value="roteirizacao"><Suspense fallback={<Carregando />}><Roteirizacao enderecos={enderecos} viagens={viagens} onSalvarEndereco={salvarEnderecoRota} onIrParaEnderecos={() => setTab("enderecos")} /></Suspense></TabsContent>
        <TabsContent value="veiculos-agora"><Suspense fallback={<Carregando />}><VeiculosAgora viagens={viagens} onIrRoteirizacao={() => setTab("roteirizacao")} /></Suspense></TabsContent>
        <TabsContent value="logs"><Suspense fallback={<Carregando />}><Logs ativo={tab === "logs"} /></Suspense></TabsContent>
          </div>
        </div>
      </Tabs>
    </div>
  );
}

function Dashboard({ vs, listas, motoristas, locaisViagem, abastecimentosLimpos, admin, backupEmAndamento, onBackup }: { vs: Viagem[]; listas: Listas; motoristas: string[]; locaisViagem: string[]; abastecimentosLimpos: string[]; admin: boolean; backupEmAndamento: boolean; onBackup: () => void }) {
  const processados = useMemo(() => new Set(abastecimentosLimpos), [abastecimentosLimpos]);
  const meses = useMemo(() => [...new Set(vs.map((v) => v.data.slice(0, 7)))].sort(), [vs]);
  const [mes, setMes] = useState("todos");
  const [cam, setCam] = useState("todos");
  const [produto, setProduto] = useState("todos");
  const [local, setLocal] = useState("todos");
  const [dia, setDia] = useState<string | null>(null);
  const [longa, setLonga] = useState("todas");
  const [motorista, setMotorista] = useState("todos");
  const conc = useMemo(() => concluidas(vs), [vs]);
  const produtos = useMemo(() => normalizarLista([...listas.produto, ...pesoPorProduto(conc).map((p) => p.produto)]), [listas.produto, conc]);
  const locais = useMemo(() => normalizarLista([...listas.local, ...conc.flatMap((v) => v.nfs.map((n) => n.local))]), [listas.local, conc]);
  const motoristasDisponiveis = useMemo(() => normalizarLista([...motoristas, ...conc.map((v) => v.motorista)]), [motoristas, conc]);
  const base = useMemo(() => conc.filter((v) => (mes === "todos" || v.data.startsWith(mes)) && (cam === "todos" || v.veiculo.toUpperCase().includes(cam.toUpperCase().trim())) && (produto === "todos" || (v.produto.trim().toUpperCase() || "SEM PRODUTO").includes(produto.toUpperCase().trim())) && (local === "todos" || v.nfs.some((n) => n.local.trim().toUpperCase() === local))
    && (longa === "todas" || (longa === "longas") === !!v.viagemLonga)
    && (motorista === "todos" || (v.motorista.trim().toUpperCase() || "SEM INFORMAÇÃO") === motorista)), [conc, mes, cam, produto, local, longa, motorista]);
  const dias = useMemo(() => [...new Set(base.map((v) => v.data))].sort().reverse(), [base]);
  const filtrado = useMemo(() => dia ? base.filter((v) => v.data === dia) : base, [base, dia]);
  const todosCam = useMemo(() => normalizarLista([...listas.veiculo, ...pesoPorCaminhao(conc).map((c) => formatarPlaca(c.veiculo))]), [listas.veiculo, conc]);

  return (
    <div className="space-y-4">
      <div className="filtros-vidro grid grid-cols-2 items-center gap-2.5 sm:flex sm:flex-wrap">
        <ListaSuspensa
          ariaLabel="Filtrar mês" placeholder="Todos os meses" rotuloBusca="Pesquisar mês..."
          valor={mes === "todos" ? "" : fmtMes(mes)} opcoes={meses.map(fmtMes)}
          aoMudar={(v) => { setMes(v ? mesDeRotulo(v) : "todos"); setDia(null); }}
          negrito
          className="vidro-azul h-10 min-w-[8.5rem] flex-1"
        />
        <ListaSuspensa
          ariaLabel="Filtrar caminhão" placeholder="Todos os caminhões" rotuloBusca="Pesquisar caminhão..."
          valor={cam === "todos" ? "" : cam} opcoes={todosCam}
          aoMudar={(v) => { setCam(v || "todos"); setDia(null); }}
          renderizar={(o) => <PlacaVeiculo texto={o} compacta />}
          negrito
          className="vidro-azul h-10 min-w-[8.5rem] flex-1"
        />
        <div className="min-w-[8.5rem] flex-1">
          <CampoData
            aria-label="Filtrar dia"
            placeholder="Todos os dias"
            value={dia ?? ""}
            onChange={(v) => {
              setDia(v || null);
              if (v && mes !== "todos" && !v.startsWith(mes)) setMes("todos");
            }}
            diasComCadastro={dias}
            className="vidro-azul h-10 border-2 text-sm font-bold placeholder:text-muted-foreground"
          />
        </div>
        <ListaSuspensa
          ariaLabel="Filtrar produto" placeholder="Todos os produtos" rotuloBusca="Pesquisar produto..."
          valor={produto === "todos" ? "" : produto} opcoes={produtos}
          aoMudar={(v) => { setProduto(v || "todos"); setDia(null); }}
          negrito
          className="vidro-azul h-10 min-w-[8.5rem] flex-1"
        />
        <ListaSuspensa
          ariaLabel="Filtrar local" placeholder="Todos os locais" rotuloBusca="Pesquisar local..."
          valor={local === "todos" ? "" : local} opcoes={locais}
          aoMudar={(v) => { setLocal(v || "todos"); setDia(null); }}
          negrito
          className="vidro-azul h-10 min-w-[8.5rem] flex-1"
        />
        <ListaSuspensa
          ariaLabel="Pesquisar motorista" placeholder="Todos os motoristas" rotuloBusca="Pesquisar motorista..."
          valor={motorista === "todos" ? "" : motorista} opcoes={motoristasDisponiveis}
          aoMudar={(v) => { setMotorista(v || "todos"); setDia(null); }}
          renderizar={(o) => <span className="inline-flex items-center gap-1"><UserRound className="h-3.5 w-3.5" />{o}</span>}
          negrito
          className="vidro-azul h-10 min-w-[8.5rem] flex-1"
        />
        <ListaSuspensa
          ariaLabel="Pesquisar viagens longas" placeholder="Todas as viagens" rotuloBusca="Pesquisar tipo de viagem..."
          valor={longa === "todas" ? "" : longa === "longas" ? "Viagens longas" : "Viagens curtas"}
          opcoes={["Viagens longas", "Viagens curtas"]}
          aoMudar={(v) => { setLonga(v === "Viagens longas" ? "longas" : v === "Viagens curtas" ? "curtas" : "todas"); setDia(null); }}
          renderizar={(o) => <span className="inline-flex items-center gap-1"><RouteIcon className="h-3.5 w-3.5" />{o}</span>}
          negrito
          className="vidro-azul h-10 min-w-[8.5rem] flex-1"
        />
        <BotaoLimpar
          tipo="pesquisa"
          className="vidro-azul col-span-2 h-10 w-full justify-center px-3 text-[clamp(10px,calc(0.6vw+7px),12px)] font-black uppercase sm:col-span-1 sm:w-auto sm:shrink-0"
          aoLimpar={() => { setMes("todos"); setCam("todos"); setProduto("todos"); setLocal("todos"); setDia(null); setLonga("todas"); setMotorista("todos"); }}
        />
        {admin && (
          <Button
            type="button"
            variant="outline"
            onClick={onBackup}
            disabled={backupEmAndamento}
            className="vidro-azul col-span-2 h-10 w-full gap-2 px-3 text-xs font-black uppercase sm:col-span-1 sm:w-64"
          >
            {backupEmAndamento ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
            {backupEmAndamento ? "Gerando backup..." : "Backup da planilha"}
          </Button>
        )}
        <p className="col-span-2 w-full text-xs text-muted-foreground sm:order-last">Todas as viagens. NFs reagendadas, canceladas e devolução não entram.</p>
      </div>

      <Suspense fallback={<Carregando />}><DashboardExpedicao viagens={filtrado} motoristasCadastrados={motoristas} locaisViagem={locaisViagem} abastecimentosProcessados={processados} /></Suspense>
    </div>
  );
}

const nfVazia = (): NF => ({ id: crypto.randomUUID(), nf: "", qtde: 0, peso: 0, cliente: "", local: "", tipo: "ENTREGA 1", conferida: false, concluida: false, parcial: false, tipoDocumento: "NOTA", faturadaPor: "", obs: "" });
/** Nova nota já com local de entrega e tipo da última nota adicionada. */
const notaComUltimos = (ultima?: NF): NF => ({ ...nfVazia(), local: ultima?.local || "", tipo: ultima?.tipo || "ENTREGA 1" });
/** Só descarta notas realmente vazias: qualquer dado preenchido deve ser salvo. */
const notaVazia = (n: NF) => !n.nf.trim() && !n.qtde && !n.peso && !n.cliente?.trim() && !n.local?.trim() && !n.faturadaPor?.trim() && !n.obs?.trim() && !n.assinada && !n.conferida && !n.concluida && !n.parcial;

const abastecimentoVazio = (): Abastecimento => ({ id: crypto.randomUUID(), litros: 0, valor: 0, km: 0, local: "", formaPagamento: "", comprovante: [] });
const abastecimentoPreenchido = (a: Abastecimento) => !!(Number(a.litros) || Number(a.valor) || Number(a.km) || a.local?.trim() || a.formaPagamento?.trim() || a.comprovante?.length);
/** Converte os campos antigos para a lista e sempre deixa um abastecimento em branco para preencher. */
const abastecimentosIniciais = (v?: Viagem | null): Abastecimento[] => {
  const salvos = (v?.abastecimentos ?? []).filter(abastecimentoPreenchido).map((a) => ({ ...a, id: a.id ?? crypto.randomUUID(), comprovante: [...(a.comprovante ?? [])] }));
  if (salvos.length) return [...salvos, abastecimentoVazio()];
  const legado: Abastecimento = {
    id: crypto.randomUUID(), litros: Number(v?.litrosCombustivel) || 0, valor: Number(v?.valorAbastecido) || 0,
    km: Number(v?.kmAbastecido) || 0, local: v?.localAbastecimento ?? "", formaPagamento: v?.formaPagamento ?? "", comprovante: [],
  };
  return abastecimentoPreenchido(legado) ? [legado, abastecimentoVazio()] : [abastecimentoVazio()];
};
/** Mantém os campos antigos em sincronia para KPIs, fichas e compartilhamento. */
const comAbastecimentos = (v: Viagem, itens: Abastecimento[]): Viagem => {
  const preenchidos = itens.filter(abastecimentoPreenchido);
  return {
    ...v, abastecimentos: preenchidos,
    litrosCombustivel: preenchidos.reduce((s, a) => s + (Number(a.litros) || 0), 0),
    valorAbastecido: preenchidos.reduce((s, a) => s + (Number(a.valor) || 0), 0),
    kmAbastecido: preenchidos.reduce((s, a) => s + (Number(a.km) || 0), 0),
    localAbastecimento: preenchidos.map((a) => a.local).filter(Boolean).join(" / "),
    formaPagamento: preenchidos.map((a) => a.formaPagamento).filter(Boolean).join(" / "),
  };
};

function Cadastro({ onSave, listas, enderecos, inicial, onCancel, onAdicionarLista, onModoDocumento, diasComCadastro }: { onSave: (v: Viagem) => Promise<void>; listas: Listas; enderecos: EnderecoEntrega[]; inicial: Viagem | null; onCancel: () => void; onAdicionarLista: (chave: keyof Listas, valor: string) => void; onModoDocumento: (tipo: TipoDocumento) => void; diasComCadastro: string[] }) {
  const hoje = new Date().toISOString().slice(0, 10);
  const vazio = (ultima?: NF): Omit<Viagem, "id"> => ({ data: hoje, produto: "PERFIL", veiculo: "", motorista: "", ajudante: "", paletes: 0, perfil: "", entrada: 0, saida: 0, celular: false, cartao: false, rastreado: false, viagemLonga: false, nfs: [notaComUltimos(ultima)], fotosCarga: [], romaneio: [], cte: [], mdfE: [], litrosCombustivel: 0, valorAbastecido: 0, kmAbastecido: 0, localAbastecimento: "", formaPagamento: "", pesoEstabelecido: 0, qtdeEstabelecida: 0, abastecimentos: [abastecimentoVazio()] });
  const [f, setF] = useState<Omit<Viagem, "id">>(() => {
    const ultimaInicial = inicial?.nfs[inicial.nfs.length - 1];
    return inicial
      ? { ...inicial, nfs: [...inicial.nfs.map((n) => ({ ...n, id: n.id ?? crypto.randomUUID() })), notaComUltimos(ultimaInicial)], abastecimentos: abastecimentosIniciais(inicial) }
      : vazio(ultimaInicial);
  });
  const [salvando, setSalvando] = useState(false);
  const [leitorAberto, setLeitorAberto] = useState(false);
  const notasRef = useRef<HTMLDivElement>(null);
  const notaFormRef = useRef<HTMLDivElement>(null);
  const indiceEnderecos = useMemo(() => indexarEnderecos(enderecos), [enderecos]);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const setNf = (i: number, k: keyof NF, v: string | number | boolean) => {
    setF((p) => ({ ...p, nfs: p.nfs.map((n, j) => (j === i ? { ...n, [k]: v } : n)) }));
    if (k === "tipoDocumento" && (v === "NOTA" || v === "ORÇAMENTO")) onModoDocumento(v);
  };
  /** Garante que todo valor novo digitado nas suspensas entre na lista mestra e apareça na próxima vez. */
  const adicionarNaLista = (chave: keyof Listas) => (valor: string) => {
    const v = (valor || "").trim();
    if (!v || listas[chave].some((x) => x.toLocaleUpperCase("pt-BR") === v.toLocaleUpperCase("pt-BR"))) return;
    onAdicionarLista(chave, chave === "veiculo" ? formatarPlaca(v) : v.toUpperCase());
  };
  /** Acrescenta a nova nota sempre no fim, sem alterar os dados já digitados na nota atual. */
  const adicionarNota = () => {
    setF((p) => ({ ...p, nfs: [...p.nfs, notaComUltimos(p.nfs[p.nfs.length - 2])] }));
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
  /** Abastecimento segue o mesmo modelo das notas: itens adicionados + um item em preenchimento. */
  const abastFormRef = useRef<HTMLDivElement>(null);
  const indiceAbast = (f.abastecimentos?.length ?? 1) - 1;
  const abastAtual = f.abastecimentos?.[indiceAbast] ?? abastecimentoVazio();
  const abastAdicionados = (f.abastecimentos ?? []).slice(0, indiceAbast);
  const setAbast = (i: number, patch: Partial<Abastecimento>) => setF((p) => {
    const lista = p.abastecimentos?.length ? p.abastecimentos : [abastecimentoVazio()];
    return { ...p, abastecimentos: lista.map((a, j) => (j === i ? { ...a, ...patch } : a)) };
  });
  const adicionarAbastecimento = () => {
    setF((p) => ({ ...p, abastecimentos: [...(p.abastecimentos?.length ? p.abastecimentos : [abastecimentoVazio()]), abastecimentoVazio()] }));
    toast.success("Abastecimento adicionado com sucesso");
    requestAnimationFrame(() => abastFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const limparAbastecimentoAtual = () => {
    setF((p) => {
      const lista = p.abastecimentos?.length ? p.abastecimentos : [abastecimentoVazio()];
      const i = lista.length - 1;
      return { ...p, abastecimentos: lista.map((a, j) => (j === i ? abastecimentoVazio() : a)) };
    });
    toast.success("Dados do abastecimento limpos");
  };
  const removerAbastecimento = (i: number) => setF((p) => ({ ...p, abastecimentos: (p.abastecimentos ?? []).filter((_, j) => j !== i) }));
  const peso = f.nfs.filter(contaNf).reduce((s, n) => s + (Number(n.peso) || 0), 0);
  const qtdTotal = f.nfs.filter(contaNf).reduce((s, n) => s + (Number(n.qtde) || 0), 0);
  const pesoEst = Number(f.pesoEstabelecido) || 0;
  const qtdeEst = Number(f.qtdeEstabelecida) || 0;
  const saldoPeso = peso - pesoEst;
  const saldoQtde = qtdTotal - qtdeEst;
  const fmt = (n: number) => Number(n).toLocaleString("pt-BR");
  const fmtComSinal = (n: number) => (n === 0 ? "" : n > 0 ? "+" + fmt(n) : fmt(n));
  const kgSaldo = (n: number) => (n === 0 ? "" : `${n > 0 ? "+" : ""}${kg(n)}`);
  const suspensa = (label: string, k: "veiculo" | "motorista" | "ajudante" | "produto") => (
    <div className="space-y-1"><Label className="flex h-5 items-center whitespace-nowrap">{label}</Label>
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
  /** Dropdown das listas mestres usado dentro de cada abastecimento. */
  const suspensaAbast = (label: string, chave: "abastecimento" | "formaPagamento", i: number, valor: string) => (
    <div className="space-y-1"><Label>{label}</Label>
      <ListaSuspensa
        ariaLabel={label} valor={valor} opcoes={listas[chave]} aoMudar={(v) => setAbast(i, chave === "abastecimento" ? { local: v } : { formaPagamento: v.toUpperCase() })}
        placeholder={listas[chave].length ? `Selecione ${label.toLowerCase()}` : "Adicione na aba Listas"}
        rotuloBusca={`Pesquisar ${label.toLowerCase()}...`} permitirNovo rotuloNovo={`Novo ${label.toLowerCase()}`}
        mensagemSucesso="Adicionado com sucesso" aoAdicionar={adicionarNaLista(chave)}
      />
    </div>
  );
  const salvarForm = async () => {
    if (!f.data || !f.veiculo) { toast.error("Informe data e veículo"); return; }
    setSalvando(true);
    try {
      /** O formulário "A ser adicionada" é só rascunho: só vira nota depois do botão Adicionar. */
      const v: Viagem = { ...f, id: inicial?.id ?? crypto.randomUUID(), nfs: f.nfs.slice(0, -1).filter((n) => !notaVazia(n)) };
      await onSave(comAbastecimentos(v, f.abastecimentos ?? []));
    }
    catch { /* Preserve form so the user can retry. */ }
    finally { setSalvando(false); }
  };
  /** Formulário reutilizado pela nota em edição (topo) e pelas notas já adicionadas (abaixo). */
  const indiceAtual = f.nfs.length - 1;
  const notaAtual = f.nfs[indiceAtual] ?? nfVazia();
  const adicionadas = f.nfs.slice(0, indiceAtual);
  const renderNota = (n: NF, i: number, atual = false) => (
    <div key={n.id ?? i} className={`grid grid-cols-1 items-end gap-3 rounded-lg border-2 p-3 shadow-sm sm:grid-cols-3 lg:grid-cols-6 ${atual ? "bg-card" : "nota-adicionada"}`}>
      <div className="col-span-1 flex h-10 flex-wrap items-center gap-2 sm:col-span-3 lg:col-span-6">
        <span className="text-xs font-black uppercase">Documento</span>
        <div className="inline-flex overflow-hidden rounded-md border-2">
          {(["NOTA", "ORÇAMENTO"] as const).map((d) => (
            <button key={d} type="button" aria-label={`Documento ${d === "NOTA" ? "nota" : "orçamento"} ${i + 1}`} onClick={() => setNf(i, "tipoDocumento", d)}
              className={`px-3 py-1 font-black uppercase transition ${(n.tipoDocumento ?? "NOTA") === d ? "cartao-selecionado text-sm" : "bg-card text-xs text-foreground hover:bg-muted"}`}>
              {d === "NOTA" ? "Nota" : "Orçamento"}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1"><Label htmlFor={`nf-${i}`}>{n.tipoDocumento === "ORÇAMENTO" ? "Orçamento" : "Nota fiscal"}</Label><Input id={`nf-${i}`} value={n.nf} onChange={(e) => setNf(i, "nf", e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`qtde-${i}`}>Quantidade</Label><Input id={`qtde-${i}`} type="number" inputMode="decimal" value={n.qtde || ""} onChange={(e) => setNf(i, "qtde", Number(e.target.value))} /></div>
      <div className="space-y-1"><Label htmlFor={`peso-${i}`}>Peso (kg)</Label><Input id={`peso-${i}`} type="number" inputMode="decimal" value={n.peso || ""} onChange={(e) => setNf(i, "peso", Number(e.target.value))} /></div>
      <div className="col-span-1 min-w-0 space-y-1 sm:col-span-2 lg:col-span-3">
        <Label>Local de entrega</Label>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><LocalPicker value={n.local} opcoes={listas.local} onChange={(v) => setNf(i, "local", v)} aoAdicionar={adicionarNaLista("local")}
            descricao={(local) => descricaoLocal(local, indiceEnderecos)} sinonimos={(local) => fantasiaLocal(local, indiceEnderecos)} /></div>
          {!!n.local && <Button type="button" size="icon" variant="ghost" className="h-10 w-10 shrink-0" title="Limpar local de entrega" aria-label={`Limpar local de entrega da nota ${i + 1}`}
            onClick={() => { setNf(i, "local", ""); toast.success("Local de entrega limpo"); }}><BrushCleaning className="h-4 w-4" /></Button>}
        </div>
      </div>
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
      <div className="col-span-1 flex min-h-10 flex-wrap items-center justify-between gap-2 sm:col-span-3 lg:col-span-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <label className="flex min-h-10 items-center gap-2 text-xs font-semibold">Conferida<Switch checked={n.conferida} onCheckedChange={(c) => setNf(i, "conferida", c)} /></label>
          <label className="flex min-h-10 items-center gap-2 text-xs font-semibold">Concluída<Switch checked={!!n.concluida} onCheckedChange={(c) => setNf(i, "concluida", c)} /></label>
          <label className="flex min-h-10 items-center gap-2 text-xs font-semibold">Parcial<Switch checked={!!n.parcial} onCheckedChange={(c) => setNf(i, "parcial", c)} /></label>
        </div>
        {atual
          ? <span className="text-xs font-semibold text-muted-foreground">Preencha e clique em Adicionar</span>
          : <Button size="icon" variant="outline" className="h-10 w-10 shrink-0" title="Remover nota" aria-label={`Remover nota ${i + 1}`} onClick={() => set("nfs", f.nfs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>}
      </div>
      <div className="col-span-1 sm:col-span-3 lg:col-span-6"><Upload label="NF assinada" multiplo={false} value={n.assinada ? [n.assinada] : []} onChange={(a) => setNf(i, "assinada", a[0] ?? "")} /></div>
      <div className="col-span-1 space-y-1 sm:col-span-3 lg:col-span-6">
        <Label htmlFor={`nf-obs-${i}`}>Observação</Label>
        <Textarea id={`nf-obs-${i}`} rows={2} placeholder="Observação desta nota..." value={n.obs ?? ""} onChange={(e) => setNf(i, "obs", e.target.value.toLocaleUpperCase("pt-BR"))} />
      </div>
    </div>
  );
  /** Formulário de abastecimento reaproveitado para o item atual e os já adicionados. */
  const renderAbastecimento = (a: Abastecimento, i: number, atual = false) => (
    <div key={a.id ?? i} className="grid grid-cols-1 items-end gap-3 rounded-lg border-2 bg-card p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
      <div className="space-y-1"><Label>Litros de combustível abastecidos</Label><Input type="number" inputMode="decimal" value={a.litros || ""} onChange={(e) => setAbast(i, { litros: Number(e.target.value) })} placeholder="0" /></div>
      <div className="space-y-1"><Label>Valor abastecido (R$)</Label><Input type="number" inputMode="decimal" value={a.valor || ""} onChange={(e) => setAbast(i, { valor: Number(e.target.value) })} placeholder="0,00" /></div>
      <div className="space-y-1"><Label>KM abastecido</Label><Input type="number" inputMode="decimal" value={a.km || ""} onChange={(e) => setAbast(i, { km: Number(e.target.value) })} placeholder="0" /></div>
      {suspensaAbast("Local de abastecimento", "abastecimento", i, a.local ?? "")}
      {suspensaAbast("Forma de pagamento", "formaPagamento", i, a.formaPagamento ?? "")}
      <div className="col-span-1 sm:col-span-2 lg:col-span-5"><Upload label="Comprovante (PDF ou foto)" value={a.comprovante ?? []} onChange={(v) => setAbast(i, { comprovante: v })} /></div>
      <div className="col-span-1 flex min-h-10 items-center sm:col-span-2 lg:col-span-5">
        {atual
          ? <span className="text-xs font-semibold text-muted-foreground">Preencha e clique em Adicionar</span>
          : <Button size="icon" variant="outline" className="h-10 w-10 shrink-0" title="Remover abastecimento" aria-label={`Remover abastecimento ${i + 1}`} onClick={() => removerAbastecimento(i)}><Trash2 className="h-4 w-4" /></Button>}
      </div>
    </div>
  );
  return (
    <div className="space-y-4 [&_input]:h-10 [&_button[role=combobox]]:h-10 [&_label]:leading-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {inicial && <Button variant="outline" className="h-10 w-full" disabled={salvando} onClick={onCancel}><X />Cancelar edição</Button>}
        <Button className={`h-10 w-full ${inicial ? "" : "sm:col-span-2"}`} disabled={salvando} onClick={salvarForm}><Save />{salvando ? "Salvando..." : inicial ? "Salvar alterações" : "Salvar viagem"}</Button>
      </div>
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <CardTitle className="font-display uppercase">{inicial ? "Editar viagem" : "Dados da viagem"}</CardTitle>
        </CardHeader>
        <CardContent className="cartao-azul-corpo space-y-4">
          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <div className="space-y-1"><Label className="flex h-5 items-center whitespace-nowrap">Data</Label><CampoData value={f.data} onChange={(v) => set("data", v)} diasComCadastro={diasComCadastro} /></div>
            <div className="space-y-1"><Label className="flex h-5 items-center whitespace-nowrap">Veículo (placa)</Label>
              <ListaSuspensa
                ariaLabel="Veículo (placa)" valor={f.veiculo} opcoes={listas.veiculo.map(formatarPlaca)} aoMudar={(v) => set("veiculo", formatarPlaca(v))}
                placeholder="ABC-1D23" rotuloBusca="Pesquisar placa..." rotuloNovo="Nova placa" permitirNovo
                mensagemSucesso="Placa adicionada com sucesso" formatarNovo={formatarPlaca} aoAdicionar={adicionarNaLista("veiculo")}
                renderizar={(o) => <PlacaVeiculo texto={o} compacta />}
              />
            </div>
            {suspensa("Motorista", "motorista")}{suspensa("Ajudante", "ajudante")}
            {suspensa("Produto", "produto")}
            <div className="space-y-1"><Label className="flex h-5 items-center whitespace-nowrap">Paletes</Label><Input type="number" inputMode="numeric" value={f.paletes || ""} onChange={(e) => set("paletes", Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="flex h-5 items-center whitespace-nowrap">Peso entrada (kg)</Label><Input type="number" inputMode="decimal" value={f.entrada || ""} onChange={(e) => set("entrada", Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="flex h-5 items-center whitespace-nowrap">Peso saída (kg)</Label><Input type="number" inputMode="decimal" value={f.saida || ""} onChange={(e) => set("saida", Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="flex h-5 items-center whitespace-nowrap">Diferença (kg)</Label><Input readOnly value={kg(diferencaViagem(f))} className="bg-muted" /></div>
            <div className="space-y-1"><Label className="flex h-5 items-center whitespace-nowrap">Peso líquido</Label><Input readOnly value={kg(pesoLiquido(f))} className="bg-muted font-semibold" /></div>
            {(["celular", "cartao", "rastreado", "viagemLonga"] as const).map((k) => (
              <div key={k} className="space-y-1">
                <span aria-hidden="true" className="block h-5" />
                <label className={`flex h-10 items-center justify-between gap-2 rounded-md border-2 px-3 text-sm font-semibold ${f[k] ? "border-primary bg-primary/20 text-foreground" : "border-primary/35 bg-card"}`}>{({ celular: "Celular", cartao: "Cartão", rastreado: "Rastreado", viagemLonga: "Viagem longa" })[k]}<Switch checked={!!f[k]} onCheckedChange={(c) => set(k, c)} /></label>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t-2 border-primary/30 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 font-display text-sm font-black uppercase text-primary"><Scale className="h-4 w-4" />Controle de Carga</h3>
              <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-foreground" title="Limpar valores estabelecidos" aria-label="Limpar valores estabelecidos"
                onClick={() => { set("pesoEstabelecido", 0); set("qtdeEstabelecida", 0); toast.success("Valores estabelecidos limpos"); }}><BrushCleaning className="h-4 w-4" /></Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <div className="space-y-0.5"><Label className="text-[11px]">Qtde. estabelecida (volumes)</Label><Input className="h-9" type="number" inputMode="numeric" value={f.qtdeEstabelecida || ""} onChange={(e) => set("qtdeEstabelecida", Number(e.target.value))} placeholder="0" /></div>
              <div className="space-y-0.5"><Label className="text-[11px]">Peso estabelecido (kg)</Label><Input className="h-9" type="number" inputMode="decimal" value={f.pesoEstabelecido || ""} onChange={(e) => set("pesoEstabelecido", Number(e.target.value))} placeholder="0" /></div>
              <div className="space-y-0.5 rounded border border-primary/30 bg-card px-2 py-1">
                <span className="block text-[10px] font-black uppercase tracking-wide text-muted-foreground">Saldo quantidade</span>
                <p className={`font-display text-xl font-black ${saldoQtde > 0 ? "text-primary" : saldoQtde < 0 ? "text-red-600" : "text-foreground"}`}>{fmtComSinal(saldoQtde)}</p>
              </div>
              <div className="space-y-0.5 rounded border border-primary/30 bg-card px-2 py-1">
                <span className="block text-[10px] font-black uppercase tracking-wide text-muted-foreground">Saldo peso</span>
                <p className={`font-display text-xl font-black ${saldoPeso > 0 ? "text-primary" : saldoPeso < 0 ? "text-red-600" : "text-foreground"}`}>{kgSaldo(saldoPeso)}</p>
              </div>
              <p className="text-[10px] text-muted-foreground sm:col-span-2 xl:col-span-4">Verde = acima do estabelecido · vermelho = abaixo · zerado = sem saldo</p>
            </div>
          </div>

          <div className="space-y-3 border-t-2 border-primary/30 pt-3" ref={notasRef}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-black uppercase text-primary">Notas e orçamentos <span className="ml-1">({adicionadas.length})</span></h3>
              <div className="flex items-center gap-2">
                <Button className="h-9 flex items-center gap-1.5" variant="outline" onClick={() => setLeitorAberto(true)} title="Ler DANFE ou orçamento e preencher o documento"><ScanLine className="h-4 w-4" />Ler documento</Button>
                <BotaoLimpar tipo="dados" className="h-9" titulo="Limpar dados da nota atual" aoLimpar={limparNotaAtual} />
                <Button className="h-9 flex items-center gap-1.5 bg-black text-white font-bold hover:bg-black hover:text-white" variant="outline" onClick={adicionarNota}><Plus className="h-4 w-4" />Adicionar</Button>
              </div>
            </div>
            {leitorAberto && (
              <Suspense fallback={<Carregando />}><LeitorDanfe
                listas={listas}
                rotuloAplicar="Preencher documento"
                aoFechar={() => setLeitorAberto(false)}
                onAplicar={(resultado) => {
                  const nota = mapearDanfeParaNota(resultado.dados, listas.local);
                  const codigo = codigoBarrasDaLeitura(resultado);
                  const tipoDocumento = resultado.tipoDocumento;
                  const orcamentoSemCodigo = tipoDocumento === "ORÇAMENTO" && !codigo;
                  setF((anterior) => {
                    const i = anterior.nfs.length - 1;
                    const atual = anterior.nfs[i] ?? nfVazia();
                    const preenchida: NF = {
                      ...atual,
                      tipoDocumento,
                      nf: nota.nf || atual.nf,
                      qtde: nota.qtde || atual.qtde,
                      peso: nota.peso || atual.peso,
                      local: nota.local || atual.local,
                      faturadaPor: nota.faturadaPor || atual.faturadaPor || "",
                      ocr: orcamentoSemCodigo
                        ? { status: "orcamento", atualizadoEm: new Date().toISOString() }
                        : {
                          status: codigo ? "lido" : "sem-codigo",
                          codigo,
                          imagem: resultado.recorte,
                          atualizadoEm: new Date().toISOString(),
                        },
                    };
                    const item = itemCodigoBarras(resultado, nota.nf || atual.nf, "Cadastro");
                    return {
                      ...anterior,
                      nfs: anterior.nfs.map((n, j) => (j === i ? preenchida : n)),
                      ...(item ? { codigosBarras: adicionarCodigo(anterior.codigosBarras ?? [], item) } : {}),
                    };
                  });
                  onModoDocumento(tipoDocumento);
                  const localNovo = primeirasPalavras(nota.local, 2).join(" ");
                  if (localNovo && !listas.local.some((opcao) => primeirasPalavras(opcao, 2).join(" ").toLocaleUpperCase("pt-BR") === localNovo.toLocaleUpperCase("pt-BR"))) adicionarNaLista("local")(localNovo);
                  setLeitorAberto(false);
                  toast.success(tipoDocumento === "ORÇAMENTO"
                    ? "Campos do orçamento preenchidos. Confira antes de adicionar."
                    : "Campos da nota preenchidos. Confira antes de adicionar.");
                  requestAnimationFrame(() => notaFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
                }}
              /></Suspense>
            )}
            <div ref={notaFormRef} className="space-y-2 rounded-lg border-2 border-primary/50 bg-card/40 p-3">
              <p className="text-xs font-black uppercase tracking-wide text-primary">A ser adicionada</p>
              {renderNota(notaAtual, indiceAtual, true)}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-black uppercase tracking-wide">Adicionadas ({adicionadas.length})</p>
              {adicionadas.length === 0 && <p className="py-3 text-center text-xs text-muted-foreground">Nenhuma nota adicionada ainda.</p>}
              {adicionadas.map((n, i) => renderNota(n, i))}
            </div>
          </div>

          <div className="space-y-2 border-t-2 border-primary/30 pt-3">
            <h3 className="font-display text-sm font-black uppercase text-primary">Fotos e documentos</h3>
            <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-8">
              <Upload label="Fotos da carga" value={f.fotosCarga ?? []} onChange={(a) => set("fotosCarga", a)} />
              <Upload label="Romaneio de embarque" value={f.romaneio ?? []} onChange={(a) => set("romaneio", a)} />
              <Upload label="CT-e" value={f.cte ?? []} onChange={(a) => set("cte", a)} />
              <Upload label="MDF-e" value={f.mdfE ?? []} onChange={(a) => set("mdfE", a)} />
            </div>
          </div>

          <div className="space-y-3 border-t-2 border-primary/30 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-black uppercase text-primary">Abastecimento <span className="ml-1">({abastAdicionados.length})</span></h3>
              <div className="flex items-center gap-2">
                <BotaoLimpar tipo="dados" className="h-9" titulo="Limpar dados do abastecimento atual" aoLimpar={limparAbastecimentoAtual} />
                <Button className="h-9 flex items-center gap-1.5 bg-black text-white font-bold hover:bg-black hover:text-white" variant="outline" onClick={adicionarAbastecimento}><Plus className="h-4 w-4" />Adicionar</Button>
              </div>
            </div>
            <div ref={abastFormRef} className="space-y-2 rounded-lg border-2 border-primary/50 bg-card/40 p-3">
              <p className="text-xs font-black uppercase tracking-wide text-primary">A ser adicionado</p>
              {renderAbastecimento(abastAtual, indiceAbast, true)}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-black uppercase tracking-wide">Adicionados ({abastAdicionados.length})</p>
              {abastAdicionados.length === 0 && <p className="py-3 text-center text-xs text-muted-foreground">Nenhum abastecimento adicionado ainda.</p>}
              {abastAdicionados.map((a, i) => renderAbastecimento(a, i))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

type ColunaRegistro = {
  chave: string;
  rotulo: string;
  largura?: number;
  alinhar?: "left" | "center" | "right";
  valor: (v: Viagem) => string;
  ordenar?: (v: Viagem) => string | number;
  render: (v: Viagem) => ReactNode;
};

function Lista({ vs, listas, onAdicionarLista, diasComCadastro, ultimoId, onEdit, onDel, onImportar }: {
  vs: Viagem[]; listas: Listas; onAdicionarLista: (chave: keyof Listas, valor: string) => void; diasComCadastro: string[]; ultimoId?: string;
  onEdit: (v: Viagem) => void; onDel: (id: string) => void; onImportar: (viagens: Viagem[]) => Promise<number>;
}) {
  const [nota, setNota] = useState("");
  const [mes, setMes] = useState("todos");
  const [data, setData] = useState("");
  const [veic, setVeic] = useState("");
  const [local, setLocal] = useState("");
  const [filtros, setFiltros] = useState<Record<string, string>>({});
  const [ordem, setOrdem] = useState<{ chave: string; dir: "asc" | "desc" }>({ chave: "data", dir: "desc" });
  const [porPagina, setPorPagina] = useState(10);
  const [pagina, setPagina] = useState(1);
  const [expandida, setExpandida] = useState<string | null>(null);


  const meses = useMemo(() => [...new Set(vs.map((v) => v.data.slice(0, 7)))].sort().reverse(), [vs]);
  const sugestoesNf = useMemo(() => vs.flatMap((v) => v.nfs.map((n) => n.nf)), [vs]);
  const sugestoesVeiculo = useMemo(() => ordenarAlfabetico([...new Set([...vs.map((v) => formatarPlaca(v.veiculo)), ...listas.veiculo].filter(Boolean))]), [vs, listas.veiculo]);
  const sugestoesLocal = useMemo(() => ordenarAlfabetico([...new Set([...vs.flatMap((v) => v.nfs.map((n) => n.local)), ...listas.local].filter(Boolean))]), [vs, listas.local]);

  const colunas: ColunaRegistro[] = useMemo(() => [
    {
      chave: "data", rotulo: "Data", largura: 112, valor: (v) => `${fmtDataCheio(v.data)} ${v.data}`, ordenar: (v) => v.data,
      render: (v) => (
        <div className="flex flex-col items-start gap-1">
          <span className="font-bold">{fmtDataCheio(v.data)}</span>
          {v.id === ultimoId && <span className="selo-ultimo-cadastro">Último</span>}
        </div>
      ),
    },
    {
      chave: "veiculo", rotulo: "Veículo", largura: 104, valor: (v) => formatarPlaca(v.veiculo), ordenar: (v) => v.veiculo,
      render: (v) => <PlacaVeiculo texto={v.veiculo || "—"} mini />,
    },
    {
      chave: "motorista", rotulo: "Motorista", largura: 150, valor: (v) => v.motorista, ordenar: (v) => v.motorista,
      render: (v) => <span className="block max-w-[11rem] truncate" title={v.motorista}>{v.motorista || "—"}</span>,
    },
    {
      chave: "ajudante", rotulo: "Ajudante", largura: 130, valor: (v) => v.ajudante, ordenar: (v) => v.ajudante,
      render: (v) => <span className="block max-w-[10rem] truncate" title={v.ajudante}>{v.ajudante || "—"}</span>,
    },
    {
      chave: "locais", rotulo: "Locais", largura: 190, valor: (v) => [...new Set(v.nfs.map((n) => n.local || n.cliente).filter(Boolean))].join(" · "),
      render: (v) => {
        const locais = [...new Set(v.nfs.map((n) => n.local || n.cliente).filter(Boolean))];
        return <span className="block max-w-[16rem] truncate" title={locais.join(" · ")}>{locais.join(" · ") || "—"}</span>;
      },
    },
    {
      chave: "nfs", rotulo: "NFs", largura: 90, alinhar: "center", valor: (v) => v.nfs.map((n) => n.nf).filter(Boolean).join(", "),
      render: (v) => <span className="inline-flex min-w-7 justify-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-black text-primary" title={v.nfs.map((n) => n.nf || "—").join(", ")}>{v.nfs.length}</span>,
    },
    {
      chave: "peso", rotulo: "Peso NFs", largura: 100, alinhar: "right", valor: (v) => kg(pesoViagem(v)), ordenar: (v) => pesoViagem(v),
      render: (v) => <span className="whitespace-nowrap font-bold">{kg(pesoViagem(v))}</span>,
    },
    {
      chave: "diferenca", rotulo: "Diferença", largura: 100, alinhar: "right", valor: (v) => kgComSinal(diferencaViagem(v)), ordenar: (v) => diferencaViagem(v),
      render: (v) => {
        const d = diferencaViagem(v);
        return <span className={`whitespace-nowrap font-bold ${d >= 0 ? "text-primary" : "text-red-600 dark:text-red-400"}`}>{kgComSinal(d)}</span>;
      },
    },
  ], [ultimoId]);

  const limparTudo = () => {
    setNota(""); setMes("todos"); setData(""); setVeic(""); setLocal("");
    setFiltros({}); setPagina(1);
  };

  const filtradas = useMemo(() => {
    const base = vs
      .filter((v) => !nota.trim() || v.nfs.some((n) => n.nf.toUpperCase().includes(nota.trim().toUpperCase())))
      .filter((v) => mes === "todos" || v.data.startsWith(mes))
      .filter((v) => !data || v.data === data)
      .filter((v) => !veic.trim() || v.veiculo.toUpperCase().includes(veic.trim().toUpperCase()))
      .filter((v) => !local.trim() || v.nfs.some((n) => [n.local, n.cliente].some((campo) => campo.toUpperCase().includes(local.trim().toUpperCase()))))
      .filter((v) => colunas.every((c) => {
        const f = (filtros[c.chave] ?? "").trim().toLowerCase();
        return !f || c.valor(v).toLowerCase().includes(f);
      }));
    const coluna = colunas.find((c) => c.chave === ordem.chave);
    const dir = ordem.dir === "asc" ? 1 : -1;
    return base.sort((a, b) => {
      if (ordem.chave === "data" && ordem.dir === "desc" && (a.id === ultimoId || b.id === ultimoId)) return a.id === ultimoId ? -1 : 1;
      if (!coluna) return 0;
      const va = coluna.ordenar ? coluna.ordenar(a) : coluna.valor(a);
      const vb = coluna.ordenar ? coluna.ordenar(b) : coluna.valor(b);
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), "pt-BR", { numeric: true }) * dir;
    });
  }, [vs, nota, mes, data, veic, local, filtros, ordem, ultimoId, colunas]);

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / porPagina));
  const paginaAtual = Math.min(Math.max(1, pagina), totalPaginas);
  const inicio = (paginaAtual - 1) * porPagina;
  const visiveis = filtradas.slice(inicio, inicio + porPagina);

  useEffect(() => { setPagina(1); }, [nota, mes, data, veic, local, filtros, ordem, porPagina]);

  const paginas = (() => {
    const marcadas = new Set<number>([1, totalPaginas]);
    for (let p = Math.max(1, paginaAtual - 1); p <= Math.min(totalPaginas, paginaAtual + 1); p += 1) marcadas.add(p);
    if (paginaAtual <= 3) { marcadas.add(2); marcadas.add(3); marcadas.add(4); }
    if (paginaAtual >= totalPaginas - 2) { marcadas.add(totalPaginas - 1); marcadas.add(totalPaginas - 2); marcadas.add(totalPaginas - 3); }
    return [...marcadas].filter((p) => p >= 1 && p <= totalPaginas).sort((a, b) => a - b);
  })();

  const ordenarPor = (chave: string) => setOrdem((o) => o.chave === chave ? { chave, dir: o.dir === "asc" ? "desc" : "asc" } : { chave, dir: "asc" });

  const compartilharRegistros = async (formato: "csv" | "xlsx") => {
    try {
      const cabecalho = ["Data", "Veículo", "Motorista", "Ajudante", "Produto", "Paletes", "NF", "Quantidade", "Peso NF (kg)", "Local de entrega 1 (venda)", "Local de entrega 2 (remessa)", "Tipo", "Conferida", "Concluída", "Parcial", "Faturada por", "Peso entrada (kg)", "Peso saída (kg)", "Observação"];
      const linhas = filtradas.flatMap((v) =>
        (v.nfs.length ? v.nfs : [null]).map((n) => [
          fmtDataCheio(v.data), formatarPlaca(v.veiculo), v.motorista ?? "", v.ajudante ?? "", v.produto ?? "",
          Number(v.paletes) || 0, n?.nf ?? "", Number(n?.qtde) || 0, Number(n?.peso) || 0,
          n?.cliente ?? "", n?.local ?? "", n?.tipo ?? "",
          n?.conferida ? "Sim" : "Não", n?.concluida ? "Sim" : "Não", n?.parcial ? "Sim" : "Não",
          n?.faturadaPor ?? v.faturadaPor ?? "", Number(v.entrada) || 0, Number(v.saida) || 0, n?.obs ?? v.obs ?? "",
        ]),
      );
      const hoje = new Date().toISOString().slice(0, 10);
      if (formato === "csv") baixarCsv(`registros-saidas-${hoje}.csv`, cabecalho, linhas);
      else await baixarXlsx(`registros-saidas-${hoje}.xlsx`, cabecalho, linhas);
      toast.success(`${filtradas.length} registro(s) em ${formato.toUpperCase()}.`);
    } catch {
      toast.error(`Não foi possível gerar o ${formato.toUpperCase()}.`);
    }
  };

  const exportarBackupCompleto = async () => {
    try {
      const { supabase: cliente } = await import("@/integrations/supabase/client");
      const [viagens, listas, logs] = await Promise.all([
        cliente.from("viagens").select("*"),
        cliente.from("listas").select("*"),
        cliente.from("logs").select("*"),
      ]);
      if (viagens.error) throw viagens.error;
      const conteudo = JSON.stringify({
        exportadoEm: new Date().toISOString(),
        viagens: viagens.data ?? [],
        listas: listas.data ?? [],
        logs: logs.data ?? [],
      });
      const blob = new Blob([conteudo], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `backup-saidas-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Backup completo baixado: ${(viagens.data ?? []).length} viagens.`);
    } catch {
      toast.error("Não foi possível baixar o backup completo.");
    }
  };

  const importarRegistros = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    try {
      const linhas = await lerPlanilha(arquivo);
      const cabecalho = (linhas[0] ?? []).map((c) => c.trim().toLowerCase());
      const col = (nome: string) => cabecalho.findIndex((c) => c.startsWith(nome));
      const numero = (valor: string) => Number(String(valor ?? "").replace(/\./g, "").replace(",", ".")) || 0;
      const sim = (valor: string) => /^(sim|s|true|1)$/i.test(String(valor ?? "").trim());
      const dataIso = (valor: string) => {
        const texto = String(valor ?? "").trim();
        const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(texto);
        if (br) return `${br[3]}-${br[2]}-${br[1]}`;
        if (/^\d{4}-\d{2}-\d{2}/.test(texto)) return texto.slice(0, 10);
        const serial = Number(texto);
        if (serial > 20000) return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
        return new Date().toISOString().slice(0, 10);
      };
      const grupos = new Map<string, Viagem>();
      linhas.slice(1).filter((linha) => linha.some((c) => String(c).trim())).forEach((linha) => {
        const pegar = (nome: string) => linha[col(nome)] ?? "";
        const chave = [pegar("data"), pegar("veículo") || pegar("veiculo"), pegar("motorista")].join("|");
        let viagem = grupos.get(chave);
        if (!viagem) {
          viagem = {
            id: crypto.randomUUID(), data: dataIso(pegar("data")), produto: pegar("produto"),
            veiculo: formatarPlaca(pegar("veículo") || pegar("veiculo")), motorista: pegar("motorista"),
            ajudante: pegar("ajudante"), paletes: numero(pegar("paletes")), perfil: "",
            entrada: numero(pegar("peso entrada")), saida: numero(pegar("peso saída") || pegar("peso saida")),
            celular: true, cartao: false, rastreado: true, viagemLonga: false, nfAcompanhar: false,
            obs: pegar("observação") || pegar("observacao"), faturadaPor: pegar("faturada"), nfs: [],
          } as Viagem;
          grupos.set(chave, viagem);
        }
        if (pegar("nf")) {
          viagem.nfs.push({
            nf: pegar("nf"), qtde: numero(pegar("quantidade")), peso: numero(pegar("peso nf")),
            cliente: pegar("local de entrega 1"), local: pegar("local de entrega 2"), tipo: pegar("tipo"),
            conferida: sim(pegar("conferida")), concluida: sim(pegar("concluída") || pegar("concluida")),
            parcial: sim(pegar("parcial")), faturadaPor: pegar("faturada"), obs: pegar("observação") || pegar("observacao"),
          } as Viagem["nfs"][number]);
        }
      });
      const importadas = [...grupos.values()];
      if (!importadas.length) { toast.error("Nenhum registro encontrado no CSV/XLSX."); return; }
      if (!window.confirm(`Importar ${importadas.length} registro(s) do CSV/XLSX para os Registros?`)) return;
      const total = await onImportar(importadas);
      toast.success(`${total} registro(s) importado(s) do CSV/XLSX.`);
    } catch {
      toast.error("Não foi possível importar o CSV/XLSX. Confira se é a planilha exportada dos Registros.");
    }
  };

  return (
    <div className="space-y-3">
      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Pesquisa e filtros</p>
            <p className="text-xs text-muted-foreground">NF · Mês · Data · Veículo · Local</p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{filtradas.length} de {vs.length}</span>
        </div>
        <CardContent className="cartao-azul-corpo filtros-horizontais flex flex-wrap items-end gap-2.5">
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Nota fiscal</Label>
            <ListaSuspensa ariaLabel="Nota fiscal" valor={nota} opcoes={sugestoesNf} aoMudar={setNota} className="h-10"
              placeholder="Pesquisar nota fiscal..." rotuloBusca="Pesquisar nota fiscal..." permitirNovo rotuloNovo="Número da nota" mensagemSucesso="Nota adicionada com sucesso" />
          </div>
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Mês</Label>
            <ListaSuspensa ariaLabel="Filtrar mês dos registros" valor={mes === "todos" ? "" : fmtMes(mes)} opcoes={meses.map(fmtMes)} className="h-10"
              aoMudar={(v) => setMes(v ? mesDeRotulo(v) : "todos")} placeholder="Todos os meses" rotuloBusca="Pesquisar mês..." />
          </div>
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Data</Label><CampoData value={data} onChange={setData} diasComCadastro={diasComCadastro} className="h-10" /></div>
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Veículo</Label>
            <ListaSuspensa ariaLabel="Veículo" valor={veic} opcoes={sugestoesVeiculo} aoMudar={setVeic} className="h-10"
              placeholder="Pesquisar placa..." rotuloBusca="Pesquisar placa..." permitirNovo rotuloNovo="Nova placa" mensagemSucesso="Placa adicionada com sucesso"
              aoAdicionar={(v) => onAdicionarLista("veiculo", v)} renderizar={(o) => <PlacaVeiculo texto={o} compacta />} formatarNovo={formatarPlaca} />
          </div>
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Local</Label>
            <ListaSuspensa ariaLabel="Local" valor={local} opcoes={sugestoesLocal} aoMudar={setLocal} className="h-10"
              placeholder="Pesquisar local..." rotuloBusca="Pesquisar local..." permitirNovo rotuloNovo="Novo local" mensagemSucesso="Filtro aplicado"
              aoAdicionar={(v) => onAdicionarLista("local", v)} />
          </div>
          <BotaoLimpar tipo="pesquisa" className="h-10 shrink-0 whitespace-nowrap" aoLimpar={limparTudo} />
        </CardContent>
      </Card>

      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Registros</p>
            <p className="text-xs text-muted-foreground">Filtre em cada coluna, clique no cabeçalho para ordenar e abra os detalhes sem perder dados.</p>
          </div>
          <span className="flex items-center gap-2">
            <Button type="button" size="sm" className="h-8 gap-1.5" onClick={() => void compartilharRegistros("csv")} disabled={!filtradas.length}>
              <Share2 className="h-3.5 w-3.5" />Exportar CSV
            </Button>
            <Button type="button" size="sm" className="h-8 gap-1.5" onClick={() => void compartilharRegistros("xlsx")} disabled={!filtradas.length}>
              <Share2 className="h-3.5 w-3.5" />Exportar XLSX
            </Button>
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-bold">
              <CloudUpload className="h-3.5 w-3.5" />Importar CSV/XLSX
              <input type="file" accept={ACEITA_PLANILHA} className="hidden" onChange={(e) => { void importarRegistros(e.target.files?.[0]); e.currentTarget.value = ""; }} />
            </label>
            <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5" onClick={() => void exportarBackupCompleto()}>
              Backup completo
            </Button>
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{filtradas.length} resultado(s)</span>
          </span>
        </div>
        <CardContent className="cartao-azul-corpo space-y-3">
          <div className="overflow-x-auto rounded-lg border border-border/70">
            <table className="tabela-registros w-full min-w-[940px] border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  {colunas.map((c) => {
                    const ativa = ordem.chave === c.chave;
                    return (
                      <th key={c.chave} style={{ width: c.largura }} className={`border-b border-border/70 bg-muted/60 px-2 py-1.5 align-middle ${c.alinhar === "right" ? "text-right" : c.alinhar === "center" ? "text-center" : "text-left"}`}>
                        <button type="button" onClick={() => ordenarPor(c.chave)} className={`flex w-full items-center gap-1 text-[10px] font-black uppercase tracking-wide ${ativa ? "text-primary" : "text-muted-foreground"} ${c.alinhar === "right" ? "justify-end" : c.alinhar === "center" ? "justify-center" : "justify-start"}`} title={`Ordenar por ${c.rotulo}`}>
                          {c.rotulo}
                          {ativa ? (ordem.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                        </button>
                        <Input
                          value={filtros[c.chave] ?? ""}
                          onChange={(e) => { const valor = e.target.value; setFiltros((f) => ({ ...f, [c.chave]: valor })); }}
                          placeholder="Filtrar"
                          aria-label={`Filtrar por ${c.rotulo}`}
                          className="mt-1 h-7 min-w-[4.5rem] rounded border border-border/70 bg-background px-1.5 text-[11px] font-semibold"
                        />
                      </th>
                    );
                  })}
                  <th className="border-b border-border/70 bg-muted/60 px-2 py-1.5 text-right text-[10px] font-black uppercase tracking-wide text-muted-foreground">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((v) => (
                  <Fragment key={v.id}>
                    <tr className={`registro-linha transition-colors hover:bg-primary/5 ${v.id === ultimoId ? "registro-ultimo" : ""}`}>
                      {colunas.map((c) => (
                        <td key={c.chave} className={`border-b border-border/50 px-2 py-2 align-middle ${c.alinhar === "right" ? "text-right" : c.alinhar === "center" ? "text-center" : "text-left"}`}>
                          {c.render(v)}
                        </td>
                      ))}
                      <td className="border-b border-border/50 px-1.5 py-1 align-middle">
                        <div className="flex items-center justify-end gap-0.5">
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title={expandida === v.id ? "Ocultar detalhes" : "Ver todos os detalhes"} aria-label={expandida === v.id ? "Ocultar detalhes" : "Ver todos os detalhes"} aria-expanded={expandida === v.id} onClick={() => setExpandida((atual) => atual === v.id ? null : v.id)}>
                            <ChevronDown className={`h-4 w-4 transition-transform ${expandida === v.id ? "rotate-180" : ""}`} />
                          </Button>
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title="Editar viagem" aria-label="Editar viagem" onClick={() => onEdit(v)}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title="PDF / Imprimir" aria-label="PDF / Imprimir" onClick={() => import("@/lib/compartilhar").then((m) => m.imprimirViagem(v)).catch(() => toast.error("Não foi possível abrir a impressão"))}><Printer className="h-3.5 w-3.5" /></Button>
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title="Compartilhar no WhatsApp" aria-label="Compartilhar no WhatsApp" onClick={() => import("@/lib/compartilhar").then((m) => m.compartilharViagem(v)).catch(() => toast.error("Não foi possível compartilhar"))}><Share2 className="h-3.5 w-3.5" /></Button>
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" title="Excluir viagem" aria-label="Excluir viagem" onClick={() => confirm("Excluir viagem?") && onDel(v.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </td>
                    </tr>
                    {expandida === v.id && (
                      <tr className="registro-detalhe">
                        <td colSpan={colunas.length + 1} className="border-b border-border/60 bg-muted/20 p-2">
                          <Suspense fallback={<Carregando />}><FichaViagem v={v} /></Suspense>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
                {visiveis.length === 0 && (
                  <tr><td colSpan={colunas.length + 1} className="px-3 py-10 text-center text-sm text-muted-foreground">Nenhum registro encontrado com os filtros atuais.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Resultados por página</span>
              <select
                value={porPagina}
                onChange={(e) => setPorPagina(Number(e.target.value))}
                aria-label="Resultados por página"
                className="h-8 rounded-md border border-border bg-background px-2 text-xs font-bold text-foreground"
              >
                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <span className="text-muted-foreground">
                {filtradas.length === 0 ? "0" : `${inicio + 1}–${Math.min(inicio + porPagina, filtradas.length)}`} de {filtradas.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Button type="button" size="sm" variant="outline" className="h-8" disabled={paginaAtual === 1} onClick={() => setPagina(Math.max(1, paginaAtual - 1))}>Anterior</Button>
              {paginas.map((p, i) => (
                <Fragment key={p}>
                  {i > 0 && paginas[i - 1] !== p - 1 && <span className="px-0.5 text-muted-foreground">…</span>}
                  <Button type="button" size="sm" variant={p === paginaAtual ? "default" : "outline"} className="h-8 min-w-8 px-2" aria-label={`Página ${p}`} aria-current={p === paginaAtual ? "page" : undefined} onClick={() => setPagina(p)}>{p}</Button>
                </Fragment>
              ))}
              <Button type="button" size="sm" variant="outline" className="h-8" disabled={paginaAtual === totalPaginas} onClick={() => setPagina(Math.min(totalPaginas, paginaAtual + 1))}>Próxima</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/** Todas as notas inseridas, com pesquisa no topo e situação editável na última coluna. */
function Notas({ vs, listas, modoOrcamento, onAlterarSituacao, onAdicionarSituacao, onAdicionarLista, onAtualizarOcr, diasComCadastro }: {
  vs: Viagem[]; listas: Listas; modoOrcamento: boolean;
  onAlterarSituacao: (v: Viagem, n: NF, sit: string[]) => void;
  onAdicionarSituacao: (s: string) => void;
  onAdicionarLista: (chave: keyof Listas, valor: string) => void;
  onAtualizarOcr: (v: Viagem, n: NF, resultado: ResultadoLeitura) => void | Promise<void>;
  diasComCadastro: string[];
}) {
  const [nota, setNota] = useState("");
  const [veic, setVeic] = useState("");
  const [local, setLocal] = useState("");
  const [mes, setMes] = useState("todos");
  const [data, setData] = useState("");
  const [lendoNota, setLendoNota] = useState("");
  const meses = useMemo(() => [...new Set(vs.map((v) => v.data.slice(0, 7)))].sort().reverse(), [vs]);
  const sugestoesNotas = useMemo(() => ordenarAlfabetico([...new Set(vs.flatMap((v) => v.nfs.map((n) => n.nf)).filter(Boolean))]), [vs]);
  const sugestoesVeiculos = useMemo(() => ordenarAlfabetico([...new Set([...vs.map((v) => formatarPlaca(v.veiculo)), ...listas.veiculo].filter(Boolean))]), [vs, listas.veiculo]);
  /** Suspensa de local de entrega: locais cadastrados + razões sociais já gravadas nas notas. */
  const sugestoesLocal = useMemo(() => ordenarAlfabetico([...new Set([
    ...listas.local,
    ...vs.flatMap((v) => v.nfs.flatMap((n) => [n.cliente, n.local])),
  ].filter(Boolean))]), [vs, listas.local]);
  const linhas = useMemo(() => vs.flatMap((v) => v.nfs.map((n) => ({ v, n })))
    .filter(({ v, n }) => (!nota.trim() || n.nf.toUpperCase().includes(nota.trim().toUpperCase()))
      && (!veic.trim() || v.veiculo.toUpperCase().includes(veic.trim().toUpperCase()))
      && (!local.trim() || [n.cliente, n.local].some((campo) => correspondeRazaoSocial(campo, local)))
      && (mes === "todos" || v.data.startsWith(mes))
      && (!data || v.data === data))
    .sort((a, b) => b.v.data.localeCompare(a.v.data)), [vs, nota, veic, local, mes, data]);
  const total = useMemo(() => linhas.reduce((s, { n }) => contaNf(n)
    ? { peso: s.peso + (Number(n.peso) || 0), qtde: s.qtde + (Number(n.qtde) || 0) }
    : s, { peso: 0, qtde: 0 }), [linhas]);
  const linhaLendo = vs.flatMap((v) => v.nfs.map((n) => ({ v, n }))).find(({ v, n }) => `${v.id}|${n.id}` === lendoNota);
  const cab = "px-1.5 py-1 text-center text-xs font-bold uppercase tracking-wide text-muted-foreground";
  const cel = "px-1.5 py-1 text-center align-middle text-xs";
  const clienteFonte = (s: string) => s.length > 40 ? "clamp(9px,calc(0.5vw + 6px),10px)" : s.length > 24 ? "clamp(10px,calc(0.6vw + 6px),11px)" : "clamp(11px,calc(0.7vw + 7px),12px)";
  return (
    <div className="space-y-3">
      <Card className="cartao-azul">
        <div className="cartao-azul-cabecalho"><p className="font-display text-sm font-black uppercase tracking-wide">Pesquisa de {modoOrcamento ? "orçamentos" : "notas"}</p><span className="text-xs opacity-80">Número do documento · Veículo · Local (razão social) · Mês · Data</span></div>
        <CardContent className="cartao-azul-corpo filtros-horizontais flex flex-wrap items-end gap-2.5">
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Número do documento</Label>
            <ListaSuspensa ariaLabel="Número do documento" valor={nota} opcoes={sugestoesNotas} aoMudar={setNota} className="h-10"
              placeholder="Pesquisar documento..." rotuloBusca="Pesquisar documento..." permitirNovo rotuloNovo="Número do documento" mensagemSucesso="Pesquisa aplicada" />
          </div>
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Veículo</Label>
            <ListaSuspensa ariaLabel="Veículo das notas" valor={veic} opcoes={sugestoesVeiculos} aoMudar={setVeic} className="h-10"
              placeholder="Pesquisar placa..." rotuloBusca="Pesquisar placa..." permitirNovo rotuloNovo="Nova placa" mensagemSucesso="Pesquisa aplicada"
              aoAdicionar={(v) => onAdicionarLista("veiculo", v)} renderizar={(o) => <PlacaVeiculo texto={o} compacta />} formatarNovo={formatarPlaca} />
          </div>
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Local (razão social)</Label>
            <ListaSuspensa ariaLabel="Local das notas" valor={local} opcoes={sugestoesLocal} aoMudar={setLocal} className="h-10"
              placeholder="Pesquisar local..." rotuloBusca="Pesquisar local ou razão social..." permitirNovo rotuloNovo="Novo local" mensagemSucesso="Filtro aplicado"
              aoAdicionar={(v) => onAdicionarLista("local", v)} />
          </div>
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Mês</Label>
            <ListaSuspensa ariaLabel="Filtrar mês das notas" valor={mes === "todos" ? "" : fmtMes(mes)} opcoes={meses.map(fmtMes)} className="h-10"
              aoMudar={(v) => setMes(v ? mesDeRotulo(v) : "todos")} placeholder="Todos os meses" rotuloBusca="Pesquisar mês..." />
          </div>
          <div className="min-w-[8.5rem] flex-1 space-y-1"><Label>Data</Label><CampoData value={data} onChange={setData} diasComCadastro={diasComCadastro} className="h-10" /></div>
          <BotaoLimpar tipo="pesquisa" className="h-10 shrink-0 whitespace-nowrap" aoLimpar={() => { setNota(""); setVeic(""); setLocal(""); setMes("todos"); setData(""); }} />
        </CardContent>
      </Card>
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <CardTitle className="font-display uppercase">{modoOrcamento ? "Orçamentos" : "Notas"} inseridos <span className="ml-1 text-sm">({linhas.length})</span></CardTitle>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-md border bg-muted px-2 py-0.5 text-xs font-bold">Qtde. total nas notas: {total.qtde}</span>
            <span className="text-sm font-black">{kg(total.peso)}</span>
          </div>
        </CardHeader>
        <CardContent className="cartao-azul-corpo lista-cartoes overflow-x-auto">
          <table className="tabela-notas w-full min-w-[820px] table-fixed text-[11px] leading-tight">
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
              <col style={{ width: 110 }} />
            </colgroup>
            <thead className="text-left">
              <tr>
                <th className={cab}>Data</th>
                <th className={cab}>Veículo</th>
                <th className={cab}>Motorista</th>
                <th className={cab}>Nota</th>
                <th className={cab}>Cliente / Local</th>
                <th className={cab}>Qtde</th>
                <th className={cab}>Peso</th>
                <th className={cab}>Tipo</th>
                <th className={cab}>Situação</th>
                <th className={cab}>Leitura</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ v, n }) => (
                <tr key={`${v.id}-${n.id}`} className={`border-t ${semNumeroNF(n) ? "nf-sem-numero" : ""}`}>
                  <td className={cel} data-label="Data">{fmtDataCheio(v.data)}</td>
                  <td className={cel} data-label="Veículo"><PlacaVeiculo texto={v.veiculo} mini /></td>
                  <td className={cel} data-label="Motorista"><span className="block truncate" title={v.motorista}>{v.motorista || "—"}</span></td>
                  <td className={`${cel} font-bold`} data-label="Nota">{n.nf || "—"}</td>
                  <td className={cel} data-label="Cliente / Local">
                    <div className="flex flex-col items-center gap-1 text-center">
                      <span className="line-clamp-2 break-words font-semibold" style={{ fontSize: clienteFonte(n.cliente || "") }} title={n.cliente}>{n.cliente || "—"}</span>
                      {n.local ? (
                        <LocalEntrega local={n.local} />
                      ) : (
                        <span className="break-words text-xs text-muted-foreground" title={n.tipo}>
                          {n.tipo || "—"}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={cel} data-label="Qtde">{n.qtde || 0}</td>
                  <td className={`${cel} font-bold`} data-label="Peso">{kg(Number(n.peso) || 0)}</td>
                  <td className={cel} data-label="Tipo">{n.tipoDocumento === "ORÇAMENTO" ? "ORÇ." : "NF"}</td>
                  <td className={cel} data-label="Situação">
                    <ListaSuspensa compacto ariaLabel={`Situação da nota ${n.nf}`}
                      valor={situacoesNota(n).join(" / ")} opcoes={listas.situacao}
                      aoMudar={(sel) => onAlterarSituacao(v, n, sel.split(" / ").filter(Boolean))}
                      aoAdicionar={onAdicionarSituacao}
                      placeholder="Pendente" rotuloBusca="Pesquisar situação..." rotuloNovo="Nova situação"
                      permitirNovo multiplo mensagemSucesso="Adicionado com sucesso" />
                  </td>
                  <td className={cel} data-label="Leitura">
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {n.ocr?.status === "lido" && <span className="ocr-badge ocr-badge-ok" title={n.ocr.codigo}>{chaveResumida(n.ocr.codigo)}</span>}
                      {n.ocr?.status === "sem-codigo" && <span className="ocr-badge ocr-badge-aviso">Sem código</span>}
                      {n.ocr?.status === "orcamento" && <span className="ocr-badge ocr-badge-orcamento">Orçamento lido</span>}
                      {n.ocr?.status === "erro" && <span className="ocr-badge ocr-badge-aviso" title={n.ocr.detalhes}>Erro</span>}
                      {(!n.ocr || n.ocr.status === "nao-lido") && <span className="ocr-badge ocr-badge-pendente">Não lida</span>}
                      <Button size="icon" variant="ghost" className="h-7 w-7" title={n.ocr?.codigo ? "Reler código da DANFE" : "Ler código da DANFE"}
                        aria-label={`Ler código da nota ${n.nf || "sem número"}`}
                        onClick={() => setLendoNota(`${v.id}|${n.id}`)}><ScanLine className="h-3.5 w-3.5" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 font-black">
              <tr>
                <td colSpan={5} className="py-2 text-center">Total</td>
                <td className="text-center" data-label="Qtde total">{total.qtde}</td>
                <td className="text-center" data-label="Peso total">{kg(total.peso)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
          {linhas.length === 0 && <p className="py-8 text-center text-muted-foreground">Nenhuma nota encontrada.</p>}
        </CardContent>
      </Card>
      {linhaLendo && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-3 sm:p-6" role="dialog" aria-modal="true"
          aria-label={`Leitura da nota ${linhaLendo.n.nf || "sem número"}`} onClick={() => setLendoNota("")}>
          <div className="mx-auto max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <Suspense fallback={<Carregando />}><LeitorDanfe
              listas={listas}
              somenteCodigo
              titulo={`${linhaLendo.n.tipoDocumento === "ORÇAMENTO" ? "Orçamento" : "Nota"} ${linhaLendo.n.nf || "sem número"}`}
              descricao={linhaLendo.n.tipoDocumento === "ORÇAMENTO"
                ? "Leia o orçamento para conferir os campos; sem código de barras, use o Cadastro para salvar."
                : "Leia a DANFE para guardar a chave e o recorte desta nota. Ctrl+V, arquivo, PDF, XML ou captura da janela."}
              rotuloAplicar="Salvar leitura"
              aoFechar={() => setLendoNota("")}
              onAplicar={async (resultado) => {
                await onAtualizarOcr(linhaLendo.v, linhaLendo.n, resultado);
                setLendoNota("");
              }}
            /></Suspense>
          </div>
        </div>
      )}
    </div>
  );
}

/** Suspensa com busca para escolher itens já cadastrados em Locais de entrega. */
function SeletorLocaisViagem({ opcoes, selecionados, onAdicionar }: { opcoes: string[]; selecionados: string[]; onAdicionar: (valor: string) => void }) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const filtradas = opcoes.filter((o) => !busca || o.toLocaleUpperCase("pt-BR").includes(busca.toLocaleUpperCase("pt-BR")));
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-start font-normal"><Search className="mr-2 h-4 w-4 shrink-0" /> Selecionar de Locais de entrega</Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(24rem,calc(100vw-2rem))] space-y-2">
        <div className="relative">
          <Input className="uppercase pr-9" placeholder="Pesquisar local de entrega..." value={busca} onChange={(e) => setBusca(e.target.value.toUpperCase())} />
          {busca && (
            <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setBusca("")} title="Limpar pesquisa" aria-label="Limpar pesquisa"><BrushCleaning className="h-4 w-4" /></button>
          )}
        </div>
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {filtradas.length === 0 && <p className="text-sm text-muted-foreground">Nenhum local encontrado.</p>}
          {filtradas.map((o) => {
            const jaExiste = selecionados.includes(o);
            return (
              <button key={o} type="button" disabled={jaExiste} onClick={() => { onAdicionar(o); setBusca(""); setAberto(false); }}
                className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-50">
                <LocalEntrega local={o} className="min-w-0" />{jaExiste && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function GerenciarListas({ listas, onChange }: { listas: Listas; onChange: (l: Listas) => void }) {
  const [txt, setTxt] = useState<Record<string, string>>({});
  const [editando, setEditando] = useState<{ chave: keyof Listas; original: string; valor: string } | null>(null);
  const grupos: [keyof Listas, string][] = [["veiculo", "Veículos (placa)"], ["motorista", "Motoristas"], ["ajudante", "Ajudantes"], ["faturadaPor", "Faturada por"], ["produto", "Produtos"], ["local", "Locais de entrega"], ["localViagem", "Locais de viagens"], ["abastecimento", "Locais de abastecimento"], ["formaPagamento", "Formas de pagamento"], ["situacao", "Situações de conferência"]];
  const valorFinal = (k: keyof Listas, bruto: string) => {
    const v = bruto.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");
    return k === "veiculo" ? formatarPlaca(v) : v;
  };
  const add = (k: keyof Listas) => {
    const v = valorFinal(k, txt[k] || "");
    if (!v) return; if (listas[k].includes(v)) { toast.error("Já existe na lista"); return; }
    onChange({ ...listas, [k]: ordenarAlfabetico([...listas[k], v]) }); setTxt({ ...txt, [k]: "" }); toast.success("Adicionado com sucesso");
  };
  const salvarEdicao = () => {
    if (!editando) return;
    const v = valorFinal(editando.chave, editando.valor);
    if (!v) { toast.error("Informe um valor"); return; }
    if (v !== editando.original && listas[editando.chave].includes(v)) { toast.error("Já existe na lista"); return; }
    onChange({ ...listas, [editando.chave]: ordenarAlfabetico(listas[editando.chave].map((x) => x === editando.original ? v : x)) });
    setEditando(null); toast.success("Item alterado com sucesso");
  };
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {grupos.map(([k, t]) => (
        <Card key={k} className="cartao-azul min-w-0"><CardHeader className="cartao-azul-cabecalho"><CardTitle>{t}</CardTitle></CardHeader>
          <CardContent className="cartao-azul-corpo space-y-3">
            {k === "localViagem" && (
              <SeletorLocaisViagem
                opcoes={listas.local}
                selecionados={listas.localViagem}
                onAdicionar={(valor) => {
                  if (listas.localViagem.includes(valor)) { toast.error("Já existe na lista"); return; }
                  onChange({ ...listas, localViagem: ordenarAlfabetico([...listas.localViagem, valor]) });
                  toast.success("Adicionado com sucesso");
                }}
              />
            )}
            <div className="flex gap-2"><Input value={txt[k] || ""} placeholder="Novo nome" className="uppercase" onChange={(e) => setTxt({ ...txt, [k]: e.target.value.toLocaleUpperCase("pt-BR") })} onKeyDown={(e) => e.key === "Enter" && add(k)} />
              <Button size="icon" className="h-10 w-10 shrink-0" onClick={() => add(k)} aria-label={`Adicionar ${t}`}><Plus className="h-4 w-4" /></Button></div>
            {listas[k].length === 0 && <p className="text-sm text-muted-foreground">Nenhum item ainda.</p>}
            <ul className="lista-itens space-y-1">{ordenarAlfabetico(listas[k]).map((o) => (
              <li key={o} className="flex items-center justify-between gap-2 rounded border px-3 py-1.5 text-sm">
                {editando?.chave === k && editando.original === o ? (
                  <>
                    <Input autoFocus className="h-8 uppercase" value={editando.valor} onChange={(e) => setEditando({ ...editando, valor: e.target.value.toLocaleUpperCase("pt-BR") })}
                      onKeyDown={(e) => { if (e.key === "Enter") salvarEdicao(); if (e.key === "Escape") setEditando(null); }} />
                    <div className="flex shrink-0 items-center gap-1">
                      <Button size="icon" className="h-8 w-8" onClick={salvarEdicao} aria-label="Salvar edição"><Save className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditando(null)} aria-label="Cancelar edição"><X className="h-4 w-4" /></Button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1">{k === "veiculo" ? <PlacaVeiculo texto={o} /> : k === "motorista" ? <Motorista nome={o} /> : k === "ajudante" ? <Ajudante nome={o} /> : k === "local" ? <LocalEntrega local={o} /> : o}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setEditando({ chave: k, original: o, valor: o })} aria-label={`Editar ${o}`}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => onChange({ ...listas, [k]: listas[k].filter((x) => x !== o) })} aria-label={`Remover ${o}`}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </>
                )}
              </li>))}</ul>
          </CardContent></Card>
      ))}
    </div>
  );
}

