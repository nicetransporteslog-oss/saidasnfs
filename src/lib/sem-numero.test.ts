import { describe, expect, it } from "vitest";
import { semNumeroNF } from "./viagens";

describe("nota sem número de NF", () => {
  it("detecta número vazio ou só espaços", () => {
    expect(semNumeroNF({ nf: "" })).toBe(true);
    expect(semNumeroNF({ nf: "   " })).toBe(true);
  });

  it("não destaca nota com número", () => {
    expect(semNumeroNF({ nf: "915" })).toBe(false);
  });
});
