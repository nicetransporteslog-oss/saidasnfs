import {
  carregarDiasProgramacao, type EstadoProgramacao, type LinhaProgramacao,
} from "./programacao";

/** Histórico diário da programação, salvo no navegador para permitir voltar a qualquer dia. */
export const CHAVE_BACKUPS_PROGRAMACAO = "nc-programacao-backups-v1";
export const LIMITE_BACKUPS_PROGRAMACAO = 120;

export type BackupProgramacao = {
  id: string;
  data: string;
  criadoEm: string;
  dia: Record<string, LinhaProgramacao>;
};

const texto = (valor: unknown) => String(valor ?? "").trim();

function linhaPreenchida(linha: LinhaProgramacao): boolean {
  return !!(texto(linha.motorista) || texto(linha.ajudante) || texto(linha.tipoLocal) || texto(linha.observacao)
    || linha.entregas.some((e) => texto(e.local) || texto(e.peso)));
}

function diaVazio(dia: Record<string, LinhaProgramacao>): boolean {
  return Object.values(dia).every((linha) => !linhaPreenchida(linha));
}

function assinatura(dia: Record<string, LinhaProgramacao>): string {
  return JSON.stringify(Object.keys(dia).sort().map((chave) => [chave, dia[chave]]));
}

function copiar<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}

function normalizar(valor: unknown): BackupProgramacao | null {
  if (!valor || typeof valor !== "object") return null;
  const bruto = valor as Partial<BackupProgramacao>;
  if (!bruto.data || !bruto.criadoEm || !bruto.dia || typeof bruto.dia !== "object" || Array.isArray(bruto.dia)) return null;
  const dia: Record<string, LinhaProgramacao> = {};
  for (const [chave, linha] of Object.entries(bruto.dia)) {
    if (linha && typeof linha === "object") dia[chave] = linha as LinhaProgramacao;
  }
  return {
    id: typeof bruto.id === "string" ? bruto.id : `${bruto.data}-${bruto.criadoEm}`,
    data: bruto.data,
    criadoEm: bruto.criadoEm,
    dia,
  };
}

/** Backups em ordem do mais recente para o mais antigo. */
export function carregarBackupsProgramacao(): BackupProgramacao[] {
  try {
    const bruto = localStorage.getItem(CHAVE_BACKUPS_PROGRAMACAO);
    if (!bruto) return [];
    const parsed: unknown = JSON.parse(bruto);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizar).filter((b): b is BackupProgramacao => !!b)
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  } catch { return []; }
}

function gravar(backups: BackupProgramacao[]): BackupProgramacao[] {
  const ordenados = backups.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, LIMITE_BACKUPS_PROGRAMACAO);
  try { localStorage.setItem(CHAVE_BACKUPS_PROGRAMACAO, JSON.stringify(ordenados)); }
  catch { /* armazenamento indisponível */ }
  return ordenados;
}

/**
 * Cria uma versão para cada dia preenchido que mudou desde o último backup.
 * Chamado automaticamente após cada gravação da programação.
 */
export function registrarBackupsProgramacao(estado: EstadoProgramacao = carregarDiasProgramacao()): BackupProgramacao[] {
  const atuais = carregarBackupsProgramacao();
  const novos: BackupProgramacao[] = [];
  const agora = Date.now();

  for (const [data, dia] of Object.entries(estado)) {
    if (diaVazio(dia)) continue;
    const atual = assinatura(dia);
    const ultimo = atuais.find((b) => b.data === data);
    if (ultimo && assinatura(ultimo.dia) === atual) continue;
    novos.push({
      id: `${data}-${agora}-${novos.length}`,
      data,
      criadoEm: new Date(agora).toISOString(),
      dia: copiar(dia),
    });
  }

  return novos.length ? gravar([...novos, ...atuais]) : atuais;
}

export function backupsPorData(data: string, backups = carregarBackupsProgramacao()): BackupProgramacao[] {
  return backups.filter((b) => b.data === data);
}

/** Versão mais recente de um dia — usada ao buscar uma data novamente. */
export function ultimoBackupPorData(data: string, backups = carregarBackupsProgramacao()): BackupProgramacao | undefined {
  return backupsPorData(data, backups)[0];
}

export function datasComBackup(backups = carregarBackupsProgramacao()): string[] {
  return [...new Set(backups.map((b) => b.data))].sort((a, b) => b.localeCompare(a));
}

export function dadosDoBackup(id: string, backups = carregarBackupsProgramacao()): Record<string, LinhaProgramacao> | undefined {
  return backups.find((b) => b.id === id)?.dia;
}
