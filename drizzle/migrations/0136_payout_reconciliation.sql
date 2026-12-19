-- Withdrawal reconciliation: explicit states, exactly-once wallet restoration, an append-only ledger and a finance-only review path.
ALTER TABLE public.payout_requests
  ADD COLUMN currency text NOT NULL DEFAULT 'usd',
  ADD COLUMN recovery_transfer_id text,
  ADD COLUMN provider_status text,
  ADD COLUMN reconciliation_required boolean NOT NULL DEFAULT false,
  ADD COLUMN reconciliation_reason text,
  ADD COLUMN wallet_restored_at timestamptz,
  ADD COLUMN reversed_at timestamptz,
  ADD COLUMN resolved_by uuid,
  ADD COLUMN resolved_at timestamptz,
  ADD COLUMN resolution_note text;
COMMENT ON COLUMN public.payout_requests.wallet_restored_at IS 'Set once when the reserved amount is returned to the wallet; a withdrawal can never be restored twice.';
COMMENT ON COLUMN public.payout_requests.recovery_transfer_id IS 'Whop transfer that pulled a failed or reversed payout back to the platform balance.';
-- Withdrawals that already failed had their balance returned at that moment.
UPDATE public.payout_requests SET wallet_restored_at = coalesce(failed_at, updated_at) WHERE status = 'failed';
ALTER TABLE public.payout_requests DROP CONSTRAINT payout_requests_status_check;
ALTER TABLE public.payout_requests ADD CONSTRAINT payout_requests_status_check CHECK (status IN ('pending','processing','completed','failed','reversal_pending','recovered','manual_review'));
CREATE INDEX payout_requests_reconciliation_idx ON public.payout_requests(updated_at DESC) WHERE reconciliation_required OR status IN ('pending','manual_review','reversal_pending');

CREATE FUNCTION public.is_finance_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_team_roles WHERE user_id=(SELECT auth.uid()) AND team_role::text IN ('super_admin','finance'));
$$;
REVOKE ALL ON FUNCTION public.is_finance_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_finance_admin() TO authenticated, service_role;

-- The only status changes a withdrawal may make.
CREATE FUNCTION public.payout_transition_allowed(_from text, _to text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT (_from, _to) IN (
  ('pending','processing'), ('pending','failed'), ('pending','manual_review'),
  ('processing','completed'), ('processing','failed'), ('processing','reversal_pending'), ('processing','manual_review'),
  ('completed','reversal_pending'),
  ('reversal_pending','recovered'), ('reversal_pending','manual_review'),
  ('manual_review','processing'), ('manual_review','completed'), ('manual_review','failed'), ('manual_review','recovered'), ('manual_review','reversal_pending'));
$$;

CREATE FUNCTION public.guard_payout_transition() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NOT public.payout_transition_allowed(OLD.status, NEW.status) THEN
  RAISE EXCEPTION 'A withdrawal cannot move from % to %', OLD.status, NEW.status;
 END IF;
 IF OLD.wallet_restored_at IS NOT NULL AND NEW.wallet_restored_at IS DISTINCT FROM OLD.wallet_restored_at THEN
  RAISE EXCEPTION 'This withdrawal was already returned to the wallet';
 END IF;
 IF NEW.amount IS DISTINCT FROM OLD.amount OR NEW.worker_id IS DISTINCT FROM OLD.worker_id THEN
  RAISE EXCEPTION 'A withdrawal''s amount and worker cannot change';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_payout_transition BEFORE UPDATE ON public.payout_requests FOR EACH ROW EXECUTE FUNCTION public.guard_payout_transition();

-- Append-only record of every reservation, status change, wallet restoration and manual adjustment.
CREATE TABLE public.payout_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payout_request_id uuid NOT NULL REFERENCES public.payout_requests(id),
  worker_id uuid NOT NULL,
  entry_type text NOT NULL CHECK (entry_type IN ('reserve','transition','wallet_restore','flag','manual_adjustment')),
  from_status text,
  to_status text NOT NULL,
  amount numeric NOT NULL,
  wallet_delta numeric NOT NULL DEFAULT 0,
  provider_reference text,
  reason text,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payout_ledger_manual_reason CHECK (entry_type <> 'manual_adjustment' OR (actor_id IS NOT NULL AND length(btrim(coalesce(reason,''))) >= 10))
);
GRANT SELECT ON public.payout_ledger TO authenticated;
GRANT SELECT, INSERT ON public.payout_ledger TO service_role;
ALTER TABLE public.payout_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Finance staff read the payout ledger" ON public.payout_ledger FOR SELECT TO authenticated USING ((SELECT public.is_finance_admin()));
CREATE INDEX payout_ledger_request_idx ON public.payout_ledger(payout_request_id, created_at);
CREATE INDEX payout_ledger_worker_idx ON public.payout_ledger(worker_id);
-- The database itself refuses a second wallet restoration for one withdrawal.
CREATE UNIQUE INDEX payout_ledger_one_restore ON public.payout_ledger(payout_request_id) WHERE wallet_delta > 0;
CREATE TRIGGER preserve_payout_ledger BEFORE UPDATE OR DELETE ON public.payout_ledger FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
CREATE TRIGGER preserve_payout_ledger_truncate BEFORE TRUNCATE ON public.payout_ledger FOR EACH STATEMENT EXECUTE FUNCTION public.preserve_audit_evidence();

