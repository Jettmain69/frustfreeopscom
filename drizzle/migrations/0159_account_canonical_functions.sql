-- Canonical definitions copied from the verified connected database.
-- These replace text-patching migrations so security cannot silently depend on whitespace or prior hotfixes.

CREATE OR REPLACE FUNCTION public.account_settings(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  uid uuid := (SELECT auth.uid());
  sid uuid := nullif((SELECT auth.jwt())->>'session_id','')::uuid;
  p public.profiles;
  a public.account_addresses;
  otp public.account_otps;
  v text; v2 text; n integer; target uuid; k text;
  headers jsonb; cats jsonb := '{}'::jsonb; obligations jsonb; blocking jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF payload IS NULL OR jsonb_typeof(payload) <> 'object' THEN payload := '{}'::jsonb; END IF;
  SELECT * INTO p FROM public.profiles WHERE user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account setup is incomplete'; END IF;
  IF p.access_revoked THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;

  IF p.deactivated_at IS NOT NULL AND action NOT IN ('get','reactivate','export','record_login') THEN RAISE EXCEPTION 'Reactivate your account before changing it.'; END IF;
  IF action = 'reactivate' AND EXISTS(SELECT 1 FROM public.account_deletion_requests WHERE user_id=uid AND status IN ('approved','completed')) THEN RAISE EXCEPTION 'Your account deletion was approved. Contact Customer Support.'; END IF;
  IF action = 'get' THEN
    RETURN public.account_settings_view(uid);

  ELSIF action = 'save_name' THEN
    v := btrim(coalesce(payload->>'first_name','')); v2 := btrim(coalesce(payload->>'last_name',''));
    IF length(v) NOT BETWEEN 1 AND 60 OR length(v2) NOT BETWEEN 1 AND 60 OR v !~ '[[:alpha:]]' OR v2 !~ '[[:alpha:]]' THEN
      RAISE EXCEPTION 'Enter your first name and last name (up to 60 characters each).';
    END IF;
    UPDATE public.profiles SET first_name = v, last_name = v2, name = v || ' ' || v2 WHERE user_id = uid;

  ELSIF action = 'sync_contact' THEN
    -- The sign-in record is the source of truth: the profile copies it only after verification succeeded there.
    UPDATE public.profiles pr SET email = u.email,
      phone = CASE WHEN u.phone_confirmed_at IS NOT NULL AND coalesce(u.phone,'') <> '' THEN '+' || u.phone ELSE pr.phone END,
      phone_verified_at = CASE WHEN coalesce(u.phone,'') <> '' THEN u.phone_confirmed_at ELSE pr.phone_verified_at END
    FROM auth.users u WHERE u.id = uid AND pr.user_id = uid;

  ELSIF action = 'save_address' THEN
    IF coalesce(payload->>'kind','') NOT IN ('residential','business') THEN RAISE EXCEPTION 'Choose residential or business.'; END IF;
    IF length(btrim(coalesce(payload->>'line1',''))) NOT BETWEEN 1 AND 200 OR length(btrim(coalesce(payload->>'city',''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Enter the address line and the city.'; END IF;
    IF upper(coalesce(payload->>'country','')) !~ '^[A-Z]{2}$' THEN RAISE EXCEPTION 'Choose a country.'; END IF;
    IF length(coalesce(payload->>'line2','')) > 200 OR length(coalesce(payload->>'region','')) > 100 OR length(coalesce(payload->>'postal_code','')) > 20
       OR length(coalesce(payload->>'label','')) > 60 OR length(coalesce(payload->>'recipient','')) > 120 THEN RAISE EXCEPTION 'One of the address fields is too long.'; END IF;
    IF nullif(payload->>'id','') IS NULL THEN
      SELECT count(*) INTO n FROM public.account_addresses WHERE user_id = uid;
      IF n >= 10 THEN RAISE EXCEPTION 'You can save up to 10 addresses. Delete one first.'; END IF;
      IF coalesce((payload->>'is_primary')::boolean, false) OR n = 0 THEN UPDATE public.account_addresses SET is_primary = false WHERE user_id = uid AND is_primary; END IF;
      INSERT INTO public.account_addresses (user_id, kind, label, recipient, line1, line2, city, region, postal_code, country, is_primary)
      VALUES (uid, payload->>'kind', nullif(btrim(payload->>'label'),''), nullif(btrim(payload->>'recipient'),''), btrim(payload->>'line1'), nullif(btrim(payload->>'line2'),''),
        btrim(payload->>'city'), nullif(btrim(payload->>'region'),''), nullif(btrim(payload->>'postal_code'),''), upper(payload->>'country'), coalesce((payload->>'is_primary')::boolean, false) OR n = 0);
    ELSE
      SELECT * INTO a FROM public.account_addresses WHERE id = (payload->>'id')::uuid AND user_id = uid FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Address not found.'; END IF;
      IF coalesce((payload->>'is_primary')::boolean, false) AND NOT a.is_primary THEN UPDATE public.account_addresses SET is_primary = false WHERE user_id = uid AND is_primary; END IF;
      UPDATE public.account_addresses SET kind = payload->>'kind', label = nullif(btrim(payload->>'label'),''), recipient = nullif(btrim(payload->>'recipient'),''), line1 = btrim(payload->>'line1'),
        line2 = nullif(btrim(payload->>'line2'),''), city = btrim(payload->>'city'), region = nullif(btrim(payload->>'region'),''), postal_code = nullif(btrim(payload->>'postal_code'),''),
        country = upper(payload->>'country'), is_primary = a.is_primary OR coalesce((payload->>'is_primary')::boolean, false), updated_at = now() WHERE id = a.id;
    END IF;

  ELSIF action = 'set_primary_address' THEN
    SELECT * INTO a FROM public.account_addresses WHERE id = (payload->>'id')::uuid AND user_id = uid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Address not found.'; END IF;
    UPDATE public.account_addresses SET is_primary = false WHERE user_id = uid AND is_primary AND id <> a.id;
    UPDATE public.account_addresses SET is_primary = true, updated_at = now() WHERE id = a.id;

  ELSIF action = 'delete_address' THEN
    DELETE FROM public.account_addresses WHERE id = (payload->>'id')::uuid AND user_id = uid RETURNING * INTO a;
    IF a.id IS NULL THEN RAISE EXCEPTION 'Address not found.'; END IF;
    IF a.is_primary THEN
      UPDATE public.account_addresses SET is_primary = true WHERE id = (SELECT id FROM public.account_addresses WHERE user_id = uid ORDER BY created_at LIMIT 1);
    END IF;
    IF p.billing_details->>'billing_address_id' = a.id::text THEN UPDATE public.profiles SET billing_details = billing_details - 'billing_address_id' WHERE user_id = uid; END IF;

  ELSIF action = 'save_privacy' THEN
    IF coalesce(payload->>'profile_visibility','') NOT IN ('public','restricted') THEN RAISE EXCEPTION 'Choose Public or Restricted.'; END IF;
    FOREACH k IN ARRAY ARRAY['show_online_status','show_work_history','usage_analytics'] LOOP
      IF jsonb_typeof(payload->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'A privacy choice is missing.'; END IF;
    END LOOP;
    UPDATE public.profiles SET profile_visibility = payload->>'profile_visibility', show_online_status = (payload->>'show_online_status')::boolean,
      privacy_preferences = jsonb_build_object('show_work_history', payload->'show_work_history', 'usage_analytics', payload->'usage_analytics') WHERE user_id = uid;

  ELSIF action = 'block' THEN
    BEGIN target := (payload->>'user_id')::uuid; EXCEPTION WHEN OTHERS THEN target := NULL; END;
    IF target IS NULL OR target = uid OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = target) THEN RAISE EXCEPTION 'This account cannot be blocked.'; END IF;
    IF EXISTS (SELECT 1 FROM public.user_team_roles WHERE user_id = target) THEN RAISE EXCEPTION 'The FrustFreeOps team cannot be blocked.'; END IF;
    INSERT INTO public.blocked_accounts (blocker_id, blocked_id) VALUES (uid, target) ON CONFLICT DO NOTHING;
    DELETE FROM public.favorite_workers WHERE client_id = uid AND worker_id = target;

  ELSIF action = 'unblock' THEN
    DELETE FROM public.blocked_accounts WHERE blocker_id = uid AND blocked_id = (payload->>'user_id')::uuid;

  ELSIF action = 'save_notifications' THEN
    FOREACH k IN ARRAY ARRAY['email','in_app','push'] LOOP
      IF jsonb_typeof(payload->'channels'->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'A delivery channel choice is missing.'; END IF;
    END LOOP;
    FOREACH k IN ARRAY public.notification_category_keys() LOOP
      IF jsonb_typeof(payload->'categories'->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'A notification choice is missing.'; END IF;
      cats := cats || jsonb_build_object(k, payload->'categories'->k);
    END LOOP;
    UPDATE public.profiles SET notification_preferences = jsonb_build_object(
      'channels', jsonb_build_object('email', payload->'channels'->'email', 'in_app', payload->'channels'->'in_app', 'push', payload->'channels'->'push'),
      'categories', cats) WHERE user_id = uid;

  ELSIF action = 'save_billing' THEN
    IF length(coalesce(payload->>'billing_name','')) > 120 OR length(coalesce(payload->>'company_name','')) > 120 THEN RAISE EXCEPTION 'Keep names under 120 characters.'; END IF;
    IF coalesce(payload->>'tax_id_type','') NOT IN ('','vat','gst','ein','other') THEN RAISE EXCEPTION 'Choose a valid tax registration type.'; END IF;
    IF coalesce(payload->>'tax_id','') <> '' AND (payload->>'tax_id') !~ '^[A-Za-z0-9 ./-]{4,40}$' THEN RAISE EXCEPTION 'Enter a tax registration number of 4 to 40 letters and digits.'; END IF;
    IF (coalesce(payload->>'tax_id','') = '') <> (coalesce(payload->>'tax_id_type','') = '') THEN RAISE EXCEPTION 'Enter both the tax registration type and number, or leave both empty.'; END IF;
    IF nullif(payload->>'billing_address_id','') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.account_addresses WHERE id = (payload->>'billing_address_id')::uuid AND user_id = uid) THEN RAISE EXCEPTION 'Choose one of your saved addresses.'; END IF;
    UPDATE public.profiles SET billing_details = jsonb_strip_nulls(jsonb_build_object('billing_name', nullif(btrim(payload->>'billing_name'),''), 'company_name', nullif(btrim(payload->>'company_name'),''),
      'tax_id_type', nullif(payload->>'tax_id_type',''), 'tax_id', nullif(btrim(payload->>'tax_id'),''), 'billing_address_id', nullif(payload->>'billing_address_id',''))) WHERE user_id = uid;

  ELSIF action = 'remove_payment_method' THEN
    PERFORM public.check_payment_method_removal();
    IF EXISTS (SELECT 1 FROM public.tasks t WHERE t.client_id = uid AND t.pricing_type = 'hourly' AND (t.status::text IN ('open','locked','submitted','agreement_pending') OR (t.hours_approved_at IS NOT NULL AND t.hourly_charge_status IS DISTINCT FROM 'paid' AND t.status::text NOT IN ('cancelled','taken_down','declined')))) THEN
      RAISE EXCEPTION 'Your saved card is still needed for an hourly project. Finish or cancel that project first.';
    END IF;
    DELETE FROM public.client_payment_methods WHERE user_id = uid;
    UPDATE public.profiles SET payment_method_on_file = false WHERE user_id = uid;

  ELSIF action = 'deactivate' THEN
    IF p.deactivated_at IS NOT NULL THEN RETURN public.account_settings_view(uid); END IF;
    obligations := public.account_obligations(uid);
    SELECT jsonb_agg(x) INTO blocking FROM jsonb_array_elements(obligations) x WHERE (x->>'blocks_deactivation')::boolean;
    IF blocking IS NOT NULL THEN RAISE EXCEPTION 'You cannot deactivate yet. %', (blocking->0->>'message') || ' ' || (blocking->0->>'action'); END IF;
    UPDATE public.profiles SET deactivated_at = now() WHERE user_id = uid;
    UPDATE public.recurring_task_schedules SET status = 'paused', updated_at = now() WHERE client_id = uid AND status = 'active';

  ELSIF action = 'reactivate' THEN
    UPDATE public.profiles SET deactivated_at = NULL WHERE user_id = uid;

  ELSIF action = 'verify_code' THEN
    IF coalesce(payload->>'purpose','') <> 'delete_account' THEN RAISE EXCEPTION 'Unknown verification.'; END IF;
    SELECT * INTO otp FROM public.account_otps WHERE user_id = uid AND purpose = payload->>'purpose' AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND OR otp.expires_at < now() THEN RETURN jsonb_build_object('verified', false, 'expired', true, 'message', 'This code has expired. Request a new one.'); END IF;
    IF otp.verified_at IS NOT NULL THEN RETURN jsonb_build_object('verified', true); END IF;
    IF otp.attempts >= 5 THEN RETURN jsonb_build_object('verified', false, 'expired', true, 'message', 'Too many incorrect attempts. Request a new code.'); END IF;
    IF coalesce(payload->>'code','') !~ '^[0-9]{6}$' OR encode(sha256(convert_to((payload->>'code') || uid::text, 'UTF8')), 'hex') <> otp.code_hash THEN
      UPDATE public.account_otps SET attempts = attempts + 1 WHERE id = otp.id;
      RETURN jsonb_build_object('verified', false, 'expired', otp.attempts + 1 >= 5, 'message', CASE WHEN otp.attempts + 1 >= 5 THEN 'Too many incorrect attempts. Request a new code.' ELSE format('That code is not correct. %s attempt(s) left.', 4 - otp.attempts) END);
    END IF;
    UPDATE public.account_otps SET verified_at = now() WHERE id = otp.id;
    RETURN jsonb_build_object('verified', true);

  ELSIF action = 'request_deletion' THEN
    IF EXISTS (SELECT 1 FROM public.account_deletion_requests WHERE user_id = uid AND status IN ('pending','approved')) THEN RAISE EXCEPTION 'You already have a deletion request with our team.'; END IF;
    IF length(coalesce(payload->>'reason','')) > 1000 THEN RAISE EXCEPTION 'Keep the reason under 1,000 characters.'; END IF;
    SELECT * INTO otp FROM public.account_otps WHERE user_id = uid AND purpose = 'delete_account' AND consumed_at IS NULL AND verified_at > now() - interval '15 minutes' ORDER BY verified_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Confirm the code we emailed you first. Codes are valid for 15 minutes after they are confirmed.'; END IF;
    obligations := public.account_obligations(uid);
    IF jsonb_array_length(obligations) > 0 THEN RAISE EXCEPTION 'Deletion is blocked. %', (obligations->0->>'message') || ' ' || (obligations->0->>'action'); END IF;
    INSERT INTO public.account_deletion_requests (user_id, reason, verified_at) VALUES (uid, nullif(btrim(payload->>'reason'),''), otp.verified_at);
    UPDATE public.account_otps SET consumed_at = now() WHERE id = otp.id;

  ELSIF action = 'cancel_deletion' THEN
    UPDATE public.account_deletion_requests SET status = 'cancelled', reviewed_at = now() WHERE user_id = uid AND status = 'pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'There is no pending deletion request to cancel.'; END IF;

  ELSIF action = 'record_login' THEN
    -- Real sessions only: the time and device come from the sign-in record, the country only from the network edge when it reports one.
    BEGIN headers := nullif(current_setting('request.headers', true), '')::jsonb; EXCEPTION WHEN OTHERS THEN headers := NULL; END;
    v := upper(coalesce(headers->>'cf-ipcountry', ''));
    IF v !~ '^[A-Z]{2}$' OR v IN ('XX','T1') THEN v := NULL; END IF;
    INSERT INTO public.login_activity (user_id, session_id, signed_in_at, user_agent, country)
    SELECT uid, s.id, s.created_at, left(s.user_agent, 400), CASE WHEN s.id = sid THEN v END
    FROM auth.sessions s WHERE s.user_id = uid AND (s.id = sid OR s.not_after IS NULL OR s.not_after > now())
    ON CONFLICT (user_id, session_id) DO NOTHING;
    RETURN jsonb_build_object('recorded', true);

  ELSIF action = 'export' THEN
    RETURN public.account_export(uid);

  ELSE
    RAISE EXCEPTION 'Unknown settings action';
  END IF;
  RETURN public.account_settings_view(uid);
END $function$;

CREATE OR REPLACE FUNCTION public.open_task_board(_fast boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE uid uuid:=(select auth.uid()); is_worker boolean; BEGIN IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; is_worker:=public.active_role(uid)='worker'; RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,'client_name',CASE WHEN p.profile_visibility='public' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN coalesce(nullif(btrim(p.name),''),'Client') ELSE 'Client' END,'client_avatar_url',CASE WHEN p.profile_visibility='public' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN p.avatar_url END,'client_last_seen_at',CASE WHEN p.show_online_status THEN p.last_seen_at END,'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,'urgent',public.task_is_urgent(t.urgent,t.deadline,t.created_at),'has_plan',EXISTS(SELECT 1 FROM public.project_blueprints b WHERE b.task_id=t.id AND b.status IN ('proposed','agreed')),'recurring',(SELECT jsonb_build_object('frequency',s.frequency,'interval_days',s.interval_days) FROM public.client_task_drafts d JOIN public.recurring_task_schedules s ON s.id=d.schedule_id WHERE d.task_id=t.id LIMIT 1),'awaiting_decision',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='active'),'declined',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='declined')) ORDER BY t.created_at DESC,t.id) FROM public.tasks t LEFT JOIN public.profiles p ON p.user_id=t.client_id WHERE t.status='open' AND public.recurring_task_discoverable(t.id) AND (t.pricing_type='hourly' OR t.paid_at IS NOT NULL) AND (t.preferred_worker_id IS NULL OR t.preferred_worker_id=uid OR t.client_id=uid) AND (t.deadline IS NULL OR t.deadline>now()) AND (public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)>now()) AND (NOT is_worker OR t.client_id<>uid) AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id) AND NOT public.is_blocked_between(uid,t.client_id) AND public.task_is_urgent(t.urgent,t.deadline,t.created_at)=coalesce(_fast,false)),'[]'::jsonb); END $function$;

CREATE OR REPLACE FUNCTION public.connecting_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid()); r public.app_role; me_country text; me_state text; tasks jsonb := '[]'::jsonb; my_tasks jsonb := '[]'::jsonb; countries jsonb; conns jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.feature_enabled('connecting_enabled') THEN RAISE EXCEPTION 'Connecting is switched off'; END IF;
  r := public.active_role(uid);
  SELECT upper(nullif(btrim(p.country), '')), nullif(btrim(p.state),'') INTO me_country, me_state FROM public.profiles p WHERE p.user_id = uid;

  IF r = 'worker' THEN
    -- Same eligibility as open_task_board (Home and Dashtask together), plus the client's country.
    SELECT coalesce(jsonb_agg(x.j ORDER BY x.created_at DESC, x.id), '[]'::jsonb) INTO tasks FROM (
      SELECT t.created_at, t.id, jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'category',t.category,'tags',t.tags,
        'price',coalesce(t.approved_price,t.price),'deadline',t.deadline,'created_at',t.created_at,
        'client_name',CASE WHEN p.profile_visibility='public' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN coalesce(nullif(btrim(p.name),''),'Client') ELSE 'Client' END,'country',upper(nullif(btrim(p.country),'')),'state',nullif(btrim(p.state),''),
        'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
        'has_plan',EXISTS(SELECT 1 FROM public.project_blueprints b WHERE b.task_id=t.id AND b.status IN ('proposed','agreed')),
        'awaiting_decision',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='active'),
        'declined',EXISTS(SELECT 1 FROM public.task_negotiations n WHERE n.task_id=t.id AND n.worker_id=uid AND n.status='declined')) AS j
      FROM public.tasks t LEFT JOIN public.profiles p ON p.user_id=t.client_id
      WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now())
        AND (public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)>now())
        AND t.client_id<>uid AND NOT public.is_blocked_between(uid,t.client_id) AND public.recurring_task_discoverable(t.id) AND (t.pricing_type='hourly' OR t.paid_at IS NOT NULL) AND (t.preferred_worker_id IS NULL OR t.preferred_worker_id=uid)
        AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)
      ORDER BY t.created_at DESC, t.id LIMIT 500) x;
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'category',t.category,'price',coalesce(t.approved_price,t.price),
      'deadline',t.deadline,'created_at',t.created_at,'is_funded',t.paid_at IS NOT NULL,'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
      'platform_fee',t.platform_fee,'country',me_country,'state',me_state,
      'interest_count',(SELECT count(*) FROM public.task_negotiations n WHERE n.task_id=t.id AND n.status='active')) ORDER BY t.created_at DESC, t.id), '[]'::jsonb)
    INTO my_tasks FROM public.tasks t WHERE t.client_id=uid AND t.status='open';
  END IF;

  -- Country totals. Member counts under 5 are withheld so no one can be singled out.
  SELECT coalesce(jsonb_agg(jsonb_build_object('code',c.code,'open_tasks',c.open_tasks,
      'workers',CASE WHEN c.workers>=5 THEN c.workers END,'clients',CASE WHEN c.clients>=5 THEN c.clients END)), '[]'::jsonb)
  INTO countries FROM (
    SELECT s.code, sum(s.open_tasks)::int AS open_tasks, sum(s.workers)::int AS workers, sum(s.clients)::int AS clients FROM (
      SELECT upper(btrim(p.country)) AS code, count(*) AS open_tasks, 0 AS workers, 0 AS clients
      FROM public.tasks t JOIN public.profiles p ON p.user_id=t.client_id
      WHERE t.status='open' AND (t.deadline IS NULL OR t.deadline>now()) AND nullif(btrim(p.country),'') IS NOT NULL
        AND (public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type,t.urgent,t.deadline,t.created_at)>now())
      GROUP BY 1
      UNION ALL
      SELECT upper(btrim(p.country)), 0, count(*) FILTER (WHERE ur.role='worker'), count(*) FILTER (WHERE ur.role='client')
      FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id
      WHERE nullif(btrim(p.country),'') IS NOT NULL AND NOT p.access_revoked AND p.deactivated_at IS NULL AND p.profile_visibility='public' GROUP BY 1) s
    GROUP BY s.code) c;

  -- The caller's own relationships only, in the role they are using.
  SELECT coalesce(jsonb_agg(x.j ORDER BY x.at DESC, x.id), '[]'::jsonb) INTO conns FROM (
    SELECT n.started_at AS at, n.id, jsonb_build_object('id',n.id,'kind','interest','state','interest','task_id',t.id,'title',t.title,'category',t.category,
      'price',coalesce(t.approved_price,t.price),'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,'deadline',t.deadline,
      'at',n.started_at,'review_due',NULL,'side',r,
      'other_id',CASE WHEN r='client' THEN n.worker_id END,
      'other_name',coalesce(nullif(btrim(o.name),''),CASE WHEN r='client' THEN 'Worker' ELSE 'Client' END),
      'other_country',upper(nullif(btrim(o.country),'')),'other_state',nullif(btrim(o.state),''),'client_state',CASE WHEN r='client' THEN me_state ELSE nullif(btrim(o.state),'') END,'worker_state',CASE WHEN r='worker' THEN me_state ELSE nullif(btrim(o.state),'') END,'client_country',CASE WHEN r='client' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END,
      'worker_country',CASE WHEN r='worker' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END) AS j
    FROM public.task_negotiations n JOIN public.tasks t ON t.id=n.task_id
      LEFT JOIN public.profiles o ON o.user_id = CASE WHEN r='client' THEN n.worker_id ELSE n.client_id END
    WHERE n.status='active' AND t.status='open' AND ((r='worker' AND n.worker_id=uid) OR (r='client' AND n.client_id=uid))
    UNION ALL
    SELECT q.at, q.id, q.j FROM (
      SELECT coalesce(e.created_at, s.submitted_at, t.locked_at, t.created_at) AS at, t.id, jsonb_build_object('id',t.id,'kind','task',
        'state',CASE WHEN t.status='agreement_pending' THEN 'agreement' WHEN t.status='submitted' THEN 'review' WHEN t.status='disputed' THEN 'dispute'
                     WHEN t.status='approved' OR (t.status='resolved' AND e.id IS NOT NULL) THEN 'completed' WHEN t.status='resolved' THEN 'resolved' WHEN t.revision_note IS NOT NULL THEN 'revision' ELSE 'active' END,
        'task_id',t.id,'title',t.title,'category',t.category,'price',coalesce(t.approved_price,t.price),'pricing_type',t.pricing_type,'hourly_rate',t.hourly_rate,'max_hours',t.max_hours,
        'deadline',t.deadline,'at',coalesce(e.created_at, s.submitted_at, t.locked_at, t.created_at),
        'review_due',CASE WHEN t.status='submitted' AND t.pricing_type IS DISTINCT FROM 'hourly' THEN s.submitted_at + public.review_window() END,
        'side',r,'other_id',CASE WHEN r='client' THEN w.wid END,
        'other_name',coalesce(nullif(btrim(o.name),''),CASE WHEN r='client' THEN 'Worker' ELSE 'Client' END),
        'other_country',upper(nullif(btrim(o.country),'')),'other_state',nullif(btrim(o.state),''),'client_state',CASE WHEN r='client' THEN me_state ELSE nullif(btrim(o.state),'') END,'worker_state',CASE WHEN r='worker' THEN me_state ELSE nullif(btrim(o.state),'') END,'client_country',CASE WHEN r='client' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END,
        'worker_country',CASE WHEN r='worker' THEN me_country ELSE upper(nullif(btrim(o.country),'')) END,
        'credited',e.id IS NOT NULL) AS j
      FROM public.tasks t
        CROSS JOIN LATERAL (SELECT coalesce(t.locked_by, (SELECT a.worker_id FROM public.task_agreements a WHERE a.task_id=t.id AND a.status='pending' ORDER BY a.created_at DESC LIMIT 1)) AS wid) w
        LEFT JOIN public.profiles o ON o.user_id = CASE WHEN r='client' THEN w.wid ELSE t.client_id END
        LEFT JOIN LATERAL (SELECT s1.submitted_at FROM public.submissions s1 WHERE s1.task_id=t.id ORDER BY s1.submitted_at DESC LIMIT 1) s ON true
        LEFT JOIN LATERAL (SELECT e1.id, e1.created_at FROM public.earnings_ledger e1 WHERE e1.task_id=t.id AND e1.worker_id=w.wid ORDER BY e1.created_at DESC LIMIT 1) e ON true
      WHERE t.status IN ('agreement_pending','locked','submitted','disputed','approved','resolved') AND w.wid IS NOT NULL
        AND ((r='worker' AND w.wid=uid) OR (r='client' AND t.client_id=uid))
      ORDER BY 1 DESC LIMIT 300) q
  ) x;

  RETURN jsonb_build_object('role',r,'country',me_country,'state',me_state,'tasks',tasks,'my_tasks',my_tasks,'countries',countries,'connections',conns);
