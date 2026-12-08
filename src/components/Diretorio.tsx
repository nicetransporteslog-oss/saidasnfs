import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Search,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PlacaVeiculo } from "@/components/Identificacao";
import { BotaoLimpar } from "@/components/BotaoLimpar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { normalizarChave } from "@/lib/enderecos";
import {
  CARTOES,
  FORNECEDORES,
  MOTORISTAS,
  PIX_MOTORISTAS,
  diasAte,
  formatarDocumento,
  mascararCartao,
  mascararConta,
  mascararDocumento,
  mascararPix,
  mascararSenha,
  resumirValidades,
  situacaoValidade,
  type SituacaoValidade,
} from "@/lib/diretorio";
import { formatarPlaca } from "@/lib/viagens";

type Secao = "motoristas" | "cartoes" | "fornecedores";

const SECOES: Array<{ id: Secao; rotulo: string; Icone: typeof Users }> = [
  { id: "motoristas", rotulo: "Motoristas", Icone: Users },
  { id: "cartoes", rotulo: "Veículos e cartões", Icone: CreditCard },
  { id: "fornecedores", rotulo: "Fornecedores", Icone: Building2 },
];

const MOTORISTAS_ORDENADOS = [...MOTORISTAS].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
const FORNECEDORES_ORDENADOS = [...FORNECEDORES].sort((a, b) =>
  (a.fornecedor || "Sem nome").localeCompare(b.fornecedor || "Sem nome", "pt-BR"),
);

const dinheiro = (valor: number | null) =>
  valor == null ? "" : valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const ESTILO_STATUS: Record<SituacaoValidade, string> = {
  vencido: "border-destructive/50 bg-destructive/10 text-destructive",
  "vence-breve": "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  valido: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  "sem-data": "border-border bg-muted/40 text-muted-foreground",
};

function combina(valores: Array<string | number | null | undefined>, busca: string) {
  const termo = normalizarChave(busca);
  if (!termo) return true;
  const texto = valores.map((valor) => normalizarChave(valor)).join(" | ");
  if (texto.includes(termo)) return true;
  const digitos = String(busca).replace(/\D/g, "");
  if (digitos.length >= 3) {
    const base = valores.map((valor) => String(valor ?? "").replace(/\D/g, "")).join("");
    return base.includes(digitos);
  }
  return false;
}

function textoResumo(resumo: ReturnType<typeof resumirValidades>, feminino = false) {
  const partes: string[] = [];
  const vencido = feminino ? "vencida" : "vencido";
  if (resumo.vencido) partes.push(`${resumo.vencido} ${vencido}${resumo.vencido > 1 ? "s" : ""}`);
  if (resumo["vence-breve"]) partes.push(`${resumo["vence-breve"]} vencendo`);
  if (resumo["sem-data"]) partes.push(`${resumo["sem-data"]} sem data`);
  return partes.length ? partes.join(" · ") : "tudo em dia";
}

async function copiar(valor: string, rotulo: string) {
  if (!valor) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(valor);
    } else {
      const area = document.createElement("textarea");
      area.value = valor;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const copiado = document.execCommand("copy");
      document.body.removeChild(area);
      if (!copiado) throw new Error("cópia indisponível");
    }
    toast.success(`${rotulo} copiado`);
  } catch {
    toast.error(`Não foi possível copiar ${rotulo.toLowerCase()}`);
  }
}

function baixarCsv(nome: string, linhas: Array<Array<string | number | null>>) {
  const csv = linhas
    .map((linha) => linha.map((valor) => `"${String(valor ?? "").replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nome}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function StatusValidade({ data, feminino = false }: { data: string; feminino?: boolean }) {
  const situacao = situacaoValidade(data);
  const dias = diasAte(data);
  let texto = "Sem data";
  if (situacao === "vencido") texto = feminino ? "Vencida" : "Vencido";
  else if (situacao === "vence-breve")
    texto = dias === 0 ? "Vence hoje" : `Vence em ${dias} dia${dias === 1 ? "" : "s"}`;
  else if (situacao === "valido") texto = feminino ? "Válida" : "Válido";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${ESTILO_STATUS[situacao]}`}
    >
      {texto}
    </span>
  );
}

