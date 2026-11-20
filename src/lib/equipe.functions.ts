import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Papel = "admin" | "membro";

async function contarAdmins() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count } = await supabaseAdmin.from("user_roles").select("id", { count: "exact", head: true }).eq("role", "admin");
  return count ?? 0;
}

/** Público: diz se ainda falta criar o primeiro administrador. */
export const precisaPrimeiroAdmin = createServerFn({ method: "GET" }).handler(async () => ({ precisa: (await contarAdmins()) === 0 }));

/** Público, mas só funciona enquanto não existe nenhum administrador. */
export const criarPrimeiroAdmin = createServerFn({ method: "POST" })
  .inputValidator((d: { email: string; senha: string }) => {
    if (!d.email.includes("@") || d.senha.length < 8) throw new Error("E-mail inválido ou senha com menos de 8 caracteres");
    return d;
  })
  .handler(async ({ data }) => {
    if ((await contarAdmins()) > 0) throw new Error("O administrador já foi criado");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email: data.email.trim(), password: data.senha, email_confirm: true });
    if (error || !u.user) throw new Error(error?.message ?? "Falha ao criar");
    await supabaseAdmin.from("user_roles").insert({ user_id: u.user.id, role: "admin" });
    return { ok: true };
  });

const exigirAdmin = requireSupabaseAuth;
async function checarAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (!data) throw new Error("Só administradores podem fazer isso");
}

export const listarEquipe = createServerFn({ method: "GET" }).middleware([exigirAdmin]).handler(async ({ context }) => {
  await checarAdmin(context);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: us } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  const { data: papeis } = await supabaseAdmin.from("user_roles").select("user_id, role");
  return (us?.users ?? []).map((u) => {
    const r = (papeis ?? []).filter((p) => p.user_id === u.id).map((p) => p.role);
    return { id: u.id, email: u.email ?? "", papel: (r.includes("admin") ? "admin" : r.includes("membro") ? "membro" : "sem acesso") as Papel | "sem acesso", ultimoAcesso: u.last_sign_in_at ?? null, eu: u.id === context.userId };
  }).sort((a, b) => a.email.localeCompare(b.email));
});

export const adicionarPessoa = createServerFn({ method: "POST" }).middleware([exigirAdmin])
  .inputValidator((d: { email: string; senha: string; papel: Papel }) => {
    if (!d.email.includes("@")) throw new Error("E-mail inválido");
    if (d.senha.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres");
    if (d.papel !== "admin" && d.papel !== "membro") throw new Error("Papel inválido");
    return d;
  })
  .handler(async ({ data, context }) => {
    await checarAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email: data.email.trim(), password: data.senha, email_confirm: true });
    if (error?.message.toLowerCase().includes("weak")) throw new Error("Senha muito fácil de adivinhar. Escolha outra.");
    if (error || !u.user) throw new Error(error?.message.includes("already") ? "Esse e-mail já está cadastrado" : error?.message ?? "Falha ao adicionar");
    await supabaseAdmin.from("user_roles").insert({ user_id: u.user.id, role: data.papel });
    return { ok: true };
  });

export const mudarPapel = createServerFn({ method: "POST" }).middleware([exigirAdmin])
  .inputValidator((d: { id: string; papel: Papel | "sem acesso" }) => d)
  .handler(async ({ data, context }) => {
    await checarAdmin(context);
    if (data.id === context.userId) throw new Error("Você não pode mudar o seu próprio acesso");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.id);
    if (data.papel !== "sem acesso") await supabaseAdmin.from("user_roles").insert({ user_id: data.id, role: data.papel });
    return { ok: true };
  });

export const removerPessoa = createServerFn({ method: "POST" }).middleware([exigirAdmin])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await checarAdmin(context);
    if (data.id === context.userId) throw new Error("Você não pode remover a si mesmo");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
