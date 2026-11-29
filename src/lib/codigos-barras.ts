/** Biblioteca local de códigos lidos, independente das viagens salvas. */
import { soDigitos } from "./danfe";
import type { CodigoBarras } from "./viagens";

const CHAVE = "nc-codigos-barras-v1";
const LIMITE = 120;

const valido = (item: unknown): item is CodigoBarras => {
  if (!item || typeof item !== "object") return false;
  const x = item as Record<string, unknown>;
  return typeof x["id"] === "string" && typeof x["codigo"] === "string" && typeof x["imagem"] === "string" && x["imagem"].startsWith("data:image/");
};

export function carregarCodigos(): CodigoBarras[] {
  try {
    const dados = JSON.parse(localStorage.getItem(CHAVE) ?? "[]") as unknown;
    return Array.isArray(dados) ? dados.filter(valido).slice(0, LIMITE) : [];
  } catch {
    return [];
  }
}

export function salvarCodigos(lista: CodigoBarras[]): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista.filter(valido).slice(0, LIMITE)));
  } catch {
    /* sem espaço ou armazenamento indisponível */
  }
}

/** Adiciona sem repetir o mesmo código e devolve a lista atualizada. */
export function adicionarCodigo(lista: CodigoBarras[], novo: CodigoBarras): CodigoBarras[] {
  const codigo = soDigitos(novo.codigo) || novo.codigo.trim();
  if (!codigo) return lista;
  const outros = lista.filter((item) => soDigitos(item.codigo) !== codigo);
  return [{ ...novo, codigo, criadoEm: novo.criadoEm || new Date().toISOString() }, ...outros].slice(0, LIMITE);
}

export function atualizarCodigo(lista: CodigoBarras[], id: string, patch: Partial<CodigoBarras>): CodigoBarras[] {
  return lista.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

export function removerCodigo(lista: CodigoBarras[], id: string): CodigoBarras[] {
  return lista.filter((item) => item.id !== id);
}
