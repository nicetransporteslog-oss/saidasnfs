import { beforeEach, describe, expect, it } from "vitest";
import {
  carregarDiasProgramacao, carregarTiposProgramacao, DIVISOES_PROGRAMACAO, duplicatasNoDia,
  faseProgramacao, linhaVazia, pessoaDuplicada, PLACAS_PROGRAMACAO, renomearTipoEmDias,
  salvarDiasProgramacao, salvarTiposProgramacao, tipoEmUso, TIPOS_PROGRAMACAO_PADRAO, pesoCarregado,
} from "./programacao";
import { textoProgramacao } from "./compartilhar-programacao";

beforeEach(() => localStorage.clear());

describe("programação diária", () => {
  it("mantém as 15 placas completas e as 4 divisões por veículo", () => {
    expect(PLACAS_PROGRAMACAO).toHaveLength(15);
    expect(PLACAS_PROGRAMACAO).toContain("SUU-0I44");
    expect(PLACAS_PROGRAMACAO).toContain("FYQ-1G19");
    expect(DIVISOES_PROGRAMACAO).toEqual(["ENTREGA 1", "ENTREGA 2", "ENTREGA 3", "ENTREGA 4"]);
    expect(linhaVazia("BYY3J82").entregas).toHaveLength(4);
  });

  it("persiste tipos novos e edições dos tipos padrão", () => {
    const tipos = carregarTiposProgramacao();
    expect(tipos.map((t) => t.nome)).toEqual(["DIRETA", "DISTRIBUICAO", "PROLIND", "MANUTENCAO"]);
    salvarTiposProgramacao([
      { ...tipos[0]!, nome: "DIRETA", fundo: "#123456", texto: "#ffffff" },
      { id: "custom", nome: "COLETA", fundo: "#000000", texto: "#ffffff", padrao: false },
    ]);
    const recarregados = carregarTiposProgramacao();
    expect(recarregados.find((t) => t.nome === "DIRETA")?.fundo).toBe("#123456");
    expect(recarregados.find((t) => t.nome === "COLETA")?.padrao).toBe(false);
  });

  it("renomeia um tipo em todos os dias e detecta uso", () => {
    const linha = { ...linhaVazia("DIP5A99"), tipoLocal: "DIRETA" };
    const dias = renomearTipoEmDias({ "2026-11-29": { "DIP-5A99": linha } }, "DIRETA", "DEDICADO");
    expect(dias["2026-11-29"]!["DIP-5A99"]!.tipoLocal).toBe("DEDICADO");
    expect(tipoEmUso(dias, "DEDICADO")).toBe(true);
    expect(tipoEmUso(dias, "DIRETA")).toBe(false);
    salvarDiasProgramacao(dias);
    expect(carregarDiasProgramacao()["2026-11-29"]!["DIP-5A99"]!.tipoLocal).toBe("DEDICADO");
  });

  it("inclui local, peso carregado e observação no resumo enviado pelo WhatsApp", () => {
    const linha = {
      ...linhaVazia("BYY3J82"),
      motorista: "JOÃO",
      tipoLocal: "DIRETA",
      entregas: [
        { local: "CLIENTE A", peso: "500" },
        { local: "CLIENTE B", peso: "250,5" },
      ],
      observacao: "JANELA DAS 14H",
    };
    expect(pesoCarregado(linha)).toBe(750.5);
    const texto = textoProgramacao("2026-11-29", [linha], TIPOS_PROGRAMACAO_PADRAO);
    expect(texto).toContain("29/11/2026");
    expect(texto).toContain("BYY3J82");
    expect(texto).toContain("CLIENTE A (500 KG)");
    expect(texto).toContain("250,5 KG");
    expect(texto).toContain("Obs.: JANELA DAS 14H");
  });

  it("detecta motorista e ajudante repetidos no mesmo dia, ignorando acento e caixa", () => {
    const a = { ...linhaVazia("BYY3J82"), motorista: "JOÃO", ajudante: "PEDRO" };
    const b = { ...linhaVazia("DIP5A99"), motorista: "MARIA" };
    const c = { ...linhaVazia("TIZ9B37"), motorista: "JOAO" };

    expect(pessoaDuplicada([a, b], "motorista", "joao")).toBe("BYY3J82 (motorista)");
    expect(pessoaDuplicada([a, b], "motorista", "JOÃO", "BYY3J82")).toBeNull();
    expect(pessoaDuplicada([a, b], "ajudante", "PEDRO", "DIP5A99")).toBe("BYY3J82 (ajudante)");
    expect(duplicatasNoDia([a, b])).toEqual([]);
    expect(duplicatasNoDia([a, b, c])).toEqual([{ nome: "JOÃO", placas: ["BYY3J82", "TIZ9B37"] }]);
  });

  it("colora a linha conforme o preenchimento, como no Kanban", () => {
    expect(faseProgramacao(linhaVazia("BYY3J82"))).toBe("Vazio");
    expect(faseProgramacao({ ...linhaVazia("BYY3J82"), tipoLocal: "DIRETA" })).toBe("Aguardando Nota");
    expect(faseProgramacao({
      ...linhaVazia("BYY3J82"), motorista: "JOÃO", ajudante: "PEDRO", tipoLocal: "DIRETA",
    })).toBe("Em Rota");
    expect(faseProgramacao({
      ...linhaVazia("BYY3J82"), motorista: "JOÃO", ajudante: "PEDRO", tipoLocal: "DIRETA",
      entregas: DIVISOES_PROGRAMACAO.map(() => ({ local: "CLIENTE A", peso: "100" })),
    })).toBe("Finalizado");
    expect(faseProgramacao({ ...linhaVazia("BYY3J82"), tipoLocal: "MANUTENCAO" })).toBe("Manutenção");
  });

  it("converte programações salvas no formato antigo sem perder os locais", () => {
    localStorage.setItem("nc-programacao-dias-v1", JSON.stringify({
      "2026-11-29": { "BYY-3J82": { ...linhaVazia("BYY3J82"), entregas: ["CLIENTE A", "CLIENTE B"] } },
    }));
    const linha = carregarDiasProgramacao()["2026-11-29"]!["BYY-3J82"]!;
    expect(linha.entregas[0]).toEqual({ local: "CLIENTE A", peso: "" });
    expect(linha.entregas[1]).toEqual({ local: "CLIENTE B", peso: "" });
  });
});
