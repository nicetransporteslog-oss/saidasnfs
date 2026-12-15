import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ListChecks, LoaderCircle, Plus, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CampoData } from "@/components/campos";
import { normalizarTexto } from "@/lib/danfe";
import { isoParaBR } from "@/lib/datas";
import { descricaoLocal, fantasiaLocal, indexarEnderecos, type EnderecoEntrega } from "@/lib/enderecos";
import { TIPOS, formatarPlaca, normalizarLista, type Listas, type NF, type Viagem } from "@/lib/viagens";

type ChaveLista = "produto" | "veiculo" | "motorista" | "ajudante" | "local" | "faturadaPor";

type Respostas = {
  data: string;
  produto: string;
  veiculo: string;
  motorista: string;
  ajudante: string;
  paletes: string;
  perfil: string;
  entrada: string;
  saida: string;
  faturadaPor: string;
  nfNumero: string;
  nfQtde: string;
  nfPeso: string;
  nfLocal1: string;
  nfLocal2: string;
  nfTipo: string;
  nfConcluida: boolean;
  nfParcial: boolean;
  nfFaturadaPor: string;
  nfObs: string;
  nfAdicionarOutra: boolean;
  celular: boolean;
  cartao: boolean;
  rastreado: boolean;
  viagemLonga: boolean;
  nfAcompanhar: boolean;
  acompanharNumero: string;
  conferida: boolean;
};

type TipoPergunta = "data" | "texto" | "numero" | "lista" | "simnao" | "botoes";

type Pergunta = {
  id: keyof Respostas;
  grupo: "Viagem" | "Nota fiscal";
  rotulo: string;
  /** Rótulo usado no resumo final, quando precisa ser mais objetivo que a pergunta. */
  rotuloResumo?: string;
  tipo: TipoPergunta;
  chaveLista?: ChaveLista;
  opcoesFixas?: string[];
  dica?: string;
};

const hojeISO = () => new Date().toISOString().slice(0, 10);

const respostasIniciais = (): Respostas => ({
  data: hojeISO(),
  produto: "",
  veiculo: "",
  motorista: "",
  ajudante: "",
  paletes: "",
  perfil: "",
  entrada: "",
  saida: "",
  faturadaPor: "",
  nfNumero: "",
  nfQtde: "",
  nfPeso: "",
  nfLocal1: "",
  nfLocal2: "",
  nfTipo: "",
  nfConcluida: false,
  nfParcial: false,
  nfFaturadaPor: "",
  nfObs: "",
  nfAdicionarOutra: false,
  celular: true,
  cartao: false,
  rastreado: true,
  viagemLonga: false,
  nfAcompanhar: false,
  acompanharNumero: "",
  conferida: false,
});

