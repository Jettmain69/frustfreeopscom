CREATE UNIQUE INDEX dispute_refund_once ON public.dispute_settlement_events(settlement_id) WHERE state='refund_attempted';
CREATE FUNCTION public.claim_dispute_refund_attempt(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM public.require_live_money();PERFORM 1 FROM public.dispute_settlements WHERE id=_id AND state='processing' AND refund_delta>0 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'A processing refund is required';END IF;
 INSERT INTO public.dispute_settlement_events(settlement_id,state,note) VALUES(_id,'refund_attempted','Outbound refund attempt reserved; unknown outcomes require lookup, never resend');END $$;
REVOKE ALL ON FUNCTION public.claim_dispute_refund_attempt(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_dispute_refund_attempt(uuid) TO service_role;
CREATE FUNCTION public.confirm_dispute_refund_internal(_id uuid,_reference text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE s public.dispute_settlements;BEGIN
 PERFORM public.require_live_money();SELECT * INTO s FROM public.dispute_settlements WHERE id=_id AND state='processing' FOR UPDATE;
 IF NOT FOUND OR _reference!~'^rf_[A-Za-z0-9]+$' OR _reference IS NULL THEN RAISE EXCEPTION 'An authoritative refund confirmation is required';END IF;
 UPDATE public.task_refunds SET status='completed',provider_reference=_reference,completed_at=coalesce(completed_at,now()) WHERE id=s.refund_id AND amount=s.refund_delta AND payment_id=s.payment_id AND financial_environment='live';
 IF NOT FOUND THEN RAISE EXCEPTION 'Refund request mismatch';END IF;END $$;
REVOKE ALL ON FUNCTION public.confirm_dispute_refund_internal(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_dispute_refund_internal(uuid,text) TO service_role;
CREATE FUNCTION public.guard_dispute_settlement() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
 IF TG_OP<>'UPDATE' THEN RAISE EXCEPTION 'Permanent financial evidence cannot be deleted';END IF;
 IF (to_jsonb(NEW)-ARRAY['state','refund_id','provider_refund_id','settled_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['state','refund_id','provider_refund_id','settled_at']) OR OLD.state='settled' THEN RAISE EXCEPTION 'Financial approval snapshots are immutable';END IF;
 RETURN NEW;END $$;
CREATE TRIGGER dispute_settlement_guard BEFORE UPDATE OR DELETE ON public.dispute_settlements FOR EACH ROW EXECUTE FUNCTION public.guard_dispute_settlement();
CREATE TRIGGER dispute_settlement_truncate BEFORE TRUNCATE ON public.dispute_settlements FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE OR REPLACE FUNCTION public.reconcile_whop_financial_hold(_reference text,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM public.assert_finance_step_up();
 IF EXISTS(SELECT FROM public.whop_financial_holds WHERE reference=_reference AND active) THEN RAISE EXCEPTION 'Use authoritative provider verification or confirmed dispute settlement; a note alone cannot release funds';END IF;
 END $$;
