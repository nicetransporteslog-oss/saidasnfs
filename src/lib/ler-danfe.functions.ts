import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { analisarDanfeComVisao } from "./ler-danfe.server";
import type { DadosDanfe } from "./danfe";

/** Server function segura para leitura de DANFE ou orçamento; aceita apenas JPEG compactado em data URL. */
export const extrairDanfe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((dados: { imagem: string }) => {
    if (!dados || typeof dados.imagem !== "string" || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dados.imagem)) {
      throw new Error("Imagem inválida para leitura. Envie JPG, PNG ou WEBP.");
    }
    if (dados.imagem.length > 8_000_000) throw new Error("Imagem muito grande para leitura. Tente novamente com mais compressão.");
    return dados;
  })
  .handler(async ({ data }): Promise<DadosDanfe> => analisarDanfeComVisao(data.imagem));
