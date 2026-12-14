/** Certificados de qualidade: modelos extraídos dos documentos da empresa e numeração local. */

export type ElementoQuimico = {
  simbolo: string;
  nome: string;
  especificado: string;
  concentracao: string;
};

export type EmitenteCertificado = {
  nome: string;
  endereco: string;
};

export type ModeloCertificado = {
  id: string;
  nome: string;
  liga: string;
  tempera: string;
  dureza: string;
  emitente: EmitenteCertificado;
  /** Logo padrão do emitente; vazio quando o emitente não tem logo na pasta. */
  logoId: string;
  elementos: ElementoQuimico[];
};

export type LogoEmitente = { id: string; nome: string; arquivo: string };

export type CertificadoDados = {
  modeloId: string;
  logoId: string;
  /** Logo enviado pela pessoa (data URL); quando existe, substitui o logo da lista. */
  logoPersonalizado: string;
  emitenteNome: string;
  emitenteEndereco: string;
  numero: number;
  data: string;
  produto: string;
  pedido: string;
  cliente: string;
  local: string;
  nf: string;
  dureza: string;
  rastreamento: string;
  fornecedor: string;
  obs: string;
};

export type CertificadoSalvo = CertificadoDados & { id: string; criadoEm: string };

// Atenção: os arquivos dakar/gales/huracan/quality-color/rgs estavam com as
// imagens trocadas entre si; cada logo aponta para o arquivo da imagem certa.
export const LOGOS_EMITENTES: LogoEmitente[] = [
  { id: "hr-metais", nome: "HR Metais", arquivo: "/logos-emitentes/hr-metais.png" },
  { id: "mr-metais", nome: "MR Metais", arquivo: "/logos-emitentes/mr-metais.png" },
  { id: "alumicor", nome: "Alumicor", arquivo: "/logos-emitentes/alumicor.png" },
  { id: "cpa", nome: "CPA", arquivo: "/logos-emitentes/cpa.png" },
  { id: "dakar", nome: "Dakar", arquivo: "/logos-emitentes/gales.png" },
  { id: "gales", nome: "Gales Metais", arquivo: "/logos-emitentes/huracan.png" },
  { id: "huracan", nome: "Huracan", arquivo: "/logos-emitentes/quality-color.png" },
  { id: "quality-color", nome: "Quality Color", arquivo: "/logos-emitentes/rgs.png" },
  { id: "rdg", nome: "RDG", arquivo: "/logos-emitentes/rdg.png" },
  { id: "rgs", nome: "RGS Alumínio", arquivo: "/logos-emitentes/dakar.png" },
  { id: "roma", nome: "Roma Alumínio", arquivo: "/logos-emitentes/roma.png" },
];

const EMITENTES = {
  hr: {
    nome: "HR METAIS IND. DE PERFIS DE ALUMÍNIO LTDA",
    endereco: "R: JAGUARI N: 177 BOSQUE DA SAÚDE ANEXO 181 SALA 2 — CEP: 04.137-080 - SP",
  },
  sped: {
    nome: "SPEDI COMÉRCIO DE METAIS E ALUMÍNIO LTDA",
    endereco: "AL TERRACOTA, 215 CERÂMICA SALA 140 — SÃO CAETANO DO SUL - SP — CEP: 09531-190",
  },
  rgs: {
    nome: "RGS ALUMÍNIO LTDA",
    endereco: "RUA FRANCISCO RODRIGUES SECKLER 727 SALA 72 — VILA SÃO PAULO — CEP: 08230-125",
  },
  cpa: {
    nome: "CPA COMÉRCIO DE PERFIS DE ALUMÍNIO",
    endereco: "RUA LEO DE OLIVEIRA 33 SETOR ESPAÇO M4 — VL. GUARULHOS - SP — CEP: 07021-080",
  },
  mr: {
    nome: "MR METAIS LTDA",
    endereco: "RUA LYDIA FERRARI MAGNOLI 108 SALA 601 — JARDIM AVELINO — SÃO PAULO - SP — CEP: 03227-085",
  },
} as const;

