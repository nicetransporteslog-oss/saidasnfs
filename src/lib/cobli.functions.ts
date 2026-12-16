import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";

/**
 * Cobli na Roteirização (paradas de hoje e tempo de chegada).
 *
 * A chave fica só no servidor, na variável COBLI_API_KEY da Vercel.
 * Nunca coloque a chave neste arquivo: o repositório é público.
 * A resposta para a tela não leva coordenadas brutas, só o resumo.
 */

export type CobliChegada = {
  distanciaMetros: number | null;
  duracaoSegundos: number | null;
  textoDistancia: string | null;
  textoDuracao: string | null;
  chegadaEm: string | null;
};

export type CobliUltimaParada = {
  duracaoSegundos: number | null;
  local: string | null;
  inicioEm: string | null;
  fimEm: string | null;
};

export type CobliAlerta = { tipo: string; texto: string; horaEm: string | null };

export type CobliResumoPlaca = {
  alertas: CobliAlerta[];
  localAtual: string | null;
  mapaAtual: string | null;
  placa: string;
  encontrado: boolean;
  andando: boolean | null;
  velocidadeKmh: number | null;
  ignicaoLigada: boolean | null;
  ultimaPosicaoEm: string | null;
  paradasHoje: number | null;
  ultimaParada: CobliUltimaParada | null;
  chegada: CobliChegada | null;
};

export type CobliResposta = {
  configurado: boolean;
  erro: string | null;
  atualizadoEm: string;
  itens: CobliResumoPlaca[];
};

type ItemPedido = { placa: string; endereco: string };

const BASE_COBLI = "https://api.cobli.co";

