-- Owner's rule (9 Dec 2026): a fixed-price task costs at least $5, and an hourly task allows at most 24 hours.
DO $$ DECLARE d text; BEGIN
 d := pg_get_functiondef('public.start_task_post(text,text,text,numeric,timestamp with time zone,text[],boolean)'::regprocedure);
 IF position('_price <= 0 OR _price >= 400' in d)=0 OR position('Enter one fixed USD price under $400 with' in d)=0 THEN RAISE EXCEPTION 'start_task_post price rule not found'; END IF;
 d := replace(replace(d,'_price <= 0 OR _price >= 400','_price < 5 OR _price >= 400'),'Enter one fixed USD price under $400 with','Enter one fixed USD price from $5 to under $400 with');
 EXECUTE d;

 d := pg_get_functiondef('public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamp with time zone,uuid)'::regprocedure);
 IF position('_min_price <= 0 OR _min_price <> _max_price' in d)=0 OR position('Enter one fixed USD price under $400 with' in d)=0 THEN RAISE EXCEPTION 'submit_task_for_pricing price rule not found'; END IF;
 d := replace(replace(d,'_min_price <= 0 OR _min_price <> _max_price','_min_price < 5 OR _min_price <> _max_price'),'Enter one fixed USD price under $400 with','Enter one fixed USD price from $5 to under $400 with');
 EXECUTE d;

 d := pg_get_functiondef('public.post_hourly_task(text,text,text,numeric,numeric,timestamp with time zone,text[],boolean)'::regprocedure);
 IF position('_max_hours < 0.25 OR _max_hours <> round(_max_hours,2) THEN RAISE EXCEPTION ''Enter the maximum hours (at least 0.25)''' in d)=0 THEN RAISE EXCEPTION 'post_hourly_task hours rule not found'; END IF;
 d := replace(d,'_max_hours < 0.25 OR _max_hours <> round(_max_hours,2) THEN RAISE EXCEPTION ''Enter the maximum hours (at least 0.25)''','_max_hours < 0.25 OR _max_hours > 24 OR _max_hours <> round(_max_hours,2) THEN RAISE EXCEPTION ''Enter the maximum hours (from 0.25 to 24)''');
 EXECUTE d;
END $$;