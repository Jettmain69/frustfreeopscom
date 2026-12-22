-- Only posts created after this migration opt in. Neither public task rows
-- nor pending post payloads contain the private calendar.
CREATE TABLE public.fixed_hiring (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 post_id uuid UNIQUE REFERENCES public.pending_task_posts(id) ON DELETE CASCADE,
 task_id uuid UNIQUE REFERENCES public.tasks(id) ON DELETE CASCADE,
 price numeric NOT NULL CHECK (price >= 400),
 booking_url text CHECK (booking_url IS NULL OR (
   public.is_secure_link(booking_url) AND length(booking_url)<=2048 AND
   booking_url !~* '^https://(meet\.google\.com([/:]|$)|([^/]+\.)?zoom\.us/(j|my|s)/|calendar\.google\.com/calendar/(embed|u/[0-9]+/r|r|ical))')),
 CHECK (post_id IS NOT NULL OR task_id IS NOT NULL)
);
CREATE TABLE public.fixed_applications (
 task_id uuid REFERENCES public.tasks(id) ON DELETE CASCADE,
 worker_id uuid REFERENCES public.profiles(user_id),
 note text CHECK (length(note)<=500),
 status text NOT NULL DEFAULT 'applied' CHECK(status IN ('applied','shortlisted','declined','selected','not selected')),
 applied_at timestamptz NOT NULL DEFAULT now(),
 selected_by uuid, selected_at timestamptz, call_confirmed_at timestamptz,
 PRIMARY KEY(task_id,worker_id)
);
CREATE UNIQUE INDEX one_fixed_hire ON public.fixed_applications(task_id) WHERE status='selected';
CREATE INDEX fixed_by_worker ON public.fixed_applications(worker_id);
ALTER TABLE public.fixed_hiring ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fixed_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fixed_hiring, public.fixed_applications FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.register_fixed_post() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.price>=400 AND NEW.quote_offer_id IS NULL AND NEW.reopen_request_id IS NULL THEN
     INSERT INTO public.fixed_hiring(post_id,price) VALUES(NEW.id,NEW.price);
   END IF;
 ELSIF NEW.status='paid' AND OLD.task_id IS NULL AND NEW.task_id IS NOT NULL THEN
   UPDATE public.fixed_hiring SET task_id=NEW.task_id WHERE post_id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER register_fixed_post AFTER INSERT OR UPDATE OF task_id ON public.pending_task_posts
 FOR EACH ROW EXECUTE FUNCTION public.register_fixed_post();

-- Also cover new posts from the older submit_task_for_pricing API.
CREATE FUNCTION public.register_direct_fixed_post() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.fixed_hiring(task_id,price) VALUES(NEW.id,NEW.price);
 RETURN NEW;
END $$;
CREATE TRIGGER register_direct_fixed_post AFTER INSERT ON public.tasks
 FOR EACH ROW WHEN (NEW.status='payment_due' AND NEW.pricing_type='fixed' AND NEW.price>=400)
 EXECUTE FUNCTION public.register_direct_fixed_post();

CREATE FUNCTION public.configure_fixed_call(_post uuid,_required boolean,_url text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.pending_task_posts WHERE id=_post AND client_id=auth.uid() AND status='awaiting_payment' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Editable post required'; END IF;
 IF _required IS NULL OR (_required AND (nullif(btrim(_url),'') IS NULL OR NOT public.is_secure_link(_url))) THEN RAISE EXCEPTION 'Enter a secure calendar booking link'; END IF;
 UPDATE public.fixed_hiring SET booking_url=CASE WHEN _required THEN btrim(_url) END WHERE post_id=_post;
 IF NOT FOUND THEN RAISE EXCEPTION 'New high-value post required'; END IF;
EXCEPTION WHEN check_violation THEN RAISE EXCEPTION 'Use an HTTPS booking page, not a meeting room or public calendar';
END $$;

-- The board receives flags only. Private data is loaded separately in My Tasks.
CREATE FUNCTION public.fixed_board(_ids uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_object_agg(h.task_id,jsonb_build_object('call',h.booking_url IS NOT NULL,'status',a.status)), '{}')
 FROM public.fixed_hiring h JOIN public.tasks t ON t.id=h.task_id
 LEFT JOIN public.fixed_applications a ON a.task_id=h.task_id AND a.worker_id=auth.uid()
 WHERE h.task_id=ANY(_ids) AND t.status='open' AND auth.uid() IS NOT NULL
$$;

CREATE FUNCTION public.my_fixed_projects() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_object_agg(t.id,jsonb_build_object(
  'title',t.title,'price',h.price,'owner',t.client_id=auth.uid(),'open',t.status='open',
  'call',h.booking_url IS NOT NULL,
  'url',CASE WHEN t.client_id=auth.uid() OR (t.status='open' AND mine.status='shortlisted') THEN h.booking_url END,
  'applicants',coalesce((SELECT jsonb_agg(jsonb_build_object('worker',a.worker_id,'name',p.name,
    'note',a.note,'status',a.status) ORDER BY a.applied_at,a.worker_id)
    FROM public.fixed_applications a JOIN public.profiles p ON p.user_id=a.worker_id
    WHERE a.task_id=t.id AND auth.uid() IN (t.client_id,a.worker_id)),'[]'))),'{}')
 FROM public.fixed_hiring h JOIN public.tasks t ON t.id=h.task_id
 LEFT JOIN public.fixed_applications mine ON mine.task_id=t.id AND mine.worker_id=auth.uid()
 WHERE t.client_id=auth.uid() OR (mine.worker_id IS NOT NULL AND (
    t.status IN ('open','agreement_pending') OR mine.status IN ('declined','not selected')))
