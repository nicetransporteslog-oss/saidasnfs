DROP POLICY IF EXISTS "cargas enviar equipe" ON storage.objects;
DROP POLICY IF EXISTS "cargas ver equipe" ON storage.objects;
CREATE POLICY "cargas enviar equipe" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'cargas' AND owner = auth.uid() AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()));
CREATE POLICY "cargas ver equipe" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'cargas' AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()));