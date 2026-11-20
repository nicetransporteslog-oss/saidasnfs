export type NF = { nf: string; qtde: number; peso: number; cliente: string; local: string; tipo: string; conferida: boolean };
export type Viagem = {
  id: string; data: string; produto: string; veiculo: string; motorista: string; ajudante: string;
  paletes: number; perfil: string; entrada: string; saida: string;
  celular: boolean; cartao: boolean; rastreado: boolean; viagem: boolean; nfAcompanhar: string; nfs: NF[];
};

export const pesoViagem = (v: Viagem) => v.nfs.reduce((s, n) => s + (Number(n.peso) || 0), 0);

export function diferenca(entrada: string, saida: string): string {
  if (!entrada || !saida) return "";
  const [h1, m1] = entrada.split(":").map(Number);
  const [h2, m2] = saida.split(":").map(Number);
  let min = (h2! * 60 + m2!) - (h1! * 60 + m1!);
  if (min < 0) min += 1440;
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

export function pesoPorDia(vs: Viagem[]) {
  const m = new Map<string, { data: string; peso: number; nfs: number; viagens: number }>();
  for (const v of vs) {
    const e = m.get(v.data) ?? { data: v.data, peso: 0, nfs: 0, viagens: 0 };
    e.peso += pesoViagem(v); e.nfs += v.nfs.length; e.viagens += 1; m.set(v.data, e);
  }
  return [...m.values()].sort((a, b) => a.data.localeCompare(b.data));
}

export function pesoPorCaminhao(vs: Viagem[]) {
  const m = new Map<string, { veiculo: string; peso: number; nfs: number; viagens: number }>();
  for (const v of vs) {
    const k = v.veiculo.toUpperCase().trim() || "—";
    const e = m.get(k) ?? { veiculo: k, peso: 0, nfs: 0, viagens: 0 };
    e.peso += pesoViagem(v); e.nfs += v.nfs.length; e.viagens += 1; m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.peso - a.peso);
}

const KEY = "saidas-viagens-v1";
const seed: Viagem[] = [{
  id: "seed1", data: "2026-11-20", produto: "", veiculo: "SWF-5E05", motorista: "JORGE", ajudante: "LUAN",
  paletes: 0, perfil: "", entrada: "", saida: "", celular: true, cartao: true, rastreado: true, viagem: true, nfAcompanhar: "",
  nfs: [{ nf: "597", qtde: 244, peso: 5773.17, cliente: "IABC ANODIZAÇÃO RJ", local: "ENTREGA 1", tipo: "ENTREGA", conferida: true }],
}];
export function carregar(): Viagem[] {
  try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : seed; } catch { return seed; }
}
export function salvar(vs: Viagem[]) { localStorage.setItem(KEY, JSON.stringify(vs)); }
export const kg = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " kg";
