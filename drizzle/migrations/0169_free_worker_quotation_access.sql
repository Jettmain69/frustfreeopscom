CREATE OR REPLACE FUNCTION public.quote_access(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT CASE
   WHEN public.active_role(p.user_id)='worker' THEN EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=p.user_id AND r.role='worker')
   WHEN public.active_role(p.user_id)='client' THEN p.plan='pro'
   ELSE false END
 FROM public.profiles p WHERE p.user_id=_user_id),false);
$$;
COMMENT ON FUNCTION public.quote_access(uuid) IS 'Quotations are available to all active Workers and to Pro Clients; Worker access never grants Client Pro.';