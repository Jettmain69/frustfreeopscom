CREATE FUNCTION public.preview_recurring_occurrences(_start_local timestamp,_frequency text,_interval_days integer,_timezone text,_end_local timestamp DEFAULT NULL,_max_occurrences integer DEFAULT NULL,_next_index integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=public.require_client_tools(); i integer:=greatest(coalesce(_next_index,0),0); n timestamptz; result jsonb:='[]'; BEGIN
IF _start_local IS NULL OR _frequency IS NULL OR _frequency NOT IN ('daily','weekly','monthly','custom') OR _interval_days IS NULL OR _interval_days NOT BETWEEN 1 AND 365 OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_timezone) THEN RAISE EXCEPTION 'Choose valid schedule settings'; END IF;
n:=public.recurring_occurrence(_start_local,_frequency,_interval_days,i,_timezone);
WHILE n<now() AND i<10000 LOOP i:=i+1;n:=public.recurring_occurrence(_start_local,_frequency,_interval_days,i,_timezone); END LOOP;
FOR k IN 1..5 LOOP
EXIT WHEN i>=10000 OR (_max_occurrences IS NOT NULL AND i>=_max_occurrences) OR (_end_local IS NOT NULL AND n>(_end_local AT TIME ZONE _timezone));
result:=result||jsonb_build_array(n);i:=i+1;n:=public.recurring_occurrence(_start_local,_frequency,_interval_days,i,_timezone);
END LOOP; RETURN result; END $$;
REVOKE ALL ON FUNCTION public.preview_recurring_occurrences(timestamp,text,integer,text,timestamp,integer,integer) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.preview_recurring_occurrences(timestamp,text,integer,text,timestamp,integer,integer) TO authenticated,service_role;