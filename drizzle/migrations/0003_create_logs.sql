CREATE TABLE public.logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  criado_em timestamptz NOT NULL DEFAULT now(),
  usuario text NOT NULL,
  acao text NOT NULL,
  detalhes text NOT NULL DEFAULT '',
  tipo text NOT NULL DEFAULT 'INFO'
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.logs TO authenticated;
GRANT ALL ON public.logs TO service_role;

ALTER TABLE public.logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "equipe logs" ON public.logs
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid()));

CREATE INDEX logs_criado_em_idx ON public.logs (criado_em DESC);
CREATE INDEX logs_usuario_idx ON public.logs (usuario);