const PERGUNTAS: Pergunta[] = [
  { id: "data", grupo: "Viagem", rotulo: "Qual é a data da viagem?", tipo: "data", dica: "Hoje, automático" },
  { id: "produto", grupo: "Viagem", rotulo: "Qual é o produto?", tipo: "lista", chaveLista: "produto" },
  { id: "veiculo", grupo: "Viagem", rotulo: "Qual é a placa?", tipo: "lista", chaveLista: "veiculo" },
  { id: "motorista", grupo: "Viagem", rotulo: "Quem é o motorista?", tipo: "lista", chaveLista: "motorista" },
  { id: "ajudante", grupo: "Viagem", rotulo: "Quem é o ajudante?", tipo: "lista", chaveLista: "ajudante" },
  { id: "paletes", grupo: "Viagem", rotulo: "Quantos paletes?", tipo: "numero" },
  { id: "entrada", grupo: "Viagem", rotulo: "Peso de entrada (kg)", tipo: "numero" },
  { id: "saida", grupo: "Viagem", rotulo: "Peso de saída (kg)", tipo: "numero" },
  { id: "nfNumero", grupo: "Nota fiscal", rotulo: "Número da nota fiscal", tipo: "texto" },
  { id: "nfQtde", grupo: "Nota fiscal", rotulo: "Quantas peças tem na nota?", tipo: "numero" },
  { id: "nfPeso", grupo: "Nota fiscal", rotulo: "Peso da NF (kg)", tipo: "numero" },
  { id: "nfLocal1", grupo: "Nota fiscal", rotulo: "Para onde vai a venda?", rotuloResumo: "Local de entrega 1 (venda)", tipo: "lista", chaveLista: "local", dica: "Local de entrega 1" },
  { id: "nfLocal2", grupo: "Nota fiscal", rotulo: "E a remessa, vai para onde?", rotuloResumo: "Local de entrega 2 (remessa)", tipo: "lista", chaveLista: "local", dica: "Local de entrega 2 — se não tiver remessa, toque em Pular" },
  { id: "nfTipo", grupo: "Nota fiscal", rotulo: "Essa nota é de que tipo?", tipo: "botoes", opcoesFixas: TIPOS },
  { id: "nfConcluida", grupo: "Nota fiscal", rotulo: "Nota concluída?", tipo: "simnao" },
  { id: "nfParcial", grupo: "Nota fiscal", rotulo: "É parcial?", tipo: "simnao" },
  { id: "nfFaturadaPor", grupo: "Nota fiscal", rotulo: "Faturada por qual empresa?", tipo: "lista", chaveLista: "faturadaPor" },
  { id: "nfObs", grupo: "Nota fiscal", rotulo: "Observação da nota", tipo: "texto" },
  { id: "nfAdicionarOutra", grupo: "Nota fiscal", rotulo: "Tem outra nota nessa viagem?", tipo: "simnao", dica: "Sim começa uma nova nota; Não segue para a revisão" },
];

/** Campos que pertencem a uma nota fiscal: cada nota guarda sua própria cópia. */
type NotaRespostas = Pick<
  Respostas,
  "nfNumero" | "nfQtde" | "nfPeso" | "nfLocal1" | "nfLocal2" | "nfTipo" | "nfConcluida" | "nfParcial" | "nfFaturadaPor" | "nfObs"
>;

type ItemHistorico = { grupo: Pergunta["grupo"]; rotulo: string; texto: string };

const IDX_PRIMEIRA_NF = PERGUNTAS.findIndex((p) => p.id === "nfNumero");
const IDX_ADICIONAR_NOTA = PERGUNTAS.findIndex((p) => p.id === "nfAdicionarOutra");

const up = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");

/** Converte texto digitado em número, aceitando vírgula ou ponto decimal. */
const numero = (v: unknown) => {
  const t = String(v ?? "").trim();
  if (!t) return 0;
  const normalizado = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  return Number(normalizado) || 0;
};

const inteiro = (v: unknown) => Math.round(numero(v));

