import { describe, it, expect } from "vitest";
import { pesoPorProduto, pesquisarNotas, pesoNotasPesquisa, atualizarViagens, pesoPorDia, pesoPorCaminhao, diferenca, pesoLiquido, pesoViagem, pesoPorMes, type Viagem } from "./viagens";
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

describe("pesquisa, edição e produtos", () => {
  it("pesquisa qualquer nota, inclusive em viagem aberta e cancelada", () => {
    const aberta = { ...v("aberta", "2026-11-21", "AAA-1", [50]), nfs: [{ nf: "NF-999", qtde: 1, peso: 50, cliente: "", local: "", tipo: "CANCELADA", conferida: false }] };
    expect(pesquisarNotas([aberta], "nf-999", "", "")).toHaveLength(1);
    expect(pesquisarNotas([aberta], "outra", "", "")).toHaveLength(0);
  });
  it("seleciona somente o número exato da nota fiscal", () => {
    const viagem = v("exata", "2026-11-03", "AAA-1", [10, 20]);
    viagem.nfs[0]!.nf = "NF-12";
    viagem.nfs[1]!.nf = "NF-312";
    expect(pesquisarNotas([viagem], " nf-12 ", "", "")).toHaveLength(1);
    expect(pesquisarNotas([viagem], "NF-1", "", "")).toHaveLength(0);
  });
  it("filtra por veículo e motorista ignorando caixa e espaços extras", () => {
    const viagem = { ...v("motorista", "2026-11-04", " aaa-1 ", [25]), motorista: "  João   Silva  " };
    expect(pesquisarNotas([viagem], "", "", "AAA-1", " joão silva ")).toHaveLength(1);
    expect(pesquisarNotas([viagem], "", "", "BBB-2", "João Silva")).toHaveLength(0);
    expect(pesquisarNotas([viagem], "", "", "AAA-1", "Maria")).toHaveLength(0);
  });
  it("pesquisa por data e veículo também encontra viagens abertas", () => {
    expect(pesquisarNotas(vs, "", "2026-11-02", "AAA-1")).toHaveLength(1);
    expect(pesquisarNotas(vs, "", "2026-11-02", "BBB-2")).toHaveLength(0);
  });
  it("total da pesquisa só soma notas válidas de viagens concluídas", () => {
    const fechada = { ...v("fechada", "2026-11-21", "AAA", [100]), viagem: true };
    const cancelada = { ...fechada, id: "cancelada", nfs: fechada.nfs.map((n) => ({ ...n, tipo: "CANCELADA" })) };
    expect(pesoNotasPesquisa(pesquisarNotas([...vs, fechada, cancelada], "", "", ""))).toBe(100);
  });
  it("soma peso das notas e saída por produto sem misturar produtos", () => {
    const a = { ...v("a", "2026-11-21", "AAA", [100]), viagem: true, produto: "perfil", saida: 150 };
    expect(pesoPorProduto([a, { ...a, id: "b", produto: " PERFIL ", saida: 200 }, { ...a, id: "c", produto: "SUCATA" }])).toEqual([
      { produto: "PERFIL", peso: 200, saida: 350, viagens: 2, nfs: 2 },
      { produto: "SUCATA", peso: 100, saida: 150, viagens: 1, nfs: 1 },
    ]);
  });
  it("produtos excluem viagens abertas e notas reagendadas, canceladas e devolução", () => {
    const a = { ...v("a", "2026-11-21", "AAA", [100]), viagem: true, produto: "PERFIL" };
    const excluidas = ["REAGENDADA", "CANCELADA", "DEVOLUÇÃO"].map((tipo) => ({ ...a, id: tipo, nfs: a.nfs.map((n) => ({ ...n, tipo })) }));
    expect(pesoPorProduto([a, { ...a, id: "aberta", viagem: false }, ...excluidas])[0]).toMatchObject({ peso: 100, viagens: 4, nfs: 1 });
  });
  it("edição substitui a viagem sem duplicar e preserva os anexos", () => {
    const atualizada = { ...v("1", "2026-11-01", "AAA-1", [500]), fotosCarga: ["foto.jpg"], romaneio: ["romaneio.pdf"], nfAcompanhar: "999", viagem: true };
    const resultado = atualizarViagens(vs, atualizada);
    expect(resultado).toHaveLength(3);
    expect(resultado.find((x) => x.id === "1")).toEqual(atualizada);
  });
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
