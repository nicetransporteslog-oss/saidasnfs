import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Columns3,
  Download,
  FileSpreadsheet,
  LayoutList,
  RefreshCw,
  Search,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { dadosPlaca, FROTA, normalizarPlaca } from "@/lib/frota";
import {
  agruparPorPlaca,
  agruparPorStatus,
  filtrosIniciais,
  filtrarViagens,
  gerarCsv,
  gerarXls,
  metaStatus,
  ordenarLinhas,
  resumirTorre,
  STATUS_OPERACAO,
  statusOperacao,
  type ChaveOrdem,
  type ColunaKanban,
  type DirecaoOrdem,
  type FiltrosTorre,
  type Periodo,
  type StatusOperacao,
} from "@/lib/torre";
import { kg, nfsValidas, pesoViagem, type Viagem } from "@/lib/viagens";

const PERIODOS: Array<{ id: Periodo; rotulo: string }> = [
  { id: "todos", rotulo: "Todos" },
  { id: "hoje", rotulo: "Hoje" },
  { id: "7dias", rotulo: "7 dias" },
  { id: "30dias", rotulo: "30 dias" },
  { id: "mes", rotulo: "Este mês" },
];

const COLUNAS_TABELA: Array<{ titulo: string; chave?: ChaveOrdem; alinhar?: "right" }> = [
  { titulo: "Data", chave: "data" },
  { titulo: "Placa", chave: "placa" },
  { titulo: "Status", chave: "status" },
  { titulo: "Carga / Produto", chave: "produto" },
  { titulo: "Motorista", chave: "motorista" },
  { titulo: "NFs", chave: "nfs", alinhar: "right" },
  { titulo: "Peso", chave: "peso", alinhar: "right" },
  { titulo: "Cliente / Destino" },
];

const fmtData = (d: string) => d.split("-").reverse().slice(0, 2).join("/");

type Props = {
  vs: Viagem[];
  carregando: boolean;
  onEditar: (v: Viagem) => void;
};

type Visualizacao = "placas" | "status" | "tabela";