/** Lista suspensa que filtra conforme digita: primeiro quem começa com o termo, depois quem contém. */
function CampoLista({
  valor,
  opcoes,
  aoMudar,
  placeholder,
  autoFocus,
  descricao,
  sinonimos,
}: {
  valor: string;
  opcoes: string[];
  aoMudar: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  descricao?: ((o: string) => string) | undefined;
  sinonimos?: ((o: string) => string) | undefined;
}) {
  const [texto, setTexto] = useState(valor);
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(0);

  useEffect(() => {
    setTexto(valor);
  }, [valor]);

  const sugestoes = useMemo(() => {
    const termo = normalizarTexto(texto);
    const base = opcoes.filter((o) => o && normalizarTexto(o) !== termo);
    if (!termo) return base.slice(0, 8);
    const combina = (o: string) =>
      normalizarTexto([o, sinonimos?.(o) ?? "", descricao?.(o) ?? ""].join(" ")).includes(termo);
    const prefixo = base.filter((o) =>
      normalizarTexto(o).startsWith(termo) || normalizarTexto(sinonimos?.(o) ?? "").startsWith(termo));
    const contem = base.filter((o) => !prefixo.includes(o) && combina(o));
    return [...prefixo, ...contem].slice(0, 8);
  }, [texto, opcoes, descricao, sinonimos]);

  const escolher = (v: string) => {
    setTexto(v);
    aoMudar(v);
    setAberto(false);
  };

  return (
    <div className="relative">
      <Input
        value={texto}
        placeholder={placeholder}
        autoComplete="off"
        autoFocus={autoFocus}
        onChange={(e) => {
          setTexto(e.target.value);
          aoMudar(e.target.value);
          setDestaque(0);
          setAberto(true);
        }}
        onFocus={() => setAberto(true)}
        onBlur={() => window.setTimeout(() => setAberto(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAberto(true);
            setDestaque((d) => Math.min(d + 1, Math.max(0, sugestoes.length - 1)));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setDestaque((d) => Math.max(d - 1, 0));
          } else if (e.key === "Enter" && aberto && sugestoes[destaque]) {
            e.preventDefault();
            escolher(sugestoes[destaque]!);
          } else if (e.key === "Escape") {
            setAberto(false);
          }
        }}
      />
      {descricao?.(valor) && (
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{descricao(valor)}</p>
      )}
      {aberto && sugestoes.length > 0 && (
        <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-md border-2 border-border bg-popover p-1 shadow-lg">
          {sugestoes.map((o, i) => (
            <button
              key={o}
              type="button"
              className={`block w-full rounded px-2 py-1.5 text-left text-sm ${i === destaque ? "bg-accent text-accent-foreground" : "hover:bg-accent hover:text-accent-foreground"}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => escolher(o)}
            >
              <span className="block">{o}</span>
              {descricao?.(o) && <span className="block text-[10px] leading-snug opacity-80">{descricao(o)}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CadastroPerguntas({
  listas,
  viagens,
  enderecos,
  diasComCadastro,
  onAdicionarLista,
  onSalvar,
  onVerRegistros,
}: {
  listas: Listas;
  viagens: Viagem[];
  enderecos: EnderecoEntrega[];
  diasComCadastro: string[];
  onAdicionarLista: (chave: keyof Listas, valor: string) => void;
  onSalvar: (v: Viagem) => Promise<void>;
  onVerRegistros: () => void;
}) {
  const [respostas, setRespostas] = useState<Respostas>(respostasIniciais);
  const [passo, setPasso] = useState(0);
  const [revisao, setRevisao] = useState(false);
  const [extras, setExtras] = useState<Record<string, string[]>>({});
  const [novoItem, setNovoItem] = useState("");
  const [notasExtras, setNotasExtras] = useState<NotaRespostas[]>([]);
  const [rascunhoNotas, setRascunhoNotas] = useState<NotaRespostas[]>([]);
  const [historico, setHistorico] = useState<ItemHistorico[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const topoRef = useRef<HTMLDivElement>(null);
  const conversaRef = useRef<HTMLDivElement>(null);
  const indiceEnderecos = useMemo(() => indexarEnderecos(enderecos), [enderecos]);
  const descricaoLocalDe = (local: string) => descricaoLocal(local, indiceEnderecos);
  const sinonimosLocalDe = (local: string) => fantasiaLocal(local, indiceEnderecos);

  const definir = (id: keyof Respostas, valor: string | boolean) =>
    setRespostas((prev) => ({ ...prev, [id]: valor }) as Respostas);

  const opcoesPorChave = useMemo<Record<ChaveLista, string[]>>(() => ({
    produto: normalizarLista([...listas.produto, ...viagens.map((v) => v.produto)]),
    veiculo: normalizarLista([...listas.veiculo, ...viagens.map((v) => v.veiculo)]),
    motorista: normalizarLista([...listas.motorista, ...viagens.map((v) => v.motorista)]),
    ajudante: normalizarLista([...listas.ajudante, ...viagens.map((v) => v.ajudante)]),
    local: normalizarLista([...listas.local, ...viagens.flatMap((v) => v.nfs.map((n) => n.local))]),
    faturadaPor: normalizarLista([
      ...listas.faturadaPor,
      ...viagens.map((v) => v.faturadaPor ?? ""),
      ...viagens.flatMap((v) => v.nfs.map((n) => n.faturadaPor ?? "")),
    ]),
  }), [listas, viagens]);

  const opcoesPergunta = (p: Pergunta): string[] => {
    const proprios = extras[p.id] ?? [];
    if (p.opcoesFixas) return normalizarLista([...p.opcoesFixas, ...viagens.flatMap((v) => v.nfs.map((n) => n.tipo)), ...proprios]);
    if (p.chaveLista) return normalizarLista([...opcoesPorChave[p.chaveLista], ...proprios]);
    return [];
  };

  const total = PERGUNTAS.length;
  const progresso = revisao ? 100 : Math.round((passo / total) * 100);

  /** Texto exibido no balão de resposta do histórico. */
  const textoDoValor = (p: Pergunta, valor: string | boolean) => {
    if (typeof valor === "boolean") return valor ? "Sim" : "Não";
    if (p.tipo === "data") return valor ? isoParaBR(String(valor)) : "(pulado)";
    const texto = String(valor ?? "").trim();
    return texto || "(pulado)";
  };

  const registrarResposta = (p: Pergunta, valor: string | boolean) =>
    setHistorico((prev) => [...prev, { grupo: p.grupo, rotulo: p.rotulo, texto: textoDoValor(p, valor) }]);

  /** Instantâneo dos campos da nota em preenchimento. */
  const notaAtualRespostas = (): NotaRespostas => ({
    nfNumero: respostas.nfNumero,
    nfQtde: respostas.nfQtde,
    nfPeso: respostas.nfPeso,
    nfLocal1: respostas.nfLocal1,
    nfLocal2: respostas.nfLocal2,
    nfTipo: respostas.nfTipo,
    nfConcluida: respostas.nfConcluida,
    nfParcial: respostas.nfParcial,
    nfFaturadaPor: respostas.nfFaturadaPor,
    nfObs: respostas.nfObs,
  });

  const limparCamposNota = () => setRespostas((prev) => ({
    ...prev,
    nfNumero: "",
    nfQtde: "",
    nfPeso: "",
    nfLocal1: "",
    nfLocal2: "",
    nfTipo: "",
    nfConcluida: false,
    nfParcial: false,
    nfFaturadaPor: "",
    nfObs: "",
    nfAdicionarOutra: false,
  }));

  const notaVaziaResp = (n: NotaRespostas) =>
    !n.nfNumero.trim() && !n.nfQtde.trim() && !n.nfPeso.trim() && !n.nfLocal1.trim() && !n.nfLocal2.trim()
    && !n.nfTipo.trim() && !n.nfFaturadaPor.trim() && !n.nfObs.trim() && !n.nfConcluida && !n.nfParcial;

  const notaParaNF = (n: NotaRespostas): NF => {
    const local = [up(n.nfLocal1), up(n.nfLocal2)].filter(Boolean);
    return {
      id: crypto.randomUUID(),
      nf: String(n.nfNumero).trim(),
      qtde: inteiro(n.nfQtde),
      peso: numero(n.nfPeso),
      cliente: "",
      local: local.join(" / "),
      tipo: up(n.nfTipo) || "ENTREGA 1",
      conferida: false,
      concluida: n.nfConcluida,
      parcial: n.nfParcial,
      tipoDocumento: "NOTA",
      faturadaPor: up(n.nfFaturadaPor),
      obs: String(n.nfObs).trim(),
    };
  };

  // Mantém a pergunta atual visível no rodapé, rolando a conversa para baixo.
  useEffect(() => {
    const el = conversaRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [passo, revisao, historico.length, notasExtras.length]);

  const proximo = () => {
    if (passo < total - 1) setPasso(passo + 1);
    else setRevisao(true);
    setSalvo(false);
  };

  const avancar = () => {
    const p = PERGUNTAS[passo]!;
    const valor = respostas[p.id];
    if (p.tipo === "lista" && typeof valor === "string" && valor.trim()) {
      const existentes = opcoesPergunta(p);
      if (!existentes.some((o) => normalizarTexto(o) === normalizarTexto(valor))) {
        if (p.chaveLista) onAdicionarLista(p.chaveLista, valor);
        else setExtras((prev) => ({ ...prev, [p.id]: [...(prev[p.id] ?? []), valor] }));
      }
    }
    registrarResposta(p, valor);
    // "Sim" guarda a nota atual e volta às perguntas da nota fiscal para preencher a próxima.
    if (p.id === "nfAdicionarOutra" && Boolean(valor)) {
      const rascunho = rascunhoNotas[0];
      setNotasExtras((prev) => [...prev, notaAtualRespostas()]);
      if (rascunho) {
        setRascunhoNotas((prev) => prev.slice(1));
        setRespostas((prev) => ({ ...prev, ...rascunho, nfAdicionarOutra: false }));
      } else {
        limparCamposNota();
      }
      setPasso(IDX_PRIMEIRA_NF);
      return;
    }
    proximo();
  };

  const voltar = () => {
    setSalvo(false);
    setHistorico((prev) => prev.slice(0, -1));
    if (revisao) {
      setRevisao(false);
      setPasso(total - 1);
      return;
    }
    // Ao voltar da primeira pergunta de uma nova nota, a nota anterior volta a ser editada.
    if (passo === IDX_PRIMEIRA_NF && notasExtras.length > 0) {
      const ultima = notasExtras[notasExtras.length - 1]!;
      setRascunhoNotas((prev) => [notaAtualRespostas(), ...prev]);
      setNotasExtras((prev) => prev.slice(0, -1));
      setRespostas((prev) => ({ ...prev, ...ultima }));
      setPasso(IDX_ADICIONAR_NOTA);
      return;
    }
    setPasso((p) => Math.max(0, p - 1));
  };

  const pular = () => {
    const p = PERGUNTAS[passo]!;
    let valor: string | boolean;
    if (p.id === "data") {
      valor = hojeISO();
      definir("data", valor);
    } else if (typeof respostas[p.id] === "boolean") {
      valor = false;
      definir(p.id, false);
    } else {
      valor = "";
      definir(p.id, "");
    }
    registrarResposta(p, valor);
    proximo();
  };

  const montarViagem = (): Viagem => {
    const notasBase = [...notasExtras, notaAtualRespostas()];
    const notas = notasBase.filter((n) => !notaVaziaResp(n));
    if (notas.length === 0) notas.push(notaAtualRespostas());
    return {
      id: crypto.randomUUID(),
      data: respostas.data || hojeISO(),
      produto: up(respostas.produto),
      veiculo: formatarPlaca(up(respostas.veiculo)),
      motorista: up(respostas.motorista),
      ajudante: up(respostas.ajudante),
      paletes: inteiro(respostas.paletes),
      perfil: up(respostas.perfil),
      entrada: numero(respostas.entrada),
      saida: numero(respostas.saida),
      // Campos automáticos fixos: o cadastro por perguntas não pede mais essas informações.
      celular: true,
      cartao: false,
      rastreado: true,
      viagemLonga: false,
      nfAcompanhar: "",
      faturadaPor: up(respostas.faturadaPor),
      nfs: notas.map(notaParaNF),
    };
  };

  const persistirNovos = () => {
    const pares: [ChaveLista | null, string][] = [
      ["produto", respostas.produto],
      ["veiculo", respostas.veiculo],
      ["motorista", respostas.motorista],
      ["ajudante", respostas.ajudante],
    ];
    for (const nota of [...notasExtras, notaAtualRespostas()]) {
      pares.push(["local", nota.nfLocal1], ["local", nota.nfLocal2], ["faturadaPor", nota.nfFaturadaPor]);
    }
    for (const [chave, valorBruto] of pares) {
      if (!chave) continue;
      const valor = valorBruto.trim();
      if (!valor) continue;
      if (!opcoesPorChave[chave].some((o) => normalizarTexto(o) === normalizarTexto(valor))) {
        onAdicionarLista(chave, valor);
      }
    }
  };

  const salvar = async () => {
    if (salvando) return;
    persistirNovos();
    setSalvando(true);
    try {
      await onSalvar(montarViagem());
      setSalvo(true);
      toast.success("Viagem salva no Saídas");
      topoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      toast.error("Não foi possível salvar: " + (e instanceof Error ? e.message : "erro"));
    } finally {
      setSalvando(false);
    }
  };

  const reiniciar = () => {
    setRespostas(respostasIniciais());
    setPasso(0);
    setRevisao(false);
    setExtras({});
    setNotasExtras([]);
    setRascunhoNotas([]);
    setHistorico([]);
    setSalvo(false);
    topoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /** Na revisão, guarda a nota atual e volta às perguntas para preencher mais uma. */
  const adicionarOutraNaRevisao = () => {
    const p = PERGUNTAS[IDX_ADICIONAR_NOTA]!;
    setHistorico((prev) => [...prev.slice(0, -1), { grupo: p.grupo, rotulo: p.rotulo, texto: "Sim" }]);
    setNotasExtras((prev) => [...prev, notaAtualRespostas()]);
    const rascunho = rascunhoNotas[0];
    if (rascunho) {
      setRascunhoNotas((prev) => prev.slice(1));
      setRespostas((prev) => ({ ...prev, ...rascunho, nfAdicionarOutra: false }));
    } else {
      limparCamposNota();
    }
    setRevisao(false);
    setPasso(IDX_PRIMEIRA_NF);
    setSalvo(false);
  };

  const campoPara = (p: Pergunta, naRevisao: boolean) => {
    const valor = respostas[p.id];
    if (p.tipo === "data") {
      return <CampoData value={String(valor ?? "")} onChange={(iso) => definir(p.id, iso)} diasComCadastro={diasComCadastro} />;
    }
    if (p.tipo === "lista") {
      return (
        <CampoLista
          valor={String(valor ?? "")}
          opcoes={opcoesPergunta(p)}
          aoMudar={(v) => definir(p.id, v)}
          placeholder={p.grupo === "Nota fiscal" ? "Digite ou selecione..." : "Digite ou selecione..."}
          autoFocus={!naRevisao}
          descricao={p.chaveLista === "local" ? descricaoLocalDe : undefined}
          sinonimos={p.chaveLista === "local" ? sinonimosLocalDe : undefined}
        />
      );
    }
    if (p.tipo === "botoes") {
      const opcoes = opcoesPergunta(p);
      return (
        <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          {opcoes.map((opcao) => (
            <Button
              key={opcao}
              type="button"
              variant={normalizarTexto(String(valor ?? "")) === normalizarTexto(opcao) ? "default" : "outline"}
              className="h-auto min-h-11 justify-start whitespace-normal px-3 py-2 text-left text-sm font-bold leading-tight"
              onClick={() => definir(p.id, opcao)}
            >
              {opcao}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            value={novoItem}
            onChange={(e) => setNovoItem(e.target.value)}
            placeholder="Adicionar outro item..."
            className="h-11"
          />
          <Button
            type="button"
            variant="outline"
            className="h-11 shrink-0 font-bold"
            onClick={() => {
              const item = novoItem.trim().replace(/\s+/g, " ").toUpperCase();
              if (!item) return;
              setExtras((prev) => ({ ...prev, [p.id]: normalizarLista([...(prev[p.id] ?? []), item]) }));
              definir(p.id, item);
              setNovoItem("");
            }}
          >
            + Adicionar
          </Button>
        </div>
        </div>
      );
    }
    if (p.tipo === "simnao") {
      return (
        <div className="flex gap-2">
          {[true, false].map((opcao) => (
            <Button
              key={String(opcao)}
              type="button"
              size="sm"
              variant={Boolean(valor) === opcao ? "default" : "outline"}
              onClick={() => definir(p.id, opcao)}
            >
              {opcao ? <Check className="h-4 w-4" /> : null}
              {opcao ? "Sim" : "Não"}
            </Button>
          ))}
        </div>
      );
    }
    return (
      <Input
        value={String(valor ?? "")}
        placeholder={p.tipo === "numero" ? "0" : "Digite..."}
        inputMode={p.tipo === "numero" ? "decimal" : "text"}
        autoFocus={!naRevisao}
        onChange={(e) => definir(p.id, e.target.value)}
      />
    );
  };

  const notasPreenchidas = notasExtras
    .map((nota, indice) => ({ nota, indice }))
    .filter(({ nota }) => !notaVaziaResp(nota));
  const atual = PERGUNTAS[passo]!;

  if (salvo) {
    return (
      <div ref={topoRef} className="mx-auto w-full max-w-3xl">
        <div className="rounded-2xl border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="h-7 w-7" />
          </div>
          <h2 className="font-display text-2xl font-black uppercase">Viagem salva no Saídas</h2>
          <p className="mt-1 text-sm text-muted-foreground">Registro gravado e conferido no banco.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button onClick={reiniciar}><RotateCcw className="h-4 w-4" />Nova viagem</Button>
            <Button variant="outline" onClick={onVerRegistros}><ListChecks className="h-4 w-4" />Ver registros</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={topoRef} className="mx-auto w-full max-w-3xl space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-black uppercase">Cadastro por perguntas</h2>
          <p className="text-xs text-muted-foreground">
            {revisao ? "Confira o resumo, ajuste se precisar e salve a viagem." : `${atual.grupo} · pergunta ${passo + 1} de ${total}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-2 w-28 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progresso}%` }} />
          </div>
          <span className="text-xs font-black">{progresso}%</span>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
        <div ref={conversaRef} className="max-h-[52vh] space-y-2.5 overflow-y-auto pr-1 md:max-h-[58vh]">
          {historico.map((h, i) => (
            <div key={`${h.rotulo}-${i}`} className="space-y-1.5">
              <div className="max-w-[90%] rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{h.grupo}</span>
                {h.rotulo}
              </div>
              <div className="ml-auto max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-right text-sm font-bold text-primary-foreground">
                {h.texto}
              </div>
            </div>
          ))}
          {!revisao && (
            <div className="max-w-[90%] rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{atual.grupo}</span>
              {atual.rotulo}
              {atual.dica && <span className="mt-0.5 block text-[10px] text-muted-foreground">{atual.dica}</span>}
            </div>
          )}
        </div>

        {!revisao ? (
          <div className="rounded-xl border-2 border-primary/30 bg-background/60 p-2.5 sm:p-3">
            <div key={passo}>{campoPara(atual, false)}</div>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={voltar} disabled={passo === 0}>
                <ArrowLeft className="h-4 w-4" />Voltar
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={pular}>Pular</Button>
              <Button type="button" size="sm" onClick={avancar}>
                {passo === total - 1 ? "Revisar" : "Continuar"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-primary/25 bg-background/60 px-3 py-2">
              <div className="min-w-0 text-xs">
                <p className="font-black uppercase tracking-wide">Notas nesta viagem: {notasPreenchidas.length + 1}</p>
                {notasPreenchidas.length > 0 && (
                  <ul className="mt-1 flex flex-wrap gap-1">
                    {notasPreenchidas.map(({ nota, indice }) => (
                      <li key={indice}>
                        <button
                          type="button"
                          onClick={() => setNotasExtras((prev) => prev.filter((_, j) => j !== indice))}
                          className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold text-foreground hover:bg-destructive/15"
                          title="Remover esta nota da viagem"
                        >
                          NF {up(nota.nfNumero) || "—"}
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Button type="button" size="sm" variant="outline" onClick={adicionarOutraNaRevisao}>
                <Plus className="h-4 w-4" />Adicionar outra nota
              </Button>
            </div>

            {(["Viagem", "Nota fiscal"] as const).map((grupo) => (
              <section key={grupo} className="space-y-2">
                <h3 className="text-[11px] font-black uppercase tracking-wide text-muted-foreground">{grupo}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {PERGUNTAS.filter((p) => p.grupo === grupo && p.id !== "nfAdicionarOutra").map((p) => (
                    <div key={p.id} className={p.tipo === "data" || p.tipo === "botoes" ? "sm:col-span-2" : ""}>
                      <span className="mb-0.5 block text-[11px] font-bold">{p.rotuloResumo ?? p.rotulo}</span>
                      {campoPara(p, true)}
                    </div>
                  ))}
                </div>
              </section>
            ))}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
              <Button type="button" variant="ghost" onClick={voltar} disabled={salvando}>
                <ArrowLeft className="h-4 w-4" />Voltar às perguntas
              </Button>
              <Button type="button" onClick={salvar} disabled={salvando}>
                {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {salvando ? "Salvando..." : "Salvar viagem"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
