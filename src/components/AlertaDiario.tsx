import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

const ITENS = [
  "Cintas conferidas e apertadas",
  "Lona conferida, sem rasgo e bem amarrada",
  "Celular carregado e com internet",
  "Tablet carregado",
  "Documentos do veículo e da carga",
  "Pneus e estepe conferidos",
  "Freios e luzes funcionando",
  "Combustível e nível do óleo",
  "Rastreador ligado",
  "Cartão e dinheiro para pedágio",
];

const ITENS_FOTOS = [
  "Foto das notas enviada na Cobli",
  "Foto das notas enviada no grupo de backups do WhatsApp",
  "Foto do CTE enviada na Cobli e no grupo de backups",
  "Foto dos orçamentos enviada na Cobli e no grupo de backups",
  "Foto dos paletes com etiquetas visíveis na entrega, na Cobli e no WhatsApp",
  "Foto dos paletes com etiquetas visíveis na coleta, na Cobli e no WhatsApp",
];

const diaBrasil = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const chaveHoje = () => `nc-alerta-diario-${diaBrasil()}`;
const chaveFotosHoje = () => `nc-alerta-fotos-${diaBrasil()}`;

/** Alerta diário de conferência antes de sair: zera todo dia. */
export function AlertaDiario() {
  const [marcados, setMarcados] = useState<boolean[]>(() => {
    try {
      const bruto = typeof window === "undefined" ? [] : (JSON.parse(localStorage.getItem(chaveHoje()) ?? "[]") as boolean[]);
      return ITENS.map((_, i) => Boolean(bruto[i]));
    } catch {
      return ITENS.map(() => false);
    }
  });
  const [oculto, setOculto] = useState(false);
  const [fotos, setFotos] = useState<boolean[]>(() => {
    try {
      const bruto = typeof window === "undefined" ? [] : (JSON.parse(localStorage.getItem(chaveFotosHoje()) ?? "[]") as boolean[]);
      return ITENS_FOTOS.map((_, i) => Boolean(bruto[i]));
    } catch {
      return ITENS_FOTOS.map(() => false);
    }
  });
  useEffect(() => {
    try { localStorage.setItem(chaveFotosHoje(), JSON.stringify(fotos)); } catch { /* sem armazenamento */ }
  }, [fotos]);
  const [webhook, setWebhook] = useState(() => { try { return typeof window === "undefined" ? "" : (localStorage.getItem("nc-alerta-webhook") ?? ""); } catch { return ""; } });
  const [chuva, setChuva] = useState<string>("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const resposta = await fetch("https://api.open-meteo.com/v1/forecast?latitude=-23.396&longitude=-46.321&daily=precipitation_probability_max,weather_code&timezone=America%2FSao_Paulo&forecast_days=1");
        const dados = await resposta.json();
        const chance = Number(dados?.daily?.precipitation_probability_max?.[0] ?? 0);
        const codigo = Number(dados?.daily?.weather_code?.[0] ?? 0);
        setChuva(chance >= 40 || codigo >= 51
          ? `Chuva prevista hoje em Arujá e região (chance ${chance}%). Cuidado ao lonar, confira cintas e lona, reduza a velocidade e aumente a distância.`
          : `Sem chuva forte prevista hoje em Arujá e região (chance ${chance}%). Mesmo assim confira cintas e lona e mantenha velocidade segura.`);
      } catch {
        setChuva("Não foi possível consultar a previsão agora. Confira cintas e lona e mantenha velocidade segura.");
      }
    })();
  }, []);

  const mensagemAlertas = () => {
    const faltam = ITENS.filter((_, i) => !marcados[i]);
    return [
      "⚠️ Alerta diário Saídas",
      chuva,
      faltam.length ? `Conferência pendente: ${faltam.join("; ")}.` : "Conferência do dia completa: cintas, lona, celular, tablet e demais itens ok.",
      "📸 OBRIGATÓRIO: mandar foto das notas, CTE e orçamentos na Cobli e no grupo de backups do WhatsApp.",
      "📸 OBRIGATÓRIO: foto dos paletes com etiquetas visíveis nas entregas e nas coletas, na Cobli e no WhatsApp.",
    ].join("\n");
  };

  const compartilharMeuWhatsApp = async () => {
    const mensagem = mensagemAlertas();
    try {
      if (navigator.share) {
        await navigator.share({ text: mensagem });
        return;
      }
      await navigator.clipboard.writeText(mensagem);
      toast.success("Mensagem copiada. Cole no grupo Nice Transportes no seu WhatsApp.");
    } catch { /* cancelado pelo usuário */ }
  };

  const enviarWhatsAppPost = async () => {
    const url = webhook.trim();
    if (!url) { toast.error("Cole primeiro a URL do POST do WhatsApp no campo abaixo."); return; }
    try { localStorage.setItem("nc-alerta-webhook", url); } catch { /* sem armazenamento */ }
    const mensagem = mensagemAlertas();
    setEnviando(true);
    try {
      const resposta = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: "alerta-diario-chuva", mensagem, data: new Date().toISOString() }),
      });
      if (!resposta.ok) throw new Error(String(resposta.status));
      toast.success("Alertas enviados por WhatsApp via POST.");
    } catch {
      toast.error("Não foi possível enviar o POST. Confira a URL do serviço de WhatsApp.");
    } finally {
      setEnviando(false);
    }
  };
  const feitos = marcados.filter(Boolean).length;
  const completo = feitos === ITENS.length;

  useEffect(() => {
    try { localStorage.setItem(chaveHoje(), JSON.stringify(marcados)); } catch { /* sem armazenamento */ }
  }, [marcados]);


  return (
    <>
    {!(oculto && completo) && (
    <Card className="cartao-azul cartao-painel mb-3">
      <div className="cartao-azul-cabecalho">
        <p className="flex items-center gap-2 font-display text-sm font-black uppercase tracking-wide">
          {completo ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          Alerta diário: conferência antes de sair
        </p>
        <span className="text-xs font-bold">{feitos}/{ITENS.length}</span>
      </div>
      <div className="cartao-azul-corpo">
        {completo ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold">Tudo conferido hoje. Boa viagem, com cuidado na velocidade.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => setOculto(true)}>Fechar</Button>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {ITENS.map((item, i) => (
              <label key={item} className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={marcados[i]}
                  onChange={() => setMarcados((atual) => atual.map((valor, j) => (j === i ? !valor : valor)))}
                />
                <span className={marcados[i] ? "line-through opacity-60" : ""}>{item}</span>
              </label>
            ))}
          </div>
        )}
        <div className="mt-3 space-y-2">
          {chuva && <p className="text-sm font-semibold">{chuva}</p>}
          <div className="flex flex-wrap gap-2">
            <Input
              value={webhook}
              onChange={(e) => setWebhook(e.target.value)}
              placeholder="URL do POST do WhatsApp (serviço/API)"
              className="min-w-64 flex-1"
            />
            <Button type="button" size="sm" onClick={() => void compartilharMeuWhatsApp()}>
              Mandar do meu WhatsApp
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={enviando} onClick={() => void enviarWhatsAppPost()}>
              {enviando ? "Enviando..." : "Enviar via POST"}
            </Button>
          </div>
        </div>
      </div>
    </Card>
    )}
    <Card className="cartao-azul cartao-painel mb-3">
      <div className="cartao-azul-cabecalho">
        <p className="flex items-center gap-2 font-display text-sm font-black uppercase tracking-wide">
          <AlertTriangle className="h-4 w-4" />
          Obrigatório: fotos na Cobli e no WhatsApp
        </p>
        <span className="text-xs font-bold">{fotos.filter(Boolean).length}/{ITENS_FOTOS.length}</span>
      </div>
      <div className="cartao-azul-corpo space-y-2">
        <p className="text-sm font-bold">
          Não esquecer: foto das notas, CTE e orçamentos na Cobli e no grupo de backups do WhatsApp.
          Foto dos paletes com etiquetas visíveis nas entregas e nas coletas, também na Cobli e no WhatsApp. Obrigatório.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {ITENS_FOTOS.map((item, i) => (
            <label key={item} className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0"
                checked={fotos[i]}
                onChange={() => setFotos((atual) => atual.map((valor, j) => (j === i ? !valor : valor)))}
              />
              <span className={fotos[i] ? "line-through opacity-60" : ""}>{item}</span>
            </label>
          ))}
        </div>
      </div>
    </Card>
    </>
  );
}
