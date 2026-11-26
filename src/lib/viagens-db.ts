import { supabase } from "@/integrations/supabase/client";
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
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", u.user.id);
  const r = (data ?? []).map((x) => x.role);
  return r.includes("admin") ? "admin" : r.includes("membro") ? "membro" : null;
}