/**
 * Nome e endereço de cada logo, lidos das próprias imagens dos logos
 * (nomes completos conferidos na planilha de endereços da empresa).
 */
export const EMITENTES_POR_LOGO: Record<string, EmitenteCertificado> = {
  "hr-metais": EMITENTES.hr,
  "mr-metais": EMITENTES.mr,
  rgs: {
    nome: "RGS ALUMINIO LTDA",
    endereco: "RUA FRANCISCO RODRIGUES SECKLER, 727 - SALA 72 VILA SAO PAULO / SP - CEP 08230125",
  },
  cpa: {
    nome: "CPA COMERCIO DE PERFIS DE ALUMINIO",
    endereco: "RUA LEO DE OLIVEIRA 33 SETOR ESPACO M4 VILA GUARULHOS / SP - CEP 07021080",
  },
  alumicor: {
    nome: "ALUMICOR COMERCIO DE PERFIS DE ALUMINIO LTDA",
    endereco: "RUA ORENSE 41 SALA 812 CENTRO DIADEMA / SP - CEP 09920650",
  },
  dakar: {
    nome: "DAKAR COMERCIO DE PERFIS DE ALUMINIO E METAIS LTDA",
    endereco: "R BR DE ITAPETININGA 124 ANDAR 9 SL 92 REPUBLICA SAO PAULO / SP CEP 01042905",
  },
  gales: {
    nome: "GALES METAIS LTDA",
    endereco: "Rodovia Alberto Hinoto 965 Sala 23 Jardim Limoeiro Aruja / SP CEP 07434100",
  },
  huracan: {
    nome: "HURACAN COMERCIO DE PERFIS DE ALUMINIO LTDA",
    endereco: "RUA SERGIPE 475 CONJ 401 CONSOLACAO SAO PAULO / SP CEP 01243912",
  },
  "quality-color": {
    nome: "QUALITY COLOR PINTURA E SERVICOS DE TRATAMENTO E REVESTIMENTO",
    endereco: "RUA TOMI MIURA 241 FONTES ARUJA / SP CEP 07432670",
  },
  rdg: {
    nome: "RDG COMERCIO DE METAIS LTDA",
    endereco: "RUA JAGUARI, 177 - ANEXO 181 - SALA 03 - BOSQUE DA SAUDE SAO PAULO / SP - CEP 04137-080",
  },
  roma: {
    nome: "ROMA ALUMINIO LTDA",
    endereco: "R S BENTO 365 ANDAR 1 CONJ 12 CENTRO SAO PAULO / SP - CEP 01011903",
  },
};

/** Emitente do logo: o padrão conhecido manda (vínculo salvo pode ter vindo
 * de logo trocado); sem padrão, usa o que a equipe salvou. */
export function emitenteDoLogo(
  logoId: string,
  vinculos: Record<string, EmitenteCertificado> = {},
): EmitenteCertificado | null {
  const conhecido = EMITENTES_POR_LOGO[logoId];
  if (conhecido) return conhecido;
  const salvo = vinculos[logoId];
  if (salvo && (salvo.nome.trim() || salvo.endereco.trim())) return salvo;
  return null;
}

const ELEMENTOS_6005A: ElementoQuimico[] = [
  { simbolo: "Si", nome: "Silício", especificado: "0,50 - 0,90", concentracao: "0,58" },
  { simbolo: "Fe", nome: "Ferro", especificado: "0,00 a 0,35", concentracao: "0,27" },
  { simbolo: "Cu", nome: "Cobre", especificado: "0,00 a 0,30", concentracao: "0,17" },
  { simbolo: "Mn", nome: "Manganês", especificado: "0,00 a 0,50", concentracao: "0,14" },
  { simbolo: "Mg", nome: "Magnésio", especificado: "0,40 a 0,70", concentracao: "0,56" },
  { simbolo: "Cr", nome: "Cromo", especificado: "0,00 a 0,30", concentracao: "0,04" },
  { simbolo: "Zn", nome: "Zinco", especificado: "0,00 a 0,20", concentracao: "0,02" },
  { simbolo: "Al", nome: "Alumínio", especificado: "Restante", concentracao: "98,10" },
];

