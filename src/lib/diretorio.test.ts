import { describe, expect, it } from "vitest";
import {
  CARTOES,
  FORNECEDORES,
  MOTORISTAS,
  PIX_MOTORISTAS,
  apenasDigitos,
  diasAte,
  diretorioPadrao,
  formatarDocumento,
  mascararCartao,
  mascararConta,
  mascararDocumento,
  mascararPix,
  mascararSenha,
  normalizarDiretorio,
  resumirValidades,
  situacaoValidade,
  valorMonetario,
} from "./diretorio";

const HOJE = new Date(2026, 11, 8);

describe("formatação dos dados do diretório", () => {
  it("formata CPF e CNH de 11 dígitos", () => {
    expect(formatarDocumento("00517550451")).toBe("005.175.504-51");
    expect(formatarDocumento("033.806.264-57")).toBe("033.806.264-57");
    expect(formatarDocumento("")).toBe("");
  });

  it("oculta documentos, cartões, contas, PIX e senhas", () => {
    expect(mascararDocumento("03380626457")).toBe("•••.•••.•••-57");
    expect(mascararCartao("5067 5203 4009 5013")).toBe("•••• •••• •••• 5013");
    expect(mascararConta("130062332")).toBe("••••••332");
    expect(mascararPix("renan@email.com")).toBe("re•••@email.com");
    expect(mascararPix("11969650467")).toBe("•••••••0467");
    expect(mascararSenha("8626")).toBe("••••");
    expect(mascararSenha("")).toBe("");
  });
});

describe("situação das validades", () => {
  it("calcula os dias até a data", () => {
    expect(diasAte("08/12/2026", HOJE)).toBe(0);
    expect(diasAte("07/12/2026", HOJE)).toBe(-1);
    expect(diasAte("", HOJE)).toBeNull();
    expect(diasAte("31/02/2027", HOJE)).toBeNull();
  });

  it("classifica vencido, vencendo e válido", () => {
    expect(situacaoValidade("07/12/2026", HOJE)).toBe("vencido");
    expect(situacaoValidade("08/12/2026", HOJE)).toBe("vence-breve");
    expect(situacaoValidade("06/02/2027", HOJE)).toBe("vence-breve");
    expect(situacaoValidade("07/02/2027", HOJE)).toBe("valido");
    expect(situacaoValidade("", HOJE)).toBe("sem-data");
  });

  it("resume as validades de uma lista", () => {
    expect(
      resumirValidades(["07/12/2026", "08/12/2026", "06/02/2027", "07/02/2027", ""], HOJE),
    ).toEqual({
      vencido: 1,
      "vence-breve": 2,
      valido: 1,
      "sem-data": 1,
    });
  });
});

describe("conteúdo do diretório", () => {
  it("mantém os totais transcritos das imagens", () => {
    expect(MOTORISTAS).toHaveLength(28);
    expect(CARTOES).toHaveLength(16);
    expect(PIX_MOTORISTAS).toHaveLength(7);
    expect(FORNECEDORES).toHaveLength(15);
  });

  it("mantém documentos com 11 dígitos e placas únicas", () => {
    for (const motorista of MOTORISTAS) {
      if (motorista.cpf) expect(motorista.cpf).toMatch(/^\d{11}$/);
      if (motorista.cnh) expect(motorista.cnh).toMatch(/^\d{11}$/);
    }
    expect(new Set(CARTOES.map((cartao) => cartao.placa)).size).toBe(CARTOES.length);
  });

  it("dá um identificador único a cada registro", () => {
    const ids = [
      ...MOTORISTAS.map((item) => item.id),
      ...CARTOES.map((item) => item.id),
      ...PIX_MOTORISTAS.map((item) => item.id),
      ...FORNECEDORES.map((item) => item.id),
    ];
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("não compartilha referências entre edições e o padrão", () => {
    const padrao = diretorioPadrao();
    padrao.motoristas[0]!.nome = "Alterado";
    expect(MOTORISTAS[0]!.nome).not.toBe("Alterado");
    expect(diretorioPadrao().motoristas[0]!.nome).toBe(MOTORISTAS[0]!.nome);
  });
});

describe("edição dos registros do diretório", () => {
  it("limpa documentos e converte valores digitados", () => {
    expect(apenasDigitos("033.806.264-57")).toBe("03380626457");
    expect(valorMonetario("R$ 1.234,56")).toBe(1234.56);
    expect(valorMonetario("200")).toBe(200);
    expect(valorMonetario("")).toBeNull();
    expect(valorMonetario("abc")).toBeNull();
  });

  it("recupera dados parciais, gera ids ausentes e normaliza campos", () => {
    const dados = normalizarDiretorio({
      motoristas: [{ nome: "  Novo   Motorista ", cpf: "123.456.789-00", placa: "abc1d23" }],
      cartoes: [{ placa: "abc1d23", valor: "1.234,50" }],
      pix: [{ nome: "Fulano", pix: "fulano@email.com", valor: "150" }],
      fornecedores: [{ fornecedor: "Teste", banco: "santander", agencia: "1", conta: "2-3" }],
    });

    expect(dados.motoristas[0]).toMatchObject({
      nome: "Novo Motorista",
      cpf: "12345678900",
      placa: "ABC1D23",
    });
    expect(dados.motoristas[0]!.id).toBe("mot-1");
    expect(dados.cartoes[0]!.valor).toBe(1234.5);
    expect(dados.pix[0]!.valor).toBe(150);
    expect(dados.fornecedores[0]!.banco).toBe("SANTANDER");
  });

  it("usa os dados padrão quando não há nada salvo", () => {
    const dados = normalizarDiretorio(null);
    expect(dados.motoristas).toHaveLength(28);
    expect(dados.fornecedores).toHaveLength(15);
  });
});