function ValorTabela({
  valor,
  exibir,
  rotulo,
  mono = true,
}: {
  valor: string;
  exibir: string;
  rotulo: string;
  mono?: boolean;
}) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1">
      <span className={`min-w-0 truncate ${mono ? "font-mono" : ""}`} title={valor || undefined}>
        {exibir || "—"}
      </span>
      {valor && (
        <button
          type="button"
          onClick={() => copiar(valor, rotulo)}
          className="shrink-0 rounded p-0.5 text-muted-foreground transition hover:bg-primary/10 hover:text-primary"
          title={`Copiar ${rotulo.toLowerCase()}`}
          aria-label={`Copiar ${rotulo.toLowerCase()}`}
        >
          <Copy className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

function Campo({
  rotulo,
  valor,
  exibir,
  copiavel = true,
  className = "",
}: {
  rotulo: string;
  valor: string;
  exibir: string;
  copiavel?: boolean;
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        {rotulo}
      </dt>
      <dd className="flex min-w-0 items-center gap-1">
        <span className="min-w-0 truncate font-mono text-xs font-bold" title={valor || undefined}>
          {exibir || "—"}
        </span>
        {valor && copiavel && (
          <button
            type="button"
            onClick={() => copiar(valor, rotulo)}
            className="shrink-0 rounded p-0.5 text-muted-foreground transition hover:bg-primary/10 hover:text-primary"
            title={`Copiar ${rotulo.toLowerCase()}`}
            aria-label={`Copiar ${rotulo.toLowerCase()}`}
          >
            <Copy className="h-3 w-3" />
          </button>
        )}
      </dd>
    </div>
  );
}

export default function Diretorio() {
  const [secao, setSecao] = useState<Secao>("motoristas");
  const [busca, setBusca] = useState("");
  const [mostrarSensiveis, setMostrarSensiveis] = useState(false);

  const resumoCnh = useMemo(
    () => resumirValidades(MOTORISTAS.map((motorista) => motorista.validadeCnh)),
    [],
  );
  const resumoCartoes = useMemo(
    () => resumirValidades(CARTOES.map((cartao) => cartao.validade)),
    [],
  );

  const motoristas = useMemo(
    () =>
      MOTORISTAS_ORDENADOS.filter((motorista) =>
        combina(
          [
            motorista.nome,
            motorista.cpf,
            formatarDocumento(motorista.cpf),
            motorista.cnh,
            formatarDocumento(motorista.cnh),
            motorista.codigoApp,
            motorista.idCobli,
            motorista.placa,
          ],
          busca,
        ),
      ),
    [busca],
  );

  const cartoes = useMemo(
    () =>
      CARTOES.filter((cartao) =>
        combina(
          [
            cartao.placa,
            cartao.senha,
            cartao.cartao,
            cartao.codigo,
            cartao.motorista,
            cartao.pix,
            cartao.banco,
            cartao.valor,
          ],
          busca,
        ),
      ),
    [busca],
  );

  const pixMotoristas = useMemo(
    () => PIX_MOTORISTAS.filter((pix) => combina([pix.nome, pix.pix, pix.banco, pix.valor], busca)),
    [busca],
  );

  const fornecedores = useMemo(
    () =>
      FORNECEDORES_ORDENADOS.filter((fornecedor) =>
        combina(
          [fornecedor.fornecedor, fornecedor.banco, fornecedor.agencia, fornecedor.conta],
          busca,
        ),
      ),
    [busca],
  );

  const semPlaca = MOTORISTAS.filter((motorista) => !motorista.placa).length;
  const bancos = new Set(FORNECEDORES.map((fornecedor) => fornecedor.banco)).size;
  const totalRegistros =
    MOTORISTAS.length + CARTOES.length + PIX_MOTORISTAS.length + FORNECEDORES.length;

  const placeholder =
    secao === "motoristas"
      ? "Buscar motorista, CPF, CNH, placa ou código..."
      : secao === "cartoes"
        ? "Buscar placa, motorista, cartão, PIX ou banco..."
        : "Buscar fornecedor, banco, agência ou conta...";

  const exportar = () => {
    if (secao === "motoristas") {
      baixarCsv("motoristas", [
        ["Nome", "CPF", "CNH", "Validade CNH", "Código do app", "ID Cobli", "Placa"],
        ...motoristas.map((motorista) => [
          motorista.nome,
          formatarDocumento(motorista.cpf),
          formatarDocumento(motorista.cnh),
          motorista.validadeCnh,
          motorista.codigoApp,
          motorista.idCobli,
          formatarPlaca(motorista.placa),
        ]),
      ]);
    } else if (secao === "cartoes") {
      baixarCsv("veiculos-cartoes", [
        ["Placa", "Senha", "Validade", "Cartão", "Código", "Motorista", "PIX", "Banco", "Valor"],
        ...cartoes.map((cartao) => [
          cartao.placa,
          cartao.senha,
          cartao.validade,
          cartao.cartao,
          cartao.codigo,
          cartao.motorista,
          cartao.pix,
          cartao.banco,
          cartao.valor,
        ]),
        ...pixMotoristas.map((pix) => [
          "",
          "",
          "",
          "",
          "",
          pix.nome,
          pix.pix,
          pix.banco,
          pix.valor,
        ]),
      ]);
      toast.info("O CSV de cartões inclui senhas e números completos.");
    } else {
      baixarCsv("fornecedores", [
        ["Fornecedor", "Banco", "Agência", "Conta corrente"],
        ...fornecedores.map((fornecedor) => [
          fornecedor.fornecedor,
          fornecedor.banco,
          fornecedor.agencia,
          fornecedor.conta,
        ]),
      ]);
    }
    toast.success("CSV gerado");
  };

  const nenhumResultado =
    (secao === "motoristas" && motoristas.length === 0) ||
    (secao === "cartoes" && cartoes.length === 0 && pixMotoristas.length === 0) ||
    (secao === "fornecedores" && fornecedores.length === 0);

  return (
    <div className="space-y-4">
      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">
              Diretório da operação
            </p>
            <p className="text-xs text-muted-foreground">
              Motoristas, veículos/cartões e fornecedores em um só lugar
            </p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
            {totalRegistros} registros
          </span>
        </div>

        <CardContent className="cartao-azul-corpo space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setSecao("motoristas")}
              aria-pressed={secao === "motoristas"}
              className={`rounded-xl border-2 p-3 text-left transition ${secao === "motoristas" ? "border-primary bg-primary/10 ring-2 ring-primary/25" : "border-border/60 bg-muted/15 hover:border-primary/60"}`}
            >
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Users className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Motoristas
                </span>
              </span>
              <span className="mt-2 flex items-end gap-2">
                <span className="font-display text-2xl font-black leading-none">
                  {MOTORISTAS.length}
                </span>
                <span className="pb-0.5 text-[10px] font-bold text-muted-foreground">
                  {semPlaca} sem placa
                </span>
              </span>
              <span
                className={`mt-1 block text-[11px] font-semibold ${resumoCnh.vencido ? "text-destructive" : "text-muted-foreground"}`}
              >
                {textoResumo(resumoCnh, true)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSecao("cartoes")}
              aria-pressed={secao === "cartoes"}
              className={`rounded-xl border-2 p-3 text-left transition ${secao === "cartoes" ? "border-primary bg-primary/10 ring-2 ring-primary/25" : "border-border/60 bg-muted/15 hover:border-primary/60"}`}
            >
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <CreditCard className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Veículos e cartões
                </span>
              </span>
              <span className="mt-2 flex items-end gap-2">
                <span className="font-display text-2xl font-black leading-none">
                  {CARTOES.length}
                </span>
                <span className="pb-0.5 text-[10px] font-bold text-muted-foreground">
                  + {PIX_MOTORISTAS.length} PIX
                </span>
              </span>
              <span
                className={`mt-1 block text-[11px] font-semibold ${resumoCartoes.vencido ? "text-destructive" : "text-muted-foreground"}`}
              >
                {textoResumo(resumoCartoes)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSecao("fornecedores")}
              aria-pressed={secao === "fornecedores"}
              className={`rounded-xl border-2 p-3 text-left transition ${secao === "fornecedores" ? "border-primary bg-primary/10 ring-2 ring-primary/25" : "border-border/60 bg-muted/15 hover:border-primary/60"}`}
            >
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Building2 className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Fornecedores
                </span>
              </span>
              <span className="mt-2 flex items-end gap-2">
                <span className="font-display text-2xl font-black leading-none">
                  {FORNECEDORES.length}
                </span>
                <span className="pb-0.5 text-[10px] font-bold text-muted-foreground">
                  {bancos} bancos
                </span>
              </span>
              <span className="mt-1 block text-[11px] font-semibold text-muted-foreground">
                Dados para pagamento
              </span>
            </button>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>
              Dados transcritos das imagens enviadas. Confira os valores antes de usar. Senhas,
              cartões, documentos, PIX e contas ficam ocultos por padrão.
            </p>
          </div>

          <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Seções do diretório">
              {SECOES.map(({ id, rotulo, Icone }) => {
                const total =
                  id === "motoristas"
                    ? MOTORISTAS.length
                    : id === "cartoes"
                      ? CARTOES.length
                      : FORNECEDORES.length;
                const ativo = secao === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={ativo}
                    onClick={() => setSecao(id)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border-2 px-2.5 text-xs font-bold transition ${ativo ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/30" : "border-border/60 bg-muted/20 text-muted-foreground hover:border-primary/60 hover:text-foreground"}`}
                  >
                    <Icone className="h-3.5 w-3.5" />
                    <span>{rotulo}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${ativo ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                    >
                      {total}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[15rem] flex-1 space-y-1">
                <Label htmlFor="busca-diretorio">Buscar</Label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="busca-diretorio"
                    value={busca}
                    onChange={(evento) => setBusca(evento.target.value)}
                    placeholder={placeholder}
                    className="h-10 pl-8"
                  />
                </div>
              </div>
              <BotaoLimpar className="h-10" aoLimpar={() => setBusca("")} />
              <Button type="button" variant="outline" className="h-10 gap-1.5" onClick={exportar}>
                <Download className="h-4 w-4" />
                CSV
              </Button>
              <div className="flex h-10 items-center gap-2 rounded-lg border border-border/60 bg-muted/20 px-2.5">
                {mostrarSensiveis ? (
                  <Eye className="h-4 w-4 text-primary" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                )}
                <Label htmlFor="mostrar-sensiveis" className="cursor-pointer text-[11px] font-bold">
                  {mostrarSensiveis ? "Dados visíveis" : "Mostrar dados"}
                </Label>
                <Switch
                  id="mostrar-sensiveis"
                  checked={mostrarSensiveis}
                  onCheckedChange={setMostrarSensiveis}
                  aria-label="Mostrar dados sensíveis"
                />
              </div>
            </div>
          </div>

          {nenhumResultado && (
            <p className="rounded-lg border border-dashed border-border/70 bg-muted/10 px-3 py-6 text-center text-sm text-muted-foreground">
              Nenhum registro encontrado para a busca atual.
            </p>
          )}

          {secao === "motoristas" && motoristas.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full min-w-[980px] border-separate border-spacing-0 text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-2.5 py-2 text-left font-bold">Motorista</th>
                    <th className="px-2.5 py-2 text-left font-bold">CPF</th>
                    <th className="px-2.5 py-2 text-left font-bold">CNH</th>
                    <th className="px-2.5 py-2 text-left font-bold">Validade da CNH</th>
                    <th className="px-2.5 py-2 text-left font-bold">Cobli</th>
                    <th className="px-2.5 py-2 text-left font-bold">Placa</th>
                  </tr>
                </thead>
                <tbody>
                  {motoristas.map((motorista) => (
                    <tr
                      key={`${motorista.nome}-${motorista.cpf}`}
                      className="border-t border-border/50 align-middle odd:bg-background/40 hover:bg-primary/5"
                    >
                      <td className="px-2.5 py-2">
                        <p className="font-bold">{motorista.nome}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Código do app: {motorista.codigoApp || "—"}
                        </p>
                      </td>
                      <td className="px-2.5 py-2">
                        <ValorTabela
                          valor={formatarDocumento(motorista.cpf)}
                          exibir={
                            mostrarSensiveis
                              ? formatarDocumento(motorista.cpf)
                              : mascararDocumento(motorista.cpf)
                          }
                          rotulo="CPF"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <ValorTabela
                          valor={formatarDocumento(motorista.cnh)}
                          exibir={
                            mostrarSensiveis
                              ? formatarDocumento(motorista.cnh)
                              : mascararDocumento(motorista.cnh)
                          }
                          rotulo="CNH"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <div className="flex flex-col gap-1">
                          <span className="font-mono font-bold">
                            {motorista.validadeCnh || "—"}
                          </span>
                          <StatusValidade data={motorista.validadeCnh} feminino />
                        </div>
                      </td>
                      <td className="px-2.5 py-2 font-mono font-bold">
                        {motorista.idCobli || "—"}
                      </td>
                      <td className="px-2.5 py-2">
                        {motorista.placa ? (
                          <span className="inline-flex items-center gap-1 rounded border border-border/70 bg-background/60 px-1.5 py-0.5 font-mono font-black">
                            {formatarPlaca(motorista.placa)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {secao === "cartoes" && (
            <div className="space-y-4">
              {cartoes.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {cartoes.map((cartao) => (
                    <article
                      key={cartao.placa}
                      className="rounded-xl border-2 border-border/60 bg-muted/15 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <PlacaVeiculo texto={cartao.placa} compacta />
                          <p className="mt-1 truncate text-sm font-bold" title={cartao.motorista}>
                            {cartao.motorista || "Motorista não informado"}
                          </p>
                        </div>
                        <StatusValidade data={cartao.validade} />
                      </div>

                      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                        <Campo
                          rotulo="Senha"
                          valor={cartao.senha}
                          exibir={mostrarSensiveis ? cartao.senha : mascararSenha(cartao.senha)}
                        />
                        <Campo
                          rotulo="Validade"
                          valor={cartao.validade}
                          exibir={cartao.validade}
                          copiavel={false}
                        />
                        <Campo
                          rotulo="Cartão"
                          className="col-span-2"
                          valor={cartao.cartao}
                          exibir={mostrarSensiveis ? cartao.cartao : mascararCartao(cartao.cartao)}
                        />
                        <Campo
                          rotulo="Código"
                          valor={cartao.codigo}
                          exibir={cartao.codigo || "—"}
                        />
                        <Campo
                          rotulo="Valor"
                          valor={dinheiro(cartao.valor)}
                          exibir={dinheiro(cartao.valor) || "—"}
                          copiavel={false}
                        />
                        <Campo
                          rotulo="PIX"
                          className="col-span-2"
                          valor={cartao.pix}
                          exibir={mostrarSensiveis ? cartao.pix : mascararPix(cartao.pix)}
                        />
                        <Campo
                          rotulo="Banco"
                          valor={cartao.banco}
                          exibir={cartao.banco || "—"}
                          copiavel={false}
                        />
                      </dl>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-3 h-8 w-full gap-1.5 text-[11px]"
                        onClick={() =>
                          copiar(`${cartao.senha} · ${cartao.cartao}`, "Senha e cartão")
                        }
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Copiar senha e cartão
                      </Button>
                    </article>
                  ))}
                </div>
              )}

              {pixMotoristas.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-display text-sm font-black uppercase tracking-wide">
                        PIX sem cartão vinculado
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Motoristas que aparecem no relatório sem placa/cartão correspondente
                      </p>
                    </div>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                      {pixMotoristas.length}
                    </span>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-border/70">
                    <table className="w-full min-w-[720px] border-separate border-spacing-0 text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-2.5 py-2 text-left font-bold">Motorista</th>
                          <th className="px-2.5 py-2 text-left font-bold">PIX</th>
                          <th className="px-2.5 py-2 text-left font-bold">Banco</th>
                          <th className="px-2.5 py-2 text-left font-bold">Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pixMotoristas.map((pix) => (
                          <tr
                            key={`${pix.nome}-${pix.pix}`}
                            className="border-t border-border/50 odd:bg-background/40 hover:bg-primary/5"
                          >
                            <td className="px-2.5 py-2 font-bold">{pix.nome}</td>
                            <td className="px-2.5 py-2">
                              <ValorTabela
                                valor={pix.pix}
                                exibir={mostrarSensiveis ? pix.pix : mascararPix(pix.pix)}
                                rotulo="PIX"
                              />
                            </td>
                            <td className="px-2.5 py-2">{pix.banco || "—"}</td>
                            <td className="px-2.5 py-2 font-mono font-bold">
                              {dinheiro(pix.valor) || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {secao === "fornecedores" && fornecedores.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full min-w-[760px] border-separate border-spacing-0 text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-2.5 py-2 text-left font-bold">Fornecedor</th>
                    <th className="px-2.5 py-2 text-left font-bold">Banco</th>
                    <th className="px-2.5 py-2 text-left font-bold">Agência</th>
                    <th className="px-2.5 py-2 text-left font-bold">Conta corrente</th>
                  </tr>
                </thead>
                <tbody>
                  {fornecedores.map((fornecedor, indice) => (
                    <tr
                      key={`${fornecedor.fornecedor}-${fornecedor.banco}-${fornecedor.conta}-${indice}`}
                      className="border-t border-border/50 odd:bg-background/40 hover:bg-primary/5"
                    >
                      <td className="px-2.5 py-2 font-bold">
                        {fornecedor.fornecedor || (
                          <span className="font-normal text-muted-foreground">
                            Sem nome no relatório
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2">{fornecedor.banco || "—"}</td>
                      <td className="px-2.5 py-2 font-mono font-bold">
                        {fornecedor.agencia || "—"}
                      </td>
                      <td className="px-2.5 py-2">
                        <ValorTabela
                          valor={fornecedor.conta}
                          exibir={
                            mostrarSensiveis ? fornecedor.conta : mascararConta(fornecedor.conta)
                          }
                          rotulo="Conta"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
            {secao === "cartoes" ? (
              <>
                <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Os cartões seguem a placa informada no relatório de cartões. Algumas placas
                  divergem do relatório de motoristas; confira antes de pagar.
                </span>
              </>
            ) : secao === "fornecedores" ? (
              <>
                <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  As três últimas linhas não trazem o nome do fornecedor na imagem; os dados
                  bancários foram mantidos como estão.
                </span>
              </>
            ) : (
              <>
                <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Use o botão “Mostrar dados” para ver CPF e CNH e o ícone de copiar para levar cada
                  valor ao financeiro.
                </span>
              </>
            )}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
