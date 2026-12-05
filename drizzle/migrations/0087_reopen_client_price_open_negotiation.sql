ALTER TABLE public.task_reopen_requests ADD COLUMN deadline timestamptz;

DROP FUNCTION public.request_task_reopen(uuid,text);
CREATE FUNCTION public.request_task_reopen(_task_id uuid, _scope text, _amount numeric, _deadline timestamptz)
RETURNS public.task_reopen_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks; s text := btrim(coalesce(_scope,'')); r public.task_reopen_requests;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR t.client_id <> uid THEN RAISE EXCEPTION 'Task not found'; END IF;
 IF t.status::text NOT IN ('approved','resolved') OR t.locked_by IS NULL THEN RAISE EXCEPTION 'Only a finished task can be re-opened with its worker'; END IF;
 IF length(s) NOT BETWEEN 100 AND 5000 THEN RAISE EXCEPTION 'Describe the updates in detail (100 to 5,000 characters) so a milestone plan can be prepared'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <= 0 OR _amount >= 400 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter one USD price under $400 with no more than two decimals'; END IF;
 IF _deadline IS NULL OR _deadline <= now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 IF EXISTS(SELECT 1 FROM public.task_reopen_requests WHERE task_id=t.id AND status IN ('awaiting_worker','negotiating','agreed')) THEN RAISE EXCEPTION 'There is already an open request for this task'; END IF;
 INSERT INTO public.task_reopen_requests(task_id,client_id,worker_id,scope,status,amount,amount_by,deadline) VALUES(t.id,uid,t.locked_by,s,'negotiating',_amount,uid,_deadline) RETURNING * INTO r;
 INSERT INTO public.task_reopen_offers(request_id,client_id,worker_id,proposed_by,amount) VALUES(r.id,r.client_id,r.worker_id,uid,_amount);
 PERFORM public.milestone_notify(t.locked_by, t.id, 'reopen_requested', 'The client would like more updates on this task and offered a price. Open it to accept, reject or send your own price.');
 RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.request_task_reopen(uuid,text,numeric,timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.request_task_reopen(uuid,text,numeric,timestamptz) TO authenticated, service_role;

-- Either side may send a new price at any time while the request is open; the newest price is the one on the table.
CREATE OR REPLACE FUNCTION public.propose_reopen_price(_request_id uuid, _amount numeric, _note text DEFAULT NULL)
RETURNS public.task_reopen_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); r public.task_reopen_requests; n text := NULLIF(btrim(coalesce(_note,'')),'');
BEGIN
 SELECT * INTO r FROM public.task_reopen_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (r.client_id, r.worker_id) THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF r.status NOT IN ('awaiting_worker','negotiating') THEN RAISE EXCEPTION 'This request is no longer open for offers'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <= 0 OR _amount >= 400 OR _amount <> round(_amount,2) THEN RAISE EXCEPTION 'Enter one USD price under $400 with no more than two decimals'; END IF;
 IF length(n) > 1000 THEN RAISE EXCEPTION 'Keep the note under 1,000 characters'; END IF;
 INSERT INTO public.task_reopen_offers(request_id,client_id,worker_id,proposed_by,amount,note) VALUES(r.id,r.client_id,r.worker_id,uid,_amount,n);
 UPDATE public.task_reopen_requests SET status='negotiating', amount=_amount, amount_by=uid WHERE id=r.id RETURNING * INTO r;
 PERFORM public.milestone_notify(CASE WHEN uid=r.client_id THEN r.worker_id ELSE r.client_id END, r.task_id, 'reopen_offer', 'A new price was offered for the extra updates. Open the task to accept it, reject it or send your own price.');
 RETURN r;
END $$;

