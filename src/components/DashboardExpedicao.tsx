import { useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, ComposedChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { contaNf, formatarPlaca, kg, nfsValidas, pesoPorCaminhao, pesoPorDia, pesoPorProduto, pesoViagem, type Viagem } from "@/lib/viagens";

/** Dashboard escuro no formato do arquivo dashboard_saidas_junho2026.html. */
const COR = {
  texto: "#ffffff", dim: "#ffffff", laranja: "#ff8a3d", laranja2: "#ffb35c",
  aco: "#8fa3b0", ok: "#3ddc97", warn: "#f2c94c", ruim: "#ff5c5c", grid: "rgba(255,255,255,0.06)",
};

const fmt = (n: number, dec = 0) => Number(n).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const fmtKg = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2).replace(".", ",")} Mkg` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(".", ",")} t` : `${fmt(n)} kg`;
const texto = (s: string) => String(s ?? "").trim().toUpperCase() || "SEM INFORMAÇÃO";
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dica = { contentStyle: { background: "#141a22", border: "1px solid #26303c", borderRadius: 8, color: "#ffffff", fontSize: 12 }, labelStyle: { color: "#ffffff" }, itemStyle: { color: "#ffffff" } };

type ClienteLinha = { empresa: string; peso: number; nfs: number; qtde: number };
type ChaveOrdem = keyof ClienteLinha;

function Painel({ titulo, hint, children }: { titulo: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="dash-painel">
      <div className="dash-painel-cabecalho">
        <h3>{titulo}</h3>
        {hint && <span>{hint}</span>}
      </div>
      {children}
    </section>
  );
}

