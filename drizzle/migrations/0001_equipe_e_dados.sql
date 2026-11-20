CREATE TYPE public.app_role AS ENUM ('admin', 'membro');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
CREATE POLICY "ver proprio papel" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.viagens (
  id text PRIMARY KEY,
  dados jsonb NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.viagens TO authenticated;
GRANT ALL ON public.viagens TO service_role;
ALTER TABLE public.viagens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "equipe viagens" ON public.viagens FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()));

CREATE TABLE public.listas (
  id int PRIMARY KEY DEFAULT 1,
  dados jsonb NOT NULL DEFAULT '{}'::jsonb
);
GRANT SELECT, INSERT, UPDATE ON public.listas TO authenticated;
GRANT ALL ON public.listas TO service_role;
ALTER TABLE public.listas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "equipe listas" ON public.listas FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "cargas enviar" ON storage.objects;
DROP POLICY IF EXISTS "cargas ver" ON storage.objects;
CREATE POLICY "cargas enviar equipe" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'cargas');
CREATE POLICY "cargas ver equipe" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'cargas');