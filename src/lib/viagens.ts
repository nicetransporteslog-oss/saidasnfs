import { LOCAIS_ENTREGA_PADRAO } from "./locais-padrao";
import { formatarPlaca } from "./placas";
import { PLACAS_PADRAO } from "./placas-padrao";

export { formatarPlaca, placaCanonica } from "./placas";

export type TipoDocumento = "NOTA" | "ORÇAMENTO";
export type StatusOcr = "nao-lido" | "lido" | "sem-codigo" | "orcamento" | "erro";
export type LeituraOcr = { status: StatusOcr; codigo?: string; imagem?: string; atualizadoEm?: string; detalhes?: string };
export type CodigoBarras = { id: string; codigo: string; imagem: string; criadoEm: string; atualizadoEm?: string; nf?: string; origem?: string };
export type NF = { id?: string; nf: string; qtde: number; peso: number; cliente: string; local: string; tipo: string; conferida: boolean; assinada?: string; concluida?: boolean; parcial?: boolean; situacoes?: string[]; tipoDocumento?: TipoDocumento; faturadaPor?: string; obs?: string; ocr?: LeituraOcr };
export type ComentarioViagem = { id: string; texto: string; criadoEm: string };
/** Abastecimento da viagem — mantido em lista para permitir mais de um registro. */
export type Abastecimento = { id?: string; litros: number; valor: number; km: number; local: string; formaPagamento: string; comprovante?: string[] };
/** Linha da programação de entregas (modelo da imagem de referência). */
export type ProgramacaoLinha = {
  id: string; data: string; veiculo: string; motorista: string; ajudante: string;
  entrega: string; peso: number; tipoLocal: string; viagem: string;
};
export type Viagem = {
  id: string; data: string; produto: string; veiculo: string; motorista: string; ajudante: string;
  paletes: number; perfil: string; entrada: number; saida: number;
  celular: boolean; cartao: boolean; rastreado: boolean; viagemLonga?: boolean; viagem?: boolean; nfAcompanhar?: string; nfs: NF[]; obs?: string; faturadaPor?: string; comentarios?: ComentarioViagem[]; fotosCarga?: string[]; romaneio?: string[]; cte?: string[]; mdfE?: string[];
  litrosCombustivel?: number; valorAbastecido?: number; kmAbastecido?: number; localAbastecimento?: string; formaPagamento?: string; pesoEstabelecido?: number; qtdeEstabelecida?: number; abastecimentos?: Abastecimento[];
  /** Recortes e chaves lidos por OCR; viajam no próprio JSON da viagem, sem migração de banco. */
  codigosBarras?: CodigoBarras[];
  /** Registro exclusivo da programação de entregas — não aparece no Painel nem em Registros. */
  ehProgramacao?: boolean; programacao?: ProgramacaoLinha[];
};

export const NAO_CONTA = ["REAGENDADA", "CANCELADA", "DEVOLUÇÃO"];
export const contaNf = (n: NF) => !NAO_CONTA.includes(n.tipo);
/** Nota sem número preenchido — usada para destacar a linha em amarelo. */
export const semNumeroNF = (n: Pick<NF, "nf">) => !String(n.nf ?? "").trim();
export const nfsValidas = (v: Pick<Viagem, "nfs">) => v.nfs.filter(contaNf);

/** Ordena as notas por número de entrega (Entrega 1, Entrega 2...), com parciais e sem número depois. */
export const ordenarNotasPorEntrega = (nfs: NF[]) => [...nfs].sort((a, b) => {
  const num = (n: NF) => Number((n.tipo.match(/\d+/) ?? [Number.MAX_SAFE_INTEGER])[0]);
  const parcial = (n: NF) => (/PARCIAL/i.test(n.tipo) ? 1 : 0);
  return num(a) - num(b) || parcial(a) - parcial(b) || a.tipo.localeCompare(b.tipo, "pt-BR");
});
export const concluidas = (vs: Viagem[]) => vs;
export const pesoViagem = (v: Pick<Viagem, "nfs">) => nfsValidas(v).reduce((s, n) => s + (Number(n.peso) || 0), 0);

