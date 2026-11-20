import { describe, it, expect } from "vitest";
import { pesoPorDia, pesoPorCaminhao, diferenca, pesoLiquido, pesoViagem, pesoPorMes, type Viagem } from "./viagens";
const v = (id: string, data: string, veiculo: string, pesos: number[]): Viagem => ({ id, data, veiculo, produto: "", motorista: "", ajudante: "", paletes: 0, perfil: "", entrada: 0, saida: 0, celular: false, cartao: false, rastreado: false, viagem: false, nfAcompanhar: "", nfs: pesos.map((p, i) => ({ nf: String(i), qtde: 1, peso: p, cliente: "", local: "", tipo: "ENTREGA 1", conferida: false })) });
const vs = [v("1", "2026-11-01", "AAA-1", [100, 50]), v("2", "2026-11-01", "bbb-2", [30]), v("3", "2026-11-02", "aaa-1", [20])];
describe("pesos", () => {
  it("soma peso das NFs por dia", () => { expect(pesoPorDia(vs)[0]).toMatchObject({ data: "2026-11-01", peso: 180, nfs: 3 }); });
  it("soma peso por caminhão", () => { expect(pesoPorCaminhao(vs)[0]).toMatchObject({ veiculo: "AAA-1", peso: 170, viagens: 2 }); });
  it("diferença = saída − peso NFs − entrada", () => { expect(diferenca(8000, 14000, 5800)).toBe(200); });
  it("reagendada, cancelada e devolução não contam no peso", () => { const c = v("8", "2026-11-03", "x", [100, 50, 30, 20]); c.nfs[1]!.tipo = "REAGENDADA"; c.nfs[2]!.tipo = "CANCELADA"; c.nfs[3]!.tipo = "DEVOLUÇÃO"; expect(pesoViagem(c)).toBe(100); });
  it("painel por mês soma só o que for passado", () => { expect(pesoPorMes(vs)[0]).toMatchObject({ mes: "2026-11", peso: 200, viagens: 3 }); });
  it("peso líquido = peso saída − peso entrada, sem descontar paletes", () => { expect(pesoLiquido({ entrada: 8000, saida: 14000 })).toBe(6000); });
  it("peso líquido ignora a quantidade de paletes", () => { const c = { ...v("9", "2026-11-03", "ccc-3", [10]), entrada: 8000, saida: 14000, paletes: 40 }; expect(pesoLiquido(c)).toBe(6000); });
  it("conta veículos distintos por dia", () => { expect(pesoPorDia(vs)[0]!.veiculos).toBe(2); });
});

import { normalizarLista as _nl, pesoPorDia as _pd } from "./viagens";
describe("listas e resumo", () => {
  it("listas ficam em caixa alta e sem repetidos", () => {
    expect(_nl(["jorge", "JORGE ", "luan"])).toEqual(["JORGE", "LUAN"]);
  });
  it("resumo por dia soma a saída", () => {
    const v = { id: "a", data: "2026-11-01", produto: "", veiculo: "A", motorista: "", ajudante: "", paletes: 0, perfil: "", entrada: 100, saida: 1000, celular: false, cartao: false, rastreado: false, viagem: true, nfAcompanhar: "", nfs: [] };
    expect(_pd([v, { ...v, id: "b", saida: 500 }])[0]?.saida).toBe(1500);
  });
});
