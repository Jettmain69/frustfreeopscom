CREATE OR REPLACE FUNCTION public.client_quote_access(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT p.plan='pro' AND public.active_role(p.user_id)='client' AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=p.user_id AND r.role='client') FROM public.profiles p WHERE p.user_id=_uid),false);
$$;
REVOKE ALL ON FUNCTION public.client_quote_access(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.client_quote_access(uuid) TO service_role;
DO $$ DECLARE d text; old text; BEGIN
 d:=pg_get_functiondef('public.decide_quote_offer(uuid,boolean)'::regprocedure);
 old:=d; d:=replace(d,'public.quote_access(uid)','public.client_quote_access(uid)');
 IF d=old THEN RAISE EXCEPTION 'Decision guard not found'; END IF; EXECUTE d;
 d:=pg_get_functiondef('public.send_quote_message(uuid,uuid,text,numeric)'::regprocedure);
 old:=d; d:=replace(d,'IF uid=q.client_id THEN','IF uid=q.client_id THEN IF NOT public.client_quote_access(uid) THEN RAISE EXCEPTION ''Client Pro required''; END IF;');
 IF d=old THEN RAISE EXCEPTION 'Client message branch not found'; END IF; EXECUTE d;
 d:=pg_get_functiondef('public.quote_center()'::regprocedure);
 old:=d; d:=replace(d,'FROM public.quote_requests q','FROM (SELECT * FROM public.quote_requests WHERE client_id<>uid OR public.client_quote_access(uid)) q');
 IF d=old THEN RAISE EXCEPTION 'Quotation list source not found'; END IF; EXECUTE d;
 IF to_regprocedure('public.start_quote_post(uuid,timestamp with time zone)') IS NOT NULL THEN
 d:=pg_get_functiondef('public.start_quote_post(uuid,timestamp with time zone)'::regprocedure);
 old:=d; d:=replace(d,'IF q.client_id <> uid THEN','IF NOT public.client_quote_access(uid) THEN RAISE EXCEPTION ''Client Pro required''; END IF; IF q.client_id <> uid THEN');
 IF d=old THEN RAISE EXCEPTION 'Payment preparation guard not found'; END IF; EXECUTE d;
 END IF;
END $$;