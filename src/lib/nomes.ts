import type { Listas, Viagem } from "./viagens";

/** Chave de comparação: caixa alta, sem acentos, pontuação ou espaços repetidos. */
export const chaveNome = (valor: string) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

/** Locais podem vir com mais de um nome separado por " / " (ou "+" no formato antigo). */
export const separarLocais = (valor: string) =>
  String(valor ?? "").split(/\s*(?:\/|\+)\s*/).map((x) => x.trim()).filter(Boolean);

const distancia = (a: string, b: string) => {
  const dp: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length]![b.length]!;
};

const jaroWinkler = (a: string, b: string) => {
  if (a === b) return 1;
  const la = a.length;
  const lb = b.length;
  if (!la || !lb) return 0;
  const alcance = Math.floor(Math.max(la, lb) / 2) - 1;
  const usadosA = new Array(la).fill(false);
  const usadosB = new Array(lb).fill(false);
  let combinacoes = 0;
  for (let i = 0; i < la; i++) {
    const ini = Math.max(0, i - alcance);
    const fim = Math.min(lb - 1, i + alcance);
    for (let j = ini; j <= fim; j++) {
      if (!usadosB[j] && a[i] === b[j]) { usadosA[i] = usadosB[j] = true; combinacoes++; break; }
    }
  }
  if (!combinacoes) return 0;
  let trocas = 0;
  let k = 0;
  for (let i = 0; i < la; i++) {
    if (!usadosA[i]) continue;
    while (!usadosB[k]) k++;
    if (a[i] !== b[k]) trocas++;
    k++;
  }
  trocas /= 2;
  return (combinacoes / la + combinacoes / lb + (combinacoes - trocas) / combinacoes) / 3;
};

/** Suspendidos usados como complemento de razão social — não identificam empresa sozinhos. */
const GENERICOS = new Set(["TRANSPORTES", "TRANSPORTE", "COMERCIO", "INDUSTRIA", "ALUMINIO", "ALUMINIOS", "METAIS", "VIDROS", "MATERIAIS", "PERFIS", "LOGISTICA", "PINTURAS", "FERRAGENS", "COLORS", "CORES", "MOVEIS", "ESTUFAS", "SOLUCOES", "SERVICOS"]);
const COMPLEMENTOS = new Set([...GENERICOS, "LTDA", "ME", "EIRELI", "EIRELLI", "DE", "E", "COMERCIO", "INDUSTRIAECOMERCIO"]);

/**
 * Só considera "parecidos" erros de digitação evidentes e abreviações com complemento legal.
 * Ex.: ALLUSHOP/ALUSHOP e RALTEX/RALTEX ALUMINIOS LTDA. Não junta USIMED/UNIMED.
 */
const parece = (a: string, b: string) => {
  if (a === b) return true;
  const menor = Math.min(a.length, b.length);
  // Prefixo e tamanho primeiro: distancia/jaro são O(n²) e rodar nos ~850
  // locais (360 mil pares) congelava o celular por dezenas de segundos.
  if (menor >= 6 && Math.abs(a.length - b.length) <= 1 && a.slice(0, 3) === b.slice(0, 3) && distancia(a, b) === 1) return true;
  if (menor >= 12 && a.slice(0, 4) === b.slice(0, 4) && jaroWinkler(a, b) >= 0.95) return true;
  const [curto, longo] = a.length <= b.length ? [a, b] : [b, a];
  if (curto.length >= 4 && !GENERICOS.has(curto) && longo.startsWith(`${curto} `)) {
    return longo.slice(curto.length + 1).split(" ").every((x) => COMPLEMENTOS.has(x));
  }
  return false;
};

/**
 * Mapa chave normalizada -> grafia única. A grafia escolhida é a mais usada;
 * em empate, a mais completa (com acento, depois a mais longa).
 */
