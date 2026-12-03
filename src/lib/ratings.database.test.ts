import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
const client = '00000000-0000-4000-8000-000000000001';
const worker = '00000000-0000-4000-8000-000000000002';
const admin = '00000000-0000-4000-8000-000000000003';
let db: PGlite;
const asUser = async (id: string) => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('app.uid',$1,false)", [id]); await db.exec('SET ROLE authenticated'); };
const source = (file: string) => readFileSync(new URL(`../../drizzle/migrations/${file}.sql`, import.meta.url), 'utf8');
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT auth.uid()='${admin}'::uuid $$;
    CREATE FUNCTION public.worker_payout_verified(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,rating_avg numeric DEFAULT 0,last_seen_at timestamptz,created_at timestamptz DEFAULT now(),work_categories text[],skills text[],bio text,portfolio_url text,years_experience integer);
    CREATE TABLE public.user_roles(id uuid DEFAULT gen_random_uuid(),user_id uuid,role text);
    CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid,locked_by uuid,status text,title text,category text,approved_price numeric,price numeric,created_at timestamptz DEFAULT now(),paid_at timestamptz,taken_down_at timestamptz,pricing_reviewed_at timestamptz);
    CREATE TABLE public.task_assignments(task_id uuid,worker_id uuid,locked_at timestamptz DEFAULT now());
    CREATE TABLE public.ratings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),task_id uuid,rater_id uuid,ratee_id uuid,score integer CHECK(score BETWEEN 1 AND 5),comment text,created_at timestamptz DEFAULT now());
    CREATE FUNCTION public.preserve_audit_evidence() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Permanent evidence'; END $$;
    CREATE TRIGGER preserve_ratings BEFORE UPDATE OR DELETE ON public.ratings FOR EACH ROW EXECUTE FUNCTION public.preserve_audit_evidence();
    CREATE FUNCTION public.refresh_profile_rating_avg() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
    CREATE TRIGGER on_rating_created_refresh_profile_avg AFTER INSERT ON public.ratings FOR EACH ROW EXECUTE FUNCTION public.refresh_profile_rating_avg();
    CREATE FUNCTION public.review_submission(_task_id uuid,_action text,_comment text DEFAULT NULL) RETURNS public.tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE t public.tasks; BEGIN SELECT * INTO t FROM public.tasks WHERE id=_task_id AND client_id=(select auth.uid()) AND status='submitted' FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Not your submitted task'; END IF; UPDATE public.tasks SET status='approved' WHERE id=t.id RETURNING * INTO t; RETURN t; END $$;
    CREATE TABLE public.payout_requests(id uuid DEFAULT gen_random_uuid(),status text);
    CREATE TABLE public.dispute_resolutions(id uuid DEFAULT gen_random_uuid());
    CREATE TABLE public.user_team_roles(user_id uuid,team_role text);
    CREATE TABLE public.premium_memberships(user_id uuid);
    CREATE TABLE public.qualification_reviews(id uuid);
    CREATE TABLE public.qualification_tasks(id uuid);
    CREATE TABLE public.identity_verification_submissions(id uuid);
    CREATE TABLE public.reports(id uuid);
    CREATE TABLE public.wallet_commission_settings(id boolean PRIMARY KEY,commission_value numeric);
    CREATE TABLE public.premium_settings(id boolean);
    INSERT INTO public.profiles(user_id,name) VALUES('${client}','Test Client'),('${worker}','Test Worker'),('${admin}','Test Admin');
    INSERT INTO public.user_roles(user_id,role) VALUES('${client}','client'),('${worker}','worker');
    GRANT SELECT,INSERT ON public.ratings TO authenticated;
  `);
  await db.exec(source('0048_five_factor_ratings_admin_activity'));
  await db.exec(source('0049_harden_rating_moderation_and_admin_logging'));
  // Ratings now publish immediately: apply only the ratings part of the later change.
  await db.exec(source('0072_admin_ban_instant_ratings_no_qualification').split('-- 2.')[0]);
}, 30000);
afterAll(async () => { await db?.close(); });
const newRating = async (rehire = true) => {
  await db.exec('RESET ROLE');
  const task = (await db.query<{id:string}>("INSERT INTO public.tasks(client_id,locked_by,status,title,price) VALUES($1,$2,'submitted','Test project',50) RETURNING id", [client,worker])).rows[0].id;
  await db.query('INSERT INTO public.task_assignments(task_id,worker_id) VALUES($1,$2)',[task,worker]);
  await asUser(client);
  await db.query('SELECT public.approve_task_completion($1,$2)',[task,rehire]);
  const row = (await db.query<{id:string; status:string; factor_average:string; would_rehire:boolean}>(`INSERT INTO public.ratings(task_id,rater_id,ratee_id,score,quality_of_work,timely_delivery,communication,professionalism_reliability,technical_competence,status,would_rehire) VALUES($1,$2,$3,5,5,4,3,2,2,'approved',false) RETURNING id,status,factor_average,would_rehire`,[task,client,worker])).rows[0];
  return {task,...row};
};
it('saves five dimensions and shows the rating immediately, copying the completion rehire response', async () => {
  const r = await newRating();
  expect(r.status).toBe('approved'); expect(Number(r.factor_average)).toBe(3.2); expect(r.would_rehire).toBe(true);
  expect(Number((await db.query<{v:string}>('SELECT public.public_worker_rating($1) v',[worker])).rows[0].v)).toBe(3.2);
});
it('has no waiting period or staff approval step for ratings', async () => {
  const result = (await db.query<{fresh:boolean;legacy:boolean;held:boolean}>("SELECT public.rating_is_visible('approved',now()) fresh,public.rating_is_visible('under_review',now()) legacy,public.rating_is_visible('held',now()-interval '100 hours') held")).rows[0];
  expect(result).toEqual({fresh:true,legacy:true,held:false});
  const gone = (await db.query<{review:string|null;queue:string|null}>("SELECT to_regprocedure('public.admin_review_rating(uuid,text)')::text review,to_regprocedure('public.admin_rating_queue(integer)')::text queue")).rows[0];
  expect(gone).toEqual({review:null,queue:null});
});
it('blocks non-admin review and log access and direct log creation', async () => {
  await newRating();
  await expect(db.query('SELECT public.admin_activity_list()')).rejects.toThrow('Admins only');
  expect((await db.query('SELECT * FROM public.admin_activity_log')).rows).toHaveLength(0);
  await expect(db.query("INSERT INTO public.admin_activity_log(admin_id,action_type,target_type) VALUES($1,'fake','tasks')",[client])).rejects.toThrow('permission denied');
});
it('requires a rehire response before completion approval and prevents duplicate ratings', async () => {
  const r = await newRating(false); expect(r.would_rehire).toBe(false);
  await expect(db.query('SELECT public.approve_task_completion($1,NULL)',[r.task])).rejects.toThrow('Answer the rehire question');
  await expect(db.query(`INSERT INTO public.ratings(task_id,rater_id,ratee_id,score,quality_of_work,timely_delivery,communication,professionalism_reliability,technical_competence) VALUES($1,$2,$3,1,1,1,1,1,1)`,[r.task,client,worker])).rejects.toThrow('Already rated');
});
it('rejects missing/out-of-range factors on the server', async () => {
  await expect(db.query('INSERT INTO public.ratings(score,quality_of_work) VALUES(1,6)')).rejects.toThrow('All five scores');
});
it('shows rehire only after five ratings and calculates the percentage', async () => {
  // Three ratings exist from the tests above (two "yes", one "no"); every rating counts as soon as it is saved.
  await asUser(admin);
  const profile = async () => { await asUser(admin); return (await db.query<{v:{rehire_percent:number|null}}>('SELECT public.worker_public_profile($1) v',[worker])).rows[0].v; };
  await newRating(true);
  expect((await profile()).rehire_percent).toBeNull();
  await newRating(true);
  expect((await profile()).rehire_percent).toBe(80);
});
it('logs task take-downs, payouts, disputes and role changes, including boolean-key settings', async () => {
  await asUser(admin); await db.exec('RESET ROLE');
  await db.exec(`UPDATE public.tasks SET taken_down_at=now() WHERE id=(SELECT id FROM public.tasks LIMIT 1); INSERT INTO public.payout_requests(status) VALUES('paid'); INSERT INTO public.dispute_resolutions DEFAULT VALUES; INSERT INTO public.user_team_roles VALUES('${client}','moderator'); INSERT INTO public.wallet_commission_settings VALUES(true,8);`);
  await asUser(admin);
  const actions=(await db.query<{action_type:string}>('SELECT action_type FROM public.admin_activity_log')).rows.map(r=>r.action_type);
  expect(actions).toEqual(expect.arrayContaining(['task_take_down','payout_paid','dispute_decision','team_role_change','wallet_commission_settings_insert']));
  await db.exec('RESET ROLE');
  await expect(db.exec('DELETE FROM public.admin_activity_log WHERE id=(SELECT id FROM public.admin_activity_log LIMIT 1)')).rejects.toThrow('Permanent evidence');
});