const ELEMENTOS_6060: ElementoQuimico[] = [
  { simbolo: "Si", nome: "Silício", especificado: "0,2 - 0,6", concentracao: "0,46" },
  { simbolo: "Fe", nome: "Ferro", especificado: "0,10 a 0,30", concentracao: "0,27" },
  { simbolo: "Cu", nome: "Cobre", especificado: "0,00 a 0,10", concentracao: "0,07" },
  { simbolo: "Mn", nome: "Manganês", especificado: "0,00 a 0,10", concentracao: "0,05" },
  { simbolo: "Mg", nome: "Magnésio", especificado: "0,35 a 0,60", concentracao: "0,44" },
  { simbolo: "Cr", nome: "Cromo", especificado: "0,00 a 0,05", concentracao: "0,02" },
  { simbolo: "Zn", nome: "Zinco", especificado: "0,00 a 0,15", concentracao: "0,06" },
  { simbolo: "Al", nome: "Alumínio", especificado: "Restante", concentracao: "98,50" },
];

const ELEMENTOS_6063: ElementoQuimico[] = [
  { simbolo: "Si", nome: "Silício", especificado: "0,2 - 0,6", concentracao: "0,52" },
  { simbolo: "Fe", nome: "Ferro", especificado: "0,35 (máx)", concentracao: "0,24" },
  { simbolo: "Cu", nome: "Cobre", especificado: "0,1 (máx)", concentracao: "0,04" },
  { simbolo: "Mn", nome: "Manganês", especificado: "0,1 (máx)", concentracao: "0,05" },
  { simbolo: "Mg", nome: "Magnésio", especificado: "0,45 - 0,9", concentracao: "0,49" },
  { simbolo: "Cr", nome: "Cromo", especificado: "0,1 (máx)", concentracao: "0,02" },
  { simbolo: "Zn", nome: "Zinco", especificado: "0,1 (máx)", concentracao: "0,01" },
  { simbolo: "Al", nome: "Alumínio", especificado: "Restante", concentracao: "98,50" },
];

const ELEMENTOS_6351: ElementoQuimico[] = [
  { simbolo: "Si", nome: "Silício", especificado: "0,70 a 1,30", concentracao: "0,99" },
  { simbolo: "Fe", nome: "Ferro", especificado: "0,00 a 0,50", concentracao: "0,27" },
  { simbolo: "Cu", nome: "Cobre", especificado: "0,00 a 0,10", concentracao: "0,07" },
  { simbolo: "Mn", nome: "Manganês", especificado: "0,40 a 0,80", concentracao: "0,47" },
  { simbolo: "Mg", nome: "Magnésio", especificado: "0,40 a 0,80", concentracao: "0,74" },
  { simbolo: "Cr", nome: "Cromo", especificado: "0,00 a 0,05", concentracao: "0,02" },
  { simbolo: "Zn", nome: "Zinco", especificado: "0,00 a 0,20", concentracao: "0,01" },
  { simbolo: "Ti", nome: "Titânio", especificado: "0,00 a 0,20", concentracao: "0,01" },
  { simbolo: "Al", nome: "Alumínio", especificado: "Restante", concentracao: "97,40" },
];

