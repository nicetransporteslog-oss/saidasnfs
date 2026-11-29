import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, Eye, LoaderCircle, RefreshCw, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LeitorDanfe, type ResultadoLeitura } from "@/components/LeitorDanfe";
import { baixarDataUrl, copiarTexto, lerCodigoBarras, urlParaCanvas } from "@/lib/imagem";
import { chaveResumida, soDigitos } from "@/lib/danfe";
import type { CodigoBarras, Listas } from "@/lib/viagens";

type Props = {
  codigos: CodigoBarras[];
  listas: Listas;
  onSalvar: (resultado: ResultadoLeitura) => void | Promise<void>;
  onAtualizar: (id: string, patch: Partial<CodigoBarras>) => void;
  onRemover: (id: string) => void;
};

/** Aba de códigos de barras: captura, biblioteca pesquisável e ações sobre cada recorte salvo. */
export function CodigosBarras({ codigos, listas, onSalvar, onAtualizar, onRemover }: Props) {
  const [busca, setBusca] = useState("");
  const [visualizando, setVisualizando] = useState<CodigoBarras | null>(null);
  const [reprocessando, setReprocessando] = useState("");

  const filtrados = useMemo(() => {
    const alvo = busca.trim().toLocaleUpperCase("pt-BR");
    return [...codigos]
      .filter((c) => !alvo || c.codigo.toLocaleUpperCase("pt-BR").includes(alvo) || (c.nf ?? "").toLocaleUpperCase("pt-BR").includes(alvo))
      .sort((a, b) => (b.criadoEm ?? "").localeCompare(a.criadoEm ?? ""));
  }, [codigos, busca]);

  const copiar = async (codigo: string) => {
    try { await copiarTexto(soDigitos(codigo) || codigo); toast.success("Código copiado"); }
    catch { toast.error("Não foi possível copiar o código."); }
  };

  const reprocessar = async (item: CodigoBarras) => {
    setReprocessando(item.id);
    try {
      const canvas = await urlParaCanvas(item.imagem);
      const codigo = await lerCodigoBarras(canvas);
      if (!codigo) { toast.error("Não foi possível reler este recorte. Capture a DANFE novamente."); return; }
      onAtualizar(item.id, { codigo, atualizadoEm: new Date().toISOString() });
      toast.success("Código relido com sucesso");
    } catch {
      toast.error("Não foi possível abrir o recorte salvo.");
    } finally {
      setReprocessando("");
    }
  };

  return (
    <div className="space-y-4">
      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <CardTitle className="font-display uppercase">Capturar código de barras</CardTitle>
        </CardHeader>
        <CardContent className="cartao-azul-corpo p-3">
          <LeitorDanfe
            listas={listas}
            somenteCodigo
            titulo="Código de barras"
            descricao="Fotografe com o celular, envie o arquivo ou cole a imagem. O número lido procura a nota/orçamento nos registros e marca como conferida na aba Notas."
            rotuloAplicar="Salvar e conferir registro"
            onAplicar={onSalvar}
          />
        </CardContent>
      </Card>

      <Card className="cartao-azul">
        <CardHeader className="cartao-azul-cabecalho">
          <CardTitle className="font-display uppercase">Códigos salvos <span className="ml-1 text-sm">({codigos.length})</span></CardTitle>
        </CardHeader>
        <CardContent className="cartao-azul-corpo space-y-3 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input className="pl-9" placeholder="Buscar por código ou nota..." value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          {filtrados.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Nenhum código salvo ainda.</p>
          ) : (
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {filtrados.map((item) => (
                <div key={item.id} className="space-y-2 rounded-lg border-2 bg-card p-2">
                  <img src={item.imagem} alt={`Recorte do código ${chaveResumida(item.codigo)}`} className="ocr-preview max-h-24" />
                  <div>
                    <p className="truncate font-mono text-xs font-bold" title={item.codigo}>{chaveResumida(item.codigo)}</p>
                    <p className="text-[10px] text-muted-foreground">{item.nf ? `NF ${item.nf} · ` : ""}{new Date(item.criadoEm).toLocaleString("pt-BR")}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Ver recorte" aria-label={`Ver recorte ${chaveResumida(item.codigo)}`} onClick={() => setVisualizando(item)}><Eye className="h-3.5 w-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Copiar código" aria-label={`Copiar código ${chaveResumida(item.codigo)}`} onClick={() => void copiar(item.codigo)}><Copy className="h-3.5 w-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Baixar recorte" aria-label={`Baixar recorte ${chaveResumida(item.codigo)}`} onClick={() => baixarDataUrl(item.imagem, `codigo-barras-${item.codigo}.jpg`)}><Download className="h-3.5 w-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Reprocessar recorte" aria-label={`Reprocessar recorte ${chaveResumida(item.codigo)}`} disabled={!!reprocessando} onClick={() => void reprocessar(item)}>
                      {reprocessando === item.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" title="Remover código" aria-label={`Remover código ${chaveResumida(item.codigo)}`} onClick={() => onRemover(item.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {visualizando && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-label="Recorte do código de barras" onClick={() => setVisualizando(null)}>
          <div className="w-full max-w-3xl space-y-2 rounded-xl border-2 border-primary bg-card p-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <Label>{chaveResumida(visualizando.codigo)}</Label>
              <Button size="sm" variant="ghost" onClick={() => setVisualizando(null)}>Fechar</Button>
            </div>
            <img src={visualizando.imagem} alt="Recorte ampliado do código de barras" className="w-full rounded-md bg-white" />
            <p className="break-all font-mono text-[11px] text-muted-foreground">{visualizando.codigo}</p>
          </div>
        </div>
      )}
    </div>
  );
}
