CREATE TABLE public.premium_memberships(user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id),active boolean NOT NULL DEFAULT false,expires_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now(),updated_by uuid);
GRANT SELECT ON public.premium_memberships TO authenticated;
GRANT ALL ON public.premium_memberships TO service_role;
ALTER TABLE public.premium_memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members and admins read memberships" ON public.premium_memberships FOR SELECT TO authenticated USING(user_id=(select auth.uid()) OR (select public.is_admin()));
CREATE TABLE public.premium_settings(id boolean PRIMARY KEY DEFAULT true CHECK(id),minimum_worker_rating numeric CHECK(minimum_worker_rating BETWEEN 1 AND 5));
GRANT SELECT ON public.premium_settings TO authenticated;
GRANT ALL ON public.premium_settings TO service_role;
ALTER TABLE public.premium_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed in users read premium criteria" ON public.premium_settings FOR SELECT TO authenticated USING(true);
INSERT INTO public.premium_settings(id) VALUES(true);
CREATE FUNCTION public.has_premium_membership(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT EXISTS(SELECT 1 FROM public.premium_memberships WHERE user_id=_user_id AND active AND (expires_at IS NULL OR expires_at>now())); $$;
CREATE FUNCTION public.admin_set_premium_membership(_user_id uuid,_active boolean,_expires_at timestamptz DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _active IS NULL THEN RAISE EXCEPTION 'Choose membership status'; END IF;
 IF _active AND _expires_at IS NOT NULL AND _expires_at<=now() THEN RAISE EXCEPTION 'Expiry must be in the future'; END IF;
 INSERT INTO public.premium_memberships(user_id,active,expires_at,updated_by) VALUES(_user_id,_active,_expires_at,(select auth.uid())) ON CONFLICT(user_id) DO UPDATE SET active=EXCLUDED.active,expires_at=EXCLUDED.expires_at,updated_by=EXCLUDED.updated_by,updated_at=now();
 END; $$;
ALTER TABLE public.tasks ADD COLUMN is_premium boolean NOT NULL DEFAULT false;
UPDATE public.tasks SET is_premium=true WHERE price>=700;
CREATE FUNCTION public.classify_premium_task() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN NEW.is_premium:=NEW.price>=700; RETURN NEW; END; $$;
CREATE TRIGGER classify_premium_task BEFORE INSERT OR UPDATE OF price ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.classify_premium_task();
DROP POLICY "Clients and workers can view eligible tasks" ON public.tasks;
CREATE POLICY "Clients and workers can view eligible tasks" ON public.tasks FOR SELECT TO authenticated USING (
 (client_id=(select auth.uid()) AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='client')) OR
 (EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='worker') AND (locked_by=(select auth.uid()) OR (status='open' AND (NOT is_premium OR (select public.has_premium_membership((select auth.uid()))))))));
CREATE FUNCTION public.enforce_standard_negotiation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN IF EXISTS(SELECT 1 FROM public.tasks WHERE id=NEW.task_id AND is_premium) THEN RAISE EXCEPTION 'Premium projects use premium worker acceptance'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER enforce_standard_negotiation BEFORE INSERT ON public.task_negotiations FOR EACH ROW EXECUTE FUNCTION public.enforce_standard_negotiation();
CREATE OR REPLACE FUNCTION public.lock_task(_task_id uuid) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tasks; uid uuid:=(select auth.uid()); cutoff numeric;
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF NOT public.has_premium_membership(uid) THEN RAISE EXCEPTION 'Active premium membership required'; END IF;
 SELECT minimum_worker_rating INTO cutoff FROM public.premium_settings WHERE id=true;
 IF cutoff IS NULL THEN RAISE EXCEPTION 'Premium worker eligibility has not been configured yet'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND whop_account_id IS NOT NULL AND whop_verification_status='approved' AND rating_avg>=cutoff) THEN RAISE EXCEPTION 'Premium projects require verified payouts and the minimum worker rating'; END IF;
 PERFORM public.release_expired_locks();
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR NOT t.is_premium OR t.price<700 OR t.status<>'open' OR t.active_negotiation_id IS NOT NULL THEN RAISE EXCEPTION 'Only available premium tasks can be locked directly'; END IF;
 IF t.client_id=uid OR (t.deadline IS NOT NULL AND t.deadline<=now()) THEN RAISE EXCEPTION 'This task is unavailable'; END IF;
 IF NOT public.has_premium_membership(t.client_id) THEN RAISE EXCEPTION 'The client must have active premium membership'; END IF;
 UPDATE public.tasks SET status='locked',locked_by=uid,locked_at=now(),lock_expires_at=now()+interval '24 hours' WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END; $$;
REVOKE EXECUTE ON FUNCTION public.has_premium_membership(uuid),public.admin_set_premium_membership(uuid,boolean,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_premium_membership(uuid),public.admin_set_premium_membership(uuid,boolean,timestamptz) TO authenticated,service_role;