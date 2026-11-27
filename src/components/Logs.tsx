import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, ScrollText, BrushCleaning } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListaSuspensa } from "@/components/campos";
import { carregarLogs, type LogSistema } from "@/lib/logs";
import { fmtMes, mesDeRotulo } from "@/lib/datas";

const quando = (iso: string) => Number.isNaN(new Date(iso).getTime())
  ? iso
  : new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

const ehExclusao = (l: LogSistema) =>
  l.tipo === "EXCLUSAO" || /exclui|removeu|remov|apag/i.test(l.acao);

export function Logs({ ativo }: { ativo?: boolean }) {
  const [logs, setLogs] = useState<LogSistema[]>([]);
  const [busca, setBusca] = useState("");
  const [usuario, setUsuario] = useState("");
  const [mes, setMes] = useState("todos");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  const atualizar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try { setLogs(await carregarLogs()); }
    catch { setErro("Não foi possível carregar os logs do sistema."); }
    finally { setCarregando(false); }
  }, []);

  useEffect(() => { if (ativo !== false) void atualizar(); }, [ativo, atualizar]);

  const usuarios = useMemo(
    () => [...new Set(logs.map((l) => l.usuario).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" })),
    [logs],
  );
  const meses = useMemo(
    () => [...new Set(logs.map((l) => l.criado_em.slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort().reverse(),
    [logs],
  );

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    return logs.filter((l) => {
      if (usuario && l.usuario !== usuario) return false;
      if (mes !== "todos" && !l.criado_em.startsWith(mes)) return false;
      if (!termo) return true;
      return [l.usuario, l.acao, l.detalhes].some((campo) =>
        campo.toLocaleLowerCase("pt-BR").includes(termo),
      );
    });
  }, [logs, busca, usuario, mes]);

  return (
    <Card>
      <CardHeader className="gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 font-display uppercase">
          <ScrollText className="h-5 w-5" /> Logs do sistema
        </CardTitle>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{filtrados.length} de {logs.length}</span>
          <Button size="sm" variant="outline" onClick={() => void atualizar()} disabled={carregando} title="Atualizar logs">
            <RefreshCw className={`h-4 w-4 ${carregando ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-4">
        <div className="grid gap-3 md:grid-cols-[1fr_220px_220px] xl:grid-cols-[1fr_300px_300px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" style={{ width: "clamp(12px,calc(0.6vw + 8px),16px)", height: "clamp(12px,calc(0.6vw + 8px),16px)" }} aria-label="Pesquisar logs" />
            <Input
              className="h-11 pl-9 pr-9"
              style={{ fontSize: "clamp(11px,calc(0.7vw + 7px),14px)" }}
              placeholder="Pesquisar por usuário, ação ou detalhe..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              aria-label="Pesquisar logs do sistema"
            />
            {busca && (
              <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setBusca("")} title="Limpar pesquisa" aria-label="Limpar pesquisa"><BrushCleaning style={{ width: "clamp(12px,calc(0.6vw + 8px),16px)", height: "clamp(12px,calc(0.6vw + 8px),16px)" }} /></button>
            )}
          </div>
          <ListaSuspensa
            valor={usuario}
            opcoes={usuarios}
            aoMudar={setUsuario}
            placeholder="Todos os usuários"
            rotuloBusca="Pesquisar usuário..."
            ariaLabel="Filtrar por usuário"
          />
          <ListaSuspensa
            valor={mes === "todos" ? "" : fmtMes(mes)}
            opcoes={meses.map(fmtMes)}
            aoMudar={(v) => setMes(v ? mesDeRotulo(v) : "todos")}
            placeholder="Todos os meses"
            rotuloBusca="Pesquisar mês..."
            ariaLabel="Filtrar por mês"
          />
        </div>

        {erro && <p className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{erro}</p>}
        {carregando && logs.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Carregando...</p>}
        {!carregando && filtrados.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma mudança encontrada.</p>
        )}

        <div className="space-y-2">
          {filtrados.map((l) => {
            const exclusao = ehExclusao(l);
            return (
              <div
                key={l.id}
                className={`rounded-lg border p-3 ${exclusao
                  ? "border-red-500/50 border-l-4 border-l-red-500 bg-red-500/10"
                  : "border-border bg-card"}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <p className={`text-sm font-bold ${exclusao ? "text-red-300" : "text-foreground"}`}>
                      {exclusao && "🗑 "}{l.acao}
                    </p>
                    <p className={`text-xs font-semibold uppercase ${exclusao ? "text-red-300/80" : "text-primary"}`}>
                      {l.usuario}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground sm:whitespace-nowrap">{quando(l.criado_em)}</span>
                </div>
                {l.detalhes && (
                  <p className={`mt-2 break-words text-xs ${exclusao ? "font-semibold text-red-300" : "text-muted-foreground"}`}>
                    {l.detalhes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
