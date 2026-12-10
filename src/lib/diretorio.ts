/**
 * Diretório da operação: motoristas, cartões de veículo e fornecedores.
 *
 * Os dados foram transcritos das imagens enviadas pelo usuário. Campos como
 * CPF, CNH, senha, cartão, PIX e conta são sensíveis: a tela os oculta por
 * padrão e só os exibe quando o usuário pede. Confira os valores antes de usar,
 * pois a transcrição pode conter erros de OCR.
 */

export type MotoristaCadastro = {
  id: string;
  nome: string;
  cpf: string;
  cnh: string;
  validadeCnh: string;
  codigoApp: string;
  idCobli: string;
  placa: string;
};

export type CartaoVeiculo = {
  id: string;
  placa: string;
  senha: string;
  validade: string;
  cartao: string;
  codigo: string;
  motorista: string;
  pix: string;
  banco: string;
  valor: number | null;
};

export type PixMotorista = {
  id: string;
  nome: string;
  pix: string;
  banco: string;
  valor: number | null;
};

export type FornecedorPagamento = {
  id: string;
  fornecedor: string;
  banco: string;
  agencia: string;
  conta: string;
};

/** Conjunto completo do diretório, persistido no navegador. */
export type DiretorioDados = {
  motoristas: MotoristaCadastro[];
  cartoes: CartaoVeiculo[];
  pix: PixMotorista[];
  fornecedores: FornecedorPagamento[];
};