export default function DashboardExpedicao({ viagens }: { viagens: Viagem[] }) {
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<{ chave: ChaveOrdem; dir: 1 | -1 }>({ chave: "peso", dir: -1 });

  const dados = useMemo(() => {
    const notas = viagens.flatMap((v) => nfsValidas(v).map((n) => ({ v, n })));
    const todas = viagens.flatMap((v) => v.nfs.map((n) => ({ v, n })));
    const totalPeso = viagens.reduce((s, v) => s + pesoViagem(v), 0);
    const totalQtde = notas.reduce((s, { n }) => s + (Number(n.qtde) || 0), 0);
    const totalNfs = notas.length;
    const motoristas = new Set(viagens.map((v) => texto(v.motorista)).filter((m) => m !== "SEM INFORMAÇÃO")).size;
    const veiculos = new Set(viagens.map((v) => formatarPlaca(v.veiculo)).filter(Boolean)).size;
    const conferencia = totalNfs ? (notas.filter(({ n }) => n.conferida).length / totalNfs) * 100 : 0;

    const clientes = new Map<string, ClienteLinha>();
    for (const { n } of notas) {
      const empresa = texto(n.cliente);
      const e = clientes.get(empresa) ?? { empresa, peso: 0, nfs: 0, qtde: 0 };
      e.peso += Number(n.peso) || 0;
      e.nfs += 1;
      e.qtde += Number(n.qtde) || 0;
      clientes.set(empresa, e);
    }
    const porCliente = [...clientes.values()].sort((a, b) => b.peso - a.peso);

    const motoristaMap = new Map<string, { motorista: string; peso: number; nfs: number; viagens: number }>();
    for (const v of viagens) {
      const motorista = texto(v.motorista);
      const e = motoristaMap.get(motorista) ?? { motorista, peso: 0, nfs: 0, viagens: 0 };
      e.peso += pesoViagem(v);
      e.nfs += nfsValidas(v).length;
      e.viagens += 1;
      motoristaMap.set(motorista, e);
    }
    const porMotorista = [...motoristaMap.values()].sort((a, b) => b.peso - a.peso);

    const statusMap = new Map<string, number>();
    for (const { n } of todas) {
      const s = !contaNf(n) ? n.tipo.toUpperCase()
        : n.conferida && n.assinada ? "SIM"
        : n.conferida ? "ANDAMENTO"
        : "NÃO ASSINOU";
      statusMap.set(s, (statusMap.get(s) ?? 0) + 1);
    }
    const coresStatus: Record<string, string> = {
      SIM: COR.ok, ANDAMENTO: COR.warn, "NÃO ASSINOU": COR.ruim,
      REAGENDADA: COR.aco, CANCELADA: COR.ruim, "DEVOLUÇÃO": COR.laranja2,
    };
    const status = [...statusMap.entries()]
      .map(([nome, valor]) => ({ nome, valor, cor: coresStatus[nome] ?? COR.laranja }))
      .sort((a, b) => b.valor - a.valor);

    const porDia = pesoPorDia(viagens);
    const porProduto = pesoPorProduto(viagens);
    const porVeiculo = pesoPorCaminhao(viagens).sort((a, b) => b.viagens - a.viagens || b.peso - a.peso);

    return { notas, totalPeso, totalQtde, totalNfs, motoristas, veiculos, conferencia,
      porCliente, porMotorista, status, porDia, porProduto, porVeiculo };
  }, [viagens]);

  const linhas = useMemo(() => {
    const q = busca.trim().toLocaleLowerCase("pt-BR");
    return dados.porCliente
      .filter((c) => !q || c.empresa.toLocaleLowerCase("pt-BR").includes(q))
      .sort((a, b) => {
        const av = a[ordem.chave]; const bv = b[ordem.chave];
        return typeof av === "string" && typeof bv === "string"
          ? ordem.dir * av.localeCompare(bv, "pt-BR")
          : ordem.dir * ((av as number) - (bv as number));
      });
  }, [dados.porCliente, busca, ordem]);

  const alternarOrdem = (chave: ChaveOrdem) =>
    setOrdem((o) => ({ chave, dir: o.chave === chave ? (o.dir === -1 ? 1 : -1) : -1 }));
  const maxCliente = Math.max(...dados.porCliente.map((c) => c.peso), 1);

  return (
    <div className="dash-exp">
      <header className="dash-exp-topbar">
        <div className="dash-exp-marca">
          <span className="dash-exp-selo">SA</span>
          <div>
            <h1>Dashboard de Expedição &amp; Transporte</h1>
            <p>Saídas · dados do período filtrado</p>
          </div>
        </div>
        <span className="dash-exp-periodo"><i /> Filtros do painel aplicados</span>
      </header>

      <div className="dash-exp-corpo">
        <div className="dash-kpis">
          {[
            { rotulo: "Peso Total Transportado", valor: fmt(dados.totalPeso), unidade: "kg", rodape: `${fmt(dados.totalPeso / 1000, 1)} toneladas no período` },
            { rotulo: "Notas Fiscais", valor: fmt(dados.totalNfs), unidade: "NFs", rodape: `${fmt(dados.totalQtde)} volumes movimentados` },
            { rotulo: "Viagens Realizadas", valor: fmt(viagens.length), unidade: "viagens", rodape: `${fmtKg(dados.totalPeso / Math.max(viagens.length, 1))} em média por viagem` },
            { rotulo: "Motoristas Ativos", valor: fmt(dados.motoristas), unidade: "", rodape: `${dados.veiculos} veículos em operação` },
            { rotulo: "Clientes Atendidos", valor: fmt(dados.porCliente.length), unidade: "", rodape: "empresas distintas no período" },
            { rotulo: "Taxa de Conferência", valor: `${fmt(dados.conferencia, 1)}%`, unidade: "", rodape: "NFs conferidas / total de NFs" },
          ].map((k) => (
            <div key={k.rotulo} className="dash-kpi">
              <p className="dash-kpi-rotulo">{k.rotulo}</p>
              <p className="dash-kpi-valor">{k.valor}<span>{k.unidade}</span></p>
              <p className="dash-kpi-rodape">{k.rodape}</p>
            </div>
          ))}
        </div>

        <div className="dash-grade dash-grade-2">
          <Painel titulo="Peso Transportado por Dia (kg)" hint="barra = peso · linha = viagens">
            <div className="dash-grafico altura-280">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dados.porDia} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={COR.grid} vertical={false} />
                  <XAxis dataKey="data" tickFormatter={diaCurto} tick={{ fill: "#ffffff", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="peso" tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fill: "#ffffff", fontSize: 10 }} axisLine={false} tickLine={false} width={42} />
                  <YAxis yAxisId="viagens" orientation="right" allowDecimals={false} tick={{ fill: "#ffffff", fontSize: 10 }} axisLine={false} tickLine={false} width={28} />
                  <Tooltip {...dica} formatter={(valor: number, nome: string) => [nome === "Viagens" ? fmt(valor) : fmt(valor, 2), nome]} />
                  <Legend wrapperStyle={{ color: "#ffffff", fontSize: 11 }} />
                  <Bar yAxisId="peso" dataKey="peso" name="Peso (kg)" fill="rgba(255,138,61,0.55)" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="viagens" type="monotone" dataKey="viagens" name="Viagens" stroke={COR.aco} strokeWidth={2} dot={{ r: 2.5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Painel>

          <Painel titulo="Status de Conferência das NFs" hint="% do total de notas">
            <div className="dash-grafico altura-280">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={dados.status} dataKey="valor" nameKey="nome" innerRadius="62%" outerRadius="86%" stroke="#141a22" strokeWidth={3}>
                    {dados.status.map((s) => <Cell key={s.nome} fill={s.cor} />)}
                  </Pie>
                  <Tooltip {...dica} formatter={(valor: number, nome: string) => [`${fmt(valor)} ${valor === 1 ? "nota" : "notas"}`, nome]} />
                  <Legend wrapperStyle={{ color: "#ffffff", fontSize: 10 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Painel>
        </div>

        <div className="dash-grade dash-grade-3">
          <Painel titulo="Peso por Cliente — Top 15" hint="kg transportados">
            <div className="dash-grafico altura-320">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dados.porCliente.slice(0, 15)} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={COR.grid} horizontal={false} />
                  <XAxis type="number" tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fill: "#ffffff", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="empresa" width={112} tick={{ fill: "#ffffff", fontSize: 9.5 }} axisLine={false} tickLine={false} />
                  <Tooltip {...dica} formatter={(valor: number) => [fmt(valor, 2), "Peso (kg)"]} />
                  <Bar dataKey="peso" fill={COR.laranja} radius={[0, 4, 4, 0]} barSize={13} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Painel>

          <Painel titulo="Peso por Motorista" hint="kg transportados">
            <div className="dash-grafico altura-320">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dados.porMotorista.slice(0, 15)} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={COR.grid} horizontal={false} />
                  <XAxis type="number" tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fill: "#ffffff", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="motorista" width={92} tick={{ fill: "#ffffff", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip {...dica} formatter={(valor: number, _nome: string, props: { payload?: { viagens?: number } }) => [fmt(valor, 2), `Peso (kg) · ${props.payload?.viagens ?? 0} viagem(ns)`]} />
                  <Bar dataKey="peso" fill={COR.aco} radius={[0, 4, 4, 0]} barSize={13} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Painel>

          <Painel titulo="Mix de Produto" hint="% do peso total">
            <div className="dash-grafico altura-320">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={dados.porProduto} dataKey="peso" nameKey="produto" outerRadius="76%" stroke="#141a22" strokeWidth={3}>
                    {dados.porProduto.map((p, i) => <Cell key={p.produto} fill={[COR.laranja, COR.aco, COR.warn, COR.ok][i % 4]} />)}
                  </Pie>
                  <Tooltip {...dica} formatter={(valor: number) => fmtKg(valor)} />
                  <Legend wrapperStyle={{ color: "#ffffff", fontSize: 10 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Painel>
        </div>

        <Painel titulo="Caminhões com mais viagens — Top 15" hint="viagens no topo · peso em kg na barra">
          <div className="dash-grafico altura-280">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dados.porVeiculo.slice(0, 15)} margin={{ top: 24, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={COR.grid} vertical={false} />
                <XAxis dataKey="veiculo" tick={{ fill: "#ffffff", fontSize: 9.5, textAnchor: "end" }} interval={0} height={52} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} tick={{ fill: "#ffffff", fontSize: 10 }} axisLine={false} tickLine={false} width={42} />
                <Tooltip {...dica} formatter={(valor: number, _nome: string, props: { payload?: { viagens?: number; nfs?: number } }) => [fmt(valor, 2), `Peso (kg) · ${props.payload?.viagens ?? 0} viagem(ns) · ${props.payload?.nfs ?? 0} NFs`]} />
                <Bar dataKey="peso" fill="rgba(255,138,61,0.7)" radius={[5, 5, 0, 0]} maxBarSize={34}>
                  <LabelList dataKey="viagens" position="top" fill="#ffffff" fontSize={11} fontWeight={700} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Painel>

        <Painel titulo="Ranking Completo de Clientes por Peso Transportado" hint={`${linhas.length} cliente(s)`}>
          <div className="dash-tabela-controles">
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente..." aria-label="Buscar cliente" />
          </div>
          <div className="dash-tabela-rolagem">
            <table className="dash-tabela">
              <thead>
                <tr>
                  <th onClick={() => alternarOrdem("empresa")}>Cliente</th>
                  <th className="num" onClick={() => alternarOrdem("peso")}>Peso (kg)</th>
                  <th className="num" onClick={() => alternarOrdem("nfs")}>NFs</th>
                  <th className="num" onClick={() => alternarOrdem("qtde")}>Qtde. Volumes</th>
                  <th>Participação</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((c) => (
                  <tr key={c.empresa}>
                    <td>{c.empresa}</td>
                    <td className="num">{fmt(c.peso, 2)}</td>
                    <td className="num">{fmt(c.nfs)}</td>
                    <td className="num">{fmt(c.qtde)}</td>
                    <td>
                      <div className="dash-barra-linha">
                        <span className="dash-barra"><i style={{ width: `${(c.peso / maxCliente) * 100}%` }} /></span>
                        <span className="dash-barra-pct">{dados.totalPeso ? fmt((c.peso / dados.totalPeso) * 100, 1) : "0,0"}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                {linhas.length === 0 && <tr><td colSpan={5} className="dash-vazio">Nenhum cliente encontrado.</td></tr>}
              </tbody>
            </table>
          </div>
        </Painel>
      </div>
    </div>
  );
}
