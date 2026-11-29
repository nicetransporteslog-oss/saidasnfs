import { describe, it, expect } from "vitest";
import { dadosDanfeDeXml, xmlSomenteProtocolo } from "./xml";

const CHAVE = "35240821123456789012345678901234567890123456";

const xmlNfe = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe${CHAVE}" versao="4.00">
      <ide><nNF>12345</nNF></ide>
      <emit><xNome>MR METAIS LTDA</xNome></emit>
      <dest><xNome>HR METAIS COMERCIO E SERVICOS LTDA</xNome></dest>
      <transp>
        <vol><qVol>8</qVol><pesoB>200.500</pesoB></vol>
        <vol><qVol>4</qVol><pesoB>269.160</pesoB></vol>
      </transp>
    </infNFe>
  </NFe>
  <protNFe><infProt><chNFe>${CHAVE}</chNFe></infProt></protNFe>
</nfeProc>`;

describe("leitura de XML da NF-e", () => {
  it("extrai chave, número, razões sociais, volumes e peso bruto", () => {
    expect(dadosDanfeDeXml(xmlNfe)).toMatchObject({
      tipoDocumento: { valor: "NOTA" },
      numeroNota: { valor: "12345" },
      faturadoPor: { valor: "MR" },
      localEntrega: { valor: "HR METAIS" },
      quantidade: { valor: 12 },
      pesoBruto: { valor: 469.66 },
      codigoBarras: { valor: CHAVE },
    });
  });

  it("lê o peso com ponto decimal do XML oficial", () => {
    const xml = xmlNfe.replace("<pesoB>200.500</pesoB>", "<pesoB>7768.070</pesoB>").replace(/<vol><qVol>4.*?<\/vol>/, "");
    expect(dadosDanfeDeXml(xml).pesoBruto.valor).toBe(7768.07);
  });

  it("remove os zeros à esquerda do número da nota", () => {
    const xml = xmlNfe.replace("<nNF>12345</nNF>", "<nNF>000002906</nNF>");
    expect(dadosDanfeDeXml(xml).numeroNota.valor).toBe("2906");
  });

  it("lê XML com prefixo de namespace e usa o Id da nota como chave", () => {
    const xml = `<?xml version="1.0"?>
<nfe:NFe xmlns:nfe="http://www.portalfiscal.inf.br/nfe">
  <nfe:infNFe Id="NFe${CHAVE}">
    <nfe:ide><nfe:nNF>7</nfe:nNF></nfe:ide>
    <nfe:emit><nfe:xNome>METAPERFIL SERVICOS LTDA</nfe:xNome></nfe:emit>
    <nfe:dest><nfe:xNome>00513 MR METAIS LTDA</nfe:xNome></nfe:dest>
  </nfe:infNFe>
</nfe:NFe>`;
    const dados = dadosDanfeDeXml(xml);
    expect(dados.codigoBarras.valor).toBe(CHAVE);
    expect(dados.numeroNota.valor).toBe("7");
    expect(dados.localEntrega.valor).toBe("MR METAIS");
  });

  it("lê orçamento simples sem inventar chave de acesso", () => {
    const dados = dadosDanfeDeXml(`<?xml version="1.0"?>
<orcamento>
  <numeroOrcamento>5</numeroOrcamento>
  <faturadoPor>METAPERFIL SERVICOS LTDA</faturadoPor>
  <localEntrega>00513 MR METAIS LTDA</localEntrega>
  <qtdeVolumes>20</qtdeVolumes>
  <pesoBruto>469,660</pesoBruto>
</orcamento>`);
    expect(dados).toMatchObject({
      tipoDocumento: { valor: "ORÇAMENTO" },
      numeroNota: { valor: "5" },
      faturadoPor: { valor: "METAPERFIL" },
      localEntrega: { valor: "MR METAIS" },
      quantidade: { valor: 20 },
      pesoBruto: { valor: 469.66 },
      codigoBarras: { valor: "" },
    });
  });

  it("lê XML simples com tags em caixa alta e nomes alternativos", () => {
    const dados = dadosDanfeDeXml(`<?xml version="1.0"?>
<NOTA>
  <NUMERO>000000869</NUMERO>
  <EMITENTE><RAZAOSOCIAL>CPA COMERCIO DE PERFIS DE ALUMINIO LTDA</RAZAOSOCIAL></EMITENTE>
  <DESTINATARIO><RAZAOSOCIAL>LUXION ILUMINACAO INDUSTRIA E COMERCIO LTDA</RAZAOSOCIAL></DESTINATARIO>
  <QTDEVOLUMES>37</QTDEVOLUMES>
  <PESOBRUTO>683,27</PESOBRUTO>
  <CHAVE>3526 1165 3830 7800 0188 5500 1000 0008 6914 0368 9184</CHAVE>
</NOTA>`);
    expect(dados).toMatchObject({
      tipoDocumento: { valor: "NOTA" },
      numeroNota: { valor: "869" },
      faturadoPor: { valor: "CPA" },
      localEntrega: { valor: "LUXION ILUMINACAO" },
      quantidade: { valor: 37 },
      pesoBruto: { valor: 683.27 },
      codigoBarras: { valor: "35261165383078000188550010000008691403689184" },
    });
  });

  it("lê razões sociais em atributos e não soma peso duplicado", () => {
    const dados = dadosDanfeDeXml(`<orcamento numero="8" emitente="METAPERFIL SERVICOS LTDA" cliente="MR METAIS LTDA">
  <quantidade>4</quantidade>
  <pesoB>10.500</pesoB>
  <pesoBruto>99.000</pesoBruto>
