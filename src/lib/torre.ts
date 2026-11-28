import { chavePlaca, dadosPlaca, FROTA, normalizarPlaca } from "./frota";
import { contaNf, nfsValidas, pesoViagem, type Viagem } from "./viagens";

/* ------------------------------------------------------------------ */
/* Status operacional                                                  */
/* ------------------------------------------------------------------ */

export const STATUS_OPERACAO = [
  {
    id: "EM_ABERTO",
    label: "Em aberto",
    cor: "#EA580C",
    descricao: "Viagem iniciada, sem conclusão",
  },
  {
    id: "EM_CONFERENCIA",
    label: "Em conferência",
    cor: "#D97706",
    descricao: "Concluída, com NFs pendentes",
  },
  {
    id: "CONCLUIDA",
    label: "Concluída",
    cor: "#059669",
    descricao: "Viagem fechada e NFs conferidas",
  },
  {
    id: "SEM_NF_VALIDA",
    label: "Sem NF válida",
    cor: "#475569",
    descricao: "Sem notas válidas no recorte",
  },
] as const;

export type StatusOperacao = (typeof STATUS_OPERACAO)[number]["id"];
export type MetaStatus = (typeof STATUS_OPERACAO)[number];

export function metaStatus(id: StatusOperacao): MetaStatus {
  return STATUS_OPERACAO.find((s) => s.id === id) ?? STATUS_OPERACAO[0]!;
}

/** Status derivado dos dados já existentes — não exige mudança de esquema. */
export function statusOperacao(v: Viagem): StatusOperacao {
  const validas = nfsValidas(v);
  if (validas.length === 0) return "SEM_NF_VALIDA";
  if (validas.every((n) => Boolean(n.concluida))) return "CONCLUIDA";
  if (
    v.viagem ||
    validas.some((n) => n.conferida || n.concluida || n.parcial || Boolean(n.assinada))
  )
    return "EM_CONFERENCIA";
  return "EM_ABERTO";
}

/* ------------------------------------------------------------------ */
/* Filtros                                                             */
/* ------------------------------------------------------------------ */

export type Periodo = "todos" | "hoje" | "7dias" | "30dias" | "mes" | "personalizado";

export type FiltrosTorre = {
  periodo: Periodo;
  de: string;
  ate: string;
  placa: string;
  status: StatusOperacao | "todos";
  cliente: string;
  busca: string;
};

export const filtrosIniciais: FiltrosTorre = {
  periodo: "todos",
  de: "",
  ate: "",
  placa: "",
  status: "todos",
  cliente: "todos",
  busca: "",
};

const isoLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function inicioPeriodo(periodo: Periodo, hoje: Date): string | null {
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  switch (periodo) {
    case "hoje":
      return isoLocal(d);
    case "7dias":
      d.setDate(d.getDate() - 6);
      return isoLocal(d);
    case "30dias":
      d.setDate(d.getDate() - 29);
      return isoLocal(d);
    case "mes":
      return isoLocal(new Date(d.getFullYear(), d.getMonth(), 1));
    default:
      return null;
  }
}

export function normalizarBusca(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
}

/** Aplica todos os filtros ativos da torre e devolve do mais recente para o mais antigo. */
export function filtrarViagens(vs: Viagem[], filtros: FiltrosTorre, hoje = new Date()): Viagem[] {
  const inicio =
    filtros.periodo === "personalizado" ? filtros.de : inicioPeriodo(filtros.periodo, hoje);
  const fim = filtros.periodo === "personalizado" ? filtros.ate : isoLocal(hoje);
  const placa = chavePlaca(filtros.placa);
  const cliente = normalizarBusca(filtros.cliente);
  const termo = normalizarBusca(filtros.busca);

  return vs
    .filter((v) => {
      if (inicio && v.data < inicio) return false;
      if (fim && v.data > fim) return false;
      if (placa && chavePlaca(v.veiculo) !== placa) return false;
      if (filtros.status !== "todos" && statusOperacao(v) !== filtros.status) return false;

      const destinos = [v.produto, ...v.nfs.flatMap((n) => [n.cliente, n.local])].join(" ");
      if (cliente && cliente !== "TODOS" && !normalizarBusca(destinos).includes(cliente))
        return false;

      if (termo) {
        const texto = normalizarBusca(
          [
            v.veiculo,
            v.id,
            v.produto,
            v.motorista,
            v.ajudante,
            v.obs ?? "",
            ...v.nfs.flatMap((n) => [n.nf, n.cliente, n.local, n.tipo]),
          ].join(" "),
        );
        if (!texto.includes(termo)) return false;
      }
      return true;
    })
    .sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id));
}

