CREATE OR REPLACE FUNCTION public.report_task_hours(_task_id uuid, _hours numeric)
RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := (select auth.uid()); t public.tasks;
BEGIN
 SELECT * INTO t FROM public.tasks WHERE id=_task_id FOR UPDATE;
 IF NOT FOUND OR uid IS NULL OR t.locked_by IS DISTINCT FROM uid OR t.pricing_type<>'hourly' OR t.status<>'locked' THEN RAISE EXCEPTION 'This is not an hourly task in progress with you'; END IF;
 IF _hours IS NULL OR _hours::text IN ('NaN','Infinity','-Infinity') OR _hours <= 0 OR _hours <> round(_hours,2) THEN RAISE EXCEPTION 'Enter the hours you worked, with no more than two decimals'; END IF;
 IF _hours > t.max_hours THEN RAISE EXCEPTION 'The client set a maximum of % hours for this task', (t.max_hours::float8)::text; END IF;
 IF round(t.hourly_rate*_hours,2) < 1 THEN RAISE EXCEPTION 'The hours are too few to bill'; END IF;
 UPDATE public.tasks SET hours_worked=_hours WHERE id=t.id RETURNING * INTO t;
 RETURN t;
END $$;