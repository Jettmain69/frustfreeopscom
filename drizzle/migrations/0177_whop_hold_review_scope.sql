ALTER TABLE public.whop_financial_holds ADD COLUMN scope text NOT NULL DEFAULT 'worker' CHECK(scope IN('worker','company'));
ALTER TABLE public.whop_financial_hold_events ADD COLUMN scope text NOT NULL DEFAULT 'worker' CHECK(scope IN('worker','company'));
ALTER TABLE public.whop_financial_hold_events ADD COLUMN reviewed_by uuid;
CREATE FUNCTION public.record_whop_company_review(_reference text,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM pg_advisory_xact_lock(610026);
 IF length(coalesce(_reference,'')) NOT BETWEEN 5 AND 160 OR length(coalesce(_reason,'')) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Invalid company review';END IF;
 INSERT INTO public.whop_financial_holds(reference,scope,active,reason) VALUES(_reference,'company',true,_reason) ON CONFLICT(reference) DO UPDATE SET scope='company',worker_id=NULL,task_id=NULL,active=true,reason=EXCLUDED.reason,updated_at=now();
 INSERT INTO public.whop_financial_hold_events(reference,scope,active,reason) VALUES(_reference,'company',true,_reason);END $$;
REVOKE ALL ON FUNCTION public.record_whop_company_review(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_whop_company_review(text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.assert_worker_financial_clearance(_worker_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF EXISTS(SELECT FROM public.whop_financial_holds h WHERE h.active AND h.scope='worker' AND (h.worker_id IS NULL OR h.worker_id=_worker_id OR EXISTS(SELECT FROM public.tasks t WHERE t.id=h.task_id AND t.locked_by=_worker_id))) OR EXISTS(SELECT FROM public.tasks WHERE financial_environment='live' AND locked_by=_worker_id AND status='disputed') THEN RAISE EXCEPTION 'Disputed or restricted funds require financial reconciliation before withdrawal';END IF;END $$;
CREATE FUNCTION public.reconcile_whop_financial_hold(_reference text,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE h public.whop_financial_holds;r public.dispute_resolutions;gross numeric;refunded numeric;BEGIN
 PERFORM public.assert_workspace_access();IF NOT public.is_finance_admin() THEN RAISE EXCEPTION 'Financial administrators only';END IF;
 IF length(btrim(coalesce(_note,''))) NOT BETWEEN 30 AND 500 THEN RAISE EXCEPTION 'Record the provider references and reconciliation evidence';END IF;
 PERFORM pg_advisory_xact_lock(610026);SELECT * INTO h FROM public.whop_financial_holds WHERE reference=_reference FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Financial hold not found';END IF;
 IF NOT h.active THEN RETURN;END IF;
 IF h.task_id IS NOT NULL THEN
 IF EXISTS(SELECT FROM public.tasks WHERE id=h.task_id AND status='disputed') THEN RAISE EXCEPTION 'An unresolved task dispute cannot be released';END IF;
 IF h.reference LIKE 'task:%' THEN
 SELECT * INTO r FROM public.dispute_resolutions WHERE task_id=h.task_id ORDER BY created_at DESC LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'A recorded financial decision is required';END IF;
 SELECT coalesce(sum(coalesce(gross_amount,amount)),0) INTO gross FROM public.earnings_ledger WHERE task_id=h.task_id AND worker_id=h.worker_id AND financial_environment='live';
 SELECT coalesce(sum(amount),0) INTO refunded FROM public.task_refunds WHERE task_id=h.task_id AND financial_environment='live' AND status='completed';
 IF gross<>r.worker_amount OR refunded<r.client_amount THEN RAISE EXCEPTION 'The recorded allocation and refunds have not been financially reconciled';END IF;END IF;END IF;
 UPDATE public.whop_financial_holds SET active=false,reason=btrim(_note),updated_at=now() WHERE reference=_reference;
 INSERT INTO public.whop_financial_hold_events(reference,worker_id,task_id,scope,active,reason,reviewed_by) VALUES(h.reference,h.worker_id,h.task_id,h.scope,false,btrim(_note),(SELECT auth.uid()));END $$;
REVOKE ALL ON FUNCTION public.reconcile_whop_financial_hold(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reconcile_whop_financial_hold(text,text) TO authenticated,service_role;