-- Legacy accounts created before the country became mandatory may complete it once. After that it is locked:
-- there is no self-service change, and corrections go through Support and an authorised administrator.
CREATE OR REPLACE FUNCTION public.complete_missing_country(_country text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE uid uuid := (SELECT auth.uid()); code text := upper(nullif(btrim(coalesce(_country, '')), ''));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF code IS NULL OR NOT (code = ANY(string_to_array('AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW', ' '))) THEN RAISE EXCEPTION 'Select a valid country'; END IF;
  UPDATE public.profiles SET country = code WHERE user_id = uid AND nullif(btrim(coalesce(country, '')), '') IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Your country is already set. Contact Support to request a correction.'; END IF;
  RETURN code;
END $function$;
REVOKE ALL ON FUNCTION public.complete_missing_country(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_missing_country(text) TO authenticated;
