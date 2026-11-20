import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Truck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usuarioParaEmail, SENHA_MIN } from "@/lib/usuario";
import { criarPrimeiroAdmin, precisaPrimeiroAdmin } from "@/lib/equipe.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Saídas" },
      { name: "description", content: "Entre com seu e-mail e senha para acessar o controle de cargas." },
      { property: "og:title", content: "Entrar — Saídas" },
      { property: "og:description", content: "Acesso da equipe ao controle de cargas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Auth,
});

function Auth() {
  const nav = useNavigate();
  const precisa = useServerFn(precisaPrimeiroAdmin);
  const criar = useServerFn(criarPrimeiroAdmin);
  const [primeiro, setPrimeiro] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [carregando, setCarregando] = useState(false);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) nav({ to: "/app", replace: true }); });
    precisa().then((r) => setPrimeiro(r.precisa)).catch(() => {});
  }, []);
  const entrar = async (e: React.FormEvent) => {
    e.preventDefault(); setCarregando(true);
    try {
      if (primeiro) await criar({ data: { email, senha } });
      const { error } = await supabase.auth.signInWithPassword({ email: usuarioParaEmail(email), password: senha });
      if (error) { toast.error("Usuário ou senha incorretos"); return; }
      nav({ to: "/app", replace: true });
    } catch (err) { toast.error(err instanceof Error ? err.message : "Erro"); }
    finally { setCarregando(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <div className="mb-2 rounded-lg bg-primary p-2 text-primary-foreground"><Truck className="h-6 w-6" /></div>
          <CardTitle className="font-display text-2xl uppercase">{primeiro ? "Criar administrador" : "NC Service"}</CardTitle>
          {primeiro && <p className="text-sm text-muted-foreground">Primeiro acesso: crie a sua conta de administrador.</p>}
        </CardHeader>
        <CardContent>
          <form onSubmit={entrar} className="space-y-3">
            <div className="space-y-1"><Label htmlFor="email">Usuário</Label><Input id="email" autoCapitalize="none" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="senha">Senha</Label><Input id="senha" type="password" required minLength={primeiro ? SENHA_MIN : undefined} value={senha} onChange={(e) => setSenha(e.target.value)} /></div>
            <Button type="submit" className="w-full" disabled={carregando}>{carregando ? "Aguarde..." : primeiro ? "Criar e entrar" : "Entrar"}</Button>
          </form>
          {!primeiro && <p className="mt-4 text-center text-xs text-muted-foreground">Sem conta? Peça ao administrador para adicionar você.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
