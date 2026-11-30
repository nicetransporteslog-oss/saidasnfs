import { beforeEach, describe, expect, it } from "vitest";
import {
  carregarDiasProgramacao, carregarTiposProgramacao, DIVISOES_PROGRAMACAO, linhaVazia,
  PLACAS_PROGRAMACAO, renomearTipoEmDias, salvarDiasProgramacao, salvarTiposProgramacao,
  tipoEmUso, TIPOS_PROGRAMACAO_PADRAO,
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

  it("inclui a observação no resumo enviado pelo WhatsApp", () => {
    const linha = {
      ...linhaVazia("BYY3J82"),
      motorista: "JOÃO",
      tipoLocal: "DIRETA",
      entregas: ["CLIENTE A 500KG", "CLIENTE B"],
      observacao: "JANELA DAS 14H",
    };
    const texto = textoProgramacao("2026-11-29", [linha], TIPOS_PROGRAMACAO_PADRAO);
    expect(texto).toContain("29/11/2026");
    expect(texto).toContain("BYY3J82");
    expect(texto).toContain("CLIENTE A 500KG");
    expect(texto).toContain("Obs.: JANELA DAS 14H");
  });
});
