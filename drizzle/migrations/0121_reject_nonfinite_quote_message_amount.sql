DO $$ DECLARE d text; BEGIN
 d := pg_get_functiondef('public.send_quote_message(uuid,uuid,text,numeric)'::regprocedure);
 IF position('IF _amount IS NOT NULL AND (_amount <= 0)' in d) = 0 THEN RAISE EXCEPTION 'Quote message amount check not found'; END IF;
 d := replace(d, 'IF _amount IS NOT NULL AND (_amount <= 0)', 'IF _amount IS NOT NULL AND (_amount::text IN (''NaN'',''Infinity'',''-Infinity'') OR _amount <= 0)');
 EXECUTE d;
END $$;