/** Relatório de motoristas: nome, CPF, CNH, validade, código do app, Cobli e placa. */
const MOTORISTAS_SEED: Array<Omit<MotoristaCadastro, "id">> = [
  {
    nome: "Alex Valentin da Silva",
    cpf: "34379612848",
    cnh: "04991228857",
    validadeCnh: "30/11/2033",
    codigoApp: "J2H4YL",
    idCobli: "UD15",
    placa: "HMT-7H53",
  },
  {
    nome: "Andre Izidio de Morais Vieira",
    cpf: "36500509862",
    cnh: "03849045406",
    validadeCnh: "",
    codigoApp: "WMD7TL",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Breno da Silva Santos Ferreira",
    cpf: "43970706874",
    cnh: "08092362851",
    validadeCnh: "12/04/2032",
    codigoApp: "A89072",
    idCobli: "UD13",
    placa: "",
  },
  {
    nome: "Edmilson dos Santos Maciel",
    cpf: "27837503848",
    cnh: "01898625999",
    validadeCnh: "11/11/2034",
    codigoApp: "PLQVWI",
    idCobli: "IJDII",
    placa: "SWF-5E05",
  },
  {
    nome: "Elidio da Silva Nogueira",
    cpf: "68080778434",
    cnh: "01248117081",
    validadeCnh: "13/07/2029",
    codigoApp: "IGHHXY",
    idCobli: "UDHV",
    placa: "BYY-3J82",
  },
  {
    nome: "Elson Melo de Aguiar",
    cpf: "03380626457",
    cnh: "00517550451",
    validadeCnh: "04/04/2028",
    codigoApp: "K9AX7S",
    idCobli: "SX7A",
    placa: "AYR-8150",
  },
  {
    nome: "Flavio Souza Ferreira",
    cpf: "09857430775",
    cnh: "07309802159",
    validadeCnh: "08/04/2034",
    codigoApp: "SC4N4K",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Francisco de Assis Oliveira",
    cpf: "25841665855",
    cnh: "01883846070",
    validadeCnh: "10/06/2031",
    codigoApp: "WBTA5",
    idCobli: "UDHT",
    placa: "DIP-5A99",
  },
  {
    nome: "Guilherme Rodrigues Quirino",
    cpf: "53054426807",
    cnh: "08121820272",
    validadeCnh: "26/08/2033",
    codigoApp: "RWZEDC",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Jorge Alberto Camera",
    cpf: "17635895877",
    cnh: "",
    validadeCnh: "",
    codigoApp: "OVHWOQ",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Jorge Luis Ferreira dos Santos",
    cpf: "42736906837",
    cnh: "06047258912",
    validadeCnh: "10/04/2033",
    codigoApp: "X7YMX1",
    idCobli: "UDIA",
    placa: "TKE-4K18",
  },
  {
    nome: "Jose Carlos Marques dos Santos",
    cpf: "37854888825",
    cnh: "05954705488",
    validadeCnh: "08/03/2031",
    codigoApp: "55PGG9",
    idCobli: "UD12",
    placa: "GDI-0C87",
  },
  {
    nome: "Julio Cesar Vasconcelo Ferreira",
    cpf: "22264378867",
    cnh: "01012162504",
    validadeCnh: "06/11/2035",
    codigoApp: "U77K4J",
    idCobli: "IJDHP",
    placa: "STT-5A83",
  },
  {
    nome: "Luan Leonini da Silva",
    cpf: "41659983894",
    cnh: "05339488708",
    validadeCnh: "",
    codigoApp: "IDV2P6",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Lucas Campos de Oliveira",
    cpf: "44658744805",
    cnh: "",
    validadeCnh: "02/04/2030",
    codigoApp: "",
    idCobli: "SX7V",
    placa: "KWV-4C67",
  },
  {
    nome: "Luciano Aparecido Magalhaes",
    cpf: "26023905854",
    cnh: "03134570000",
    validadeCnh: "03/08/2026",
    codigoApp: "ZCKX6N",
    idCobli: "UDHX",
    placa: "SUU-0144",
  },
  {
    nome: "Marcio dos Santos Silva",
    cpf: "88992276320",
    cnh: "02974793707",
    validadeCnh: "24/02/2034",
    codigoApp: "RP07EO",
    idCobli: "SX7D",
    placa: "DLA-9A84",
  },
  {
    nome: "Matheus Ferreira dos Santos",
    cpf: "46036201877",
    cnh: "07376291108",
    validadeCnh: "05/02/2029",
    codigoApp: "KUDBQS",
    idCobli: "UDHS",
    placa: "FYQ-1G19",
  },
  {
    nome: "Michel Quaresma dos Santos",
    cpf: "38270479861",
    cnh: "05091239806",
    validadeCnh: "10/09/2034",
    codigoApp: "08VQKM",
    idCobli: "IJDHW",
    placa: "GKB-7H98",
  },
  {
    nome: "Moises Veigas Dias",
    cpf: "02637764848",
    cnh: "04199158412",
    validadeCnh: "09/11/2025",
    codigoApp: "38QMPJ",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Nelson Fernando Francischini",
    cpf: "26890050851",
    cnh: "02621564331",
    validadeCnh: "31/12/2027",
    codigoApp: "IONUIL",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Paulo Victor Leite",
    cpf: "36510339889",
    cnh: "",
    validadeCnh: "",
    codigoApp: "NQGYD",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Reginaldo Carlos da Silva",
    cpf: "25408746810",
    cnh: "02774715362",
    validadeCnh: "26/10/2032",
    codigoApp: "2XLM5P",
    idCobli: "UD19",
    placa: "ELO-1A63",
  },
  {
    nome: "Renan Moura Rodrigues",
    cpf: "45468445816",
    cnh: "06459747517",
    validadeCnh: "23/06/2032",
    codigoApp: "8QHSQ7",
    idCobli: "IJDHQ",
    placa: "FCV-6G15",
  },
  {
    nome: "Rodrigo Araujo Belmonte",
    cpf: "41013225899",
    cnh: "",
    validadeCnh: "",
    codigoApp: "D5JAVO",
    idCobli: "",
    placa: "",
  },
  {
    nome: "Ruan Tadson Martins Silva",
    cpf: "44974504819",
    cnh: "07330442399",
    validadeCnh: "16/11/2032",
    codigoApp: "ZXJAFD",
    idCobli: "UD16",
    placa: "GEN-0F35",
  },
  {
    nome: "Sidnei Pereira da Silva",
    cpf: "07754506858",
    cnh: "02982585609",
    validadeCnh: "15/02/2029",
    codigoApp: "RARJIO",
    idCobli: "UDIO",
    placa: "TLV-3A89",
  },
  {
    nome: "Sidnei Pietro de Souza",
    cpf: "02944681109",
    cnh: "",
    validadeCnh: "",
    codigoApp: "U7SOVA",
    idCobli: "",
    placa: "",
  },
];

