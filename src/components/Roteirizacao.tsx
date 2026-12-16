import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  GripVertical,
  MapPin,
  Navigation,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { BotaoLimpar } from "@/components/BotaoLimpar";
import { EnderecoCampos } from "@/components/EnderecoCampos";
import { PlacaVeiculo } from "@/components/Identificacao";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ORIGEM_ROTA,
  PLACAS_ROTEIRIZACAO,
  carregarOrdemRotas,
  enderecoCompleto,
  enderecoIncompleto,
  linkMapsParada,
  montarTrechosRota,
  normalizarChave,
  salvarOrdemRotas,
  type EnderecoEntrega,
} from "@/lib/enderecos";
import {
  editorEnderecoDe,
  enderecoDoEditor,
  type EditorEndereco,
} from "@/lib/enderecos-editor";
import { formatarPlaca, type Viagem } from "@/lib/viagens";
import {
  buscarCobliRoteirizacao,
  type CobliResposta,
  type CobliResumoPlaca,
} from "@/lib/cobli.functions";

type Props = {
  enderecos: EnderecoEntrega[];
  viagens: Viagem[];
  onSalvarEndereco: (endereco: EnderecoEntrega) => void;
  onIrParaEnderecos: () => void;
};


function formatarHoraCobli(valor: string | null): string {
  if (!valor) return "--:--";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(valor) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(valor)) {
    return valor.slice(11, 16);
  }
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "--:--";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  }).format(data);
}

function formatarDuracaoCobli(segundos: number | null): string {
  if (segundos == null) return "--";
  const total = Math.max(0, Math.round(segundos));
  if (total < 60) return `${total}s`;
  if (total < 3600) return `${Math.round(total / 60)} min`;
  return `${Math.floor(total / 3600)}h${String(Math.round((total % 3600) / 60)).padStart(2, "0")}`;
}