export const TIPOS = ["ENTREGA 1", "ENTREGA 2", "ENTREGA 3", "ENTREGA 4", "ENTREGA PARCIAL 1", "ENTREGA PARCIAL 2", "ENTREGA PARCIAL 3", "ENTREGA PARCIAL 4", "RETIRA PARCIAL", "COLETA", "REAGENDADA", "CANCELADA", "DEVOLUÇÃO"];
export const pesoLiquido = (v: Pick<Viagem, "entrada" | "saida">) => Math.abs((Number(v.saida) || 0) - (Number(v.entrada) || 0));
/** Diferença = saída − peso total das NFs − entrada */
export const diferenca = (entrada: number, saida: number, pesoNfs: number) => (Number(saida) || 0) - (Number(pesoNfs) || 0) - (Number(entrada) || 0);
/** Diferença exibida = peso líquido − peso total das NFs válidas − paletes */
export const diferencaViagem = (v: Pick<Viagem, "entrada" | "saida" | "paletes" | "nfs">) =>
  pesoLiquido(v) - pesoViagem(v) - (Number(v.paletes) || 0);
export function pesoPorMes(vs: Viagem[]) {
  const m = new Map<string, { mes: string; peso: number; viagens: number }>();
  for (const v of vs) { const k = v.data.slice(0, 7); const e = m.get(k) ?? { mes: k, peso: 0, viagens: 0 }; e.peso += pesoViagem(v); e.viagens += 1; m.set(k, e); }
  return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}

export function pesoPorDia(vs: Viagem[]) {
  const m = new Map<string, { data: string; peso: number; nfs: number; viagens: number; veiculos: number; saida: number; placas: Set<string> }>();
  for (const v of vs) {
    const e = m.get(v.data) ?? { data: v.data, peso: 0, nfs: 0, viagens: 0, veiculos: 0, saida: 0, placas: new Set<string>() };
    e.peso += pesoViagem(v); e.nfs += nfsValidas(v).length; e.viagens += 1; e.saida += Number(v.saida) || 0; e.placas.add(formatarPlaca(v.veiculo)); e.veiculos = e.placas.size; m.set(v.data, e);
  }
  return [...m.values()].map(({ placas: _p, ...r }) => r).sort((a, b) => a.data.localeCompare(b.data));
}

export function pesoPorCaminhao(vs: Viagem[]) {
  const m = new Map<string, { veiculo: string; peso: number; nfs: number; viagens: number }>();
  for (const v of vs) {
    const k = formatarPlaca(v.veiculo) || "—";
    const e = m.get(k) ?? { veiculo: k, peso: 0, nfs: 0, viagens: 0 };
    e.peso += pesoViagem(v); e.nfs += nfsValidas(v).length; e.viagens += 1; m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.peso - a.peso);
}

export function pesoPorProduto(vs: Viagem[]) {
  const grupos = new Map<string, { produto: string; peso: number; saida: number; viagens: number; nfs: number }>();
  for (const v of concluidas(vs)) {
    const produto = v.produto.trim().toUpperCase() || "SEM PRODUTO";
    const grupo = grupos.get(produto) ?? { produto, peso: 0, saida: 0, viagens: 0, nfs: 0 };
    grupo.peso += pesoViagem(v); grupo.saida += Number(v.saida) || 0;
    grupo.viagens += 1; grupo.nfs += nfsValidas(v).length;
    grupos.set(produto, grupo);
  }
  return [...grupos.values()].sort((a, b) => b.peso - a.peso);
}

