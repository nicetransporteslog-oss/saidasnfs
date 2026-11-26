import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Viagem } from "./viagens";
import {
  CABECALHO_BACKUP,
  idsExistentesDaPlanilha,
  linhaBackup,
  linkPlanilha,
  registrosNovos,
  type RegistroBackup,
} from "./backup-planilha";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_sheets/v4";

type ResultadoBackup = {
  enviados: number;
  totalViagens: number;
  totalNaPlanilha: number;
  spreadsheetId: string;
  spreadsheetUrl: string;
};

async function chamadaGoogle(path: string, init?: RequestInit) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!lovableKey || !connectionKey) {
    throw new Error("A conexão com o Google Sheets não está disponível. Vincule-a novamente ao projeto.");
  }
  const response = await fetch(`${GATEWAY_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const corpo = await response.text();
  if (!response.ok) {
    console.error(`Falha do Google Sheets [${response.status}]: ${corpo}`);
    throw new Error(`O Google Sheets recusou o backup (código ${response.status}): ${corpo}`);
  }
  return corpo ? JSON.parse(corpo) as Record<string, unknown> : {};
}

export async function registrarLogBackup(
  supabase: SupabaseClient<Database>,
  usuario: string,
  acao: string,
  detalhes: string,
) {
  const { error } = await supabase.from("logs").insert({ usuario, acao, detalhes, tipo: "INFO" });
  if (error) console.error("Falha ao registrar o log do backup:", error);
}

/** Rotina única usada pelo botão de administrador e pelo agendamento diário. */
export async function executarBackupGoogleSheets(
  supabase: SupabaseClient<Database>,
): Promise<ResultadoBackup> {
  const spreadsheetId = process.env["GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID"];
  if (!spreadsheetId) throw new Error("A planilha de backup ainda não foi configurada no projeto.");

  const { data, error } = await supabase
    .from("viagens")
    .select("id, criado_em, dados")
    .order("criado_em", { ascending: true });
  if (error) throw new Error(`Não foi possível ler as viagens: ${error.message}`);

  const registros: RegistroBackup[] = (data ?? []).map((row) => ({
    id: row.id,
    criado_em: row.criado_em,
    dados: row.dados as unknown as Viagem,
  }));

  const consultaIds = new URLSearchParams({ majorDimension: "ROWS", valueRenderOption: "UNFORMATTED_VALUE" });
  const respostaIds = await chamadaGoogle(
    `/spreadsheets/${spreadsheetId}/values/Registros!A2:A?${consultaIds.toString()}`,
  );
  const ids = idsExistentesDaPlanilha(respostaIds["values"]);
  const novos = registrosNovos(registros, ids);

  if (!novos.length) {
    return {
      enviados: 0,
      totalViagens: registros.length,
      totalNaPlanilha: ids.size,
      spreadsheetId,
      spreadsheetUrl: linkPlanilha(spreadsheetId),
    };
  }

  const linhas = novos.map(linhaBackup);
  if (linhas.some((linha) => linha.length !== CABECALHO_BACKUP.length)) {
    throw new Error("O formato da linha de backup não confere com o cabeçalho da planilha.");
  }
  const consultaEnvio = new URLSearchParams({ valueInputOption: "RAW", insertDataOption: "INSERT_ROWS" });
  const respostaEnvio = await chamadaGoogle(
    `/spreadsheets/${spreadsheetId}/values/Registros!A:AI:append?${consultaEnvio.toString()}`,
    { method: "POST", body: JSON.stringify({ majorDimension: "ROWS", values: linhas }) },
  );
  const updates = respostaEnvio["updates"] as { updatedRows?: number } | undefined;

  return {
    enviados: updates?.updatedRows ?? novos.length,
    totalViagens: registros.length,
    totalNaPlanilha: ids.size + novos.length,
    spreadsheetId,
    spreadsheetUrl: linkPlanilha(spreadsheetId),
  };
}
