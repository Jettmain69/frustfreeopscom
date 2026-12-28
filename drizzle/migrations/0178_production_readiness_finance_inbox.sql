-- FFO49: new redemptions only. Renewals are provider-owned and never re-gated by expiry.
CREATE FUNCTION public.ffo49_config() RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$ SELECT jsonb_build_object('code','FFO49','amount_usd',49,'billing_cycles',3,'renewal_amount_usd',97,'expires_at','2027-02-28T18:30:00Z','timezone','Asia/Kolkata','active',now()>='2026-12-02T10:19:12Z'::timestamptz AND now()<'2027-02-28T18:30:00Z'::timestamptz) $$;
REVOKE ALL ON FUNCTION public.ffo49_config() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ffo49_config() TO anon,authenticated,service_role;
CREATE TABLE public.whop_webhook_inbox(event_id text PRIMARY KEY,event_type text NOT NULL,body_hash text NOT NULL,payload jsonb NOT NULL,event_timestamp timestamptz,received_at timestamptz NOT NULL DEFAULT now(),state text NOT NULL DEFAULT 'manual_review' CHECK(state='manual_review'));
GRANT SELECT,INSERT ON public.whop_webhook_inbox TO service_role;
ALTER TABLE public.whop_webhook_inbox ENABLE ROW LEVEL SECURITY;
CREATE INDEX whop_inbox_received_idx ON public.whop_webhook_inbox(received_at DESC,event_id);
CREATE TRIGGER whop_inbox_preserve BEFORE UPDATE OR DELETE ON public.whop_webhook_inbox FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER whop_inbox_preserve_truncate BEFORE TRUNCATE ON public.whop_webhook_inbox FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE FUNCTION public.queue_whop_event(_id text,_type text,_hash text,_payload jsonb,_timestamp timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF length(_id) NOT BETWEEN 1 AND 200 OR _hash!~'^[a-f0-9]{64}$' OR jsonb_typeof(_payload)<>'object' THEN RAISE EXCEPTION 'Invalid authenticated event';END IF;
 INSERT INTO public.whop_webhook_inbox(event_id,event_type,body_hash,payload,event_timestamp) VALUES(_id,_type,_hash,_payload,_timestamp) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT FROM public.whop_webhook_inbox WHERE event_id=_id AND body_hash=_hash AND event_type=_type) THEN RAISE EXCEPTION 'Event identity conflict';END IF;END $$;
REVOKE ALL ON FUNCTION public.queue_whop_event(text,text,text,jsonb,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.queue_whop_event(text,text,text,jsonb,timestamptz) TO service_role;
CREATE TABLE public.dispute_settlements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),resolution_id uuid NOT NULL UNIQUE REFERENCES public.dispute_resolutions(id),task_id uuid NOT NULL UNIQUE REFERENCES public.tasks(id),worker_id uuid NOT NULL REFERENCES public.profiles(user_id),approved_by uuid NOT NULL REFERENCES public.profiles(user_id),approved_at timestamptz NOT NULL DEFAULT now(),note text NOT NULL,worker_gross numeric NOT NULL,worker_fee numeric NOT NULL,worker_net numeric NOT NULL,credit_delta numeric NOT NULL,client_refund numeric NOT NULL,refund_delta numeric NOT NULL,payment_id text NOT NULL,refund_id uuid REFERENCES public.task_refunds(id),provider_refund_id text,state text NOT NULL DEFAULT 'prepared' CHECK(state IN('prepared','processing','manual_review','settled')),settled_at timestamptz);
GRANT SELECT,INSERT,UPDATE ON public.dispute_settlements TO service_role;
ALTER TABLE public.dispute_settlements ENABLE ROW LEVEL SECURITY;
CREATE INDEX dispute_settlement_worker_idx ON public.dispute_settlements(worker_id);
CREATE INDEX dispute_settlement_approver_idx ON public.dispute_settlements(approved_by);
CREATE INDEX dispute_settlement_refund_idx ON public.dispute_settlements(refund_id);
CREATE TABLE public.dispute_settlement_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),settlement_id uuid NOT NULL REFERENCES public.dispute_settlements(id),state text NOT NULL,note text NOT NULL,actor uuid,provider_reference text,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT ON public.dispute_settlement_events TO service_role;
ALTER TABLE public.dispute_settlement_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX dispute_settlement_event_idx ON public.dispute_settlement_events(settlement_id,created_at);
CREATE TRIGGER dispute_settlement_events_preserve BEFORE UPDATE OR DELETE ON public.dispute_settlement_events FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER dispute_settlement_events_preserve_truncate BEFORE TRUNCATE ON public.dispute_settlement_events FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE FUNCTION public.assert_finance_step_up() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM public.assert_workspace_access();IF NOT public.is_finance_admin() THEN RAISE EXCEPTION 'Financial administrators only';END IF;
 IF (SELECT auth.jwt())->>'aal' IS DISTINCT FROM 'aal2' OR NOT EXISTS(SELECT FROM jsonb_array_elements(coalesce((SELECT auth.jwt())->'amr','[]')) a WHERE a->>'method' IN('totp','mfa/phone','mfa/totp') AND (a->>'timestamp')::numeric>=extract(epoch FROM now()-interval '10 minutes')) THEN RAISE EXCEPTION 'Verify an authenticator code within the last 10 minutes before financial approval';END IF;END $$;