/* ------------------------------------------------------------------ */
/* Resumo e Kanban                                                     */
/* ------------------------------------------------------------------ */

export type ResumoTorre = {
  cargas: number;
  peso: number;
  nfs: number;
  documentos: number;
  status: Record<StatusOperacao, number>;
};

export function resumirTorre(vs: Viagem[]): ResumoTorre {
  const status: Record<StatusOperacao, number> = {
    EM_ABERTO: 0,
    EM_CONFERENCIA: 0,
    CONCLUIDA: 0,
    SEM_NF_VALIDA: 0,
  };
  let peso = 0;
  let nfs = 0;
  let documentos = 0;

  for (const v of vs) {
    status[statusOperacao(v)] += 1;
    peso += pesoViagem(v);
    nfs += nfsValidas(v).length;
    documentos +=
      (v.fotosCarga?.length ?? 0) +
      (v.romaneio?.length ?? 0) +
      (v.cte?.length ?? 0) +
      (v.mdfE?.length ?? 0) +
      v.nfs.filter((n) => Boolean(n.assinada)).length;
  }
  return { cargas: vs.length, peso, nfs, documentos, status };
}

export type ColunaKanban = {
  id: string;
  titulo: string;
  subtitulo: string;
  cor: string;
  destaque: boolean;
  registros: Viagem[];
  cargas: number;
  nfs: number;
  peso: number;
};

function coluna(
  id: string,
  titulo: string,
  subtitulo: string,
  cor: string,
  registros: Viagem[],
  destaque: boolean,
): ColunaKanban {
  return {
    id,
    titulo,
    subtitulo,
    cor,
    destaque,
    registros: [...registros].sort((a, b) => b.data.localeCompare(a.data)),
    cargas: registros.length,
    nfs: registros.reduce((s, v) => s + nfsValidas(v).length, 0),
    peso: registros.reduce((s, v) => s + pesoViagem(v), 0),
  };
}

/**
 * Colunas por placa, criadas a partir dos registros recebidos.
 * Com `mostrarVazias`, entram as 15 placas da frota; sem isso, apenas as que
 * têm lançamentos no recorte (mais a placa escolhida no filtro).
 */
export function agruparPorPlaca(
  vs: Viagem[],
  opcoes: { mostrarVazias: boolean; placaSelecionada: string },
): ColunaKanban[] {
  const grupos = new Map<string, Viagem[]>();
  for (const v of vs) {
    const chave = chavePlaca(v.veiculo) || "SEM-PLACA";
    grupos.set(chave, [...(grupos.get(chave) ?? []), v]);
  }

  const chaves = new Set<string>(grupos.keys());
  if (opcoes.mostrarVazias) for (const p of FROTA) chaves.add(p.chave);
  const selecionada = chavePlaca(opcoes.placaSelecionada);
  if (selecionada) chaves.add(selecionada);

  return [...chaves]
    .map((chave) => {
      const registros = grupos.get(chave) ?? [];
      const dados = dadosPlaca(registros[0]?.veiculo ?? chave);
      const titulo = FROTA.find((p) => p.chave === chave)?.placa ?? dados.placa;
      return coluna(chave, titulo, dados.nome, dados.cor, registros, registros.length > 0);
    })
    .sort(
      (a, b) =>
        Number(b.destaque) - Number(a.destaque) ||
        b.peso - a.peso ||
        a.titulo.localeCompare(b.titulo, "pt-BR"),
    );
}

