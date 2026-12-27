# Deployment and recovery

## Before release

The founder reports that Lovable synchronizes GitHub main into the editor preview. The public frontend requires a separate manual Publish. The last published snapshot is 418cc9b, December 25, 2026 at 19:50 UTC, on frustfreeops.com, www.frustfreeops.com and frustfreeopscom.lovable.app. GitHub main and the reported Lovable internal origin/main are 2b446c3. Unpublished changes exist. Treat approving the branch, changing the backend and publishing the frontend as separate decisions. PR #7 now contains a forward-only privilege migration, 0184. Do not apply it automatically.

## Which operations can affect production?

|Component|Evidence and consequence|
|---|---|
|Frontend|[Publishing](https://docs.lovable.dev/features/publish) releases a snapshot. The founder confirms manual publication. GitHub reported successful previews for two Netlify sites on ff980ef. A preview status is insufficient to identify a production route. Check apex and both aliases individually.|
|Edge functions|Lovable explicitly documents that accepting a Lovable draft can apply backend functions immediately before publishing. [Edge Functions](https://docs.lovable.dev/features/edge-functions) have independent deployment histories. A GitHub draft PR is a different mechanism. No repository workflow proves what a sync to main deploys. Treat it as potentially live.|
|Database|[Draft acceptance](https://docs.lovable.dev/features/drafts) can immediately change schema and storage. A frontend rollback cannot restore it. Verify the actual runner and applied journal. A GitHub SQL file or a commit named Deployed does not prove execution.|
|Secrets|[Secrets](https://docs.lovable.dev/features/secrets) are runtime inputs for edge functions. The publish-delay rule documented for newer TanStack Start apps cannot be assumed for this Vite app. Treat changes as potentially immediate. Confirm runtime revision and propagation with Cloud without changing a secret. VITE_ variables are embedded during the frontend build.|
|Jobs|[Jobs](https://docs.lovable.dev/features/jobs) on React and Vite run on the backend with independent active or paused state and execution history. No schedule definition changed in this diff. An existing job can call newly deployed code before frontend publication. Check external schedulers and database jobs separately.|

## Required evidence before merge

1. Capture the connected branch and current preview SHA in project settings, then reconcile the published release ID and timestamp with the three custom-domain routes. Record redirects, HTML asset paths and bundle hashes. Compare with immutable deployment artifacts. Inspect Netlify production-domain assignments and automatic build hooks.
2. In More → Database → Manage → Edge functions record the live revision, last deployment time, source or bundle digest, gateway authentication and logs for each of the eleven entry points in the readiness inventory. Include shared modules. Compare against 418cc9b, 2b446c3 and the reviewed PR. Inspect prior sync timestamps to determine whether any main update redeployed these functions. Ask Lovable support for the trigger if history is inconclusive. Do not push to main as an experiment.
3. In More → Database → Manage and deployment history, identify the applied migration ledger, release owner and runner. Compare migrations 0173–0183 individually with schema objects, grants, RLS, archived aggregates and control rows. Verify whop_webhook_inbox, queue_whop_event, claim_whop_event, reconciliation and funding functions. Never apply both SQL copies and migrations. Missing items require a separate reviewed migration and recovery plan. Do not re-run one-time cutover SQL.
4. In More → Secrets compare names, scope, update timestamps and consuming deployment revisions only. Confirm billing, payout and signing credentials remain separate. Do not print values. In Jobs capture schedule, status, last and next run, caller role, target and historical failures. Verify financial jobs fail closed and cannot automatically replay queued events. Do not run a job.
5. Collect aggregate-only results below. Require one false control row, false RPC, preserved roles and reconciled archives. If the queries are unavailable, leave production status unknown. Stop on discrepancies. Record the same evidence after each separately approved stage.

Read-only checks for an authorized operator, never a public endpoint

```sql
SELECT count(*) AS control_rows, bool_or(money_enabled) AS any_enabled
FROM public.whop_production_control;
SELECT public.live_money_enabled() AS enabled;
SELECT count(*) AS profiles, sum(wallet_balance) AS live_balance FROM public.profiles;
SELECT count(*) AS archived, sum((snapshot->>'wallet_balance')::numeric) AS archived_balance
FROM public.whop_legacy_profiles;
SELECT role, count(*) FROM public.user_roles GROUP BY role;
SELECT (SELECT count(*) FROM public.tasks) AS tasks,
       (SELECT count(*) FROM public.pending_task_posts) AS pending_posts;
```

## Compatibility and proposed order after approval

Old Pro requests omit consent and must fail validation on the corrected backend. A new client cannot rely on the older backend to enforce price. Keep the lock closed, stage backend first, publish the matched frontend and invalidate stale assets. Verify a cached client cannot create checkout, the new client requires affirmative consent, refusal issues no request and the server blocks even affirmative consent while locked. Do not introduce a permissive fallback. Other checkout request shapes are unchanged. Preserve the existing webhook URL and secret. An optional child configuration must wait for its deployed verifier. The diagnostic requires its separate key or dashboard inspection.

## Release checks

1. Verify money_enabled=false through the service control and live_money_enabled RPC. Block rollout on disagreement. Record queue depth, outstanding reservations, ledger totals and sanitized identifiers.
2. Validate dated provider response fixtures, direct gateway signature handling and exact secret mappings. Deploy approved function revisions and the matching frontend in the same locked window. Older clients lack price consent and must fail closed. Avoid mixed-version traffic.
3. Verify whop-checkout, refund-task, whop-webhook and all consumers of shared payout code. Compare build IDs and migration journal. Check session revocation, MFA, client/worker separation, wallet and archive totals, signed nonfinancial intake and disabled money actions. Keep the lock after publication.

## Incident procedure

The authorized incident lead freezes money through the existing service-only production control. Confirm false from a fresh session. Suspend outgoing financial jobs and checkout entry if state is uncertain. Keep signed intake and durable storage online. Preserve holds, reservations, audit records and pending claims. Never drain queued events on unlock.

Finance compares each original provider reference, stored idempotency key, currency, gross, destination and status with its ledger entry. Unknown results stay reserved for manual review. Do not issue replacements. Restore funds only through verified terminal recovery rules.

Never blindly restore 418cc9b. It opens a public checkout. Before rollout prepare a tested frontend fallback with purchase actions disabled and a known compatible backend revision. If a change fails, keep the provider-side block and financial lock, restore the affected component separately, then reconcile both revisions. A frontend revert does not undo secrets, jobs or database changes. Check cached clients and every domain before removing any containment. Keep any newly configured signed route working or coordinate a verified delivery transition first. Use a reviewed forward migration for database repair. Never restore sandbox balances or overwrite newer records.

For suspected exposure, obtain rotation approval, scope replacement credentials to their functions, update only the secure manager, verify harmless signed delivery per endpoint and revoke superseded credentials after verification. Keep an audit trail without secret values. Require incident review, reconciled totals and separate written authorization before any money operation.

## 0184 • separate approval before production

This migration restores the intended role boundaries for five backend helpers. It changes only function execution grants. It does not change balances, control flags, policies, app roles or routine bodies. The browser-visible live_money_enabled() status function stays available. No frontend caller uses the five helpers directly.

1. Under the existing lock, compare the applied migration hashes through 0183, capture current owners and effective grants privately and identify the single authorized migration runner. Review the change and obtain approval before any sync that may execute it. Do not replay earlier migrations.
2. After approval apply only the pending journal entry. The single DO statement fails atomically if a signature is missing or client privileges remain inherited. Confirm all five functions deny client roles and retain service access via has_function_privilege. Check the status RPC and service-side control remain false, protected event intake is operational and ledger aggregates are unchanged. Do not call a financial routine to test authorization.
3. On failure keep the lock closed, verify transaction and journal state, and resolve ownership or inherited privileges under separate review. For a client compatibility issue revert to a compatible locked application and preserve least privilege. Do not restore blanket grants. Use a forward correction for an identified backend role only.

Release A covers the locked correction. Provider promotion and marketplace approval can remain open while purchases remain unavailable. Release B requires separate financial authorization. No approval for A authorizes B.
