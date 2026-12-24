import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const client = '00000000-0000-4000-8000-000000000001';
const proClient = '00000000-0000-4000-8000-000000000002';
const worker = '00000000-0000-4000-8000-000000000003';
const otherWorker = '00000000-0000-4000-8000-000000000004';
const unverified = '00000000-0000-4000-8000-000000000005';
const freeClient = '00000000-0000-4000-8000-000000000006';
const freeWorker = '00000000-0000-4000-8000-000000000007';
let db: PGlite;
const as = (id: string) => db.query("SELECT set_config('app.user_id',$1,false)", [id]);
const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
const brief = 'x'.repeat(100);
const createQuote = (title = 'Rebuild onboarding', text = brief) =>
  one<{ id: string; featured: boolean }>("SELECT * FROM public.create_quote_request($1,'Design',$2,'Cut the drop-off during signup.','Figma screens and a prototype.')", [title, text]);
const send = (quote: string, threadWorker: string | null, body: string, amount: number | null = null) =>
  db.query('SELECT public.send_quote_message($1,$2,$3,$4)', [quote, threadWorker, body, amount]);
type Note = { user_id: string; kind: string; body: string; read_at: Date | null; cleared_at: Date | null };
const notes = async (quote: string) => (await db.query<Note>('SELECT * FROM public.quote_notifications WHERE quote_request_id=$1 ORDER BY user_id', [quote])).rows;

