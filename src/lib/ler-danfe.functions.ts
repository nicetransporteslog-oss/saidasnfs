import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { analisarDanfeComVisao, type FormatoDocumento, type ResultadoGateway } from "./ler-danfe.server";

type EntradaExtracao = {
  imagem?: string;
  imagens?: string[];
  texto?: string;
  formato?: FormatoDocumento;
};

const IMAGEM_VALIDA = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/** Server function segura: aceita imagens comprimidas, páginas de PDF e texto (XML) — nunca a chave da API. */
export const extrairDanfe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((dados: EntradaExtracao) => {
    if (!dados || typeof dados !== "object") throw new Error("Documento inválido para leitura.");
    const imagemUnica = typeof dados.imagem === "string" ? [dados.imagem] : [];
    const imagens = Array.isArray(dados.imagens) ? dados.imagens : [];
    const todas = [...imagens, ...imagemUnica].filter((item): item is string => typeof item === "string");
    for (const imagem of todas) {
      if (!IMAGEM_VALIDA.test(imagem)) throw new Error("Imagem inválida para leitura. Envie JPG, PNG ou WEBP.");
      if (imagem.length > 8_000_000) throw new Error("Imagem muito grande para leitura. Tente novamente com mais compressão.");
    }
    const texto = typeof dados.texto === "string" ? dados.texto : "";
    if (texto.length > 60_000) throw new Error("Texto do documento muito grande para leitura.");
    if (!todas.length && !texto.trim()) throw new Error("Envie uma imagem, um PDF ou o XML do documento.");
    const formato: FormatoDocumento = dados.formato ?? (texto.trim() && !todas.length ? "xml" : todas.length ? "imagem" : "xml");
    return { imagens: todas.slice(0, 5), texto, formato };
  })
  .handler(async ({ data }): Promise<ResultadoGateway> => analisarDanfeComVisao(data.imagens, data.texto, data.formato));