/** Abastecimento acumulado por mês e veículo (valor em R$, litros e abastecimentos). */
export function abastecimentoAcumulado(vs: Viagem[]) {
  const m = new Map<string, { mes: string; veiculo: string; valor: number; litros: number; abastecimentos: number }>();
  for (const v of vs) {
    const valor = Number(v.valorAbastecido) || 0;
    const litros = Number(v.litrosCombustivel) || 0;
    if (!valor && !litros) continue;
    const mes = v.data.slice(0, 7);
    const veiculo = formatarPlaca(v.veiculo) || "—";
    const k = `${mes}|${veiculo}`;
    const e = m.get(k) ?? { mes, veiculo, valor: 0, litros: 0, abastecimentos: 0 };
    e.valor += valor; e.litros += litros; e.abastecimentos += 1; m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.mes.localeCompare(a.mes) || a.veiculo.localeCompare(b.veiculo, "pt-BR"));
}

export type ItemCombustivel = { litros: number; valor: number; km: number };

/** Itens de abastecimento que ainda não foram marcados como processados.
 *  Compartilhado pelo ranking por veículo e pelo resumo único de combustível. */
export function itensCombustivel(v: Viagem, processados: ReadonlySet<string> = new Set()): ItemCombustivel[] {
  if (v.abastecimentos?.length) {
    return v.abastecimentos
      .map((a, i) => ({ a, chave: `${v.id}|${a.id ?? i}` }))
      .filter(({ a, chave }) => !processados.has(chave)
        && !!(Number(a.litros) || Number(a.valor) || Number(a.km) || a.local?.trim() || a.formaPagamento?.trim() || a.comprovante?.length))
      .map(({ a }) => ({ litros: Number(a.litros) || 0, valor: Number(a.valor) || 0, km: Number(a.km) || 0 }));
  }
  if (processados.has(`${v.id}|legado`)) return [];
  const litros = Number(v.litrosCombustivel) || 0;
  const valor = Number(v.valorAbastecido) || 0;
  return litros || valor ? [{ litros, valor, km: Number(v.kmAbastecido) || 0 }] : [];
}

/** Ranking de combustível abastecido por veículo: litros, valor e quantidade de abastecimentos.
 *  Itens marcados como processados (card limpo ao salvar) ficam de fora do ranking. */
export function abastecimentoPorVeiculo(vs: Viagem[], processados: ReadonlySet<string> = new Set()) {
  const m = new Map<string, { veiculo: string; litros: number; valor: number; abastecimentos: number }>();
  for (const v of vs) {
    const itens = itensCombustivel(v, processados);
    if (!itens.length) continue;
    const veiculo = formatarPlaca(v.veiculo) || "—";
    const e = m.get(veiculo) ?? { veiculo, litros: 0, valor: 0, abastecimentos: 0 };
    for (const i of itens) { e.litros += i.litros; e.valor += i.valor; e.abastecimentos += 1; }
    m.set(veiculo, e);
  }
  return [...m.values()].sort((a, b) => b.litros - a.litros || a.veiculo.localeCompare(b.veiculo, "pt-BR"));
}

/** Resumo completo de combustível para um único KPI: totais, quilometragem e destaque por motorista. */
export function resumoCombustivel(vs: Viagem[], processados: ReadonlySet<string> = new Set()) {
  const m = new Map<string, { motorista: string; litros: number; valor: number; abastecimentos: number }>();
  let litros = 0; let valor = 0; let km = 0; let abastecimentos = 0;
  for (const v of vs) {
    const itens = itensCombustivel(v, processados);
    if (!itens.length) continue;
    const motorista = String(v.motorista ?? "").trim().toLocaleUpperCase("pt-BR") || "SEM MOTORISTA";
    const e = m.get(motorista) ?? { motorista, litros: 0, valor: 0, abastecimentos: 0 };
    for (const i of itens) {
      litros += i.litros; valor += i.valor; km += i.km; abastecimentos += 1;
      e.litros += i.litros; e.valor += i.valor; e.abastecimentos += 1;
    }
    m.set(motorista, e);
  }
  const motoristaTop = [...m.values()].sort((a, b) => b.litros - a.litros || b.valor - a.valor || a.motorista.localeCompare(b.motorista, "pt-BR"))[0];
  return { litros, valor, km, abastecimentos, motoristaTop };
}

