/**
 * Endereços da planilha já foram importados para o banco (catálogo na nuvem).
 * A lista não fica mais no código, para não expor dados de clientes no
 * repositório público. Novos endereços entram pela aba Endereços do sistema.
 */
export type EnderecoPlanilha = readonly [
  nome: string,
  fantasia: string,
  telefone: string,
  endereco: string,
  bairro: string,
  cidade: string,
  uf: string,
  cep: string,
];

export const ENDERECOS_PLANILHA: EnderecoPlanilha[] = [];
