import { describe, expect, it } from "vitest";
import {
  compararComLocais,
  enderecoCompleto,
  enderecoIncompleto,
  enderecosParaCsv,
  montarTrechosRota,
  parseCsvEnderecos,
  PLACAS_ROTEIRIZACAO,
  semearEnderecosPlanilha,
  type EnderecoEntrega,
} from "./enderecos";
import { ENDERECOS_PLANILHA } from "./enderecos-planilha";

const endereco = (parcial: Partial<EnderecoEntrega>): EnderecoEntrega => ({
  id: parcial.id ?? "1",
  placa: parcial.placa ?? "",
  local: parcial.local ?? "",
  endereco: parcial.endereco ?? "",
  cidade: parcial.cidade ?? "",
  uf: parcial.uf ?? "",
  cliente: parcial.cliente ?? "",
  origem: parcial.origem ?? "csv",
  importadoEm: parcial.importadoEm ?? "",
  ...(parcial.fantasia ? { fantasia: parcial.fantasia } : {}),
  ...(parcial.bairro ? { bairro: parcial.bairro } : {}),
  ...(parcial.cep ? { cep: parcial.cep } : {}),
  ...(parcial.telefone ? { telefone: parcial.telefone } : {}),
});

describe("importação de endereços por CSV", () => {
  it("lê cabeçalho com ponto e vírgula e mantém vírgula dentro do endereço", () => {
    const resultado = parseCsvEnderecos(
      'placa;local;endereco;cidade;uf;cliente\nBYY3J82;HERA METAIS;"RUA A, 100";SAO PAULO;SP;HERA',
    );
    expect(resultado.enderecos).toHaveLength(1);
    expect(resultado.enderecos[0]).toMatchObject({
      placa: "BYY-3J82",
      local: "HERA METAIS",
      endereco: "RUA A, 100",
      cidade: "SAO PAULO",
      uf: "SP",
      cliente: "HERA",
    });
    expect(resultado.ignoradas).toBe(0);
  });

  it("aceita CSV sem cabeçalho na ordem placa, local e endereço", () => {
    const resultado = parseCsvEnderecos("DIP5A99;CLIENTE A;RUA B, 20\nTIZ9B37;CLIENTE B;RUA C, 30");
    expect(resultado.enderecos.map((item) => item.placa)).toEqual(["DIP-5A99", "TIZ-9B37"]);
    expect(resultado.totalLinhas).toBe(2);
  });

  it("reconhece cabeçalhos com acentos e nomes alternativos", () => {
    const resultado = parseCsvEnderecos(
      "Veículo;Local de Entrega;Endereço;Cidade;UF;Cliente\nFCV6G15;CLIENTE A;RUA D, 40;SAO PAULO;SP;CLIENTE A",
    );
    expect(resultado.enderecos[0]).toMatchObject({
      placa: "FCV-6G15",
      local: "CLIENTE A",
      endereco: "RUA D, 40",
      cidade: "SAO PAULO",
      uf: "SP",
    });
  });

  it("ignora linhas vazias e conta duplicados", () => {
    const resultado = parseCsvEnderecos(
      "placa;local;endereco\nBYY3J82;CLIENTE A;RUA A, 100\nBYY3J82;CLIENTE A;RUA A, 100\nBYY3J82;;",
    );
    expect(resultado.enderecos).toHaveLength(1);
    expect(resultado.duplicados).toBe(1);
    expect(resultado.ignoradas).toBe(1);
  });

  it("exporta CSV com aspas e mantém os campos", () => {
    const csv = enderecosParaCsv([endereco({ placa: "BYY-3J82", local: "CLIENTE A", endereco: 'RUA "A", 100' })]);
    expect(csv).toContain('"BYY-3J82";"CLIENTE A";"RUA ""A"", 100"');
  });
});

describe("comparação com a lista de locais de entrega", () => {
  const locais = ["HERA METAIS", "MERCADO CENTRAL", "POSTO A"];

  it("classifica exato, aproximado, fora, sem local e sem endereço", () => {
    const { itens, resumo, semEndereco } = compararComLocais([
      endereco({ id: "1", local: "HERA METAIS", endereco: "RUA A, 1" }),
      endereco({ id: "2", local: "MERCADO CENTRAL LTDA", endereco: "RUA B, 2" }),
      endereco({ id: "3", local: "CLIENTE NOVO", endereco: "RUA C, 3" }),
      endereco({ id: "4", local: "", endereco: "RUA SEM NOME, 10" }),
      endereco({ id: "5", local: "POSTO A" }),
    ], locais);

    expect(itens.map((item) => item.situacao)).toEqual(["na-lista", "aproximado", "fora", "sem-local", "sem-endereco"]);
    expect(resumo).toMatchObject({
      total: 5,
      naLista: 1,
      aproximado: 1,
      fora: 1,
      semLocal: 1,
      semEndereco: 1,
      locaisSemEndereco: 1,
    });
    expect(semEndereco).toEqual(["POSTO A"]);
  });
});