/** Peso acumulado por produto, mês e veículo. */
export function pesoProdutoMesVeiculo(vs: Viagem[]) {
  const m = new Map<string, { produto: string; mes: string; veiculo: string; peso: number; nfs: number; viagens: number }>();
  for (const v of vs) {
    const mes = v.data.slice(0, 7);
    const produto = v.produto.trim().toUpperCase() || "SEM PRODUTO";
    const veiculo = formatarPlaca(v.veiculo) || "—";
    const k = `${produto}|${mes}|${veiculo}`;
    const e = m.get(k) ?? { produto, mes, veiculo, peso: 0, nfs: 0, viagens: 0 };
    e.peso += pesoViagem(v); e.nfs += nfsValidas(v).length; e.viagens += 1; m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.mes.localeCompare(a.mes) || a.produto.localeCompare(b.produto, "pt-BR") || a.veiculo.localeCompare(b.veiculo, "pt-BR"));
}

/** Peso das NFs somado por local e produto. */
export function pesoProdutoLocal(vs: Viagem[]) {
  const m = new Map<string, { local: string; produto: string; peso: number; nfs: number; viagens: number }>();
  for (const v of vs) {
    const produto = v.produto.trim().toUpperCase() || "SEM PRODUTO";
    const grupos = new Set(nfsValidas(v).map((n) => n.local.trim().toUpperCase()).filter(Boolean));
    for (const local of grupos.size ? grupos : ["SEM LOCAL"]) {
      const k = `${local}|${produto}`;
      const e = m.get(k) ?? { local, produto, peso: 0, nfs: 0, viagens: 0 };
      const notasLocal = nfsValidas(v).filter((n) => n.local.trim().toUpperCase() === local);
      e.peso += notasLocal.reduce((s, n) => s + (Number(n.peso) || 0), 0);
      e.nfs += notasLocal.length;
      e.viagens += 1;
      m.set(k, e);
    }
  }
  return [...m.values()].sort((a, b) => a.local.localeCompare(b.local, "pt-BR") || a.produto.localeCompare(b.produto, "pt-BR"));
}

/** Veículos ordenados por quantidade de viagens, com motoristas, locais e ajudantes de cada um. */
export function veiculosMaisViagens(vs: Viagem[]) {
  const m = new Map<string, {
    veiculo: string; viagens: number; nfs: number; peso: number;
    motoristas: Set<string>; locais: Set<string>; ajudantes: Set<string>;
  }>();
  for (const v of vs) {
    const veiculo = formatarPlaca(v.veiculo) || "—";
    const e = m.get(veiculo) ?? { veiculo, viagens: 0, nfs: 0, peso: 0, motoristas: new Set<string>(), locais: new Set<string>(), ajudantes: new Set<string>() };
    e.viagens += 1;
    e.nfs += nfsValidas(v).length;
    e.peso += pesoViagem(v);
    if (v.motorista?.trim()) e.motoristas.add(v.motorista.trim().toUpperCase());
    if (v.ajudante?.trim()) e.ajudantes.add(v.ajudante.trim().toUpperCase());
    for (const n of v.nfs) if (n.local?.trim()) e.locais.add(n.local.trim().toUpperCase());
    m.set(veiculo, e);
  }
  return [...m.values()]
    .sort((a, b) => b.viagens - a.viagens || b.peso - a.peso || a.veiculo.localeCompare(b.veiculo, "pt-BR"))
    .map(({ motoristas, locais, ajudantes, ...r }) => ({
      ...r,
      motoristas: ordenarAlfabetico([...motoristas]),
      locais: ordenarAlfabetico([...locais]),
      ajudantes: ordenarAlfabetico([...ajudantes]),
    }));
}

