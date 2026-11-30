import { beforeEach, describe, expect, it } from "vitest";
import { linhaVazia } from "./programacao";
import {
  carregarBackupsProgramacao, dadosDoBackup, datasComBackup, registrarBackupsProgramacao,
  ultimoBackupPorData,
} from "./programacao-backups";

beforeEach(() => localStorage.clear());

describe("backups diários da programação", () => {
  it("guarda um backup por dia preenchido e ignora dias vazios", () => {
    const preenchida = { ...linhaVazia("BYY3J82"), motorista: "JOÃO" };
    registrarBackupsProgramacao({
      "2026-11-29": { "BYY-3J82": preenchida },
      "2026-11-30": { "DIP-5A99": linhaVazia("DIP5A99") },
    });
    expect(carregarBackupsProgramacao()).toHaveLength(1);
    expect(datasComBackup()).toEqual(["2026-11-29"]);
  });

  it("não duplica versão idêntica e cria nova quando o dia muda", () => {
    const dia = { "BYY-3J82": { ...linhaVazia("BYY3J82"), motorista: "JOÃO" } };
    registrarBackupsProgramacao({ "2026-11-29": dia });
    registrarBackupsProgramacao({ "2026-11-29": dia });
    expect(carregarBackupsProgramacao()).toHaveLength(1);

    registrarBackupsProgramacao({ "2026-11-29": { "BYY-3J82": { ...linhaVazia("BYY3J82"), motorista: "PEDRO" } } });
    const backups = carregarBackupsProgramacao();
    expect(backups).toHaveLength(2);
    expect(ultimoBackupPorData("2026-11-29")?.id).toBe(backups[0]?.id);
    expect(dadosDoBackup(backups[0]!.id)?.["BYY-3J82"]?.motorista).toBe("PEDRO");
  });
});
