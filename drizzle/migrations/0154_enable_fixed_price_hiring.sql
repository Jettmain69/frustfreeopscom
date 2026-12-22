-- Runs together with the pending 0153_fixed_price_hiring migration.
GRANT ALL ON public.fixed_hiring, public.fixed_applications TO service_role;
NOTIFY pgrst, 'reload schema';