export function agruparPorStatus(vs: Viagem[]): ColunaKanban[] {
  return STATUS_OPERACAO.map((s) => {
    const registros = vs.filter((v) => statusOperacao(v) === s.id);
    return coluna(s.id, s.label, s.descricao, s.cor, registros, registros.length > 0);
  });
}

/* ------------------------------------------------------------------ */
/* Tabela, ordenação e exportação                                      */
/* ------------------------------------------------------------------ */

export type ChaveOrdem = "data" | "placa" | "status" | "produto" | "motorista" | "nfs" | "peso";
export type DirecaoOrdem = "asc" | "desc";

export function ordenarLinhas(vs: Viagem[], chave: ChaveOrdem, direcao: DirecaoOrdem): Viagem[] {
  const sinal = direcao === "asc" ? 1 : -1;
  const valor = (v: Viagem): string | number => {
    switch (chave) {
      case "data":
        return v.data;
      case "placa":
        return normalizarPlaca(v.veiculo);
      case "status":
        return metaStatus(statusOperacao(v)).label;
      case "produto":
        return v.produto.trim().toUpperCase();
      case "motorista":
        return v.motorista.trim().toUpperCase();
      case "nfs":
        return nfsValidas(v).length;
      case "peso":
        return pesoViagem(v);
    }
  };
  return [...vs].sort((a, b) => {
    const va = valor(a);
    const vb = valor(b);
    const comparacao =
      typeof va === "number" && typeof vb === "number"
        ? va - vb
        : String(va).localeCompare(String(vb), "pt-BR");
    return comparacao * sinal || b.data.localeCompare(a.data);
  });
}

export type LinhaExportacao = {
  data: string;
  placa: string;
  status: string;
  produto: string;
  motorista: string;
  nfs: number;
  numeroNf: string;
  destino: string;
  peso: number;
  entrada: number;
  saida: number;
  liquido: number;
  observacao: string;
};

export function linhasExportacao(vs: Viagem[]): LinhaExportacao[] {
  return vs.map((v) => {
    const validas = nfsValidas(v);
    const destinos = [
      ...new Set(
        v.nfs
          .flatMap((n) => [n.cliente, n.local])
          .map((d) => d.trim())
          .filter(Boolean),
      ),
    ];
    return {
      data: v.data.split("-").reverse().join("/"),
      placa: v.veiculo.trim().toUpperCase(),
      status: metaStatus(statusOperacao(v)).label,
      produto: v.produto.trim().toUpperCase(),
      motorista: v.motorista.trim().toUpperCase(),
      nfs: validas.length,
      numeroNf: validas
        .map((n) => n.nf.trim())
        .filter(Boolean)
        .join(" | "),
      destino: destinos.join(" | "),
      peso: pesoViagem(v),
      entrada: Number(v.entrada) || 0,
      saida: Number(v.saida) || 0,
      liquido: Math.abs((Number(v.saida) || 0) - (Number(v.entrada) || 0)),
      observacao: (v.obs ?? "").trim(),
    };
  });
}

const COLUNAS: Array<[keyof LinhaExportacao, string]> = [
  ["data", "Data"],
  ["placa", "Placa"],
  ["status", "Status"],
  ["produto", "Carga / Produto"],
  ["motorista", "Motorista"],
  ["nfs", "Qtd. NFs"],
  ["numeroNf", "Números das NFs"],
  ["destino", "Cliente / Destino"],
  ["peso", "Peso NFs (kg)"],
  ["entrada", "Entrada (kg)"],
  ["saida", "Saída (kg)"],
  ["liquido", "Peso líquido (kg)"],
  ["observacao", "Observação"],
];

const decimal = (n: number): string => n.toFixed(2).replace(".", ",");
const escaparCsv = (s: string): string => `"${s.replace(/"/g, '""')}"`;