export const MOTORISTAS: MotoristaCadastro[] = MOTORISTAS_SEED.map((motorista, indice) => ({
  id: `mot-${indice + 1}`,
  ...motorista,
}));

/** Cartões e senhas por placa, com código, motorista, PIX, banco e valor. */
const CARTOES_SEED: Array<Omit<CartaoVeiculo, "id">> = [
  {
    placa: "BYY-3J82",
    senha: "8626",
    validade: "01/06/2029",
    cartao: "5067 5203 4009 5013",
    codigo: "454684",
    motorista: "Renan Moura",
    pix: "951144934renan@gmail.com",
    banco: "NUBANK",
    valor: 200,
  },
  {
    placa: "GDI-0C87",
    senha: "3461",
    validade: "01/06/2029",
    cartao: "5067 5203 4009 1012",
    codigo: "889922",
    motorista: "Marcio dos Santos",
    pix: "",
    banco: "",
    valor: null,
  },
  {
    placa: "DIP-5A99",
    senha: "2919",
    validade: "01/06/2029",
    cartao: "5067 5203 4009 0014",
    codigo: "258416",
    motorista: "Francisco de Assis",
    pix: "",
    banco: "",
    valor: null,
  },
  {
    placa: "GDY-5H31",
    senha: "5669",
    validade: "01/06/2029",
    cartao: "5067 5203 4009 3018",
    codigo: "378548",
    motorista: "Jose Carlos Marques",
    pix: "37854888825",
    banco: "",
    valor: 200,
  },
  {
    placa: "ELO-1A63",
    senha: "5114",
    validade: "01/06/2029",
    cartao: "5067 5203 4008 7010",
    codigo: "254087",
    motorista: "Reginaldo Carlos",
    pix: "reginaldocarlossi21@gmail.com",
    banco: "BRADESCO",
    valor: 200,
  },
  {
    placa: "GEN-0F35",
    senha: "7789",
    validade: "01/06/2029",
    cartao: "5067 5203 4009 4016",
    codigo: "",
    motorista: "Andre Izidio de Morais Vieira",
    pix: "",
    banco: "",
    valor: null,
  },
  {
    placa: "FYQ-1G19",
    senha: "2692",
    validade: "01/06/2029",
    cartao: "5067 5203 4008 4017",
    codigo: "985743",
    motorista: "Flavio Souza Ferreira",
    pix: "11969650467",
    banco: "NUBANK",
    valor: 200,
  },
  {
    placa: "FCV-6G15",
    senha: "3671",
    validade: "01/06/2029",
    cartao: "5067 5203 4008 8018",
    codigo: "338062",
    motorista: "Elson Melo de Aguiar",
    pix: "11940586774",
    banco: "NUBANK",
    valor: 200,
  },
  {
    placa: "HMT-7H53",
    senha: "2675",
    validade: "01/06/2029",
    cartao: "5067 5203 4009 6011",
    codigo: "680807",
    motorista: "Elidio da Silva",
    pix: "11940457442",
    banco: "",
    valor: 200,
  },
  {
    placa: "GKB-7H98",
    senha: "2992",
    validade: "01/06/2029",
    cartao: "5068 5203 4008 5014",
    codigo: "416599",
    motorista: "Luan Leonini",
    pix: "",
    banco: "",
    valor: null,
  },
  {
    placa: "SWF-5E05",
    senha: "3569",
    validade: "01/09/2029",
    cartao: "5067 5203 6988 5013",
    codigo: "481266",
    motorista: "Rodrigo Araujo Belmonte",
    pix: "(11) 99001-1593",
    banco: "BRADESCO",
    valor: 200,
  },
  {
    placa: "SUU-0144",
    senha: "3397",
    validade: "01/09/2029",
    cartao: "5067 5203 6986 9017",
    codigo: "382704",
    motorista: "Michel Quaresma dos Santos",
    pix: "38270479861",
    banco: "NUBANK",
    valor: 200,
  },
  {
    placa: "STT-5A83",
    senha: "7691",
    validade: "01/09/2029",
    cartao: "5067 5203 6988 4016",
    codigo: "343796",
    motorista: "Alex Valentin",
    pix: "11947750264",
    banco: "ITAU",
    valor: 200,
  },
  {
    placa: "TKE-4K18",
    senha: "6269",
    validade: "01/11/2029",
    cartao: "5067 5203 8222 9017",
    codigo: "263770",
    motorista: "Moises Viegas Dias",
    pix: "11934340201",
    banco: "ITAU",
    valor: 200,
  },
  {
    placa: "TLV-3A89",
    senha: "8627",
    validade: "12/12/2029",
    cartao: "5067 5203 8574 2016",
    codigo: "460362",
    motorista: "Matheus Ferreira",
    pix: "46036201877",
    banco: "NUBANK",
    valor: 200,
  },
  {
    placa: "TIZ-9B37",
    senha: "6003",
    validade: "01/08/2030",
    cartao: "5067 5207 4085 7015",
    codigo: "449745",
    motorista: "Ruan Tadson Martins da Silva",
    pix: "11952177331",
    banco: "NUBANK",
    valor: 200,
  },
];

