import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { BotaoLimpar } from "@/components/BotaoLimpar";
import { EnderecoCampos } from "@/components/EnderecoCampos";
import { PlacaVeiculo } from "@/components/Identificacao";
import { ListaSuspensa } from "@/components/campos";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registrarLog } from "@/lib/logs";
import { ACEITA_PLANILHA, baixarCsv, baixarXlsx, lerPlanilha } from "@/lib/planilha";
import {
  chaveEndereco,
  compararComLocais,
  enderecoCompleto,
  enderecosParaCsv,
  linkMapsParada,
  modeloCsv,
  normalizarChave,
  novoIdEndereco,
  parseCsvEnderecos,
  type EnderecoEntrega,
  type SituacaoEndereco,
} from "@/lib/enderecos";
import { formatarPlaca, type Listas } from "@/lib/viagens";
import {
  editorEnderecoDe,
  editorEnderecoVazio,
  enderecoDoEditor,
  type EditorEndereco,
} from "@/lib/enderecos-editor";

type Props = {
  enderecos: EnderecoEntrega[];
  setEnderecos: Dispatch<SetStateAction<EnderecoEntrega[]>>;
  listas: Listas;
  onAdicionarLocal?: (valor: string) => void;
};

const SITUACOES: Record<SituacaoEndereco, { rotulo: string; classe: string; Icone: typeof CheckCircle2 }> = {
  "na-lista": { rotulo: "Na lista", classe: "bg-emerald-100 text-emerald-800", Icone: CheckCircle2 },
  aproximado: { rotulo: "Aproximado", classe: "bg-amber-100 text-amber-800", Icone: AlertTriangle },
  fora: { rotulo: "Fora da lista", classe: "bg-red-100 text-red-800", Icone: XCircle },
  "sem-local": { rotulo: "Sem local", classe: "bg-slate-200 text-slate-700", Icone: MapPin },
  "sem-endereco": { rotulo: "Sem endereço", classe: "bg-sky-100 text-sky-800", Icone: MapPin },
};

const ROTULOS_STATUS = ["Na lista", "Aproximado", "Fora da lista", "Sem local", "Sem endereço"];

const statusDeRotulo = (rotulo: string): SituacaoEndereco | "" => {
  if (rotulo === "Na lista") return "na-lista";
  if (rotulo === "Aproximado") return "aproximado";
  if (rotulo === "Fora da lista") return "fora";
  if (rotulo === "Sem local") return "sem-local";
  if (rotulo === "Sem endereço") return "sem-endereco";
  return "";
};

const rotuloDeStatus = (situacao: SituacaoEndereco) => SITUACOES[situacao].rotulo;

function Selo({ situacao }: { situacao: SituacaoEndereco }) {
  const { rotulo, classe, Icone } = SITUACOES[situacao];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${classe}`}>
      <Icone className="h-3 w-3" aria-hidden="true" />{rotulo}
    </span>
  );
}

function Indicador({ rotulo, valor, detalhe, cor }: { rotulo: string; valor: number; detalhe: string; cor: string }) {
  return (
    <div className="cartao-azul cartao-painel flex min-w-0 items-center gap-2.5 p-3">
      <span className={`h-10 w-1.5 shrink-0 rounded-full ${cor}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-[10px] font-black uppercase tracking-wide text-muted-foreground">{rotulo}</p>
        <p className="font-display text-2xl font-black leading-tight">{valor}</p>
        <p className="truncate text-[10px] text-muted-foreground">{detalhe}</p>
      </div>
    </div>
  );
}



const manualVazio = { placa: "", local: "", endereco: "", cidade: "", uf: "", cliente: "" };

