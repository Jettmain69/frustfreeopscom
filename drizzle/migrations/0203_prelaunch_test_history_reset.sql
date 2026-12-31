-- One-time pre-launch reset of test history, chosen by the owner on 31 Dec 2026 (option 2, full reset).
-- Touches only quarantined test records and accounts marked as test; live records are never matched.
-- Every permanent-record guard is switched off only inside this transaction and restored at the end.
-- Accounts, sign-ins, staff access, identity checks, settings and payment-event receipts are kept.

CREATE TABLE public.reset_archive (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source text NOT NULL,
  record jsonb NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.reset_archive IS 'Locked recovery copy of the test history cleared before launch on 31 Dec 2026. Not used by the app.';
ALTER TABLE public.reset_archive ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reset_archive FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.admin_activity_log DISABLE TRIGGER preserve_admin_activity;
ALTER TABLE public.blueprint_milestones DISABLE TRIGGER blueprint_milestones_immutable;
ALTER TABLE public.project_blueprints DISABLE TRIGGER project_blueprints_immutable;
ALTER TABLE public.dispute_resolutions DISABLE TRIGGER preserve_resolutions;
ALTER TABLE public.earnings_ledger DISABLE TRIGGER preserve_earnings;
ALTER TABLE public.hourly_claims DISABLE TRIGGER preserve_hourly_claims;
ALTER TABLE public.hourly_history DISABLE TRIGGER preserve_hourly_history;
ALTER TABLE public.hourly_payments DISABLE TRIGGER preserve_hourly_payments;
ALTER TABLE public.milestone_reviews DISABLE TRIGGER milestone_reviews_append_only;
ALTER TABLE public.milestone_submissions DISABLE TRIGGER milestone_submissions_append_only;
ALTER TABLE public.payout_requests DISABLE TRIGGER preserve_payout_deletions;
ALTER TABLE public.ratings DISABLE TRIGGER preserve_ratings;
ALTER TABLE public.submissions DISABLE TRIGGER preserve_submissions;
ALTER TABLE public.task_assignments DISABLE TRIGGER preserve_assignments;
ALTER TABLE public.task_events DISABLE TRIGGER preserve_events;
ALTER TABLE public.task_extra_charges DISABLE TRIGGER preserve_extra_charges_delete;
ALTER TABLE public.task_messages DISABLE TRIGGER preserve_messages;
ALTER TABLE public.task_negotiations DISABLE TRIGGER preserve_negotiations_delete;
ALTER TABLE public.tasks DISABLE TRIGGER preserve_tasks;

WITH d AS (DELETE FROM public.task_message_reads x WHERE x.message_id IN (SELECT id FROM public.task_messages WHERE task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine')) RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_message_reads', r FROM d;
WITH d AS (DELETE FROM public.task_messages x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_messages', r FROM d;
WITH d AS (DELETE FROM public.worker_notifications x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'worker_notifications', r FROM d;
WITH d AS (DELETE FROM public.quote_notifications x WHERE x.quote_request_id IN (SELECT id FROM public.quote_requests WHERE client_id IN (SELECT user_id FROM public.community_exclusions) AND created_at < '2026-12-31 00:00:00+00') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'quote_notifications', r FROM d;
WITH d AS (DELETE FROM public.quote_messages x WHERE x.quote_request_id IN (SELECT id FROM public.quote_requests WHERE client_id IN (SELECT user_id FROM public.community_exclusions) AND created_at < '2026-12-31 00:00:00+00') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'quote_messages', r FROM d;
WITH d AS (DELETE FROM public.account_notifications x WHERE x.user_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'account_notifications', r FROM d;
WITH d AS (DELETE FROM public.verification_reminders x WHERE x.user_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'verification_reminders', r FROM d;
WITH d AS (DELETE FROM public.direct_messages x WHERE x.member_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'direct_messages', r FROM d;
WITH d AS (DELETE FROM public.reports x WHERE x.reporter_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'reports', r FROM d;
WITH d AS (DELETE FROM public.support_ticket_replies x WHERE x.ticket_id IN (SELECT id FROM public.support_tickets WHERE user_id IN (SELECT user_id FROM public.community_exclusions) AND created_at < '2026-12-31 00:00:00+00') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'support_ticket_replies', r FROM d;
WITH d AS (DELETE FROM public.support_tickets x WHERE x.user_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'support_tickets', r FROM d;
WITH d AS (DELETE FROM public.suggestions x WHERE x.user_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'suggestions', r FROM d;
WITH d AS (DELETE FROM public.favorite_workers x WHERE x.client_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'favorite_workers', r FROM d;
WITH d AS (DELETE FROM public.task_templates x WHERE x.client_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_templates', r FROM d;
WITH d AS (DELETE FROM public.client_task_drafts x WHERE x.client_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'client_task_drafts', r FROM d;
WITH d AS (DELETE FROM public.recurring_task_schedules x WHERE x.client_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'recurring_task_schedules', r FROM d;
WITH d AS (DELETE FROM public.worker_monthly_task_access x WHERE x.worker_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'worker_monthly_task_access', r FROM d;
WITH d AS (DELETE FROM public.journey_shares x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'journey_shares', r FROM d;
WITH d AS (DELETE FROM public.public_task_listings x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'public_task_listings', r FROM d;
WITH d AS (DELETE FROM public.blueprint_generation_runs x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') OR x.post_id IN (SELECT id FROM public.pending_task_posts WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'blueprint_generation_runs', r FROM d;
WITH d AS (DELETE FROM public.milestone_reviews x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'milestone_reviews', r FROM d;
WITH d AS (DELETE FROM public.milestone_submissions x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'milestone_submissions', r FROM d;
WITH d AS (DELETE FROM public.blueprint_milestones x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'blueprint_milestones', r FROM d;
WITH d AS (DELETE FROM public.project_blueprints x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'project_blueprints', r FROM d;
WITH d AS (DELETE FROM public.hourly_payments x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') AND x.financial_environment='quarantine' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'hourly_payments', r FROM d;
WITH d AS (DELETE FROM public.hourly_claims x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'hourly_claims', r FROM d;
WITH d AS (DELETE FROM public.hourly_extensions x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'hourly_extensions', r FROM d;
WITH d AS (DELETE FROM public.hourly_history x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'hourly_history', r FROM d;
WITH d AS (DELETE FROM public.hourly_assignments x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'hourly_assignments', r FROM d;
WITH d AS (DELETE FROM public.hourly_projects x WHERE x.id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') AND x.financial_environment='quarantine' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'hourly_projects', r FROM d;
WITH d AS (DELETE FROM public.task_budget_proposals x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_budget_proposals', r FROM d;
WITH d AS (DELETE FROM public.scheduled_calls x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'scheduled_calls', r FROM d;
WITH d AS (DELETE FROM public.task_time_slots x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_time_slots', r FROM d;
WITH d AS (DELETE FROM public.task_time_entries x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_time_entries', r FROM d;
WITH d AS (DELETE FROM public.task_extra_charges x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_extra_charges', r FROM d;
WITH d AS (DELETE FROM public.task_refunds x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') AND x.financial_environment='quarantine' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_refunds', r FROM d;
WITH d AS (DELETE FROM public.dispute_evidence_links x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'dispute_evidence_links', r FROM d;
WITH d AS (DELETE FROM public.dispute_resolutions x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'dispute_resolutions', r FROM d;
WITH d AS (DELETE FROM public.task_agreements x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_agreements', r FROM d;
WITH d AS (DELETE FROM public.fixed_applications x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'fixed_applications', r FROM d;
WITH d AS (DELETE FROM public.fixed_hiring x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') OR x.post_id IN (SELECT id FROM public.pending_task_posts WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'fixed_hiring', r FROM d;
WITH d AS (DELETE FROM public.ratings x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'ratings', r FROM d;
WITH d AS (DELETE FROM public.submissions x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'submissions', r FROM d;
WITH d AS (DELETE FROM public.task_assignments x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_assignments', r FROM d;
WITH d AS (DELETE FROM public.task_events x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'task_events', r FROM d;
WITH d AS (DELETE FROM public.earnings_ledger x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') AND x.financial_environment='quarantine' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'earnings_ledger', r FROM d;
WITH d AS (DELETE FROM public.payout_requests x WHERE x.financial_environment='quarantine' AND x.worker_id IN (SELECT user_id FROM public.community_exclusions) RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'payout_requests', r FROM d;
WITH d AS (DELETE FROM public.admin_activity_log x WHERE x.created_at < '2026-12-31 00:00:00+00' AND x.action_type NOT IN ('account_ban','community_exclusion_change','qualification_tasks_insert','staff_access_grant','team_role_change','user_role_change') RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'admin_activity_log', r FROM d;

-- Old test card references: removed without a copy.
DELETE FROM public.client_payment_methods x WHERE x.financial_environment = 'quarantine';

-- These four point at each other, so they leave in one statement.
WITH t AS (DELETE FROM public.tasks x WHERE x.financial_environment = 'quarantine' RETURNING to_jsonb(x) AS r),
n AS (DELETE FROM public.task_negotiations x WHERE x.task_id IN (SELECT id FROM public.tasks WHERE financial_environment='quarantine') RETURNING to_jsonb(x) AS r),
p AS (DELETE FROM public.pending_task_posts x WHERE x.financial_environment = 'quarantine' RETURNING to_jsonb(x) AS r),
o AS (DELETE FROM public.quote_offers x WHERE x.quote_request_id IN (SELECT id FROM public.quote_requests WHERE client_id IN (SELECT user_id FROM public.community_exclusions) AND created_at < '2026-12-31 00:00:00+00') RETURNING to_jsonb(x) AS r)
INSERT INTO public.reset_archive(source, record)
  SELECT 'tasks', r FROM t UNION ALL SELECT 'task_negotiations', r FROM n UNION ALL SELECT 'pending_task_posts', r FROM p UNION ALL SELECT 'quote_offers', r FROM o;
WITH d AS (DELETE FROM public.quote_requests x WHERE x.client_id IN (SELECT user_id FROM public.community_exclusions) AND x.created_at < '2026-12-31 00:00:00+00' RETURNING to_jsonb(x) AS r)
  INSERT INTO public.reset_archive(source, record) SELECT 'quote_requests', r FROM d;

INSERT INTO public.reset_archive(source, record)
  SELECT 'profiles.rating_avg', jsonb_build_object('user_id', user_id, 'rating_avg', rating_avg) FROM public.profiles WHERE user_id IN (SELECT user_id FROM public.community_exclusions) AND rating_avg <> 0;
UPDATE public.profiles SET rating_avg = 0 WHERE user_id IN (SELECT user_id FROM public.community_exclusions) AND rating_avg <> 0;

ALTER TABLE public.admin_activity_log ENABLE TRIGGER preserve_admin_activity;
ALTER TABLE public.blueprint_milestones ENABLE TRIGGER blueprint_milestones_immutable;
ALTER TABLE public.project_blueprints ENABLE TRIGGER project_blueprints_immutable;
ALTER TABLE public.dispute_resolutions ENABLE TRIGGER preserve_resolutions;
ALTER TABLE public.earnings_ledger ENABLE TRIGGER preserve_earnings;
ALTER TABLE public.hourly_claims ENABLE TRIGGER preserve_hourly_claims;
ALTER TABLE public.hourly_history ENABLE TRIGGER preserve_hourly_history;
ALTER TABLE public.hourly_payments ENABLE TRIGGER preserve_hourly_payments;
ALTER TABLE public.milestone_reviews ENABLE TRIGGER milestone_reviews_append_only;
ALTER TABLE public.milestone_submissions ENABLE TRIGGER milestone_submissions_append_only;
ALTER TABLE public.payout_requests ENABLE TRIGGER preserve_payout_deletions;
ALTER TABLE public.ratings ENABLE TRIGGER preserve_ratings;
ALTER TABLE public.submissions ENABLE TRIGGER preserve_submissions;
ALTER TABLE public.task_assignments ENABLE TRIGGER preserve_assignments;
ALTER TABLE public.task_events ENABLE TRIGGER preserve_events;
ALTER TABLE public.task_extra_charges ENABLE TRIGGER preserve_extra_charges_delete;
ALTER TABLE public.task_messages ENABLE TRIGGER preserve_messages;
ALTER TABLE public.task_negotiations ENABLE TRIGGER preserve_negotiations_delete;
ALTER TABLE public.tasks ENABLE TRIGGER preserve_tasks;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.tasks WHERE financial_environment = 'quarantine')
    OR EXISTS (SELECT 1 FROM public.earnings_ledger WHERE financial_environment = 'quarantine')
    OR EXISTS (SELECT 1 FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid WHERE c.relnamespace = 'public'::regnamespace AND NOT g.tgisinternal AND g.tgenabled = 'D') THEN
    RAISE EXCEPTION 'Reset incomplete; nothing was changed';
  END IF;
END $$;
