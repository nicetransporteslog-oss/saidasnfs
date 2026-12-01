import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CloudRain, Construction, ExternalLink, Info, Route, Truck } from "lucide-react";
import {
  dataBR, diaSemanaPorData, finaisPorData, FONTE_RODIZIO, HORARIOS_RODIZIO,
  isoLocal, placasEmRodizio, proximoDiaComRodizio,
} from "@/lib/rodizio";
import { PLACAS_PROGRAMACAO } from "@/lib/programacao";
import { formatarPlaca } from "@/lib/viagens";

const rotulo = (finais: readonly number[]) => finais.length ? finais.join(" e ") : "—";

const LINK_CET_TRANSITO = "https://www.cetsp.com.br/transito-agora/.aspx";
const LINK_CET_INTERDICOES = "https://www.cetsp.com.br/noticias/.aspx";
const LINK_ARTESP = "https://ccm.artesp.sp.gov.br/rodovias/trafego";
const LINK_INMET = "https://alertas2.inmet.gov.br/";

type Clima = { precipitacao: number; codigo: number; probabilidade: number | null; hora: string };

type ClimaResposta = {
  current?: { precipitation?: number; weather_code?: number; time?: string };
  hourly?: { time?: string[]; precipitation_probability?: number[] };
};

/** Códigos WMO usados pelo Open-Meteo, resumidos para decisão de rota. */
function descricaoClima(codigo: number, precipitacao: number): string {
  if (codigo >= 95) return "TEMPESTADE";
  if (precipitacao > 0 || codigo >= 61) return "CHUVA";
  if (codigo >= 51) return "GAROA";
  if (codigo >= 45) return "NÉVOA";
  if (codigo >= 1) return "NUBLADO";
  return "SEM CHUVA";
}

const link = (href: string, children: string, title: string) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    title={title}
    className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-bold text-primary underline-offset-2 hover:underline"
  >
    {children} <ExternalLink className="h-3 w-3" />
  </a>
);

