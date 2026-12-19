ALTER TABLE public.profiles ADD COLUMN state text, ADD COLUMN city text;
COMMENT ON COLUMN public.profiles.state IS 'Private member-provided state; not exposed in public marketplace or Connecting views';
COMMENT ON COLUMN public.profiles.city IS 'Private member-provided city; not exposed in public marketplace or Connecting views';
CREATE OR REPLACE FUNCTION public.create_account_profile_and_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
 selected_role public.app_role;
 selected_name text;
 selected_country text;
 categories text[] := '{}';
 skill_tags text[] := '{}';
BEGIN
 IF NEW.raw_user_meta_data -> 'agreed_to_terms' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'You must agree to the Terms of Service and Privacy Policy to create an account'; END IF;
 selected_name := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'name', '')), '');
 IF selected_name IS NULL THEN RAISE EXCEPTION 'A name is required to create an account'; END IF;
 IF NULLIF(BTRIM(COALESCE(NEW.email, '')), '') IS NULL THEN RAISE EXCEPTION 'An email address is required to create an account'; END IF;
 selected_role := NULLIF(NEW.raw_user_meta_data ->> 'role', '')::public.app_role;
 IF selected_role IS NULL OR selected_role NOT IN ('client'::public.app_role, 'worker'::public.app_role) THEN RAISE EXCEPTION 'Choose a valid account type'; END IF;
 selected_country := UPPER(NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'country', '')), ''));
 IF selected_country IS NULL OR NOT (selected_country = ANY(string_to_array('AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW', ' '))) THEN RAISE EXCEPTION 'Select a valid country to create an account'; END IF;
 IF jsonb_typeof(NEW.raw_user_meta_data -> 'work_categories') = 'array' THEN
 SELECT COALESCE(array_agg(DISTINCT value), '{}') INTO categories FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'work_categories') WHERE value IN ('Data Entry','Customer Support','Research','Content Writing','Design','Virtual Assistance','Social Media','Translation','Other');
 END IF;
 IF selected_role = 'worker'::public.app_role AND jsonb_typeof(NEW.raw_user_meta_data -> 'skills') = 'array' THEN
 SELECT COALESCE(array_agg(DISTINCT BTRIM(value)), '{}') INTO skill_tags FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'skills') WHERE BTRIM(value) <> '';
 END IF;
 INSERT INTO public.profiles (user_id, name, email, phone, work_categories, skills, other_tasks, country, agreed_to_terms, agreed_at)
 VALUES (NEW.id, selected_name, NEW.email, NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'phone', '')), ''), categories, skill_tags,
 CASE WHEN selected_role = 'worker'::public.app_role THEN NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'other_tasks', '')), '') ELSE NULL END, selected_country, true, statement_timestamp());
 INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, selected_role);
 RETURN NEW;
END;
$function$;