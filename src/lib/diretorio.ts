/**
 * Diretório da operação: motoristas, cartões de veículo e fornecedores.
 *
 * Os dados ficam no banco (linha 5 de listas), atrás de login. Campos como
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
  pix: string;
  banco: string;
  telefone: string;
  endereco: string;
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
const MOTORISTAS_SEED: Array<Omit<MotoristaCadastro, "id">> = [];

export const MOTORISTAS: MotoristaCadastro[] = MOTORISTAS_SEED.map((motorista, indice) => ({
  id: `mot-${indice + 1}`,
  ...motorista,
}));

/** Cartões e senhas por placa, com código, motorista, PIX, banco e valor. */
const CARTOES_SEED: Array<Omit<CartaoVeiculo, "id">> = [];

export const CARTOES: CartaoVeiculo[] = CARTOES_SEED.map((cartao, indice) => ({
  id: `car-${indice + 1}`,
  ...cartao,
}));

/** PIX de motoristas que aparecem no relatório de cartões sem placa vinculada. */
const PIX_MOTORISTAS_SEED: Array<Omit<PixMotorista, "id">> = [];

export const PIX_MOTORISTAS: PixMotorista[] = PIX_MOTORISTAS_SEED.map((pix, indice) => ({
  id: `pix-${indice + 1}`,
  ...pix,
}));

/** Fornecedores e dados bancários para pagamento. */
const FORNECEDORES_SEED: Array<Omit<FornecedorPagamento, "id">> = [];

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

  const chaveNome = (nome: string) =>
    nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleUpperCase("pt-BR").replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const motoristasBrutos = lista(fonte.motoristas, base.motoristas).map((motorista, indice) => ({
    id: comId(motorista, "mot", indice),
    nome: textoLimpo(motorista.nome),
    cpf: somenteDigitos(motorista.cpf),
    cnh: somenteDigitos(motorista.cnh),
    validadeCnh: textoLimpo(motorista.validadeCnh),
    codigoApp: textoLimpo(motorista.codigoApp).toLocaleUpperCase("pt-BR"),
    idCobli: textoLimpo(motorista.idCobli).toLocaleUpperCase("pt-BR"),
    placa: textoLimpo(motorista.placa).toLocaleUpperCase("pt-BR"),
    pix: textoLimpo((motorista as MotoristaCadastro).pix),
    banco: textoLimpo((motorista as MotoristaCadastro).banco).toLocaleUpperCase("pt-BR"),
    telefone: textoLimpo((motorista as MotoristaCadastro).telefone),
    endereco: textoLimpo((motorista as MotoristaCadastro).endereco),
  }));
  // Sem replicar nomes: junta cadastros com o mesmo nome, completando campos vazios.
  const motoristas: MotoristaCadastro[] = [];
  for (const motorista of motoristasBrutos) {
    const existente = motoristas.find((item) => chaveNome(item.nome) === chaveNome(motorista.nome) && chaveNome(motorista.nome));
    if (!existente) motoristas.push(motorista);
    else for (const campo of ["cpf","cnh","validadeCnh","codigoApp","idCobli","placa","pix","banco","telefone","endereco"] as const)
      if (!existente[campo] && motorista[campo]) existente[campo] = motorista[campo];
  }
  const acharMotorista = (nome: string) => {
    const chave = chaveNome(nome);
    if (!chave) return undefined;
    const exato = motoristas.find((item) => chaveNome(item.nome) === chave);
    if (exato) return exato;
    const partes = chave.split(" ");
    const candidatos = motoristas.filter((item) => {
      const partesItem = chaveNome(item.nome).split(" ");
      return partes.every((parte) => partesItem.includes(parte)) || partesItem.every((parte) => partes.includes(parte));
    });
    return candidatos.length === 1 ? candidatos[0] : undefined;
  };
  const cartoesBrutos = lista(fonte.cartoes, base.cartoes);
  const pixBrutos = lista(fonte.pix, base.pix);
  // PIX e nome saem dos cartões e vão para o motorista, sem duplicar quem já existe.
  const migrarPix = (nomeBruto: unknown, pixBruto: unknown, bancoBruto: unknown) => {
    const nome = textoLimpo(nomeBruto);
    const pix = textoLimpo(pixBruto);
    const banco = textoLimpo(bancoBruto).toLocaleUpperCase("pt-BR");
    if (!nome && !pix) return;
    let motorista = acharMotorista(nome);
    if (!motorista && nome) {
      motorista = { id: novoIdDiretorio("mot"), nome, cpf: "", cnh: "", validadeCnh: "", codigoApp: "", idCobli: "", placa: "", pix: "", banco: "", telefone: "", endereco: "" };
      motoristas.push(motorista);
    }
    if (motorista) {
      if (!motorista.pix && pix) motorista.pix = pix;
      if (!motorista.banco && banco) motorista.banco = banco;
    }
  };
  for (const cartao of cartoesBrutos) migrarPix(cartao.motorista, cartao.pix, cartao.banco);
  for (const pix of pixBrutos) migrarPix(pix.nome, pix.pix, pix.banco);

  return {
    motoristas,
    cartoes: cartoesBrutos.map((cartao, indice) => ({
      id: comId(cartao, "car", indice),
      placa: textoLimpo(cartao.placa).toLocaleUpperCase("pt-BR"),
      senha: textoLimpo(cartao.senha),
      validade: textoLimpo(cartao.validade),
      cartao: textoLimpo(cartao.cartao),
      codigo: textoLimpo(cartao.codigo),
      motorista: "",
      pix: "",
      banco: "",
      valor: numeroDoTexto(cartao.valor),
    })),
    pix: [],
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