$$;

-- Protect every legacy entry point, including internal direct lock helpers.
CREATE FUNCTION public.guard_fixed_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_TABLE_NAME='tasks' THEN
   IF NOT EXISTS(SELECT FROM public.fixed_hiring WHERE task_id=NEW.id) THEN RETURN NEW; END IF;
   -- A declined agreement or a released lock returns to client selection.
   IF NEW.status='open' AND OLD.status<>'open' THEN
     UPDATE public.fixed_applications SET status='declined' WHERE task_id=NEW.id AND status='selected';
   END IF;
   IF ((NEW.status='locked' AND OLD.status IN ('open','agreement_pending')) OR
       (NEW.locked_by IS NOT NULL AND NEW.locked_by IS DISTINCT FROM OLD.locked_by)) AND NOT EXISTS(
      SELECT FROM public.fixed_applications a JOIN public.task_agreements g USING(task_id,worker_id)
      WHERE a.task_id=NEW.id AND a.worker_id=NEW.locked_by AND a.status='selected' AND g.status='accepted'
        AND g.client_agreed_at IS NOT NULL AND g.worker_agreed_at IS NOT NULL
   ) THEN RAISE EXCEPTION 'Client selection and agreement required'; END IF;
   IF NEW.status='agreement_pending' AND NOT EXISTS(SELECT FROM public.fixed_applications WHERE task_id=NEW.id AND status='selected')
     THEN RAISE EXCEPTION 'Client selection required'; END IF;
 ELSIF EXISTS(SELECT FROM public.fixed_hiring WHERE task_id=NEW.task_id) THEN
   IF TG_TABLE_NAME='task_negotiations' THEN RAISE EXCEPTION 'Apply at the posted price'; END IF;
   IF NOT EXISTS(SELECT FROM public.fixed_applications WHERE task_id=NEW.task_id AND worker_id=NEW.worker_id AND status='selected')
     THEN RAISE EXCEPTION 'Client selection required'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_fixed_lock BEFORE UPDATE OF locked_by,status ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.guard_fixed_assignment();
CREATE TRIGGER guard_fixed_agreement BEFORE INSERT ON public.task_agreements FOR EACH ROW EXECUTE FUNCTION public.guard_fixed_assignment();
CREATE TRIGGER guard_fixed_interest BEFORE INSERT ON public.task_negotiations FOR EACH ROW EXECUTE FUNCTION public.guard_fixed_assignment();

CREATE FUNCTION public.fixed_decision(_task uuid,_worker uuid,_action text,_price numeric,
 _note text DEFAULT NULL,_call_completed boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); t public.tasks; h public.fixed_hiring; a public.fixed_applications; g public.task_agreements;
