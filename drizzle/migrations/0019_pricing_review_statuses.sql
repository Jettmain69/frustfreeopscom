ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'pending_price_review';
ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'needs_client_revision';
ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'declined';