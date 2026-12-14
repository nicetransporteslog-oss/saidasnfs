import { describe, expect, it } from "vitest";
import { editorEnderecoDe, enderecoDoEditor } from "./enderecos-editor";
import type { EnderecoEntrega } from "./enderecos";

const base: EnderecoEntrega = {
  id: "end-1",
  placa: "BYY-3J82",
  local: "HERA METAIS",
  fantasia: "HERA",
  endereco: "RUA A, 100",
  bairro: "CENTRO",
  cidade: "SAO PAULO",
  uf: "SP",
  cep: "01001000",
  telefone: "11 99999-0000",
  cliente: "HERA METAIS LTDA",
  origem: "planilha",
  importadoEm: "2026-01-01T00:00:00.000Z",
};

describe("editor de endereço", () => {
  it("abre com os campos atuais e preserva placa, cliente, origem e importação ao salvar", () => {
    const editor = editorEnderecoDe(base);
    const registro = enderecoDoEditor({ ...editor, endereco: "  RUA NOVA,  200 " }, base);
    expect(registro).toMatchObject({
      id: "end-1",
      placa: "BYY-3J82",
      local: "HERA METAIS",
      endereco: "RUA NOVA, 200",
      cliente: "HERA METAIS LTDA",
      origem: "planilha",
      importadoEm: "2026-01-01T00:00:00.000Z",
    });
  });

  it("cria um registro manual com nome em caixa alta e UF com duas letras", () => {
    const registro = enderecoDoEditor({
      id: "",
      local: " novo local ",
      fantasia: " Fantasia ",
      endereco: "Rua B, 20",
      bairro: "bairro novo",
      cidade: "aru já",
      uf: "sp",
      cep: "12345-678",
      telefone: "(11) 98888-7777",
    });
    expect(registro.id).not.toBe("");
    expect(registro).toMatchObject({
      placa: "",
      local: "NOVO LOCAL",
      fantasia: "Fantasia",
      endereco: "Rua B, 20",
      bairro: "BAIRRO NOVO",
      cidade: "ARU JÁ",
      uf: "SP",
      cep: "12345678",
      telefone: "(11) 98888-7777",
      cliente: "NOVO LOCAL",
      origem: "manual",
    });
  });
});