BEGIN
 -- Serialize application, decline, shortlist and hire on the same row as the agreement RPC.
 SELECT * INTO t FROM public.tasks WHERE id=_task FOR UPDATE;
 SELECT * INTO h FROM public.fixed_hiring WHERE task_id=_task;
 IF h.id IS NULL OR t.client_id IS NULL OR u IS NULL OR _worker IS NULL OR _worker=t.client_id OR
    _action IS NULL OR _action NOT IN ('apply','shortlist','decline','hire') OR
    EXISTS(SELECT FROM public.profiles WHERE user_id=u AND (access_revoked OR banned_at IS NOT NULL))
 THEN RAISE EXCEPTION 'Invalid application'; END IF;
 IF _action='apply' THEN
   IF u<>_worker THEN RAISE EXCEPTION 'Apply for yourself'; END IF;
 ELSIF u<>t.client_id OR NOT EXISTS(SELECT FROM public.user_roles WHERE user_id=u AND role='client') THEN
   RAISE EXCEPTION 'Only the project owner can decide';
 END IF;
 IF h.price IS DISTINCT FROM _price OR t.price IS DISTINCT FROM h.price OR t.approved_price IS DISTINCT FROM h.price
    OR t.pricing_type<>'fixed' OR t.paid_at IS NULL OR t.payment_reference IS NULL
    OR (h.post_id IS NOT NULL AND NOT EXISTS(SELECT FROM public.pending_task_posts p WHERE p.id=h.post_id AND p.status='paid'
      AND p.task_id=t.id AND p.price=h.price AND p.client_id=t.client_id AND p.payment_reference=t.payment_reference))
 THEN RAISE EXCEPTION 'Confirmed funding at the posted price required'; END IF;
 SELECT * INTO a FROM public.fixed_applications WHERE task_id=_task AND worker_id=_worker;
 IF (_action='hire' AND a.status='selected') OR (_action='apply' AND a.worker_id IS NOT NULL)
   OR (_action='decline' AND a.status='declined') OR (_action='shortlist' AND a.status='shortlisted') THEN RETURN; END IF;
 IF t.status<>'open' OR t.locked_by IS NOT NULL OR t.taken_down_at IS NOT NULL OR t.deadline<=now()
   OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)<=now()
 THEN RAISE EXCEPTION 'Project unavailable'; END IF;
 IF _action<>'decline' AND (NOT EXISTS(SELECT FROM public.user_roles r JOIN public.profiles p USING(user_id)
    WHERE r.user_id=_worker AND r.role='worker' AND NOT p.access_revoked AND p.banned_at IS NULL)
    OR public.worker_payout_verified(_worker) IS NOT TRUE) THEN RAISE EXCEPTION 'Eligible verified worker required'; END IF;
 IF _action='apply' THEN
   IF length(btrim(_note))>500 THEN RAISE EXCEPTION 'Use at most 500 characters'; END IF;
   INSERT INTO public.fixed_applications(task_id,worker_id,note) VALUES(_task,u,nullif(btrim(_note),''));
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
   VALUES(t.client_id,t.id,'worker_interested',t.title,'New application at your posted price. Review Applicants in My Tasks.')
   ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL,cleared_at=NULL,created_at=now(),body=excluded.body;
   RETURN;
 END IF;
 IF a.worker_id IS NULL OR a.status NOT IN ('applied','shortlisted') THEN RAISE EXCEPTION 'Active application required'; END IF;
 IF _action='hire' THEN
   IF h.booking_url IS NOT NULL AND (a.status<>'shortlisted' OR _call_completed IS NOT TRUE)
     THEN RAISE EXCEPTION 'Shortlist and confirm the completed call before hiring'; END IF;
   UPDATE public.fixed_applications SET status='selected',selected_by=u,selected_at=now(),
     call_confirmed_at=CASE WHEN h.booking_url IS NOT NULL THEN now() END WHERE task_id=_task AND worker_id=_worker;
   WITH others AS (
     UPDATE public.fixed_applications SET status='not selected' WHERE task_id=_task AND status IN ('applied','shortlisted') RETURNING worker_id
   )
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
   SELECT worker_id,t.id,'not_a_fit',t.title,'Another worker was selected.' FROM others
   ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL,cleared_at=NULL,created_at=now(),body=excluded.body;
   g:=public.create_task_agreement_internal(t.id,_worker,'standard');
   IF g.id IS NULL THEN RAISE EXCEPTION 'Agreement could not be created'; END IF;
 ELSE
   UPDATE public.fixed_applications SET status=CASE WHEN _action='decline' THEN 'declined' ELSE 'shortlisted' END
    WHERE task_id=_task AND worker_id=_worker;
   INSERT INTO public.worker_notifications(worker_id,task_id,kind,title,body)
   VALUES(_worker,t.id,CASE WHEN _action='decline' THEN 'not_a_fit' ELSE 'premium_match' END,t.title,
     CASE WHEN _action='decline' THEN 'Application declined.' WHEN h.booking_url IS NULL THEN 'You were shortlisted.'
       ELSE 'You were shortlisted. Book a call in My Tasks.' END)
   ON CONFLICT(worker_id,task_id,kind) DO UPDATE SET read_at=NULL,cleared_at=NULL,created_at=now(),body=excluded.body;
 END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.fixed_board(uuid[]),public.my_fixed_projects(),public.configure_fixed_call(uuid,boolean,text),
 public.fixed_decision(uuid,uuid,text,numeric,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fixed_board(uuid[]),public.my_fixed_projects(),public.configure_fixed_call(uuid,boolean,text),
 public.fixed_decision(uuid,uuid,text,numeric,text,boolean) TO authenticated;
