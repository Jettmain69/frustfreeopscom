CREATE OR REPLACE FUNCTION public.require_client_kyc() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND identity_verification_status='verified') THEN RAISE EXCEPTION 'Complete identity verification before posting a task'; END IF;
 IF TG_OP='INSERT' AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=NEW.client_id AND nullif(btrim(business_name),'') IS NOT NULL AND nullif(btrim(typical_needs),'') IS NOT NULL) THEN RAISE EXCEPTION 'Complete profile setup before posting a task'; END IF;
 RETURN NEW;
END $function$;