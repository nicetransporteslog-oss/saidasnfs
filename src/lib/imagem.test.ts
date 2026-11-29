import { describe, expect, it } from "vitest";
import { restricoesCapturaJanela } from "./imagem";

describe("captura de janela externa", () => {
  it("pede explicitamente uma janela sem prender a captura à aba atual", () => {
    const restricoes = restricoesCapturaJanela();
    const video = restricoes.video as MediaTrackConstraints & { preferCurrentTab?: boolean };

    expect(video.displaySurface).toBe("window");
    expect(video.preferCurrentTab).toBe(false);
    expect(restricoes.audio).toBe(false);
  });
});
