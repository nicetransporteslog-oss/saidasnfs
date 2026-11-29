import { describe, it, expect } from "vitest";
import {
  camposBaixaConfianca,
  chaveResumida,
  detectarTipoDocumento,
  eChaveNfe,
  eRemessa,
  locaisFinais,
  mapearDanfeParaNota,
  normalizarNaturezaOperacao,
  normalizarRespostaDanfe,
  numeroBr,
  numeroNotaFinal,
  primeiraPalavra,
  regiaoCodigoBarras,
  soDigitos,
  sugerirLocal,
} from "./danfe";

describe("normalização de números da DANFE", () => {
  it("converte peso brasileiro com milhar e centavos", () => {
    expect(numeroBr("7.768,07")).toBe(7768.07);
  });
  it("converte peso americano e milhar sem decimais", () => {
    expect(numeroBr("7768.07")).toBe(7768.07);
    expect(numeroBr("1.234")).toBe(1234);
  });
  it("ignora unidades e retorna zero para texto sem número", () => {
    expect(numeroBr("7.768,07 KG")).toBe(7768.07);
    expect(numeroBr("—")).toBe(0);
  });
});

describe("chave de acesso e código de barras", () => {
  it("aceita somente 44 dígitos após limpar máscara", () => {
    const chave = "3524 0821 1234 5678 9012 3456 7890 1234 5678 9012 3456";
    expect(soDigitos(chave)).toHaveLength(44);
    expect(eChaveNfe(chave)).toBe(true);
    expect(eChaveNfe("123")).toBe(false);
  });
  it("resume a chave para exibição", () => {
    expect(chaveResumida("0000 1234 5678 9012")).toBe("NF 123456789012");
  });
});

describe("correspondência do local de entrega", () => {
  const opcoes = ["SAO PAULO", "RIO DE JANEIRO", "BELO HORIZONTE"];
  it("ignora acento, caixa e palavras depois da primeira", () => {
    expect(sugerirLocal("São Paulo - SP", opcoes)).toMatchObject({ valor: "SAO PAULO", tipo: "exata" });
  });
  it("sugere o local mais próximo quando não há correspondência exata", () => {
    const r = sugerirLocal("SAQ PAULO", opcoes);
    expect(r.tipo).toBe("aproximada");
    expect(r.sugestoes[0]).toBe("SAO PAULO");
  });
  it("mantém as duas primeiras palavras como novo valor quando não há sugestão", () => {
    expect(sugerirLocal("CURITIBA PR", opcoes)).toMatchObject({ valor: "CURITIBA PR", tipo: "nova" });
  });
  it("extrai a primeira palavra útil", () => {
    expect(primeiraPalavra("  (Av.) SÃO PAULO/SP")).toBe("Av.");
  });
  it("ignora prefixo numérico antes da razão social", () => {
    const local = "00513 METAPERFIL SERVICOS DE PINTURA ELETROSTATICA LTDA";
    expect(primeiraPalavra(local)).toBe("METAPERFIL");
    expect(sugerirLocal(local, ["METAPERFIL SERVICOS"])).toMatchObject({ valor: "METAPERFIL SERVICOS", tipo: "exata" });
  });
});

describe("resposta da visão", () => {
  it("normaliza campos com confiança e converte os valores usados no Cadastro", () => {
    const dados = normalizarRespostaDanfe({
      faturadoPor: { valor: "Hera Metais slice LTDA", confianca: 0.94 },
      numeroNota: { valor: "12345", confianca: 0.98 },
      localEntrega: { valor: "São Paulo - SP", confianca: 0.8 },
      quantidade: { valor: "12", confianca: 0.7 },
      pesoBruto: { valor: "7.768,07", confianca: 0.9 },
      codigoBarras: { valor: "35240821123456789012345678901234567890123456789012", confianca: 0.99 },
    });
    const nota = mapearDanfeParaNota(dados, ["SAO PAULO"]);
    expect(nota).toMatchObject({
      nf: "12345",
      qtde: 12,
      peso: 7768.07,
      local: "SAO PAULO",
      faturadaPor: "HERA",
      correspondenciaLocal: "exata",
    });
    expect(nota.camposBaixaConfianca).toEqual([]);
  });
  it("reduz o bloco do emitente a uma palavra em Faturado por e duas no local", () => {
    const emitente = "00513 METAPERFIL SERVICOS DE PINTURA ELETROSTATICA LTDA";
    const dados = normalizarRespostaDanfe({
      faturadoPor: { valor: emitente, confianca: 0.95 },
      localEntrega: { valor: emitente, confianca: 0.95 },
    });
    expect(dados.faturadoPor.valor).toBe("METAPERFIL");
    expect(dados.localEntrega.valor).toBe("METAPERFIL SERVICOS");
    expect(mapearDanfeParaNota(dados, ["METAPERFIL SERVICOS"])).toMatchObject({
      faturadaPor: "METAPERFIL",
      local: "METAPERFIL SERVICOS",
      correspondenciaLocal: "exata",
    });
  });
  it("destaca campos ausentes ou com baixa confiança", () => {
    const dados = normalizarRespostaDanfe({ numeroNota: "999", pesoBruto: { valor: "10", confianca: 0.4 } });
    expect(camposBaixaConfianca(dados)).toContain("pesoBruto");
    expect(camposBaixaConfianca(dados)).toContain("localEntrega");
  });
});

