import { describe, expect, it } from "vitest";
import {
  dataBR, digitoFinal, finaisPorData, isoLocal, placasEmRodizio,
  proximoDiaComRodizio,
} from "./rodizio";

describe("rodízio de São Paulo", () => {
  it("extrai o último dígito dos formatos antigo e Mercosul", () => {
    expect(digitoFinal("ABC-1234")).toBe(4);
    expect(digitoFinal("BYY3J82")).toBe(2);
    expect(digitoFinal("BYD-314146")).toBe(6);
    expect(digitoFinal("ABC1D2X")).toBe(2);
    expect(digitoFinal("SEM NUMERO")).toBeNull();
  });

  it("segue a tabela oficial da CET por dia da semana", () => {
    expect(finaisPorData("2026-11-30")).toEqual([1, 2]); // segunda
    expect(finaisPorData("2026-12-01")).toEqual([3, 4]); // terça
    expect(finaisPorData("2026-12-02")).toEqual([5, 6]); // quarta
    expect(finaisPorData("2026-12-03")).toEqual([7, 8]); // quinta
    expect(finaisPorData("2026-12-04")).toEqual([9, 0]); // sexta
    expect(finaisPorData("2026-11-29")).toEqual([]); // domingo
    expect(finaisPorData("2026-11-28")).toEqual([]); // sábado
  });

  it("lista somente as placas da frota em dia de rodízio", () => {
    const frota = ["BYY3J82", "DIP5A99", "GDY5H31", "TKE4H18"];
    expect(placasEmRodizio(frota, "2026-11-30")).toEqual(["BYY3J82", "GDY5H31"]); // finais 1 e 2
    expect(placasEmRodizio(frota, "2026-12-04")).toEqual(["DIP5A99"]); // finais 9 e 0
    expect(placasEmRodizio(frota, "2026-11-29")).toEqual([]);
  });

  it("informa a próxima segunda após um fim de semana", () => {
    expect(proximoDiaComRodizio("2026-11-29")).toBe("2026-11-30");
    expect(dataBR(proximoDiaComRodizio("2026-11-29"))).toBe("30/11/2026");
    expect(isoLocal(new Date(2026, 10, 29, 23, 30))).toBe("2026-11-29");
  });
});
