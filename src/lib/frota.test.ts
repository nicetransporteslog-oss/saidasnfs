import { describe, expect, it } from "vitest";
import { COR_NEUTRA, FROTA, chavePlaca, corPlaca, dadosPlaca, normalizarPlaca } from "./frota";

describe("frota e cores fixas", () => {
  it("normaliza espaços, caixa e hífens na comparação", () => {
    expect(normalizarPlaca("  suu-0i44 ")).toBe("SUU0I44");
    expect(normalizarPlaca("FYQ-1G19")).toBe("FYQ1G19");
    expect(corPlaca("SUU-0I44")).toBe(corPlaca("SUU0I44"));
    expect(corPlaca("fyq 1g19")).toBe(corPlaca("FYQ-1G19"));
  });

  it("aplica a cor exata das 15 placas", () => {
    expect(FROTA).toHaveLength(15);
    expect(FROTA.map((p) => p.cor)).toEqual([
      "#1D4ED8",
      "#059669",
      "#7C3AED",
      "#0D9488",
      "#DB2777",
      "#65A30D",
      "#EA580C",
      "#0284C7",
      "#C026D3",
      "#D97706",
      "#0F766E",
      "#DC2626",
      "#3730A3",
      "#9D174D",
      "#15803D",
    ]);
    expect(corPlaca("SUU-0I44")).toBe("#EA580C");
    expect(corPlaca("FYQ-1G19")).toBe("#3730A3");
    expect(corPlaca("SWF5E05")).toBe("#15803D");
  });

  it("unifica a grafia canônica do app com a placa da frota", () => {
    expect(chavePlaca("SUU-0144")).toBe("SUU0I44");
    expect(corPlaca("SUU-0144")).toBe("#EA580C");
    expect(dadosPlaca("suu 0144").placa).toBe("SUU-0I44");
  });

  it("usa cor neutra para placas de fora da frota", () => {
    expect(corPlaca("XYZ-1A23")).toBe(COR_NEUTRA);
    expect(dadosPlaca("").placa).toBe("SEM PLACA");
  });
});