/** Informativo centralizado de SP: rodízio, chuva, interdições e rodovias (fora da impressão). */
export default function AvisoRodizio() {
  const [agora, setAgora] = useState(() => new Date());
  const [clima, setClima] = useState<Clima | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setAgora(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const controlador = new AbortController();
    const carregar = () => {
      fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=-23.5505&longitude=-46.6333&current=precipitation,weather_code&hourly=precipitation_probability&timezone=America%2FSao_Paulo&forecast_days=1",
        { signal: controlador.signal },
      )
        .then((resposta) => { if (!resposta.ok) throw new Error("clima indisponível"); return resposta.json() as Promise<ClimaResposta>; })
        .then((dados) => {
          const hora = dados.current?.time ?? "";
          const indice = dados.hourly?.time?.findIndex((t) => t >= hora) ?? -1;
          setClima({
            precipitacao: dados.current?.precipitation ?? 0,
            codigo: dados.current?.weather_code ?? 0,
            probabilidade: indice >= 0 ? (dados.hourly?.precipitation_probability?.[indice] ?? null) : null,
            hora,
          });
        })
        .catch(() => setClima(null));
    };
    carregar();
    const id = window.setInterval(carregar, 10 * 60_000);
    return () => { window.clearInterval(id); controlador.abort(); };
  }, []);

  const hoje = useMemo(() => isoLocal(agora), [agora]);
  const finais = finaisPorData(hoje);
  const afetadas = useMemo(() => placasEmRodizio(PLACAS_PROGRAMACAO, hoje).map(formatarPlaca), [hoje]);
  const proximo = useMemo(() => {
    const iso = proximoDiaComRodizio(hoje);
    return { iso, finais: finaisPorData(iso), placas: placasEmRodizio(PLACAS_PROGRAMACAO, iso).map(formatarPlaca) };
  }, [hoje]);

  const chuvoso = !!clima && (clima.precipitacao > 0 || clima.codigo >= 51);
  const chance = clima?.probabilidade === null || clima?.probabilidade === undefined ? null : `${Math.round(clima.probabilidade)}%`;

  return (
    <div className="mx-auto mt-2 w-full max-w-[1920px] px-3 no-print sm:px-5 lg:px-8">
      <section className="rounded-xl border-2 border-primary/40 bg-card/90 px-3 py-2 shadow-sm sm:px-4 sm:py-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-b border-border/50 pb-1.5">
          <h2 className="flex items-center gap-2 text-[13px] font-black uppercase tracking-wide text-primary sm:text-sm">
            <Info className="h-4 w-4" />Informativo São Paulo · trânsito e tempo
          </h2>
          <span className="text-[11px] font-bold uppercase text-muted-foreground">{diaSemanaPorData(hoje)} · {dataBR(hoje)}</span>
        </div>

        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-lg border border-border/60 bg-background/50 p-2 text-[11px] leading-snug">
            <h3 className="mb-1 flex items-center gap-1 text-[11px] font-black uppercase text-primary"><Truck className="h-3.5 w-3.5" />Rodízio municipal</h3>
            {finais.length ? (
              <>
                <p className="font-bold text-foreground">Finais {rotulo(finais)} · {HORARIOS_RODIZIO}</p>
                <p className={`mt-1 font-black ${afetadas.length ? "text-destructive" : "text-emerald-600"}`}>
                  {afetadas.length ? `${afetadas.length} placa(s): ${afetadas.join(", ")}` : "Nenhuma placa da frota afetada"}
                </p>
              </>
            ) : (
              <p className="font-bold text-foreground">
                Sem rodízio hoje · próximo {diaSemanaPorData(proximo.iso).toLowerCase()} ({dataBR(proximo.iso)}): finais {rotulo(proximo.finais)}
                {proximo.placas.length > 0 && ` · ${proximo.placas.length} placa(s): ${proximo.placas.join(", ")}`}
              </p>
            )}
            {link(FONTE_RODIZIO, "Regra da CET", "Regra oficial do rodízio municipal da CET de São Paulo")}
          </article>

          <article className="rounded-lg border border-border/60 bg-background/50 p-2 text-[11px] leading-snug">
            <h3 className="mb-1 flex items-center gap-1 text-[11px] font-black uppercase text-primary"><CloudRain className="h-3.5 w-3.5" />Chuva e alertas</h3>
            {clima ? (
              <p className="font-bold text-foreground">
                <span className={chuvoso ? "text-destructive" : "text-emerald-600"}>{descricaoClima(clima.codigo, clima.precipitacao)}</span>
                {" · "}{clima.precipitacao.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mm agora
                {chance ? ` · chance ${chance}` : ""}
                {clima.hora ? ` · ${clima.hora.slice(11, 16)}` : ""}
              </p>
            ) : (
              <p className="font-bold text-foreground">Chuva: dados indisponíveis no momento. Consulte os avisos oficiais antes de sair.</p>
            )}
            <p className="mt-1 text-muted-foreground">Chuva forte reduz a aderência e pode alagar vias e viadutos.</p>
            {link(LINK_INMET, "Avisos INMET", "Avisos meteorológicos oficiais do INMET")}
          </article>

          <article className="rounded-lg border border-border/60 bg-background/50 p-2 text-[11px] leading-snug">
            <h3 className="mb-1 flex items-center gap-1 text-[11px] font-black uppercase text-primary"><Construction className="h-3.5 w-3.5" />Interdições e vias</h3>
            <p className="font-bold text-foreground">Marginais Tietê/Pinheiros, 23 de Maio, Av. do Estado e Radial Leste: confirme bloqueios e desvios antes da saída.</p>
            <div className="flex flex-wrap gap-x-3">
              {link(LINK_CET_TRANSITO, "CET: trânsito agora", "Mapa de lentidão e ocorrências da CET em tempo real")}
              {link(LINK_CET_INTERDICOES, "Interdições", "Últimas notícias da CET sobre interdições e alterações de circulação")}
            </div>
          </article>

          <article className="rounded-lg border border-border/60 bg-background/50 p-2 text-[11px] leading-snug">
            <h3 className="mb-1 flex items-center gap-1 text-[11px] font-black uppercase text-primary"><Route className="h-3.5 w-3.5" />Rodovias em SP</h3>
            <p className="font-bold text-foreground">Anhanguera SP-330 · Bandeirantes SP-348 · Castello Branco SP-280 · Washington Luís SP-310 · Faria Lima SP-326.</p>
            {link(LINK_ARTESP, "CCM/ARTESP em tempo real", "Painel do Centro de Controle Multimodal: congestionamento, obras e interdições")}
          </article>
        </div>

        <p className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-1.5 text-[10px] font-bold text-muted-foreground">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Consulte chuva, interdições e rodovias antes de cada viagem. Emergência no trânsito de SP: ligue 156.
        </p>
      </section>
    </div>
  );
}
