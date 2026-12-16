import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import { CalendarDays, Camera, Plus, Search, X } from "lucide-react";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { registrarLog } from "@/lib/logs";
import { aplicarMascaraData, brParaISO, dateParaIso, isoParaBR, isoParaDate } from "@/lib/datas";
import { cn } from "@/lib/utils";

const SEP = " / ";
/** Aceita também o separador antigo (+) para não perder locais já salvos. */
const separar = (v: string) => v.split(/\s*(?:\+|\/)\s*/).map((x) => x.trim()).filter(Boolean);
const ordenar = (v: string[]) => [...new Set(v.filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
/** Busca sem acentos e sem diferença de caixa, como nos cadastros. */
const semAcento = (v: unknown) =>
  String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

type SuspensaProps = {
  valor: string;
  opcoes: string[];
  aoMudar: (v: string) => void;
  placeholder?: string;
  rotuloBusca?: string;
  rotuloNovo?: string;
  permitirNovo?: boolean;
  multiplo?: boolean;
  limite?: number;
  mensagemSucesso?: string;
  renderizar?: ((o: string) => ReactNode) | undefined;
  formatarNovo?: ((v: string) => string) | undefined;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** Versão enxuta para uso dentro de tabelas. */
  compacto?: boolean;
  /** Deixa o texto do botão (inclusive o placeholder) em negrito. */
  negrito?: boolean;
  /** Chamado quando um valor novo é digitado no campo "Novo", para persistir na lista mestra. */
  aoAdicionar?: ((v: string) => void) | undefined;
  /** Endereço completo exibido abaixo do campo e usado na busca. */
  descricao?: ((o: string) => string) | undefined;
  /** Termos extras usados só na busca (nome fantasia, por exemplo). */
  sinonimos?: ((o: string) => string) | undefined;
};

/** Modelo único de lista suspensa: botão azul claro, busca, campo para adicionar e opções com marcador. */
export function ListaSuspensa({
  valor, opcoes, aoMudar, placeholder = "Selecione", rotuloBusca = "Pesquisar...", rotuloNovo = "Novo",
  permitirNovo = false, multiplo = false, limite, mensagemSucesso = "Adicionado com sucesso",
  renderizar, formatarNovo, className = "", ariaLabel, disabled = false, aoAdicionar, compacto = false, negrito = false,
  descricao, sinonimos,
}: SuspensaProps) {
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState("");
  const [aberto, setAberto] = useState(false);
  const sel = multiplo ? separar(valor ?? "") : valor ? [valor] : [];
  /** Fecha a lista no mesmo clique em que o valor é escolhido. */
  const aplicar = (proximos: string[]) => {
    aoMudar(multiplo ? proximos.join(SEP) : proximos[0] ?? "");
    setBusca("");
    setAberto(false);
  };
  const alternar = (o: string) => {
    if (multiplo) {
      if (sel.includes(o)) return aplicar(sel.filter((x) => x !== o));
      if (limite && sel.length >= limite) { toast.error(`No máximo ${limite} itens`); return; }
      aplicar([...sel, o]);
      return;
    }
    aplicar(sel.includes(o) ? [] : [o]);
  };
  const adicionarNovo = () => {
    const bruto = novo.trim().replace(/\s+/g, " ");
    if (!bruto) return;
    const v = formatarNovo ? formatarNovo(bruto) : bruto.toUpperCase();
    if (!sel.includes(v)) {
      if (limite && sel.length >= limite) { toast.error(`No máximo ${limite} itens`); return; }
      aplicar([...sel, v]);
      aoAdicionar?.(v);
      toast.success(mensagemSucesso);
    }
    setNovo(""); setBusca(""); setAberto(false);
  };
  const filtradas = ordenar([...opcoes, ...sel]).filter((o) => {
    const alvo = semAcento(busca);
    if (!alvo) return true;
    return semAcento([o, descricao?.(o) ?? "", sinonimos?.(o) ?? ""].join(" ")).includes(alvo);
  });
  const descricoes = sel
    .map((o) => ({ opcao: o, texto: descricao?.(o) ?? "" }))
    .filter((item) => item.texto.trim());
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button type="button" disabled={disabled} aria-label={ariaLabel ?? placeholder} className={`vidro-campo flex w-full min-w-0 flex-wrap items-center rounded-md border-2 border-primary/40 bg-primary/10 text-left disabled:cursor-not-allowed disabled:opacity-60 ${negrito ? "font-bold" : ""} ${compacto ? "min-h-7 gap-1 px-1.5 py-0.5 text-[11px] leading-tight" : "min-h-10 gap-2 px-3 py-2 text-sm leading-tight"} ${className}`}>
          {sel.length === 0
            ? <span className={`min-w-0 flex-1 truncate whitespace-nowrap ${negrito ? "font-bold" : "font-normal"} text-muted-foreground`}>{placeholder}</span>
            : sel.map((o) => <span key={o} className={`max-w-full truncate whitespace-nowrap rounded bg-primary font-bold text-primary-foreground ${compacto ? "px-1 py-0 text-[10px]" : "px-2 py-1"}`}>{renderizar ? renderizar(o) : o}</span>)}
        </button>
      </PopoverTrigger>
      {descricoes.length > 0 && (
        <div className="mt-1 space-y-0.5">
          {descricoes.map(({ opcao, texto }) => (
            <p key={opcao} className="text-[11px] leading-snug text-muted-foreground" title={texto}>{texto}</p>
          ))}
        </div>
      )}
      <PopoverContent className="w-[min(20rem,calc(100vw-2rem))] space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" style={{ width: "clamp(12px,calc(0.6vw + 8px),16px)", height: "clamp(12px,calc(0.6vw + 8px),16px)" }} aria-label={rotuloBusca} />
          <Input className="h-10 pl-9" style={{ fontSize: "clamp(11px,calc(0.7vw + 7px),14px)" }} placeholder={rotuloBusca} value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {permitirNovo && (
          <div className="flex gap-2">
            <Input className="h-10 uppercase" style={{ fontSize: "clamp(11px,calc(0.7vw + 7px),14px)" }} placeholder={rotuloNovo} value={novo} onChange={(e) => setNovo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && adicionarNovo()} />
            <Button size="icon" className="h-10 w-10 shrink-0" onClick={adicionarNovo} aria-label={`Adicionar ${rotuloNovo}`}><Plus style={{ width: "clamp(12px,calc(0.6vw + 8px),16px)", height: "clamp(12px,calc(0.6vw + 8px),16px)" }} /></Button>
          </div>
        )}
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {filtradas.length === 0 && <p className="text-sm text-muted-foreground">Nenhum item encontrado.</p>}
          {filtradas.map((o) => (
            <label key={o} className="flex items-start gap-2 text-sm">
              <Checkbox checked={sel.includes(o)} onCheckedChange={() => alternar(o)} className="mt-0.5" />
              <span className="min-w-0 flex-1">
                <span className={renderizar ? "flex justify-center" : "block"}>{renderizar ? renderizar(o) : o}</span>
                {descricao?.(o) && <span className="block text-[11px] leading-snug text-muted-foreground">{descricao(o)}</span>}
              </span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Campo de texto com sugestões no mesmo modelo das listas suspensas. */
export function InputComSugestoes({ sugestoes, ...props }: ComponentProps<typeof Input> & { sugestoes: string[] }) {
  const id = useId().replace(/:/g, "");
  const listaId = `sugestoes-${id}`;
  const opcoes = ordenar(sugestoes.map((s) => String(s).trim()));
  return (
    <>
      <Input {...props} list={listaId} autoComplete="off" />
      <datalist id={listaId}>
        {opcoes.map((o) => <option key={o} value={o} />)}
      </datalist>
    </>
  );
}

type CampoDataProps = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: string;
  onChange: (iso: string) => void;
  /** Datas ISO que possuem cadastro; aparecem destacadas no calendário. */
  diasComCadastro?: string[];
};

/** Data sempre no formato brasileiro (dd/mm/aaaa), armazenada internamente como ISO, com calendário. */
export function CampoData({ value, onChange, placeholder = "dd/mm/aaaa", onBlur, diasComCadastro = [], className, ...props }: CampoDataProps) {
  const [texto, setTexto] = useState(() => isoParaBR(value));
  const [aberto, setAberto] = useState(false);
  const ultimoISO = useRef(value);

  useEffect(() => {
    if (value !== ultimoISO.current) {
      ultimoISO.current = value;
      setTexto(isoParaBR(value));
    }
  }, [value]);

  const aoDigitar = (bruto: string) => {
    const proximo = aplicarMascaraData(bruto);
    setTexto(proximo);
    if (proximo.length === 10) {
      const iso = brParaISO(proximo);
      if (iso) { ultimoISO.current = iso; onChange(iso); }
    } else if (!proximo) {
      ultimoISO.current = "";
      onChange("");
    }
  };

  const escolher = (d: Date | undefined) => {
    setAberto(false);
    if (!d) return;
    const iso = dateParaIso(d);
    ultimoISO.current = iso;
    setTexto(isoParaBR(iso));
    onChange(iso);
  };

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <div className="relative w-full">
        <Input
          {...props}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={texto}
          className={cn("h-10 pr-9", className)}
          onChange={(e) => aoDigitar(e.target.value)}
          onBlur={(e) => { onBlur?.(e); setTexto(isoParaBR(ultimoISO.current)); }}
        />
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-10 w-9 text-muted-foreground" aria-label="Abrir calendário" title="Abrir calendário"><CalendarDays className="h-4 w-4" /></Button>
        </PopoverTrigger>
      </div>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0" align="start">
        <Calendar
          mode="single"
          locale={ptBR}
          selected={isoParaDate(value)}
          defaultMonth={isoParaDate(value) ?? new Date()}
          onSelect={escolher}
          modifiers={{ comCadastro: diasComCadastro.map((iso) => isoParaDate(iso)).filter((d): d is Date => !!d) }}
          modifiersClassNames={{ comCadastro: "!bg-emerald-200 !text-black font-bold ring-1 ring-emerald-500" }}
        />
        <div className="border-t px-3 py-2 text-[11px] text-muted-foreground"><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500/60 align-middle" />Dias com cadastro</div>
      </PopoverContent>
    </Popover>
  );
}

/** Lista suspensa de local de entrega: escolhe até 2 locais, pesquisa e digita nome novo. */
export function LocalPicker({ value, opcoes, onChange, aoAdicionar, descricao, sinonimos }: { value: string; opcoes: string[]; onChange: (v: string) => void; aoAdicionar?: ((v: string) => void) | undefined; descricao?: ((o: string) => string) | undefined; sinonimos?: ((o: string) => string) | undefined }) {
  return (
    <ListaSuspensa
      valor={value} opcoes={opcoes} aoMudar={onChange} placeholder="Selecione até 2 locais"
      rotuloBusca="Pesquisar local..." rotuloNovo="Novo local" permitirNovo multiplo limite={2}
      mensagemSucesso="Local adicionado com sucesso" ariaLabel="Local de entrega" aoAdicionar={aoAdicionar}
      descricao={descricao} sinonimos={sinonimos}
    />
  );
}

/** Link para abrir um arquivo enviado (PDF ou foto) em outra aba. */
export function ArquivoLink({ path, children }: { path: string; children?: ReactNode }) {
  const [url, setUrl] = useState("");
  useEffect(() => { supabase.storage.from("cargas").createSignedUrl(path, 120).then(({ data }) => setUrl(data?.signedUrl ?? "")); }, [path]);
  const nome = path.split("/").pop() ?? path;
  return (
    <a href={url || "#"} target="_blank" rel="noreferrer" title={nome} className="inline-flex items-center gap-1 rounded border border-primary/40 bg-primary/10 px-2 py-1 text-[10px] font-black uppercase text-primary">
      {children ?? "Abrir arquivo"}
    </a>
  );
}

function Miniatura({ path, onRemove }: { path: string; onRemove: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => { supabase.storage.from("cargas").createSignedUrl(path, 120).then(({ data }) => setUrl(data?.signedUrl ?? "")); }, [path]);
  const pdf = path.toLowerCase().endsWith(".pdf");
  return (
    <div className="relative h-16 w-16 overflow-hidden rounded border bg-muted">
      <a href={url} target="_blank" rel="noreferrer">{pdf || !url ? <span className="flex h-full items-center justify-center text-xs">{pdf ? "PDF" : "…"}</span> : <img src={url} alt="" className="h-full w-full object-cover" />}</a>
      <button type="button" onClick={() => { void registrarLog("Removeu arquivo", path.split("/").pop() ?? path, "EXCLUSAO"); onRemove(); }} aria-label="Remover" className="absolute right-0 top-0 rounded-bl bg-background/80 p-0.5"><X className="h-3 w-3" /></button>
    </div>
  );
}

/** Envia fotos/arquivos para a nuvem e guarda o caminho. */
export function Upload({ label, value, onChange, multiplo = true }: { label: string; value: string[]; onChange: (v: string[]) => void; multiplo?: boolean }) {
  const [enviando, setEnviando] = useState(false);
  const enviar = async (files: FileList | null) => {
    if (!files?.length) return;
    setEnviando(true);
    const novos: string[] = [];
    for (const f of Array.from(files)) {
      const path = `${crypto.randomUUID()}-${f.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("cargas").upload(path, f);
      if (error) toast.error(`Falha ao enviar ${f.name}`); else novos.push(path);
    }
    setEnviando(false);
    if (novos.length) {
      onChange(multiplo ? [...value, ...novos] : novos.slice(0, 1));
      void registrarLog("Enviou arquivo(s)", novos.map((p) => p.split("/").pop() ?? p).join(", "), "CRIACAO");
      toast.success("Arquivo enviado");
    }
  };
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <div className="flex flex-wrap items-center gap-2">
        {value.map((p) => <Miniatura key={p} path={p} onRemove={() => onChange(value.filter((x) => x !== p))} />)}
        <label className="flex h-16 cursor-pointer items-center gap-2 rounded border border-dashed px-3 text-sm text-muted-foreground">
          <Camera className="h-4 w-4" />{enviando ? "Enviando..." : "Adicionar"}
          <input type="file" accept="image/*,application/pdf" multiple={multiplo} className="hidden" disabled={enviando} onChange={(e) => { enviar(e.target.files); e.target.value = ""; }} />
        </label>
      </div>
    </div>
  );
}
