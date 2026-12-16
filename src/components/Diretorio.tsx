import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import {
  AlertTriangle,
  Building2,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  Users,
  MapPin,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PlacaVeiculo } from "@/components/Identificacao";
import { BotaoLimpar } from "@/components/BotaoLimpar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { normalizarChave } from "@/lib/enderecos";
import { registrarLog } from "@/lib/logs";
import { ACEITA_PLANILHA, baixarCsv, baixarXlsx, lerPlanilha } from "@/lib/planilha";
import {
  apenasDigitos,
  diasAte,
  formatarDocumento,
  mascararCartao,
  mascararConta,
  mascararDocumento,
  mascararPix,
  mascararSenha,
  novoIdDiretorio,
  resumirValidades,
  situacaoValidade,
  valorMonetario,
  type CartaoVeiculo,
  type DiretorioDados,
  type FornecedorPagamento,
  type MotoristaCadastro,
  type PixMotorista,
  type SituacaoValidade,
} from "@/lib/diretorio";
import { formatarPlaca } from "@/lib/viagens";

type Secao = "motoristas" | "cartoes" | "fornecedores";
type TipoRegistro = "motorista" | "cartao" | "pix" | "fornecedor";

type Props = {
  dados: DiretorioDados;
  setDados: Dispatch<SetStateAction<DiretorioDados>>;
};

type Formulario = {
  tipo: TipoRegistro;
  id: string | null;
  valores: Record<string, string>;
};

const SECOES: Array<{ id: Secao; rotulo: string; Icone: typeof Users }> = [
  { id: "motoristas", rotulo: "Motoristas", Icone: Users },
  { id: "cartoes", rotulo: "Veículos e cartões", Icone: CreditCard },
  { id: "fornecedores", rotulo: "Pagador", Icone: Building2 },
];

const CAMPOS_INICIAIS: Record<TipoRegistro, Record<string, string>> = {
  motorista: {
    nome: "",
    cpf: "",
    cnh: "",
    validadeCnh: "",
    codigoApp: "",
    idCobli: "",
    placa: "",
    pix: "",
    banco: "",
    telefone: "",
    endereco: "",
  },
  cartao: {
    placa: "",
    senha: "",
    validade: "",
    cartao: "",
    codigo: "",
    motorista: "",
    pix: "",
    banco: "",
    valor: "",
  },
  pix: { nome: "", pix: "", banco: "", valor: "" },
  fornecedor: { fornecedor: "", banco: "", agencia: "", conta: "" },
};

const NOMES_TIPO: Record<TipoRegistro, string> = {
  motorista: "motorista",
  cartao: "veículo/cartão",
  pix: "PIX",
  fornecedor: "fornecedor",
};

const dinheiro = (valor: number | null) =>
  valor == null ? "" : valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const ESTILO_STATUS: Record<SituacaoValidade, string> = {
  vencido: "border-destructive/50 bg-destructive/10 text-destructive",
  "vence-breve": "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  valido: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  "sem-data": "border-border bg-muted/40 text-muted-foreground",
};

const textoLimpo = (valor: unknown) => String(valor ?? "").trim().replace(/\s+/g, " ");

const valoresDoRegistro = (registro: object) =>
  Object.fromEntries(
    Object.entries(registro)
      .filter(([chave]) => chave !== "id")
      .map(([chave, valor]) => [chave, valor == null ? "" : String(valor)]),
  );

const upsert = <T extends { id: string }>(lista: T[], item: T): T[] =>
  lista.some((registro) => registro.id === item.id)
    ? lista.map((registro) => (registro.id === item.id ? item : registro))
    : [...lista, item];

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

function CampoForm({
  id,
  rotulo,
  valor,
  aoMudar,
  placeholder,
  tipo = "text",
  inputMode,
  className = "",
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  placeholder?: string;
  tipo?: string;
  inputMode?: "text" | "numeric" | "decimal" | "tel" | "email";
  className?: string;
}) {
  return (
    <div className={`space-y-1 ${className}`}>
      <Label htmlFor={id} className="text-[11px]">
        {rotulo}
      </Label>
      <Input
        id={id}
        type={tipo}
        inputMode={inputMode}
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        placeholder={placeholder}
        className="h-10"
      />
    </div>
  );
}

