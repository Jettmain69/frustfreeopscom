-- The "needs reconciliation" rule took the whole withdrawal row, which made it appear as an extra readable field on withdrawals.
-- It now takes only the values it needs; the rule itself is unchanged.
CREATE FUNCTION public.payout_needs_review(_status text, _flagged boolean, _requested_at timestamptz, _updated_at timestamptz) RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT coalesce(_flagged,false) OR _status IN ('manual_review','reversal_pending')
  OR (_status='pending' AND _requested_at < now() - interval '10 minutes')
  OR (_status='processing' AND _updated_at < now() - interval '7 days');
$$;

CREATE OR REPLACE FUNCTION public.admin_payout_reconciliation(_page integer DEFAULT 0, _open boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT (SELECT public.is_finance_admin()) THEN RAISE EXCEPTION 'Financial administrators only'; END IF;
 IF _page IS NULL OR _page < 0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 SELECT jsonb_build_object(
  'open', (SELECT count(*) FROM public.payout_requests q WHERE public.payout_needs_review(q.status,q.reconciliation_required,q.requested_at,q.updated_at)),
  'reserved', coalesce((SELECT sum(q.amount) FROM public.payout_requests q WHERE q.wallet_restored_at IS NULL AND q.status <> 'completed'), 0),
  'total', (SELECT count(*) FROM public.payout_requests q WHERE NOT coalesce(_open,true) OR public.payout_needs_review(q.status,q.reconciliation_required,q.requested_at,q.updated_at)),
  'requests', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.updated_at DESC, x.id) FROM (
    SELECT q.id, q.worker_id, p.name AS worker_name, p.email AS worker_email, q.amount, q.currency, q.status, q.provider_status,
     q.whop_transfer_id, q.whop_payout_id, q.recovery_transfer_id, q.failure_reason, q.reconciliation_reason, q.requested_at, q.updated_at,
     q.wallet_restored_at, q.resolved_at, q.resolution_note,
     CASE WHEN q.wallet_restored_at IS NOT NULL THEN 'released' WHEN q.status='completed' THEN 'paid_out' ELSE 'reserved' END AS reservation_status,
     public.payout_needs_review(q.status,q.reconciliation_required,q.requested_at,q.updated_at) AS needs_reconciliation,
     coalesce((SELECT jsonb_agg(jsonb_build_object('entry_type',l.entry_type,'from_status',l.from_status,'to_status',l.to_status,'wallet_delta',l.wallet_delta,'provider_reference',l.provider_reference,'reason',l.reason,'by',a.name,'created_at',l.created_at) ORDER BY l.created_at, l.id)
       FROM public.payout_ledger l LEFT JOIN public.profiles a ON a.user_id=l.actor_id WHERE l.payout_request_id=q.id), '[]'::jsonb) AS history
    FROM public.payout_requests q JOIN public.profiles p ON p.user_id=q.worker_id
    WHERE NOT coalesce(_open,true) OR public.payout_needs_review(q.status,q.reconciliation_required,q.requested_at,q.updated_at)
    ORDER BY q.updated_at DESC, q.id LIMIT 25 OFFSET (_page::bigint*25)) x), '[]'::jsonb)) INTO result;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.admin_reconcile_payout(_id uuid, _action text, _reason text)
RETURNS public.payout_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (SELECT auth.uid()); r public.payout_requests; why text := btrim(coalesce(_reason,'')); target text;
BEGIN
 IF NOT (SELECT public.is_finance_admin()) THEN RAISE EXCEPTION 'Financial administrators only'; END IF;
 IF length(why) < 10 OR length(why) > 1000 THEN RAISE EXCEPTION 'Give a reason of 10 to 1000 characters'; END IF;
 IF _action IS NULL OR _action NOT IN ('restore_wallet','confirm_paid','mark_reviewed') THEN RAISE EXCEPTION 'Unknown action'; END IF;
 SELECT * INTO r FROM public.payout_requests WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal not found'; END IF;
 IF NOT public.payout_needs_review(r.status,r.reconciliation_required,r.requested_at,r.updated_at) THEN RAISE EXCEPTION 'This withdrawal does not need reconciliation'; END IF;
 IF _action = 'mark_reviewed' THEN
  IF r.status IN ('pending','manual_review','reversal_pending') THEN RAISE EXCEPTION 'Choose an outcome for this withdrawal: return it to the wallet or confirm it was paid'; END IF;
  UPDATE public.payout_requests SET reconciliation_required=false, reconciliation_reason=NULL, resolved_by=uid, resolved_at=now(), resolution_note=why, updated_at=now() WHERE id=_id RETURNING * INTO r;
  INSERT INTO public.payout_ledger(payout_request_id,worker_id,entry_type,from_status,to_status,amount,reason,actor_id) VALUES(r.id,r.worker_id,'manual_adjustment',r.status,r.status,r.amount,why,uid);
  RETURN r;
 END IF;
 IF r.wallet_restored_at IS NOT NULL THEN RAISE EXCEPTION 'This amount was already returned to the wallet'; END IF;
 IF r.status NOT IN ('pending','processing','manual_review','reversal_pending') THEN RAISE EXCEPTION 'This withdrawal is already settled'; END IF;
 target := CASE WHEN _action = 'confirm_paid' THEN 'completed' WHEN r.whop_transfer_id IS NOT NULL OR r.status = 'reversal_pending' THEN 'recovered' ELSE 'failed' END;
 IF r.status <> 'manual_review' THEN r := public.payout_apply_internal(_id, 'manual_review', '{}'::jsonb, why, uid); END IF;
 r := public.payout_apply_internal(_id, target, '{}'::jsonb, why, uid);
 IF r.status <> target THEN RAISE EXCEPTION 'This withdrawal could not be updated'; END IF;
 RETURN r;
END $$;

DROP FUNCTION public.payout_needs_reconciliation(public.payout_requests);