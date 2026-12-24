-- One-time pre-launch reset approved by the owner on 24 Dec 2026.
-- This temporarily permits only the specific revoked test membership below, then restores every guard.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.founding_members
    WHERE user_id = '09f0eaaf-9a9f-4f08-9a93-0b395ad51af9'
      AND membership_code = 'FFO-C-0001' AND role = 'client' AND seat = 1
      AND status = 'revoked' AND revoked_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'The approved revoked test membership FFO-C-0001 was not found';
  END IF;
  IF (SELECT count(*) FROM public.founding_members) <> 1 THEN
    RAISE EXCEPTION 'Reset refused: other founding memberships now exist';
  END IF;
  IF (SELECT last_assigned_number FROM public.founding_membership_counters WHERE role = 'client') <> 1 THEN
    RAISE EXCEPTION 'Reset refused: the Client counter is no longer 1';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.guard_founding_member() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF current_setting('ffo.prelaunch_founding_reset', true) = 'FFO-C-0001'
      AND OLD.user_id = '09f0eaaf-9a9f-4f08-9a93-0b395ad51af9'
      AND OLD.membership_code = 'FFO-C-0001' AND OLD.role = 'client' AND OLD.seat = 1
      AND OLD.status = 'revoked' AND OLD.revoked_at IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.community_exclusions x WHERE x.user_id = OLD.user_id)
      AND (SELECT count(*) FROM public.founding_members) = 1 THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'Founding memberships are permanent records and cannot be deleted';
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role IS DISTINCT FROM OLD.role OR NEW.seat IS DISTINCT FROM OLD.seat OR NEW.id IS DISTINCT FROM OLD.id
    OR NEW.awarded_at IS DISTINCT FROM OLD.awarded_at OR NEW.qualified_at IS DISTINCT FROM OLD.qualified_at THEN
    RAISE EXCEPTION 'A founding membership number, role and award date can never be changed';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_founding_counter() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND current_setting('ffo.prelaunch_founding_reset', true) = 'FFO-C-0001'
    AND OLD.role = 'client' AND NEW.role = OLD.role
    AND OLD.last_assigned_number = 1 AND NEW.last_assigned_number = 0
    AND NOT EXISTS (SELECT 1 FROM public.founding_members) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' OR NEW.role IS DISTINCT FROM OLD.role OR NEW.last_assigned_number < OLD.last_assigned_number THEN
    RAISE EXCEPTION 'Membership serials are never released or reused';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_founding_audit() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('ffo.prelaunch_founding_reset', true) = 'FFO-C-0001'
    AND OLD.user_id = '09f0eaaf-9a9f-4f08-9a93-0b395ad51af9'
    AND OLD.membership_code = 'FFO-C-0001' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Founding membership history is append-only';
END $$;

SELECT set_config('ffo.prelaunch_founding_reset', 'FFO-C-0001', true);

DELETE FROM public.founding_membership_audit
WHERE user_id = '09f0eaaf-9a9f-4f08-9a93-0b395ad51af9' AND membership_code = 'FFO-C-0001';

DELETE FROM public.founding_members
WHERE user_id = '09f0eaaf-9a9f-4f08-9a93-0b395ad51af9'
  AND membership_code = 'FFO-C-0001' AND role = 'client' AND seat = 1 AND status = 'revoked';

UPDATE public.founding_membership_counters
SET last_assigned_number = 0, updated_at = now()
WHERE role = 'client' AND last_assigned_number = 1;

-- Ring the existing community doorbell so open counters can refresh.
UPDATE public.founding_settings SET updated_at = now() WHERE id = true;

SELECT set_config('ffo.prelaunch_founding_reset', '', true);

-- Restore the permanent guards exactly; this exception cannot be reused by later writes.
CREATE OR REPLACE FUNCTION public.guard_founding_member() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Founding memberships are permanent records and cannot be deleted'; END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.role IS DISTINCT FROM OLD.role OR NEW.seat IS DISTINCT FROM OLD.seat OR NEW.id IS DISTINCT FROM OLD.id
    OR NEW.awarded_at IS DISTINCT FROM OLD.awarded_at OR NEW.qualified_at IS DISTINCT FROM OLD.qualified_at THEN
    RAISE EXCEPTION 'A founding membership number, role and award date can never be changed';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_founding_counter() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.role IS DISTINCT FROM OLD.role OR NEW.last_assigned_number < OLD.last_assigned_number THEN RAISE EXCEPTION 'Membership serials are never released or reused'; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_founding_audit() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN RAISE EXCEPTION 'Founding membership history is append-only'; END $$;