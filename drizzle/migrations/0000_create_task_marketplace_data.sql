CREATE TYPE public.app_role AS ENUM ('client', 'worker');
CREATE TYPE public.verification_status AS ENUM ('unverified', 'pending', 'verified');
CREATE TYPE public.task_status AS ENUM ('open', 'locked', 'submitted', 'approved', 'disputed');

GRANT USAGE ON TYPE public.app_role TO authenticated, service_role;
GRANT USAGE ON TYPE public.verification_status TO authenticated, service_role;
GRANT USAGE ON TYPE public.task_status TO authenticated, service_role;

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  phone text,
  verification_status public.verification_status NOT NULL DEFAULT 'unverified',
  rating_avg numeric(3,2) NOT NULL DEFAULT 0.00 CHECK (rating_avg >= 0 AND rating_avg <= 5),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People can read their own profile" ON public.profiles
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People can read their own role" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  status public.task_status NOT NULL DEFAULT 'open',
  locked_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
  locked_at timestamptz,
  lock_expires_at timestamptz,
  deadline timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clients and workers can view eligible tasks" ON public.tasks
  FOR SELECT TO authenticated
  USING (
    (
      client_id = (select auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.user_roles r
        WHERE r.user_id = (select auth.uid()) AND r.role = 'client'
      )
    )
    OR (
      EXISTS (
        SELECT 1 FROM public.user_roles r
        WHERE r.user_id = (select auth.uid()) AND r.role = 'worker'
      )
      AND (status = 'open' OR locked_by = (select auth.uid()))
    )
  );
CREATE POLICY "Clients can create their own open tasks" ON public.tasks
  FOR INSERT TO authenticated
  WITH CHECK (
    client_id = (select auth.uid())
    AND status = 'open'
    AND locked_by IS NULL
    AND locked_at IS NULL
    AND lock_expires_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.user_roles r
      WHERE r.user_id = (select auth.uid()) AND r.role = 'client'
    )
  );

CREATE TABLE public.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  deliverable_text text,
  deliverable_url text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NULLIF(btrim(COALESCE(deliverable_text, '')), '') IS NOT NULL OR NULLIF(btrim(COALESCE(deliverable_url, '')), '') IS NOT NULL)
);
GRANT SELECT, INSERT ON public.submissions TO authenticated;
GRANT ALL ON public.submissions TO service_role;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Task participants can view submissions" ON public.submissions
  FOR SELECT TO authenticated
  USING (
    (
      worker_id = (select auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.user_roles r
        WHERE r.user_id = (select auth.uid()) AND r.role = 'worker'
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = submissions.task_id
        AND t.client_id = (select auth.uid())
        AND EXISTS (
          SELECT 1 FROM public.user_roles r
          WHERE r.user_id = (select auth.uid()) AND r.role = 'client'
        )
    )
  );
CREATE POLICY "Workers can submit for tasks locked to them" ON public.submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    worker_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.user_roles r
      WHERE r.user_id = (select auth.uid()) AND r.role = 'worker'
    )
    AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = submissions.task_id
        AND t.status = 'locked'
        AND t.locked_by = (select auth.uid())
    )
  );

CREATE TABLE public.ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  rater_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  ratee_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  score integer NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (rater_id <> ratee_id)
);
GRANT SELECT, INSERT ON public.ratings TO authenticated;
GRANT ALL ON public.ratings TO service_role;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People can view ratings about or by them" ON public.ratings
  FOR SELECT TO authenticated
  USING (rater_id = (select auth.uid()) OR ratee_id = (select auth.uid()));
CREATE POLICY "Task participants can rate each other after approval" ON public.ratings
  FOR INSERT TO authenticated
  WITH CHECK (
    rater_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = ratings.task_id
        AND t.status = 'approved'
        AND (
          (t.client_id = (select auth.uid()) AND t.locked_by = ratings.ratee_id)
          OR (t.locked_by = (select auth.uid()) AND t.client_id = ratings.ratee_id)
        )
    )
  );

CREATE INDEX tasks_client_created_at_idx ON public.tasks (client_id, created_at DESC);
CREATE INDEX tasks_status_created_at_idx ON public.tasks (status, created_at DESC);
CREATE INDEX tasks_locked_by_idx ON public.tasks (locked_by);
CREATE INDEX submissions_task_id_idx ON public.submissions (task_id);
CREATE INDEX submissions_worker_submitted_at_idx ON public.submissions (worker_id, submitted_at DESC);
CREATE INDEX ratings_task_id_idx ON public.ratings (task_id);
CREATE INDEX ratings_rater_created_at_idx ON public.ratings (rater_id, created_at DESC);
CREATE INDEX ratings_ratee_created_at_idx ON public.ratings (ratee_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.create_account_profile_and_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  selected_role public.app_role;
  selected_name text;
BEGIN
  selected_name := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'name', '')), '');
  IF selected_name IS NULL THEN
    RAISE EXCEPTION 'A name is required to create an account';
  END IF;
  IF NULLIF(BTRIM(COALESCE(NEW.email, '')), '') IS NULL THEN
    RAISE EXCEPTION 'An email address is required to create an account';
  END IF;
  selected_role := NULLIF(NEW.raw_user_meta_data ->> 'role', '')::public.app_role;
  IF selected_role IS NULL OR selected_role NOT IN ('client'::public.app_role, 'worker'::public.app_role) THEN
    RAISE EXCEPTION 'Choose a valid account type';
  END IF;

  INSERT INTO public.profiles (user_id, name, email, phone)
  VALUES (
    NEW.id,
    selected_name,
    NEW.email,
    NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'phone', '')), '')
  );
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, selected_role);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.create_account_profile_and_role() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_account_profile_and_role() TO service_role;
CREATE TRIGGER on_auth_user_created_create_profile_and_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.create_account_profile_and_role();

CREATE OR REPLACE FUNCTION public.refresh_profile_rating_avg()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles
  SET rating_avg = (
    SELECT COALESCE(AVG(r.score)::numeric(3,2), 0.00)
    FROM public.ratings r
    WHERE r.ratee_id = NEW.ratee_id
  )
  WHERE user_id = NEW.ratee_id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.refresh_profile_rating_avg() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_profile_rating_avg() TO service_role;
CREATE TRIGGER on_rating_created_refresh_profile_avg
  AFTER INSERT ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.refresh_profile_rating_avg();