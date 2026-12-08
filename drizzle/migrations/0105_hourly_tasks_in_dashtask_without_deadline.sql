-- Owner's rule (9 Dec 2026): hourly tasks have no deadline picker and are always posted under Dashtask.
DO $$ DECLARE d text; BEGIN
 d := pg_get_functiondef('public.post_hourly_task(text,text,text,numeric,numeric,timestamp with time zone,text[],boolean)'::regprocedure);
 IF position('IF _deadline IS NULL OR _deadline <= now() THEN' in d)=0 OR position('public.task_is_urgent(_urgent,_deadline,now())' in d)=0 THEN RAISE EXCEPTION 'post_hourly_task deadline or urgency rule not found'; END IF;
 d := replace(d,'IF _deadline IS NULL OR _deadline <= now() THEN','IF _deadline IS NOT NULL AND _deadline <= now() THEN');
 d := replace(d,'public.task_is_urgent(_urgent,_deadline,now())','true');
 EXECUTE d;
END $$;