END $function$;

CREATE OR REPLACE FUNCTION public.task_is_public(_task_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.feature_enabled('public_connecting_enabled') AND EXISTS (
    SELECT 1 FROM public.tasks t JOIN public.public_task_listings l ON l.task_id = t.id AND l.listed
      JOIN public.profiles p ON p.user_id = t.client_id
    WHERE p.deactivated_at IS NULL AND public.recurring_task_discoverable(t.id) AND t.id = _task_id AND t.status = 'open' AND t.taken_down_at IS NULL AND t.preferred_worker_id IS NULL
      AND (t.deadline IS NULL OR t.deadline > now())
      AND (public.task_post_expires_at(t.pricing_type, t.urgent, t.deadline, t.created_at) IS NULL OR public.task_post_expires_at(t.pricing_type, t.urgent, t.deadline, t.created_at) > now())
      AND NOT coalesce(p.access_revoked, false) AND p.banned_at IS NULL)
$function$;

CREATE OR REPLACE FUNCTION public.post_client_hourly_draft(_draft_id uuid, _configuration jsonb, _worker_id uuid DEFAULT NULL::uuid)
 RETURNS tasks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid:=public.require_client_tools(); d public.client_task_drafts; t public.tasks; c jsonb:=public.clean_task_configuration(_configuration); BEGIN
SELECT * INTO d FROM public.client_task_drafts WHERE id=_draft_id AND client_id=u FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Draft not found'; END IF;
IF d.task_id IS NOT NULL THEN SELECT * INTO t FROM public.tasks WHERE id=d.task_id; RETURN t; END IF; IF d.status<>'draft' THEN RAISE EXCEPTION 'Draft already in review'; END IF;
IF d.schedule_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.recurring_task_schedules s WHERE s.id=d.schedule_id AND s.status IN ('paused','cancelled')) THEN RAISE EXCEPTION 'Resume the schedule before publishing a posting.'; END IF;
 IF c->>'pricing_type'<>'hourly' THEN RAISE EXCEPTION 'Hourly draft required'; END IF;
