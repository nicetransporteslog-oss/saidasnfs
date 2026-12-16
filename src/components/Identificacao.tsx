import { HardHat, MapPin, UserRound } from "lucide-react";
import { formatarPlaca } from "@/lib/viagens";

/** Placa do veículo com ícone, usada em todas as abas. O texto se ajusta à largura da placa nos dois tamanhos. */
export function PlacaVeiculo({ texto, compacta = false, mini = false }: { texto: string; compacta?: boolean; mini?: boolean }) {
  const placa = formatarPlaca(texto) || "—";
  const fator = placa.length > 8 ? 0.86 : placa.length > 7 ? 0.93 : 1;
  const cabecalhoFonte = mini ? `clamp(6px,${(8 * fator).toFixed(1)}cqw,8px)` : compacta ? `clamp(7px,${(9 * fator).toFixed(1)}cqw,9px)` : `clamp(8px,${(10 * fator).toFixed(1)}cqw,10px)`;
  const numeroFonte = mini ? `clamp(9px,${(16 * fator).toFixed(1)}cqw,12px)` : compacta ? `clamp(11px,${(16 * fator).toFixed(1)}cqw,15px)` : `clamp(13px,${(16 * fator).toFixed(1)}cqw,18px)`;
  const espacamento = placa.length > 8 ? "0.03em" : placa.length > 7 ? "0.06em" : "0.1em";
  return (
    <span className="inline-flex min-w-0 align-middle">
      <span className={`inline-flex flex-col overflow-hidden rounded-md border-2 border-[#202020] bg-white text-center shadow-sm [container-type:inline-size] ${mini ? "min-w-[78px]" : compacta ? "min-w-[96px]" : "min-w-[112px]"}`}>
        <span className={`relative flex items-center justify-center bg-primary text-primary-foreground ${mini ? "h-3 px-1" : "h-4 px-2"}`} style={{ fontSize: cabecalhoFonte, letterSpacing: "0.14em" }}>
          <span>FROTA</span><span className="absolute right-1 tracking-normal">🇧🇷</span>
        </span>
        <span className="px-1 font-mono font-black leading-tight text-[#111]" style={{ fontSize: numeroFonte, letterSpacing: espacamento, whiteSpace: "nowrap" }}>{placa}</span>
      </span>
    </span>
  );
}

/** Medidas responsivas compartilhadas por texto + ícone em todas as abas. */
const txtAuto = "clamp(10px, calc(0.8vw + 6px), 14px)";
const icoAuto = "clamp(10px, calc(0.7vw + 6px), 16px)";
const txtAutoPequeno = "clamp(9px, calc(0.65vw + 6px), 12px)";
const icoAutoPequeno = "clamp(9px, calc(0.5vw + 6px), 12px)";

/** Nome do motorista com ícone próprio. */
export function Motorista({ nome }: { nome: string }) {
  const valor = nome || "—";
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5" title={valor}>
      <UserRound className="shrink-0 opacity-80" style={{ width: icoAuto, height: icoAuto }} aria-label="Motorista" />
      <span className="min-w-0 truncate break-words" style={{ fontSize: txtAuto, lineHeight: 1.15 }}>{valor}</span>
    </span>
  );
}

/** Nome do ajudante com ícone de trabalhador. */
export function Ajudante({ nome }: { nome: string }) {
  const valor = nome || "—";
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5" title={valor}>
      <HardHat className="shrink-0 opacity-80" style={{ width: icoAuto, height: icoAuto }} aria-label="Ajudante" />
      <span className="min-w-0 truncate break-words" style={{ fontSize: txtAuto, lineHeight: 1.15 }}>{valor}</span>
    </span>
  );
}

/** Local de entrega exibido como uma "placa de endereço" que acompanha o tamanho do texto. */
export function LocalEntrega({ local, className = "" }: { local?: string; className?: string }) {
  if (!local) return <span className={`text-xs text-muted-foreground ${className}`}>&mdash;</span>;
  const longo = local.length > 28;
  const medio = local.length > 16;
  const fonte = longo ? "clamp(9px,calc(0.5vw + 6px),10px)" : medio ? "clamp(9px,calc(0.6vw + 6px),11px)" : txtAutoPequeno;
  const icone = longo ? "clamp(9px,calc(0.4vw + 6px),10px)" : medio ? "clamp(9px,calc(0.5vw + 6px),11px)" : icoAutoPequeno;
  const espaco = longo ? "px-1.5 py-0.5" : "px-2 py-0.5";
  return (
    <span className={`inline-flex max-w-full items-center gap-1 overflow-hidden rounded border border-primary/40 bg-primary/10 font-bold ${espaco} ${className}`} title={local}>
      <MapPin className="shrink-0 opacity-90" style={{ width: icone, height: icone }} aria-label="Local de entrega" />
      <span className="min-w-0 truncate" style={{ fontSize: fonte, lineHeight: 1.15 }}>{local}</span>
    </span>
  );
}