function normalizarPlaca(valor: unknown): string {
  return String(valor ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function numeroOuNulo(valor: unknown): number | null {
  const numero = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function textoLimpo(valor: unknown, limite = 140): string | null {
  const texto = String(valor ?? "")
    .replace(/^[\s"'[\]]+|[\s"'[\]]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return texto ? texto.slice(0, limite) : null;
}

function hojeSaoPaulo(): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
}

/** Erro da Cobli com o status HTTP, para a tela dizer a causa sem expor a chave. */
class ErroCobli extends Error {
  status: number | null;

  constructor(status: number | null) {
    super(status ? `Cobli respondeu ${status}` : "Falha de conexão com a Cobli");
    this.status = status;
  }
}

function mensagemErroCobli(erro: unknown): string {
  const status = erro instanceof ErroCobli ? erro.status : null;
  if (status === 401 || status === 403) {
    return `A Cobli recusou a chave guardada na Vercel (erro ${status}). Confira se a COBLI_API_KEY foi colada inteira, sem espaço no começo ou no fim, e toque em Atualizar Cobli.`;
  }
  if (status === 429) {
    return "A Cobli limitou as consultas agora (erro 429). Espere alguns instantes e toque em Atualizar Cobli.";
  }
  if (status) {
    return `A Cobli respondeu com erro ${status}. Toque em Atualizar Cobli para tentar de novo.`;
  }
  return "Não consegui conectar com a Cobli agora (falha de conexão). Toque em Atualizar Cobli para tentar de novo.";
}

async function buscarCobli(chave: string, caminho: string): Promise<any> {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), 20000);
  try {
    const resposta = await fetch(`${BASE_COBLI}${caminho}`, {
      headers: { Accept: "application/json", "cobli-api-key": chave },
      redirect: "error",
      signal: controle.signal,
    });
    if (!resposta.ok) {
      throw new ErroCobli(resposta.status);
    }
    return await resposta.json();
  } catch (erro) {
    if (erro instanceof ErroCobli) throw erro;
    throw new ErroCobli(null);
  } finally {
    clearTimeout(relogio);
  }
}

function resumoVazio(placa: string): CobliResumoPlaca {
  return {
    placa,
    alertas: [],
    localAtual: null,
    mapaAtual: null,
    encontrado: false,
    andando: null,
    velocidadeKmh: null,
    ignicaoLigada: null,
    ultimaPosicaoEm: null,
    paradasHoje: null,
    ultimaParada: null,
    chegada: null,
  };
}

/**
 * Validação de login própria desta função.
 *
 * O middleware gerado (auth-middleware.ts) lê só SUPABASE_URL e
 * SUPABASE_PUBLISHABLE_KEY e lança erro se elas não existirem no servidor.
 * Na Vercel podem estar configuradas só as versões VITE_, então aqui
 * aceitamos os dois nomes. Sem sessão válida, nada da Cobli é buscado.
 * Retorna null se a sessão é válida, ou a mensagem de erro para a tela.
 */
async function erroDeSessao(): Promise<string | null> {
  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    import.meta.env.VITE_SUPABASE_URL;
  const chavePublica =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chavePublica) {
    return "Configuração do servidor incompleta: faltam as variáveis do Supabase na Vercel (SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY, ou as versões VITE_).";
  }
  const autorizacao = getRequest()?.headers.get("authorization") ?? "";
  const token = autorizacao.startsWith("Bearer ") ? autorizacao.slice(7).trim() : "";
  if (!token) {
    return "Sessão não encontrada. Saia do Saídas, entre de novo e toque em Atualizar Cobli.";
  }
  try {
    const supabase = createClient(url, chavePublica, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getClaims(token);
    if (!error && data?.claims?.sub) return null;
    const { data: usuario, error: erroUsuario } = await supabase.auth.getUser(token);
    if (!erroUsuario && usuario?.user?.id) return null;
    return "Sessão inválida ou expirada. Saia do Saídas, entre de novo e toque em Atualizar Cobli.";
  } catch {
    return "Não consegui confirmar sua sessão agora. Toque em Atualizar Cobli para tentar de novo.";
  }
}

export const buscarCobliRoteirizacao = createServerFn({ method: "POST" })
  .inputValidator((dados: { itens: ItemPedido[] }) => {
    const itens = Array.isArray(dados?.itens) ? dados.itens : [];
    return {
      itens: itens.slice(0, 30).map((item) => ({
        placa: String(item?.placa ?? "").slice(0, 20),
        endereco: String(item?.endereco ?? "").slice(0, 300),
      })),
    };
  })
  .handler(async ({ data }): Promise<CobliResposta> => {
    const atualizadoEm = new Date().toISOString();
    const sessao = await erroDeSessao();
    if (sessao) {
      return {
        configurado: true,
        erro: sessao,
        atualizadoEm,
        itens: data.itens.map((item) => resumoVazio(item.placa)),
      };
    }
    const chave = process.env.COBLI_API_KEY?.trim();
    if (!chave) {
      return {
        configurado: false,
        erro: null,
        atualizadoEm,
        itens: data.itens.map((item) => resumoVazio(item.placa)),
      };
    }

    try {
      const dia = hojeSaoPaulo();
      const consultaParadas = new URLSearchParams({
        startDate: `${dia}T00:00:00`,
        endDate: `${dia}T23:59:59`,
        limit: "2000",
      });
      const [dispositivos, trajetos] = await Promise.all([
        buscarCobli(chave, "/herbie-1.1/dash/device"),
        buscarCobli(chave, `/public/v1/paths?${consultaParadas.toString()}`).catch(() => null),
      ]);

      const porPlaca = new Map<string, any>();
      for (const dispositivo of dispositivos?.devices ?? []) {
        const placa = normalizarPlaca(dispositivo?.vehicle?.license_plate);
        if (placa && !porPlaca.has(placa)) porPlaca.set(placa, dispositivo);
      }

      // Parada de hoje: linha sem distância percorrida e com tempo parado.
      const paradasPorPlaca = new Map<string, any[]>();
      for (const linha of trajetos?.data ?? []) {
        if (linha?.distance_in_meters != null) continue;
        if (!(numeroOuNulo(linha?.idle_time_duration) ?? 0)) continue;
        const placa = normalizarPlaca(linha?.vehicle?.license_plate);
        if (!placa) continue;
        const lista = paradasPorPlaca.get(placa) ?? [];
        lista.push(linha);
        paradasPorPlaca.set(placa, lista);
      }

      const itens = await Promise.all(
        data.itens.map(async (item): Promise<CobliResumoPlaca> => {
          const placaNormalizada = normalizarPlaca(item.placa);
          const dispositivo = porPlaca.get(placaNormalizada);
          if (!dispositivo) return resumoVazio(item.placa);

          const ultima = dispositivo.last_location ?? {};
          const velocidade = numeroOuNulo(ultima.speed);
          const tempo = numeroOuNulo(ultima.time);
          const paradas = (paradasPorPlaca.get(placaNormalizada) ?? []).sort((a, b) =>
            String(a?.start_address?.date ?? "").localeCompare(String(b?.start_address?.date ?? "")),
          );
          const ultimaParadaBruta = paradas.at(-1);

          let chegada: CobliChegada | null = null;
          const endereco = item.endereco.trim();
          const esn = String(dispositivo.esn ?? "").trim();
          if (endereco && esn) {
            try {
              const consulta = new URLSearchParams({ address: endereco });
              const eta = await buscarCobli(
                chave,
                `/herbie-1.1/dash/device/${encodeURIComponent(esn)}/eta?${consulta.toString()}`,
              );
              const duracao =
                numeroOuNulo(eta?.duration_in_traffic?.value) ??
                numeroOuNulo(eta?.duration?.value);
              if (eta?.status === "OK" || duracao != null) {
                chegada = {
                  distanciaMetros: numeroOuNulo(eta?.distance?.value),
                  duracaoSegundos: duracao,
                  textoDistancia: textoLimpo(eta?.distance?.text, 40),
                  textoDuracao: textoLimpo(
                    eta?.duration_in_traffic?.text ?? eta?.duration?.text,
                    40,
                  ),
                  chegadaEm:
                    duracao != null
                      ? new Date(Date.now() + duracao * 1000).toISOString()
                      : null,
                };
              }
            } catch {
              chegada = null;
            }
          }

          const alertas: CobliAlerta[] = [];
          if (velocidade != null && velocidade > 90) {
            alertas.push({ tipo: "velocidade", texto: `Velocidade acima de 90 km/h: ${Math.round(velocidade)} km/h agora`, horaEm: tempo != null ? new Date(tempo * 1000).toISOString() : null });
          }
          const tokensEndereco = item.endereco.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^A-Z0-9]+/).filter((x) => x.length >= 4);
          for (const parada of paradas) {
            const dur = numeroOuNulo(parada.duration_in_seconds) ?? numeroOuNulo(parada.idle_time_duration) ?? 0;
            const local = textoLimpo(parada.geofence_name) ?? "";
            const localNorm = local.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const ehBase = /BEIRA RIO|HERA|NICE/.test(localNorm);
            const ehEntrega = !ehBase && tokensEndereco.some((tok) => localNorm.includes(tok));
            const rotulo = ehBase ? "na Hera" : ehEntrega ? "no endereço de entrega" : local ? `em ${local}` : "em parada";
            if (local) {
              alertas.push({ tipo: "entrada", texto: `Entrou ${rotulo}`, horaEm: textoLimpo(parada.start_address?.date, 40) });
              if (parada.end_address?.date) alertas.push({ tipo: "saida", texto: `Saiu ${rotulo}`, horaEm: textoLimpo(parada.end_address.date, 40) });
            }
            if (dur > 1800) {
              alertas.push({ tipo: "parada", texto: `Parada acima de 30 min: ${Math.round(dur / 60)} min ${rotulo}`, horaEm: textoLimpo(parada.start_address?.date, 40) });
            }
          }
          alertas.sort((a, b) => String(a.horaEm ?? "").localeCompare(String(b.horaEm ?? "")));

          const lat = numeroOuNulo(ultima.latitude);
          const lng = numeroOuNulo(ultima.longitude);
          let localAtual: string | null = null;
          if (lat != null && lng != null) {
            try {
              const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16`, { headers: { "User-Agent": "SaidasNFS/1.0" } });
              if (resp.ok) {
                const geo: any = await resp.json();
                const a = geo?.address ?? {};
                localAtual = textoLimpo([a.road, a.house_number, a.suburb || a.neighbourhood, a.city || a.town || a.municipality].filter(Boolean).join(", ") || geo?.display_name, 160);
              }
            } catch { localAtual = null; }
          }

          return {
            placa: item.placa,
            alertas: alertas.slice(-12),
            localAtual,
            mapaAtual: lat != null && lng != null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null,
            encontrado: true,
            andando: velocidade != null ? velocidade >= 5 : null,
            velocidadeKmh: velocidade != null ? Math.round(velocidade) : null,
            ignicaoLigada:
              typeof ultima.ignition_on === "boolean" ? ultima.ignition_on : null,
            ultimaPosicaoEm:
              tempo != null ? new Date(tempo * 1000).toISOString() : null,
            paradasHoje: trajetos ? paradas.length : null,
            ultimaParada: ultimaParadaBruta
              ? {
                  duracaoSegundos:
                    numeroOuNulo(ultimaParadaBruta.idle_time_duration) ??
                    numeroOuNulo(ultimaParadaBruta.duration_in_seconds),
                  local: textoLimpo(ultimaParadaBruta.geofence_name),
                  inicioEm: textoLimpo(ultimaParadaBruta.start_address?.date, 40),
                  fimEm: textoLimpo(ultimaParadaBruta.end_address?.date, 40),
                }
              : null,
            chegada,
          };
        }),
      );

      return { configurado: true, erro: null, atualizadoEm, itens };
    } catch (erro) {
      return {
        configurado: true,
        erro: mensagemErroCobli(erro),
        atualizadoEm,
        itens: data.itens.map((item) => resumoVazio(item.placa)),
      };
    }
  });

export type VeiculoAgora = {
  placa: string;
  motorista: string | null;
  andando: boolean | null;
  velocidadeKmh: number | null;
  ignicaoLigada: boolean | null;
  ultimaPosicaoEm: string | null;
  localAtual: string | null;
  mapaAtual: string | null;
};

export const listarVeiculosAgora = createServerFn({ method: "POST" }).handler(async (): Promise<{ configurado: boolean; erro: string | null; veiculos: VeiculoAgora[] }> => {
  const sessao = await erroDeSessao();
  if (sessao) return { configurado: true, erro: sessao, veiculos: [] };
  const chave = process.env.COBLI_API_KEY?.trim();
  if (!chave) return { configurado: false, erro: null, veiculos: [] };
  try {
    const dispositivos = await buscarCobli(chave, "/herbie-1.1/dash/device");
    const ocultos = ["308", "AYR", "DLA", "HRF", "KWV", "GKB"];
    const lista = (dispositivos?.devices ?? []).filter((d: any) => {
      const placa = normalizarPlaca(d?.vehicle?.license_plate);
      return placa && !ocultos.some((prefixo) => placa.startsWith(prefixo));
    });
    const veiculos = await Promise.all(lista.map(async (d: any): Promise<VeiculoAgora> => {
      const ultima = d.last_location ?? {};
      const velocidade = numeroOuNulo(ultima.speed);
      const tempo = numeroOuNulo(ultima.time);
      const lat = numeroOuNulo(ultima.latitude);
      const lng = numeroOuNulo(ultima.longitude);
      let localAtual: string | null = null;
      if (lat != null && lng != null) {
        try {
          const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16`, { headers: { "User-Agent": "SaidasNFS/1.0" } });
          if (resp.ok) {
            const geo: any = await resp.json();
            const a = geo?.address ?? {};
            localAtual = textoLimpo([a.road, a.house_number, a.suburb || a.neighbourhood, a.city || a.town || a.municipality].filter(Boolean).join(", ") || geo?.display_name, 160);
          }
        } catch { localAtual = null; }
      }
      return {
        placa: String(d.vehicle.license_plate),
        motorista: textoLimpo(d?.driver?.name, 80),
        andando: velocidade != null ? velocidade >= 5 : null,
        velocidadeKmh: velocidade != null ? Math.round(velocidade) : null,
        ignicaoLigada: typeof ultima.ignition_on === "boolean" ? ultima.ignition_on : null,
        ultimaPosicaoEm: tempo != null ? new Date(tempo * 1000).toISOString() : null,
        localAtual,
        mapaAtual: lat != null && lng != null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null,
      };
    }));
    veiculos.sort((a, b) => a.placa.localeCompare(b.placa));
    return { configurado: true, erro: null, veiculos };
  } catch (erro) {
    return { configurado: true, erro: mensagemErroCobli(erro), veiculos: [] };
  }
});
