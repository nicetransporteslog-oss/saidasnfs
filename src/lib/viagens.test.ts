import { describe, it, expect } from "vitest";
import { pesoPorProduto, pesquisarNotas, pesoNotasPesquisa, atualizarViagens, pesoPorDia, pesoPorCaminhao, diferenca, pesoLiquido, pesoViagem, pesoPorMes, conferirNota, encontrarNotasPorNumero, type Viagem } from "./viagens";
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
  it("pesquisa por data e veículo também encontra viagens abertas", () => {
    expect(pesquisarNotas(vs, "", "2026-11-02", "aaa")).toHaveLength(1);
    expect(pesquisarNotas(vs, "", "2026-11-02", "bbb")).toHaveLength(0);
  });
  it("total da pesquisa soma notas válidas de todas as viagens visíveis", () => {
    const fechada = { ...v("fechada", "2026-11-21", "AAA", [100]), viagem: true };
    const cancelada = { ...fechada, id: "cancelada", nfs: fechada.nfs.map((n) => ({ ...n, tipo: "CANCELADA" })) };
    expect(pesoNotasPesquisa(pesquisarNotas([...vs, fechada, cancelada], "", "", ""))).toBe(300);
  });
  it("soma peso das notas e saída por produto sem misturar produtos", () => {
    const a = { ...v("a", "2026-11-21", "AAA", [100]), viagem: true, produto: "perfil", saida: 150 };
    expect(pesoPorProduto([a, { ...a, id: "b", produto: " PERFIL ", saida: 200 }, { ...a, id: "c", produto: "SUCATA" }])).toEqual([
      { produto: "PERFIL", peso: 200, saida: 350, viagens: 2, nfs: 2 },
      { produto: "SUCATA", peso: 100, saida: 150, viagens: 1, nfs: 1 },
    ]);
  });
  it("produtos incluem viagens abertas, mas não somam notas reagendadas, canceladas e devolução", () => {
    const a = { ...v("a", "2026-11-21", "AAA", [100]), viagem: true, produto: "PERFIL" };
    const excluidas = ["REAGENDADA", "CANCELADA", "DEVOLUÇÃO"].map((tipo) => ({ ...a, id: tipo, nfs: a.nfs.map((n) => ({ ...n, tipo })) }));
    expect(pesoPorProduto([a, { ...a, id: "aberta", viagem: false }, ...excluidas])[0]).toMatchObject({ peso: 200, viagens: 5, nfs: 2 });
  });
  it("edição substitui a viagem sem duplicar e preserva os anexos", () => {
    const atualizada = { ...v("1", "2026-11-01", "AAA-1", [500]), fotosCarga: ["foto.jpg"], romaneio: ["romaneio.pdf"], nfAcompanhar: "999", viagem: true };
    const resultado = atualizarViagens(vs, atualizada);
    expect(resultado).toHaveLength(3);
    expect(resultado.find((x) => x.id === "1")).toEqual(atualizada);
  });
});

describe("conferência pelo número lido", () => {
  const comDocumentos = (): Viagem[] => {
    const base = v("docs", "2026-11-29", "AAA-1", [10, 20]);
    return [{
      ...base,
      nfs: [
        { ...base.nfs[0]!, nf: "NF-0005", tipoDocumento: "NOTA", situacoes: ["PARCIAL"], parcial: true },
        { ...base.nfs[1]!, nf: "5", tipoDocumento: "ORÇAMENTO" },
      ],
    }];
  };
  it("encontra notas e orçamentos pelo número, com máscara e zeros à esquerda", () => {
    expect(encontrarNotasPorNumero(comDocumentos(), "NF-5")).toHaveLength(2);
    expect(encontrarNotasPorNumero(comDocumentos(), "005", "ORÇAMENTO")).toHaveLength(1);
    expect(encontrarNotasPorNumero(comDocumentos(), "9")).toHaveLength(0);
    expect(encontrarNotasPorNumero(comDocumentos(), "")).toHaveLength(0);
  });
  it("distingue nota de orçamento com o mesmo número", () => {
    expect(encontrarNotasPorNumero(comDocumentos(), "5", "NOTA")[0]?.nota.tipoDocumento).toBe("NOTA");
    expect(encontrarNotasPorNumero(comDocumentos(), "5", "ORÇAMENTO")[0]?.nota.tipoDocumento).toBe("ORÇAMENTO");
  });
  it("encontra a remessa pelo número base ou pelo número adicional", () => {
    const base = v("remessa", "2026-11-29", "AAA-1", [10]);
    const remessa = { ...base, nfs: [{ ...base.nfs[0]!, nf: "123/987" }] };
    expect(encontrarNotasPorNumero([remessa], "123")).toHaveLength(1);
    expect(encontrarNotasPorNumero([remessa], "987")).toHaveLength(1);
    expect(encontrarNotasPorNumero([remessa], "123/987")).toHaveLength(1);
  });
  it("marca como conferida preservando as outras situações", () => {
    const nota = comDocumentos()[0]!.nfs[0]!;
    expect(conferirNota(nota)).toMatchObject({ conferida: true, parcial: true, situacoes: ["CONFERIDA", "PARCIAL"] });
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

import { abastecimentoPorVeiculo as _apv, resumoCombustivel as _rc } from "./viagens";
describe("abastecimento por veículo", () => {
  it("soma a lista por placa e aceita registros legados", () => {
    const base = v("a", "2026-11-01", "AAA-1", []);
    const lista = { ...base, abastecimentos: [
      { litros: 100, valor: 500, km: 0, local: "", formaPagamento: "" },
      { litros: 50, valor: 250, km: 0, local: "", formaPagamento: "" },
    ] };
    const legado = { ...base, id: "b", veiculo: "BBB-2", litrosCombustivel: 40, valorAbastecido: 200 };
    expect(_apv([lista, legado])).toEqual([
      { veiculo: "AAA-1", litros: 150, valor: 750, abastecimentos: 2 },
      { veiculo: "BBB-2", litros: 40, valor: 200, abastecimentos: 1 },
    ]);
  });
  it("itens marcados como processados ficam fora do ranking", () => {
    const base = v("a", "2026-11-01", "AAA-1", []);
    const lista = { ...base, abastecimentos: [
      { id: "antigo", litros: 100, valor: 500, km: 0, local: "", formaPagamento: "" },
      { id: "novo", litros: 30, valor: 150, km: 0, local: "", formaPagamento: "" },
    ] };
    expect(_apv([lista], new Set(["a|antigo"]))).toEqual([
      { veiculo: "AAA-1", litros: 30, valor: 150, abastecimentos: 1 },
    ]);
    expect(_apv([lista], new Set(["a|antigo", "a|novo"]))).toEqual([]);
  });
  it("resumo único soma litros, valor, km e destaca o motorista", () => {
    const a = { ...v("a", "2026-11-01", "AAA-1", []), motorista: "GUILHERME", abastecimentos: [
      { litros: 100, valor: 500, km: 1200, local: "", formaPagamento: "" },
      { litros: 50, valor: 250, km: 600, local: "", formaPagamento: "" },
    ] };
    const b = { ...v("b", "2026-11-02", "BBB-2", []), motorista: "JOÃO", litrosCombustivel: 40, valorAbastecido: 200, kmAbastecido: 400 };
    expect(_rc([a, b])).toMatchObject({ litros: 190, valor: 950, km: 2200, abastecimentos: 3 });
    expect(_rc([a, b]).motoristaTop).toMatchObject({ motorista: "GUILHERME", litros: 150 });
    expect(_rc([a, b], new Set(["a|0"])).litros).toBe(90);
  });
});
