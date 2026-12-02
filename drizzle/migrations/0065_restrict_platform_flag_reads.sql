ALTER POLICY "Signed-in members can read platform flags"
ON public.platform_config
TO authenticated
USING ((select auth.uid()) IS NOT NULL AND key = 'high_value_tasks_enabled');

REVOKE SELECT ON TABLE public.platform_config FROM authenticated;
GRANT SELECT (key, enabled) ON TABLE public.platform_config TO authenticated;
