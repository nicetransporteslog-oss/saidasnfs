import type { EmitenteCertificado } from "./certificados";
import type { EnderecoEntrega } from "./enderecos";

/**
 * Catálogo compartilhado que acompanha a tabela `listas` (linha 2):
 * endereços estruturados dos locais de entrega e vínculos logo → emitente
 * aprendidos nos certificados. Nenhuma coluna do banco é alterada.
 */
export type CatalogoDados = {
  enderecos: EnderecoEntrega[];
  emitentes: Record<string, EmitenteCertificado>;
};

export const catalogoVazio = (): CatalogoDados => ({ enderecos: [], emitentes: {} });

/** Junta catálogos sem duplicar endereço (mesmo local + mesma rua) e sem perder vínculos. */
export function unirCatalogos(base: CatalogoDados, extra: CatalogoDados): CatalogoDados {
  const chaves = new Set(base.enderecos.map((e) => [e.local, e.endereco, e.cidade, e.uf].join("|")));
  const enderecos = [...base.enderecos];
  for (const endereco of extra.enderecos) {
    const chave = [endereco.local, endereco.endereco, endereco.cidade, endereco.uf].join("|");
    if (chaves.has(chave)) continue;
    chaves.add(chave);
    enderecos.push(endereco);
  }
  return { enderecos, emitentes: { ...extra.emitentes, ...base.emitentes } };
}
