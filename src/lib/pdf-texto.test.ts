import { describe, it, expect } from "vitest";
import { dadosDanfeDeTextoPdf } from "./pdf-texto";

/** Texto linearizado pelo pdf.js de uma DANFE real (mantém os "|" entre os campos). */
const textoDanfe = [
  "NF-e | No. 000002906 | SÉRIE 1 | RECEBEMOS DE 63444774000121 ACS Aluminio Ltda OS PRODUTOS |",
  "DANFE | No. 000002906 | SÉRIE 1 | Identificação do emitente | DATA DE RECEBIMENTO | 1 |",
  "Rua Antonio de Andrade 72 Sala | 303 I Ceramica | Fone (11) 3744-4731 |",
  "Sao Caetano do Sul / SP CEP 09540240 | ACS Aluminio Ltda | CHAVE DE ACESSO |",
  "3526 1163 4447 7400 0121 5500 1000 0029 0615 4292 7608 |",
  "00557 - HRF COMERCIO E FUNDICAO EM ALUMINIO LTDA (HRF REFUSAO) |",
  "DESTINATÁRIO / REMETENTE | NOME / RAZÃO SOCIAL | ENDEREÇO | CNPJ / CPF |",
  "PROTOCOLO DE AUTORIZAÇÃO DE USO | HRF COM ERCIO E FUNDICAO EM ALUM INIO LTDA |",
  "JARDIM LUANA | 08586-000 | INFORMAÇÕES DO LOCAL DE ENTREGA | NOME / RAZÃO SOCIAL | () - . |",
  "TRANSPORTADOR / VOLUMES TRANSPORTADOS | PESO LÍQUIDO | QUANTIDADE | PESO BRUTO |",
  "ESPÉCIE | 4.130,00 | 4.087,00 | DADOS DO PRODUTO / SERVIÇOS |",
].join(" ");

describe("extração do texto interno da DANFE", () => {
  it("acha número, chave, emitente, destinatário e peso mesmo sem OCR", () => {
    expect(dadosDanfeDeTextoPdf(textoDanfe)).toMatchObject({
      tipoDocumento: { valor: "NOTA" },
      numeroNota: { valor: "2906" },
      faturadoPor: { valor: "ACS" },
      localEntrega: { valor: "HRF COMERCIO" },
      pesoBruto: { valor: 4130 },
      codigoBarras: { valor: "35261163444774000121550010000029061542927608" },
    });
  });

  it("não inventa campos quando o texto não traz uma DANFE", () => {
    const dados = dadosDanfeDeTextoPdf("Orcamento 5 | Cliente | 20 volumes");
    expect(dados.tipoDocumento.valor).toBe("ORÇAMENTO");
    expect(dados.codigoBarras.valor).toBe("");
    expect(dados.localEntrega.valor).toBe("");
  });
});