describe('favorite workers and quotation requests', () => {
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
      CREATE FUNCTION public.block_revoked_account() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE who uuid := nullif(to_jsonb(NEW)->>TG_ARGV[0],'')::uuid;
      BEGIN
        IF EXISTS(SELECT 1 FROM public.profiles p WHERE p.access_revoked AND (p.user_id=who OR p.user_id=(SELECT auth.uid()))) THEN RAISE EXCEPTION 'This account''s access has been revoked. Contact support.'; END IF;
        RETURN NEW;
      END $$;
      CREATE FUNCTION public.mark_all_worker_notifications_read() RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE FUNCTION public.clear_all_worker_notifications() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    `);
    await db.exec(readFileSync('drizzle/migrations/0075_favorites_quote_requests_quote_messages.sql', 'utf8'));
    await db.exec(`
      CREATE FUNCTION public.active_role(_user_id uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT role FROM public.user_roles WHERE user_id=_user_id LIMIT 1 $$;
      CREATE FUNCTION public.worker_pro_required() RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
    `);
    for (const file of ['0077_quotations_pro_only.sql', '0078_quotations_pro_only_all_roles.sql']) await db.exec(readFileSync(`drizzle/migrations/${file}`, 'utf8'));
    await db.exec(readFileSync('.lovable/sql/simplify_quotation_form.sql', 'utf8'));
    await db.exec(readFileSync('drizzle/migrations/0169_free_worker_quotation_access.sql', 'utf8'));
    await db.exec(`
      INSERT INTO public.profiles(user_id,name,plan,business_name,typical_needs,payout_ok) VALUES
        ('${client}','Main Client','pro','Acme','Design work',false),
        ('${freeClient}','Free Client','free','Initech','Admin work',false),
        ('${freeWorker}','Fred Free','free',NULL,NULL,true),
        ('${proClient}','Pro Client','pro','Globex','Research work',false),
        ('${worker}','Wendy Worker','pro',NULL,NULL,true),
        ('${otherWorker}','Oscar Worker','pro',NULL,NULL,true),
        ('${unverified}','Una Unverified','pro',NULL,NULL,false);
      INSERT INTO public.user_roles(user_id,role) VALUES ('${client}','client'),('${proClient}','client'),('${worker}','worker'),('${otherWorker}','worker'),('${unverified}','worker'),('${freeClient}','client'),('${freeWorker}','worker');
    `);
  });

  it('lets a client save and remove a worker, and nobody else', async () => {
    await as(client);
    expect((await one<{ r: boolean }>('SELECT public.set_favorite_worker($1,true) r', [worker])).r).toBe(true);
    await db.query('SELECT public.set_favorite_worker($1,true)', [worker]);
    expect((await one<{ n: number }>('SELECT count(*)::int n FROM public.favorite_workers WHERE client_id=$1', [client])).n).toBe(1);
    await expect(db.query('SELECT public.set_favorite_worker($1,true)', [proClient])).rejects.toThrow(/Worker not found/);
    await expect(db.query('SELECT public.set_favorite_worker($1,true)', [client])).rejects.toThrow(/yourself/);
    await as(worker);
    await expect(db.query('SELECT public.set_favorite_worker($1,true)', [otherWorker])).rejects.toThrow(/Only clients/);
    await as(client);
    await db.query('SELECT public.set_favorite_worker($1,false)', [worker]);
    expect((await one<{ n: number }>('SELECT count(*)::int n FROM public.favorite_workers')).n).toBe(0);
  });

  it('lets Free workers browse and reply while keeping Client quotations Pro-only', async () => {
    await as(freeClient);
    await expect(createQuote()).rejects.toThrow(/Pro plan/);
    await as(proClient);
    const quote = await createQuote('Market research study');
    expect(quote.featured).toBe(true);
    const center = async () => (await one<{ r: unknown[] }>('SELECT public.quote_center() r')).r;
    expect((await center()).length).toBeGreaterThan(0);
    await as(freeClient); expect(await center()).toEqual([]);
    await as(freeWorker);
    expect((await center()).length).toBeGreaterThan(0);
    await send(quote.id, null, 'I can do it');
    // A client who leaves Pro can no longer reply in a conversation.
    await as(worker);
    await send(quote.id, null, 'Happy to help.');
    await db.query("UPDATE public.profiles SET plan='free' WHERE user_id=$1", [proClient]);
    await as(proClient);
    await expect(send(quote.id, worker, 'Thanks')).rejects.toThrow(/Pro plan/);
    expect(await center()).toEqual([]);
    await db.query("UPDATE public.profiles SET plan='pro' WHERE user_id=$1", [proClient]);
  });

  it('needs a client and a detailed brief', async () => {
    await as(worker);
    await expect(createQuote()).rejects.toThrow(/Only clients/);
    await as(client);
    await expect(createQuote('Short brief', 'x'.repeat(99))).rejects.toThrow(/at least 100/);
    await expect(db.query("SELECT public.create_quote_request('Bad link test','Design',$1,'Cut the drop-off during signup.','Figma screens and a prototype.',NULL,NULL,NULL,NULL,'http://example.com')", [brief])).rejects.toThrow(/https/);
  });

  it('creates a quotation without category, goals, deliverables, budget or tags', async () => {
    await as(client);
    const quote = await one<{ category: string; goals: string; deliverables: string; budget_band: null; tags: string[] }>(
      "SELECT * FROM public.create_quote_request('Simplified quotation',NULL,$1,NULL,NULL)", [brief]);
    expect(quote).toMatchObject({ category: '', goals: '', deliverables: '', budget_band: null, tags: [] });
  });

  it('runs a two-way conversation with alerts for the other side', async () => {
    await as(client);
    const quote = (await createQuote('Conversation flow')).id;
    await expect(send(quote, worker, 'Hello?')).rejects.toThrow(/once a worker has responded/);
    await as(unverified);
    await expect(send(quote, null, 'I can do it')).rejects.toThrow(/payout verification/);
    await as(worker);
    await send(quote, null, 'I can do this in two weeks.', 1500.5);
    let list = await notes(quote);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ user_id: client, kind: 'quote_response' });
    expect(list[0].body).not.toContain('two weeks');
    await as(client);
    await send(quote, worker, 'Can you start Monday?', 999);
    const reply = await one<{ quoted_amount: string | null; worker_id: string }>("SELECT quoted_amount, worker_id FROM public.quote_messages WHERE quote_request_id=$1 AND sender_id=$2", [quote, client]);
    expect(reply).toMatchObject({ quoted_amount: null, worker_id: worker });
    list = await notes(quote);
    expect(list.map(n => [n.user_id, n.kind])).toEqual([[client, 'quote_response'], [worker, 'quote_reply']]);
    // A read alert comes back unread on the next message, without a second row.
    await db.query('UPDATE public.quote_notifications SET read_at=now(), cleared_at=now() WHERE user_id=$1', [client]);
    await as(worker);
    await send(quote, null, 'Yes, Monday works.');
    list = await notes(quote);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ user_id: client, read_at: null, cleared_at: null });
  });

  it('shows each side only its own conversations and never the client id', async () => {
    await as(client);
    const quote = (await createQuote('Visibility check')).id;
    await as(worker);
    await send(quote, null, 'My offer', 700);
    type Row = { id: string; mine: boolean; client_id?: string; threads: { worker_id: string; latest_amount: number | null }[] };
    const center = async () => (await one<{ r: Row[] }>('SELECT public.quote_center() r')).r.find(r => r.id === quote)!;
    await as(otherWorker);
    const seenByOther = await center();
    expect(seenByOther.threads).toEqual([]);
    expect(seenByOther.mine).toBe(false);
    expect('client_id' in seenByOther).toBe(false);
    await as(client);
    const seenByClient = await center();
    expect(seenByClient.mine).toBe(true);
    expect(seenByClient.threads).toHaveLength(1);
    expect(seenByClient.threads[0]).toMatchObject({ worker_id: worker, latest_amount: 700 });
  });

  it('lets only the client close a request, which then becomes read-only', async () => {
    await as(client);
    const quote = (await createQuote('Closing check')).id;
    await as(worker);
    await send(quote, null, 'Interested');
    await expect(db.query('SELECT public.close_quote_request($1)', [quote])).rejects.toThrow(/Only the client/);
    await as(client);
    await db.query('SELECT public.close_quote_request($1)', [quote]);
    await expect(send(quote, worker, 'Still there?')).rejects.toThrow(/closed/);
    await as(otherWorker);
    await expect(send(quote, null, 'Late offer')).rejects.toThrow(/closed/);
    const visible = (await one<{ r: { id: string }[] }>('SELECT public.quote_center() r')).r.some(r => r.id === quote);
    expect(visible).toBe(false);
  });

  it('blocks revoked accounts and covers quotation alerts in Mark all read and Clear all', async () => {
    await as(worker);
    await db.query('SELECT public.mark_all_worker_notifications_read()');
    expect((await one<{ n: number }>('SELECT count(*)::int n FROM public.quote_notifications WHERE user_id=$1 AND read_at IS NULL', [worker])).n).toBe(0);
    await db.query('SELECT public.clear_all_worker_notifications()');
    expect((await one<{ n: number }>('SELECT count(*)::int n FROM public.quote_notifications WHERE user_id=$1 AND cleared_at IS NULL', [worker])).n).toBe(0);
    await db.query('UPDATE public.profiles SET access_revoked=true WHERE user_id=$1', [proClient]);
    await as(proClient);
    await expect(createQuote('Revoked account')).rejects.toThrow(/revoked/);
  });
});
