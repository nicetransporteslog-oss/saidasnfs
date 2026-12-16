import { supabase } from "@/integrations/supabase/client";
import type { CatalogoDados } from "./catalogo";
import { comPadroes, formatarPlaca, listasPadrao, type Listas, type Viagem } from "./viagens";
import { aplicarUnificacao } from "./nomes";

export async function carregarViagens(): Promise<Viagem[]> {
  const { data, error } = await supabase.from("viagens").select("dados").order("criado_em");
  if (error) throw error;
  return (data ?? []).map((r) => {
    const v = r.dados as unknown as Viagem;
    return { ...v, veiculo: formatarPlaca(v.veiculo) };
  });
}
export async function gravarViagem(v: Viagem) {
  const { error } = await supabase.from("viagens").upsert({ id: v.id, dados: { ...v, veiculo: formatarPlaca(v.veiculo) } as never });
  if (error) throw error;
}
export async function apagarViagem(id: string) {
  const { error } = await supabase.from("viagens").delete().eq("id", id);
  if (error) throw error;
}
export async function carregarListasNuvem(): Promise<Listas> {
  const { data } = await supabase.from("listas").select("dados").eq("id", 1).maybeSingle();
  return comPadroes({ ...listasPadrao, ...((data?.dados as Partial<Listas>) ?? {}) });
}
export async function gravarListas(l: Listas) {
  const { error } = await supabase.from("listas").upsert({ id: 1, dados: l as never });
  if (error) throw error;
}

/**
 * Catálogo auxiliar (linha 2 de `listas`): endereços estruturados e vínculos
 * logo → emitente. Usa o mesmo JSONB, sem alterar o schema.
 */
export async function carregarCatalogoNuvem(): Promise<CatalogoDados> {
  const { data, error } = await supabase.from("listas").select("dados").eq("id", 2).maybeSingle();
  if (error) throw error;
  const bruto = (data?.dados as Partial<CatalogoDados> | null) ?? {};
  return {
    enderecos: Array.isArray(bruto.enderecos) ? bruto.enderecos : [],
    emitentes: bruto.emitentes && typeof bruto.emitentes === "object" && !Array.isArray(bruto.emitentes)
      ? bruto.emitentes
      : {},
  };
}

export async function gravarCatalogoNuvem(catalogo: CatalogoDados) {
  const { error } = await supabase.from("listas").upsert({ id: 2, dados: catalogo as never });
  if (error) throw error;
}

/**
 * Unifica grafias iguais/parecidas de motoristas e locais em registros e listas.
 * Só grava o que mudou; nada é apagado. Seguro para executar a cada carregamento.
 */
export async function unificarNomesNuvem() {
  const [viagens, listas] = await Promise.all([carregarViagens(), carregarListasNuvem()]);
  const resultado = aplicarUnificacao(viagens, listas);
  if (!resultado.alteradas.length && !resultado.listasAlteradas) {
    return { viagens: 0, listas: false };
  }
  await Promise.all(resultado.alteradas.map((v) => gravarViagem(v)));
  if (resultado.listasAlteradas) await gravarListas(resultado.listas);
  return { viagens: resultado.alteradas.length, listas: resultado.listasAlteradas };
}
export async function meuPapel(): Promise<"admin" | "membro" | null> {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const { data: sessao } = await supabase.auth.getSession();
    const id = sessao.session?.user.id;
    if (id) {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", id);
      if (!error) {
        const r = (data ?? []).map((x) => String(x.role).trim().toLowerCase());
        if (r.includes("admin")) return "admin";
        if (r.includes("membro") || r.includes("member")) return "membro";
        if (tentativa === 2) return "membro";
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  return null;
}

/** Certificados na nuvem (linha 3 de `listas`): histórico e sequência. */
export async function carregarCertificadosNuvem(): Promise<{ registros: unknown[]; sequencia: number }> {
  const { data, error } = await supabase.from("listas").select("dados").eq("id", 3).maybeSingle();
  if (error) throw error;
  const bruto = (data?.dados as { registros?: unknown[]; sequencia?: number } | null) ?? {};
  return {
    registros: Array.isArray(bruto.registros) ? bruto.registros : [],
    sequencia: Number(bruto.sequencia) || 0,
  };
}

export async function gravarCertificadosNuvem(registros: unknown[], sequencia: number) {
  const { error } = await supabase
    .from("listas")
    .upsert({ id: 3, dados: { registros, sequencia, atualizadoEm: new Date().toISOString() } as never });
  if (error) throw error;
}

/** Backup diário na nuvem (linha 4 de `listas`). */
export async function carregarBackupNuvem(): Promise<{ atualizadoEm?: string } | null> {
  const { data } = await supabase.from("listas").select("dados").eq("id", 4).maybeSingle();
  return (data?.dados as { atualizadoEm?: string } | null) ?? null;
}

export async function gravarBackupNuvem(conteudo: Record<string, unknown>) {
  const { error } = await supabase
    .from("listas")
    .upsert({ id: 4, dados: { ...conteudo, atualizadoEm: new Date().toISOString() } as never });
  if (error) throw error;
}

/** Diretório na nuvem (linha 5 de `listas`): motoristas, cartões, PIX e fornecedores. */
export async function carregarDiretorioNuvem(): Promise<unknown | null> {
  const { data, error } = await supabase.from("listas").select("dados").eq("id", 5).maybeSingle();
  if (error) throw error;
  return data?.dados ?? null;
}

export async function gravarDiretorioNuvem(dados: unknown) {
  const { error } = await supabase.from("listas").upsert({ id: 5, dados: dados as never });
  if (error) throw error;
}