</orcamento>`);
    expect(dados).toMatchObject({
      tipoDocumento: { valor: "ORÇAMENTO" },
      numeroNota: { valor: "8" },
      faturadoPor: { valor: "METAPERFIL" },
      localEntrega: { valor: "MR METAIS" },
      pesoBruto: { valor: 10.5 },
      codigoBarras: { valor: "" },
    });
  });

  it("lê quantidade de <qV01> e peso bruto de <pesoB>, sem usar pesoL", () => {
    const xml = `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${CHAVE}">
      <ide><nNF>869</nNF></ide>
      <emit><xNome>CPA COMERCIO DE PERFIS DE ALUMINIO LTDA</xNome></emit>
      <transp><vol><qV01>59</qV01><pesoL>421.468</pesoL><pesoB>421.468</pesoB></vol></transp>
    </infNFe></NFe></nfeProc>`;
    const dados = dadosDanfeDeXml(xml);
    expect(dados.quantidade.valor).toBe(59);
    expect(dados.pesoBruto.valor).toBe(421.468);
  });

  it("usa <entrega><xNome> como local de entrega e não o destinatário", () => {
    const xml = `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${CHAVE}">
      <ide><nNF>99</nNF></ide>
      <emit><xNome>AMG BRASIL S.A.</xNome></emit>
      <dest><xNome>EMPRESA DESTINATARIA LTDA</xNome></dest>
      <entrega><CNPJ>57582360000166</CNPJ><xNome>HRF COMERCIO E FUNDICAO EM ALUMINIO LTDA</xNome></entrega>
      <transp><vol><qVol>2</qVol><pesoB>100.500</pesoB></vol></transp>
    </infNFe></NFe></nfeProc>`;
    const dados = dadosDanfeDeXml(xml);
    expect(dados.localEntrega.valor).toBe("HRF COMERCIO");
    expect(dados.faturadoPor.valor).toBe("AMG");
  });

  it("extrai exatamente as tags informadas para número, local, peso, quantidade e emitente", () => {
    const xml = `<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe versao="4.00" Id="NFe35260155372223000171550010000000291999999999">
      <ide><nNF>29</nNF></ide>
      <emit><CNPJ>55372223000171</CNPJ><xNome>QUALITY COLOR SERVICOS DE PINTURA EM METAIS LTDA</xNome></emit>
      <dest><CNPJ>19754874666141</CNPJ><xNome>STYLO - ALUMINIOS LTDA</xNome></dest>
      <transp><vol><qVol>59</qVol><pesoL>421.460</pesoL><pesoB>421.460</pesoB></vol></transp>
    </infNFe></NFe></nfeProc>`;
    expect(dadosDanfeDeXml(xml)).toMatchObject({
      tipoDocumento: { valor: "NOTA" },
      numeroNota: { valor: "29" },
      faturadoPor: { valor: "QUALITY" },
      localEntrega: { valor: "STYLO ALUMINIOS" },
      quantidade: { valor: 59 },
      pesoBruto: { valor: 421.46 },
      codigoBarras: { valor: "35260155372223000171550010000000291999999999" },
    });
  });

  it("usa o primeiro <xNome> fora de <emit> quando o local está em bloco customizado", () => {
    const xml = `<nota><numero>29</numero>
      <emit><CNPJ>55372223000171</CNPJ><xNome>QUALITY COLOR SERVICOS DE PINTURA EM METAIS LTDA</xNome></emit>
      <blocoCustomizado><CNPJ>19754874666141</CNPJ><xNome>STYLO - ALUMINIOS LTDA</xNome></blocoCustomizado>
      <qVol>59</qVol><pesoB>421.460</pesoB>
    </nota>`;
    const dados = dadosDanfeDeXml(xml);
    expect(dados.faturadoPor.valor).toBe("QUALITY");
    expect(dados.localEntrega.valor).toBe("STYLO ALUMINIOS");
  });

  it("extrai o número da chave quando o XML traz só o protocolo", () => {
    const xml = `<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe"><protNFe versao="4.00"><infProt Id="ID131267247917503"><chNFe>31260111224676000347550010000375971144469406</chNFe><nProt>131267247917503</nProt><cStat>100</cStat></infProt></protNFe></nfeProc>`;
    expect(xmlSomenteProtocolo(xml)).toBe(true);
    expect(dadosDanfeDeXml(xml)).toMatchObject({
      tipoDocumento: { valor: "NOTA" },
      numeroNota: { valor: "37597" },
      codigoBarras: { valor: "31260111224676000347550010000375971144469406" },
      faturadoPor: { valor: "" },
      localEntrega: { valor: "" },
      quantidade: { valor: 0 },
      pesoBruto: { valor: 0 },
    });
  });

  it("não trata o XML completo como somente protocolo", () => {
    expect(xmlSomenteProtocolo(xmlNfe)).toBe(false);
  });

  it("rejeita XML vazio, inválido e sem dados aproveitáveis", () => {
    expect(() => dadosDanfeDeXml("")).toThrow("vazio");
    expect(() => dadosDanfeDeXml("<nota><a></nota>")).toThrow("não é válido");
    expect(() => dadosDanfeDeXml("<nota><outro>teste</outro></nota>")).toThrow("Não encontrei");
  });
});
