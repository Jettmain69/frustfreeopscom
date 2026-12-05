ALTER TABLE public.pending_task_posts ADD COLUMN quote_offer_id uuid REFERENCES public.quote_offers(id);
CREATE INDEX pending_task_posts_quote_offer_id_idx ON public.pending_task_posts (quote_offer_id);
ALTER TABLE public.quote_offers ADD COLUMN post_id uuid REFERENCES public.pending_task_posts(id), ADD COLUMN task_id uuid REFERENCES public.tasks(id);
CREATE INDEX quote_offers_post_id_idx ON public.quote_offers (post_id);
CREATE INDEX quote_offers_task_id_idx ON public.quote_offers (task_id);

ALTER TABLE public.task_agreements DROP CONSTRAINT task_agreements_source_check;
ALTER TABLE public.task_agreements ADD CONSTRAINT task_agreements_source_check CHECK (source = ANY (ARRAY['standard','rated_selection','scheduled','reopen','quote']));

-- The client turns an accepted quote into a pending post, so the usual plan review and pay-first checkout run.
CREATE FUNCTION public.start_quote_post(_offer_id uuid, _deadline timestamptz)
RETURNS public.pending_task_posts LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); o public.quote_offers; q public.quote_requests; p public.pending_task_posts;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 SELECT * INTO o FROM public.quote_offers WHERE id=_offer_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Quote not found'; END IF;
 SELECT * INTO q FROM public.quote_requests WHERE id=o.quote_request_id;
 IF q.client_id <> uid THEN RAISE EXCEPTION 'Quote not found'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
 IF o.status <> 'accepted' THEN RAISE EXCEPTION 'Accept this quote before paying'; END IF;
 IF o.post_id IS NOT NULL THEN SELECT * INTO p FROM public.pending_task_posts WHERE id=o.post_id; RETURN p; END IF;
 IF o.amount >= 400 OR o.amount <> round(o.amount,2) THEN RAISE EXCEPTION 'Projects of $400 or more are not open yet'; END IF;
 IF _deadline IS NULL OR _deadline <= now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
 INSERT INTO public.pending_task_posts(client_id,title,description,category,price,platform_fee,deadline,tags,urgent,quote_offer_id)
 VALUES(uid,left(btrim(q.title),140),
   left(btrim(q.brief || E'\n\nGoals:\n' || q.goals || E'\n\nDeliverables:\n' || q.deliverables),5000),
   CASE WHEN q.category = ANY (ARRAY['Data Entry','Social Media','Video Editing','Research','Design','Customer Support','Content','Other']) THEN q.category ELSE 'Other' END,
   o.amount,public.task_marketplace_fee(o.amount),_deadline,coalesce(q.tags,'{}'),false,o.id)
 RETURNING * INTO p;
 UPDATE public.quote_offers SET post_id=p.id WHERE id=o.id;
 RETURN p;
END $$;
REVOKE EXECUTE ON FUNCTION public.start_quote_post(uuid,timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.start_quote_post(uuid,timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_paid_task_internal(_post_id uuid, _amount numeric, _reference text)
 RETURNS public.tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE p public.pending_task_posts; t public.tasks; r public.task_reopen_requests; a public.task_agreements; o public.quote_offers;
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
 -- A task paid from an accepted quote goes to the quoting worker's Project Agreement instead of Home. The client already agreed by paying.
 IF p.quote_offer_id IS NOT NULL THEN
   BEGIN
     SELECT * INTO o FROM public.quote_offers WHERE id=p.quote_offer_id FOR UPDATE;
     IF FOUND AND o.status='accepted' AND o.task_id IS NULL THEN
       a := public.create_task_agreement_internal(t.id, o.worker_id, 'quote');
       UPDATE public.task_agreements SET client_agreed_at=now() WHERE id=a.id;
       UPDATE public.quote_offers SET task_id=t.id WHERE id=o.id;
       SELECT * INTO t FROM public.tasks WHERE id=t.id;
     END IF;
   EXCEPTION WHEN OTHERS THEN
     RAISE WARNING 'Task % from an accepted quote could not be sent to its worker: %', t.id, SQLERRM;
   END;
 END IF;
 RETURN t;
END $function$;