-- One place moves a withdrawal between states. A repeat of the current state only refreshes provider references;
-- a change that is not permitted (a late or out-of-order event) is ignored and the row comes back unchanged.
CREATE FUNCTION public.payout_apply_internal(_id uuid, _to text, _refs jsonb DEFAULT '{}'::jsonb, _reason text DEFAULT NULL, _actor uuid DEFAULT NULL)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r public.payout_requests; old_status text; restore boolean; refs jsonb := coalesce(_refs, '{}'::jsonb); review boolean;
BEGIN
 IF _to IS NULL OR _to NOT IN ('processing','completed','failed','reversal_pending','recovered','manual_review') THEN RAISE EXCEPTION 'Unknown withdrawal status'; END IF;
 SELECT * INTO r FROM public.payout_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 old_status := r.status;
 IF old_status = _to THEN
  UPDATE public.payout_requests SET
   whop_transfer_id = coalesce(nullif(refs->>'transfer_id',''), whop_transfer_id),
   whop_payout_id = coalesce(nullif(refs->>'payout_id',''), whop_payout_id),
   recovery_transfer_id = coalesce(nullif(refs->>'recovery_id',''), recovery_transfer_id),
   provider_status = coalesce(nullif(refs->>'provider_status',''), provider_status),
   failure_reason = CASE WHEN refs ? 'note' THEN refs->>'note' ELSE failure_reason END,
   updated_at = now()
  WHERE id=_id RETURNING * INTO r;
  RETURN r;
 END IF;
 IF NOT public.payout_transition_allowed(old_status, _to) THEN RETURN r; END IF;
 -- Once a bank payout exists the money left the platform: only a confirmed recovery (or a finance decision) may return it.
 IF _to = 'failed' AND _actor IS NULL AND r.whop_payout_id IS NOT NULL THEN RETURN r; END IF;
 IF _to = 'recovered' AND _actor IS NULL AND nullif(refs->>'recovery_id','') IS NULL THEN RAISE EXCEPTION 'A recovery reference is required'; END IF;
 restore := _to IN ('failed','recovered') AND r.wallet_restored_at IS NULL;
 review := _to IN ('manual_review','reversal_pending');
 IF restore THEN
  PERFORM 1 FROM public.profiles WHERE user_id=r.worker_id FOR UPDATE;
  UPDATE public.profiles SET wallet_balance=wallet_balance+r.amount WHERE user_id=r.worker_id;
 END IF;
 UPDATE public.payout_requests SET status=_to,
  whop_transfer_id = coalesce(nullif(refs->>'transfer_id',''), whop_transfer_id),
  whop_payout_id = coalesce(nullif(refs->>'payout_id',''), whop_payout_id),
  recovery_transfer_id = coalesce(nullif(refs->>'recovery_id',''), recovery_transfer_id),
  provider_status = coalesce(nullif(refs->>'provider_status',''), provider_status),
  failure_reason = CASE
   WHEN _to = 'completed' THEN NULL
   WHEN refs ? 'note' THEN refs->>'note'
   WHEN _to = 'failed' THEN 'Withdrawal failed; balance returned to wallet.'
   WHEN _to = 'recovered' THEN 'Your bank returned this payout; balance returned to wallet.'
   WHEN _to = 'reversal_pending' THEN 'Your bank returned this payout. We are recovering the funds.'
   WHEN _to = 'manual_review' THEN 'This withdrawal is being reviewed by our team. The amount stays reserved until it is settled.'
   ELSE failure_reason END,
  completed_at = CASE WHEN _to='completed' THEN now() ELSE completed_at END,
  failed_at = CASE WHEN _to='failed' THEN now() ELSE failed_at END,
  reversed_at = CASE WHEN _to='reversal_pending' THEN now() ELSE reversed_at END,
  wallet_restored_at = CASE WHEN restore THEN now() ELSE wallet_restored_at END,
  reconciliation_required = review,
  reconciliation_reason = CASE WHEN review THEN coalesce(nullif(btrim(_reason),''), 'Needs review') ELSE NULL END,
  resolved_by = CASE WHEN _actor IS NOT NULL THEN _actor ELSE resolved_by END,
  resolved_at = CASE WHEN _actor IS NOT NULL THEN now() ELSE resolved_at END,
  resolution_note = CASE WHEN _actor IS NOT NULL THEN _reason ELSE resolution_note END,
  updated_at = now()
 WHERE id=_id RETURNING * INTO r;
 INSERT INTO public.payout_ledger(payout_request_id,worker_id,entry_type,from_status,to_status,amount,wallet_delta,provider_reference,reason,actor_id)
 VALUES(r.id, r.worker_id, CASE WHEN _actor IS NOT NULL THEN 'manual_adjustment' WHEN restore THEN 'wallet_restore' ELSE 'transition' END,
  old_status, _to, r.amount, CASE WHEN restore THEN r.amount ELSE 0 END,
  coalesce(nullif(refs->>'recovery_id',''), nullif(refs->>'payout_id',''), nullif(refs->>'transfer_id','')), _reason, _actor);
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.payout_apply_internal(uuid,text,jsonb,text,uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.payout_apply_internal(uuid,text,jsonb,text,uuid) TO service_role;

-- Marks a withdrawal for finance review without changing its status or any balance.
CREATE FUNCTION public.payout_flag_internal(_id uuid, _reason text, _provider_status text DEFAULT NULL)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r public.payout_requests; was text; had boolean;
BEGIN
 SELECT reconciliation_reason, reconciliation_required INTO was, had FROM public.payout_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 UPDATE public.payout_requests SET reconciliation_required=true, reconciliation_reason=coalesce(nullif(btrim(_reason),''),'Needs review'),
  provider_status=coalesce(nullif(_provider_status,''), provider_status), updated_at=now() WHERE id=_id RETURNING * INTO r;
 IF NOT had OR was IS DISTINCT FROM r.reconciliation_reason THEN
  INSERT INTO public.payout_ledger(payout_request_id,worker_id,entry_type,from_status,to_status,amount,reason) VALUES(r.id,r.worker_id,'flag',r.status,r.status,r.amount,r.reconciliation_reason);
 END IF;
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.payout_flag_internal(uuid,text,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.payout_flag_internal(uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.payout_mark_processing_internal(_id uuid, _transfer_id text, _payout_id text, _note text)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r public.payout_requests;
BEGIN
 r := public.payout_apply_internal(_id, 'processing', jsonb_build_object('transfer_id',_transfer_id,'payout_id',_payout_id,'note',_note), NULL, NULL);
 IF r.status <> 'processing' THEN RAISE EXCEPTION 'Withdrawal not found or already finished'; END IF;
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.payout_finish_internal(_id uuid, _completed boolean, _reason text)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF _completed THEN RETURN public.payout_apply_internal(_id, 'completed', '{}'::jsonb, NULL, NULL); END IF;
 RETURN public.payout_apply_internal(_id, 'failed', jsonb_build_object('note', coalesce(_reason,'Payout failed')), _reason, NULL);
END $$;

CREATE OR REPLACE FUNCTION public.request_withdrawal(_amount numeric)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE p public.profiles; result public.payout_requests;
BEGIN
 IF (select auth.uid()) IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(select auth.uid()) AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter a USD amount with no more than two decimals'; END IF;
 IF _amount < 10 THEN RAISE EXCEPTION 'The minimum withdrawal is $10.00'; END IF;
 SELECT * INTO p FROM public.profiles WHERE user_id=(select auth.uid()) FOR UPDATE;
 IF NOT FOUND OR NOT public.worker_payout_verified(p.user_id) THEN RAISE EXCEPTION 'Complete live payout verification before withdrawing funds'; END IF;
 IF EXISTS(SELECT 1 FROM public.payout_requests WHERE worker_id=p.user_id AND status='pending') THEN RAISE EXCEPTION 'A withdrawal is already being started. Please wait a moment.'; END IF;
 IF _amount > p.wallet_balance THEN RAISE EXCEPTION 'Amount exceeds your available balance'; END IF;
 UPDATE public.profiles SET wallet_balance=wallet_balance-_amount WHERE user_id=p.user_id;
 INSERT INTO public.payout_requests(worker_id,amount,payout_preference) VALUES(p.user_id,_amount,p.payout_preference) RETURNING * INTO result;
 INSERT INTO public.payout_ledger(payout_request_id,worker_id,entry_type,from_status,to_status,amount,wallet_delta) VALUES(result.id,result.worker_id,'reserve',NULL,'pending',result.amount,-result.amount);
 RETURN result;
END $$;

CREATE FUNCTION public.payout_needs_reconciliation(q public.payout_requests) RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT q.reconciliation_required OR q.status IN ('manual_review','reversal_pending')
  OR (q.status='pending' AND q.requested_at < now() - interval '10 minutes')
  OR (q.status='processing' AND q.updated_at < now() - interval '7 days');
$$;

CREATE FUNCTION public.admin_payout_reconciliation(_page integer DEFAULT 0, _open boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT (SELECT public.is_finance_admin()) THEN RAISE EXCEPTION 'Financial administrators only'; END IF;
 IF _page IS NULL OR _page < 0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 SELECT jsonb_build_object(
  'open', (SELECT count(*) FROM public.payout_requests q WHERE public.payout_needs_reconciliation(q)),
  'reserved', coalesce((SELECT sum(q.amount) FROM public.payout_requests q WHERE q.wallet_restored_at IS NULL AND q.status <> 'completed'), 0),
  'total', (SELECT count(*) FROM public.payout_requests q WHERE NOT coalesce(_open,true) OR public.payout_needs_reconciliation(q)),
  'requests', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.updated_at DESC, x.id) FROM (
    SELECT q.id, q.worker_id, p.name AS worker_name, p.email AS worker_email, q.amount, q.currency, q.status, q.provider_status,
     q.whop_transfer_id, q.whop_payout_id, q.recovery_transfer_id, q.failure_reason, q.reconciliation_reason, q.requested_at, q.updated_at,
     q.wallet_restored_at, q.resolved_at, q.resolution_note,
     CASE WHEN q.wallet_restored_at IS NOT NULL THEN 'released' WHEN q.status='completed' THEN 'paid_out' ELSE 'reserved' END AS reservation_status,
     public.payout_needs_reconciliation(q) AS needs_reconciliation,
     coalesce((SELECT jsonb_agg(jsonb_build_object('entry_type',l.entry_type,'from_status',l.from_status,'to_status',l.to_status,'wallet_delta',l.wallet_delta,'provider_reference',l.provider_reference,'reason',l.reason,'by',a.name,'created_at',l.created_at) ORDER BY l.created_at, l.id)
       FROM public.payout_ledger l LEFT JOIN public.profiles a ON a.user_id=l.actor_id WHERE l.payout_request_id=q.id), '[]'::jsonb) AS history
    FROM public.payout_requests q JOIN public.profiles p ON p.user_id=q.worker_id
    WHERE NOT coalesce(_open,true) OR public.payout_needs_reconciliation(q)
    ORDER BY q.updated_at DESC, q.id LIMIT 25 OFFSET (_page::bigint*25)) x), '[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_payout_reconciliation(integer,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_payout_reconciliation(integer,boolean) TO authenticated;

-- A finance decision on a withdrawal that needs review. Every decision needs a reason and writes a ledger entry.
CREATE FUNCTION public.admin_reconcile_payout(_id uuid, _action text, _reason text)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); r public.payout_requests; why text := btrim(coalesce(_reason,'')); target text;
BEGIN
 IF NOT (SELECT public.is_finance_admin()) THEN RAISE EXCEPTION 'Financial administrators only'; END IF;
 IF length(why) < 10 OR length(why) > 1000 THEN RAISE EXCEPTION 'Give a reason of 10 to 1000 characters'; END IF;
 IF _action IS NULL OR _action NOT IN ('restore_wallet','confirm_paid','mark_reviewed') THEN RAISE EXCEPTION 'Unknown action'; END IF;
 SELECT * INTO r FROM public.payout_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 IF NOT public.payout_needs_reconciliation(r) THEN RAISE EXCEPTION 'This withdrawal does not need reconciliation'; END IF;
 IF _action = 'mark_reviewed' THEN
  IF r.status IN ('pending','manual_review','reversal_pending') THEN RAISE EXCEPTION 'Choose an outcome for this withdrawal: return it to the wallet or confirm it was paid'; END IF;
  UPDATE public.payout_requests SET reconciliation_required=false, reconciliation_reason=NULL, resolved_by=uid, resolved_at=now(), resolution_note=why, updated_at=now() WHERE id=_id RETURNING * INTO r;
  INSERT INTO public.payout_ledger(payout_request_id,worker_id,entry_type,from_status,to_status,amount,reason,actor_id) VALUES(r.id,r.worker_id,'manual_adjustment',r.status,r.status,r.amount,why,uid);
  RETURN r;
 END IF;
 IF r.wallet_restored_at IS NOT NULL THEN RAISE EXCEPTION 'This amount was already returned to the wallet'; END IF;
 IF r.status NOT IN ('pending','processing','manual_review','reversal_pending') THEN RAISE EXCEPTION 'This withdrawal is already settled'; END IF;
 -- Funds that reached Whop come back as "recovered"; a withdrawal that never left the platform simply fails.
 target := CASE WHEN _action = 'confirm_paid' THEN 'completed' WHEN r.whop_transfer_id IS NOT NULL OR r.status = 'reversal_pending' THEN 'recovered' ELSE 'failed' END;
 IF r.status <> 'manual_review' THEN r := public.payout_apply_internal(_id, 'manual_review', '{}'::jsonb, why, uid); END IF;
 r := public.payout_apply_internal(_id, target, '{}'::jsonb, why, uid);
 IF r.status <> target THEN RAISE EXCEPTION 'This withdrawal could not be updated'; END IF;
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.admin_reconcile_payout(uuid,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_reconcile_payout(uuid,text,text) TO authenticated;

-- Everything still reserved counts as in-flight, including withdrawals under review.
CREATE OR REPLACE FUNCTION public.admin_payout_requests(_page integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT (select public.is_admin()) THEN RAISE EXCEPTION 'Admins only'; END IF;
 IF _page IS NULL OR _page < 0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 SELECT jsonb_build_object(
  'liability',COALESCE((SELECT sum(amount) FROM public.payout_requests WHERE wallet_restored_at IS NULL AND status <> 'completed'),0),
  'outstanding',(SELECT count(*) FROM public.payout_requests WHERE wallet_restored_at IS NULL AND status <> 'completed'),
  'total',(SELECT count(*) FROM public.payout_requests),
  'requests',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.requested_at DESC,r.id) FROM (SELECT q.*,p.name AS worker_name,p.email AS worker_email FROM public.payout_requests q JOIN public.profiles p ON p.user_id=q.worker_id ORDER BY q.requested_at DESC,q.id LIMIT 25 OFFSET (_page::bigint*25)) r),'[]'::jsonb)) INTO result;
 RETURN result;
END; $$;