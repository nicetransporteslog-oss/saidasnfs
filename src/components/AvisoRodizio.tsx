import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Info, Truck } from "lucide-react";
import {
  dataBR, diaSemanaPorData, finaisPorData, FONTE_RODIZIO, HORARIOS_RODIZIO,
  isoLocal, placasEmRodizio, proximoDiaComRodizio,
} from "@/lib/rodizio";
import { PLACAS_PROGRAMACAO } from "@/lib/programacao";
import { formatarPlaca } from "@/lib/viagens";

const rotulo = (finais: readonly number[]) => finais.length ? finais.join(" e ") : "—";

/** Aviso centralizado do rodízio de SP: finais do dia, horários e placas da frota afetadas. */
export default function AvisoRodizio() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setAgora(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const hoje = useMemo(() => isoLocal(agora), [agora]);
  const finais = finaisPorData(hoje);
  const afetadas = useMemo(() => placasEmRodizio(PLACAS_PROGRAMACAO, hoje).map(formatarPlaca), [hoje]);
  const proximo = useMemo(() => {
    const iso = proximoDiaComRodizio(hoje);
    return { iso, finais: finaisPorData(iso), placas: placasEmRodizio(PLACAS_PROGRAMACAO, iso).map(formatarPlaca) };
  }, [hoje]);

  return (
    <div className="mx-auto mt-2 w-full max-w-[1920px] px-3 no-print sm:px-5 lg:px-8">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border-2 border-primary/40 bg-card/90 px-3 py-1.5 text-center shadow-sm">
        <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wide text-primary">
          <Info className="h-3.5 w-3.5" />Rodízio SP
        </span>
        <span className="text-[10px] font-bold uppercase text-muted-foreground">{diaSemanaPorData(hoje)} · {dataBR(hoje)}</span>

        {finais.length ? (
          <>
            <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">FINAIS {rotulo(finais)}</span>
            <span className="text-[10px] text-muted-foreground">{HORARIOS_RODIZIO} · Centro Expandido</span>
            <span className={`flex items-center gap-1 text-[10px] font-black ${afetadas.length ? "text-destructive" : "text-emerald-600"}`}>
              <Truck className="h-3.5 w-3.5" />
              {afetadas.length ? `${afetadas.length} placa(s): ${afetadas.join(", ")}` : "Nenhuma placa da frota afetada"}
            </span>
          </>
        ) : (
          <span className="text-[10px] font-bold">
            Sem rodízio hoje · próximo {diaSemanaPorData(proximo.iso).toLowerCase()} ({dataBR(proximo.iso)}): finais {rotulo(proximo.finais)}
            {proximo.placas.length > 0 && ` · ${proximo.placas.length} placa(s): ${proximo.placas.join(", ")}`}
          </span>
        )}

        <a
          href={FONTE_RODIZIO}
          target="_blank"
          rel="noreferrer"
          title="Regra oficial da CET de São Paulo (exceto feriados e suspensões)"
          className="inline-flex items-center gap-0.5 text-[10px] font-bold text-primary underline-offset-2 hover:underline"
        >
          Fonte: CET <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
