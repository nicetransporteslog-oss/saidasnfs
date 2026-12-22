import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, ComposedChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { abastecimentoPorVeiculo, formatarPlaca, itensCombustivel, nfsValidas, pesoPorCaminhao, pesoPorDia, pesoPorProduto, pesoViagem, resumoCombustivel, type Viagem } from "@/lib/viagens";
import { BrushCleaning, ExternalLink, FileText, Fuel, MapPin, Route, Scale, Share2, Truck, UserRound } from "lucide-react";
import { LocalEntrega, PlacaVeiculo } from "@/components/Identificacao";
import { toast } from "sonner";
import type { ResumoPesoDia } from "@/lib/compartilhar-dashboard";
import { useIsMobile } from "@/hooks/use-mobile";

/** Dashboard escuro no formato do arquivo dashboard_saidas_junho2026.html. */
const COR = {
  texto: "#ffffff", dim: "#ffffff", laranja: "#f07d00", laranja2: "#ffb703",
  aco: "#3e97ff", ok: "#50cd89", warn: "#ffc700", ruim: "#f1416c", grid: "rgba(20,25,33,0.12)",
};
/** Paleta do KPI de barras: verde, azul, amarelo, roxo e rosa (cores da referência). */
const CORES_BARRAS = ["#50CD89", "#3E97FF", "#FFC700", "#7239EA", "#F1416C"];
/** Fundos vibrantes com cor de texto escolhida para contraste. */
type TemaKpi = { fundo: string; texto: string };
const TEMA_PADRAO: TemaKpi = { fundo: "#002e5f", texto: "#ffffff" };
const TEMAS_KPI: TemaKpi[] = [
  { fundo: "#f07d00", texto: "#160a00" },
  { fundo: "#ffc700", texto: "#1a1200" },
  { fundo: "#3e97ff", texto: "#001a24" },
  { fundo: "#7239ea", texto: "#ffffff" },
  { fundo: "#50cd89", texto: "#062000" },
  { fundo: "#f1416c", texto: "#ffffff" },
];
const TEMA_VEICULO = { fundo: "#002e5f", texto: "#ffffff" };
const TEMA_MOTORISTA = { fundo: "#f1416c", texto: "#ffffff" };
/** Placas informadas para monitoramento, normalizadas com os aliases do sistema. */
const PLACAS_FROTA = [
  "BYY3J82", "DIP5A99", "ELO1A63", "FCV6G15", "FYQ-1G19", "GDI0C87", "GDY5H31", "GEN0F35",
  "GKB7H98", "HMT7D53", "STT5A83", "SUU-0I44", "SWF5E05", "TIZ9B37", "TKE4H18", "TLV3A89",
].map(formatarPlaca);

const fmt = (n: number, dec = 0) => Number(n).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const fmtKg = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2).replace(".", ",")} Mkg` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(".", ",")} t` : `${fmt(n)} kg`;
const texto = (s: string) => String(s ?? "").trim().toUpperCase() || "SEM INFORMAÇÃO";
/** Normaliza o local/cliente para agrupar grafias iguais uma única vez. */
const chaveLocal = (s: string) => texto(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s/\\-]+/g, " ").trim();
const clienteDaNota = (n: { cliente?: string; local?: string }) => texto(n.local || n.cliente || "");
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dica = { contentStyle: { background: "#1a202b", border: "1px solid #2a3341", borderRadius: 8, color: "#f2efe9", fontSize: 12 }, labelStyle: { color: "#f2efe9" }, itemStyle: { color: "#f2efe9" } };

/** Duração da troca de dígitos; mantida em sincronia com --kpi-dur em styles.css. */
const KPI_TROCA_MS = 260;
/** Duração da contagem inicial dos números, do zero até o valor final. */
const KPI_CONTA_MS = 1150;
/** useLayoutEffect evita mostrar o valor antigo antes de montar as duas camadas da troca. */
const usarEfeitoAntesDaPintura = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Quem pediu menos movimento não vê contagem nem animações longas. */
const semMovimento = () =>
  typeof window !== "undefined" &&
  (!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
    // Celular: contagem animada com rAF em vários KPIs trava a rolagem.
    !!window.matchMedia?.("(max-width: 767px)").matches);

/** Marca o bloco como visível quando ele entra na tela, com reserva de segurança. */
function usarRevelar<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setVisivel(true); return; }
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) { setVisivel(true); observador.disconnect(); }
      },
      { threshold: 0.2, rootMargin: "0px 0px -30px 0px" },
    );
    observador.observe(el);
    const reserva = window.setTimeout(() => setVisivel(true), 900);
    return () => { observador.disconnect(); window.clearTimeout(reserva); };
  }, []);
  return { ref, visivel };
}