function AcoesRegistro({
  rotulo,
  aoEditar,
  aoExcluir,
}: {
  rotulo: string;
  aoEditar: () => void;
  aoExcluir: () => void;
}) {
  return (
    <span className="inline-flex shrink-0 items-center">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-7 w-7"
        onClick={aoEditar}
        title={`Editar ${rotulo}`}
        aria-label={`Editar ${rotulo}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-7 w-7 text-destructive hover:text-destructive"
        onClick={aoExcluir}
        title={`Excluir ${rotulo}`}
        aria-label={`Excluir ${rotulo}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </span>
  );
}

export default function Diretorio({ dados, setDados }: Props) {
  const [secao, setSecao] = useState<Secao>("motoristas");
  const [busca, setBusca] = useState("");
  const [mostrarSensiveis, setMostrarSensiveis] = useState(false);
  const [formulario, setFormulario] = useState<Formulario | null>(null);

  const motoristasOrdenados = useMemo(
    () => [...dados.motoristas].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [dados.motoristas],
  );
  const fornecedoresOrdenados = useMemo(
    () =>
      [...dados.fornecedores].sort((a, b) =>
        (a.fornecedor || "Sem nome").localeCompare(b.fornecedor || "Sem nome", "pt-BR"),
      ),
    [dados.fornecedores],
  );

  const resumoCnh = useMemo(
    () => resumirValidades(dados.motoristas.map((motorista) => motorista.validadeCnh)),
    [dados.motoristas],
  );
  const resumoCartoes = useMemo(
    () => resumirValidades(dados.cartoes.map((cartao) => cartao.validade)),
    [dados.cartoes],
  );

  const motoristas = useMemo(
    () =>
      motoristasOrdenados.filter((motorista) =>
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
            motorista.pix,
            motorista.banco,
            motorista.telefone,
            motorista.endereco,
          ],
          busca,
        ),
      ),
    [busca, motoristasOrdenados],
  );

  const cartoes = useMemo(
    () =>
      dados.cartoes.filter((cartao) =>
        combina(
          [
            cartao.placa,
            cartao.senha,
            cartao.cartao,
            cartao.codigo,
            cartao.valor,
          ],
          busca,
        ),
      ),
    [busca, dados.cartoes],
  );

  const pixMotoristas = useMemo(
    () =>
      dados.pix.filter((pix) => combina([pix.nome, pix.pix, pix.banco, pix.valor], busca)),
    [busca, dados.pix],
  );

  const fornecedores = useMemo(
    () =>
      fornecedoresOrdenados.filter((fornecedor) =>
        combina(
          [fornecedor.fornecedor, fornecedor.banco, fornecedor.agencia, fornecedor.conta],
          busca,
        ),
      ),
    [busca, fornecedoresOrdenados],
  );

  const semPlaca = dados.motoristas.filter((motorista) => !motorista.placa).length;
  const bancos = new Set(dados.fornecedores.map((fornecedor) => fornecedor.banco)).size;
  const totalRegistros =
    dados.motoristas.length + dados.cartoes.length + dados.pix.length + dados.fornecedores.length;

  const placeholder =
    secao === "motoristas"
      ? "Buscar motorista, CPF, CNH, PIX, telefone ou endereço..."
      : secao === "cartoes"
        ? "Buscar placa ou cartão..."
        : "Buscar pagador, banco, agência ou conta...";

  const abrirNovo = (tipo: TipoRegistro) =>
    setFormulario({ tipo, id: null, valores: { ...CAMPOS_INICIAIS[tipo] } });

  const abrirEdicao = (tipo: TipoRegistro, registro: object) =>
    setFormulario({ tipo, id: (registro as { id: string }).id, valores: valoresDoRegistro(registro) });

  const atualizarCampo = (campo: string, valor: string) =>
    setFormulario((anterior) =>
      anterior ? { ...anterior, valores: { ...anterior.valores, [campo]: valor } } : anterior,
    );

  const excluir = (tipo: TipoRegistro, id: string, descricao: string) => {
    if (!confirm(`Excluir ${descricao}?`)) return;
    setDados((anterior) => {
      if (tipo === "motorista")
        return { ...anterior, motoristas: anterior.motoristas.filter((item) => item.id !== id) };
      if (tipo === "cartao")
        return { ...anterior, cartoes: anterior.cartoes.filter((item) => item.id !== id) };
      if (tipo === "pix")
        return { ...anterior, pix: anterior.pix.filter((item) => item.id !== id) };
      return {
        ...anterior,
        fornecedores: anterior.fornecedores.filter((item) => item.id !== id),
      };
    });
    void registrarLog("Removeu do diretório", descricao, "EXCLUSAO");
    toast.success("Registro excluído");
  };

  const salvarFormulario = () => {
    if (!formulario) return;
    const v = formulario.valores;
    const editando = formulario.id !== null;
    const id = formulario.id ?? novoIdDiretorio(formulario.tipo.slice(0, 3));
    const valor = (campo: string) => textoLimpo(v[campo]);

    if (formulario.tipo === "motorista") {
      if (!valor("nome")) {
        toast.error("Informe o nome do motorista.");
        return;
      }
      const registro: MotoristaCadastro = {
        id,
        nome: valor("nome"),
        cpf: apenasDigitos(v["cpf"]),
        cnh: apenasDigitos(v["cnh"]),
        validadeCnh: valor("validadeCnh"),
        codigoApp: valor("codigoApp").toLocaleUpperCase("pt-BR"),
        idCobli: valor("idCobli").toLocaleUpperCase("pt-BR"),
        placa: formatarPlaca(valor("placa")),
        pix: valor("pix"),
        banco: valor("banco").toLocaleUpperCase("pt-BR"),
        telefone: valor("telefone"),
        endereco: valor("endereco"),
      };
      setDados((anterior) => ({
        ...anterior,
        motoristas: upsert(anterior.motoristas, registro),
      }));
      void registrarLog(editando ? "Editou motorista" : "Adicionou motorista", registro.nome);
      toast.success(editando ? "Motorista atualizado" : "Motorista adicionado");
    } else if (formulario.tipo === "cartao") {
      if (!formatarPlaca(valor("placa"))) {
        toast.error("Informe a placa do veículo.");
        return;
      }
      const registro: CartaoVeiculo = {
        id,
        placa: formatarPlaca(valor("placa")),
        senha: valor("senha"),
        validade: valor("validade"),
        cartao: valor("cartao"),
        codigo: valor("codigo"),
        motorista: "",
        pix: "",
        banco: "",
        valor: valorMonetario(v["valor"]),
      };
      setDados((anterior) => ({ ...anterior, cartoes: upsert(anterior.cartoes, registro) }));
      void registrarLog(
        editando ? "Editou veículo/cartão" : "Adicionou veículo/cartão",
        registro.placa,
      );
      toast.success(editando ? "Veículo/cartão atualizado" : "Veículo/cartão adicionado");
    } else if (formulario.tipo === "pix") {
      if (!valor("nome") && !valor("pix")) {
        toast.error("Informe o nome ou a chave PIX.");
        return;
      }
      const registro: PixMotorista = {
        id,
        nome: valor("nome"),
        pix: valor("pix"),
        banco: valor("banco").toLocaleUpperCase("pt-BR"),
        valor: valorMonetario(v["valor"]),
      };
      setDados((anterior) => ({ ...anterior, pix: upsert(anterior.pix, registro) }));
      void registrarLog(editando ? "Editou PIX" : "Adicionou PIX", registro.nome || registro.pix);
      toast.success(editando ? "PIX atualizado" : "PIX adicionado");
    } else {
      if (!valor("fornecedor") && !valor("conta")) {
        toast.error("Informe o pagador ou a conta.");
        return;
      }
      const registro: FornecedorPagamento = {
        id,
        fornecedor: valor("fornecedor"),
        banco: valor("banco").toLocaleUpperCase("pt-BR"),
        agencia: valor("agencia"),
        conta: valor("conta"),
      };
      setDados((anterior) => ({
        ...anterior,
        fornecedores: upsert(anterior.fornecedores, registro),
      }));
      void registrarLog(
        editando ? "Editou pagador" : "Adicionou pagador",
        registro.fornecedor || registro.conta,
      );
      toast.success(editando ? "Pagador atualizado" : "Pagador adicionado");
    }

    setFormulario(null);
  };

  const exportar = async (formato: "csv" | "xlsx") => {
    const baixar = async (nome: string, linhas: Array<Array<string | number | null>>) => {
      const [cabecalho, ...corpo] = linhas;
      if (formato === "csv") baixarCsv(`${nome}.csv`, (cabecalho ?? []).map(String), corpo);
      else await baixarXlsx(`${nome}.xlsx`, (cabecalho ?? []).map(String), corpo);
    };
    if (secao === "motoristas") {
      await baixar("motoristas", [
        ["Nome", "CPF", "CNH", "Validade CNH", "Código do app", "ID Cobli", "Placa", "PIX", "Banco", "Telefone", "Endereço"],
        ...motoristas.map((motorista) => [
          motorista.nome,
          formatarDocumento(motorista.cpf),
          formatarDocumento(motorista.cnh),
          motorista.validadeCnh,
          motorista.codigoApp,
          motorista.idCobli,
          formatarPlaca(motorista.placa),
          motorista.pix,
          motorista.banco,
          motorista.telefone,
          motorista.endereco,
        ]),
      ]);
    } else if (secao === "cartoes") {
      await baixar("veiculos-cartoes", [
        ["Placa", "Senha", "Validade", "Cartão", "Código", "Valor"],
        ...cartoes.map((cartao) => [
          cartao.placa,
          cartao.senha,
          cartao.validade,
          cartao.cartao,
          cartao.codigo,
          cartao.valor,
        ]),
      ]);
      toast.info("O arquivo de cartões inclui senhas e números completos.");
    } else {
      await baixar("fornecedores", [
        ["Pagador", "Banco", "Agência", "Conta corrente"],
        ...fornecedores.map((fornecedor) => [
          fornecedor.fornecedor,
          fornecedor.banco,
          fornecedor.agencia,
          fornecedor.conta,
        ]),
      ]);
    }
    toast.success(`${formato.toUpperCase()} gerado`);
  };

  const importar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    try {
      const linhas = await lerPlanilha(arquivo);
      if (linhas.length < 2) { toast.error("Nenhum registro encontrado no CSV/XLSX."); return; }
      const cabecalho = (linhas[0] ?? []).map((c) => normalizarChave(c));
      const col = (...nomes: string[]) => cabecalho.findIndex((c) => nomes.some((nome) => c === normalizarChave(nome) || c.startsWith(normalizarChave(nome))));
      const pegar = (linha: string[], ...nomes: string[]) => { const i = col(...nomes); return i >= 0 ? textoLimpo(linha[i]) : ""; };
      const corpo = linhas.slice(1).filter((linha) => linha.some((c) => String(c).trim()));
      if (!confirm(`Importar ${corpo.length} registro(s) do CSV/XLSX para esta seção? Quem já existe é atualizado, sem duplicar.`)) return;
      let total = 0;
      setDados((anterior) => {
        if (secao === "motoristas") {
          const lista = [...anterior.motoristas];
          for (const linha of corpo) {
            const nome = pegar(linha, "Nome", "Motorista");
            if (!nome) continue;
            const i = lista.findIndex((m) => normalizarChave(m.nome) === normalizarChave(nome));
            const base = i >= 0 ? lista[i] : null;
            const registro: MotoristaCadastro = {
              id: base?.id ?? novoIdDiretorio("mot"), nome,
              cpf: apenasDigitos(pegar(linha, "CPF")) || base?.cpf || "",
              cnh: apenasDigitos(pegar(linha, "CNH")) || base?.cnh || "",
              validadeCnh: pegar(linha, "Validade CNH", "Validade") || base?.validadeCnh || "",
              codigoApp: (pegar(linha, "Código do app", "Codigo") || base?.codigoApp || "").toLocaleUpperCase("pt-BR"),
              idCobli: (pegar(linha, "ID Cobli", "Cobli") || base?.idCobli || "").toLocaleUpperCase("pt-BR"),
              placa: formatarPlaca(pegar(linha, "Placa")) || base?.placa || "",
              pix: pegar(linha, "PIX") || base?.pix || "",
              banco: (pegar(linha, "Banco") || base?.banco || "").toLocaleUpperCase("pt-BR"),
              telefone: pegar(linha, "Telefone") || base?.telefone || "",
              endereco: pegar(linha, "Endereço", "Endereco") || base?.endereco || "",
            };
            if (i >= 0) lista[i] = registro; else lista.push(registro);
            total += 1;
          }
          return { ...anterior, motoristas: lista };
        }
        if (secao === "cartoes") {
          const lista = [...anterior.cartoes];
          for (const linha of corpo) {
            const placa = formatarPlaca(pegar(linha, "Placa"));
            if (!placa) continue;
            const i = lista.findIndex((c) => c.placa === placa);
            const base = i >= 0 ? lista[i] : null;
            const registro: CartaoVeiculo = {
              id: base?.id ?? novoIdDiretorio("car"), placa,
              senha: pegar(linha, "Senha") || base?.senha || "",
              validade: pegar(linha, "Validade") || base?.validade || "",
              cartao: pegar(linha, "Cartão", "Cartao") || base?.cartao || "",
              codigo: pegar(linha, "Código", "Codigo") || base?.codigo || "",
              motorista: "", pix: "", banco: "",
              valor: valorMonetario(pegar(linha, "Valor")) ?? base?.valor ?? null,
            };
            if (i >= 0) lista[i] = registro; else lista.push(registro);
            total += 1;
          }
          return { ...anterior, cartoes: lista };
        }
        const lista = [...anterior.fornecedores];
        for (const linha of corpo) {
          const nome = pegar(linha, "Pagador", "Fornecedor", "Nome");
          const conta = pegar(linha, "Conta corrente", "Conta");
          if (!nome && !conta) continue;
          const i = lista.findIndex((f) => (nome && normalizarChave(f.fornecedor) === normalizarChave(nome)) || (conta && f.conta === conta));
          const base = i >= 0 ? lista[i] : null;
          const registro: FornecedorPagamento = {
            id: base?.id ?? novoIdDiretorio("for"),
            fornecedor: nome || base?.fornecedor || "",
            banco: (pegar(linha, "Banco") || base?.banco || "").toLocaleUpperCase("pt-BR"),
            agencia: pegar(linha, "Agência", "Agencia") || base?.agencia || "",
            conta: conta || base?.conta || "",
          };
          if (i >= 0) lista[i] = registro; else lista.push(registro);
          total += 1;
        }
        return { ...anterior, fornecedores: lista };
      });
      void registrarLog("Importou CSV/XLSX", `${secao}: ${total} registro(s)`, "CRIACAO");
      toast.success(`${total} registro(s) importado(s) do CSV/XLSX.`);
    } catch {
      toast.error("Não foi possível importar o CSV/XLSX.");
    }
  };

  const nenhumResultado =
    (secao === "motoristas" && motoristas.length === 0) ||
    (secao === "cartoes" && cartoes.length === 0) ||
    (secao === "fornecedores" && fornecedores.length === 0);

  const camposFormulario = () => {
    if (!formulario) return null;
    const v = formulario.valores;
    const campo = (
      nome: string,
      rotulo: string,
      opcoes: {
        placeholder?: string;
        tipo?: string;
        inputMode?: "text" | "numeric" | "decimal" | "tel" | "email";
        className?: string;
      } = {},
    ) => (
      <CampoForm
        key={nome}
        id={`dir-${formulario.tipo}-${nome}`}
        rotulo={rotulo}
        valor={v[nome] ?? ""}
        aoMudar={(valor) => atualizarCampo(nome, valor)}
        {...opcoes}
      />
    );

    if (formulario.tipo === "motorista") {
      return (
        <>
          {campo("nome", "Nome completo", { placeholder: "Nome do motorista", className: "sm:col-span-2" })}
          {campo("cpf", "CPF", { placeholder: "000.000.000-00", inputMode: "numeric" })}
          {campo("cnh", "CNH", { placeholder: "Número da CNH", inputMode: "numeric" })}
          {campo("validadeCnh", "Validade da CNH", { placeholder: "dd/mm/aaaa" })}
          {campo("placa", "Placa", { placeholder: "ABC-1D23" })}
          {campo("codigoApp", "Código do app", { placeholder: "Ex.: J2H4YL" })}
          {campo("idCobli", "ID Cobli", { placeholder: "Ex.: UD15" })}
          {campo("pix", "PIX", { placeholder: "Chave PIX", className: "sm:col-span-2" })}
          {campo("banco", "Banco do PIX", { placeholder: "Banco" })}
          {campo("telefone", "Telefone", { placeholder: "(11) 90000-0000", inputMode: "tel" })}
          {campo("endereco", "Endereço", { placeholder: "Rua, número, bairro, cidade - UF", className: "sm:col-span-2" })}
        </>
      );
    }

    if (formulario.tipo === "cartao") {
      return (
        <>
          {campo("placa", "Placa", { placeholder: "ABC-1D23" })}
          {campo("senha", "Senha do cartão", { placeholder: "Senha" })}
          {campo("validade", "Validade", { placeholder: "dd/mm/aaaa" })}
          {campo("cartao", "Número do cartão", { placeholder: "0000 0000 0000 0000", className: "sm:col-span-2" })}
          {campo("codigo", "Código", { placeholder: "Código do cartão" })}
          {campo("valor", "Valor", { placeholder: "0,00", inputMode: "decimal" })}
        </>
      );
    }

    if (formulario.tipo === "pix") {
      return (
        <>
          {campo("nome", "Motorista", { placeholder: "Nome do motorista", className: "sm:col-span-2" })}
          {campo("pix", "Chave PIX", { placeholder: "CPF, telefone, e-mail ou chave aleatória", className: "sm:col-span-2" })}
          {campo("banco", "Banco", { placeholder: "Banco" })}
          {campo("valor", "Valor", { placeholder: "0,00", inputMode: "decimal" })}
        </>
      );
    }

    return (
      <>
        {campo("fornecedor", "Pagador", { placeholder: "Nome do pagador", className: "sm:col-span-2" })}
        {campo("banco", "Banco", { placeholder: "Ex.: SANTANDER - 33" })}
        {campo("agencia", "Agência", { placeholder: "Agência", inputMode: "numeric" })}
        {campo("conta", "Conta corrente", { placeholder: "Conta", className: "sm:col-span-2" })}
      </>
    );
  };

  const tituloFormulario = formulario
    ? `${formulario.id ? "Editar" : "Novo"} ${NOMES_TIPO[formulario.tipo]}`
    : "";

  return (
    <div className="space-y-4">
      <Card className="cartao-azul cartao-painel">
        <div className="cartao-azul-cabecalho">
          <div className="min-w-0">
            <p className="font-display text-sm font-black uppercase tracking-wide">
              Informações da operação
            </p>
            <p className="text-xs text-muted-foreground">
              Motoristas, veículos/cartões e pagadores em um só lugar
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
                  {dados.motoristas.length}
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
                  {dados.cartoes.length}
                </span>
                <span className="pb-0.5 text-[10px] font-bold text-muted-foreground">
                  cartões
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
                  Pagador
                </span>
              </span>
              <span className="mt-2 flex items-end gap-2">
                <span className="font-display text-2xl font-black leading-none">
                  {dados.fornecedores.length}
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
                    ? dados.motoristas.length
                    : id === "cartoes"
                      ? dados.cartoes.length
                      : dados.fornecedores.length;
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
              <Button type="button" variant="outline" className="h-10 gap-1.5" onClick={() => void exportar("csv")}>
                <Download className="h-4 w-4" />
                Exportar CSV
              </Button>
              <Button type="button" variant="outline" className="h-10 gap-1.5" onClick={() => void exportar("xlsx")}>
                <Download className="h-4 w-4" />
                Exportar XLSX
              </Button>
              <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-bold">
                <Download className="h-4 w-4 rotate-180" />
                Importar CSV/XLSX
                <input type="file" accept={ACEITA_PLANILHA} className="hidden" onChange={(e) => { void importar(e.target.files?.[0]); e.currentTarget.value = ""; }} />
              </label>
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              Adicione, edite ou exclua registros. As alterações ficam salvas neste navegador.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {secao === "motoristas" && (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 gap-1.5"
                  onClick={() => abrirNovo("motorista")}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Novo motorista
                </Button>
              )}
              {secao === "cartoes" && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 gap-1.5"
                    onClick={() => abrirNovo("cartao")}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Novo veículo/cartão
                  </Button>
                </>
              )}
              {secao === "fornecedores" && (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 gap-1.5"
                  onClick={() => abrirNovo("fornecedor")}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Novo pagador
                </Button>
              )}
            </div>
          </div>

          {nenhumResultado && (
            <p className="rounded-lg border border-dashed border-border/70 bg-muted/10 px-3 py-6 text-center text-sm text-muted-foreground">
              Nenhum registro encontrado para a busca atual.
            </p>
          )}

          {secao === "motoristas" && motoristas.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full min-w-[1500px] border-separate border-spacing-0 text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-2.5 py-2 text-left font-bold">Motorista</th>
                    <th className="px-2.5 py-2 text-left font-bold">CPF</th>
                    <th className="px-2.5 py-2 text-left font-bold">CNH</th>
                    <th className="px-2.5 py-2 text-left font-bold">Validade da CNH</th>
                    <th className="px-2.5 py-2 text-left font-bold">Cobli</th>
                    <th className="px-2.5 py-2 text-left font-bold">Telefone</th>
                    <th className="px-2.5 py-2 text-left font-bold">PIX</th>
                    <th className="px-2.5 py-2 text-left font-bold">Endereço</th>
                    <th className="px-2.5 py-2 text-right font-bold">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {motoristas.map((motorista) => (
                    <tr
                      key={motorista.id}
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
                        <ValorTabela valor={motorista.telefone} exibir={motorista.telefone} rotulo="Telefone" />
                      </td>
                      <td className="px-2.5 py-2">
                        <ValorTabela
                          valor={motorista.pix}
                          exibir={mostrarSensiveis ? motorista.pix : mascararPix(motorista.pix)}
                          rotulo="PIX"
                        />
                        {motorista.banco && <p className="text-[10px] text-muted-foreground">{motorista.banco}</p>}
                      </td>
                      <td className="px-2.5 py-2">
                        {motorista.endereco ? (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(motorista.endereco)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-primary underline"
                            title="Abrir endereço no Maps"
                          >
                            <MapPin className="h-3.5 w-3.5 shrink-0" />
                            {motorista.endereco}
                          </a>
                        ) : "—"}
                      </td>
                      <td className="px-2.5 py-2 text-right">
                        <AcoesRegistro
                          rotulo="motorista"
                          aoEditar={() => abrirEdicao("motorista", motorista)}
                          aoExcluir={() => excluir("motorista", motorista.id, motorista.nome)}
                        />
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
                      key={cartao.id}
                      className="rounded-xl border-2 border-border/60 bg-muted/15 p-3"
                    >
                      <div className="relative flex items-start justify-center">
                        <PlacaVeiculo texto={cartao.placa} compacta />
                        <div className="absolute right-0 top-0 flex shrink-0 items-start gap-0.5">
                          <StatusValidade data={cartao.validade} />
                          <AcoesRegistro
                            rotulo="veículo/cartão"
                            aoEditar={() => abrirEdicao("cartao", cartao)}
                            aoExcluir={() =>
                              excluir(
                                "cartao",
                                cartao.id,
                                cartao.placa,
                              )
                            }
                          />
                        </div>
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

            </div>
          )}

          {secao === "fornecedores" && fornecedores.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full min-w-[860px] border-separate border-spacing-0 text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-2.5 py-2 text-left font-bold">Pagador</th>
                    <th className="px-2.5 py-2 text-left font-bold">Banco</th>
                    <th className="px-2.5 py-2 text-left font-bold">Agência</th>
                    <th className="px-2.5 py-2 text-left font-bold">Conta corrente</th>
                    <th className="px-2.5 py-2 text-right font-bold">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {fornecedores.map((fornecedor) => (
                    <tr
                      key={fornecedor.id}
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
                      <td className="px-2.5 py-2 text-right">
                        <AcoesRegistro
                          rotulo="fornecedor"
                          aoEditar={() => abrirEdicao("fornecedor", fornecedor)}
                          aoExcluir={() =>
                            excluir(
                              "fornecedor",
                              fornecedor.id,
                              fornecedor.fornecedor || fornecedor.conta || "fornecedor",
                            )
                          }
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
                  As três últimas linhas originais não trazem o nome do pagador na imagem; os
                  dados bancários foram mantidos como estão.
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

      <Dialog
        open={formulario !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setFormulario(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="capitalize">{tituloFormulario}</DialogTitle>
            <DialogDescription>
              As alterações ficam salvas neste navegador. Campos como CPF, CNH, senha, cartão, PIX
              e conta continuam ocultos na lista até você ativar “Mostrar dados”.
            </DialogDescription>
          </DialogHeader>

          {formulario && <div className="grid gap-3 sm:grid-cols-2">{camposFormulario()}</div>}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setFormulario(null)}>
              Cancelar
            </Button>
            <Button type="button" onClick={salvarFormulario}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
