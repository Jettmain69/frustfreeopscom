-- A rating given to the primary owner refreshes profiles.rating_avg through refresh_profile_rating_avg();
-- the owner guard refused that update, so the whole rating insert rolled back. Let a change of rating_avg alone through.
CREATE OR REPLACE FUNCTION public.protect_owner_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ BEGIN
IF OLD.user_id=(SELECT user_id FROM public.platform_owner WHERE singleton) THEN
IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id) THEN RAISE EXCEPTION 'Primary owner account cannot be removed'; END IF;
IF (select auth.uid()) IS NOT NULL AND (select auth.uid()) IS DISTINCT FROM OLD.user_id
   AND (to_jsonb(NEW) - 'rating_avg') IS DISTINCT FROM (to_jsonb(OLD) - 'rating_avg') THEN RAISE EXCEPTION 'Only the primary owner can change their account'; END IF;
END IF;
IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $function$;