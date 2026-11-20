import { describe, expect, it } from "vitest";
import { usuarioParaEmail, emailParaUsuario } from "./usuario";
describe("login por usuário", () => {
  it("usuário simples vira e-mail interno e volta", () => {
    expect(usuarioParaEmail(" João ")).toBe("joao@saidas.local");
    expect(emailParaUsuario("joao@saidas.local")).toBe("joao");
  });
});
