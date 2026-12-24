import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const anna = '00000000-0000-4000-8000-000000000003';
const ben = '00000000-0000-4000-8000-000000000004';
const cara = '00000000-0000-4000-8000-000000000005';
const otherClient = '00000000-0000-4000-8000-000000000006';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const details = 'Logo, colour palette and two rounds of changes.';
const createQuote = (title: string) =>
  one<{ id: string }>("SELECT * FROM public.create_quote_request($1,'Design',$2,'Cut the drop-off during signup.','Figma screens and a prototype.')", [title, 'x'.repeat(100)]);
type Offer = { id: string; status: string; amount: string; worker_id: string };
const quote = (request: string, amount: number, text = details) => one<Offer>('SELECT * FROM public.submit_quote_offer($1,$2,$3)', [request, amount, text]);
const decide = (offer: string, accept: boolean) => one<Offer>('SELECT * FROM public.decide_quote_offer($1,$2)', [offer, accept]);
const offers = async (request: string) => (await db.query<Offer>('SELECT * FROM public.quote_offers WHERE quote_request_id=$1 ORDER BY worker_id', [request])).rows;
const note = (user: string, request: string) => one<{ kind: string }>('SELECT kind FROM public.quote_notifications WHERE user_id=$1 AND quote_request_id=$2', [user, request]);

