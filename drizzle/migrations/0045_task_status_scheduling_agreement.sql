ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'scheduling_open';
ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'agreement_pending';
ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'cancelled';