export default function Enderecos({ enderecos, setEnderecos, listas, onAdicionarLocal }: Props) {
  const [busca, setBusca] = useState("");
  const [filtroPlaca, setFiltroPlaca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<SituacaoEndereco | "">("");
  const [manual, setManual] = useState(manualVazio);
  const [editor, setEditor] = useState<EditorEndereco | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const inputArquivo = useRef<HTMLInputElement>(null);

  const comparacao = useMemo(() => compararComLocais(enderecos, listas.local), [enderecos, listas.local]);

  const placas = useMemo(
    () => [...new Set(enderecos.map((endereco) => endereco.placa).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })),
    [enderecos],
  );

  const itens = useMemo(() => {
    const termo = normalizarChave(busca);
    return comparacao.itens.filter(({ endereco, situacao }) => {
      if (filtroStatus && situacao !== filtroStatus) return false;
      if (filtroPlaca && endereco.placa !== filtroPlaca) return false;
      if (!termo) return true;
      return [endereco.placa, endereco.local, endereco.fantasia, endereco.endereco, endereco.bairro, endereco.cidade, endereco.uf, endereco.cep, endereco.telefone, endereco.cliente]
        .some((valor) => normalizarChave(valor).includes(termo));
    });
  }, [busca, comparacao, filtroPlaca, filtroStatus]);

  const importarArquivo = async (arquivo: File) => {
    try {
      const linhas = await lerPlanilha(arquivo);
      const conteudo = linhas.map((linha) => linha.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
      const resultado = parseCsvEnderecos(conteudo);
      if (!resultado.enderecos.length) {
        toast.error("Nenhum endereço válido encontrado no arquivo.");
        return;
      }
      const existentes = new Set(enderecos.map(chaveEndereco));
      const novos = resultado.enderecos.filter((endereco) => !existentes.has(chaveEndereco(endereco)));
      if (!novos.length) {
        toast.info("Todos os endereços do arquivo já estavam importados.");
        return;
      }
      setEnderecos((anteriores) => [...anteriores, ...novos]);
      void registrarLog("Importou endereços", `${novos.length} endereço(s) via CSV/XLSX`);
      const detalhes = [
        resultado.duplicados ? `${resultado.duplicados} duplicado(s) no arquivo` : "",
        resultado.ignoradas ? `${resultado.ignoradas} linha(s) ignorada(s)` : "",
      ].filter(Boolean).join(" · ");
      toast.success(`${novos.length} endereço(s) importado(s)${detalhes ? ` · ${detalhes}` : ""}`);
    } catch {
      toast.error("Não foi possível ler o arquivo CSV/XLSX.");
    }
  };

  const adicionarManual = () => {
    if (!manual.local.trim() && !manual.endereco.trim()) {
      toast.error("Informe o local ou o endereço.");
      return;
    }
    const registro: EnderecoEntrega = {
      id: novoIdEndereco(),
      placa: formatarPlaca(manual.placa),
      local: manual.local.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR"),
      endereco: manual.endereco.trim().replace(/\s+/g, " "),
      cidade: manual.cidade.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR"),
      uf: manual.uf.trim().toLocaleUpperCase("pt-BR").slice(0, 2),
      cliente: manual.cliente.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR"),
      origem: "manual",
      importadoEm: new Date().toISOString(),
    };
    if (enderecos.some((endereco) => chaveEndereco(endereco) === chaveEndereco(registro))) {
      toast.error("Este endereço já está na lista.");
      return;
    }
    setEnderecos((anteriores) => [...anteriores, registro]);
    void registrarLog("Adicionou endereço", `${registro.placa || "sem placa"} · ${registro.local || registro.endereco}`);
    setManual((anterior) => ({ ...anterior, local: "", endereco: "", cidade: "", cliente: "" }));
    toast.success("Endereço adicionado com sucesso");
  };

  const remover = (id: string) => {
    if (!confirm("Remover este endereço?")) return;
    const alvo = enderecos.find((endereco) => endereco.id === id);
    setEnderecos((anteriores) => anteriores.filter((endereco) => endereco.id !== id));
    if (alvo) void registrarLog("Removeu endereço", `${alvo.placa || "sem placa"} · ${alvo.local || alvo.endereco}`, "EXCLUSAO");
    toast.success("Endereço removido");
  };

  const limparTudo = () => {
    setBusca("");
    setFiltroPlaca("");
    setFiltroStatus("");
  };

  const limparEnderecos = () => {
    // Mantém a planilha oficial (ENDEREÇOS.xlsx) e remove apenas CSV/manuais.
    const removiveis = enderecos.filter((endereco) => endereco.origem !== "planilha");
    if (!removiveis.length) {
      toast.info("Nenhum endereço de CSV/XLSX/manual para remover. Os endereços da planilha oficial são mantidos.");
      return;
    }
    if (!confirm(`Remover ${removiveis.length} endereço(s) importado(s) por CSV/XLSX ou manual? Os endereços da planilha oficial são mantidos e a lista de locais de entrega não é alterada.`)) return;
    void registrarLog("Removeu endereços", `${removiveis.length} endereço(s)`, "EXCLUSAO");
    setEnderecos((anteriores) => anteriores.filter((endereco) => endereco.origem === "planilha"));
    toast.success("Endereços removidos");
  };

  const alterarManual = (campo: keyof typeof manual, valor: string) =>
    setManual((anterior) => ({ ...anterior, [campo]: valor }));

  const alterarEditor = (campo: keyof EditorEndereco, valor: string) =>
    setEditor((anterior) => (anterior ? { ...anterior, [campo]: valor } : anterior));

  const abrirEditor = (endereco?: EnderecoEntrega) =>
    setEditor(endereco ? editorEnderecoDe(endereco) : editorEnderecoVazio());

  /** Salva o cadastro completo (nome, endereço, bairro, cidade, UF, CEP e telefone) na nuvem. */
  const salvarEditor = () => {
    if (!editor) return;
    const base = enderecos.find((item) => item.id === editor.id);
    const registro = enderecoDoEditor(editor, base);
    if (!registro.local) {
      toast.error("Informe o nome do local.");
      return;
    }
    const conflito = enderecos.some(
      (item) => item.id !== registro.id && chaveEndereco(item) === chaveEndereco(registro),
    );
    if (conflito) {
      toast.error("Já existe um endereço igual para este local.");
      return;
    }
    if (editor.id) {
      setEnderecos((anteriores) => anteriores.map((item) => (item.id === registro.id ? registro : item)));
      void registrarLog("Editou endereço", enderecoCompleto(registro) || registro.local);
      toast.success("Endereço atualizado");
    } else {
      setEnderecos((anteriores) => [...anteriores, registro]);
      void registrarLog("Adicionou endereço", enderecoCompleto(registro) || registro.local);
      toast.success("Endereço cadastrado");
    }
    onAdicionarLocal?.(registro.local);
    setEditor(null);
  };

  return (
    <div className="space-y-4">
      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Endereços por CSV/XLSX</p>
            <p className="text-xs text-muted-foreground">Importe, pesquise e compare com a lista de locais de entrega</p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" className="h-8 gap-1.5" onClick={() => abrirEditor()}>
              <Plus className="h-4 w-4" />Novo endereço
            </Button>
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{enderecos.length} endereço(s)</span>
          </div>
        </div>
        <CardContent className="cartao-azul-corpo space-y-3">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div
              onDragOver={(evento) => { evento.preventDefault(); setArrastando(true); }}
              onDragLeave={() => setArrastando(false)}
              onDrop={(evento) => {
                evento.preventDefault();
                setArrastando(false);
                const arquivo = evento.dataTransfer.files?.[0];
                if (arquivo) void importarArquivo(arquivo);
              }}
              className={`flex min-h-[7.5rem] flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed p-3 text-center transition ${arrastando ? "border-primary bg-primary/10" : "border-border/70 bg-muted/20"}`}
            >
              <UploadCloud className="h-7 w-7 text-primary" aria-hidden="true" />
              <p className="text-sm font-bold">Arraste o CSV ou XLSX aqui ou escolha o arquivo</p>
              <Button type="button" size="sm" className="mt-1 h-9 gap-1.5" onClick={() => inputArquivo.current?.click()}>
                <FileSpreadsheet className="h-4 w-4" />Escolher CSV/XLSX
              </Button>
              <input
                ref={inputArquivo}
                type="file"
                accept={ACEITA_PLANILHA}
                className="hidden"
                onChange={(evento) => {
                  const arquivo = evento.target.files?.[0];
                  if (arquivo) void importarArquivo(arquivo);
                  evento.currentTarget.value = "";
                }}
              />
              <p className="text-[11px] text-muted-foreground">
                Colunas: placa; local; endereço; cidade; uf; cliente — o cabeçalho é opcional.
              </p>
              <p className="text-[10px] text-muted-foreground">
                Salvo na nuvem e disponível para rotas, certificados e novos cadastros.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Button type="button" variant="outline" className="h-9 justify-start gap-1.5" onClick={() => baixarCsv("modelo-enderecos.csv", ["placa","local","endereco","cidade","uf","cliente"], [["BYY-3J82","LOCAL DE ENTREGA","RUA EXEMPLO, 100","SAO PAULO","SP","CLIENTE EXEMPLO"]])}>
                <FileSpreadsheet className="h-4 w-4" />Baixar modelo CSV
              </Button>
              <Button type="button" variant="outline" className="h-9 justify-start gap-1.5" onClick={() => void baixarXlsx("modelo-enderecos.xlsx", ["placa","local","endereco","cidade","uf","cliente"], [["BYY-3J82","LOCAL DE ENTREGA","RUA EXEMPLO, 100","SAO PAULO","SP","CLIENTE EXEMPLO"]])}>
                <FileSpreadsheet className="h-4 w-4" />Baixar modelo XLSX
              </Button>
              <Button type="button" variant="outline" className="h-9 justify-start gap-1.5" disabled={!enderecos.length} onClick={() => baixarCsv("enderecos-importados.csv", ["placa","local","endereco","cidade","uf","cliente"], enderecos.map((e) => [e.placa, e.local, e.endereco, e.cidade, e.uf, e.cliente]))}>
                <Download className="h-4 w-4" />Exportar CSV
              </Button>
              <Button type="button" variant="outline" className="h-9 justify-start gap-1.5" disabled={!enderecos.length} onClick={() => void baixarXlsx("enderecos-importados.xlsx", ["placa","local","endereco","cidade","uf","cliente"], enderecos.map((e) => [e.placa, e.local, e.endereco, e.cidade, e.uf, e.cliente]))}>
                <Download className="h-4 w-4" />Exportar XLSX
              </Button>
              <Button type="button" variant="outline" className="h-9 justify-start gap-1.5 text-destructive hover:text-destructive" disabled={!enderecos.length} onClick={limparEnderecos}>
                <Trash2 className="h-4 w-4" />Limpar endereços
              </Button>
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <p className="mb-2 text-[11px] font-black uppercase tracking-wide text-muted-foreground">Adicionar manualmente</p>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[repeat(6,minmax(0,1fr))_auto]">
              <div className="space-y-1">
                <Label htmlFor="end-placa" className="text-[11px]">Placa</Label>
                <Input id="end-placa" value={manual.placa} onChange={(evento) => alterarManual("placa", evento.target.value)} placeholder="ABC-1D23" className="h-10" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="end-local" className="text-[11px]">Local de entrega</Label>
                <Input id="end-local" value={manual.local} onChange={(evento) => alterarManual("local", evento.target.value)} placeholder="Nome do local" className="h-10" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="end-endereco" className="text-[11px]">Endereço</Label>
                <Input id="end-endereco" value={manual.endereco} onChange={(evento) => alterarManual("endereco", evento.target.value)} placeholder="Rua, número" className="h-10" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="end-cidade" className="text-[11px]">Cidade</Label>
                <Input id="end-cidade" value={manual.cidade} onChange={(evento) => alterarManual("cidade", evento.target.value)} placeholder="Cidade" className="h-10" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="end-uf" className="text-[11px]">UF</Label>
                <Input id="end-uf" value={manual.uf} onChange={(evento) => alterarManual("uf", evento.target.value)} placeholder="SP" maxLength={2} className="h-10" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="end-cliente" className="text-[11px]">Cliente</Label>
                <Input id="end-cliente" value={manual.cliente} onChange={(evento) => alterarManual("cliente", evento.target.value)} placeholder="Cliente" className="h-10" />
              </div>
              <div className="flex items-end">
                <Button type="button" className="h-10 w-full gap-1.5 xl:w-auto" onClick={adicionarManual}>
                  <Plus className="h-4 w-4" />Adicionar
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-7">
        <Indicador rotulo="Endereços" valor={comparacao.resumo.total} detalhe="importados ou manuais" cor="bg-primary" />
        <Indicador rotulo="Na lista" valor={comparacao.resumo.naLista} detalhe="nome igual ao local de entrega" cor="bg-emerald-500" />
        <Indicador rotulo="Aproximados" valor={comparacao.resumo.aproximado} detalhe="nome parecido, confira" cor="bg-amber-500" />
        <Indicador rotulo="Fora da lista" valor={comparacao.resumo.fora} detalhe="não encontrado na lista" cor="bg-red-500" />
        <Indicador rotulo="Sem local" valor={comparacao.resumo.semLocal} detalhe="só endereço, sem nome" cor="bg-slate-400" />
        <Indicador rotulo="Sem endereço" valor={comparacao.resumo.semEndereco} detalhe="só o nome, sem rua" cor="bg-sky-500" />
        <Indicador rotulo="Locais sem endereço" valor={comparacao.resumo.locaisSemEndereco} detalhe="da lista de entrega" cor="bg-violet-500" />
      </div>

      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Pesquisar endereços</p>
            <p className="text-xs text-muted-foreground">Placa · Local · Endereço · Cidade · Cliente · Situação</p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{itens.length} de {enderecos.length}</span>
        </div>
        <CardContent className="cartao-azul-corpo filtros-horizontais flex flex-wrap items-end gap-2.5">
          <div className="min-w-[14rem] flex-[2] space-y-1">
            <Label htmlFor="busca-enderecos">Buscar endereço</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="busca-enderecos" value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar placa, local, endereço..." className="h-10 pl-8" />
            </div>
          </div>
          <div className="min-w-[10rem] flex-1 space-y-1">
            <Label>Placa</Label>
            <ListaSuspensa
              ariaLabel="Filtrar endereços por placa"
              valor={filtroPlaca}
              opcoes={placas}
              aoMudar={setFiltroPlaca}
              placeholder="Todas as placas"
              rotuloBusca="Pesquisar placa..."
              negrito
              className="h-10"
            />
          </div>
          <div className="min-w-[10rem] flex-1 space-y-1">
            <Label>Situação</Label>
            <ListaSuspensa
              ariaLabel="Filtrar endereços por situação"
              valor={filtroStatus ? rotuloDeStatus(filtroStatus) : ""}
              opcoes={ROTULOS_STATUS}
              aoMudar={(valor) => setFiltroStatus(statusDeRotulo(valor))}
              placeholder="Todas as situações"
              rotuloBusca="Pesquisar situação..."
              negrito
              className="h-10"
            />
          </div>
          <BotaoLimpar className="h-10" aoLimpar={limparTudo} />
        </CardContent>
      </Card>

      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Endereços importados</p>
            <p className="text-xs text-muted-foreground">Comparação com a lista de locais de entrega em tempo real</p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{itens.length} resultado(s)</span>
        </div>
        <CardContent className="cartao-azul-corpo">
          <div className="overflow-x-auto rounded-lg border border-border/70">
            <table className="tabela-registros w-full min-w-[980px] border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  {["Placa", "Local", "Endereço", "Cidade/UF", "Situação", "Ações"].map((rotulo) => (
                    <th key={rotulo} className={`border-b border-border/70 bg-muted/60 px-2 py-1.5 text-[10px] font-black uppercase tracking-wide text-muted-foreground ${rotulo === "Ações" ? "text-right" : "text-left"}`}>
                      {rotulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {itens.map(({ endereco, situacao }) => (
                  <tr key={endereco.id} className="registro-linha transition-colors hover:bg-primary/5">
                    <td className="border-b border-border/50 px-2 py-2 align-middle">
                      <PlacaVeiculo texto={endereco.placa || "—"} mini />
                    </td>
                    <td className="border-b border-border/50 px-2 py-2 align-middle">
                      <span className="block max-w-[15rem] truncate font-bold" title={endereco.local || "—"}>{endereco.local || "—"}</span>
                      {endereco.cliente && <span className="block max-w-[15rem] truncate text-[10px] text-muted-foreground" title={endereco.cliente}>{endereco.cliente}</span>}
                    </td>
                    <td className="border-b border-border/50 px-2 py-2 align-middle">
                      <span className="block max-w-[24rem] truncate" title={endereco.endereco || "—"}>{endereco.endereco || "—"}</span>
                    </td>
                    <td className="border-b border-border/50 px-2 py-2 align-middle whitespace-nowrap">
                      {[endereco.cidade, endereco.uf].filter(Boolean).join("/") || "—"}
                    </td>
                    <td className="border-b border-border/50 px-2 py-2 align-middle"><Selo situacao={situacao} /></td>
                    <td className="border-b border-border/50 px-1.5 py-1 align-middle">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title="Editar endereço" aria-label="Editar endereço" onClick={() => abrirEditor(endereco)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button asChild size="icon" variant="ghost" className="h-7 w-7" title="Abrir no Google Maps" aria-label="Abrir no Google Maps">
                          <a href={linkMapsParada(endereco)} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /></a>
                        </Button>
                        {onAdicionarLocal && situacao === "fora" && endereco.local && (
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" title="Adicionar à lista de locais de entrega" aria-label="Adicionar à lista de locais de entrega" onClick={() => { onAdicionarLocal(endereco.local); toast.success("Local adicionado à lista de entrega"); }}>
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" title="Remover endereço" aria-label="Remover endereço" onClick={() => remover(endereco.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!itens.length && (
                  <tr>
                    <td colSpan={6} className="px-3 py-10 text-center text-sm text-muted-foreground">
                      {enderecos.length
                        ? "Nenhum endereço encontrado com a pesquisa atual."
                        : "Nenhum endereço importado ainda. Use o CSV/XLSX acima ou adicione manualmente."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">Locais de entrega sem endereço</p>
            <p className="text-xs text-muted-foreground">Itens da lista de locais que ainda não apareceram no CSV/XLSX</p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{comparacao.semEndereco.length}</span>
        </div>
        <CardContent className="cartao-azul-corpo">
          {comparacao.semEndereco.length ? (
            <div className="flex flex-wrap gap-1.5">
              {comparacao.semEndereco.map((local) => (
                <span key={local} className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">{local}</span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {listas.local.length
                ? "Todos os locais da lista possuem pelo menos um endereço importado."
                : "A lista de locais de entrega está vazia."}
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog open={editor !== null} onOpenChange={(aberto) => { if (!aberto) setEditor(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editor?.id ? "Editar endereço" : "Novo endereço"}</DialogTitle>
          </DialogHeader>
          {editor && <EnderecoCampos editor={editor} onChange={alterarEditor} />}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setEditor(null)}>Cancelar</Button>
            <Button type="button" onClick={salvarEditor}>Salvar endereço</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
