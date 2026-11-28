ALTER TABLE public.profiles ADD COLUMN country text CHECK (country IS NULL OR country ~ '^[A-Z]{2}$');
CREATE OR REPLACE FUNCTION public.create_account_profile_and_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
 selected_role public.app_role;
 selected_name text;
 selected_country text;
 categories text[] := '{}';
 skill_tags text[] := '{}';
BEGIN
 selected_name := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'name', '')), '');
 IF selected_name IS NULL THEN RAISE EXCEPTION 'A name is required to create an account'; END IF;
 IF NULLIF(BTRIM(COALESCE(NEW.email, '')), '') IS NULL THEN RAISE EXCEPTION 'An email address is required to create an account'; END IF;
 selected_role := NULLIF(NEW.raw_user_meta_data ->> 'role', '')::public.app_role;
 IF selected_role IS NULL OR selected_role NOT IN ('client'::public.app_role, 'worker'::public.app_role) THEN RAISE EXCEPTION 'Choose a valid account type'; END IF;
 selected_country := UPPER(NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'country', '')), ''));
 IF selected_country IS NOT NULL AND selected_country !~ '^[A-Z]{2}$' THEN selected_country := NULL; END IF;
 IF jsonb_typeof(NEW.raw_user_meta_data -> 'work_categories') = 'array' THEN
 SELECT COALESCE(array_agg(DISTINCT value), '{}') INTO categories FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'work_categories') WHERE value IN ('Data Entry','Customer Support','Research','Content Writing','Design','Virtual Assistance','Social Media','Translation','Other');
 END IF;
 IF selected_role = 'worker'::public.app_role AND jsonb_typeof(NEW.raw_user_meta_data -> 'skills') = 'array' THEN
 SELECT COALESCE(array_agg(DISTINCT BTRIM(value)), '{}') INTO skill_tags FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'skills') WHERE BTRIM(value) <> '';
 END IF;
 INSERT INTO public.profiles (user_id, name, email, phone, work_categories, skills, other_tasks, country)
 VALUES (NEW.id, selected_name, NEW.email, NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'phone', '')), ''), categories, skill_tags,
 CASE WHEN selected_role = 'worker'::public.app_role THEN NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'other_tasks', '')), '') ELSE NULL END, selected_country);
 INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, selected_role);
 RETURN NEW;
END;
$function$;