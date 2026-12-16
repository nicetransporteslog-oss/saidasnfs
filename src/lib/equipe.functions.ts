import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { usuarioParaEmail, emailParaUsuario, normalizarUsuario, SENHA_MIN } from "./usuario";

type Papel = "admin" | "membro";

function urlSupabase() {
  return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL;
}
function chavePublica() {
  return process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
}

async function exigirAdmin() {
  const url = urlSupabase(); const pub = chavePublica();
  if (!url || !pub) throw new Error("Configuração do servidor incompleta na Vercel (variáveis do Supabase).");
  const autorizacao = getRequest()?.headers.get("authorization") ?? "";
  const token = autorizacao.startsWith("Bearer ") ? autorizacao.slice(7).trim() : "";
  if (!token) throw new Error("Sessão não encontrada. Saia e entre de novo.");
  const supabase = createClient(url, pub, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: usuario } = await supabase.auth.getUser(token);
  const userId = usuario?.user?.id;
  if (!userId) throw new Error("Sessão inválida ou expirada. Saia e entre de novo.");
  const { data: papeis } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (!(papeis ?? []).some((x: any) => x.role === "admin")) throw new Error("Só administradores podem fazer isso");
  return { userId };
}

function clienteAdmin() {
  const url = urlSupabase();
  const servico = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !servico) throw new Error("Falta a chave de serviço do Supabase na Vercel (SUPABASE_SERVICE_ROLE_KEY). Depois de salvar e fazer um novo deploy, abra a Equipe de novo.");
  const fetchServico: typeof fetch = (input, init) => {
    const headers = new Headers(init?.headers);
    if (headers.get("Authorization") === `Bearer ${servico}`) headers.delete("Authorization");
    headers.set("apikey", servico);
    return fetch(input, { ...init, headers });
  };
  return createClient(url, servico, { global: { fetch: fetchServico }, auth: { persistSession: false, autoRefreshToken: false } });
}

export const listarEquipe = createServerFn({ method: "GET" }).handler(async () => {
  const context = await exigirAdmin();
  const supabaseAdmin = clienteAdmin();
  const { data: us } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  const { data: papeis } = await supabaseAdmin.from("user_roles").select("user_id, role");
  return (us?.users ?? []).map((u) => {
    const r = (papeis ?? []).filter((p) => p.user_id === u.id).map((p) => p.role);
    return { id: u.id, email: emailParaUsuario(u.email ?? ""), papel: (r.includes("admin") ? "admin" : r.includes("membro") ? "membro" : "sem acesso") as Papel | "sem acesso", ultimoAcesso: u.last_sign_in_at ?? null, eu: u.id === context.userId };
  }).sort((a, b) => a.email.localeCompare(b.email));
});

export const adicionarPessoa = createServerFn({ method: "POST" })  .inputValidator((d: { email: string; senha: string; papel: Papel }) => {
    if (!normalizarUsuario(d.email)) throw new Error("Usuário inválido");
    if (d.senha.length < SENHA_MIN) throw new Error(`A senha precisa ter pelo menos ${SENHA_MIN} caracteres`);
    if (d.papel !== "admin" && d.papel !== "membro") throw new Error("Papel inválido");
    return d;
  })
  .handler(async ({ data }) => {
    await exigirAdmin();
    const supabaseAdmin = clienteAdmin();
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email: usuarioParaEmail(data.email), password: data.senha, email_confirm: true });
    if (error?.message.toLowerCase().includes("weak")) throw new Error("Senha muito fácil de adivinhar. Escolha outra.");
    if (error || !u.user) throw new Error(error?.message.includes("already") ? "Esse usuário já existe" : error?.message ?? "Falha ao adicionar");
    await supabaseAdmin.from("user_roles").insert({ user_id: u.user.id, role: data.papel });
    return { ok: true };
  });

export const mudarPapel = createServerFn({ method: "POST" })  .inputValidator((d: { id: string; papel: Papel | "sem acesso" }) => d)
  .handler(async ({ data }) => {
    const context = await exigirAdmin();
    if (data.id === context.userId) throw new Error("Você não pode mudar o seu próprio acesso");
    const supabaseAdmin = clienteAdmin();
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.id);
    if (data.papel !== "sem acesso") await supabaseAdmin.from("user_roles").insert({ user_id: data.id, role: data.papel });
    return { ok: true };
  });

export const removerPessoa = createServerFn({ method: "POST" })  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data }) => {
    const context = await exigirAdmin();
    if (data.id === context.userId) throw new Error("Você não pode remover a si mesmo");
    const supabaseAdmin = clienteAdmin();
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
