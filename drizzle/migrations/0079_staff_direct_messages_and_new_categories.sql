ALTER TABLE public.tasks DROP CONSTRAINT tasks_category_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_category_check CHECK (category = ANY (ARRAY['Data Entry','Social Media','Video Editing','Research','Design','Customer Support','Content','Other']));

CREATE TABLE public.direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.profiles(user_id),
  sender_id uuid NOT NULL,
  sender_name text NOT NULL,
  from_staff boolean NOT NULL,
  kind text NOT NULL DEFAULT 'message' CHECK (kind IN ('message','warning')),
  report_id uuid REFERENCES public.reports(id),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
COMMENT ON TABLE public.direct_messages IS 'One conversation per member with the staff team (member_id). Written only by send_direct_message; members can never message each other.';
CREATE INDEX direct_messages_member_idx ON public.direct_messages (member_id, created_at DESC);
CREATE INDEX direct_messages_report_idx ON public.direct_messages (report_id);
GRANT SELECT ON public.direct_messages TO authenticated;
GRANT ALL ON public.direct_messages TO service_role;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own team conversation, staff read all" ON public.direct_messages FOR SELECT TO authenticated
  USING (member_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

CREATE OR REPLACE FUNCTION public.send_direct_message(_member_id uuid, _body text, _kind text DEFAULT 'message', _report_id uuid DEFAULT NULL)
 RETURNS public.direct_messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); msg text := btrim(coalesce(_body,'')); k text := coalesce(_kind,'message'); who text; result public.direct_messages;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND access_revoked) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
  IF char_length(msg) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Enter a message up to 2000 characters'; END IF;
  SELECT coalesce(nullif(btrim(p.name),''),'Member') INTO who FROM public.profiles p WHERE p.user_id=uid;
  IF _member_id IS NOT NULL AND _member_id <> uid THEN
    -- Only the team can write into another member's conversation.
    IF NOT public.is_admin() THEN RAISE EXCEPTION 'You can only message the FrustFreeOps team'; END IF;
    IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=_member_id) THEN RAISE EXCEPTION 'Member not found'; END IF;
    IF k NOT IN ('message','warning') THEN RAISE EXCEPTION 'Choose message or warning'; END IF;
    IF _report_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.reports r WHERE r.id=_report_id AND _member_id IN (r.reporter_id, r.reported_user_id)) THEN
      RAISE EXCEPTION 'This member is not part of that report';
    END IF;
    INSERT INTO public.direct_messages(member_id,sender_id,sender_name,from_staff,kind,report_id,body)
    VALUES(_member_id,uid,coalesce(who,'FrustFreeOps team'),true,k,_report_id,msg) RETURNING * INTO result;
    IF k='warning' THEN
      INSERT INTO public.admin_activity_log(admin_id,action_type,target_type,target_id,details)
      VALUES(uid,'member_warning','profile',_member_id,jsonb_build_object('warning',msg,'report',(SELECT report_code FROM public.reports WHERE id=_report_id)));
    END IF;
  ELSE
    INSERT INTO public.direct_messages(member_id,sender_id,sender_name,from_staff,kind,body)
    VALUES(uid,uid,coalesce(who,'Member'),false,'message',msg) RETURNING * INTO result;
  END IF;
  RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.direct_thread(_member_id uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); target uuid := coalesce(_member_id, (SELECT auth.uid())); staff boolean;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  staff := target <> uid;
  IF staff AND NOT public.is_admin() THEN RAISE EXCEPTION 'You can only read your own conversation with the team'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=target) THEN RAISE EXCEPTION 'Member not found'; END IF;
  RETURN jsonb_build_object(
    'member', (SELECT jsonb_build_object('user_id',p.user_id,'name',p.name,'email',CASE WHEN staff THEN p.email END,'role',public.active_role(p.user_id)) FROM public.profiles p WHERE p.user_id=target),
    'messages', coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'sender_name',m.sender_name,'from_staff',m.from_staff,'kind',m.kind,'body',m.body,'created_at',m.created_at,'read_at',m.read_at,
        'report_code',(SELECT r.report_code FROM public.reports r WHERE r.id=m.report_id)) ORDER BY m.created_at, m.id)
      FROM public.direct_messages m WHERE m.member_id=target), '[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.mark_direct_messages_read(_member_id uuid DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); target uuid := coalesce(_member_id, (SELECT auth.uid()));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF target = uid THEN
    UPDATE public.direct_messages SET read_at=now() WHERE member_id=uid AND from_staff AND read_at IS NULL;
  ELSIF public.is_admin() THEN
    UPDATE public.direct_messages SET read_at=now() WHERE member_id=target AND NOT from_staff AND read_at IS NULL;
  ELSE RAISE EXCEPTION 'You can only read your own conversation with the team';
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.direct_message_unread()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT count(*)::integer FROM public.direct_messages m
   WHERE m.read_at IS NULL AND (SELECT auth.uid()) IS NOT NULL
     AND ((m.member_id=(SELECT auth.uid()) AND m.from_staff) OR (m.member_id<>(SELECT auth.uid()) AND NOT m.from_staff AND (SELECT public.is_admin())));
$function$;

CREATE OR REPLACE FUNCTION public.admin_direct_threads()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.last_at DESC) FROM (
    SELECT DISTINCT ON (m.member_id) m.member_id, p.name, p.email, public.active_role(m.member_id) AS role,
      m.body AS last_body, m.kind AS last_kind, m.from_staff AS last_from_staff, m.created_at AS last_at,
      (SELECT count(*) FROM public.direct_messages u WHERE u.member_id=m.member_id AND NOT u.from_staff AND u.read_at IS NULL) AS unread
    FROM public.direct_messages m JOIN public.profiles p ON p.user_id=m.member_id
    WHERE m.member_id <> (SELECT auth.uid())
    ORDER BY m.member_id, m.created_at DESC, m.id) x), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_report_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'report_code',r.report_code,'reason',r.reason,'description',r.description,'status',r.status,'created_at',r.created_at,'task_id',r.task_id,'task_title',t.title,
    'reporter_id',r.reporter_id,'reporter_name',a.name,'reporter_email',a.email,'reported_name',b.name,'reported_email',b.email,'reported_user_id',r.reported_user_id,'reported_access_revoked',coalesce(b.access_revoked,false),
    'reporter_messaged',EXISTS(SELECT 1 FROM public.direct_messages m WHERE m.report_id=r.id AND m.member_id=r.reporter_id),
    'reported_messaged',EXISTS(SELECT 1 FROM public.direct_messages m WHERE m.report_id=r.id AND m.member_id=r.reported_user_id)) ORDER BY r.created_at DESC)
    FROM public.reports r LEFT JOIN public.profiles a ON a.user_id=r.reporter_id LEFT JOIN public.profiles b ON b.user_id=r.reported_user_id LEFT JOIN public.tasks t ON t.id=r.task_id), '[]'::jsonb);
END $function$;

REVOKE EXECUTE ON FUNCTION public.send_direct_message(uuid,text,text,uuid), public.direct_thread(uuid), public.mark_direct_messages_read(uuid), public.direct_message_unread(), public.admin_direct_threads() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_direct_message(uuid,text,text,uuid), public.direct_thread(uuid), public.mark_direct_messages_read(uuid), public.direct_message_unread(), public.admin_direct_threads() TO authenticated, service_role;