-- The owner-account guard blocked the wallet credit when a client approved work the owner did as a worker.
-- Earnings (wallet_balance) and ratings (rating_avg) are written only by server functions, so they pass; every other change by someone else is still refused.
CREATE OR REPLACE FUNCTION public.protect_owner_profile()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$ BEGIN
 IF OLD.user_id=(SELECT user_id FROM public.platform_owner WHERE singleton) THEN
 IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id) THEN RAISE EXCEPTION 'Primary owner account cannot be removed'; END IF;
 IF (select auth.uid()) IS NOT NULL AND (select auth.uid()) IS DISTINCT FROM OLD.user_id
    AND (to_jsonb(NEW) - 'rating_avg' - 'wallet_balance') IS DISTINCT FROM (to_jsonb(OLD) - 'rating_avg' - 'wallet_balance') THEN RAISE EXCEPTION 'Only the primary owner can change their account'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $function$;