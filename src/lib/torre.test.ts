import { describe, expect, it } from "vitest";
import {
  agruparPorPlaca,
  agruparPorStatus,
  filtrosIniciais,
  filtrarViagens,
  gerarCsv,
  gerarXls,
  ordenarLinhas,
  resumirTorre,
  statusOperacao,
  validarViagem,
} from "./torre";
import type { Viagem } from "./viagens";

const base = (id: string, data: string, veiculo: string, pesos: number[]): Viagem => ({
  id,
  data,
  veiculo,
  produto: "PERFIL",
  motorista: "JORGE",
  ajudante: "",
  paletes: 0,
  perfil: "",
  entrada: 0,
  saida: 0,
  celular: false,
  cartao: false,
  rastreado: false,
  viagem: false,
  nfAcompanhar: "",
  nfs: pesos.map((peso, i) => ({
    nf: `${id}-${i}`,
    qtde: 1,
    peso,
    cliente: "",
    local: "",
    tipo: "ENTREGA 1",
    conferida: false,
  })),
});

const hoje = new Date("2026-11-28T12:00:00");
const vs = [
  base("1", "2026-11-20", "SUU-0I44", [100]),
  base("2", "2026-11-27", "suu 0i44", [200]),
  base("3", "2026-11-27", "FYQ-1G19", [300]),
];

describe("torre de controle", () => {
  it("derive status from existing trip fields", () => {
    expect(statusOperacao(vs[0]!)).toBe("EM_ABERTO");
    expect(
      statusOperacao({
        ...vs[0]!,
        nfs: vs[0]!.nfs.map((n) => ({ ...n, conferida: true })),
      }),
    ).toBe("EM_CONFERENCIA");
    expect(
      statusOperacao({
        ...vs[0]!,
        nfs: vs[0]!.nfs.map((n) => ({ ...n, concluida: true })),
      }),
    ).toBe("CONCLUIDA");
    expect(
      statusOperacao({ ...vs[0]!, nfs: vs[0]!.nfs.map((n) => ({ ...n, tipo: "CANCELADA" })) }),
    ).toBe("SEM_NF_VALIDA");
  });

  it("filtra por placa normalizada, NF, cliente e período", () => {
    expect(
      filtrarViagens(vs, { ...filtrosIniciais, placa: "suu0i44" }, hoje).map((v) => v.id),
    ).toEqual(["2", "1"]);
    expect(filtrarViagens(vs, { ...filtrosIniciais, busca: "1-0" }, hoje).map((v) => v.id)).toEqual(
      ["1"],
    );
    expect(
      filtrarViagens(vs, { ...filtrosIniciais, periodo: "7dias" }, hoje).map((v) => v.id),
    ).toEqual(["2", "3"]);

    const comCliente = {
      ...vs[0]!,
      nfs: vs[0]!.nfs.map((n) => ({ ...n, cliente: "IABC ANODIZAÇÃO RJ" })),
    };
    expect(
      filtrarViagens(
        [comCliente, ...vs.slice(1)],
        { ...filtrosIniciais, cliente: "anodizacao" },
        hoje,
      ),
    ).toHaveLength(1);
  });

  it("resume cargas, peso, NFs, documentos e status", () => {
    const concluida = {
      ...vs[0]!,
      nfs: vs[0]!.nfs.map((n) => ({ ...n, concluida: true })),
      fotosCarga: ["f.jpg"],
    };
    expect(resumirTorre([concluida])).toMatchObject({
      cargas: 1,
      peso: 100,
      nfs: 1,
      documentos: 1,
      status: { CONCLUIDA: 1, EM_ABERTO: 0 },
    });
  });

  it("gera colunas do Kanban por placa com cor fixa e contagens", () => {
    const colunas = agruparPorPlaca(vs, { mostrarVazias: false, placaSelecionada: "" });
    expect(colunas).toHaveLength(2);
    const suu = colunas.find((c) => c.id === "SUU0I44")!;
    expect(suu).toMatchObject({
      titulo: "SUU-0I44",
      cor: "#EA580C",
      cargas: 2,
      nfs: 2,
      peso: 300,
      destaque: true,
    });
    expect(colunas.find((c) => c.id === "FYQ1G19")!.cor).toBe("#3730A3");

    const todas = agruparPorPlaca(vs.slice(0, 1), { mostrarVazias: true, placaSelecionada: "" });
    expect(todas).toHaveLength(15);
    expect(todas.filter((c) => c.destaque)).toHaveLength(1);

    const comSelecionada = agruparPorPlaca(vs.slice(0, 1), {
      mostrarVazias: false,
      placaSelecionada: "ABC-1D23",
    });
    expect(comSelecionada.some((c) => c.id === "ABC1D23" && !c.destaque)).toBe(true);
  });

  it("gera colunas por status e ordena a tabela", () => {
    const colunas = agruparPorStatus(vs);
    expect(colunas.map((c) => c.id)).toEqual([
      "EM_ABERTO",
      "EM_CONFERENCIA",
      "CONCLUIDA",
      "SEM_NF_VALIDA",
    ]);
    expect(colunas[0]!.cargas).toBe(3);
    expect(ordenarLinhas(vs, "peso", "desc").map((v) => v.id)).toEqual(["3", "2", "1"]);
  });

  it("exporta CSV e Excel respeitando os dados recebidos", () => {
    const csv = gerarCsv(vs);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Data";"Placa"');
    expect(csv).toContain("1-0");
    expect(gerarCsv([{ ...vs[0]!, obs: 'teste "aspas"' }])).toContain('""aspas""');
    expect(gerarXls(vs)).toContain("<table");
  });
});

describe("validação do cadastro", () => {
  it("aceita um registro completo", () => {
    expect(validarViagem(vs[0]!)).toEqual({});
  });

  it("bloqueia placa, data, peso e NF inválidos", () => {
    expect(validarViagem({ ...vs[0]!, veiculo: "" })).toHaveProperty("veiculo");
    expect(validarViagem({ ...vs[0]!, data: "" })).toHaveProperty("data");
    expect(
      validarViagem({ ...vs[0]!, nfs: vs[0]!.nfs.map((n) => ({ ...n, peso: 0 })) }),
    ).toHaveProperty("nfs");
    expect(
      validarViagem({ ...vs[0]!, nfs: vs[0]!.nfs.map((n) => ({ ...n, nf: "" })) }),
    ).toHaveProperty("nfs");
    expect(validarViagem({ ...vs[0]!, entrada: -1 })).toHaveProperty("entrada");
    expect(validarViagem(vs[0]!)).toEqual({});
  });
});
