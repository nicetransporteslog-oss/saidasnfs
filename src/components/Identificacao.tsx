import { CarFront, HardHat, UserRound } from "lucide-react";
import { formatarPlaca } from "@/lib/viagens";

/** Placa do veículo com ícone, usada em todas as abas. */
export function PlacaVeiculo({ texto, compacta = false }: { texto: string; compacta?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <CarFront className="h-4 w-4 shrink-0 opacity-80" aria-label="Placa do veículo" />
      <span className={`inline-flex min-w-[112px] flex-col overflow-hidden rounded-md border-2 border-[#202020] bg-white text-center shadow-sm ${compacta ? "min-w-[96px]" : ""}`}>
        <span className="flex h-4 items-center justify-between bg-primary px-2 text-[8px] font-bold tracking-[0.18em] text-primary-foreground"><span>BRASIL</span><span className="text-[7px] tracking-normal">🇧🇷</span></span>
        <span className={`px-2 font-mono font-black leading-tight tracking-[0.12em] text-[#111] ${compacta ? "text-sm" : "text-base"}`}>{formatarPlaca(texto)}</span>
      </span>
    </span>
  );
}

/** Nome do motorista com ícone próprio. */
export function Motorista({ nome }: { nome: string }) {
  return <span className="inline-flex min-w-0 items-center gap-1.5"><UserRound className="h-4 w-4 shrink-0 opacity-80" aria-label="Motorista" /><span className="truncate">{nome || "—"}</span></span>;
}

/** Nome do ajudante com ícone de trabalhador. */
export function Ajudante({ nome }: { nome: string }) {
  return <span className="inline-flex min-w-0 items-center gap-1.5"><HardHat className="h-4 w-4 shrink-0 opacity-80" aria-label="Ajudante" /><span className="truncate">{nome || "—"}</span></span>;
}
