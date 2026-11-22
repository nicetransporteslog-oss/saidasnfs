import { useEffect, useId, useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { Camera, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const SEP = " + ";

/** Campo de texto com sugestões dos valores já cadastrados. */
export function InputComSugestoes({ sugestoes, ...props }: ComponentProps<typeof Input> & { sugestoes: string[] }) {
  const id = useId().replace(/:/g, "");
  const listaId = `sugestoes-${id}`;
  const opcoes = [...new Set(sugestoes.map((s) => String(s).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  return (
    <>
      <Input {...props} list={listaId} autoComplete="off" />
      <datalist id={listaId}>
        {opcoes.map((o) => <option key={o} value={o} />)}
      </datalist>
    </>
  );
}

/** Lista suspensa de local de entrega: escolhe até 2 locais. */
export function LocalPicker({ value, opcoes, onChange }: { value: string; opcoes: string[]; onChange: (v: string) => void }) {
  const sel = value ? value.split(SEP) : [];
  const toggle = (o: string) => {
    if (sel.includes(o)) return onChange(sel.filter((x) => x !== o).join(SEP));
    if (sel.length >= 2) { toast.error("No máximo 2 locais"); return; }
    onChange([...sel, o].join(SEP));
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-10 w-full min-w-0 justify-start font-normal"><span className="truncate">{value || "Selecione até 2"}</span></Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 space-y-2">
        {opcoes.length === 0 && <p className="text-sm text-muted-foreground">Adicione locais na aba Listas.</p>}
        {opcoes.map((o) => (
          <label key={o} className="flex items-center gap-2 text-sm"><Checkbox checked={sel.includes(o)} onCheckedChange={() => toggle(o)} />{o}</label>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function Miniatura({ path, onRemove }: { path: string; onRemove: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => { supabase.storage.from("cargas").createSignedUrl(path, 120).then(({ data }) => setUrl(data?.signedUrl ?? "")); }, [path]);
  const pdf = path.toLowerCase().endsWith(".pdf");
  return (
    <div className="relative h-16 w-16 overflow-hidden rounded border bg-muted">
      <a href={url} target="_blank" rel="noreferrer">{pdf || !url ? <span className="flex h-full items-center justify-center text-xs">{pdf ? "PDF" : "…"}</span> : <img src={url} alt="" className="h-full w-full object-cover" />}</a>
      <button type="button" onClick={onRemove} aria-label="Remover" className="absolute right-0 top-0 rounded-bl bg-background/80 p-0.5"><X className="h-3 w-3" /></button>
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
    if (novos.length) { onChange(multiplo ? [...value, ...novos] : novos.slice(0, 1)); toast.success("Arquivo enviado"); }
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
