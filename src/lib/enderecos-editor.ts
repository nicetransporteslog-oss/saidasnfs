import { novoIdEndereco, type EnderecoEntrega } from "./enderecos";

/** Campos editáveis do cadastro completo de um endereço de entrega. */
export type EditorEndereco = {
  id: string;
  local: string;
  fantasia: string;
  endereco: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  telefone: string;
};

export const editorEnderecoVazio = (): EditorEndereco => ({
  id: "",
  local: "",
  fantasia: "",
  endereco: "",
  bairro: "",
  cidade: "",
  uf: "",
  cep: "",
  telefone: "",
});

export const editorEnderecoDe = (endereco: EnderecoEntrega): EditorEndereco => ({
  id: endereco.id,
  local: endereco.local,
  fantasia: endereco.fantasia ?? "",
  endereco: endereco.endereco,
  bairro: endereco.bairro ?? "",
  cidade: endereco.cidade,
  uf: endereco.uf,
  cep: endereco.cep ?? "",
  telefone: endereco.telefone ?? "",
});

const limpar = (valor: string) => valor.trim().replace(/\s+/g, " ");

/**
 * Monta o registro final do editor. Ao editar, preserva placa, cliente e data
 * de importação originais; ao criar, usa os valores digitados.
 */
export function enderecoDoEditor(editor: EditorEndereco, base?: EnderecoEntrega): EnderecoEntrega {
  const local = limpar(editor.local).toLocaleUpperCase("pt-BR");
  return {
    id: editor.id || novoIdEndereco(),
    placa: base?.placa ?? "",
    local,
    ...(limpar(editor.fantasia) ? { fantasia: limpar(editor.fantasia) } : {}),
    endereco: limpar(editor.endereco),
    bairro: limpar(editor.bairro).toLocaleUpperCase("pt-BR"),
    cidade: limpar(editor.cidade).toLocaleUpperCase("pt-BR"),
    uf: editor.uf.trim().toLocaleUpperCase("pt-BR").slice(0, 2),
    cep: editor.cep.replace(/\D/g, ""),
    telefone: limpar(editor.telefone),
    cliente: base?.cliente || local,
    origem: base?.origem ?? "manual",
    importadoEm: base?.importadoEm || new Date().toISOString(),
  };
}
