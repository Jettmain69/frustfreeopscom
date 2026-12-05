ALTER TABLE public.profiles ADD COLUMN industry text, ADD COLUMN business_description text;
ALTER TABLE public.tasks ADD COLUMN rehire_comment text;

-- Client profile details: every field is optional so the completion percentage can grow step by step.
CREATE FUNCTION public.save_client_profile_details(_business_name text, _industry text, _business_description text, _typical_needs text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid());
  n text := NULLIF(btrim(coalesce(_business_name,'')),'');
  i text := NULLIF(btrim(coalesce(_industry,'')),'');
  d text := NULLIF(btrim(coalesce(_business_description,'')),'');
  w text := NULLIF(btrim(coalesce(_typical_needs,'')),'');
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Clients only'; END IF;
 IF n IS NOT NULL AND char_length(n) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Name must be 2-120 characters'; END IF;
 IF i IS NOT NULL AND char_length(i) > 80 THEN RAISE EXCEPTION 'Industry is too long'; END IF;
 IF d IS NOT NULL AND char_length(d) > 1500 THEN RAISE EXCEPTION 'Business description is too long (1500 characters at most)'; END IF;
 IF w IS NOT NULL AND char_length(w) > 1000 THEN RAISE EXCEPTION 'Outsourcing requirements are too long (1000 characters at most)'; END IF;
 UPDATE public.profiles SET business_name=n, industry=i, business_description=d, typical_needs=w WHERE user_id=uid;
END $$;
REVOKE EXECUTE ON FUNCTION public.save_client_profile_details(text,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_client_profile_details(text,text,text,text) TO authenticated, service_role;

-- Posting is no longer blocked by an unfinished profile (owner's rule); identity and payment checks are unchanged.
CREATE OR REPLACE FUNCTION public.require_client_kyc()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF TG_OP='INSERT' AND NEW.paid_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND payment_method_on_file) THEN RAISE EXCEPTION 'Authorize a payment method before posting a task'; END IF;
 RETURN NEW;
END $function$;

DO $$ DECLARE d text; gate text := ' IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND length(btrim(coalesce(business_name,''''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(typical_needs,''''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION ''Complete profile setup before posting a task''; END IF;';
BEGIN
 SELECT pg_get_functiondef('public.start_task_post(text,text,text,numeric,timestamptz,text[],boolean)'::regprocedure) INTO d;
 IF position(gate in d) = 0 THEN RAISE EXCEPTION 'start_task_post profile gate not found'; END IF;
 EXECUTE replace(d, gate, '');
END $$;

-- New category.
ALTER TABLE public.tasks DROP CONSTRAINT tasks_category_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_category_check CHECK (category = ANY (ARRAY['Data Entry','Social Media','Video Editing','Research','Design','Customer Support','Content','Web Development / Software','Other']));
DO $$ DECLARE d text; old text := '''Customer Support'',''Content'',''Other'']'; BEGIN
 SELECT pg_get_functiondef('public.start_quote_post(uuid,timestamptz)'::regprocedure) INTO d;
 IF position(old in d) = 0 THEN RAISE EXCEPTION 'start_quote_post category list not found'; END IF;
 EXECUTE replace(d, old, '''Customer Support'',''Content'',''Web Development / Software'',''Other'']');
END $$;

-- What an assigned worker sees about a client now includes industry and business description.
CREATE OR REPLACE FUNCTION public.client_public_profile(_client_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid()); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF uid <> _client_id AND NOT public.is_admin() AND NOT EXISTS(
    SELECT 1 FROM public.tasks t WHERE t.client_id=_client_id AND (
      t.locked_by=uid
      OR EXISTS(SELECT 1 FROM public.task_assignments a WHERE a.task_id=t.id AND a.worker_id=uid)
      OR EXISTS(SELECT 1 FROM public.task_agreements g WHERE g.task_id=t.id AND g.worker_id=uid))
  ) THEN RAISE EXCEPTION 'You can view a client''s profile once you are assigned to one of their tasks'; END IF;
  SELECT jsonb_build_object(
    'user_id',p.user_id,'name',p.name,'avatar_url',p.avatar_url,'country',p.country,'joined_at',p.created_at,'last_seen_at',p.last_seen_at,
    'business_name',p.business_name,'typical_needs',p.typical_needs,'industry',p.industry,'business_description',p.business_description,
    'verified',p.identity_verification_status='verified',
    'tasks_posted',(SELECT count(*) FROM public.tasks t WHERE t.client_id=p.user_id AND t.status::text IN ('open','locked','submitted','approved','disputed','resolved','agreement_pending','scheduling_open','price_finalized')),
    'tasks_completed',(SELECT count(*) FROM public.tasks t WHERE t.client_id=p.user_id AND t.status::text IN ('approved','resolved')),
    'rating_avg',(SELECT round(avg(r.factor_average),2) FROM public.ratings r JOIN public.tasks t ON t.id=r.task_id AND t.client_id=p.user_id WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at)),
    'rating_count',(SELECT count(*) FROM public.ratings r JOIN public.tasks t ON t.id=r.task_id AND t.client_id=p.user_id WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at))
  ) INTO result FROM public.profiles p WHERE p.user_id=_client_id;
  IF result IS NULL THEN RAISE EXCEPTION 'Client not found'; END IF;
  RETURN result;
END $function$;

-- Approval is its own step; the hire-again answer follows in a second step.
DO $$ DECLARE d text; gate text := 'IF _action=''approve'' AND t.would_rehire IS NULL THEN RAISE EXCEPTION ''Answer the rehire question before approval''; END IF; '; BEGIN
 SELECT pg_get_functiondef('public.review_submission(uuid,text,text)'::regprocedure) INTO d;
 IF position(gate in d) = 0 THEN RAISE EXCEPTION 'review_submission rehire gate not found'; END IF;
 EXECUTE replace(d, gate, '');
END $$;

CREATE FUNCTION public.answer_rehire_question(_task_id uuid, _would_rehire boolean, _comment text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); c text := NULLIF(btrim(coalesce(_comment,'')),''); t public.tasks;
BEGIN
 IF _would_rehire IS NULL THEN RAISE EXCEPTION 'Choose Yes or No'; END IF;
 IF c IS NOT NULL AND char_length(c) > 1000 THEN RAISE EXCEPTION 'Comment is too long (1000 characters at most)'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=uid FOR UPDATE;
 IF NOT FOUND OR t.status::text NOT IN ('approved','resolved') THEN RAISE EXCEPTION 'Approve the work before answering'; END IF;
 IF t.would_rehire IS NOT NULL THEN RAISE EXCEPTION 'You already answered this question'; END IF;
 UPDATE public.tasks SET would_rehire=_would_rehire, rehire_comment=c WHERE id=t.id;
END $$;
REVOKE EXECUTE ON FUNCTION public.answer_rehire_question(uuid,boolean,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.answer_rehire_question(uuid,boolean,text) TO authenticated, service_role;