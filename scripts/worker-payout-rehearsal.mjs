// Only a new disposable, locally migrated test cluster with stub auth and no real users.
import postgres from 'postgres';
import assert from 'node:assert/strict';

const url = process.env.SUPABASE_DB_URL;
if (!/^postgres:\/\/postgres@127\.0\.0\.1:56487\/ffo[0-9]+$/.test(url ?? '')) throw Error('Local fixture only');
const sql = postgres(url, { max: 4 });
const uid = '22222222-2222-4222-8222-222222222222';
const good = { country: 'IN', state: 'Goa', mode: 'live', enabled: true, identity: 'approved', method: 'created' };
const gate = async () => (await sql`select worker_payout_verified(${uid}) as ok`)[0].ok;
const check = async (operation, version = 0, fields = good) => sql.begin(async tx => {
  await tx`set local role service_role`;
  return Number((await tx`select worker_payout_check(${uid},'biz_Test',${operation},${version},${tx.json(fields)}) as v`)[0].v);
});

try {
  assert.equal((await sql`select live_money_enabled() as enabled`)[0].enabled, false);
  assert.equal((await sql`select count(*)::int as n from auth.users where email <> 'fixture@example.invalid'`)[0].n, 0);
  await sql.begin(async tx => {
    // Simulate Supabase grants, profile access and the request JWT in this disposable bootstrap only.
    await tx`create policy rehearsal_service on profiles to service_role using (true) with check (true)`;
    await tx`grant usage on schema public,auth to service_role`;
    await tx`grant select,update on profiles to service_role`;
    await tx`create or replace function auth.role() returns text language sql as $$select 'service_role'::text$$`;
    await tx`alter table auth.users disable trigger user`;
    await tx`insert into auth.users(id,email,raw_user_meta_data) values(${uid},'isolated@example.invalid','{}')`;
    await tx`alter table auth.users enable trigger user`;
    await tx`insert into profiles(user_id,name,email) values(${uid},'QA','isolated@example.invalid')`;
    await tx`insert into user_roles(user_id,role) values(${uid},'worker') on conflict do nothing`;
    await tx`insert into payout_country_checks(country,has_any,has_bank,last_outcome,answered_at,expires_at,attempted_at)
      values('IN',true,true,'answered',now(),now()+interval '1 day',now())`;
    await tx`update profiles set country='IN',state='Goa',whop_account_id='biz_Test',whop_live_account_confirmed=true,
      whop_account_environment='live',whop_verification_status='approved',identity_verification_status='verified',
      payout_method_saved_at=now()-interval '365 days' where user_id=${uid}`;
  });
  for (const role of ['anon','authenticated','service_role']) {
    const [row] = await sql`select has_function_privilege(${role},'worker_payout_check(uuid,text,text,bigint,jsonb)','execute') ok`;
    assert.equal(row.ok, role === 'service_role');
  }
  const wallet = async () => (await sql`select wallet_balance from profiles where user_id=${uid}`)[0].wallet_balance;
  const before = await wallet();
  assert.equal(await gate(), false);
  const refresh = async fields => {
    const v = await check('begin');
    assert.ok(v > 0);
    assert.equal(await gate(), false);
    assert.equal(await check('finish', v, fields), v);
  };
  await refresh(good);
  assert.equal(await gate(), true);
  await sql`update profiles set payout_check_started_at=now()-interval '365 days',payout_method_saved_at=now()-interval '365 days' where user_id=${uid}`;
  assert.equal(await gate(), false);
  await refresh({ ...good, enabled: false });
  assert.equal(await gate(), false);
  assert.equal((await sql`select worker_whop_approved(${uid}) ok`)[0].ok, true);
  await refresh({ ...good, method: null });
  assert.equal(await gate(), false);
  await refresh({ ...good, method: 'active' });
  assert.equal(await gate(), true);
  await sql`select set_whop_financial_hold('account:biz_Test',${uid},null,true,'Provider restriction')`;
  assert.equal(await gate(), false);
  const [older, newer] = (await Promise.all([check('begin'), check('begin')])).sort((a,b) => a-b);
  assert.equal(newer, older + 1);
  assert.equal(await check('finish', newer, { ...good, enabled: false }), newer);
  assert.equal(await check('finish', older), 0);
  assert.equal(await gate(), false);
  await refresh(good);
  const pending = await check('begin');
  // Hold the deletion transaction open while another connection submits the stale result.
  let late;
  const deleted = await sql.begin(async tx => {
    await tx`set local role service_role`;
    const [row] = await tx`select worker_payout_check(${uid},'biz_Test','delete',0,'{}') v`;
    late = check('finish', pending);
    await tx`select pg_sleep(0.05)`;
    return Number(row.v);
  });
  assert.equal(deleted, pending + 1);
  assert.equal(await late, 0);
  assert.equal(await check('delete'), deleted);
  assert.equal(await check('event'), 0);
  assert.equal(await check('begin'), 0);
  assert.equal(await check('adopt', deleted, { id: 'biz_Other', mode: 'live' }), 0);
  await assert.rejects(sql`update profiles set whop_live_account_confirmed=true where user_id=${uid}`, /recovery/);
  assert.equal(await gate(), false);
  assert.equal(await wallet(), before);
  assert.equal((await sql`select live_money_enabled() as enabled`)[0].enabled, false);
  console.log('PASS provider restrictions, freshness, hold, parallel refreshes, deletion, duplicate, delayed event, recovery denial, wallet and lock');
} finally {
  await sql.end();
}
