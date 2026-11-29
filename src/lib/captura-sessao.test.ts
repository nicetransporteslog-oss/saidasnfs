import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CapturaCompartilhada } from "./captura-sessao";

class CanalFalso {
  static instancias: CanalFalso[] = [];
  onmessage: ((evento: { data: unknown }) => void) | null = null;

  constructor(readonly nome: string) {
    CanalFalso.instancias.push(this);
  }

  postMessage(dados: unknown) {
    for (const canal of CanalFalso.instancias) {
      if (canal !== this && canal.nome === this.nome) canal.onmessage?.({ data: dados });
    }
  }

  close() {
    CanalFalso.instancias = CanalFalso.instancias.filter((canal) => canal !== this);
  }
}

const captura = (operacaoId: string): Omit<CapturaCompartilhada, "sessaoId" | "criadoEm"> => ({
  operacaoId,
  imagem: "data:image/jpeg;base64,YWJj",
  origem: "tela",
});

describe("sincronização de captura entre janelas", () => {
  beforeEach(() => {
    localStorage.clear();
    CanalFalso.instancias = [];
    vi.unstubAllGlobals();
    window.history.replaceState({}, "", "/app?captureSessionId=sessao-teste-123");
  });

  it("reaproveita a sessão informada na URL e persistida", async () => {
    vi.resetModules();
    const primeiro = await import("./captura-sessao");
    expect(primeiro.captureSessionId()).toBe("sessao-teste-123");
    expect(localStorage.getItem("nc-captura-sessao-id-v1")).toBe("sessao-teste-123");

    vi.resetModules();
    const segundo = await import("./captura-sessao");
    expect(segundo.captureSessionId()).toBe("sessao-teste-123");
  });

  it("entrega pelo BroadcastChannel e não duplica a mesma operação", async () => {
    vi.stubGlobal("BroadcastChannel", CanalFalso);
    vi.resetModules();
    const emissor = await import("./captura-sessao");
    vi.resetModules();
    const receptor = await import("./captura-sessao");

    const recebidos: CapturaCompartilhada[] = [];
    const cancelar = receptor.assinarCaptura((item) => { recebidos.push(item); });

    const publicada = emissor.publicarCaptura(captura("operacao-1"));
    expect(publicada.transmitido).toBe(true);
    expect(publicada.sessaoId).toBe("sessao-teste-123");
    expect(recebidos).toHaveLength(1);
    expect(recebidos[0]?.imagem).toBe("data:image/jpeg;base64,YWJj");

    receptor.publicarCaptura(captura("operacao-1"));
    expect(recebidos).toHaveLength(1);
    cancelar();
  });

  it("usa localStorage como fallback e sincroniza ao recuperar o foco", async () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    vi.resetModules();
    const emissor = await import("./captura-sessao");

    const publicada = emissor.publicarCaptura(captura("operacao-2"));
    expect(publicada.transmitido).toBe(false);
    expect(publicada.armazenado).toBe(true);

    vi.resetModules();
    const receptor = await import("./captura-sessao");
    const recebidos: CapturaCompartilhada[] = [];
    receptor.assinarCaptura((item) => { recebidos.push(item); });

    expect(recebidos).toHaveLength(1);
    expect(recebidos[0]?.operacaoId).toBe("operacao-2");
    expect(localStorage.getItem("nc-captura-pendente-v1:sessao-teste-123")).toBeNull();
  });
});
