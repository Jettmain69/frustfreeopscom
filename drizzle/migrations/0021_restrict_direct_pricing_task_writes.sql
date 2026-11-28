ALTER TABLE public.tasks ALTER COLUMN status SET DEFAULT 'pending_price_review'::public.task_status;
REVOKE UPDATE, DELETE ON public.tasks FROM authenticated;