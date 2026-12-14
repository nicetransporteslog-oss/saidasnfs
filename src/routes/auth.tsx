import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Truck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usuarioParaEmail, SENHA_MIN } from "@/lib/usuario";
import { registrarLog } from "@/lib/logs";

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
  const primeiro = false;
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [carregando, setCarregando] = useState(false);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { if (data.user) nav({ to: "/app", replace: true }); });
  }, []);
  const criarConta = async () => {
    if (!email.trim() || senha.length < SENHA_MIN) { toast.error(`Digite um usuário novo e uma senha com pelo menos ${SENHA_MIN} caracteres.`); return; }
    setCarregando(true);
    try {
      const { data, error } = await supabase.auth.signUp({ email: usuarioParaEmail(email), password: senha });
      if (error) { toast.error(error.message); return; }
      if (!data.session) {
        const { error: erroEntrar } = await supabase.auth.signInWithPassword({ email: usuarioParaEmail(email), password: senha });
        if (erroEntrar) { toast.success("Conta criada. Agora toque em Entrar."); return; }
      }
      toast.success("Conta criada. Entrando...");
      nav({ to: "/app", replace: true });
    } catch (err) { toast.error(err instanceof Error ? err.message : "Erro"); }
    finally { setCarregando(false); }
  };
  const entrar = async (e: React.FormEvent) => {
    e.preventDefault(); setCarregando(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: usuarioParaEmail(email), password: senha });
      if (error) { toast.error("Usuário ou senha incorretos"); return; }
      void registrarLog("Entrou no sistema", "", "ACESSO");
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
          {!primeiro && (
            <div className="mt-4 space-y-2 text-center">
              <Button type="button" variant="outline" className="w-full" disabled={carregando} onClick={() => void criarConta()}>
                Criar conta nova e entrar
              </Button>
              <p className="text-xs text-muted-foreground">Esqueceu a senha? Crie um usuário novo acima para voltar a acessar.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
