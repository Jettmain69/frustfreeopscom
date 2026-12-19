REVOKE ALL ON public.task_extra_charge_payments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.task_extra_charge_payments TO authenticated;
GRANT ALL ON public.task_extra_charge_payments TO service_role;