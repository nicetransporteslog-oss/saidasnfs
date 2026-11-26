import { describe, expect, it } from "vitest";
import type { Viagem } from "./viagens";
import {
  CABECALHO_BACKUP,
  idsExistentesDaPlanilha,
  linhaBackup,
  registrosNovos,
  type RegistroBackup,
} from "./backup-planilha";

const viagem = (id: string): Viagem => ({
  id,
  data: "2026-11-26",
  produto: "PERFIL",
  veiculo: "ABC-1D23",
  motorista: "JORGE",
  ajudante: "LUAN",
  paletes: 4,
  perfil: "PERFIL 1",
  entrada: 1000,
  saida: 7000,
  celular: true,
  cartao: false,
  rastreado: true,
  viagemLonga: true,
  viagem: true,
  nfAcompanhar: "123",
  obs: "Entregar pela manhã",
  faturadaPor: "FILIAL 1",
  comentarios: [{ id: "c1", texto: "Carga conferida", criadoEm: "2026-11-26T10:00:00Z" }],
  fotosCarga: ["carga/foto.jpg"],
  romaneio: ["carga/romaneio.pdf"],
  cte: ["carga/cte.pdf"],
  mdfE: ["carga/mdfe.pdf"],
  litrosCombustivel: 50,
  valorAbastecido: 300,
  kmAbastecido: 123456,
  localAbastecimento: "POSTO CENTRAL",
  formaPagamento: "CARTÃO",
  pesoEstabelecido: 6000,
  qtdeEstabelecida: 100,
  abastecimentos: [{ id: "a1", litros: 50, valor: 300, km: 123456, local: "POSTO CENTRAL", formaPagamento: "CARTÃO", comprovante: ["combustivel/recibo.pdf"] }],
  nfs: [
    { id: "n1", nf: "123", qtde: 100, peso: 5000, cliente: "CLIENTE A", local: "ENTREGA 1", tipo: "ENTREGA 1", conferida: true, assinada: "nfs/123.pdf", concluida: true, parcial: false, situacoes: ["CONFERIDA", "CONCLUIDA"], tipoDocumento: "NOTA", faturadaPor: "FILIAL 1", obs: "Sem avarias" },
    { id: "n2", nf: "124", qtde: 20, peso: 900, cliente: "CLIENTE B", local: "ENTREGA 2", tipo: "CANCELADA", conferida: false, tipoDocumento: "NOTA" },
  ],
});

const registro = (id: string): RegistroBackup => ({ id, criado_em: "2026-11-26T11:00:00Z", dados: viagem(id) });

describe("backup das viagens para a planilha", () => {
  it("envia somente registros cujo ID ainda não está na planilha e não repete IDs no mesmo envio", () => {
    const ids = idsExistentesDaPlanilha([["v1"], ["v2"], [], ["v1"]]);
    const novos = registrosNovos([registro("v1"), registro("v3"), registro("v3"), registro("v4")], ids);
    expect(novos.map((r) => r.id)).toEqual(["v3", "v4"]);
  });

  it("mantém uma linha por viagem com as 35 colunas e os detalhes das notas, anexos e abastecimentos", () => {
    const linha = linhaBackup(registro("v1"));
    expect(CABECALHO_BACKUP).toHaveLength(35);
    expect(linha).toHaveLength(35);
    expect(linha[0]).toBe("v1");
    expect(linha[10]).toBe(5000);
    expect(linha[11]).toBe(1);
    expect(linha[12]).toContain("número=123");
    expect(linha[12]).toContain("assinada=nfs/123.pdf");
    expect(linha[12]).toContain("número=124");
    expect(linha[12]).toContain("observação=Sem avarias");
    expect(linha[19]).toContain("Carga conferida");
    expect(linha[25]).toContain("combustivel/recibo.pdf");
    expect(linha[26]).toContain("carga/mdfe.pdf");
    expect(linha[30]).toBe("SIM");
    expect(linha[34]).toContain('"nfAcompanhar":"123"');
  });

  it("reconhece os IDs mesmo quando a coluna contém cabeçalho, números ou linhas vazias", () => {
    expect([...idsExistentesDaPlanilha([["ID"], [123], [""], [" 456 "]])]).toEqual(["123", "456"]);
    expect(idsExistentesDaPlanilha(undefined).size).toBe(0);
  });
});