t:=public.post_hourly_task(c->>'title',c->>'description',c->>'category',(c->>'hourly_rate')::numeric,(c->>'max_hours')::numeric,NULL,ARRAY(SELECT jsonb_array_elements_text(c->'tags')),true);
IF _worker_id IS NOT NULL THEN PERFORM public.set_task_preferred_worker(NULL,t.id,_worker_id); END IF;
UPDATE public.client_task_drafts SET configuration=c,task_id=t.id,status='published',read_at=now() WHERE id=d.id; RETURN t; END $function$;

CREATE OR REPLACE FUNCTION public.set_task_preferred_worker(_post_id uuid, _task_id uuid, _worker_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE u uuid:=public.require_client_tools(); BEGIN
 IF _worker_id IS NOT NULL AND (public.is_blocked_between((SELECT auth.uid()),_worker_id) OR EXISTS(SELECT 1 FROM public.profiles WHERE user_id=_worker_id AND deactivated_at IS NOT NULL)) THEN RAISE EXCEPTION 'This worker is not available for a new project.'; END IF;
IF _worker_id IS NULL OR _worker_id=u OR NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.user_id AND r.role='worker' WHERE p.user_id=_worker_id AND NOT p.access_revoked) THEN RAISE EXCEPTION 'Eligible worker not found'; END IF;
IF _post_id IS NOT NULL THEN UPDATE public.pending_task_posts SET preferred_worker_id=_worker_id WHERE id=_post_id AND client_id=u AND status='awaiting_payment'; IF NOT FOUND THEN RAISE EXCEPTION 'Editable task post not found'; END IF;
ELSIF _task_id IS NOT NULL THEN UPDATE public.tasks SET preferred_worker_id=_worker_id WHERE id=_task_id AND client_id=u AND status='open' AND locked_by IS NULL; IF NOT FOUND THEN RAISE EXCEPTION 'Open task not found'; END IF;
ELSE RAISE EXCEPTION 'Task required'; END IF; END $function$;

