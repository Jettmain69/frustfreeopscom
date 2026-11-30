ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'price_finalized';
ALTER TYPE public.task_status ADD VALUE IF NOT EXISTS 'cancelled_fee_charged';
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS finalized_price numeric;