-- Rejecting the other side's price clears it and keeps the request open for a new one.
CREATE FUNCTION public.reject_reopen_price(_request_id uuid)
RETURNS public.task_reopen_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); r public.task_reopen_requests; proposer uuid;
BEGIN
 SELECT * INTO r FROM public.task_reopen_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR uid NOT IN (r.client_id, r.worker_id) THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF r.status <> 'negotiating' OR r.amount IS NULL THEN RAISE EXCEPTION 'There is no price to reject'; END IF;
 IF r.amount_by = uid THEN RAISE EXCEPTION 'Only the other side can reject your price'; END IF;
 proposer := r.amount_by;
 UPDATE public.task_reopen_requests SET amount=NULL, amount_by=NULL WHERE id=r.id RETURNING * INTO r;
 PERFORM public.milestone_notify(proposer, r.task_id, 'reopen_offer', 'Your price for the extra updates was rejected. Open the task to send a new price.');
 RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.reject_reopen_price(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reject_reopen_price(uuid) TO authenticated, service_role;

-- Payment step: the deadline both sides negotiated on is used when it is still ahead.
CREATE OR REPLACE FUNCTION public.start_reopen_post(_request_id uuid, _deadline timestamptz)
RETURNS public.pending_task_posts LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); r public.task_reopen_requests; t public.tasks; p public.pending_task_posts; due timestamptz;
BEGIN
 SELECT * INTO r FROM public.task_reopen_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR r.client_id <> uid THEN RAISE EXCEPTION 'Request not found'; END IF;
 IF r.status <> 'agreed' THEN RAISE EXCEPTION 'Both sides must accept a price before payment'; END IF;
 IF r.post_id IS NOT NULL THEN SELECT * INTO p FROM public.pending_task_posts WHERE id=r.post_id; RETURN p; END IF;
 due := CASE WHEN r.deadline IS NOT NULL AND r.deadline > now() THEN r.deadline ELSE _deadline END;
 IF due IS NULL OR due <= now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 SELECT * INTO t FROM public.tasks WHERE id=r.task_id;
 INSERT INTO public.pending_task_posts(client_id,title,description,category,price,platform_fee,deadline,tags,urgent,reopen_request_id)
 VALUES(uid,left('Updates: '||t.title,140),r.scope,t.category,r.amount,public.task_marketplace_fee(r.amount),due,coalesce(t.tags,'{}'),false,r.id)
 RETURNING * INTO p;
 UPDATE public.task_reopen_requests SET post_id=p.id WHERE id=r.id;
 RETURN p;
END $$;

CREATE OR REPLACE FUNCTION public.create_paid_task_internal(_post_id uuid, _amount numeric, _reference text)
 RETURNS public.tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE p public.pending_task_posts; t public.tasks; r public.task_reopen_requests; a public.task_agreements;
BEGIN
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR _reference IS NULL OR _reference !~ '^whop:pay_[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'Valid Whop funding confirmation is required'; END IF;
 SELECT * INTO p FROM public.pending_task_posts WHERE id=_post_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task post not found'; END IF;
 IF p.status='paid' THEN SELECT * INTO t FROM public.tasks WHERE id=p.task_id; RETURN t; END IF;
 IF _amount < p.price + p.platform_fee THEN RAISE EXCEPTION 'Paid amount is less than the amount owed'; END IF;
 INSERT INTO public.tasks(client_id,title,description,category,min_price,max_price,price,approved_price,platform_fee,protection_fee,status,deadline,tags,urgent,paid_at,payment_reference)
 VALUES(p.client_id,p.title,p.description,p.category,p.price,p.price,p.price,p.price,p.platform_fee,0,'open',p.deadline,p.tags,p.urgent,now(),_reference)
 RETURNING * INTO t;
 UPDATE public.pending_task_posts SET status='paid', task_id=t.id, paid_at=now(), payment_reference=_reference WHERE id=p.id;
 -- The milestone plan is an add-on: a problem with it must never stop a paid task from going live.
 IF p.blueprint IS NOT NULL THEN
   BEGIN
     PERFORM public.attach_post_blueprint_internal(p.id, t.id);
   EXCEPTION WHEN OTHERS THEN
     RAISE WARNING 'Milestone plan could not be attached to task %: %', t.id, SQLERRM;
   END;
 END IF;
 -- A re-opened task goes straight to the same worker instead of Home. The client already agreed by paying.
 IF p.reopen_request_id IS NOT NULL THEN
   BEGIN
     SELECT * INTO r FROM public.task_reopen_requests WHERE id=p.reopen_request_id FOR UPDATE;
     IF FOUND AND r.status='agreed' THEN
       a := public.create_task_agreement_internal(t.id, r.worker_id, 'reopen');
       UPDATE public.task_agreements SET client_agreed_at=now() WHERE id=a.id;
       UPDATE public.task_reopen_requests SET status='funded', new_task_id=t.id WHERE id=r.id;
       -- The worker accepted the price and deadline while negotiating, so the task locks to them at once (same steps as respond_task_agreement).
       -- Requests from before the deadline was part of the negotiation keep the worker's agreement step.
       IF r.deadline IS NOT NULL AND public.worker_payout_verified(r.worker_id) THEN
         UPDATE public.task_agreements SET worker_agreed_at=now() WHERE id=a.id;
         UPDATE public.task_agreements SET status='accepted', decided_at=now() WHERE id=a.id;
         UPDATE public.tasks SET status='locked', locked_by=r.worker_id, locked_at=now(),
           lock_expires_at=now()+CASE WHEN t.price<20 THEN interval '2 hours' ELSE interval '24 hours' END
         WHERE id=t.id;
         INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body) VALUES(r.worker_id,t.id,'direct_selected',t.title,'The client paid for the extra updates. The task is locked to you and your work timer has started.') ON CONFLICT(worker_id,task_id,kind) DO NOTHING;
       END IF;
       SELECT * INTO t FROM public.tasks WHERE id=t.id;
     END IF;
   EXCEPTION WHEN OTHERS THEN
     RAISE WARNING 'Re-opened task % could not be sent to its worker: %', t.id, SQLERRM;
   END;
 END IF;
 RETURN t;
END $function$;