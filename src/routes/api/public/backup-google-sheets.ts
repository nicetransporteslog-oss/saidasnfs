import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { executarBackupGoogleSheets, registrarLogBackup } from "@/lib/backup-google.server";

export const Route = createFileRoute("/api/public/backup-google-sheets")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        try {
          const resultado = await executarBackupGoogleSheets(supabaseAdmin);
          await registrarLogBackup(
            supabaseAdmin,
            "rotina diária",
            "Backup automático para Google Sheets",
            `${resultado.enviados} viagem(ns) nova(s) enviada(s); ${resultado.totalNaPlanilha} registro(s) na planilha.`,
          );
          return Response.json({ success: true, ...resultado });
        } catch (error) {
          const mensagem = error instanceof Error ? error.message : "Erro desconhecido no backup";
          console.error("Falha no backup automático para Google Sheets:", error);
          await registrarLogBackup(supabaseAdmin, "rotina diária", "Falha no backup automático para Google Sheets", mensagem);
          return Response.json({ success: false, error: mensagem }, { status: 500 });
        }
      },
    },
  },
});
