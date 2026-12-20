CREATE OR REPLACE FUNCTION public.create_quote_request(_title text, _category text, _brief text, _goals text, _deliverables text, _requirements text DEFAULT NULL::text, _budget_band text DEFAULT NULL::text, _start_date date DEFAULT NULL::date, _target_date date DEFAULT NULL::date, _reference_url text DEFAULT NULL::text, _tags text[] DEFAULT '{}'::text[])
 RETURNS quote_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); p public.profiles; result public.quote_requests; clean_tags text[];
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='client') THEN RAISE EXCEPTION 'Only clients can request a quotation'; END IF;
  SELECT * INTO p FROM public.profiles WHERE user_id=uid;
  IF coalesce(p.plan,'free')<>'pro' THEN RAISE EXCEPTION 'Quotations are available on the Pro plan. Upgrade to Pro to request a quotation.'; END IF;
  IF NOT (length(btrim(coalesce(p.business_name,''))) BETWEEN 2 AND 120 AND length(btrim(coalesce(p.typical_needs,''))) BETWEEN 3 AND 1000) THEN RAISE EXCEPTION 'Complete profile setup before requesting a quotation'; END IF;
  IF length(btrim(coalesce(_title,''))) NOT BETWEEN 5 AND 140 THEN RAISE EXCEPTION 'Enter a project title of 5 to 140 characters'; END IF;
  IF length(btrim(coalesce(_category,''))) > 60 THEN RAISE EXCEPTION 'Keep the category under 60 characters'; END IF;
  IF length(btrim(coalesce(_brief,''))) NOT BETWEEN 100 AND 8000 THEN RAISE EXCEPTION 'Describe the project in at least 100 characters'; END IF;
  IF length(btrim(coalesce(_goals,''))) > 3000 THEN RAISE EXCEPTION 'Keep the goals under 3000 characters'; END IF;
  IF length(btrim(coalesce(_deliverables,''))) > 3000 THEN RAISE EXCEPTION 'Keep the deliverables under 3000 characters'; END IF;
  IF length(btrim(coalesce(_requirements,''))) > 3000 THEN RAISE EXCEPTION 'Keep the requirements under 3000 characters'; END IF;
  IF _target_date IS NOT NULL AND _target_date < current_date THEN RAISE EXCEPTION 'The target date cannot be in the past'; END IF;
  IF _start_date IS NOT NULL AND _target_date IS NOT NULL AND _start_date > _target_date THEN RAISE EXCEPTION 'The start date must be before the target date'; END IF;
  IF nullif(btrim(coalesce(_reference_url,'')),'') IS NOT NULL AND NOT public.is_secure_link(btrim(_reference_url)) THEN RAISE EXCEPTION 'The reference link must start with https://'; END IF;
  clean_tags := public.normalized_task_tags(coalesce(_tags,'{}'));
  IF cardinality(clean_tags) > 20 THEN RAISE EXCEPTION 'Add no more than 20 tags'; END IF;
  -- Featured is decided here from the client's plan, never by the caller.
  INSERT INTO public.quote_requests(client_id,title,category,brief,goals,deliverables,requirements,budget_band,start_date,target_date,reference_url,tags,featured)
  VALUES(uid,btrim(_title),btrim(coalesce(_category,'')),btrim(_brief),btrim(coalesce(_goals,'')),btrim(coalesce(_deliverables,'')),nullif(btrim(coalesce(_requirements,'')),''),nullif(btrim(coalesce(_budget_band,'')),''),_start_date,_target_date,nullif(btrim(coalesce(_reference_url,'')),''),clean_tags,coalesce(p.plan,'free')='pro')
  RETURNING * INTO result;
  RETURN result;
END $function$;