export const CARTOES: CartaoVeiculo[] = CARTOES_SEED.map((cartao, indice) => ({
  id: `car-${indice + 1}`,
  ...cartao,
}));

/** PIX de motoristas que aparecem no relatório de cartões sem placa vinculada. */
const PIX_MOTORISTAS_SEED: Array<Omit<PixMotorista, "id">> = [
  { nome: "Paulo Victor Leite", pix: "36510339889", banco: "ARBI", valor: 200 },
  { nome: "Vitor Barbosa do Nascimento", pix: "11974371264", banco: "ITAU", valor: null },
  { nome: "Luan Vitor", pix: "52388060869", banco: "BRADESCO", valor: 150 },
  { nome: "Adilson da Silva", pix: "11962743015", banco: "BRADESCO", valor: 150 },
  { nome: "Luciano Aparecido Magalhaes", pix: "26023905854", banco: "ITAU", valor: 200 },
  { nome: "Lucas Campos de Oliveira", pix: "11914770600", banco: "NUBANK", valor: 150 },
  { nome: "Luiz Quiteria de Souza", pix: "luizsouza54@gmail.com", banco: "PICPAY", valor: 150 },
];

export const PIX_MOTORISTAS: PixMotorista[] = PIX_MOTORISTAS_SEED.map((pix, indice) => ({
  id: `pix-${indice + 1}`,
  ...pix,
}));

/** Fornecedores e dados bancários para pagamento. */
const FORNECEDORES_SEED: Array<Omit<FornecedorPagamento, "id">> = [
  { fornecedor: "HR Metais", banco: "SANTANDER - 33", agencia: "2154", conta: "130062332" },
  { fornecedor: "MR Metais", banco: "BRADESCO - 237", agencia: "2351", conta: "0000308-5" },
  { fornecedor: "Gales Metais", banco: "SANTANDER - 33", agencia: "733", conta: "130035180" },
  { fornecedor: "Quality Color", banco: "SANTANDER - 33", agencia: "733", conta: "130038743" },
  { fornecedor: "HRF", banco: "BRADESCO - 237", agencia: "2351", conta: "246-1" },
  { fornecedor: "Rigel", banco: "BRADESCO - 237", agencia: "1195", conta: "103342-5" },
  { fornecedor: "Speedi", banco: "SICOOB - 756", agencia: "5004", conta: "1182386-0" },
  { fornecedor: "SR Metais", banco: "SANTANDER - 33", agencia: "733", conta: "130037728" },
  { fornecedor: "Hurancan", banco: "SANTANDER - 33", agencia: "733", conta: "130037814" },
  { fornecedor: "CPA Aluminio", banco: "SICOOB - 756", agencia: "5004", conta: "1186284-0" },
  { fornecedor: "Alumicor", banco: "SANTANDER - 33", agencia: "2154", conta: "130068009-1" },
  { fornecedor: "RGS", banco: "SANTANDER - 33", agencia: "2154", conta: "130067540" },
  { fornecedor: "", banco: "BANCO DO BRASIL", agencia: "2180", conta: "78832-9" },
  { fornecedor: "", banco: "BRADESCO - 237", agencia: "128", conta: "22547-9" },
  { fornecedor: "", banco: "SANTANDER - 33", agencia: "2154", conta: "130063773" },
];

