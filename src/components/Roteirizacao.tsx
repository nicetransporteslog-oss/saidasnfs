import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, MapPin, Navigation, RotateCcw, Search, Truck } from "lucide-react";
import { toast } from "sonner";
import { BotaoLimpar } from "@/components/BotaoLimpar";
import { PlacaVeiculo } from "@/components/Identificacao";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  carregarOrdemRotas,
  linkMapsParada,
  montarTrechosRota,
  normalizarChave,
  PLACAS_ROTEIRIZACAO,
  salvarOrdemRotas,
  type EnderecoEntrega,
} from "@/lib/enderecos";
import { formatarPlaca, type Viagem } from "@/lib/viagens";

type Props = {
  enderecos: EnderecoEntrega[];
  viagens: Viagem[];
  onIrParaEnderecos: () => void;
};

export default function Roteirizacao({ enderecos, viagens, onIrParaEnderecos }: Props) {
  const [placa, setPlaca] = useState<string>(() =>
    PLACAS_ROTEIRIZACAO.find((item) => enderecos.some((endereco) => endereco.placa === item))
      ?? PLACAS_ROTEIRIZACAO[0]
      ?? "BYY-3J82");
  const [busca, setBusca] = useState("");
  const [ordemRotas, setOrdemRotas] = useState<Record<string, string[]>>(carregarOrdemRotas);

  const motoristaPorPlaca = useMemo(() => {
    const mapa = new Map<string, string>();
    [...viagens]
      .sort((a, b) => String(b.data).localeCompare(String(a.data)))
      .forEach((viagem) => {
        const placaViagem = formatarPlaca(viagem.veiculo);
        if (placaViagem && viagem.motorista?.trim() && !mapa.has(placaViagem)) {
          mapa.set(placaViagem, viagem.motorista.trim());
        }
      });
    return mapa;
  }, [viagens]);

  const contagemPorPlaca = useMemo(() => {
    const mapa = new Map<string, number>();
    enderecos.forEach((endereco) => {
      if (!endereco.placa) return;
      mapa.set(endereco.placa, (mapa.get(endereco.placa) ?? 0) + 1);
    });
    return mapa;
  }, [enderecos]);

  const doPlaca = useMemo(() => enderecos.filter((endereco) => endereco.placa === placa), [enderecos, placa]);

  const ordenadas = useMemo(() => {
    const ids = ordemRotas[placa] ?? [];
    const porId = new Map(doPlaca.map((endereco) => [endereco.id, endereco]));
    const naOrdem = ids.map((id) => porId.get(id)).filter((endereco): endereco is EnderecoEntrega => !!endereco);
    const usados = new Set(naOrdem.map((endereco) => endereco.id));
    return [...naOrdem, ...doPlaca.filter((endereco) => !usados.has(endereco.id))];
  }, [doPlaca, ordemRotas, placa]);

  const filtradas = useMemo(() => {
    const termo = normalizarChave(busca);
    if (!termo) return ordenadas;
    return ordenadas.filter((endereco) =>
      [endereco.local, endereco.endereco, endereco.cidade, endereco.uf, endereco.cliente]
        .some((valor) => normalizarChave(valor).includes(termo)));
  }, [busca, ordenadas]);

  const trechos = useMemo(() => montarTrechosRota(ordenadas), [ordenadas]);
  const motorista = motoristaPorPlaca.get(placa);
  const placasComEndereco = PLACAS_ROTEIRIZACAO.filter((item) => (contagemPorPlaca.get(item) ?? 0) > 0).length;

  const mover = (id: string, direcao: -1 | 1) => {
    const ids = ordenadas.map((endereco) => endereco.id);
    const indice = ids.indexOf(id);
    const destino = indice + direcao;
    if (indice < 0 || destino < 0 || destino >= ids.length) return;
    const atual = ids[indice];
    const alvo = ids[destino];
    if (!atual || !alvo) return;
    ids[indice] = alvo;
    ids[destino] = atual;
    const nova = { ...ordemRotas, [placa]: ids };
    setOrdemRotas(nova);
    salvarOrdemRotas(nova);
  };

  const resetarOrdem = () => {
    const nova = { ...ordemRotas };
    delete nova[placa];
    setOrdemRotas(nova);
    salvarOrdemRotas(nova);
    toast.success("Ordem original restaurada");
  };

  const posicao = (id: string) => ordenadas.findIndex((endereco) => endereco.id === id) + 1;

  return (
    <div className="space-y-4">
      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Caminhões da rota</p>
            <p className="text-xs text-muted-foreground">Escolha a placa para ver e ordenar as paradas</p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{placasComEndereco} de {PLACAS_ROTEIRIZACAO.length} com endereços</span>
        </div>
        <CardContent className="cartao-azul-corpo">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {PLACAS_ROTEIRIZACAO.map((item) => {
              const total = contagemPorPlaca.get(item) ?? 0;
              const ativo = item === placa;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => { setPlaca(item); setBusca(""); }}
                  aria-pressed={ativo}
                  className={`flex min-w-0 flex-col items-start gap-1 rounded-lg border-2 p-2 text-left transition ${ativo ? "border-primary bg-primary/15 ring-2 ring-primary/40" : "border-border/60 bg-muted/20 hover:border-primary/60"}`}
                >
                  <span className="flex w-full items-center justify-between gap-1">
                    <PlacaVeiculo texto={item} mini />
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${total ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{total}</span>
                  </span>
                  <span className="w-full truncate text-[10px] font-bold text-muted-foreground" title={motoristaPorPlaca.get(item) ?? "Sem motorista"}>
                    {motoristaPorPlaca.get(item) ?? "Sem motorista"}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Rota do caminhão</p>
            <p className="text-xs text-muted-foreground">
              {placa} · {motorista ?? "motorista não informado"} · {ordenadas.length} parada(s)
            </p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{trechos.length} trecho(s)</span>
        </div>
        <CardContent className="cartao-azul-corpo space-y-3">
          <div className="filtros-horizontais flex flex-wrap items-end gap-2.5">
            <div className="min-w-[14rem] flex-[2] space-y-1">
              <Label htmlFor="busca-paradas">Buscar parada</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="busca-paradas" value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar local, endereço, cidade ou cliente..." className="h-10 pl-8" />
              </div>
            </div>
            <BotaoLimpar className="h-10" aoLimpar={() => setBusca("")} />
            <Button type="button" variant="outline" className="h-10 gap-1.5" onClick={resetarOrdem} disabled={!ordenadas.length}>
              <RotateCcw className="h-4 w-4" />Ordem original
            </Button>
            {trechos.map((trecho) => (
              <Button key={trecho.indice} asChild className="h-10 gap-1.5">
                <a href={trecho.url} target="_blank" rel="noreferrer">
                  <Navigation className="h-4 w-4" />
                  {trechos.length === 1
                    ? trechos[0]?.paradas.length === 1
                      ? "Abrir parada no Google Maps"
                      : "Abrir rota no Google Maps"
                    : `Trecho ${trecho.indice} (${trecho.inicio}–${trecho.fim})`}
                </a>
              </Button>
            ))}
          </div>

          {!ordenadas.length ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/70 bg-muted/10 p-6 text-center">
              <Truck className="h-8 w-8 text-primary" aria-hidden="true" />
              <p className="font-display text-base font-black uppercase tracking-wide">Nenhuma parada para esta placa</p>
              <p className="max-w-xl text-xs text-muted-foreground">
                Importe endereços com a placa {placa} na aba Endereços ou selecione outro caminhão acima. Nenhum dado existente foi alterado.
              </p>
              <Button type="button" className="mt-1 h-9 gap-1.5" onClick={onIrParaEnderecos}>
                <MapPin className="h-4 w-4" />Ir para Endereços
              </Button>
            </div>
          ) : (
            <>
              <ol className="space-y-2">
                {filtradas.map((endereco) => {
                  const pos = posicao(endereco.id);
                  const localCompleto = [endereco.endereco, [endereco.cidade, endereco.uf].filter(Boolean).join("/")].filter(Boolean).join(" · ");
                  return (
                    <li key={endereco.id} className="flex items-start gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-black text-primary-foreground">{pos}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold" title={endereco.local || endereco.endereco}>{endereco.local || endereco.endereco || "Sem identificação"}</p>
                        <p className="truncate text-xs text-muted-foreground" title={localCompleto || "Sem endereço cadastrado"}>{localCompleto || "Sem endereço cadastrado"}</p>
                        {endereco.cliente && <p className="truncate text-[10px] text-muted-foreground" title={endereco.cliente}>{endereco.cliente}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={!!busca || pos <= 1} onClick={() => mover(endereco.id, -1)} title={busca ? "Limpe a busca para reordenar" : "Subir parada"} aria-label="Subir parada">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={!!busca || pos >= ordenadas.length} onClick={() => mover(endereco.id, 1)} title={busca ? "Limpe a busca para reordenar" : "Descer parada"} aria-label="Descer parada">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button asChild size="icon" variant="ghost" className="h-7 w-7" title="Abrir parada no Google Maps" aria-label="Abrir parada no Google Maps">
                          <a href={linkMapsParada(endereco)} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /></a>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {!filtradas.length && (
                <p className="rounded-lg border border-border/70 bg-muted/20 px-3 py-6 text-center text-sm text-muted-foreground">
                  Nenhuma parada encontrada para a busca atual.
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                O link abre o Google Maps na ordem exibida. Rotas com mais de 10 paradas são divididas automaticamente em trechos que compartilham uma parada.
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
