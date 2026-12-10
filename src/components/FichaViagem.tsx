import { contaNf, diferencaViagem, kg, kgComSinal, nfsValidas, ordenarNotasPorEntrega, pesoLiquido, pesoViagem, semNumeroNF, type Viagem } from "@/lib/viagens";
import { Ajudante, LocalEntrega, Motorista, PlacaVeiculo } from "@/components/Identificacao";
import { ArquivoLink } from "@/components/campos";

const numeroEntrega = (tipo: string) => (tipo.match(/\d+/) ?? [])[0] ?? "—";

/** Mesmo layout usado nas abas Registros e Por viagem e na ficha de impressão. */
export function FichaViagem({ v }: { v: Viagem }) {
  const peso = pesoViagem(v);
  const diferenca = diferencaViagem(v);
  const qtdTotal = nfsValidas(v).reduce((s, n) => s + (Number(n.qtde) || 0), 0);
  const nfsOrdenadas = ordenarNotasPorEntrega(v.nfs);

  const campo = (rotulo: string, valor: string, destaque = false, classeValor = "") => (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className={`break-words text-base ${classeValor || (destaque ? "font-display text-lg font-black text-primary" : "font-bold text-foreground")}`}>{valor || "—"}</p>
    </div>
  );
  const simNao = (valor: boolean) => (valor ? "SIM" : "NÃO");
  const detalhe = (rotulo: string, valor: string) => (
    <div className="min-w-0">
      <p className="text-[10px] font-black uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="break-words text-xs font-bold text-foreground">{valor || "—"}</p>
    </div>
  );
  const reais = (n: number) => `R$ ${Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const abastecimentos = (v.abastecimentos ?? []).filter((a) => Number(a.litros) || Number(a.valor) || Number(a.km) || a.local?.trim() || a.formaPagamento?.trim() || a.comprovante?.length);
  const abastecimento = abastecimentos.length ? [] : ([
    ["Litros", v.litrosCombustivel ? String(v.litrosCombustivel) : ""],
    ["Valor", v.valorAbastecido ? reais(v.valorAbastecido) : ""],
    ["KM", v.kmAbastecido ? String(v.kmAbastecido) : ""],
    ["Local", v.localAbastecimento || ""],
    ["Pagamento", v.formaPagamento || ""],
  ] as const).filter(([, valor]) => !!valor);

  return (
    <div className="cartao-azul ficha-clara rounded-lg">
      <div className="cartao-azul-cabecalho">
        <div className="min-w-0">
          <p className="font-display text-base font-black uppercase tracking-wide">Viagem {v.data.split("-").reverse().join("/")}</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm opacity-90">
            <PlacaVeiculo texto={v.veiculo || "—"} compacta />
            <Motorista nome={v.motorista || "—"} />
            <Ajudante nome={v.ajudante || "—"} />
            <span>{v.produto || "SEM PRODUTO"}</span>
          </div>
        </div>
        <div className="space-y-0.5 text-right">
          {([
            ["Peso total NFs", kg(peso)],
            ["Quantidade de amarrados", String(qtdTotal)],
            ["Qtde. total de NFs", String(v.nfs.length)],
          ] as const).map(([rotulo, valor]) => (
            <div key={rotulo} className="flex items-center justify-end gap-2">
              <span className="rounded bg-black px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">{rotulo}</span>
              <span className="font-display text-2xl font-black text-white">{valor}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="cartao-azul-corpo">
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-b-2 pb-2 sm:grid-cols-4">
        {campo("Peso entrada", kg(v.entrada), true)}
        {campo("Peso saída", kg(v.saida), true)}
        {campo("Peso líquido", kg(pesoLiquido(v)), true)}
        {campo("Diferença", kgComSinal(diferenca), false, `font-display text-2xl font-black ${diferenca >= 0 ? "text-blue-700" : "text-red-700"}`)}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 border-b-2 pb-2 sm:grid-cols-4 lg:grid-cols-8">
        {detalhe("Paletes", String(v.paletes || 0))}
        {detalhe("Perfil", v.perfil || "")}
        {detalhe("NF p/ acompanhar", v.nfAcompanhar || "")}
        {detalhe("Faturada por", v.faturadaPor || "")}
        {detalhe("Celular", simNao(!!v.celular))}
        {detalhe("Cartão", simNao(!!v.cartao))}
        {detalhe("Rastreado", simNao(!!v.rastreado))}
        {detalhe("Viagem longa", simNao(!!v.viagemLonga))}
      </div>

      {abastecimento.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 border-b-2 pb-2 sm:grid-cols-3 lg:grid-cols-5">
          {abastecimento.map(([rotulo, valor]) => <div key={rotulo}>{detalhe(rotulo, valor)}</div>)}
        </div>
      )}

      {abastecimentos.length > 0 && (
        <div className="mt-2 space-y-2 border-b-2 pb-2">
          {abastecimentos.map((a, i) => (
            <div key={a.id ?? i} className="rounded border border-primary/30 p-2">
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-5">
                {detalhe("Litros", a.litros ? String(a.litros) : "")}
                {detalhe("Valor", a.valor ? reais(a.valor) : "")}
                {detalhe("KM", a.km ? String(a.km) : "")}
                {detalhe("Local", a.local || "")}
                {detalhe("Pagamento", a.formaPagamento || "")}
              </div>
              {!!a.comprovante?.length && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {a.comprovante.map((p) => <ArquivoLink key={p} path={p}>Comprovante</ArquivoLink>)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {v.obs && <p className="mt-2 break-words border-b-2 pb-2 text-xs"><strong className="uppercase">Obs.:</strong> {v.obs}</p>}

      <div className="lista-cartoes overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="bg-muted/60 text-xs font-black uppercase tracking-wide text-foreground">
            <tr>
              <th className="px-2 py-1.5">NF</th>
              <th className="px-2 py-1.5">Qtd</th>
              <th className="px-2 py-1.5">Faturada por</th>
              <th className="px-2 py-1.5">Local</th>
              <th className="px-2 py-1.5 text-right">Peso</th>
              <th className="px-2 py-1.5">Entrega</th>
              <th className="px-2 py-1.5 text-center">OK</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {nfsOrdenadas.map((n, i) => (
              <tr key={i} className={[contaNf(n) ? "" : "text-muted-foreground line-through", semNumeroNF(n) ? "nf-sem-numero" : ""].filter(Boolean).join(" ")}>
                <td className="px-2 py-1.5 font-bold" data-label="NF">{n.tipoDocumento === "ORÇAMENTO" && <span className="mr-1 rounded bg-primary/20 px-1 text-[9px] font-black uppercase">Orç</span>}{n.nf || "—"}</td>
                <td className="px-2 py-1.5 font-bold" data-label="Qtd">{Number(n.qtde) || 0}</td>
                <td className="px-2 py-1.5" data-label="Faturada por">{n.faturadaPor || "—"}</td>
                <td className="px-2 py-1.5" data-label="Local"><LocalEntrega local={n.local} />{n.obs && <span className="mt-0.5 block text-xs italic text-muted-foreground" title={n.obs}>Obs.: {n.obs}</span>}</td>
                <td className="px-2 py-1.5 text-right font-bold" data-label="Peso">{kg(Number(n.peso) || 0)}</td>
                <td className="px-2 py-1.5 font-semibold" data-label="Entrega">{numeroEntrega(n.tipo) !== "—" ? `Entrega ${numeroEntrega(n.tipo)}` : n.tipo || "—"}{n.parcial && <span className="ml-1 text-[10px] font-black uppercase">Parcial</span>}{n.concluida && <span className="ml-1">✓</span>}</td>
                <td className="px-2 py-1.5 text-center" data-label="OK"><span className="inline-flex h-4 w-4 items-center justify-center rounded-sm border-2 border-current text-[10px] font-black leading-none">{n.conferida ? "✓" : ""}</span></td>
              </tr>
            ))}
            {v.nfs.length === 0 && <tr><td colSpan={7} className="px-2 py-2 text-muted-foreground">Sem notas fiscais.</td></tr>}
          </tbody>
        </table>
      </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {([["Motorista", v.motorista], ["Ajudante", v.ajudante]] as const).map(([rotulo, nome]) => (
            <div key={rotulo}>
              <div className="linha-assinatura border-b border-[#334155]" />
              <p className="mt-1 text-xs font-bold uppercase">{rotulo}: {nome || "—"}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
