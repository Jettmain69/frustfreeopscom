-- Fixed posting and resubmission
DO $$ DECLARE d text; sig text; old text; BEGIN
 FOR sig,old IN SELECT * FROM (VALUES
 ('public.start_task_post(text,text,text,numeric,timestamp with time zone,text[],boolean)',' OR _price >= 400'),
 ('public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamp with time zone,uuid)',' OR _min_price >= 400')) v(sig,old) LOOP
 d:=pg_get_functiondef(sig::regprocedure); IF position(old in d)=0 THEN RAISE EXCEPTION 'Budget rule missing: %',sig; END IF;
 d:=replace(replace(d,old,''),'from $5 to under $400','of at least $5'); EXECUTE d;
 END LOOP;
END $$;
-- Hourly posting
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.post_hourly_task(text,text,text,numeric,numeric,timestamp with time zone,text[],boolean)'::regprocedure);
 IF position('IF cap >= 400 THEN' in d)=0 THEN RAISE EXCEPTION 'Hourly budget rule missing'; END IF;
 d:=replace(d,'IF cap >= 400 THEN RAISE EXCEPTION ''Hourly rate × maximum hours must stay under $400''; END IF;',''); EXECUTE d;
END $$;
-- Saved configurations
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.clean_task_configuration(jsonb)'::regprocedure);
 IF position(' OR round(rate*hours,2)>=400' in d)=0 OR position(' OR price>=400' in d)=0 THEN RAISE EXCEPTION 'Configuration budget rule missing'; END IF;
 d:=replace(replace(replace(replace(d,' OR round(rate*hours,2)>=400',''),' OR price>=400',''),' and total under $400',''),'from $5 to under $400','at least $5'); EXECUTE d;
END $$;
-- Existing fixed-price placements use the same standard flow at every amount.
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.submit_task_placement(text,text,text,numeric,numeric,timestamp with time zone,boolean,text[],uuid,boolean)'::regprocedure);
 IF position('_max_price IS NOT NULL AND _max_price < 400' in d)=0 THEN RAISE EXCEPTION 'Placement routing rule missing'; END IF;
 d:=replace(d,'_max_price IS NOT NULL AND _max_price < 400','_max_price IS NOT NULL AND _min_price = _max_price'); EXECUTE d;
END $$;
-- Quotation and re-opening prices
DO $$ DECLARE d text; sig text; old text; BEGIN
 FOR sig,old IN SELECT * FROM (VALUES
 ('public.submit_quote_offer(uuid,numeric,text)',' OR _amount >= 400'),
 ('public.request_task_reopen(uuid,text,numeric,timestamp with time zone)',' OR _amount >= 400'),
 ('public.propose_reopen_price(uuid,numeric,text)',' OR _amount >= 400'),
 ('public.propose_task_budget(uuid,numeric)',' OR _amount>1000000')) v(sig,old) LOOP
 d:=pg_get_functiondef(sig::regprocedure); IF position(old in d)=0 THEN RAISE EXCEPTION 'Price ceiling missing: %',sig; END IF;
 d:=replace(replace(replace(d,old,''),'Enter a quote under $400','Enter a positive quote'),'Enter one USD price under $400','Enter one positive USD price');
 d:=replace(d,'-- Projects of $400 or more are not open yet, so a quote must stay under that to be payable.','-- Positive quotations have no platform budget ceiling.'); EXECUTE d;
 END LOOP;
END $$;
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.start_quote_post(uuid,timestamp with time zone)'::regprocedure);
 IF position('o.amount >= 400 OR ' in d)=0 THEN RAISE EXCEPTION 'Accepted quote ceiling missing'; END IF;
 d:=replace(replace(d,'o.amount >= 400 OR ','o.amount <= 0 OR '),'Projects of $400 or more are not open yet','Enter a positive quote with no more than two decimals'); EXECUTE d;
 d:=pg_get_functiondef('public.send_quote_message(uuid,uuid,text,numeric)'::regprocedure);
 IF position(' OR _amount > 1000000' in d)=0 THEN RAISE EXCEPTION 'Quote message ceiling missing'; END IF;
 d:=replace(replace(d,' OR _amount > 1000000',''),'Enter a quote between $0.01 and $1,000,000','Enter a positive quote'); EXECUTE d;
END $$;