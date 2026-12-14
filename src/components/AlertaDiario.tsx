import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const ITENS = [
  "Cintas conferidas e apertadas",
  "Lona conferida, sem rasgo e bem amarrada",
  "Celular carregado e com internet",
  "Tablet carregado",
  "Documentos do veículo e da carga",
  "Pneus e estepe conferidos",
  "Freios e luzes funcionando",
  "Combustível e nível do óleo",
  "Rastreador ligado",
  "Cartão e dinheiro para pedágio",
];

const chaveHoje = () => `nc-alerta-diario-${new Date().toISOString().slice(0, 10)}`;

/** Alerta diário de conferência antes de sair: zera todo dia. */
export function AlertaDiario() {
  const [marcados, setMarcados] = useState<boolean[]>(() => {
    try {
      const bruto = JSON.parse(localStorage.getItem(chaveHoje()) ?? "[]") as boolean[];
      return ITENS.map((_, i) => Boolean(bruto[i]));
    } catch {
      return ITENS.map(() => false);
    }
  });
  const [oculto, setOculto] = useState(false);
  const feitos = marcados.filter(Boolean).length;
  const completo = feitos === ITENS.length;

  useEffect(() => {
    try { localStorage.setItem(chaveHoje(), JSON.stringify(marcados)); } catch { /* sem armazenamento */ }
  }, [marcados]);

  if (oculto && completo) return null;

  return (
    <Card className="cartao-azul cartao-painel mb-3">
      <div className="cartao-azul-cabecalho">
        <p className="flex items-center gap-2 font-display text-sm font-black uppercase tracking-wide">
          {completo ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          Alerta diário: conferência antes de sair
        </p>
        <span className="text-xs font-bold">{feitos}/{ITENS.length}</span>
      </div>
      <div className="cartao-azul-corpo">
        {completo ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold">Tudo conferido hoje. Boa viagem, com cuidado na velocidade.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => setOculto(true)}>Fechar</Button>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {ITENS.map((item, i) => (
              <label key={item} className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={marcados[i]}
                  onChange={() => setMarcados((atual) => atual.map((valor, j) => (j === i ? !valor : valor)))}
                />
                <span className={marcados[i] ? "line-through opacity-60" : ""}>{item}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
