import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const member = '11111111-1111-1111-1111-111111111111';
const staff = '22222222-2222-2222-2222-222222222222';
const task = '33333333-3333-3333-3333-333333333333';

async function setup() {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA net;
    CREATE TABLE net.calls(url text, body jsonb, headers jsonb);
    CREATE FUNCTION net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net.calls VALUES (url, body, headers); SELECT 1::bigint $$;
    CREATE TABLE public.push_config(id boolean PRIMARY KEY DEFAULT true, dispatch_token text NOT NULL, function_url text NOT NULL);
    INSERT INTO public.push_config(dispatch_token, function_url) VALUES ('secret', 'https://example.test/send-push');
    CREATE TABLE public.worker_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), worker_id uuid, task_id uuid, kind text, title text, body text, created_at timestamptz DEFAULT now(), read_at timestamptz, cleared_at timestamptz, UNIQUE(worker_id, task_id, kind));
    CREATE TABLE public.quote_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, kind text, title text, body text, created_at timestamptz DEFAULT now(), read_at timestamptz, cleared_at timestamptz);
    CREATE TABLE public.direct_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), member_id uuid, sender_id uuid, from_staff boolean, body text, created_at timestamptz DEFAULT now(), read_at timestamptz);
    CREATE TABLE public.support_tickets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, ticket_code text, subject text);
    CREATE TABLE public.support_ticket_replies(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id uuid, author_id uuid, body text);`);
  await db.exec(readFileSync('drizzle/migrations/0122_email_copies_of_notifications.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0123_email_burst_rule_only_for_chat_alerts.sql', 'utf8'));
  const sources = async () => (await db.query<{ source: string }>(`SELECT body->>'source' AS source FROM net.calls ORDER BY ctid`)).rows.map((r) => r.source);
  return { db, sources };
}

describe('email copies of notifications', () => {
  it('emails a new notification once, and not again when it is only read or cleared', async () => {
    const { db, sources } = await setup();
    try {
      await db.exec(`INSERT INTO worker_notifications(worker_id,task_id,kind,title,body) VALUES ('${member}','${task}','worker_interested','Logo','A worker is interested.');
        UPDATE worker_notifications SET cleared_at = now();
        UPDATE worker_notifications SET read_at = now();`);
      expect(await sources()).toEqual(['task']);
      const { rows } = await db.query<{ url: string; id: string; token: string; keys: string }>(`SELECT url, body->>'id' AS id, headers->>'x-push-token' AS token, (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(body) k) AS keys FROM net.calls`);
      // Only the row id travels: the address and the wording are never in the request.
      expect(rows[0].keys).toBe('id,source');
      expect(rows[0].token).toBe('secret');
      expect(rows[0].url).toContain('/send-notification-email');
    } finally { await db.close(); }
  });

  it('sends one email for a burst of chat messages, and a new one after it was read or 30 minutes passed', async () => {
    const { db, sources } = await setup();
    const refire = `INSERT INTO worker_notifications(worker_id,task_id,kind,title,body) VALUES ('${member}','${task}','new_message','Logo','Asha sent you a message.')
      ON CONFLICT (worker_id,task_id,kind) DO UPDATE SET read_at=NULL, created_at=clock_timestamp(), body=EXCLUDED.body`;
    try {
      await db.exec(refire);
      await db.exec(refire);
      await db.exec(refire);
      expect(await sources()).toEqual(['task']);
      await db.exec(`UPDATE worker_notifications SET read_at = now()`);
      await db.exec(refire);
      expect(await sources()).toEqual(['task', 'task']);
      await db.exec(`UPDATE worker_notifications SET created_at = now() - interval '31 minutes'`);
      await db.exec(refire);
      expect(await sources()).toEqual(['task', 'task', 'task']);
      await db.exec(`UPDATE worker_notifications SET created_at = now() - interval '29 minutes'`);
      await db.exec(refire);
      expect(await sources()).toEqual(['task', 'task', 'task']);
    } finally { await db.close(); }
  });

  it('emails quotation alerts, team messages and support replies only to the member they are for', async () => {
    const { db, sources } = await setup();
    try {
      await db.exec(`INSERT INTO quote_notifications(user_id,kind,title,body) VALUES ('${member}','quote_reply','Website','A worker replied.');
        INSERT INTO direct_messages(member_id,sender_id,from_staff,body) VALUES ('${member}','${staff}',true,'Warning');
        INSERT INTO direct_messages(member_id,sender_id,from_staff,body) VALUES ('${member}','${member}',false,'My reply');
        INSERT INTO support_tickets(id,user_id,ticket_code,subject) VALUES ('${task}','${member}','FFO-1','Payout');
        INSERT INTO support_ticket_replies(ticket_id,author_id,body) VALUES ('${task}','${staff}','We are on it');
        INSERT INTO support_ticket_replies(ticket_id,author_id,body) VALUES ('${task}','${member}','Thanks');
        INSERT INTO support_ticket_replies(ticket_id,author_id,body) VALUES (gen_random_uuid(),'${staff}','No such ticket');`);
      expect(await sources()).toEqual(['quote', 'direct', 'support']);
    } finally { await db.close(); }
  });

  it('always emails a different alert, even right after an unread chat alert', async () => {
    const { db, sources } = await setup();
    try {
      await db.exec(`INSERT INTO quote_notifications(user_id,kind,title,body) VALUES ('${member}','quote_reply','Website','The client replied.');
        UPDATE quote_notifications SET kind='quote_accepted', body='Your quote was accepted.', created_at=clock_timestamp(), read_at=NULL;
        INSERT INTO worker_notifications(worker_id,task_id,kind,title,body) VALUES ('${member}','${task}','work_submitted','Logo','Work was submitted.');
        UPDATE worker_notifications SET body='Work was submitted again.', created_at=clock_timestamp();`);
      expect(await sources()).toEqual(['quote', 'quote', 'task', 'task']);
    } finally { await db.close(); }
  });

  it('never blocks the notification when the email request cannot be made', async () => {
    const { db } = await setup();
    try {
      await db.exec(`DROP FUNCTION net.http_post(text, jsonb, jsonb, int);
        INSERT INTO worker_notifications(worker_id,task_id,kind,title,body) VALUES ('${member}','${task}','work_submitted','Logo','Work was submitted.');`);
      const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM worker_notifications');
      expect(rows[0].n).toBe(1);
    } finally { await db.close(); }
  });
});