REVOKE ALL ON FUNCTION public.assert_finance_step_up() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.assert_finance_step_up() TO authenticated,service_role;
CREATE FUNCTION public.dispute_settlement_quote(_task_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks;r public.dispute_resolutions;gross numeric;net numeric;fee numeric;refunded numeric;withdrawn numeric;wallet numeric;BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id;
 IF NOT FOUND OR t.financial_environment<>'live' OR t.pricing_type<>'fixed' THEN RAISE EXCEPTION 'A live fixed-price project is required';END IF;
 SELECT * INTO r FROM public.dispute_resolutions WHERE task_id=t.id;
 SELECT coalesce(sum(coalesce(gross_amount,amount)),0),coalesce(sum(amount),0) INTO gross,net FROM public.earnings_ledger WHERE task_id=t.id AND worker_id=t.locked_by AND financial_environment='live';
 SELECT coalesce(sum(amount),0) INTO refunded FROM public.task_refunds WHERE task_id=t.id AND status='completed' AND financial_environment='live';
 SELECT coalesce(sum(amount),0) INTO withdrawn FROM public.payout_requests WHERE worker_id=t.locked_by AND financial_environment='live' AND status NOT IN('failed','recovered');
 SELECT wallet_balance INTO wallet FROM public.profiles WHERE user_id=t.locked_by;
 fee:=CASE WHEN r.worker_amount>0 THEN public.task_marketplace_fee(r.worker_amount) ELSE 0 END;
 RETURN jsonb_build_object('task_id',t.id,'title',t.title,'task_status',t.status,'worker_id',t.locked_by,'resolution_id',r.id,'funded',coalesce(t.received_payment_amount,t.price+coalesce(t.platform_fee,0)),'price',t.price,'client_fee',t.platform_fee,'payment_reference',t.payment_reference,'worker_gross',r.worker_amount,'worker_fee',fee,'worker_net',r.worker_amount-fee,'previous_gross',gross,'previous_net',net,'credit_delta',r.worker_amount-fee-net,'client_refund',r.client_amount,'previous_refunds',refunded,'refund_delta',r.client_amount-refunded,'withdrawn_or_reserved',withdrawn,'wallet',wallet,'money_enabled',public.live_money_enabled());END $$;
REVOKE ALL ON FUNCTION public.dispute_settlement_quote(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispute_settlement_quote(uuid) TO service_role;
CREATE FUNCTION public.admin_financial_holds(_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ DECLARE rows jsonb;BEGIN
 PERFORM public.assert_workspace_access();IF NOT public.is_finance_admin() THEN RAISE EXCEPTION 'Financial administrators only';END IF;
 SELECT coalesce(jsonb_agg(x),'[]') INTO rows FROM (SELECT h.*,t.title,t.status task_status,t.financial_environment,r.worker_amount,r.client_amount,r.id resolution_id,s.id settlement_id,s.state settlement_status,
 CASE WHEN t.financial_environment='live' AND t.pricing_type='fixed' THEN public.dispute_settlement_quote(t.id) END quote,
 (SELECT coalesce(jsonb_agg(e ORDER BY e.recorded_at DESC),'[]') FROM public.whop_financial_hold_events e WHERE e.reference=h.reference) history,
 (SELECT coalesce(jsonb_agg(e ORDER BY e.created_at DESC),'[]') FROM public.dispute_settlement_events e WHERE e.settlement_id=s.id) settlement_history
 FROM public.whop_financial_holds h LEFT JOIN public.tasks t ON t.id=h.task_id LEFT JOIN public.dispute_resolutions r ON r.task_id=t.id LEFT JOIN public.dispute_settlements s ON s.task_id=t.id ORDER BY h.active DESC,h.updated_at DESC,h.reference LIMIT 25 OFFSET greatest(0,least(coalesce(_page,0),100000))*25) x;
 RETURN jsonb_build_object('holds',rows,'total',(SELECT count(*) FROM public.whop_financial_holds),'money_enabled',public.live_money_enabled(),'queued_events',(SELECT count(*) FROM public.whop_webhook_inbox));END $$;
REVOKE ALL ON FUNCTION public.admin_financial_holds(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_financial_holds(integer) TO authenticated,service_role;
-- Approval never calls the provider. The only execution entry point is a separately locked service handler.
CREATE FUNCTION public.approve_dispute_settlement(_task_id uuid,_note text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE q jsonb;sid uuid;BEGIN
 PERFORM public.assert_finance_step_up();PERFORM public.require_live_money();
 IF length(btrim(coalesce(_note,''))) NOT BETWEEN 30 AND 500 THEN RAISE EXCEPTION 'Record the financial reconciliation evidence';END IF;
 PERFORM pg_advisory_xact_lock(610026);PERFORM 1 FROM public.tasks WHERE id=_task_id FOR UPDATE;q:=public.dispute_settlement_quote(_task_id);
 IF q->>'task_status'<>'resolved' OR q->>'resolution_id' IS NULL OR q->>'worker_id' IS NULL OR q->>'payment_reference'!~'^whop:pay_[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'A resolved funded decision is required';END IF;
 IF (q->>'credit_delta')::numeric<0 THEN RAISE EXCEPTION 'Previously released earnings exceed this award; keep held for recovery review';END IF;
 IF (q->>'refund_delta')::numeric<0 THEN RAISE EXCEPTION 'Previous refunds exceed this allocation';END IF;
 IF EXISTS(SELECT FROM public.task_refunds WHERE task_id=_task_id AND (status<>'completed' OR financial_environment<>'live')) THEN RAISE EXCEPTION 'An existing refund needs reconciliation first';END IF;
 IF EXISTS(SELECT FROM public.whop_financial_holds WHERE active AND reference<>'task:'||_task_id::text AND scope='worker' AND (worker_id IS NULL OR worker_id=(q->>'worker_id')::uuid OR task_id=_task_id)) THEN RAISE EXCEPTION 'Provider restrictions require review first';END IF;
 INSERT INTO public.dispute_settlements(resolution_id,task_id,worker_id,approved_by,note,worker_gross,worker_fee,worker_net,credit_delta,client_refund,refund_delta,payment_id)
 VALUES((q->>'resolution_id')::uuid,_task_id,(q->>'worker_id')::uuid,(SELECT auth.uid()),btrim(_note),(q->>'worker_gross')::numeric,(q->>'worker_fee')::numeric,(q->>'worker_net')::numeric,(q->>'credit_delta')::numeric,(q->>'client_refund')::numeric,(q->>'refund_delta')::numeric,substring(q->>'payment_reference' FROM 6)) ON CONFLICT(task_id) DO NOTHING RETURNING id INTO sid;
 IF sid IS NULL THEN SELECT id INTO sid FROM public.dispute_settlements WHERE task_id=_task_id;ELSE INSERT INTO public.dispute_settlement_events(settlement_id,state,note,actor) VALUES(sid,'prepared',btrim(_note),(SELECT auth.uid()));END IF;RETURN sid;END $$;
REVOKE ALL ON FUNCTION public.approve_dispute_settlement(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.approve_dispute_settlement(uuid,text) TO authenticated;
-- Claim exactly once before a refund request. Unknown outcomes never permit another outbound refund.
CREATE FUNCTION public.begin_dispute_settlement_internal(_id uuid,_actor uuid) RETURNS public.dispute_settlements LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE s public.dispute_settlements;r public.task_refunds;q jsonb;BEGIN
 PERFORM public.require_live_money();PERFORM pg_advisory_xact_lock(610026);SELECT * INTO s FROM public.dispute_settlements WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR s.approved_by<>_actor OR NOT EXISTS(SELECT FROM public.user_team_roles WHERE user_id=_actor AND team_role IN('finance','super_admin')) OR s.approved_at<now()-interval '10 minutes' THEN RAISE EXCEPTION 'Fresh Finance approval is required';END IF;
 IF s.state<>'prepared' THEN RETURN s;END IF;PERFORM 1 FROM public.tasks WHERE id=s.task_id FOR UPDATE;q:=public.dispute_settlement_quote(s.task_id);
 IF (q->>'credit_delta')::numeric<>s.credit_delta OR (q->>'refund_delta')::numeric<>s.refund_delta OR q->>'task_status'<>'resolved' THEN RAISE EXCEPTION 'Financial state changed; reconciliation required';END IF;
 IF s.refund_delta>0 THEN
 INSERT INTO public.task_refunds(task_id,client_id,payment_id,amount,currency) SELECT id,client_id,s.payment_id,s.refund_delta,'usd' FROM public.tasks WHERE id=s.task_id ON CONFLICT(task_id) DO NOTHING RETURNING * INTO r;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Existing refund prevents duplicate settlement';END IF;END IF;
 UPDATE public.dispute_settlements SET state='processing',refund_id=r.id WHERE id=s.id RETURNING * INTO s;
 INSERT INTO public.dispute_settlement_events(settlement_id,state,note,actor) VALUES(s.id,'processing','Claimed for authoritative provider reconciliation',_actor);RETURN s;END $$;
REVOKE ALL ON FUNCTION public.begin_dispute_settlement_internal(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.begin_dispute_settlement_internal(uuid,uuid) TO service_role;
CREATE FUNCTION public.finish_dispute_settlement_internal(_id uuid,_refund_reference text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE s public.dispute_settlements;q jsonb;BEGIN
 PERFORM public.require_live_money();PERFORM pg_advisory_xact_lock(610026);SELECT * INTO s FROM public.dispute_settlements WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Settlement not found';END IF;IF s.state='settled' THEN RETURN;END IF;IF s.state<>'processing' THEN RAISE EXCEPTION 'Settlement must be reconciled';END IF;
 PERFORM 1 FROM public.tasks WHERE id=s.task_id FOR UPDATE;PERFORM 1 FROM public.profiles WHERE user_id=s.worker_id FOR UPDATE;q:=public.dispute_settlement_quote(s.task_id);
 IF q->>'task_status'<>'resolved' OR (q->>'credit_delta')::numeric<>s.credit_delta THEN RAISE EXCEPTION 'Financial state changed';END IF;
 IF s.refund_delta>0 AND (NOT EXISTS(SELECT FROM public.task_refunds WHERE id=s.refund_id AND status='completed' AND financial_environment='live' AND payment_id=s.payment_id AND amount=s.refund_delta) OR _refund_reference!~'^rf_[A-Za-z0-9]+$' OR _refund_reference IS NULL) THEN RAISE EXCEPTION 'Confirmed provider refund required';END IF;
 IF EXISTS(SELECT FROM public.whop_financial_holds WHERE active AND reference<>'task:'||s.task_id::text AND scope='worker' AND (worker_id IS NULL OR worker_id=s.worker_id OR task_id=s.task_id)) THEN RAISE EXCEPTION 'Provider restrictions require review';END IF;
 IF s.credit_delta>0 THEN
 IF EXISTS(SELECT FROM public.earnings_ledger WHERE task_id=s.task_id) THEN RAISE EXCEPTION 'Previously credited project needs recovery review';END IF;
 INSERT INTO public.earnings_ledger(worker_id,task_id,amount,gross_amount,commission_amount,client_fee_amount,client_total_amount) SELECT s.worker_id,s.task_id,s.worker_net,s.worker_gross,s.worker_fee,platform_fee,price+coalesce(platform_fee,0) FROM public.tasks WHERE id=s.task_id;
 UPDATE public.profiles SET wallet_balance=wallet_balance+s.credit_delta WHERE user_id=s.worker_id;END IF;
 UPDATE public.dispute_settlements SET state='settled',provider_refund_id=_refund_reference,settled_at=now() WHERE id=s.id;
 INSERT INTO public.dispute_settlement_events(settlement_id,state,note,actor,provider_reference) VALUES(s.id,'settled','Award and refund reconciled; bank withdrawal remains a separate operation',s.approved_by,_refund_reference);
 UPDATE public.whop_financial_holds SET active=false,reason='Confirmed dispute settlement '||s.id::text,updated_at=now() WHERE reference='task:'||s.task_id::text AND active;
 INSERT INTO public.whop_financial_hold_events(reference,worker_id,task_id,scope,active,reason,reviewed_by) SELECT reference,worker_id,task_id,scope,false,'Confirmed dispute settlement '||s.id::text,s.approved_by FROM public.whop_financial_holds WHERE reference='task:'||s.task_id::text;
 END $$;
REVOKE ALL ON FUNCTION public.finish_dispute_settlement_internal(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_dispute_settlement_internal(uuid,text) TO service_role;

CREATE FUNCTION public.live_financial_liability() RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT coalesce((SELECT sum(wallet_balance) FROM public.profiles),0)+coalesce((SELECT sum(amount) FROM public.payout_requests WHERE financial_environment='live' AND status NOT IN('failed','recovered','completed')),0)+coalesce((SELECT sum(amount) FROM public.task_refunds WHERE financial_environment='live' AND status<>'completed' AND status<>'failed'),0) $$;
REVOKE ALL ON FUNCTION public.live_financial_liability() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.live_financial_liability() TO service_role;
