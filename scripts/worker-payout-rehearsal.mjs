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
  for (const role of ['anon','authenticated']) {
    await assert.rejects(sql.begin(async tx => {
      await tx.unsafe('set local role ' + role);
      await tx`select worker_payout_check(${uid},'biz_Test','begin',0,'{}')`;
    }), e => e.code === '42501');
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
  await sql`update profiles set payout_check_started_at=now()-interval '10 minutes' where user_id=${uid}`;
  assert.equal(await gate(), false);
  await refresh(good);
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
  const service = fn => sql.begin(async tx => {
    await tx`set local role service_role`;
    return fn(tx);
  });
  const accountHold = tx => tx`select set_whop_financial_hold('account:biz_Test',${uid},null,true,'Independent account restriction')`;
  const revision = async () => (await sql`select hold_revision from whop_financial_holds where reference='account:biz_Test' and active`)[0]?.hold_revision;
  const release = async token => sql`select release_reviewed_account_hold('account:biz_Test',${token},'Synthetic authorised review')`;
  const oldRelease = () => service(tx => tx`select set_whop_financial_hold('account:biz_Test',${uid},null,false,'Legacy account approval')`);
  const oldApproval = () => service(tx => tx`update profiles set whop_verification_status='approved',
    identity_verification_status='verified',whop_verified_at=now() where user_id=${uid}`);
  const oldStatus = () => service(tx => tx`update profiles set whop_live_account_confirmed=true,whop_verification_status='approved',
    identity_verification_status='verified',payout_method_saved_at=now() where user_id=${uid}`);
  const oldDelete = () => service(tx => tx`update profiles set whop_live_account_confirmed=false,whop_verification_status='rejected',
    identity_verification_status='unverified',whop_verified_at=null,payout_method_saved_at=null where user_id=${uid}`);
  const assignment = () => sql`insert into quote_requests(client_id,title,category,brief,goals,deliverables,accepted_worker_id)
    values(${uid},'Local verification','Test','Synthetic project brief only','Fixture','Fixture',${uid})`;
  await assert.rejects(assignment(), /Current worker payout clearance required/);
  const first = await revision();
  assert.ok(first);
  await assert.rejects(oldRelease(), /authorised/);
  await assert.rejects(service(tx => tx`update whop_financial_holds set active=false`), /permission denied/);
  await assert.rejects(service(tx => tx`select release_reviewed_account_hold('account:biz_Test',${first},'Legacy account approval')`), /permission denied/);
  await assert.rejects(service(tx => tx`select write_hold_internal('account:biz_Test',${uid},null,false,'Legacy account approval')`), /permission denied/);
  await refresh(good);
  assert.equal(await revision(), first);
  assert.equal(await gate(), false);
  await release(first);
  assert.equal(await gate(), false);
  await refresh(good);
  assert.equal(await gate(), true);

  // Pause the independent writer before commit. The old response must lose even
  // when it entered PostgreSQL before the hold transaction committed.
  const started = await check('begin');
  let stale;
  await service(async tx => {
    await accountHold(tx);
    stale = check('finish', started);
    await tx`select pg_sleep(0.05)`;
  });
  assert.equal(await stale, 0);
  const second = await revision();
  assert.ok(second && second !== first);
  await assert.rejects(release(first), /revision required/);
  assert.equal(await gate(), false);
  await check('begin'); // timeout, no finish
  assert.equal(await revision(), second);
  assert.equal(await gate(), false);
  await release(second);
  await refresh(good);
  await service(accountHold); // reverse ordering
  assert.equal(await gate(), false);
  await assert.rejects(oldDelete(), /payout transition/);
  await assert.rejects(oldStatus(), /payout transition/);
  await assert.rejects(oldRelease(), /authorised/);
  assert.equal(await gate(), false);
  await release(await revision());

  await refresh({ ...good, identity: 'rejected' });
  await assert.rejects(oldApproval(), /payout transition/);
  await assert.rejects(oldStatus(), /payout transition/);
  await assert.rejects(oldRelease(), /authorised/);
  assert.equal(await gate(), false);
  assert.equal((await sql`select whop_verification_status from profiles where user_id=${uid}`)[0].whop_verification_status, 'rejected');

  const dispute = (active, expected = null) => service(async tx =>
    (await tx`select transition_whop_dispute('provider:dspt_test',${uid},null,${active},'Synthetic provider verification',${expected}) token`)[0].token);
  const token = await dispute(true);
  await refresh(good);
  assert.equal(await gate(), false);
  await assert.rejects(sql`select assert_worker_financial_clearance(${uid})`, /restricted funds/);
  const next = await dispute(true);
  await assert.rejects(dispute(false, token), /restriction changed/);
  await dispute(false, next);
  await sql`select assert_worker_financial_clearance(${uid})`;

  const coordinated = { ...good, coordinate: true, reuse: true };
  const sessions = await Promise.all(Array.from({ length: 4 }, () => check('begin', 0, coordinated)));
  const leader = sessions.find(v => v > 0);
  assert.ok(leader);
  assert.equal(sessions.filter(v => v === -leader).length, 3);
  assert.equal(await check('finish', leader), leader);
  assert.equal(await check('begin', 0, coordinated), -leader);
  assert.equal(await gate(), true);
  const preTimeout = await check('begin');
  await sql`update profiles set payout_check_started_at=clock_timestamp()-interval '121 seconds' where user_id=${uid}`;
  const recovered = await check('begin', 0, coordinated);
  assert.ok(recovered > preTimeout);
  assert.equal(await check('finish', preTimeout), 0);
  assert.equal(await check('finish', recovered), recovered);
  assert.equal(await gate(), true);
  const delayed = await check('begin');
  const event = await check('event');
  assert.ok(event > delayed);
  assert.equal(await check('finish', delayed), 0);
  assert.equal(await check('finish', event, { ...good, enabled: false }), event);
  assert.equal(await gate(), false);
  await assert.rejects(oldApproval(), /payout transition/);

  const claim = async () => (await service(tx => tx`select claim_worker_safety_event('fixture_delete','account.deleted',now(),'fixture_hash','biz_Parent','biz_Test') ok`))[0].ok;
  assert.equal(await claim(), true);
  assert.equal(await claim(), false);
  assert.equal((await sql`select safety_account from whop_event_receipts where event_id='fixture_delete'`)[0].safety_account, 'biz_Test');
  await service(tx => tx`select finish_whop_event('fixture_delete',false)`);
  assert.equal(await claim(), true);
  console.log('PASS mixed writers, independent holds in both orders, stale releases, dispute isolation, four sessions and duplicate claims');
  const [older, newer] = (await Promise.all([check('begin'), check('begin')])).sort((a,b) => a-b);
  assert.equal(newer, older + 1);
  assert.equal(await check('finish', newer, { ...good, enabled: false }), newer);
  assert.equal(await check('finish', older), 0);
  assert.equal(await gate(), false);
  await refresh(good);
  await assignment();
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
  await service(tx => tx`select finish_whop_event('fixture_delete',true)`);
  assert.equal(await claim(), false);
  await assert.rejects(oldApproval(), /payout transition/);
  await assert.rejects(oldStatus(), /recovery/);
  await assert.rejects(oldRelease(), /authorised/);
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
