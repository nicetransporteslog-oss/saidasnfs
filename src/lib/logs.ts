import { supabase } from "@/integrations/supabase/client";
import { emailParaUsuario } from "./usuario";

export type TipoLog = "INFO" | "CRIACAO" | "EDICAO" | "EXCLUSAO" | "ACESSO";

export type LogSistema = {
  id: number;
  criado_em: string;
  usuario: string;
  acao: string;
  detalhes: string;
  tipo: TipoLog;
};

/** Nome legível do usuário logado (ex.: "jorge" em vez de jorge@saidas.local). */
export async function usuarioAtual(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email ?? "";
  return emailParaUsuario(email) || email || "desconhecido";
}

/** Registra uma mudança no log do sistema. Nunca impede a ação principal de continuar. */
export async function registrarLog(acao: string, detalhes = "", tipo: TipoLog = "INFO"): Promise<void> {
  try {
    const usuario = await usuarioAtual();
    const { error } = await supabase.from("logs").insert({ usuario, acao, detalhes, tipo });
    if (error) console.error("Falha ao registrar log:", error);
  } catch (err) {
    console.error("Falha ao registrar log:", err);
  }
}

/** Carrega os registros mais recentes do log do sistema. */
export async function carregarLogs(): Promise<LogSistema[]> {
  const { data, error } = await supabase
    .from("logs")
    .select("id, criado_em, usuario, acao, detalhes, tipo")
    .order("criado_em", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return (data ?? []) as LogSistema[];
}