describe('quotes on a quotation request', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
      CREATE TABLE public.profiles(user_id uuid PRIMARY KEY,name text,avatar_url text,plan text NOT NULL DEFAULT 'free',business_name text,typical_needs text,access_revoked boolean NOT NULL DEFAULT false,payout_ok boolean NOT NULL DEFAULT false);
      CREATE TABLE public.user_roles(user_id uuid,role text);
      CREATE TABLE public.worker_notifications(worker_id uuid,read_at timestamptz,cleared_at timestamptz);
      CREATE TABLE public.verification_reminders(user_id uuid,read_at timestamptz,cleared_at timestamptz);
      CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
      CREATE FUNCTION public.is_secure_link(_url text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT _url ~* '^https://' $$;
      CREATE FUNCTION public.normalized_task_tags(_tags text[]) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT _tags $$;
      CREATE FUNCTION public.worker_payout_verified(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce((SELECT payout_ok FROM public.profiles WHERE user_id=_user_id),false) $$;
      CREATE FUNCTION public.block_revoked_account() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
      CREATE FUNCTION public.mark_all_worker_notifications_read() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE FUNCTION public.clear_all_worker_notifications() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    `);
    await db.exec(readFileSync('drizzle/migrations/0075_favorites_quote_requests_quote_messages.sql', 'utf8'));
    await db.exec(`
      CREATE FUNCTION public.active_role(_user_id uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT role FROM public.user_roles WHERE user_id=_user_id LIMIT 1 $$;
      CREATE FUNCTION public.worker_pro_required() RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
    `);
    for (const file of ['0077_quotations_pro_only.sql', '0078_quotations_pro_only_all_roles.sql', '0086_quote_offers_accept_reject.sql']) await db.exec(readFileSync(`drizzle/migrations/${file}`, 'utf8'));
    // The payment step (0088) adds these two columns; the list reads them.
    await db.exec('ALTER TABLE public.quote_offers ADD COLUMN post_id uuid, ADD COLUMN task_id uuid;');
    await db.exec(readFileSync('drizzle/migrations/0089_quote_offer_price_cap_and_status.sql', 'utf8'));
    const budgetSql=readFileSync('drizzle/migrations/0120_remove_task_budget_upper_limits.sql','utf8');
    await db.exec(budgetSql.slice(budgetSql.indexOf('-- Quotation and re-opening prices'),budgetSql.indexOf('DO $$ DECLARE d text; BEGIN',budgetSql.indexOf('-- Quotation and re-opening prices'))).replace("d:=pg_get_functiondef(sig::regprocedure);","IF to_regprocedure(sig) IS NULL THEN CONTINUE; END IF; d:=pg_get_functiondef(sig::regprocedure);"));
    const msgBlock = budgetSql.slice(budgetSql.indexOf("d:=pg_get_functiondef('public.send_quote_message"));
    await db.exec(`DO $$ DECLARE d text; BEGIN ${msgBlock}`);
    await db.exec(readFileSync('drizzle/migrations/0121_reject_nonfinite_quote_message_amount.sql', 'utf8'));
    await db.exec(readFileSync('drizzle/migrations/0169_free_worker_quotation_access.sql', 'utf8'));
    await db.exec(readFileSync('drizzle/migrations/0170_protect_client_quotation_capacity.sql', 'utf8'));
    await db.exec(`
      INSERT INTO public.profiles(user_id,name,plan,business_name,typical_needs,payout_ok) VALUES
        ('${client}','Main Client','pro','Acme','Design work',false),
        ('${otherClient}','Other Client','pro','Globex','Research work',false),
        ('${anna}','Anna','free',NULL,NULL,true),('${ben}','Ben','free',NULL,NULL,true),('${cara}','Cara','free',NULL,NULL,true);
      INSERT INTO public.user_roles(user_id,role) VALUES ('${client}','client'),('${otherClient}','client'),('${anna}','worker'),('${ben}','worker'),('${cara}','worker');
    `);
  });

  it('lets several Free workers quote on the same request and shows the client every quote', async () => {
    await as(client);
    const request = (await createQuote('Brand refresh')).id;
    await as(anna); await quote(request, 150);
    await as(ben); await quote(request, 120.5);
    await as(cara); await quote(request, 200);
    type Row = { id: string; threads: { worker_id: string; offer_status: string; offer_amount: number }[] };
    const center = async () => (await one<{ r: Row[] }>('SELECT public.quote_center() r')).r.find(r => r.id === request)!;
    // A worker sees only their own quote.
    expect((await center()).threads.map(t => t.worker_id)).toEqual([cara]);
    await as(client);
    const seen = (await center()).threads;
    expect(seen.map(t => t.worker_id).sort()).toEqual([anna, ben, cara]);
    expect(seen.every(t => t.offer_status === 'pending')).toBe(true);
    expect((await note(client, request))).toBeTruthy();
  });

  it('does not unlock client decisions or private offers by switching a downgraded client to Worker', async () => {
    await as(client);
    const request = (await createQuote('Role switch guard')).id;
    await as(anna); const offer = await quote(request, 100);
    await db.query("UPDATE public.profiles SET plan='free' WHERE user_id=$1", [client]);
    await db.query("UPDATE public.user_roles SET role='worker' WHERE user_id=$1", [client]);
    await as(client);
    expect((await one<{ r: { id: string }[] }>('SELECT public.quote_center() r')).r.some(r => r.id === request)).toBe(false);
    await expect(decide(offer.id, true)).rejects.toThrow(/Pro plan/);
    await expect(db.query("SELECT public.send_quote_message($1,$2,'Client reply')", [request, anna])).rejects.toThrow(/Client Pro required/);
    await db.query("UPDATE public.user_roles SET role='client' WHERE user_id=$1", [client]);
    await db.query("UPDATE public.profiles SET plan='pro' WHERE user_id=$1", [client]);
    expect((await decide(offer.id, false)).status).toBe('rejected');
  });

  it('keeps one quote per worker, which can be updated until the client decides', async () => {
    await as(client);
    const request = (await createQuote('Update check')).id;
    await as(anna);
    const first = await quote(request, 150);
    const second = await quote(request, 140);
    expect(second.id).toBe(first.id);
    expect(Number(second.amount)).toBe(140);
    await as(client);
    await decide(first.id, false);
    await as(anna);
    await expect(quote(request, 130)).rejects.toThrow(/already decided/);
  });

  it('accepts high-budget quotes but refuses invalid amounts, missing details and the client', async () => {
    await as(client);
    const request = (await createQuote('Limits check')).id;
    await expect(quote(request, 100)).rejects.toThrow(/own request/);
    await as(anna);
    expect(Number((await quote(request, 40000)).amount)).toBe(40000);
    await expect(quote(request, 0)).rejects.toThrow(/positive quote/);
    await expect(quote(request, 100, 'too short')).rejects.toThrow(/20 to 5,000/);
  });

  it('rejecting one quote keeps the request open for the others', async () => {
    await as(client);
    const request = (await createQuote('Reject check')).id;
    await as(anna); const a = await quote(request, 150);
    await as(ben); const b = await quote(request, 160);
    // Only the client who owns the request decides.
    await expect(decide(a.id, true)).rejects.toThrow(/not found/);
    await as(otherClient);
    await expect(decide(a.id, true)).rejects.toThrow(/not found/);
    await as(client);
    expect((await decide(a.id, false)).status).toBe('rejected');
    expect((await note(anna, request)).kind).toBe('quote_rejected');
    expect((await one<{ status: string }>('SELECT status FROM public.quote_requests WHERE id=$1', [request])).status).toBe('open');
    expect((await offers(request)).find(o => o.id === b.id)!.status).toBe('pending');
    await as(cara);
    expect((await quote(request, 170)).status).toBe('pending');
  });

  it('accepting one quote rejects the rest, closes the request and keeps only that conversation open', async () => {
    await as(client);
    const request = (await createQuote('Accept check')).id;
    await as(anna); const a = await quote(request, 150);
    await as(ben); const b = await quote(request, 160);
    await as(cara); await quote(request, 170);
    await as(client);
    expect((await decide(b.id, true)).status).toBe('accepted');
    expect((await offers(request)).map(o => o.status)).toEqual(['rejected', 'accepted', 'rejected']);
    expect((await note(ben, request)).kind).toBe('quote_accepted');
    expect((await note(anna, request)).kind).toBe('quote_rejected');
    expect((await note(cara, request)).kind).toBe('quote_rejected');
    const closed = await one<{ status: string; accepted_worker_id: string }>('SELECT status, accepted_worker_id FROM public.quote_requests WHERE id=$1', [request]);
    expect(closed).toMatchObject({ status: 'closed', accepted_worker_id: ben });
    // No second decision, no new quotes.
    await expect(decide(a.id, true)).rejects.toThrow(/closed/);
    await as(anna);
    await expect(quote(request, 100)).rejects.toThrow(/closed/);
    await expect(db.query('SELECT public.send_quote_message($1,NULL,$2,NULL)', [request, 'Still there?'])).rejects.toThrow(/closed/);
    // The client and the accepted worker can still talk.
    await as(ben);
    await db.query('SELECT public.send_quote_message($1,NULL,$2,NULL)', [request, 'Thank you, ready when you are.']);
    await as(client);
    await db.query('SELECT public.send_quote_message($1,$2,$3,NULL)', [request, ben, 'Paying now.']);
    await expect(db.query('SELECT public.send_quote_message($1,$2,$3,NULL)', [request, anna, 'Sorry'])).rejects.toThrow(/closed/);
  });

  it('accepts large positive quote message amounts and rejects NaN, Infinity and zero', async () => {
    await as(client);
    const request = (await createQuote('Finite amount check')).id;
    await as(anna);
    await db.query('SELECT public.send_quote_message($1,NULL,$2,$3)', [request, 'Large scope quote', 2500000]);
    for (const bad of ['NaN', 'Infinity', '-Infinity', '0', '-50']) {
      await expect(db.query('SELECT public.send_quote_message($1,NULL,$2,$3::numeric)', [request, 'Invalid quote', bad])).rejects.toThrow(/positive quote/);
    }
  });
});