/** Sobe de 0 até o valor final uma única vez, quando o card aparece na tela. */
function usarContagem(numero: number | undefined, ativar: boolean, formatar: ((n: number) => string) | undefined) {
  const [progresso, setProgresso] = useState(0);
  const jaContou = useRef(false);
  const formatarRef = useRef(formatar);
  formatarRef.current = formatar;

  useEffect(() => {
    if (jaContou.current || !ativar || numero === undefined || !formatarRef.current) return;
    jaContou.current = true;
    if (semMovimento()) { setProgresso(1); return; }
    let quadro = 0;
    const inicio = performance.now();
    const passo = (agora: number) => {
      const t = Math.min((agora - inicio) / KPI_CONTA_MS, 1);
      setProgresso(1 - Math.pow(1 - t, 3));
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [ativar, numero]);

  return progresso;
}

type EstadoNumeroKpi = { atual: string; anterior: string | null; direcao: 1 | -1; sequencia: number };

/** Troca suave de dígitos no estilo "number subtle change" da transitions.dev. */
function NumeroKpi({ valor, numero, texto = false, contar = false, formatar }: {
  valor: string; numero?: number; texto?: boolean; contar?: boolean; formatar?: (n: number) => string;
}) {
  const [estado, setEstado] = useState<EstadoNumeroKpi>(() => ({ atual: valor, anterior: null, direcao: 1, sequencia: 0 }));
  const numeroAnterior = useRef(numero);

  usarEfeitoAntesDaPintura(() => {
    setEstado((s) => {
      if (s.atual === valor) return s;
      const anteriorNumero = numeroAnterior.current;
      const direcao: 1 | -1 = numero !== undefined && anteriorNumero !== undefined && numero < anteriorNumero ? -1 : 1;
      numeroAnterior.current = numero;
      return { atual: valor, anterior: s.atual, direcao, sequencia: s.sequencia + 1 };
    });
  }, [valor, numero]);

  useEffect(() => {
    if (!estado.anterior) return;
    const sequencia = estado.sequencia;
    const timer = window.setTimeout(() => {
      setEstado((s) => (s.sequencia === sequencia ? { ...s, anterior: null } : s));
    }, KPI_TROCA_MS);
    return () => window.clearTimeout(timer);
  }, [estado.anterior, estado.sequencia]);

  const { atual, anterior, direcao, sequencia } = estado;
  const progresso = usarContagem(numero, contar && !texto, formatar);
  if (contar && !texto && numero !== undefined && formatar && progresso < 1) {
    return (
      <>
        <span className="dash-kpi-numero" aria-hidden="true">{formatar(numero * progresso)}</span>
        <span className="sr-only">{valor}</span>
      </>
    );
  }
  const animando = anterior !== null;
  const partes = texto ? [atual] : [...atual];
  const mesmaLargura = anterior !== null && anterior.length === atual.length;
  const anteriores = anterior && (texto || mesmaLargura) ? (texto ? [anterior] : [...anterior]) : [];

  return (
    <>
      <span
        className={`dash-kpi-numero${animando ? " is-animando" : ""}${texto ? " dash-kpi-numero-texto" : ""}`}
        style={{ "--kpi-dir": direcao } as CSSProperties}
        aria-hidden="true"
      >
        {partes.map((parte, indice) => {
          const parteAnterior = anteriores[indice];
          if (anterior !== null && !texto && parteAnterior === parte) {
            return <span key={indice}>{parte}</span>;
          }
          return (
            <span className="dash-kpi-slot" key={`${sequencia}-${indice}`}>
              {parteAnterior !== undefined && <span className="dash-kpi-numero-antigo">{parteAnterior}</span>}
              <span className="dash-kpi-numero-novo">{parte}</span>
            </span>
          );
        })}
      </span>
      <span className="sr-only">{atual}</span>
    </>
  );
}

type ClienteLinha = { empresa: string; peso: number; nfs: number; qtde: number };
type ChaveOrdem = keyof ClienteLinha;

function Painel({ titulo, hint, acao, children }: { titulo: string; hint?: string; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="dash-painel">
      <div className="dash-painel-cabecalho">
        <h3>{titulo}</h3>
        <div className="dash-painel-acoes">
          {hint && <span>{hint}</span>}
          {acao}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Campo de pesquisa do painel com ícone de vassoura para limpar. Texto e ícone se ajustam à tela. */
function CampoPesquisa({ valor, aoMudar, placeholder, ariaLabel }: { valor: string; aoMudar: (v: string) => void; placeholder: string; ariaLabel: string }) {
  const ico = "clamp(12px, calc(0.7vw + 8px), 16px)";
  return (
    <div className="dash-campo-pesquisa">
      <input type="search" className="vidro-campo" value={valor} onChange={(e) => aoMudar(e.target.value)} placeholder={placeholder} aria-label={ariaLabel} style={{ fontSize: "clamp(11px, calc(0.7vw + 7px), 13px)" }} />
      {valor && <button type="button" className="dash-btn-limpar" onClick={() => aoMudar("")} title="Limpar pesquisa" aria-label={`Limpar ${ariaLabel}`}><BrushCleaning style={{ width: ico, height: ico }} /></button>}
    </div>
  );
}

export default function DashboardExpedicao({ viagens, motoristasCadastrados, locaisViagem, abastecimentosProcessados }: { viagens: Viagem[]; motoristasCadastrados: string[]; locaisViagem: string[]; abastecimentosProcessados?: ReadonlySet<string> }) {
  const mobile = useIsMobile();
  const [busca, setBusca] = useState("");
  const [buscaLonga, setBuscaLonga] = useState("");
  const [buscaCombustivel, setBuscaCombustivel] = useState("");
  const [ordem, setOrdem] = useState<{ chave: ChaveOrdem; dir: 1 | -1 }>({ chave: "peso", dir: -1 });
  // Celular: tabelas longas viram centenas de cartões e travam a rolagem;
  // mostra as primeiras linhas e o resto só se ele tocar em mostrar todos.
  const [mostrarTudoRanking, setMostrarTudoRanking] = useState(false);
  // Celular: gráficos (Recharts) e tabelas NÃO montam ao abrir o Painel —
  // montar tudo de cara congela o toque no WebView. Só monta se ele tocar.
  const [mostrarPesado, setMostrarPesado] = useState(false);
  const [mostrarTudoLongas, setMostrarTudoLongas] = useState(false);

  const dados = useMemo(() => {
    const notas = viagens.flatMap((v) => nfsValidas(v).map((n) => ({ v, n })));
    const totalPeso = viagens.reduce((s, v) => s + pesoViagem(v), 0);
    const totalQtde = notas.reduce((s, { n }) => s + (Number(n.qtde) || 0), 0);
    const totalNfs = notas.length;
    const cadastrados = new Set(motoristasCadastrados.map((m) => texto(m)).filter((m) => m !== "SEM INFORMAÇÃO"));
    const motoristasComViagem = new Set(viagens.map((v) => texto(v.motorista)).filter((m) => cadastrados.has(m)));
    const motoristasComoAjudante = new Set(
      viagens.map((v) => texto(v.ajudante)).filter((m) => m !== "SEM INFORMAÇÃO" && m !== "—" && cadastrados.has(m)),
    );
    const motoristasAtivos = new Set([...motoristasComViagem, ...motoristasComoAjudante]);
    const motoristas = motoristasAtivos.size;
    const veiculos = new Set(viagens.map((v) => formatarPlaca(v.veiculo)).filter(Boolean)).size;
    const locaisPermitidos = new Set(locaisViagem.map(chaveLocal).filter(Boolean));
    const viagensLongas = viagens.filter((v) => !!v.viagemLonga
      && nfsValidas(v).some((n) => locaisPermitidos.has(chaveLocal(clienteDaNota(n)))));

    const clientes = new Map<string, ClienteLinha>();
    for (const { n } of notas) {
      const empresa = clienteDaNota(n);
      if (empresa === "SEM INFORMAÇÃO") continue;
      const chave = chaveLocal(empresa);
      const e = clientes.get(chave) ?? { empresa, peso: 0, nfs: 0, qtde: 0 };
      e.peso += Number(n.peso) || 0;
      e.nfs += 1;
      e.qtde += Number(n.qtde) || 0;
      clientes.set(chave, e);
    }
    const porCliente = [...clientes.values()].sort((a, b) => b.peso - a.peso);
    const clientesAtendidos = porCliente.filter((c) => c.peso > 0).length;

    const motoristaMap = new Map<string, { motorista: string; peso: number; nfs: number; viagens: number }>();
    for (const v of viagens) {
      const motorista = texto(v.motorista);
      const e = motoristaMap.get(motorista) ?? { motorista, peso: 0, nfs: 0, viagens: 0 };
      e.peso += pesoViagem(v);
      e.nfs += nfsValidas(v).length;
      e.viagens += 1;
      motoristaMap.set(motorista, e);
    }
    const porMotorista = [...motoristaMap.values()].sort((a, b) => b.peso - a.peso);
    const motoristaTop = [...porMotorista]
      .filter((m) => cadastrados.has(m.motorista) && m.viagens > 0)
      .sort((a, b) => b.viagens - a.viagens || b.peso - a.peso)[0];

    const porDia = pesoPorDia(viagens);
    // No painel, RETIRA e RETIRA DE PERFIL são computados como PERFIL.
    const produtosBrutos = pesoPorProduto(viagens);
    const mapaProdutos = new Map<string, { produto: string; peso: number; saida: number; viagens: number; nfs: number }>();
    for (const p of produtosBrutos) {
      const nome = ["RETIRA", "RETIRA DE PERFIL"].includes(chaveLocal(p.produto)) ? "PERFIL" : p.produto;
      const atual = mapaProdutos.get(nome) ?? { produto: nome, peso: 0, saida: 0, viagens: 0, nfs: 0 };
      atual.peso += p.peso; atual.saida += p.saida; atual.viagens += p.viagens; atual.nfs += p.nfs;
      mapaProdutos.set(nome, atual);
    }
    const porProduto = [...mapaProdutos.values()].sort((a, b) => b.peso - a.peso);
    const mapaVeiculos = new Map(pesoPorCaminhao(viagens).map((c) => [c.veiculo, c]));
    const porVeiculo = PLACAS_FROTA
      .map((veiculo) => mapaVeiculos.get(veiculo) ?? { veiculo, peso: 0, nfs: 0, viagens: 0 })
      .sort((a, b) => b.viagens - a.viagens || b.peso - a.peso || a.veiculo.localeCompare(b.veiculo, "pt-BR"));
    const veiculoTop = porVeiculo[0];

    const abastecimentoVeiculos = abastecimentoPorVeiculo(viagens, abastecimentosProcessados);
    const totalLitros = abastecimentoVeiculos.reduce((s, a) => s + a.litros, 0);
    const totalValor = abastecimentoVeiculos.reduce((s, a) => s + a.valor, 0);
    const totalAbastecimentos = abastecimentoVeiculos.reduce((s, a) => s + a.abastecimentos, 0);
    const combustivel = resumoCombustivel(viagens, abastecimentosProcessados);

    /** Texto pesquisável de cada veículo com abastecimento: placa, motorista, local, forma de pagamento e valores. */
    const textoCombustivel = new Map<string, string>();
    const processados = abastecimentosProcessados ?? new Set<string>();
    for (const v of viagens) {
      const itens = itensCombustivel(v, processados);
      if (!itens.length) continue;
      const placa = formatarPlaca(v.veiculo) || "-";
      const partes = [
        placa, v.motorista, v.localAbastecimento, v.formaPagamento,
        ...(v.abastecimentos ?? []).flatMap((a) => [a.local, a.formaPagamento]),
        ...itens.flatMap((i) => [fmt(i.litros, 3), fmt(i.valor, 2)]),
      ].filter(Boolean);
      textoCombustivel.set(placa, `${textoCombustivel.get(placa) ?? ""} ${partes.join(" ")}`);
    }

    return { notas, totalPeso, totalQtde, totalNfs, motoristas, motoristasComoAjudante: motoristasComoAjudante.size, veiculos, viagensLongas,
      porCliente, clientesAtendidos, porMotorista, motoristaTop, porDia, porProduto, porVeiculo, veiculoTop,
      abastecimentoVeiculos, totalLitros, totalValor, totalAbastecimentos, combustivel, textoCombustivel };
  }, [viagens, motoristasCadastrados, locaisViagem, abastecimentosProcessados]);

  const linhas = useMemo(() => {
    const q = busca.trim().toLocaleLowerCase("pt-BR");
    return dados.porCliente
      .filter((c) => !q || c.empresa.toLocaleLowerCase("pt-BR").includes(q))
      .sort((a, b) => {
        const av = a[ordem.chave]; const bv = b[ordem.chave];
        return typeof av === "string" && typeof bv === "string"
          ? ordem.dir * av.localeCompare(bv, "pt-BR")
          : ordem.dir * ((av as number) - (bv as number));
      });
  }, [dados.porCliente, busca, ordem]);

  const linhasLongas = useMemo(() => {
    const q = buscaLonga.trim().toLocaleLowerCase("pt-BR");
    const permitidos = new Set(locaisViagem.map(chaveLocal).filter(Boolean));
    const locaisDaViagem = (v: Viagem) => {
      const encontrados = new Map<string, string>();
      for (const n of nfsValidas(v)) {
        const local = clienteDaNota(n);
        const chave = chaveLocal(local);
        if (local !== "SEM INFORMAÇÃO" && (!permitidos.size || permitidos.has(chave))) encontrados.set(chave, local);
      }
      return [...encontrados.values()].join(" / ") || "—";
    };
    return dados.viagensLongas
      .map((v) => ({ v, local: locaisDaViagem(v) }))
      .filter(({ v, local }) => !q || [v.motorista, v.veiculo, local, v.ajudante]
        .some((campo) => texto(campo).toLocaleLowerCase("pt-BR").includes(q)))
      .sort((a, b) => b.v.data.localeCompare(a.v.data));
  }, [dados.viagensLongas, buscaLonga, locaisViagem]);

  /** Busca do card de combustível: placa, motorista, local, pagamento ou valores. */
  const veiculosCombustivel = useMemo(() => {
    const q = buscaCombustivel.trim().toLocaleLowerCase("pt-BR");
    if (!q) return dados.abastecimentoVeiculos;
    return dados.abastecimentoVeiculos.filter((a) =>
      `${a.veiculo} ${dados.textoCombustivel.get(a.veiculo) ?? ""}`.toLocaleLowerCase("pt-BR").includes(q));
  }, [dados.abastecimentoVeiculos, dados.textoCombustivel, buscaCombustivel]);

  const alternarOrdem = (chave: ChaveOrdem) =>
    setOrdem((o) => ({ chave, dir: o.chave === chave ? (o.dir === -1 ? 1 : -1) : -1 }));
  const maxCliente = Math.max(...dados.porCliente.map((c) => c.peso), 1);

  const resumoImagem: ResumoPesoDia = {
    linhas: dados.porDia,
    totalPeso: dados.totalPeso,
    totalNfs: dados.totalNfs,
    totalQtde: dados.totalQtde,
    viagens: viagens.length,
    clientes: dados.clientesAtendidos,
    motoristas: dados.motoristas,
  };

  const compartilharPesoPorDia = async () => {
    try {
      const { imagemPesoPorDia } = await import("@/lib/compartilhar-dashboard");
      const blob = await imagemPesoPorDia(resumoImagem);
      const nome = `peso-expedido-${new Date().toISOString().slice(0, 10)}.png`;
      const arquivo = new File([blob], nome, { type: "image/png" });
      if (navigator.canShare?.({ files: [arquivo] })) {
        try { await navigator.share({ files: [arquivo] }); return; }
        catch (e) { if ((e as Error).name === "AbortError") return; }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = nome; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      window.open("https://web.whatsapp.com/", "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Não foi possível gerar a imagem do resumo.");
    }
  };

  const abrirImagemNoNavegador = async () => {
    const janela = window.open("", "_blank");
    if (!janela) { toast.error("Pop-up bloqueado. Permita pop-ups para abrir a imagem."); return; }
    try {
      const { imagemPesoPorDia } = await import("@/lib/compartilhar-dashboard");
      const blob = await imagemPesoPorDia(resumoImagem);
      const url = URL.createObjectURL(blob);
      janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Peso expedido por dia</title>
      <style>html,body{margin:0;background:#080b1a;display:flex;justify-content:center}img{display:block;max-width:100%;height:auto}</style>
      </head><body><img src="${url}" alt="Peso expedido por dia"></body></html>`);
      janela.document.close();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      janela.close();
      toast.error("Não foi possível abrir a imagem no navegador.");
    }
  };

  const combustivel = dados.combustivel;
  const precoMedio = combustivel.litros ? combustivel.valor / combustivel.litros : 0;
  const litrosPorAbastecimento = combustivel.abastecimentos ? combustivel.litros / combustivel.abastecimentos : 0;
  const valorPorAbastecimento = combustivel.abastecimentos ? combustivel.valor / combustivel.abastecimentos : 0;
  const veiculoCombustivelTop = dados.abastecimentoVeiculos[0];
  const motoristaCombustivelTop = combustivel.motoristaTop;

  /** Cada bloco de cards anima quando entra na tela; a contagem espera os dados chegarem. */
  const temDados = viagens.length > 0;
  const blocoKpis = usarRevelar<HTMLDivElement>();
  const blocoCombustivel = usarRevelar<HTMLDivElement>();
  const blocoVerticais = usarRevelar<HTMLDivElement>();

  return (
    <div className="dash-exp">
      <div className="dash-exp-corpo">
        <div className="dash-kpis" ref={blocoKpis.ref}>
          {[
            { Icone: Scale, rotulo: "Peso Total Transportado", valor: fmt(dados.totalPeso), numero: dados.totalPeso, unidade: "kg", rodape: `${fmt(dados.totalPeso / 1000, 1)} toneladas no período`, formatar: (n: number) => fmt(n) },
            { Icone: FileText, rotulo: "Notas Fiscais", valor: fmt(dados.totalNfs), numero: dados.totalNfs, unidade: "NFs", rodape: `${fmt(dados.totalQtde)} volumes movimentados`, formatar: (n: number) => fmt(n) },
            { Icone: Truck, rotulo: "Entregas Realizadas", valor: fmt(viagens.length), numero: viagens.length, unidade: "entregas", rodape: `${fmtKg(dados.totalPeso / Math.max(viagens.length, 1))} em média por entrega`, formatar: (n: number) => fmt(n) },
            { Icone: UserRound, rotulo: "Motoristas Ativos", valor: fmt(dados.motoristas), numero: dados.motoristas, unidade: "", rodape: `${dados.veiculos} veículos em operação${dados.motoristasComoAjudante ? ` · ${dados.motoristasComoAjudante} motorista(s) também como ajudante` : ""}`, formatar: (n: number) => fmt(n) },
            { Icone: MapPin, rotulo: "Clientes Atendidos", valor: fmt(dados.clientesAtendidos), numero: dados.clientesAtendidos, unidade: "", rodape: "locais distintos com peso computado", formatar: (n: number) => fmt(n) },
            { Icone: Route, rotulo: "Viagens Longas", valor: fmt(dados.viagensLongas.length), numero: dados.viagensLongas.length, unidade: "", rodape: `${fmtKg(dados.viagensLongas.reduce((s, v) => s + pesoViagem(v), 0))} · só locais da lista`, formatar: (n: number) => fmt(n) },
          ].map((k, i) => {
            const Icone = k.Icone;
            const tema = TEMAS_KPI[i] ?? TEMA_PADRAO;
            return (
              <div key={k.rotulo} className={`dash-kpi${blocoKpis.visivel ? " is-visivel" : ""}`} style={{ background: tema.fundo, color: tema.texto, "--kpi-indice": i, "--kpi-cor": tema.fundo } as CSSProperties}>
                <p className="dash-kpi-rotulo"><Icone size={13} aria-hidden="true" /> {k.rotulo}</p>
                <p className="dash-kpi-valor"><NumeroKpi valor={k.valor} numero={k.numero} contar={blocoKpis.visivel && temDados} formatar={k.formatar} /><span>{k.unidade}</span></p>
                <p className="dash-kpi-rodape">{k.rodape}</p>
              </div>
            );
          })}
        </div>

        <div className={`dash-kpi dash-kpi-combustivel${blocoCombustivel.visivel ? " is-visivel" : ""}`} ref={blocoCombustivel.ref} style={{ background: "linear-gradient(110deg, #f07d00, #ffb703)", color: "#160a00", "--kpi-indice": 0, "--kpi-cor": "#f07d00" } as CSSProperties}>
          <div className="dash-combustivel-destaque">
            <p className="dash-kpi-rotulo"><Fuel size={14} aria-hidden="true" /> Combustível — todas as informações</p>
            <p className="dash-kpi-valor"><NumeroKpi valor={fmt(combustivel.litros, 2)} numero={combustivel.litros} contar={blocoCombustivel.visivel && temDados} formatar={(n) => fmt(n, 2)} /><span>L</span></p>
            <p className="dash-kpi-rodape">{fmt(combustivel.valor, 2)} reais · {fmt(combustivel.abastecimentos)} abastecimento(s)</p>
          </div>
          <div className="dash-combustivel-detalhes">
            <div><span>Preço médio</span><strong>R$ {fmt(precoMedio, 2)}/L</strong></div>
            <div><span>Litros por abastecimento</span><strong>{fmt(litrosPorAbastecimento, 2)} L</strong></div>
            <div><span>Valor por abastecimento</span><strong>R$ {fmt(valorPorAbastecimento, 2)}</strong></div>
            <div><span>KM informados</span><strong>{fmt(combustivel.km)} km</strong></div>
            <div><span>Veículo mais abastecido</span><strong>{formatarPlaca(veiculoCombustivelTop?.veiculo ?? "") || "—"} · {fmt(veiculoCombustivelTop?.litros ?? 0, 2)} L · {fmt(veiculoCombustivelTop?.abastecimentos ?? 0)} abast.</strong></div>
            <div><span>Motorista com mais litros</span><strong>{motoristaCombustivelTop?.motorista ?? "SEM MOTORISTA"} · {fmt(motoristaCombustivelTop?.litros ?? 0, 2)} L</strong></div>
          </div>
        </div>

        {mobile && !mostrarPesado ? (
          <button type="button" className="vidro-botao dash-btn-compartilhar" style={{ width: "100%", minHeight: 48 }} onClick={() => setMostrarPesado(true)}>
            Mostrar gráficos e tabelas
          </button>
        ) : (
        <>
        <div className="dash-grade dash-grade-2">
          <Painel
            titulo="Peso Transportado por Dia (kg)"
            hint="barra = peso · linha = viagens"
            acao={<>
              <button type="button" className="vidro-botao dash-btn-compartilhar" onClick={compartilharPesoPorDia} title="Compartilhar imagem com o peso expedido por dia"><Share2 size={14} /> Compartilhar imagem</button>
              <button type="button" className="vidro-botao dash-btn-abrir-imagem" onClick={abrirImagemNoNavegador} title="Abrir a imagem em uma nova aba do navegador"><ExternalLink size={14} /> Abrir imagem</button>
            </>}
          >
            <div className="dash-grafico altura-280">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dados.porDia} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={COR.grid} vertical={false} />
                  <XAxis dataKey="data" tickFormatter={diaCurto} tick={{ fill: "#3f4254", fontSize: mobile ? 9 : 10 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="peso" tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fill: "#3f4254", fontSize: mobile ? 9 : 10 }} axisLine={false} tickLine={false} width={mobile ? 34 : 42} />
                  <YAxis yAxisId="viagens" orientation="right" allowDecimals={false} tick={{ fill: "#3f4254", fontSize: mobile ? 9 : 10 }} axisLine={false} tickLine={false} width={mobile ? 24 : 28} />
                  <Tooltip {...dica} formatter={(valor: number, nome: string) => [nome === "Viagens" ? fmt(valor) : fmt(valor, 2), nome]} />
                  <Legend wrapperStyle={{ color: "#3f4254", fontSize: mobile ? 10 : 11 }} />
                  <Bar yAxisId="peso" dataKey="peso" name="Peso (kg)" radius={[4, 4, 0, 0]} isAnimationActive={!mobile}>
                    {dados.porDia.map((_, i) => <Cell key={i} fill={CORES_BARRAS[i % CORES_BARRAS.length]} />)}
                  </Bar>
                  <Line yAxisId="viagens" type="monotone" dataKey="viagens" name="Viagens" stroke={COR.aco} strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={!mobile} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Painel>

          <div className="dash-kpis-vertical" ref={blocoVerticais.ref}>
            <div className={`dash-kpi${blocoVerticais.visivel ? " is-visivel" : ""}`} style={{ background: TEMA_VEICULO.fundo, color: TEMA_VEICULO.texto, "--kpi-indice": 0, "--kpi-cor": TEMA_VEICULO.fundo } as CSSProperties}>
              <p className="dash-kpi-rotulo"><Truck size={13} aria-hidden="true" /> Veículo com mais viagens</p>
              <p className="dash-kpi-valor"><NumeroKpi valor={dados.veiculoTop?.veiculo ?? "—"} texto /></p>
              <p className="dash-kpi-rodape">{fmt(dados.veiculoTop?.viagens ?? 0)} viagem(ns) · {fmtKg(dados.veiculoTop?.peso ?? 0)} em NFs</p>
            </div>
            <div className={`dash-kpi${blocoVerticais.visivel ? " is-visivel" : ""}`} style={{ background: TEMA_MOTORISTA.fundo, color: TEMA_MOTORISTA.texto, "--kpi-indice": 1, "--kpi-cor": TEMA_MOTORISTA.fundo } as CSSProperties}>
              <p className="dash-kpi-rotulo"><UserRound size={13} aria-hidden="true" /> Motorista com mais viagens</p>
              <p className="dash-kpi-valor dash-kpi-valor-texto"><NumeroKpi valor={dados.motoristaTop?.motorista ?? "—"} texto /></p>
              <p className="dash-kpi-rodape">{fmt(dados.motoristaTop?.viagens ?? 0)} viagem(ns) · {fmtKg(dados.motoristaTop?.peso ?? 0)} em NFs</p>
            </div>
          </div>
        </div>

        <div className="dash-grade dash-grade-3">
          <Painel titulo="Peso por Cliente — Top 15" hint="por local de entrega · kg transportados">
            <div className="dash-grafico altura-320">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dados.porCliente.slice(0, 15)} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={COR.grid} horizontal={false} />
                  <XAxis type="number" tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fill: "#3f4254", fontSize: mobile ? 9 : 10 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="empresa" width={mobile ? 78 : 112} tick={{ fill: "#3f4254", fontSize: mobile ? 9 : 9.5 }} axisLine={false} tickLine={false} />
                  <Tooltip {...dica} formatter={(valor: number) => [fmt(valor, 2), "Peso (kg)"]} />
                  <Bar dataKey="peso" radius={[0, 4, 4, 0]} barSize={13} isAnimationActive={!mobile}>
                    {dados.porCliente.slice(0, 15).map((_, i) => <Cell key={i} fill={CORES_BARRAS[i % CORES_BARRAS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Painel>

          <Painel titulo="Peso por Motorista" hint="kg transportados">
            <div className="dash-grafico altura-320">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dados.porMotorista.slice(0, 15)} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={COR.grid} horizontal={false} />
                  <XAxis type="number" tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fill: "#3f4254", fontSize: mobile ? 9 : 10 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="motorista" width={mobile ? 70 : 92} tick={{ fill: "#3f4254", fontSize: mobile ? 9 : 10 }} axisLine={false} tickLine={false} />
                  <Tooltip {...dica} formatter={(valor: number, _nome: string, props: { payload?: { viagens?: number } }) => [fmt(valor, 2), `Peso (kg) · ${props.payload?.viagens ?? 0} viagem(ns)`]} />
                  <Bar dataKey="peso" radius={[0, 4, 4, 0]} barSize={13} isAnimationActive={!mobile}>
                    {dados.porMotorista.slice(0, 15).map((_, i) => <Cell key={i} fill={CORES_BARRAS[i % CORES_BARRAS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Painel>

          <Painel titulo="Mix de Produto" hint="% do peso total">
            <div className="dash-grafico altura-320">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={dados.porProduto} dataKey="peso" nameKey="produto" outerRadius="76%" stroke="#1e2530" strokeWidth={3} isAnimationActive={!mobile}>
                    {dados.porProduto.map((p, i) => <Cell key={p.produto} fill={[COR.laranja, COR.aco, COR.warn, COR.ok][i % 4]} />)}
                  </Pie>
                  <Tooltip {...dica} formatter={(valor: number) => fmtKg(valor)} />
                  <Legend wrapperStyle={{ color: "#3f4254", fontSize: mobile ? 9 : 10 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Painel>
        </div>

        <Painel titulo={`Caminhões com mais viagens — ${PLACAS_FROTA.length} placas monitoradas`} hint="viagens no topo · peso em kg na barra">
          <div className="dash-grafico altura-280">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dados.porVeiculo} margin={{ top: mobile ? 18 : 24, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={COR.grid} vertical={false} />
                <XAxis dataKey="veiculo" tick={{ fill: "#3f4254", fontSize: mobile ? 8 : 9.5, textAnchor: "end" }} angle={mobile ? -50 : 0} textAnchor="end" interval={0} height={mobile ? 88 : 52} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fill: "#3f4254", fontSize: mobile ? 9 : 10 }} axisLine={false} tickLine={false} width={mobile ? 34 : 42} />
                <Tooltip {...dica} formatter={(valor: number, _nome: string, props: { payload?: { viagens?: number; nfs?: number } }) => [fmt(valor, 2), `Peso (kg) · ${props.payload?.viagens ?? 0} viagem(ns) · ${props.payload?.nfs ?? 0} NFs`]} />
                <Bar dataKey="peso" radius={[5, 5, 0, 0]} maxBarSize={34} isAnimationActive={!mobile}>
                  {dados.porVeiculo.map((_, i) => <Cell key={i} fill={CORES_BARRAS[i % CORES_BARRAS.length]} />)}
                  <LabelList dataKey="viagens" position="top" fill="#3f4254" fontSize={mobile ? 9 : 11} fontWeight={700} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Painel>

        <Painel titulo="Combustível abastecido por veículo" hint={`${fmt(dados.totalLitros, 2)} L · ${fmt(dados.totalValor, 2)} reais · ${fmt(dados.totalAbastecimentos)} abastecimento(s)${buscaCombustivel ? ` · ${veiculosCombustivel.length} de ${dados.abastecimentoVeiculos.length} veículo(s)` : ""}`}>
          <div className="dash-tabela-controles">
            <CampoPesquisa valor={buscaCombustivel} aoMudar={setBuscaCombustivel} placeholder="Buscar veículo, motorista, local ou valor..." ariaLabel="Pesquisar abastecimento por combustível" />
          </div>
          <div className="dash-tabela-rolagem lista-cartoes">
            <table className="dash-tabela">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Veículo</th>
                  <th className="num">Litros</th>
                  <th className="num">Valor (R$)</th>
                  <th className="num">Abast.</th>
                  <th>Participação</th>
                </tr>
              </thead>
              <tbody>
                {veiculosCombustivel.map((a, i) => (
                  <tr key={a.veiculo}>
                    <td data-label="Posição">{i + 1}º</td>
                    <td data-label="Veículo"><PlacaVeiculo texto={a.veiculo} mini /></td>
                    <td className="num" data-label="Litros">{fmt(a.litros, 2)} L</td>
                    <td className="num" data-label="Valor (R$)">{fmt(a.valor, 2)}</td>
                    <td className="num" data-label="Abastecimentos">{fmt(a.abastecimentos)}</td>
                    <td data-label="Participação">
                      <div className="dash-barra-linha">
                        <span className="dash-barra"><i style={{ width: `${dados.totalLitros ? (a.litros / dados.totalLitros) * 100 : 0}%` }} /></span>
                        <span className="dash-barra-pct">{dados.totalLitros ? fmt((a.litros / dados.totalLitros) * 100, 1) : "0,0"}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                {veiculosCombustivel.length === 0 && <tr><td colSpan={6} className="dash-vazio">{buscaCombustivel ? "Nenhum abastecimento encontrado para esta pesquisa." : "Nenhum abastecimento registrado no período."}</td></tr>}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2} data-label="Total">Total</td>
                  <td className="num" data-label="Litros">{fmt(dados.totalLitros, 2)} L</td>
                  <td className="num" data-label="Valor (R$)">{fmt(dados.totalValor, 2)}</td>
                  <td className="num" data-label="Abastecimentos">{fmt(dados.totalAbastecimentos)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </Painel>

        <Painel titulo="Viagens Longas — Pesquisa por Motorista" hint={locaisViagem.length ? `${linhasLongas.length} viagem(ns) · locais da lista` : "Cadastre Locais de Viagens na aba Listas"}>
          <div className="dash-tabela-controles">
            <CampoPesquisa valor={buscaLonga} aoMudar={setBuscaLonga} placeholder="Buscar motorista, placa, local ou ajudante..." ariaLabel="Buscar viagem longa por motorista" />
          </div>
          <div className="dash-tabela-rolagem lista-cartoes">
            <table className="dash-tabela">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Veículo</th>
                  <th>Motorista</th>
                  <th>Ajudante</th>
                  <th>Local</th>
                  <th className="num">NFs</th>
                  <th className="num">Peso (kg)</th>
                </tr>
              </thead>
              <tbody>
                {(mobile && !mostrarTudoLongas ? linhasLongas.slice(0, 30) : linhasLongas).map(({ v, local }) => (
                  <tr key={v.id}>
                    <td data-label="Data">{v.data.split("-").reverse().join("/")}</td>
                    <td data-label="Veículo"><PlacaVeiculo texto={v.veiculo} mini /></td>
                    <td data-label="Motorista">{texto(v.motorista)}</td>
                    <td data-label="Ajudante">{v.ajudante || "—"}</td>
                    <td data-label="Local"><LocalEntrega local={local} /></td>
                    <td className="num" data-label="NFs">{fmt(nfsValidas(v).length)}</td>
                    <td className="num" data-label="Peso (kg)">{fmt(pesoViagem(v), 2)}</td>
                  </tr>
                ))}
                {linhasLongas.length === 0 && <tr><td colSpan={7} className="dash-vazio">Nenhuma viagem longa encontrada.</td></tr>}
              </tbody>
            </table>
          </div>
          {mobile && !mostrarTudoLongas && linhasLongas.length > 30 && (
            <button type="button" className="vidro-botao dash-btn-compartilhar" onClick={() => setMostrarTudoLongas(true)}>
              Mostrar todas as {linhasLongas.length} viagens longas
            </button>
          )}
        </Painel>

        <Painel titulo="Ranking Completo de Clientes/Locais por Peso Transportado" hint={`${linhas.length} local(is) distinto(s)`}>
          <div className="dash-tabela-controles">
            <CampoPesquisa valor={busca} aoMudar={setBusca} placeholder="Buscar cliente ou local..." ariaLabel="Buscar cliente ou local" />
          </div>
          <div className="dash-ordenacao-mobile" aria-label="Ordenar ranking">
            {([
              ["empresa", "Cliente / Local"], ["peso", "Peso"], ["nfs", "NFs"], ["qtde", "Qtde. Volumes"],
            ] as const).map(([chave, rotulo]) => (
              <button key={chave} type="button" onClick={() => alternarOrdem(chave)}>
                {rotulo}{ordem.chave === chave ? (ordem.dir === -1 ? " ↓" : " ↑") : ""}
              </button>
            ))}
          </div>
          <div className="dash-tabela-rolagem lista-cartoes">
            <table className="dash-tabela">
              <thead>
                <tr>
                  <th onClick={() => alternarOrdem("empresa")}>Cliente / Local</th>
                  <th className="num" onClick={() => alternarOrdem("peso")}>Peso (kg)</th>
                  <th className="num" onClick={() => alternarOrdem("nfs")}>NFs</th>
                  <th className="num" onClick={() => alternarOrdem("qtde")}>Qtde. Volumes</th>
                  <th>Participação</th>
                </tr>
              </thead>
              <tbody>
                {(mobile && !mostrarTudoRanking ? linhas.slice(0, 30) : linhas).map((c) => (
                  <tr key={c.empresa}>
                    <td data-label="Cliente / Local">{c.empresa}</td>
                    <td className="num" data-label="Peso (kg)">{fmt(c.peso, 2)}</td>
                    <td className="num" data-label="NFs">{fmt(c.nfs)}</td>
                    <td className="num" data-label="Qtde. Volumes">{fmt(c.qtde)}</td>
                    <td data-label="Participação">
                      <div className="dash-barra-linha">
                        <span className="dash-barra"><i style={{ width: `${(c.peso / maxCliente) * 100}%` }} /></span>
                        <span className="dash-barra-pct">{dados.totalPeso ? fmt((c.peso / dados.totalPeso) * 100, 1) : "0,0"}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                {linhas.length === 0 && <tr><td colSpan={5} className="dash-vazio">Nenhum cliente encontrado.</td></tr>}
              </tbody>
            </table>
          </div>
          {mobile && !mostrarTudoRanking && linhas.length > 30 && (
            <button type="button" className="vidro-botao dash-btn-compartilhar" onClick={() => setMostrarTudoRanking(true)}>
              Mostrar todos os {linhas.length} locais
            </button>
          )}
        </Painel>
        </>
        )}
      </div>
    </div>
  );
}