export const MODELOS_CERTIFICADO: ModeloCertificado[] = [
  {
    id: "6005a-t4", nome: "6005A T4", liga: "6005A", tempera: "T4", dureza: "N.A. WB",
    emitente: EMITENTES.hr, logoId: "hr-metais", elementos: ELEMENTOS_6005A,
  },
  {
    id: "6005a-t5", nome: "6005A T5", liga: "6005A", tempera: "T5", dureza: "14 WB",
    emitente: EMITENTES.hr, logoId: "hr-metais", elementos: ELEMENTOS_6005A,
  },
  {
    id: "6005a-t6", nome: "6005A T6", liga: "6005A", tempera: "T6", dureza: "N.A. WB",
    emitente: EMITENTES.sped, logoId: "", elementos: ELEMENTOS_6005A,
  },
  {
    id: "6060-t5", nome: "6060 T5", liga: "6060", tempera: "T5", dureza: "Mín. 9 WB",
    emitente: EMITENTES.hr, logoId: "hr-metais", elementos: ELEMENTOS_6060,
  },
  {
    id: "6063-t4", nome: "6063 T4", liga: "6063", tempera: "T4", dureza: "N.A. WB",
    emitente: EMITENTES.rgs, logoId: "rgs", elementos: ELEMENTOS_6063,
  },
  {
    id: "6063-t5", nome: "6063 T5", liga: "6063", tempera: "T5", dureza: "Mín. 9 WB",
    emitente: EMITENTES.sped, logoId: "", elementos: ELEMENTOS_6063,
  },
  {
    id: "6063-t6", nome: "6063 T6", liga: "6063", tempera: "T6", dureza: "Mín. 12 WB",
    emitente: EMITENTES.sped, logoId: "", elementos: ELEMENTOS_6063,
  },
  {
    id: "6063-t52", nome: "6063 T52", liga: "6063", tempera: "T52", dureza: "De 9 a 11 WB",
    emitente: EMITENTES.cpa, logoId: "cpa", elementos: ELEMENTOS_6063,
  },
  {
    id: "6063-t64", nome: "6063 T64", liga: "6063", tempera: "T64", dureza: "De 10 a 12 WB",
    emitente: EMITENTES.hr, logoId: "hr-metais", elementos: ELEMENTOS_6063,
  },
  {
    id: "6351-t6", nome: "6351 T6", liga: "6351", tempera: "T6", dureza: "Mín. 15 WB",
    emitente: EMITENTES.mr, logoId: "mr-metais", elementos: ELEMENTOS_6351,
  },
];

export const modeloPorId = (id: string) =>
  MODELOS_CERTIFICADO.find((m) => m.id === id) ?? MODELOS_CERTIFICADO[0]!;

export const logoPorId = (id: string) => LOGOS_EMITENTES.find((l) => l.id === id);

export const dataCompacta = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}${iso.slice(5, 7)}${iso.slice(0, 4)}` : "";

const CHAVE_REGISTROS = "nc-certificados-v1";
const CHAVE_SEQUENCIA = "nc-certificados-seq-v1";
const LIMITE_REGISTROS = 200;

export function carregarCertificados(): CertificadoSalvo[] {
  try {
    const bruto = localStorage.getItem(CHAVE_REGISTROS);
    if (!bruto) return [];
    const lista = JSON.parse(bruto) as CertificadoSalvo[];
    return Array.isArray(lista) ? lista.filter((c) => c && Number(c.numero) > 0) : [];
  } catch {
    return [];
  }
}

export function serializarCertificados(lista: CertificadoSalvo[]): string {
  return JSON.stringify(lista.slice(-LIMITE_REGISTROS));
}

export function guardarCertificados(lista: CertificadoSalvo[]) {
  try {
    localStorage.setItem(CHAVE_REGISTROS, serializarCertificados(lista));
    return;
  } catch {
    /* provavelmente o logo enviado ocupou todo o espaço: tenta de novo sem ele */
  }
  try {
    const semLogos = lista.slice(-LIMITE_REGISTROS).map((c) => ({ ...c, logoPersonalizado: "" }));
    localStorage.setItem(CHAVE_REGISTROS, JSON.stringify(semLogos));
  } catch {
    /* sem armazenamento local: a sequência ainda funciona na sessão */
  }
}

export function proximoNumero(registros: CertificadoSalvo[] = []): number {
  let sequencia = 1;
  try {
    sequencia = Number(localStorage.getItem(CHAVE_SEQUENCIA)) || 1;
  } catch {
    sequencia = 1;
  }
  const maior = registros.reduce((m, c) => Math.max(m, Number(c.numero) || 0), 0) + 1;
  return Math.max(sequencia, maior, 1);
}

export function reservarSequencia(numero: number) {
  try {
    localStorage.setItem(CHAVE_SEQUENCIA, String(numero + 1));
  } catch {
    /* sem armazenamento local */
  }
}