export function pesquisarNotas(vs: Viagem[], nota: string, data: string, veiculo: string) {
  return vs.flatMap((v) => v.nfs.map((n) => ({ v, n })))
    .filter(({ v, n }) => (!nota.trim() || n.nf.toUpperCase().includes(nota.trim().toUpperCase())) && (!data || v.data === data) && (!veiculo.trim() || v.veiculo.toUpperCase().includes(veiculo.toUpperCase().trim())))
    .sort((a, b) => b.v.data.localeCompare(a.v.data));
}

export const pesoNotasPesquisa = (rows: { v: Viagem; n: NF }[]) => rows.filter(({ n }) => contaNf(n)).reduce((s, { n }) => s + (Number(n.peso) || 0), 0);
export const atualizarViagens = (vs: Viagem[], v: Viagem) => vs.some((x) => x.id === v.id) ? vs.map((x) => x.id === v.id ? v : x) : [...vs, v];

const KEY = "saidas-viagens-v1";
const seed: Viagem[] = [{
  id: "seed1", data: "2026-11-20", produto: "", veiculo: "SWF-5E05", motorista: "JORGE", ajudante: "LUAN",
  paletes: 0, perfil: "", entrada: 0, saida: 0, celular: true, cartao: true, rastreado: true, viagemLonga: false,
  nfs: [{ nf: "597", qtde: 244, peso: 5773.17, cliente: "IABC ANODIZAÇÃO RJ", local: "ENTREGA 1", tipo: "ENTREGA 1", conferida: true }],
}];
export function carregar(): Viagem[] {
  try { const r = localStorage.getItem(KEY); if (!r) return seed;
    return (JSON.parse(r) as Viagem[]).map((v) => ({ ...v, veiculo: formatarPlaca(v.veiculo), entrada: Number(v.entrada) || 0, saida: Number(v.saida) || 0 })); } catch { return seed; }
}
export function salvar(vs: Viagem[]) { localStorage.setItem(KEY, JSON.stringify(vs)); }
export const kg = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " kg";
/** Diferença com sinal explícito: "+" para positivo; negativo já vem com "-" do pt-BR. */
export const kgComSinal = (n: number) => `${n > 0 ? "+" : ""}${kg(n)}`;
export type Listas = { veiculo: string[]; motorista: string[]; ajudante: string[]; produto: string[]; local: string[]; localViagem: string[]; faturadaPor: string[]; abastecimento: string[]; formaPagamento: string[]; situacao: string[] };
const LKEY = "saidas-listas-v1";
export const SITUACOES_NOTA = ["CONFERIDA", "CONCLUIDA", "PARCIAL"] as const;
export const PRODUTOS_PADRAO = ["PERFIL", "SUCATA", "TARUGO", "LINGOTE", "RETIRA PARA COMPRAS", "MANUTENÇÃO", "REFUSÃO"];
export const listasPadrao: Listas = { veiculo: PLACAS_PADRAO, motorista: [], ajudante: [], produto: PRODUTOS_PADRAO, local: LOCAIS_ENTREGA_PADRAO, localViagem: [], faturadaPor: [], abastecimento: [], formaPagamento: [], situacao: [...SITUACOES_NOTA] };
/** Junta os produtos padrão com os que a equipe adicionou. */
/** Caixa alta, sem espaços sobrando e sem itens repetidos. */
/** Ordenação alfabética pt-BR (respeita acentos como REFUSÃO/REAGENDADA). */
export const ordenarAlfabetico = (xs: string[]) => [...xs].sort((a, b) => String(a).localeCompare(String(b), "pt-BR", { sensitivity: "base" }));
export const normalizarLista = (xs: string[]) => ordenarAlfabetico([...new Set(xs.map((x) => x.trim().replace(/\s+/g, " ").toUpperCase()).filter(Boolean))]);
/** Placas em um único padrão (ABC-1D23), sem duplicatas e em ordem alfabética pt-BR. */
export const normalizarVeiculos = (xs: string[]) => ordenarAlfabetico([...new Set(xs.map(formatarPlaca).filter(Boolean))]);
export const comPadroes = (l: Listas): Listas => ({
  veiculo: normalizarVeiculos([...PLACAS_PADRAO, ...(l.veiculo ?? [])]), motorista: normalizarLista(l.motorista ?? []), ajudante: normalizarLista(l.ajudante ?? []),
  local: normalizarLista([...LOCAIS_ENTREGA_PADRAO, ...(l.local ?? [])]), localViagem: normalizarLista(l.localViagem ?? []),
  faturadaPor: normalizarLista(l.faturadaPor ?? []),
  abastecimento: normalizarLista(l.abastecimento ?? []), formaPagamento: normalizarLista(l.formaPagamento ?? []),
  situacao: normalizarLista([...SITUACOES_NOTA, ...(l.situacao ?? [])]),
  produto: normalizarLista([...PRODUTOS_PADRAO, ...(l.produto ?? [])]),
});
export function carregarListas(): Listas {
  try { const r = localStorage.getItem(LKEY); return r ? { ...listasPadrao, ...JSON.parse(r) } : listasPadrao; } catch { return listasPadrao; }
}
export function salvarListas(l: Listas) { localStorage.setItem(LKEY, JSON.stringify(l)); }

