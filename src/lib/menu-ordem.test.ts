import { describe, expect, it } from "vitest";
import { moverAba, normalizarOrdemMenu, ORDEM_MENU } from "./menu-ordem";

describe("ordem do menu", () => {
  it("move Cadastro para a posição de Painel sem perder abas", () => {
    expect(moverAba(ORDEM_MENU, "novo", "dash")).toEqual([
      "novo",
      "dash",
      "kanban",
      "prog",
      "notas",
      "perguntas",
      "lista",
      "certificados",
      "listas",
      "diretorio",
      "enderecos",
      "roteirizacao",
      "logs",
    ]);
  });
  it("restaura abas ausentes e remove duplicadas ou desconhecidas", () => {
    expect(normalizarOrdemMenu(["logs", "logs", "inexistente"])).toEqual([
      "logs",
      "dash",
      "kanban",
      "prog",
      "notas",
      "novo",
      "perguntas",
      "lista",
      "certificados",
      "listas",
      "diretorio",
      "enderecos",
      "roteirizacao",
    ]);
  });
  it("ignora destino fora do menu", () => {
    expect(moverAba(ORDEM_MENU, "dash", "inexistente")).toEqual(ORDEM_MENU);
  });
});