export function mapaCanonico(valores: string[]): Map<string, string> {
  const contagem = new Map<string, number>();
  for (const bruto of valores) {
    const nome = String(bruto ?? "").trim();
    if (!nome) continue;
    contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
  }
  const chaves = [...new Set([...contagem.keys()].map(chaveNome))].sort(
    (a, b) => (contagem.get(b) ?? 0) - (contagem.get(a) ?? 0) || b.length - a.length || a.localeCompare(b, "pt-BR"),
  );
  // Grafias originais por chave, calculadas uma vez (antes era O(n²)).
  const originaisPorChave = new Map<string, string[]>();
  for (const nome of contagem.keys()) {
    const chave = chaveNome(nome);
    const lista = originaisPorChave.get(chave);
    if (lista) lista.push(nome); else originaisPorChave.set(chave, [nome]);
  }
  const mapa = new Map<string, string>();
  const usadas = new Set<number>();
  for (let i = 0; i < chaves.length; i++) {
    if (usadas.has(i)) continue;
    const atual = chaves[i]!;
    const grupo: string[] = [atual];
    usadas.add(i);
    for (let j = i + 1; j < chaves.length; j++) {
      const candidata = chaves[j]!;
      if (!usadas.has(j) && parece(atual, candidata)) { grupo.push(candidata); usadas.add(j); }
    }
    const originais = grupo.flatMap((chave) => originaisPorChave.get(chave) ?? [])
      .sort((a, b) => (contagem.get(b) ?? 0) - (contagem.get(a) ?? 0)
        || b.length - a.length
        || a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
    for (const chave of grupo) mapa.set(chave, originais[0] ?? atual);
  }
  return mapa;
}

/** Aplica o mapa a um texto (motorista ou local), mantendo vários locais separados. */
export function canonico(valor: string, mapa: Map<string, string>) {
  const partes = separarLocais(valor).map((parte) => mapa.get(chaveNome(parte)) || parte.toLocaleUpperCase("pt-BR"));
  return [...new Set(partes.filter(Boolean))].join(" / ");
}

const unicosOrdenados = (xs: string[]) =>
  [...new Set(xs.map((x) => String(x ?? "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));

/**
 * Unifica motoristas e locais em memória. Não altera nenhuma outra informação da viagem.
 * Devolve também as viagens efetivamente modificadas para permitir a gravação no banco.
 */
export function aplicarUnificacao(viagens: Viagem[], listas: Listas) {
  const mapaMotoristas = mapaCanonico([
    ...viagens.map((v) => v.motorista),
    ...listas.motorista,
  ]);
  const mapaLocais = mapaCanonico([
    ...viagens.flatMap((v) => v.nfs.flatMap((n) => separarLocais(n.local))),
    ...listas.local.flatMap(separarLocais),
  ]);

  const alteradas: Viagem[] = [];
  const unificadas = viagens.map((v) => {
    const motorista = canonico(v.motorista || "", mapaMotoristas);
    let mudou = motorista !== v.motorista;
    const nfs = v.nfs.map((n) => {
      const local = canonico(n.local || "", mapaLocais);
      if (local !== n.local) mudou = true;
      return local === n.local ? n : { ...n, local };
    });
    const resultado = mudou ? { ...v, motorista, nfs } : v;
    if (mudou) alteradas.push(resultado);
    return resultado;
  });

  const motoristas = unicosOrdenados([
    ...listas.motorista.map((x) => canonico(x, mapaMotoristas)),
    ...unificadas.map((v) => canonico(v.motorista, mapaMotoristas)),
  ]);
  const locais = unicosOrdenados([
    ...listas.local.flatMap((x) => separarLocais(canonico(x, mapaLocais))),
    ...unificadas.flatMap((v) => v.nfs.flatMap((n) => separarLocais(n.local))),
  ]);
  const listasUnificadas: Listas = { ...listas, motorista: motoristas, local: locais };
  const listasAlteradas = motoristas.join("\n") !== listas.motorista.join("\n") || locais.join("\n") !== listas.local.join("\n");

  return { viagens: unificadas, alteradas, listas: listasUnificadas, listasAlteradas };
}
