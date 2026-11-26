import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { emailParaUsuario } from "./usuario";
import { executarBackupGoogleSheets, registrarLogBackup } from "./backup-google.server";

export const backupGoogleSheets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin, error: erroPapel } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (erroPapel || !admin) throw new Error("Somente administradores podem enviar o backup.");

    const email = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
    const usuario = emailParaUsuario(email) || email || context.userId;
    try {
      const resultado = await executarBackupGoogleSheets(context.supabase);
      await registrarLogBackup(
        context.supabase,
        usuario,
        "Backup para Google Sheets",
        `${resultado.enviados} viagem(ns) nova(s) enviada(s); ${resultado.totalNaPlanilha} registro(s) na planilha.`,
      );
      return resultado;
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : "Erro desconhecido no backup";
      console.error("Falha no backup manual para Google Sheets:", error);
      await registrarLogBackup(context.supabase, usuario, "Falha no backup para Google Sheets", mensagem);
      throw error;
    }
  });
