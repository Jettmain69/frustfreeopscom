CREATE FUNCTION public.authorize_dispute_settlement_resume(_id uuid,_note text) RETURNS public.dispute_settlements LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE s public.dispute_settlements;BEGIN
 PERFORM public.assert_finance_step_up();PERFORM public.require_live_money();
 IF length(btrim(coalesce(_note,''))) NOT BETWEEN 30 AND 500 THEN RAISE EXCEPTION 'Record the provider reconciliation evidence';END IF;
 SELECT * INTO s FROM public.dispute_settlements WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR s.state<>'processing' THEN RAISE EXCEPTION 'A processing settlement is required';END IF;
 INSERT INTO public.dispute_settlement_events(settlement_id,state,note,actor) VALUES(s.id,'resume_authorised',btrim(_note),(SELECT auth.uid()));RETURN s;END $$;
REVOKE ALL ON FUNCTION public.authorize_dispute_settlement_resume(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.authorize_dispute_settlement_resume(uuid,text) TO authenticated;