CREATE OR REPLACE FUNCTION public.worker_directory(_sort text DEFAULT 'rating'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ BEGIN IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; RETURN coalesce((SELECT jsonb_agg(w ORDER BY CASE WHEN _sort='completed' THEN w.completed_count END DESC NULLS LAST,w.rating_avg DESC,w.completed_count DESC,w.name) FROM (SELECT p.user_id,p.name,public.public_worker_rating(p.user_id) AS rating_avg,CASE WHEN p.show_online_status OR public.is_admin() THEN p.last_seen_at END AS last_seen_at,public.worker_payout_verified(p.user_id) AS verified,p.work_categories,p.skills,p.bio,p.portfolio_url,p.years_experience,(SELECT count(*) FROM public.tasks t WHERE t.locked_by=p.user_id AND t.status IN ('approved','resolved'))::int AS completed_count,(SELECT count(*) FROM public.ratings r WHERE r.ratee_id=p.user_id AND public.rating_is_visible(r.status,r.created_at))::int AS rating_count FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.user_id AND ur.role='worker' WHERE public.is_admin() OR public.profile_discoverable(p.user_id)) w),'[]'); END $function$;

CREATE OR REPLACE FUNCTION public.quote_center()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  -- Members without access to the Pro-only Quotations area get an empty list.
  IF NOT public.quote_access(uid) THEN RETURN '[]'::jsonb; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',q.id,'title',q.title,'category',q.category,'brief',q.brief,'goals',q.goals,'deliverables',q.deliverables,'requirements',q.requirements,
      'budget_band',q.budget_band,'start_date',q.start_date,'target_date',q.target_date,'reference_url',q.reference_url,'tags',q.tags,
      'featured',q.featured,'status',q.status,'created_at',q.created_at,
      'client_name',CASE WHEN p.profile_visibility='public' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN coalesce(nullif(btrim(p.name),''),'Client') ELSE 'Client' END,'client_avatar_url',CASE WHEN p.profile_visibility='public' OR p.user_id=uid OR public.is_admin() OR public.members_connected(uid,p.user_id) THEN p.avatar_url END,
      'mine',q.client_id=uid,
      'threads',coalesce((SELECT jsonb_agg(jsonb_build_object('worker_id',th.worker_id,'worker_name',coalesce(nullif(btrim(wp.name),''),'Worker'),'worker_avatar_url',wp.avatar_url,'last_message_at',th.last_at,'message_count',th.n,'latest_amount',th.amount,
          'offer_id',o.id,'offer_status',o.status,'offer_amount',o.amount,'offer_details',o.details,'offer_post_id',o.post_id,'offer_task_id',o.task_id) ORDER BY th.last_at DESC)
        FROM (SELECT m.worker_id, max(m.created_at) AS last_at, count(*)::int AS n,
                (SELECT m2.quoted_amount FROM public.quote_messages m2 WHERE m2.quote_request_id=q.id AND m2.worker_id=m.worker_id AND m2.quoted_amount IS NOT NULL ORDER BY m2.created_at DESC LIMIT 1) AS amount
              FROM public.quote_messages m WHERE m.quote_request_id=q.id AND (q.client_id=uid OR m.worker_id=uid) GROUP BY m.worker_id) th
        LEFT JOIN public.profiles wp ON wp.user_id=th.worker_id
        LEFT JOIN public.quote_offers o ON o.quote_request_id=q.id AND o.worker_id=th.worker_id),'[]'::jsonb))
      ORDER BY q.featured DESC, q.created_at DESC, q.id)
    FROM public.quote_requests q
    LEFT JOIN public.profiles p ON p.user_id=q.client_id
    WHERE q.client_id=uid
       OR (q.status='open' AND NOT coalesce(p.access_revoked,false) AND p.deactivated_at IS NULL AND NOT public.is_blocked_between(uid,q.client_id))
       OR EXISTS(SELECT 1 FROM public.quote_messages m WHERE m.quote_request_id=q.id AND m.worker_id=uid)), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.worker_task_feed()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := (select auth.uid());
BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role='worker') THEN RAISE EXCEPTION 'Workers only'; END IF;
 RETURN jsonb_build_object('tasks',coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC,t.id) FROM public.tasks t WHERE t.status='open' AND NOT public.is_blocked_between(uid,t.client_id) AND public.recurring_task_discoverable(t.id) AND (t.pricing_type='hourly' OR t.paid_at IS NOT NULL) AND (t.preferred_worker_id IS NULL OR t.preferred_worker_id=uid) AND t.client_id<>uid AND (t.deadline IS NULL OR t.deadline>now())
   AND NOT public.task_is_urgent(t.urgent,t.deadline,t.created_at)
   AND NOT EXISTS(SELECT 1 FROM public.hidden_tasks h WHERE h.worker_id=uid AND h.task_id=t.id)),'[]'::jsonb),
 'hidden_high_value_count',0,'config',public.plan_config());
END $function$;

NOTIFY pgrst,'reload schema';