/** CSV com BOM e separador `;` — abre direto no Excel em pt-BR. */
export function gerarCsv(vs: Viagem[]): string {
  const linhas = linhasExportacao(vs);
  const celula = (linha: LinhaExportacao, chave: keyof LinhaExportacao): string => {
    const valor = linha[chave];
    return escaparCsv(typeof valor === "number" ? decimal(valor) : valor);
  };
  const cabecalho = COLUNAS.map(([, titulo]) => escaparCsv(titulo)).join(";");
  const corpo = linhas
    .map((linha) => COLUNAS.map(([chave]) => celula(linha, chave)).join(";"))
    .join("\r\n");
  return `\uFEFF${cabecalho}\r\n${corpo}${corpo ? "\r\n" : ""}`;
}

const escaparHtml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Planilha HTML leve, compatível com Excel, para quem prefere `.xls`. */
export function gerarXls(vs: Viagem[]): string {
  const linhas = linhasExportacao(vs);
  const celulas = (linha: LinhaExportacao) =>
    COLUNAS.map(([chave]) => {
      const valor = linha[chave];
      return `<td>${escaparHtml(typeof valor === "number" ? decimal(valor) : valor)}</td>`;
    }).join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Cargas</title></head><body><table border="1"><thead><tr>${COLUNAS.map(([, titulo]) => `<th>${escaparHtml(titulo)}</th>`).join("")}</tr></thead><tbody>${linhas.map((l) => `<tr>${celulas(l)}</tr>`).join("")}</tbody></table></body></html>`;
}

/* ------------------------------------------------------------------ */
/* Validação do cadastro                                               */
/* ------------------------------------------------------------------ */

export type CampoErro = "data" | "veiculo" | "entrada" | "saida" | "peso" | "nfs";
export type ErrosCadastro = Partial<Record<CampoErro, string>>;

type DadosValidaveis = Pick<Viagem, "data" | "veiculo" | "entrada" | "saida" | "nfs">;

/** Validações antes de salvar: placa, data, pesos e número das NFs. */
export function validarViagem(v: DadosValidaveis): ErrosCadastro {
  const erros: ErrosCadastro = {};

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(v.data) ||
    Number.isNaN(new Date(`${v.data}T00:00:00`).getTime())
  ) {
    erros.data = "Informe uma data válida.";
  }
  if (normalizarPlaca(v.veiculo).length < 5) {
    erros.veiculo = "Informe a placa do veículo (ex.: BYY3J82).";
  }

  const entrada = Number(v.entrada);
  const saida = Number(v.saida);
  if (!Number.isFinite(entrada) || entrada < 0)
    erros.entrada = "Peso de entrada inválido (use zero ou um número positivo).";
  if (!Number.isFinite(saida) || saida < 0)
    erros.saida = "Peso de saída inválido (use zero ou um número positivo).";

  let notaValida = false;
  v.nfs.forEach((n, i) => {
    const numero = n.nf.trim();
    const pesoNf = Number(n.peso);
    const preenchida =
      Boolean(numero) || (Number.isFinite(pesoNf) && pesoNf !== 0) || Boolean(n.cliente || n.local);
    if (!preenchida || !contaNf(n)) return;

    if (!numero) {
      erros.nfs = `Nota ${i + 1}: informe o número da NF.`;
      return;
    }
    if (!Number.isFinite(pesoNf) || pesoNf <= 0) {
      erros.nfs = `Nota ${i + 1}: informe um peso maior que zero.`;
      return;
    }
    const qtde = Number(n.qtde);
    if (!Number.isFinite(qtde) || qtde < 0) {
      erros.nfs = `Nota ${i + 1}: quantidade inválida.`;
      return;
    }
    notaValida = true;
  });
  if (!notaValida && !erros.nfs)
    erros.nfs = "Adicione ao menos uma NF válida com número e peso maior que zero.";

  const pesoTotal = v.nfs.filter(contaNf).reduce((s, n) => s + (Number(n.peso) || 0), 0);
  if (!Number.isFinite(pesoTotal) || pesoTotal <= 0)
    erros.peso = "O peso total das NFs deve ser maior que zero.";

  return erros;
}
