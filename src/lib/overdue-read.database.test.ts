import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('client overdue read status', () => {
  it('marks only the signed-in client’s overdue tasks without changing work status', async () => {
    const db = new PGlite();
    try {
      await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
        CREATE TABLE public.tasks(id uuid PRIMARY KEY,client_id uuid,status text,expired_at timestamptz,revision_note text,lock_expires_at timestamptz,deadline timestamptz);`);
      await db.exec(readFileSync('drizzle/migrations/0116_client_overdue_read_status.sql','utf8'));
      const owner = '11111111-1111-1111-1111-111111111111';
      await db.exec(`SELECT set_config('test.uid','${owner}',false);
        INSERT INTO tasks VALUES
        ('00000000-0000-0000-0000-000000000001','${owner}','locked',NULL,NULL,now()-interval '1 hour',NULL),
        ('00000000-0000-0000-0000-000000000002','22222222-2222-2222-2222-222222222222','locked',NULL,NULL,now()-interval '1 hour',NULL),
        ('00000000-0000-0000-0000-000000000003','${owner}','submitted',NULL,NULL,now()-interval '1 hour',NULL),
        ('00000000-0000-0000-0000-000000000004','${owner}','locked',NULL,NULL,now()+interval '1 hour',NULL),
        ('00000000-0000-0000-0000-000000000005','${owner}','taken_down',now()-interval '1 hour',NULL,NULL,NULL);
        SELECT mark_overdue_tasks_read(ARRAY(SELECT id FROM tasks));`);
      const { rows } = await db.query<{id:string,status:string,seen:boolean}>('SELECT id,status,client_overdue_read_at IS NOT NULL AS seen FROM tasks ORDER BY id');
      expect(rows.map(r=>r.seen)).toEqual([true,false,false,false,true]);
      expect(rows.map(r=>r.status)).toEqual(['locked','locked','submitted','locked','taken_down']);
      await db.exec("SELECT set_config('test.uid','',false)");
      await expect(db.query('SELECT mark_overdue_tasks_read(ARRAY[]::uuid[])')).rejects.toThrow('Sign in required');
    } finally { await db.close(); }
  });
});
