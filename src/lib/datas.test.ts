import { describe, expect, it } from "vitest";
import { aplicarMascaraData, brParaISO, isoParaBR } from "./datas";

describe("datas em formato brasileiro", () => {
  it("converte ISO para dd/mm/aaaa", () => {
    expect(isoParaBR("2026-11-19")).toBe("19/11/2026");
  });

  it("aplica a máscara durante a digitação", () => {
    expect(aplicarMascaraData("1")).toBe("1");
    expect(aplicarMascaraData("19")).toBe("19");
    expect(aplicarMascaraData("1911")).toBe("19/11");
    expect(aplicarMascaraData("19112026")).toBe("19/11/2026");
  });

  it("aceita ISO colado e converte para ISO ao completar", () => {
    expect(aplicarMascaraData("2026-11-19")).toBe("19/11/2026");
    expect(brParaISO("19/11/2026")).toBe("2026-11-19");
  });

  it("rejeita datas incompletas ou inválidas", () => {
    expect(brParaISO("19/11/20")).toBe("");
    expect(brParaISO("31/02/2026")).toBe("");
  });
});
