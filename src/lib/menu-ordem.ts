export const ORDEM_MENU = ["dash", "kanban", "prog", "notas", "novo", "perguntas", "lista", "certificados", "listas", "diretorio", "enderecos", "roteirizacao", "notificacoes", "logs"];

export function normalizarOrdemMenu(valor: unknown): string[] {
  const itens = Array.isArray(valor) ? valor.filter((v): v is string => typeof v === "string" && ORDEM_MENU.includes(v)) : [];
  return [...new Set([...itens, ...ORDEM_MENU])];
}

export function moverAba(ordem: string[], origem: string, destino: string): string[] {
  if (origem === destino || !ordem.includes(origem) || !ordem.includes(destino)) return ordem;
  const nova = ordem.filter((v) => v !== origem);
  nova.splice(ordem.indexOf(destino), 0, origem);
  return nova;
}
