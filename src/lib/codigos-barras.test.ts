import { beforeEach, describe, expect, it } from "vitest";
import { adicionarCodigo, carregarCodigos, removerCodigo, salvarCodigos } from "./codigos-barras";
import type { CodigoBarras } from "./viagens";

const item = (codigo: string, id = "1"): CodigoBarras => ({
  id,
  codigo,
  imagem: "data:image/jpeg;base64,YWJj",
  criadoEm: "2026-01-01T00:00:00.000Z",
});

describe("biblioteca local de códigos de barras", () => {
  beforeEach(() => localStorage.clear());

  it("normaliza a chave e não duplica códigos já salvos", () => {
    const lista = adicionarCodigo([], item("3524 0821 1234"));
    expect(lista[0]?.codigo).toBe("352408211234");
    const atualizada = adicionarCodigo(lista, item("35-24-08-21-12-34", "2"));
    expect(atualizada).toHaveLength(1);
    expect(atualizada[0]?.id).toBe("2");
  });

  it("persiste e remove códigos sem perder os demais", () => {
    const lista = adicionarCodigo(adicionarCodigo([], item("111", "a")), item("222", "b"));
    salvarCodigos(lista);
    expect(carregarCodigos().map((c) => c.codigo)).toEqual(["222", "111"]);
    expect(removerCodigo(carregarCodigos(), "b").map((c) => c.codigo)).toEqual(["111"]);
  });

  it("ignora registros inválidos vindos do armazenamento", () => {
    localStorage.setItem("nc-codigos-barras-v1", JSON.stringify([{ id: "x", codigo: "123", imagem: "javascript:alert(1)" }]));
    expect(carregarCodigos()).toEqual([]);
  });
});
