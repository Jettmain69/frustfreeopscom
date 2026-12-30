# Worker eligibility review for migration 0199

## Evidence and policy

The reference is main at `825a03554a77b60c206714370c9a95a64e10a74f`. Synthetic pre-change checks returned eligible for an approved account with payouts disabled, allowed an older status result to undo deletion and accepted a year-old saved timestamp. A failed method lookup returned verified with the old timestamp. The UI and SQL relied on presence of a timestamp, ignored account clearance and lacked an ordering check on profile writes.

Whop API v1 OpenAPI, operation listPayoutMethods, GET `/payouts/methods`, describes created as saved, active as previously paid through and broken as disabled after failure. Status can change. The provider specifies no validity period for cached results in that contract. Request the owning account only, explicitly exclude bill-pay recipients and finish cursor traversal before choosing a usable default or the first usable entry. A failed page, repeated ID, conflicting owner or multiple usable defaults invalidate the lookup. The existing reader fails closed at 20 pages or 25 seconds. The owning account filter is essential because normal method rows omit ownership. Withdrawals perform their own account and destination reads before reservation.

A successful check is usable for less than one existing ACCOUNT_REFRESH_MS period (10 minutes) from database start time. This bounds exposure to a missed webhook to one normal account polling cycle. Visible settled sessions renew one existing fallback poll early. Every new check immediately invalidates previous evidence, including on timeout. This is bounded caching. A silent change at Whop can remain undetected until the next check or expiry. Offline workers lose new-work eligibility when evidence expires, including for client selection. No bank re-entry is needed on successful revalidation. The country cache keeps its separate policy. Keep the SQL interval aligned with ACCOUNT_REFRESH_MS.

The service-only RPC serializes short writes in financial-hold lock order. Each begin invalidates earlier versions. Completion checks the worker, link, version, state, environment and age. A deletion atomically marks the exact live link deleted, removes confirmation and records an account hold. Repeated deletion is idempotent. Ordinary starts, delayed updates and older completions cannot reactivate it. Legacy unconfirmed rejected links require review too. Recovery requires separately authorised ownership and identity review, a new audited DBA procedure preserving the deleted link history and a fresh provider check. There is no automatic reset or recovery endpoint. Never clear unrelated dispute holds.

## Local evidence

Vitest passed 1,174 tests in 135 files with local database tests enabled. This includes 129 country rules and provider tests, 39 country database tests, 15 Whop live-mode fixture tests, 15 safety-event tests, 27 onboarding tests, 23 payout tests and 16 destination and identity tests. Deno checked eight handlers. Both TypeScript projects, changed-file ESLint and the Vite production build passed. The separate credentialed live_config_test was deliberately excluded.

A fresh loopback PostgreSQL cluster database used stub auth, storage and realtime, a synthetic 0053 user, no pg_net extension and omitted the 0171 environment reset. Migration 0199 ran on the resulting 0198 schema. The standalone rehearsal uses a disposable database named ffo followed by digits, port 56487, a fixture-only auth table and simulated service grants. Run `node scripts/worker-payout-rehearsal.mjs` with SUPABASE_DB_URL set only to that local fixture. Discard the database afterwards. It commits synthetic rows and fixture permissions. It passed parallel starts, stale completion during deletion, duplicate deletion, delayed update, reactivation denial, role grants, fresh and expired evidence, restrictions, an independent hold, unchanged synthetic wallet and a false live money gate. This does not attest to hosted RLS, deployed bundles, actual provider delivery or production totals.

## Release checks for an approved operator

1. Record frontend and function bundle digests including shared imports, the migration journal head, an encrypted backup and an aggregate baseline for users, account links, projects, balances, dispute holds and historical records. Verify both financial switches are false and reconcile the expected $8,830 archive, 16 quarantined requests and 40 quarantined earnings. Stop on a difference.
2. Rehearse on a disposable staging copy. Verify the actual service role can read and update profiles, authenticated and anonymous users cannot call worker_payout_check or write evidence, and the worker gate remains callable with its existing privileges. Check the API version and account-scoped read permissions. Review previously deleted or unconfirmed links against existing records before rollout.
3. Keep money off. Drain old refreshes and coordinate webhook cutover without dropping deliveries. Apply 0199 once through the existing transactional migration runner with its journal. Default unknown blocks new work until rechecked. Verify schema cache visibility. Release whop-webhook, create-whop-subaccount and withdraw-funds with their shared dependencies, then the frontend. Confirm deployed hashes. Avoid mixed writers. Do not retry or replay financial events for this check.
4. In isolation repeat the failure matrix and verify browsing, client registration, all country rules, existing worker links and withdrawal review rights. Verify the first approved status refresh uses existing destinations. Compare all baseline aggregates and both lock readings. Retain financial lock pending a separate decision.

## Containment and rollback

Before commit, roll back the migration transaction and journal together. After commit preserve all versions, tombstones, holds and their audit records. If a release fails, suspend new paid acceptance with the following DBA containment transaction after approval. Keep the deletion-aware webhook running. Pause incompatible status writers and withdrawal initiation. Restore only compatible pinned artifacts or forward-fix. The old worker gate and old webhook are unsafe rollback targets.

```sql
BEGIN;
CREATE OR REPLACE FUNCTION public.worker_payout_verified(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT false $$;
COMMIT;
```

Confirm the gate denies new work while worker_whop_approved and dispute review remain intact. Restore only the final CREATE OR REPLACE FUNCTION statement from reviewed 0199 after successful rehearsal, fresh checks and reconciliation. Do not drop columns, reset the journal or restore a stale snapshot over later deletions.
