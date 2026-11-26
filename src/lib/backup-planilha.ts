import { nfsValidas, pesoViagem, situacoesNota, type Viagem } from "./viagens";

export type CelulaPlanilha = string | number | boolean | null;

export type RegistroBackup = {
  id: string;
  criado_em: string;
  atualizado_em?: string | null;
  dados: Viagem;
};

/** Ordem fixa das 35 colunas da aba Registros. */
export const CABECALHO_BACKUP = [
  "ID", "Data", "Produto", "Placa", "Motorista", "Ajudante", "Paletes", "Perfil",
  "Entrada kg", "Saída kg", "Peso NFs kg", "Qtde NFs", "NFs (detalhes)",
  "Celular", "Cartão", "Rastreado", "Viagem longa", "Observação", "Faturada por",
  "Comentários", "Litros combustível", "Valor abastecido", "KM abastecido",
  "Local abastecimento", "Forma pagamento", "Abastecimentos (detalhes)",
  "Anexos (fotos/romaneio/CTe/MdFE)", "Tipo de registro", "Criado em", "Atualizado em",
  "Viagem concluída", "NF para acompanhar", "Peso estabelecido kg", "Qtde estabelecida",
  "Dados completos JSON",
] as const;

const texto = (valor: unknown) => valor === null || valor === undefined ? "" : String(valor);
const numero = (valor: unknown) => Number(valor) || 0;
const simNao = (valor: unknown) => valor ? "SIM" : "NÃO";
const juntar = (valores: unknown) => (Array.isArray(valores) ? valores : []).map(texto).filter(Boolean).join(", ");

function detalhesNotas(v: Viagem) {
  return v.nfs.map((n) => [
    `número=${texto(n.nf) || "—"}`,
    `documento=${texto(n.tipoDocumento) || "NOTA"}`,
    `tipo=${texto(n.tipo)}`,
    `cliente=${texto(n.cliente)}`,
    `local=${texto(n.local)}`,
    `quantidade=${numero(n.qtde)}`,
    `peso=${numero(n.peso)}`,
    `conferida=${simNao(n.conferida)}`,
    `assinada=${texto(n.assinada)}`,
    `concluída=${simNao(n.concluida)}`,
    `parcial=${simNao(n.parcial)}`,
    `situações=${situacoesNota(n).join("/")}`,
    `faturada por=${texto(n.faturadaPor)}`,
    `observação=${texto(n.obs)}`,
  ].join("; ")).join(" | ");
}

function detalhesComentarios(v: Viagem) {
  return (v.comentarios ?? []).map((c) => `[${c.criadoEm}] ${c.texto}`).join(" | ");
}

function detalhesAbastecimentos(v: Viagem) {
  return (v.abastecimentos ?? []).map((a) => [
    `litros=${numero(a.litros)}`,
    `valor=${numero(a.valor)}`,
    `km=${numero(a.km)}`,
    `local=${texto(a.local)}`,
    `pagamento=${texto(a.formaPagamento)}`,
    `comprovante=${juntar(a.comprovante)}`,
  ].join("; ")).join(" | ");
}

function detalhesAnexos(v: Viagem) {
  return [
    `fotos da carga=${juntar(v.fotosCarga)}`,
    `romaneio=${juntar(v.romaneio)}`,
    `CTe=${juntar(v.cte)}`,
    `MDF-e=${juntar(v.mdfE)}`,
  ].join(" | ");
}

/** Uma linha completa por viagem; o JSON final preserva inclusive campos antigos ou futuros. */
export function linhaBackup(registro: RegistroBackup): CelulaPlanilha[] {
  const v = registro.dados;
  const validas = nfsValidas(v);
  return [
    registro.id, v.data, v.produto, v.veiculo, v.motorista, v.ajudante,
    numero(v.paletes), texto(v.perfil), numero(v.entrada), numero(v.saida),
    pesoViagem(v), validas.length, detalhesNotas(v), simNao(v.celular), simNao(v.cartao),
    simNao(v.rastreado), simNao(v.viagemLonga), texto(v.obs), texto(v.faturadaPor),
    detalhesComentarios(v), numero(v.litrosCombustivel), numero(v.valorAbastecido),
    numero(v.kmAbastecido), texto(v.localAbastecimento), texto(v.formaPagamento),
    detalhesAbastecimentos(v), detalhesAnexos(v), v.ehProgramacao ? "PROGRAMAÇÃO" : "REGISTRO",
    registro.criado_em, texto(registro.atualizado_em), simNao(v.viagem), texto(v.nfAcompanhar),
    numero(v.pesoEstabelecido), numero(v.qtdeEstabelecida), JSON.stringify(v),
  ];
}

/** Lê somente a coluna ID e ignora cabeçalho, células vazias e repetições. */
export function idsExistentesDaPlanilha(valores: unknown): Set<string> {
  const ids = new Set<string>();
  if (!Array.isArray(valores)) return ids;
  for (const linha of valores) {
    const valor = Array.isArray(linha) ? linha[0] : linha;
    const id = texto(valor).trim();
    if (id && id !== "ID") ids.add(id);
  }
  return ids;
}

/** Acrescenta somente IDs ausentes e também impede duplicidade dentro do mesmo envio. */
export function registrosNovos(registros: RegistroBackup[], idsExistentes: ReadonlySet<string>) {
  const conhecidos = new Set(idsExistentes);
  const novos: RegistroBackup[] = [];
  for (const registro of registros) {
    if (!registro.id || conhecidos.has(registro.id)) continue;
    conhecidos.add(registro.id);
    novos.push(registro);
  }
  return novos;
}

export const linkPlanilha = (spreadsheetId: string) =>
  `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
