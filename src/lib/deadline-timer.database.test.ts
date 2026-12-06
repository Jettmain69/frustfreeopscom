import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const migration = readFileSync('drizzle/migrations/0093_deadline_timer_plan_activation_dispute_phase_alerts.sql', 'utf8');
let db: PGlite;
const lockedUntil = async (deadline: string) => {
  const { rows: [task] } = await db.query<{ id: string }>(`INSERT INTO public.tasks(status, deadline) VALUES('open', now() + interval '${deadline}') RETURNING id`);
  const { rows } = await db.query<{ ok: boolean }>(
    `UPDATE public.tasks SET status='locked', lock_expires_at = now() + interval '24 hours' WHERE id = $1
     RETURNING lock_expires_at = GREATEST(deadline, now() + interval '24 hours') AS ok`, [task.id]);
  return rows[0].ok;
};

describe('work timer follows the task deadline', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE TABLE public.tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), status text, deadline timestamptz, lock_expires_at timestamptz);`);
    const start = migration.indexOf('CREATE OR REPLACE FUNCTION public.align_lock_with_deadline()');
    const end = migration.indexOf('REVOKE EXECUTE ON FUNCTION public.align_lock_with_deadline()');
    await db.exec(migration.slice(start, end));
  });
  it('runs until the deadline when the deadline is days away, not a flat 24 hours', async () => expect(await lockedUntil('6 days')).toBe(true));
  it('keeps the 24-hour window when the deadline is sooner (the screen then counts down to the deadline)', async () => expect(await lockedUntil('1 hour')).toBe(true));
});