export const FORNECEDORES: FornecedorPagamento[] = FORNECEDORES_SEED.map((fornecedor, indice) => ({
  id: `for-${indice + 1}`,
  ...fornecedor,
}));

export const DIRETORIO_CHAVE = "nc-diretorio-v1";

/** Cópia independente dos dados originais, para não compartilhar referências. */
export const diretorioPadrao = (): DiretorioDados => ({
  motoristas: MOTORISTAS.map((motorista) => ({ ...motorista })),
  cartoes: CARTOES.map((cartao) => ({ ...cartao })),
  pix: PIX_MOTORISTAS.map((pix) => ({ ...pix })),
  fornecedores: FORNECEDORES.map((fornecedor) => ({ ...fornecedor })),
});

export const novoIdDiretorio = (prefixo: string) => {
  try {
    return `${prefixo}-${crypto.randomUUID()}`;
  } catch {
    return `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
};

const textoLimpo = (valor: unknown) => String(valor ?? "").trim().replace(/\s+/g, " ");

const numeroDoTexto = (valor: unknown): number | null => {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  const limpo = texto.replace(/[^\d,.-]/g, "");
  if (!limpo) return null;
  const normalizado = limpo.includes(",")
    ? limpo.replace(/\./g, "").replace(",", ".")
    : limpo;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : null;
};

const comId = (valor: unknown, prefixo: string, indice: number) => {
  const id = textoLimpo((valor as { id?: unknown })?.id);
  return id || `${prefixo}-${indice + 1}`;
};

/** Garante formato consistente ao carregar dados antigos ou editados à mão. */
export function normalizarDiretorio(bruto: unknown): DiretorioDados {
  const base = diretorioPadrao();
  const fonte = (bruto ?? {}) as Partial<Record<keyof DiretorioDados, unknown>>;
  const lista = <T>(valor: unknown, padrao: T[]): T[] =>
    Array.isArray(valor) ? (valor as T[]) : padrao;

  return {
    motoristas: lista(fonte.motoristas, base.motoristas).map((motorista, indice) => ({
      id: comId(motorista, "mot", indice),
      nome: textoLimpo(motorista.nome),
      cpf: somenteDigitos(motorista.cpf),
      cnh: somenteDigitos(motorista.cnh),
      validadeCnh: textoLimpo(motorista.validadeCnh),
      codigoApp: textoLimpo(motorista.codigoApp).toLocaleUpperCase("pt-BR"),
      idCobli: textoLimpo(motorista.idCobli).toLocaleUpperCase("pt-BR"),
      placa: textoLimpo(motorista.placa).toLocaleUpperCase("pt-BR"),
    })),
    cartoes: lista(fonte.cartoes, base.cartoes).map((cartao, indice) => ({
      id: comId(cartao, "car", indice),
      placa: textoLimpo(cartao.placa).toLocaleUpperCase("pt-BR"),
      senha: textoLimpo(cartao.senha),
      validade: textoLimpo(cartao.validade),
      cartao: textoLimpo(cartao.cartao),
      codigo: textoLimpo(cartao.codigo),
      motorista: textoLimpo(cartao.motorista),
      pix: textoLimpo(cartao.pix),
      banco: textoLimpo(cartao.banco).toLocaleUpperCase("pt-BR"),
      valor: numeroDoTexto(cartao.valor),
    })),
    pix: lista(fonte.pix, base.pix).map((pix, indice) => ({
      id: comId(pix, "pix", indice),
      nome: textoLimpo(pix.nome),
      pix: textoLimpo(pix.pix),
      banco: textoLimpo(pix.banco).toLocaleUpperCase("pt-BR"),
      valor: numeroDoTexto(pix.valor),
    })),
    fornecedores: lista(fonte.fornecedores, base.fornecedores).map((fornecedor, indice) => ({
      id: comId(fornecedor, "for", indice),
      fornecedor: textoLimpo(fornecedor.fornecedor),
      banco: textoLimpo(fornecedor.banco).toLocaleUpperCase("pt-BR"),
      agencia: textoLimpo(fornecedor.agencia),
      conta: textoLimpo(fornecedor.conta),
    })),
  };
}

export function carregarDiretorio(): DiretorioDados {
  try {
    const salvo = localStorage.getItem(DIRETORIO_CHAVE);
    if (!salvo) return diretorioPadrao();
    return normalizarDiretorio(JSON.parse(salvo));
  } catch {
    return diretorioPadrao();
  }
}

export function salvarDiretorio(dados: DiretorioDados): void {
  try {
    localStorage.setItem(DIRETORIO_CHAVE, JSON.stringify(dados));
  } catch {
    /* Sem armazenamento local: mantém apenas em memória. */
  }
}

const somenteDigitos = (valor: unknown) => String(valor ?? "").replace(/\D/g, "");

/** Remove tudo que não for dígito (usado nos formulários de CPF/CNH). */
export const apenasDigitos = (valor: unknown) => somenteDigitos(valor);

/** Converte o texto do formulário em valor monetário; vazio vira null. */
export const valorMonetario = (valor: unknown) => numeroDoTexto(valor);

/** Documentos de 11 dígitos (CPF/CNH) no padrão 000.000.000-00. */
export const formatarDocumento = (valor: string) => {
  const digitos = somenteDigitos(valor);
  if (!digitos) return "";
  if (digitos.length !== 11) return digitos;
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
};

/** Mostra só os dois últimos dígitos de um documento. */
export const mascararDocumento = (valor: string) => {
  const digitos = somenteDigitos(valor);
  if (!digitos) return "";
  return `•••.•••.•••-${digitos.slice(-2)}`;
};

/** Mostra só os quatro últimos dígitos do cartão. */
export const mascararCartao = (valor: string) => {
  const digitos = somenteDigitos(valor);
  if (!digitos) return "";
  return `•••• •••• •••• ${digitos.slice(-4)}`;
};

export const mascararSenha = (valor: string) => (String(valor ?? "").trim() ? "••••" : "");

/** Mantém apenas o final da conta, escondendo o restante. */
export const mascararConta = (valor: string) => {
  const digitos = somenteDigitos(valor);
  if (!digitos) return "";
  return `${"•".repeat(Math.max(3, digitos.length - 3))}${digitos.slice(-3)}`;
};

/** Esconde a maior parte de um PIX (e-mail, telefone, CPF ou chave aleatória). */
export const mascararPix = (valor: string) => {
  const texto = String(valor ?? "").trim();
  if (!texto) return "";
  if (texto.includes("@")) {
    const [usuario = "", dominio = ""] = texto.split("@");
    return `${usuario.slice(0, 2)}${"•".repeat(Math.max(2, usuario.length - 2))}@${dominio}`;
  }
  const digitos = somenteDigitos(texto);
  if (digitos.length >= 8)
    return `${"•".repeat(Math.max(4, digitos.length - 4))}${digitos.slice(-4)}`;
  return "•".repeat(texto.length);
};

export type SituacaoValidade = "vencido" | "vence-breve" | "valido" | "sem-data";

const LIMITE_DIAS_VENCE_BREVE = 60;

const dataBr = (valor: string): Date | null => {
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(valor ?? "").trim());
  if (!partes) return null;
  const dia = Number(partes[1]);
  const mes = Number(partes[2]);
  const ano = Number(partes[3]);
  const data = new Date(ano, mes - 1, dia);
  data.setHours(0, 0, 0, 0);
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia)
    return null;
  return data;
};

/** Dias entre hoje e a data informada (negativo quando já passou). */
export const diasAte = (valor: string, hoje = new Date()) => {
  const alvo = dataBr(valor);
  if (!alvo) return null;
  const base = new Date(hoje);
  base.setHours(0, 0, 0, 0);
  return Math.round((alvo.getTime() - base.getTime()) / 86_400_000);
};

export const situacaoValidade = (valor: string, hoje = new Date()): SituacaoValidade => {
  const dias = diasAte(valor, hoje);
  if (dias === null) return "sem-data";
  if (dias < 0) return "vencido";
  if (dias <= LIMITE_DIAS_VENCE_BREVE) return "vence-breve";
  return "valido";
};

export const resumirValidades = (datas: string[], hoje = new Date()) => {
  const resumo: Record<SituacaoValidade, number> = {
    vencido: 0,
    "vence-breve": 0,
    valido: 0,
    "sem-data": 0,
  };
  for (const data of datas) resumo[situacaoValidade(data, hoje)] += 1;
  return resumo;
};
