ALTER POLICY "Signed in users read premium criteria" ON public.premium_settings USING (
 (SELECT auth.uid()) IS NOT NULL AND (
  (SELECT public.is_admin()) OR EXISTS (
   SELECT 1 FROM public.user_roles r
   WHERE r.user_id = (SELECT auth.uid()) AND r.role IN ('client'::public.app_role, 'worker'::public.app_role)
  )
 )
);