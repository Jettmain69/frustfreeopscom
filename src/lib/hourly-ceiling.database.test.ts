import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

const client = '11111111-1111-4111-8111-111111111111';
let db: PGlite;
const read = (file: string) => readFileSync(`drizzle/migrations/${file}`, 'utf8').replace(/\r\n/g, '\n');
const post = (hours: number, rate = 4) => db.query<{ t: { max_hours: number; price: number } }>(
  "SELECT to_jsonb(public.post_hourly_task('Research','Research project','Research',$1,$2,now()+interval '1 day')) AS t", [rate, hours]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TABLE public.user_roles(user_id uuid, role text);
    CREATE TABLE public.profiles(user_id uuid,access_revoked boolean DEFAULT false,payment_method_on_file boolean DEFAULT true,business_name text DEFAULT 'Client Business',typical_needs text DEFAULT 'Research projects');
    INSERT INTO public.user_roles VALUES('${client}','client'); INSERT INTO public.profiles(user_id) VALUES('${client}');
    CREATE TABLE public.tasks(id uuid DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,
      min_price numeric,max_price numeric,price numeric,approved_price numeric,platform_fee numeric,protection_fee numeric,status text,
      deadline timestamptz,tags text[],urgent boolean,pricing_type text,hourly_rate numeric,max_hours numeric);
    CREATE FUNCTION public.task_marketplace_fee(numeric) RETURNS numeric LANGUAGE sql AS $$ SELECT round($1*0.08,2) $$;
    CREATE FUNCTION public.task_is_urgent(boolean,timestamptz,timestamptz) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;`);
  const hourly = read('0097_hourly_tasks_timer_and_end_charge.sql');
  const posting = hourly.slice(hourly.indexOf('CREATE FUNCTION public.post_hourly_task'), hourly.indexOf('CREATE FUNCTION public.set_task_timer'));
  await db.exec(posting.replace('_max_hours < 0.25 OR', '_max_hours < 0.25 OR _max_hours > 24 OR').replace('Enter the maximum hours (at least 0.25)', 'Enter the maximum hours (from 0.25 to 24)'));
  const tools = read('0108_client_tools_templates_recurrence_activity_insights.sql');
  await db.exec(tools.slice(tools.indexOf('CREATE FUNCTION public.clean_task_configuration'), tools.indexOf('REVOKE ALL ON FUNCTION public.clean_task_configuration')));
  await db.exec(read('0119_remove_hourly_24_hour_ceiling.sql'));
  const budgets = read('0120_remove_task_budget_upper_limits.sql');
  await db.exec(budgets.slice(budgets.indexOf('-- Hourly posting'), budgets.indexOf('-- Existing fixed-price placements')));
  await db.exec(`CREATE TABLE public.pending_task_posts(id uuid DEFAULT gen_random_uuid(),client_id uuid,title text,description text,category text,price numeric,platform_fee numeric,deadline timestamptz,tags text[],urgent boolean);`);
  const fixed = read('0073_urgent_tag_pay_first_posts_decline_revision_rounds.sql');
  const start = fixed.indexOf('CREATE FUNCTION public.start_task_post');
  await db.exec(fixed.slice(start, fixed.indexOf('END $$;', start) + 7).replace('_price <= 0','_price < 5').replace('under $400 with','from $5 to under $400 with'));
  const fixedBudget = budgets.slice(budgets.indexOf('DO $$'), budgets.indexOf('-- Hourly posting'));
  await db.exec(fixedBudget.replace(",\n ('public.submit_task_for_pricing(text,text,text,numeric,numeric,timestamp with time zone,uuid)',' OR _min_price >= 400')", ''));

  await db.query("SELECT set_config('test.uid',$1,false)", [client]);
}, 30000);
afterAll(async () => { await db?.close(); });

it('posts above 24 hours while retaining the client maximum and budget calculation', async () => {
  expect((await post(50)).rows[0].t).toMatchObject({ max_hours: 50, price: 200 });
  expect((await post(99.75)).rows[0].t).toMatchObject({ max_hours: 99.75, price: 399 });
});
it('still validates minimum and precision with no budget ceiling', async () => {
  await expect(post(0.24)).rejects.toThrow('at least 0.25');
  await expect(post(24.001)).rejects.toThrow('at least 0.25');
  expect((await post(10000)).rows[0].t).toMatchObject({ max_hours: 10000, price: 40000 });
  await expect(post(30, 3.99)).rejects.toThrow('at least $4');
});
it('allows high-budget fixed posts and reusable configurations', async () => {
  const result = await db.query<{p:{price:number}}>("SELECT to_jsonb(public.start_task_post('Research','Research project','Research',1000001,now()+interval '1 day')) AS p");
  expect(result.rows[0].p.price).toBe(1000001);
  for (const pricing_type of ['fixed','hourly']) {
    const config = {title:'Research',description:'Research project',category:'Research',pricing_type,fixed_price:'1000001',hourly_rate:'40',max_hours:'10000'};
    expect((await db.query<{c:{max_hours:string;fixed_price:string}}>('SELECT public.clean_task_configuration($1) AS c',[config])).rows[0].c).toMatchObject(pricing_type==='fixed'?{fixed_price:'1000001'}:{max_hours:'10000'});
  }
  await expect(db.query("SELECT public.start_task_post('Research','Research project','Research',4.99,now()+interval '1 day')")).rejects.toThrow('at least $5');
});
it('keeps card authorization and client-only posting protections', async () => {
  await db.exec(`UPDATE public.profiles SET payment_method_on_file=false WHERE user_id='${client}'`);
  await expect(post(50)).rejects.toThrow('Authorize a payment method');
  await db.exec(`UPDATE public.profiles SET payment_method_on_file=true WHERE user_id='${client}'`);
  await db.query("SELECT set_config('test.uid','',false)");
  await expect(post(50)).rejects.toThrow('Clients only');
});
