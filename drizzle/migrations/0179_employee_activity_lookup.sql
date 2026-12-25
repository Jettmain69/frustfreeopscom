CREATE OR REPLACE FUNCTION public.admin_employee_activity(_employee uuid,_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.assert_workspace_access();
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Super Admin required'; END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.employee_events WHERE employee=_employee),'entries',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.occurred_at DESC,x.id DESC) FROM (
 SELECT id,occurred_at,actor IS NULL AS system_event,
 previous->>'status' AS previous_status,updated->>'status' AS status,
 previous->>'assignment' AS previous_assignment,updated->>'assignment' AS assignment,
 previous->>'invitation_result' AS previous_result,updated->>'invitation_result' AS invitation_result,
 updated->>'invitation_detail' AS invitation_detail,
 updated->>'user_id' IS NOT NULL AS identity_provisioned
 FROM public.employee_events WHERE employee=_employee ORDER BY occurred_at DESC,id DESC LIMIT 25 OFFSET greatest(_page,0)*25
 ) x),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.admin_employee_activity(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_employee_activity(uuid,integer) TO authenticated;
NOTIFY pgrst,'reload schema';