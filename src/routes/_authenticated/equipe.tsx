import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListaSuspensa } from "@/components/campos";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { adicionarPessoa, listarEquipe, mudarPapel, removerPessoa } from "@/lib/equipe.functions";
import { registrarLog } from "@/lib/logs";
import { emailParaUsuario } from "@/lib/usuario";

export const Route = createFileRoute("/_authenticated/equipe")({
  head: () => ({
    meta: [
      { title: "Equipe — Saídas" },
      { name: "description", content: "Adicione e remova pessoas da equipe e controle o acesso ao app." },
      { property: "og:title", content: "Equipe — Saídas" },
      { property: "og:description", content: "Gerencie o acesso da equipe ao controle de cargas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Equipe,
});

const NOMES = { admin: "Administrador", membro: "Membro", "sem acesso": "Sem acesso" } as const;

function Equipe() {
  const qc = useQueryClient();
  const listar = useServerFn(listarEquipe);
  const add = useServerFn(adicionarPessoa);
  const mudar = useServerFn(mudarPapel);
  const remover = useServerFn(removerPessoa);
  const q = useQuery({ queryKey: ["equipe"], queryFn: () => listar(), retry: false });
  const [email, setEmail] = useState(""); const [senha, setSenha] = useState(""); const [papel, setPapel] = useState<"admin" | "membro">("membro");
  const [ocupado, setOcupado] = useState(false);
  const rodar = async (fn: () => Promise<unknown>, msg: string) => {
    setOcupado(true);
    try { await fn(); toast.success(msg); await qc.invalidateQueries({ queryKey: ["equipe"] }); return true; }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); return false; }
    finally { setOcupado(false); }
  };
  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-4 p-3 sm:p-5 lg:p-8">
      <Button asChild variant="ghost" size="sm"><Link to="/app"><ArrowLeft className="h-4 w-4" />Voltar</Link></Button>
      <h1 className="font-display text-3xl font-bold uppercase">Equipe</h1>
      {q.error ? <Card><CardContent className="p-6 text-muted-foreground">{q.error instanceof Error ? q.error.message : "Só administradores podem ver esta tela."}</CardContent></Card> : <>
      <Card><CardHeader><CardTitle className="font-display uppercase">Adicionar pessoa</CardTitle></CardHeader>
        <CardContent>
          <form className="grid gap-3 md:grid-cols-4 xl:grid-cols-6" onSubmit={async (e) => {
            e.preventDefault();
            const alvo = emailParaUsuario(email);
            if (await rodar(() => add({ data: { email, senha, papel } }), "Pessoa adicionada")) {
              void registrarLog("Adicionou pessoa à equipe", `${alvo} · ${NOMES[papel]}`, "CRIACAO");
              setEmail(""); setSenha("");
            }
          }}>
            <div className="space-y-1 md:col-span-2"><Label htmlFor="em">Usuário</Label><Input id="em" autoCapitalize="none" placeholder="ex.: jorge" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="se">Senha inicial</Label><Input id="se" type="text" required minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} /></div>
            <div className="space-y-1"><Label>Acesso</Label>
              <ListaSuspensa ariaLabel="Acesso" valor={papel} opcoes={["membro", "admin"]} aoMudar={(v) => setPapel(v as "admin" | "membro")}
                placeholder="Selecione o acesso" rotuloBusca="Pesquisar acesso..." renderizar={(o) => NOMES[o as keyof typeof NOMES]} disabled={ocupado} /></div>
            <Button type="submit" disabled={ocupado} className="md:col-span-4"><UserPlus className="h-4 w-4" />Adicionar</Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Passe o usuário e a senha para a pessoa. Membros cadastram e consultam viagens; administradores também cuidam da equipe.</p>
        </CardContent></Card>
      <Card><CardHeader><CardTitle className="font-display uppercase">Pessoas ({q.data?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {q.isLoading && <p className="text-sm text-muted-foreground">Carregando...</p>}
          {q.data?.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
              <div className="min-w-0"><p className="truncate font-semibold">{p.email}{p.eu && " (você)"}</p>
                <p className="text-xs text-muted-foreground">Último acesso: {p.ultimoAcesso ? new Date(p.ultimoAcesso).toLocaleString("pt-BR") : "nunca"}</p></div>
              <div className="flex items-center gap-2">
                <ListaSuspensa valor={p.papel} opcoes={Object.keys(NOMES)} aoMudar={async (v) => {
                  if (await rodar(() => mudar({ data: { id: p.id, papel: v as "admin" } }), "Acesso alterado")) {
                    void registrarLog("Alterou acesso", `${emailParaUsuario(p.email)} → ${NOMES[v as keyof typeof NOMES] ?? v}`, "EDICAO");
                  }
                }}
                  placeholder="Selecione o acesso" rotuloBusca="Pesquisar acesso..." renderizar={(o) => NOMES[o as keyof typeof NOMES]}
                  className="w-40" ariaLabel={`Acesso de ${p.email}`} disabled={p.eu || ocupado} />
                {!p.eu && <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="icon" aria-label={`Remover ${p.email}`}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                  <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remover {p.email}?</AlertDialogTitle>
                    <AlertDialogDescription>A pessoa perde o acesso ao app. As viagens cadastradas continuam salvas.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={async () => {
                      if (await rodar(() => remover({ data: { id: p.id } }), "Pessoa removida")) {
                        void registrarLog("Removeu pessoa da equipe", emailParaUsuario(p.email), "EXCLUSAO");
                      }
                    }}>Remover</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}
              </div>
            </div>))}
        </CardContent></Card></>}
    </div>
  );
}