function baixar(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function TorreDeControle({ vs, carregando, onEditar }: Props) {
  const [filtros, setFiltros] = useState<FiltrosTorre>(filtrosIniciais);
  const [visualizacao, setVisualizacao] = useState<Visualizacao>("placas");
  const [mostrarVazias, setMostrarVazias] = useState(false);
  const [ordem, setOrdem] = useState<{ chave: ChaveOrdem; direcao: DirecaoOrdem }>({
    chave: "data",
    direcao: "desc",
  });

  const setF = <K extends keyof FiltrosTorre>(chave: K, valor: FiltrosTorre[K]) =>
    setFiltros((anterior) => ({ ...anterior, [chave]: valor }));

  const placas = useMemo(() => {
    const doHistorico = vs.map((v) => dadosPlaca(v.veiculo).placa);
    return [...new Set([...FROTA.map((p) => p.placa), ...doHistorico])].sort((a, b) =>
      a.localeCompare(b, "pt-BR"),
    );
  }, [vs]);

  const clientes = useMemo(
    () =>
      [
        ...new Set(
          vs
            .flatMap((v) => [v.produto, ...v.nfs.flatMap((n) => [n.cliente, n.local])])
            .map((valor) => valor.trim().toUpperCase())
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [vs],
  );

  const linhas = useMemo(() => filtrarViagens(vs, filtros), [vs, filtros]);
  const resumo = useMemo(() => resumirTorre(linhas), [linhas]);
  const colunasPlaca = useMemo(
    () => agruparPorPlaca(linhas, { mostrarVazias, placaSelecionada: filtros.placa }),
    [linhas, mostrarVazias, filtros.placa],
  );
  const colunasStatus = useMemo(() => agruparPorStatus(linhas), [linhas]);
  const linhasOrdenadas = useMemo(
    () => ordenarLinhas(linhas, ordem.chave, ordem.direcao),
    [linhas, ordem],
  );

  const alternarOrdem = (chave: ChaveOrdem) =>
    setOrdem((anterior) => ({
      chave,
      direcao: anterior.chave === chave && anterior.direcao === "desc" ? "asc" : "desc",
    }));

  if (carregando) return <TorreSkeleton />;

  return (
    <section className="space-y-4" aria-label="Torre de controle de cargas">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-2xl font-bold uppercase tracking-wide">
          Torre de controle
        </h2>
        <Badge className="bg-emerald-600 text-white">Ao vivo</Badge>
        <span className="ml-auto text-xs text-muted-foreground">
          Recorte atual · {resumo.cargas} carga(s)
        </span>
      </div>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Período
            </span>
            {PERIODOS.map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant={filtros.periodo === p.id ? "default" : "outline"}
                className="h-8 px-3 text-xs"
                onClick={() => setF("periodo", p.id)}
              >
                {p.rotulo}
              </Button>
            ))}
            <span className="ml-auto text-[11px] text-muted-foreground">
              Use as datas para um recorte específico
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1">
              <Label htmlFor="torre-de">De</Label>
              <Input
                id="torre-de"
                type="date"
                className="h-10 bg-card"
                value={filtros.de}
                onChange={(e) => {
                  setF("de", e.target.value);
                  setF("periodo", "personalizado");
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="torre-ate">Até</Label>
              <Input
                id="torre-ate"
                type="date"
                className="h-10 bg-card"
                value={filtros.ate}
                onChange={(e) => {
                  setF("ate", e.target.value);
                  setF("periodo", "personalizado");
                }}
              />
            </div>
            <div className="space-y-1">
              <Label>Placa / Veículo</Label>
              <Select
                value={filtros.placa || "todas"}
                onValueChange={(v) => setF("placa", v === "todas" ? "" : v)}
              >
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as placas</SelectItem>
                  {placas.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select
                value={filtros.status}
                onValueChange={(v) => setF("status", v as StatusOperacao | "todos")}
              >
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os status</SelectItem>
                  {STATUS_OPERACAO.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Cliente / Destino</Label>
              <Select value={filtros.cliente} onValueChange={(v) => setF("cliente", v)}>
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {clientes.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="torre-busca">Busca instantânea</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="torre-busca"
                  className="h-10 bg-card pl-9"
                  placeholder="Placa, NF ou carga"
                  value={filtros.busca}
                  onChange={(e) => setF("busca", e.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setFiltros(filtrosIniciais)}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Limpar filtros
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex h-full flex-col justify-between gap-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Total de cargas
              </p>
              <Truck className="h-4 w-4 text-primary" />
            </div>
            <p className="font-display text-3xl font-bold leading-none">{resumo.cargas}</p>
            <p className="text-[11px] text-muted-foreground">no recorte selecionado</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex h-full flex-col justify-between gap-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Peso total
              </p>
              <Badge variant="outline" className="text-[10px]">
                NFs válidas
              </Badge>
            </div>
            <p className="font-display text-3xl font-bold leading-none">{kg(resumo.peso)}</p>
            <p className="text-[11px] text-muted-foreground">somente notas que entram no cálculo</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex h-full flex-col justify-between gap-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                NFs / Documentos
              </p>
              <FileSpreadsheet className="h-4 w-4 text-primary" />
            </div>
            <p className="font-display text-3xl font-bold leading-none">{resumo.nfs}</p>
            <p className="text-[11px] text-muted-foreground">
              {resumo.documentos} anexo(s) entre fotos, romaneios e NFs assinadas
            </p>
          </CardContent>
        </Card>
        <Card className="sm:col-span-2 xl:col-span-1">
          <CardContent className="flex h-full flex-col justify-between gap-2 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Distribuição por status
            </p>
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label="Distribuição por status de operação"
            >
              {STATUS_OPERACAO.map((s) => {
                const quantidade = resumo.status[s.id];
                if (!quantidade) return null;
                return (
                  <div
                    key={s.id}
                    style={{
                      width: `${(quantidade / Math.max(resumo.cargas, 1)) * 100}%`,
                      backgroundColor: s.cor,
                    }}
                    title={`${s.label}: ${quantidade}`}
                  />
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
              {STATUS_OPERACAO.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-1">
                  <span className="flex min-w-0 items-center gap-1.5 truncate text-muted-foreground">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: s.cor }}
                    />
                    {s.label}
                  </span>
                  <span className="font-semibold">{resumo.status[s.id]}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex w-full rounded-lg border bg-card p-1 sm:w-auto"
          role="tablist"
          aria-label="Visualização da torre"
        >
          {(
            [
              ["placas", "Kanban por Placa", Columns3],
              ["status", "Kanban por Status", LayoutList],
              ["tabela", "Tabela", FileSpreadsheet],
            ] as const
          ).map(([id, rotulo, Icone]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={visualizacao === id}
              onClick={() => setVisualizacao(id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors sm:flex-none ${visualizacao === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
            >
              <Icone className="h-4 w-4" /> {rotulo}
            </button>
          ))}
        </div>
        {visualizacao === "placas" && (
          <label className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs">
            <Switch
              checked={mostrarVazias}
              onCheckedChange={setMostrarVazias}
              aria-label="Exibir placas sem lançamentos"
            />
            Exibir placas sem lançamentos
          </label>
        )}
      </div>

      {linhas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertCircle className="h-8 w-8 text-muted-foreground" />
            <div>
              <p className="font-semibold">Nenhuma carga encontrada para os filtros selecionados</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {vs.length === 0
                  ? "Cadastre a primeira carga na aba Cadastro."
                  : "Ajuste o período ou limpe os filtros para ver outros registros."}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setFiltros(filtrosIniciais)}>
              Limpar filtros
            </Button>
          </CardContent>
        </Card>
      ) : visualizacao === "placas" ? (
        <Quadro columns={colunasPlaca} onEditar={onEditar} />
      ) : visualizacao === "status" ? (
        <Quadro columns={colunasStatus} onEditar={onEditar} />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                baixar("cargas-filtradas.csv", gerarCsv(linhasOrdenadas), "text/csv;charset=utf-8")
              }
            >
              <Download className="h-4 w-4" /> CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                baixar(
                  "cargas-filtradas.xls",
                  gerarXls(linhasOrdenadas),
                  "application/vnd.ms-excel;charset=utf-8",
                )
              }
            >
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </Button>
          </div>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  {COLUNAS_TABELA.map((coluna) => (
                    <th
                      key={coluna.titulo}
                      className={`whitespace-nowrap px-3 py-2 ${coluna.alinhar === "right" ? "text-right" : "text-left"}`}
                    >
                      {coluna.chave ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 hover:text-foreground"
                          onClick={() => alternarOrdem(coluna.chave!)}
                        >
                          {coluna.titulo}
                          {ordem.chave === coluna.chave &&
                            (ordem.direcao === "asc" ? (
                              <ArrowUp className="h-3 w-3" />
                            ) : (
                              <ArrowDown className="h-3 w-3" />
                            ))}
                        </button>
                      ) : (
                        coluna.titulo
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhasOrdenadas.map((v) => {
                  const dados = dadosPlaca(v.veiculo);
                  const meta = metaStatus(statusOperacao(v));
                  const destinos = [
                    ...new Set(
                      v.nfs
                        .flatMap((n) => [n.cliente, n.local])
                        .map((d) => d.trim())
                        .filter(Boolean),
                    ),
                  ];
                  return (
                    <tr key={v.id} className="border-t align-middle hover:bg-muted/40">
                      <td className="whitespace-nowrap px-3 py-2">{fmtData(v.data)}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold"
                          style={{ backgroundColor: `${dados.cor}1F`, color: dados.cor }}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: dados.cor }}
                          />
                          {dados.placa}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{ backgroundColor: `${meta.cor}1F`, color: meta.cor }}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2">{v.produto || "—"}</td>
                      <td className="px-3 py-2">{v.motorista || "—"}</td>
                      <td className="px-3 py-2 text-right">{nfsValidas(v).length}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                        {kg(pesoViagem(v))}
                      </td>
                      <td
                        className="max-w-[16rem] truncate px-3 py-2 text-muted-foreground"
                        title={destinos.join(" · ")}
                      >
                        {destinos.join(" · ") || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 bg-muted/40 font-bold">
                <tr>
                  <td className="px-3 py-3" colSpan={5}>
                    Totais do recorte ({resumo.cargas} carga(s))
                  </td>
                  <td className="px-3 py-3 text-right">{resumo.nfs}</td>
                  <td className="px-3 py-3 text-right">{kg(resumo.peso)}</td>
                  <td className="px-3 py-3" />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground">
            A exportação respeita os filtros e a ordenação ativos.
          </p>
        </div>
      )}
    </section>
  );
}

function Quadro({ columns, onEditar }: { columns: ColunaKanban[]; onEditar: (v: Viagem) => void }) {
  return (
    <div className="flex snap-x gap-3 overflow-x-auto pb-2" role="list">
      {columns.map((coluna) => {
        const cor = coluna.destaque ? coluna.cor : "#CBD5E1";
        return (
          <div
            key={coluna.id}
            role="listitem"
            className="flex w-[86vw] shrink-0 snap-start flex-col overflow-hidden rounded-xl border bg-card shadow-sm sm:w-72"
            style={{ borderTop: `4px solid ${cor}` }}
          >
            <div
              className="flex items-start justify-between gap-2 border-b px-3 py-2"
              style={{ backgroundColor: coluna.destaque ? `${cor}14` : undefined }}
            >
              <div className="min-w-0">
                <p
                  className="truncate font-display text-lg font-bold leading-tight"
                  style={{ color: coluna.destaque ? cor : "#64748B" }}
                >
                  {coluna.titulo}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">{coluna.subtitulo}</p>
              </div>
              {coluna.destaque ? (
                <span
                  className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: cor }}
                >
                  com dados
                </span>
              ) : (
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                  vazia
                </span>
              )}
            </div>
            <div className="max-h-[30rem] min-h-[7rem] space-y-2 overflow-y-auto p-2">
              {coluna.registros.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Sem lançamentos neste recorte
                </p>
              ) : (
                coluna.registros.map((v) => (
                  <CartaoCarga key={v.id} viagem={v} onEditar={onEditar} />
                ))
              )}
            </div>
            <div className="mt-auto grid grid-cols-3 divide-x border-t bg-muted/40 px-1 py-2 text-center text-[11px]">
              <div>
                <p className="uppercase text-muted-foreground">Cargas</p>
                <p className="font-bold">{coluna.cargas}</p>
              </div>
              <div>
                <p className="uppercase text-muted-foreground">NFs</p>
                <p className="font-bold">{coluna.nfs}</p>
              </div>
              <div>
                <p className="uppercase text-muted-foreground">Peso</p>
                <p className="font-bold">{kg(coluna.peso)}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CartaoCarga({ viagem, onEditar }: { viagem: Viagem; onEditar: (v: Viagem) => void }) {
  const dados = dadosPlaca(viagem.veiculo);
  const meta = metaStatus(statusOperacao(viagem));
  return (
    <article className="rounded-lg border bg-background p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {viagem.produto || "Carga"} · {fmtData(viagem.data)}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {viagem.motorista || "Sem motorista"}
          </p>
        </div>
        <span
          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold"
          style={{ backgroundColor: `${dados.cor}1F`, color: dados.cor }}
        >
          {dados.placa}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{nfsValidas(viagem).length} NF(s)</span>
        <span className="font-semibold">{kg(pesoViagem(viagem))}</span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
        <span
          className="truncate rounded-full px-2 py-0.5 text-[10px] font-semibold"
          style={{ backgroundColor: `${meta.cor}1F`, color: meta.cor }}
        >
          {meta.label}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 px-2 text-[11px]"
          onClick={() => onEditar(viagem)}
        >
          Editar
        </Button>
      </div>
    </article>
  );
}

function TorreSkeleton() {
  return (
    <section className="space-y-4" role="status" aria-label="Carregando torre de controle">
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <Card>
        <CardContent className="space-y-3 p-4">
          <Skeleton className="h-8 w-full max-w-md" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-64 w-[86vw] shrink-0 sm:w-72" />
        ))}
      </div>
      <span className="sr-only">Carregando cargas...</span>
    </section>
  );
}