/** Identificador único do registro que guarda a programação de entregas. */
export const ID_PROGRAMACAO = "programacao-geral";
export const TIPOS_VIAGEM_PROGRAMACAO = ["DIRETA", "RETIRA", "COLETA", "REFUSAO", "SUCATA / TARUGO", "MANUTENCAO", "REAGENDADA", "CANCELADA", "DEVOLUÇÃO"];
/** Situações ativas de uma nota: valores personalizados salvos + marcadores antigos. */
export const situacoesNota = (n: NF): string[] => ordenarAlfabetico([...new Set([
  ...normalizarLista(n.situacoes ?? []),
  ...SITUACOES_NOTA.filter((s) => s === "CONFERIDA" ? !!n.conferida : s === "CONCLUIDA" ? !!n.concluida : !!n.parcial),
])]);

/** Aplica a seleção da lista suspensa de situação aos marcadores e ao campo personalizado. */
export const aplicarSituacoesNota = (n: NF, sit: string[]): NF => ({
  ...n, situacoes: normalizarLista(sit),
  conferida: sit.includes("CONFERIDA"), concluida: sit.includes("CONCLUIDA"), parcial: sit.includes("PARCIAL"),
});

export type NotaLocalizada = { viagem: Viagem; nota: NF };

/** Número comparável de nota/orçamento: aceita "NF-0005", "5" e "005". */
export const numeroDocumento = (valor: unknown): string =>
  String(valor ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");

/** Números de um documento composto por remessa, ex.: "123/456" => ["123", "456"]. */
export const segmentosNumero = (valor: unknown): string[] =>
  String(valor ?? "").split(/[/\-–—\\]/).map(numeroDocumento).filter(Boolean);

/** Compara números compostos por qualquer um dos seus segmentos. */
export const correspondeNumero = (alvo: unknown, candidato: unknown): boolean => {
  const a = segmentosNumero(alvo);
  const c = segmentosNumero(candidato);
  if (!a.length || !c.length) return false;
  return a.some((x) => c.includes(x)) || c.some((x) => a.includes(x)) || numeroDocumento(alvo) === numeroDocumento(candidato);
};

/** Localiza nota ou orçamento pelo número lido, respeitando o tipo detectado no OCR. */
export const encontrarNotasPorNumero = (viagens: Viagem[], numero: unknown, tipo?: TipoDocumento): NotaLocalizada[] => {
  if (!segmentosNumero(numero).length) return [];
  return viagens.flatMap((viagem) => viagem.nfs
    .filter((nota) => correspondeNumero(numero, nota.nf) && (!tipo || (nota.tipoDocumento ?? "NOTA") === tipo))
    .map((nota) => ({ viagem, nota })));
};

/** Marca a nota/orçamento como conferida na aba Notas, preservando as outras situações. */
export const conferirNota = (nota: NF): NF =>
  aplicarSituacoesNota(nota, [...situacoesNota(nota), "CONFERIDA"]);
