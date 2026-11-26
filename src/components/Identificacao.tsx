import { CarFront, HardHat, MapPin, UserRound } from "lucide-react";
import { formatarPlaca } from "@/lib/viagens";

/** Placa do veículo com ícone, usada em todas as abas. */
export function PlacaVeiculo({ texto, compacta = false, mini = false }: { texto: string; compacta?: boolean; mini?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <CarFront className={`shrink-0 opacity-80 ${mini ? "h-3 w-3" : "h-4 w-4"}`} aria-label="Placa do veículo" />
      <span className={`inline-flex flex-col overflow-hidden rounded-md border-2 border-[#202020] bg-white text-center shadow-sm ${mini ? "min-w-[78px]" : compacta ? "min-w-[96px]" : "min-w-[112px]"}`}>
        <span className={`flex items-center justify-between bg-primary text-primary-foreground ${mini ? "h-3 px-1 text-[7px] tracking-[0.1em]" : "h-4 px-2 text-[8px] tracking-[0.18em]"}`}><span>FROTA</span><span className={mini ? "text-[6px]" : "text-[7px] tracking-normal"}>🇧🇷</span></span>
        <span className={`px-1 font-mono font-black leading-tight text-[#111] ${mini ? "text-[11px] tracking-[0.06em]" : compacta ? "px-2 text-sm tracking-[0.12em]" : "px-2 text-base tracking-[0.12em]"}`}>{formatarPlaca(texto)}</span>
      </span>
    </span>
  );
}

/** Nome do motorista com ícone próprio. */
export function Motorista({ nome }: { nome: string }) {
  return <span className="inline-flex min-w-0 items-center gap-1.5"><UserRound className="h-4 w-4 shrink-0 opacity-80" aria-label="Motorista" /><span className="break-words">{nome || "—"}</span></span>;
}

/** Nome do ajudante com ícone de trabalhador. */
export function Ajudante({ nome }: { nome: string }) {
  return <span className="inline-flex min-w-0 items-center gap-1.5"><HardHat className="h-4 w-4 shrink-0 opacity-80" aria-label="Ajudante" /><span className="break-words">{nome || "—"}</span></span>;
}

/** Local de entrega exibido como uma "placa de endereço" com símbolo de localização. */
export function LocalEntrega({ local, className = "" }: { local?: string; className?: string }) {
  if (!local) return <span className={`text-xs text-muted-foreground ${className}`}>&mdash;</span>;
  return (
    <span className={`inline-flex items-center gap-1 min-w-0 max-w-full overflow-hidden rounded border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-bold ${className}`} title={local}>
      <MapPin className="h-3 w-3 shrink-0 opacity-90" aria-label="Local de entrega" />
      <span className="truncate">{local}</span>
    </span>
  );
}
