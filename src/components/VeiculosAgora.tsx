import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PlacaVeiculo } from "@/components/Identificacao";
import { listarVeiculosAgora, type VeiculoAgora } from "@/lib/cobli.functions";
import type { Viagem } from "@/lib/viagens";

function hora(valor: string | null): string {
  if (!valor) return "--:--";
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "--:--" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
}
const norm = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");

export default function VeiculosAgora({ viagens, onIrRoteirizacao }: { viagens: Viagem[]; onIrRoteirizacao: () => void }) {
  const buscar = useServerFn(listarVeiculosAgora);
  const [veiculos, setVeiculos] = useState<VeiculoAgora[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const carregar = async () => {
    setCarregando(true);
    try {
      const r = await buscar();
      setVeiculos(r.veiculos);
      setErro(r.configurado ? r.erro : "Chave da Cobli não configurada na Vercel (COBLI_API_KEY).");
    } catch { setErro("Não consegui falar com a Cobli agora."); }
    finally { setCarregando(false); }
  };
  useEffect(() => { void carregar(); }, []);
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const placasHoje = new Set(viagens.filter((v) => String(v.data).slice(0, 10) === hoje).map((v) => norm(v.veiculo ?? "")).filter(Boolean));
  const veiculosDia = veiculos.filter((v) => placasHoje.has(norm(v.placa)));
  const porPlaca = new Map<string, Viagem>();
  for (const v of [...viagens].sort((a, b) => String(b.data).localeCompare(String(a.data)))) {
    const p = norm(v.veiculo ?? "");
    if (p && !porPlaca.has(p)) porPlaca.set(p, v);
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-black uppercase">Veículos agora</h2>
          <p className="text-xs text-muted-foreground">Onde cada veículo está neste momento, pela Cobli.</p>
        </div>
        <Button type="button" variant="outline" disabled={carregando} onClick={() => void carregar()}>{carregando ? "Atualizando..." : "Atualizar"}</Button>
      </div>
      {erro && <Card><CardContent className="p-4 font-bold text-red-700">{erro}</CardContent></Card>}
      {carregando && !veiculosDia.length && <p className="py-8 text-center text-sm text-muted-foreground">Carregando veículos...</p>}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        {[...veiculosDia].sort((a, b) => {
          const grupo = (x: VeiculoAgora) => /beira rio|jardim leika|hera/i.test(x.localAtual ?? "") ? 0 : x.andando ? 1 : 2;
          return grupo(a) - grupo(b) || a.placa.localeCompare(b.placa);
        }).map((v) => {
          const viagem = porPlaca.get(norm(v.placa));
          const motorista = viagem?.motorista || v.motorista || "Sem motorista";
          const ajudante = viagem?.ajudante || "Sem ajudante";
          const naHera = /beira rio|jardim leika|hera/i.test(v.localAtual ?? "");
          const cor = naHera ? "border-yellow-400 bg-yellow-100" : v.andando ? "border-green-400 bg-green-100" : "border-red-400 bg-red-100";
          const rotulo = naHera ? "Na Hera" : v.andando ? "Andando" : "Parado";
          return (
            <Card key={v.placa} className={`border-2 ${cor}`}>
              <CardContent className="space-y-0.5 p-2 text-xs">
                <div className="flex justify-center"><PlacaVeiculo texto={v.placa} /></div>
                <p className="text-center font-black">{motorista}</p>
                <p className="text-center text-sm text-muted-foreground">Ajudante: {ajudante}</p>
                <p><strong>{rotulo}{v.andando && v.velocidadeKmh != null ? ` a ${v.velocidadeKmh} km/h` : ""}</strong>{v.ignicaoLigada != null && <> · ignição {v.ignicaoLigada ? "ligada" : "desligada"}</>} · às {hora(v.ultimaPosicaoEm)}</p>
                <p>Está agora: <strong>{v.localAtual ?? "ver no mapa"}</strong></p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {v.mapaAtual && <Button asChild size="sm" variant="outline"><a href={v.mapaAtual} target="_blank" rel="noreferrer">Abrir no Maps</a></Button>}
                  <Button type="button" size="sm" onClick={onIrRoteirizacao}>Ir para Roteirização</Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
