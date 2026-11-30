import { BrushCleaning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type TipoLimpeza = "pesquisa" | "dados";

/** Botão único para limpar filtros/pesquisa ou os dados em edição. */
export function BotaoLimpar({ aoLimpar, tipo = "pesquisa", className = "", titulo }: { aoLimpar: () => void; tipo?: TipoLimpeza; className?: string; titulo?: string }) {
  const rotulo = tipo === "dados" ? "Limpar dados" : "Limpar pesquisa";
  return (
    <Button type="button" variant="outline" className={cn("inline-flex items-center gap-1.5", className)} onClick={aoLimpar} title={titulo ?? rotulo} aria-label={titulo ?? rotulo}>
      <BrushCleaning className="h-4 w-4" />{rotulo}
    </Button>
  );
}
