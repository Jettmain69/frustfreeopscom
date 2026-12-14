DO $$ DECLARE d text; BEGIN
 d := pg_get_functiondef('public.post_hourly_task(text,text,text,numeric,numeric,timestamp with time zone,text[],boolean)'::regprocedure);
 IF position(' OR _max_hours > 24' in d)=0 OR position('Enter the maximum hours (from 0.25 to 24)' in d)=0 THEN RAISE EXCEPTION 'Hourly posting ceiling not found'; END IF;
 d := replace(replace(d,' OR _max_hours > 24',''),'Enter the maximum hours (from 0.25 to 24)','Enter the maximum hours (at least 0.25)');
 EXECUTE d;
 d := pg_get_functiondef('public.clean_task_configuration(jsonb)'::regprocedure);
 IF position(' OR hours>24' in d)=0 OR position('maximum hours from 0.25 to 24' in d)=0 THEN RAISE EXCEPTION 'Saved configuration ceiling not found'; END IF;
 d := replace(replace(d,' OR hours>24',''),'maximum hours from 0.25 to 24','maximum hours at least 0.25');
 EXECUTE d;
END $$;