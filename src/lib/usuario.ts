/** Login por nome de usuário: por baixo, cada usuário vira um e-mail interno fixo. */
export const DOMINIO = "saidas.local";
export const normalizarUsuario = (u: string) => u.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9._-]/g, "");
export const usuarioParaEmail = (u: string) => (u.includes("@") ? u.trim().toLowerCase() : `${normalizarUsuario(u)}@${DOMINIO}`);
export const emailParaUsuario = (e: string) => (e.endsWith(`@${DOMINIO}`) ? e.slice(0, -DOMINIO.length - 1) : e);
export const SENHA_MIN = 6;