describe("roteirização por caminhão", () => {
  it("mantém as 15 placas pedidas no padrão do sistema", () => {
    expect(PLACAS_ROTEIRIZACAO).toHaveLength(15);
    expect(PLACAS_ROTEIRIZACAO).toContain("BYY-3J82");
    expect(PLACAS_ROTEIRIZACAO).toContain("SUU-0144");
    expect(PLACAS_ROTEIRIZACAO).toContain("FCV-6G15");
  });

  it("monta link de rota com origem, destino e waypoints", () => {
    const trechos = montarTrechosRota([
      endereco({ id: "1", endereco: "RUA A, 1", cidade: "SAO PAULO", uf: "SP" }),
      endereco({ id: "2", endereco: "RUA B, 2", cidade: "SAO PAULO", uf: "SP" }),
      endereco({ id: "3", endereco: "RUA C, 3", cidade: "SAO PAULO", uf: "SP" }),
    ]);
    expect(trechos).toHaveLength(1);
    expect(trechos[0]?.url).toContain("origin=Rua+Beira+Rio%2C+302%2C+Jardim+Leika%2C+Aruj%C3%A1+-+SP");
    expect(trechos[0]?.url).toContain("destination=RUA+C%2C+3%2C+SAO+PAULO%2C+SP");
    expect(trechos[0]?.url).toContain("waypoints=RUA+A%2C+1%2C+SAO+PAULO%2C+SP%7CRUA+B%2C+2%2C+SAO+PAULO%2C+SP");
  });

  it("divide rotas longas em trechos que compartilham uma parada", () => {
    const paradas = Array.from({ length: 12 }, (_, i) =>
      endereco({ id: String(i), endereco: `RUA ${i}, ${i}`, cidade: "SAO PAULO", uf: "SP" }));
    const trechos = montarTrechosRota(paradas);
    expect(trechos).toHaveLength(2);
    expect(trechos[0]).toMatchObject({ inicio: 1, fim: 10 });
    expect(trechos[1]).toMatchObject({ inicio: 10, fim: 12 });
  });
});

describe("endereço completo", () => {
  it("formata rua, bairro, cidade/UF, CEP e telefone", () => {
    const texto = enderecoCompleto(endereco({
      endereco: "RUA A, 1",
      bairro: "CENTRO",
      cidade: "SAO PAULO",
      uf: "SP",
      cep: "01001000",
      telefone: "11 99999-0000",
    }));
    expect(texto).toBe("RUA A, 1 · CENTRO · SAO PAULO/SP · CEP 01001-000 · 11 99999-0000");
  });

  it("aponta como incompleto quando falta rua, cidade ou UF", () => {
    expect(enderecoIncompleto(endereco({ endereco: "RUA A, 1", cidade: "SAO PAULO", uf: "SP" }))).toBe(false);
    expect(enderecoIncompleto(endereco({ endereco: "", cidade: "SAO PAULO", uf: "SP" }))).toBe(true);
    expect(enderecoIncompleto(endereco({ endereco: "RUA A, 1", cidade: "", uf: "SP" }))).toBe(true);
    expect(enderecoIncompleto(endereco({ endereco: "RUA A, 1", cidade: "SAO PAULO", uf: "" }))).toBe(true);
  });
});

describe("seed da planilha ENDEREÇOS.xlsx", () => {
  it("importa a planilha inteira na primeira execução", () => {
    const resultado = semearEnderecosPlanilha([], []);
    expect(ENDERECOS_PLANILHA.length).toBeGreaterThan(800);
    expect(resultado.enderecos.length).toBeGreaterThan(800);
    expect(resultado.adicionados).toBeGreaterThan(0);
  });

  it("é idempotente: rodar de novo não duplica locais nem endereços", () => {
    const primeira = semearEnderecosPlanilha([], []);
    const segunda = semearEnderecosPlanilha(primeira.locais, primeira.enderecos);
    expect(segunda.adicionados).toBe(0);
    expect(segunda.atualizados).toBe(0);
    expect(segunda.locais).toHaveLength(primeira.locais.length);
    expect(segunda.enderecos).toHaveLength(primeira.enderecos.length);
  });

  it("reaproveita o nome já existente e não sobrescreve endereço cadastrado", () => {
    const nome = ENDERECOS_PLANILHA[0]![0];
    const existente = endereco({
      id: "manual-1",
      local: nome,
      endereco: "RUA JA CADASTRADA, 1",
      cidade: "SAO PAULO",
      uf: "SP",
      origem: "manual",
    });
    const resultado = semearEnderecosPlanilha([nome], [existente]);
    expect(resultado.locais.filter((local) => local === nome)).toHaveLength(1);
    expect(resultado.enderecos.find((item) => item.id === "manual-1")?.endereco).toBe("RUA JA CADASTRADA, 1");
  });
});