function formatarDistanciaCobli(metros: number | null, texto: string | null): string {
  if (texto) return texto;
  if (metros == null) return "--";
  if (metros < 1000) return `${Math.round(metros)} m`;
  return `${(metros / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

function CaixaCobli({
  resumo,
  carregando,
  configurado,
  erro,
  temEndereco,
  onAtualizar,
}: {
  resumo: CobliResumoPlaca | undefined;
  carregando: boolean;
  configurado: boolean | undefined;
  erro: string | null;
  temEndereco: boolean;
  onAtualizar: () => void;
}) {
  return (
    <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 px-3.5 py-2.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-black text-emerald-900">Cobli — paradas e chegada</p>
        <span className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" className="h-7 gap-1.5 bg-white" disabled={carregando} onClick={onAtualizar}>
            <RefreshCw className="h-3.5 w-3.5" />
            {carregando ? "Atualizando..." : "Atualizar Cobli"}
          </Button>
          <Button asChild size="sm" variant="outline" className="h-7 gap-1.5 bg-white">
            <a href="https://painel.cobli.co/monitoring-v2" target="_blank" rel="noreferrer">
              Ver câmeras da Cobli
            </a>
          </Button>
        </span>
      </div>
      {carregando && !resumo ? (
        <p className="mt-1 text-emerald-900">Carregando paradas e tempo de chegada da Cobli...</p>
      ) : erro ? (
        <p className="mt-1 font-bold text-red-700">{erro}</p>
      ) : configurado === false ? (
        <p className="mt-1 text-emerald-900">Chave da Cobli não configurada na Vercel (COBLI_API_KEY). Depois de salvar a chave e fazer um novo deploy, toque em Atualizar Cobli.</p>
      ) : !resumo ? (
        <p className="mt-1 text-emerald-900">Aguardando a Cobli...</p>
      ) : !resumo.encontrado ? (
        <p className="mt-1 font-bold text-emerald-900">Placa não encontrada na Cobli.</p>
      ) : (
        <div className="mt-1 space-y-0.5 text-emerald-950">
          <p>
            <strong>{resumo.andando ? `Andando${resumo.velocidadeKmh != null ? ` a ${resumo.velocidadeKmh} km/h` : ""}` : "Parado"}</strong>
            {resumo.ignicaoLigada != null && <> · ignição {resumo.ignicaoLigada ? "ligada" : "desligada"}</>}
            {" "}· última posição às {formatarHoraCobli(resumo.ultimaPosicaoEm)}
          </p>
          {(resumo.localAtual || resumo.mapaAtual) && (
            <p>
              Está agora: <strong>{resumo.localAtual ?? "ver no mapa"}</strong>
              {resumo.mapaAtual && <> · <a className="font-bold text-blue-800 underline" href={resumo.mapaAtual} target="_blank" rel="noreferrer">Abrir no Maps</a></>}
            </p>
          )}
          <p>
            Paradas hoje: <strong>{resumo.paradasHoje ?? "--"}</strong>
            {resumo.ultimaParada && (
              <> · última parada: {formatarDuracaoCobli(resumo.ultimaParada.duracaoSegundos)}
                {" "}({formatarHoraCobli(resumo.ultimaParada.inicioEm)}–{formatarHoraCobli(resumo.ultimaParada.fimEm)})
                {resumo.ultimaParada.local && <> · {resumo.ultimaParada.local}</>}
              </>
            )}
          </p>
          {resumo.alertas?.length > 0 && (
            <div className="mt-1.5 rounded-lg bg-white/70 px-2.5 py-1.5">
              <p className="font-black">Alertas de hoje</p>
              <ul className="mt-0.5 space-y-0.5">
                {resumo.alertas.map((alerta, i) => (
                  <li key={i} className={alerta.tipo === "velocidade" || alerta.tipo === "parada" ? "font-bold text-red-700" : ""}>
                    {formatarHoraCobli(alerta.horaEm)} · {alerta.texto}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-1.5 text-lg font-black text-blue-800">
            {resumo.chegada ? (
              <>Chegada estimada à próxima entrega: <span className="text-2xl">{formatarHoraCobli(resumo.chegada.chegadaEm)}</span>
                {" "}· {resumo.chegada.textoDuracao ?? formatarDuracaoCobli(resumo.chegada.duracaoSegundos)} de viagem
                {" "}· {formatarDistanciaCobli(resumo.chegada.distanciaMetros, resumo.chegada.textoDistancia)}
              </>
            ) : temEndereco ? (
              <>Chegada estimada à próxima entrega: sem retorno da Cobli agora.</>
            ) : (
              <>Chegada estimada à próxima entrega: complete o endereço da primeira parada para calcular.</>
            )}
          </p>
        </div>
      )}
    </div>
  );
}

export default function Roteirizacao({ enderecos, viagens, onSalvarEndereco, onIrParaEnderecos }: Props) {
  const [placa, setPlaca] = useState<string>(() =>
    PLACAS_ROTEIRIZACAO.find((item) => enderecos.some((endereco) => endereco.placa === item))
      ?? PLACAS_ROTEIRIZACAO[0]
      ?? "BYY-3J82");
  const [busca, setBusca] = useState("");
  const [ordemRotas, setOrdemRotas] = useState<Record<string, string[]>>(carregarOrdemRotas);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const [editando, setEditando] = useState<EditorEndereco | null>(null);
  const [horaSaida, setHoraSaida] = useState("10:00");
  const [editandoPlaca, setEditandoPlaca] = useState<string | null>(null);
  const MINUTOS_PARADA = 90;
  const MINUTOS_PERCURSO = 0;
  const horarioEstimado = (indice: number) => {
    const [h, m] = horaSaida.split(":").map(Number);
    let total =
      (h || 10) * 60 + (m || 0) + (indice + 1) * MINUTOS_PARADA;
    if (total >= 12 * 60) total += 60; // 1 hora de almoço
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };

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

  /** Número da nota de cada parada, buscando a viagem mais recente do caminhão. */
  const notasPorChave = useMemo(() => {
    const mapa = new Map<string, string[]>();
    [...viagens]
      .sort((a, b) => String(b.data).localeCompare(String(a.data)))
      .forEach((viagem) => {
        const placaViagem = formatarPlaca(viagem.veiculo);
        if (!placaViagem) return;
        viagem.nfs.forEach((nota) => {
          const numero = String(nota.nf ?? "").trim();
          if (!numero) return;
          String(nota.local ?? "")
            .split(/\s*(?:\/|\+)\s*/)
            .map((local) => local.trim())
            .filter(Boolean)
            .forEach((local) => {
              const chave = `${placaViagem}|${normalizarChave(local)}`;
              const atual = mapa.get(chave) ?? [];
              if (!atual.includes(numero)) atual.push(numero);
              mapa.set(chave, atual);
            });
        });
      });
    return mapa;
  }, [viagens]);


  const CAPACIDADE_TRUCK_KG = 14000;
  const capacidadeKg = (placaVeiculo: string) => placaVeiculo.startsWith("HMT") ? 3000 : (placaVeiculo.startsWith("ELO") || placaVeiculo.startsWith("FCV") || placaVeiculo.startsWith("FYQ")) ? 6000 : CAPACIDADE_TRUCK_KG;
  const pesoPorPlacaHoje = useMemo(() => {
    const hoje = new Date();
    const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
    const mapa = new Map<string, number>();
    viagens.filter((v) => String(v.data ?? "").startsWith(hojeIso)).forEach((v) => {
      const p = formatarPlaca(v.veiculo);
      if (!p) return;
      mapa.set(p, (mapa.get(p) ?? 0) + v.nfs.reduce((s, n) => s + (Number(n.peso) || 0), 0));
    });
    return mapa;
  }, [viagens]);
  const rodizioHoje = (placaVeiculo: string) => {
    const digito = Number(placaVeiculo.replace(/\D/g, "").at(-1));
    const dia = new Date().getDay();
    const pares: Record<number, number[]> = { 1: [1, 2], 2: [3, 4], 3: [5, 6], 4: [7, 8], 5: [9, 0] };
    return (pares[dia] ?? []).includes(digito);
  };
  const notasDaParada = (endereco: EnderecoEntrega) => {
    const porLocal = notasPorChave.get(`${endereco.placa}|${normalizarChave(endereco.local)}`);
    if (porLocal?.length) return porLocal;
    return notasPorChave.get(`${endereco.placa}|${normalizarChave(endereco.cliente)}`) ?? [];
  };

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
      [
        endereco.local,
        endereco.fantasia,
        endereco.endereco,
        endereco.bairro,
        endereco.cidade,
        endereco.uf,
        endereco.cep,
        endereco.telefone,
        endereco.cliente,
      ].some((valor) => normalizarChave(valor).includes(termo)));
  }, [busca, ordenadas]);

  const trechos = useMemo(() => montarTrechosRota(ordenadas), [ordenadas]);
  const rotasPorCaminhao = useMemo(() => {
    // Entregas de hoje vindas dos Registros, agrupadas por veículo.
    const hoje = new Date();
    const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
    const hojeBr = `${String(hoje.getDate()).padStart(2, "0")}/${String(hoje.getMonth() + 1).padStart(2, "0")}/${hoje.getFullYear()}`;
    const indice = new Map<string, EnderecoEntrega>();
    enderecos.forEach((endereco) => {
      [endereco.local, endereco.cliente, endereco.fantasia].forEach((nome) => {
        const chave = normalizarChave(nome);
        if (chave && !indice.has(chave)) indice.set(chave, endereco);
      });
    });
    const porPlaca = new Map<string, Map<string, EnderecoEntrega>>();
    viagens
      .filter((viagem) => String(viagem.data ?? "").startsWith(hojeIso) || String(viagem.data ?? "") === hojeBr)
      .forEach((viagem) => {
        const placaViagem = formatarPlaca(viagem.veiculo);
        if (!placaViagem) return;
        const paradas = porPlaca.get(placaViagem) ?? new Map<string, EnderecoEntrega>();
        viagem.nfs.forEach((nota) => {
          // Com segundo local de entrega (remessa, campo local), ele é a
          // referência da rota e o primeiro local (venda) é descartado.
          const partes = (valor: unknown) =>
            String(valor ?? "").split(/\s*(?:\/|\+)\s*/).map((nome) => nome.trim()).filter(Boolean);
          const segundo = partes(nota.local).at(-1);
          const nomeEntrega = segundo || partes(nota.cliente).at(-1) || "";
          [nomeEntrega]
            .filter(Boolean)
            .forEach((nome) => {
              const chave = normalizarChave(nome);
              if (!chave || paradas.has(chave)) return;
              const achado = indice.get(chave);
              paradas.set(chave, achado
                ? { ...achado, id: `${placaViagem}|${chave}`, placa: placaViagem, local: nome }
                : { id: `${placaViagem}|${chave}`, placa: placaViagem, local: nome, endereco: "", cidade: "", uf: "", cliente: nome, origem: "manual", importadoEm: "" });
            });
        });
        porPlaca.set(placaViagem, paradas);
      });
    return [...porPlaca.entries()]
      .map(([item, mapa]) => {
        const paradas = [...mapa.values()];
        return { placa: item, paradas, trechos: montarTrechosRota(paradas) };
      })
      .filter((rota) => rota.paradas.length > 0)
      .sort((a, b) => a.placa.localeCompare(b.placa));
  }, [enderecos, viagens]);
  const motorista = motoristaPorPlaca.get(placa);
  const placasComEndereco = PLACAS_ROTEIRIZACAO.filter((item) => (contagemPorPlaca.get(item) ?? 0) > 0).length;
  const incompletos = useMemo(() => ordenadas.filter(enderecoIncompleto).length, [ordenadas]);


  const buscarCobli = useServerFn(buscarCobliRoteirizacao);
  const [cobli, setCobli] = useState<CobliResposta | null>(null);
  const [cobliCarregando, setCobliCarregando] = useState(false);
  const [cobliErroTela, setCobliErroTela] = useState<string | null>(null);
  const cobliPedidos = useMemo(
    () =>
      rotasPorCaminhao.map((rota) => {
        const primeira = rota.paradas[0];
        const endereco =
          primeira && !enderecoIncompleto(primeira)
            ? [
                primeira.endereco,
                primeira.bairro,
                [primeira.cidade, primeira.uf].filter(Boolean).join("/"),
                primeira.cep ? `CEP ${primeira.cep}` : "",
              ]
                .filter(Boolean)
                .join(", ")
            : "";
        return { placa: rota.placa, endereco };
      }),
    [rotasPorCaminhao],
  );
  const cobliChave = cobliPedidos.map((item) => `${item.placa}|${item.endereco}`).join(";;");
  const cobliBuscaFeita = useRef("");
  const atualizarCobli = async () => {
    if (!cobliPedidos.length) return;
    setCobliCarregando(true);
    setCobliErroTela(null);
    try {
      setCobli(await buscarCobli({ data: { itens: cobliPedidos } }));
    } catch (erro) {
      // Mostra o motivo do erro lançado, sem deixar vazar chave ou token:
      // sequências longas sem espaço viram [oculto] e o texto é limitado.
      const bruto = erro instanceof Error ? erro.message : String(erro ?? "");
      const motivo = bruto
        .replace(/\S{24,}/g, "[oculto]")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180);
      setCobliErroTela(
        motivo
          ? `Não consegui falar com a Cobli agora. Motivo: ${motivo} Toque em Atualizar Cobli para tentar de novo.`
          : "Não consegui falar com a Cobli agora. Toque em Atualizar Cobli para tentar de novo.",
      );
    } finally {
      setCobliCarregando(false);
    }
  };
  useEffect(() => {
    if (!cobliPedidos.length || cobliBuscaFeita.current === cobliChave) return;
    cobliBuscaFeita.current = cobliChave;
    void atualizarCobli();
    // Busca uma vez ao montar (e se as rotas de hoje mudarem), sem polling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cobliChave]);

  const salvarOrdem = (ids: string[]) => {
    const nova = { ...ordemRotas, [placa]: ids };
    setOrdemRotas(nova);
    salvarOrdemRotas(nova);
  };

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
    salvarOrdem(ids);
  };

  /** Solta uma parada sobre outra, mantendo a sequência exibida no Maps. */
  const reposicionar = (origemId: string, destinoId: string) => {
    if (origemId === destinoId) return;
    const ids = ordenadas.map((endereco) => endereco.id);
    const de = ids.indexOf(origemId);
    const para = ids.indexOf(destinoId);
    if (de < 0 || para < 0) return;
    const [movido] = ids.splice(de, 1);
    if (!movido) return;
    ids.splice(para, 0, movido);
    salvarOrdem(ids);
    toast.success(`Parada reposicionada para a ${para + 1}ª posição`);
  };

  const resetarOrdem = () => {
    const nova = { ...ordemRotas };
    delete nova[placa];
    setOrdemRotas(nova);
    salvarOrdemRotas(nova);
    toast.success("Ordem original restaurada");
  };

  const posicao = (id: string) => ordenadas.findIndex((endereco) => endereco.id === id) + 1;

  const alterarEditor = (campo: keyof EditorEndereco, valor: string) => {
    setEditando((anterior) => (anterior ? { ...anterior, [campo]: valor } : anterior));
  };

  const abrirEdicao = (endereco: EnderecoEntrega) => setEditando(editorEnderecoDe(endereco));

  const salvarEdicao = () => {
    if (!editando) return;
    const base = enderecos.find((endereco) => endereco.id === editando.id);
    const registro = enderecoDoEditor(editando, base);
    if (!registro.local) {
      toast.error("Informe o nome do local.");
      return;
    }
    onSalvarEndereco(registro);
    toast.success("Endereço atualizado");
    setEditando(null);
  };

  return (
    <div className="space-y-4">
      
      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Link de cada caminhão</p>
            <p className="text-xs text-muted-foreground">Entregas de hoje dos Registros, por veículo. Rota no Google Maps saindo da Hera {ORIGEM_ROTA}, com horário estimado até as 18:00</p>
          </div>
          <label className="flex items-center gap-1.5 text-[11px] font-bold">
            Saída da Hera
            <Input type="time" value={horaSaida} onChange={(e) => setHoraSaida(e.target.value)} className="h-8 w-28" aria-label="Horário de saída da Hera" />
          </label>
        </div>
        <CardContent className="cartao-azul-corpo space-y-3">
          {rotasPorCaminhao.length === 0 && (
            <p className="text-xs font-bold text-muted-foreground">Nenhuma entrega de hoje nos Registros ainda.</p>
          )}
          {rotasPorCaminhao.map((rota) => (
            <div key={rota.placa} className="rounded-2xl border border-border/60 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start gap-4">
                {(() => { const peso = pesoPorPlacaHoje.get(rota.placa) ?? 0; const pct = Math.round((peso / capacidadeKg(rota.placa)) * 100); const cor = pct > 100 ? "#dc2626" : pct >= 85 ? "#f59e0b" : "#10b981"; return (
                  <div className="flex items-start gap-3" title={`Carga ${peso.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kg de ${capacidadeKg(rota.placa).toLocaleString("pt-BR")} kg`}>
                    <span className="flex h-16 w-16 items-center justify-center rounded-full" style={{ background: `${cor}22` }}>
                      <Truck className="h-9 w-9" style={{ color: cor }} />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <svg width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" fill="none" stroke="#e5e7eb" strokeWidth="5" /><circle cx="22" cy="22" r="18" fill="none" stroke={cor} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${Math.min(100, pct) * 1.13} 113`} transform="rotate(-90 22 22)" /></svg>
                        <span className="text-5xl font-black leading-none text-[#002e5f]">{pct}%</span>
                      </div>
                      <p className="mt-1 text-xs font-bold">{motoristaPorPlaca.get(rota.placa) ?? "Sem motorista"} · {rota.paradas.length} entrega(s) · última estimada às {horarioEstimado(rota.paradas.length - 1)}</p>
                      {rodizioHoje(rota.placa) && <span className="mt-1 inline-block rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-black text-red-700">Rodízio hoje em SP — evitar centro expandido 7h–10h e 17h–20h</span>}
                    </div>
                  </div> ); })()}
                <div className="flex flex-1 justify-center"><PlacaVeiculo texto={rota.placa} /></div>
                <span className="ml-auto flex flex-col items-end gap-1.5">
                  {rota.trechos.map((trecho) => (
                    <Button key={trecho.indice} asChild size="sm" className="gap-1.5">
                      <a href={trecho.url} target="_blank" rel="noreferrer">
                        <Navigation className="h-3.5 w-3.5" />
                        {rota.trechos.length === 1 ? "Abrir rota no Maps" : `Maps trecho ${trecho.indice}`}
                      </a>
                    </Button>
                  ))}
                  <Button type="button" size="sm" variant={editandoPlaca === rota.placa ? "default" : "outline"} className="gap-1.5" onClick={() => setEditandoPlaca(editandoPlaca === rota.placa ? null : rota.placa)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Editar endereços
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => { void navigator.clipboard?.writeText(rota.trechos.map((t) => t.url).join("\n")); toast.success(`Link da rota ${rota.placa} copiado.`); }}>
                    Copiar link
                  </Button>
                </span>
              </div>
              <div className="mt-3 grid gap-2 text-sm font-black sm:grid-cols-2">
                <span className="rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-2.5">Tempo de entrega: ~{Math.floor((rota.paradas.length * 90 + 60) / 60)}h{String((rota.paradas.length * 90 + 60) % 60).padStart(2, "0")} (com 1h de almoço) · última às {horarioEstimado(rota.paradas.length - 1)}</span>
                <span className="rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-2.5">Retorno à Hera: ~1h30 · chegada estimada às {horarioEstimado(rota.paradas.length)}</span>
              </div>
              <CaixaCobli
                resumo={cobli?.itens.find((item) => item.placa === rota.placa)}
                carregando={cobliCarregando}
                configurado={cobli?.configurado}
                erro={cobliErroTela ?? cobli?.erro ?? null}
                temEndereco={!!cobliPedidos.find((item) => item.placa === rota.placa)?.endereco}
                onAtualizar={() => void atualizarCobli()}
              />
              <ol className="mt-2 space-y-1">
                {rota.paradas.map((parada, indice) => {
                  const horario = horarioEstimado(indice);
                  const notas = notasDaParada(parada);
                  return (
                    <li key={parada.id} className="flex flex-wrap items-baseline gap-x-2 text-[11px]">
                      <span className={`rounded-full px-1.5 py-0.5 font-black ${horario > "18:00" ? "bg-red-500/15 text-red-700" : "bg-primary/10 text-primary"}`}>{horario}</span>
                      <span className="font-bold">{indice + 1}. {parada.local || parada.cliente}</span>
                      {notas.length > 0 && <span className="font-bold text-muted-foreground">NF {notas.join(", ")}</span>}
                      <span className="text-muted-foreground">{enderecoCompleto(parada)}</span>
                      <span className="text-muted-foreground">~1h30 por cliente</span>
                      {horario > "18:00" && <span className="font-black text-red-700">passa das 18:00</span>}
                      {editandoPlaca === rota.placa && (
                        <Button type="button" size="sm" variant="outline" className="h-6 gap-1 px-2 text-[11px] font-bold" onClick={() => abrirEdicao(parada)}>
                          <Pencil className="h-3 w-3" /> Editar
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">Horário estimado: cerca de 1h30 por cliente, a partir da saída da Hera às 10:00. Inclui 1 hora de almoço. Carga: HMT até 3.000 kg, ELO, FCV e FYQ até 6.000 kg, demais truck 14.000 kg. O Google Maps mostra o tempo real do trânsito ao abrir o link.</p>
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
          <p className="flex items-start gap-1.5 rounded-lg border border-border/60 bg-muted/20 px-2.5 py-1.5 text-[11px] font-bold text-muted-foreground">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span><span className="uppercase tracking-wide">Origem fixa:</span> {ORIGEM_ROTA}</span>
          </p>

          <div className="filtros-horizontais flex flex-wrap items-end gap-2.5">
            <div className="min-w-[14rem] flex-[2] space-y-1">
              <Label htmlFor="busca-paradas">Buscar parada</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="busca-paradas" value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar nome, fantasia, endereço, bairro, cidade, CEP..." className="h-10 pl-8" />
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

          {incompletos > 0 && (
            <div className="flex items-start gap-2 rounded-lg border-2 border-amber-400/70 bg-amber-400/10 p-2 text-[11px] font-bold text-amber-800" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {incompletos} parada(s) com <strong>Endereço incompleto</strong>. Toque em “Endereço incompleto” na parada para completar rua, cidade e UF antes de abrir o Google Maps.
              </span>
            </div>
          )}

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
                  const enderecoTexto = enderecoCompleto(endereco);
                  const incompleto = enderecoIncompleto(endereco);
                  const notas = notasDaParada(endereco);
                  return (
                    <li
                      key={endereco.id}
                      draggable={!busca}
                      onDragStart={(evento) => {
                        if (busca) return;
                        setArrastandoId(endereco.id);
                        evento.dataTransfer.effectAllowed = "move";
                        evento.dataTransfer.setData("text/plain", endereco.id);
                      }}
                      onDragOver={(evento) => {
                        if (!busca && arrastandoId && arrastandoId !== endereco.id) {
                          evento.preventDefault();
                          evento.dataTransfer.dropEffect = "move";
                        }
                      }}
                      onDrop={(evento) => {
                        if (busca) return;
                        evento.preventDefault();
                        const origem = arrastandoId || evento.dataTransfer.getData("text/plain");
                        if (origem) reposicionar(origem, endereco.id);
                        setArrastandoId(null);
                      }}
                      onDragEnd={() => setArrastandoId(null)}
                      className={`flex items-start gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5 ${arrastandoId === endereco.id ? "opacity-50 ring-2 ring-primary/50" : ""} ${!busca ? "cursor-grab" : ""}`}
                    >
                      {!busca && (
                        <span className="mt-0.5 shrink-0 text-muted-foreground" title="Arraste para reordenar" aria-hidden="true">
                          <GripVertical className="h-4 w-4" />
                        </span>
                      )}
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-black text-primary-foreground">{pos}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="break-words text-sm font-bold" title={endereco.local || endereco.endereco}>{endereco.local || endereco.endereco || "Sem identificação"}</p>
                          {endereco.fantasia && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground" title="Nome fantasia">{endereco.fantasia}</span>}
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-black text-primary">
                            {notas.length ? `NF ${notas.join(" / ")}` : "NF —"}
                          </span>
                        </div>
                        <p className={`mt-0.5 break-words text-xs ${incompleto ? "text-amber-700" : "text-muted-foreground"}`} title={enderecoTexto || "Sem endereço cadastrado"}>
                          {enderecoTexto || "Sem endereço cadastrado"}
                        </p>
                        {incompleto && (
                          <button
                            type="button"
                            onClick={() => abrirEdicao(endereco)}
                            className="mt-1 inline-flex items-center gap-1 rounded border border-amber-400/70 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-black uppercase text-amber-800 hover:bg-amber-400/20"
                          >
                            <AlertTriangle className="h-3 w-3" />Endereço incompleto · editar
                          </button>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={!!busca || pos <= 1} onClick={() => mover(endereco.id, -1)} title={busca ? "Limpe a busca para reordenar" : "Subir parada"} aria-label="Subir parada">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={!!busca || pos >= ordenadas.length} onClick={() => mover(endereco.id, 1)} title={busca ? "Limpe a busca para reordenar" : "Descer parada"} aria-label="Descer parada">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => abrirEdicao(endereco)} title="Editar endereço" aria-label="Editar endereço">
                          <Pencil className="h-3.5 w-3.5" />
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
                Arraste as paradas ou use as setas para mudar a ordem. O link abre o Google Maps na sequência exibida, saindo de {ORIGEM_ROTA}. Rotas com mais de 10 paradas são divididas automaticamente em trechos que compartilham uma parada.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={editando !== null} onOpenChange={(aberto) => { if (!aberto) setEditando(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar endereço da parada</DialogTitle>
          </DialogHeader>
          {editando && <EnderecoCampos editor={editando} onChange={alterarEditor} />}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setEditando(null)}>Cancelar</Button>
            <Button type="button" onClick={salvarEdicao}>Salvar endereço</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