describe("detecção de orçamento", () => {
  it("muda para orçamento quando não há código de barras", () => {
    const dados = normalizarRespostaDanfe({
      tipoDocumento: { valor: "Orçamento 5", confianca: 0.96 },
      numero: { valor: "5", confianca: 0.98 },
      local: { valor: "00513 METAPERFIL SERVICOS", confianca: 0.9 },
      "Qtde. de Volumes": { valor: "20", confianca: 0.97 },
      "Peso Bruto Volume": { valor: "469,660", confianca: 0.95 },
    });
    expect(detectarTipoDocumento(dados)).toBe("ORÇAMENTO");
    const nota = mapearDanfeParaNota(dados, ["METAPERFIL SERVICOS"]);
    expect(nota).toMatchObject({
      tipoDocumento: "ORÇAMENTO",
      nf: "5",
      qtde: 20,
      peso: 469.66,
      local: "METAPERFIL SERVICOS",
      codigoBarras: "",
      correspondenciaLocal: "exata",
    });
  });
  it("mantém nota fiscal quando há chave de acesso", () => {
    const dados = normalizarRespostaDanfe({
      numeroNota: { valor: "123", confianca: 0.9 },
      codigoBarras: { valor: "35240821123456789012345678901234567890123456789012", confianca: 0.99 },
    });
    expect(detectarTipoDocumento(dados)).toBe("NOTA");
  });
  it("o cabeçalho de orçamento prevalece sobre uma chave lida por engano", () => {
    const dados = normalizarRespostaDanfe({
      documento: { valor: "ORÇAMENTO", confianca: 0.99 },
      codigoBarras: { valor: "35240821123456789012345678901234567890123456789012", confianca: 0.4 },
    });
    expect(detectarTipoDocumento(dados)).toBe("ORÇAMENTO");
  });
});

describe("recorte do código de barras", () => {
  it("corta o topo direito da imagem", () => {
    expect(regiaoCodigoBarras(1000, 700)).toEqual({ x: 520, y: 14, largura: 460, altura: 294 });
  });
});

describe("natureza da operação e remessa", () => {
  it("reconhece venda e remessa na natureza da operação", () => {
    expect(normalizarNaturezaOperacao("Natureza da operação: VENDA DE PRODUTOS")).toBe("VENDA");
    expect(normalizarNaturezaOperacao("REMESSA DE MERCADORIA")).toBe("REMESSA");
    expect(normalizarNaturezaOperacao("")).toBe("");
  });
  it("compõe o número da remessa com barra e o número adicional", () => {
    const dados = normalizarRespostaDanfe({
      naturezaOperacao: { valor: "REMESSA", confianca: 0.99 },
      numeroNota: { valor: "000123", confianca: 0.99 },
      numeroAdicional: { valor: "987", confianca: 0.95 },
    });
    expect(eRemessa(dados)).toBe(true);
    expect(numeroNotaFinal(dados)).toBe("123/987");
    expect(mapearDanfeParaNota(dados)).toMatchObject({
      naturezaOperacao: "REMESSA",
      nf: "123/987",
      numeroBase: "123",
      numeroAdicional: "987",
    });
  });
  it("mantém o número simples quando é venda", () => {
    const dados = normalizarRespostaDanfe({
      naturezaOperacao: { valor: "VENDA", confianca: 0.98 },
      numeroNota: { valor: "123", confianca: 0.99 },
      numeroAdicional: { valor: "987", confianca: 0.9 },
    });
    expect(eRemessa(dados)).toBe(false);
    expect(numeroNotaFinal(dados)).toBe("123");
  });
  it("coloca o local parecido da lista primeiro e o extraído dos dados adicionais depois", () => {
    const dados = normalizarRespostaDanfe({
      localEntrega: { valor: "00513 METAPERFIL SERVICOS", confianca: 0.9 },
      localAdicional: { valor: "00420 OUTRO LOCAL LTDA", confianca: 0.85 },
    });
    const locais = locaisFinais(dados, ["00420 OUTRO LOCAL OFICIAL", "METAPERFIL SERVICOS"]);
    expect(locais.localPorNumero).toBe("00420 OUTRO LOCAL OFICIAL");
    expect(locais.localPrincipal).toBe("METAPERFIL SERVICOS");
    expect(locais.local).toBe("00420 OUTRO LOCAL OFICIAL / 00420 OUTRO LOCAL LTDA");
  });
});
