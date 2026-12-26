# Deployment and recovery

## Before release

Require founder approval separately for merge, infrastructure updates, secrets, migrations and publishing. Treat a connected branch merge as potentially live. Verify GitHub integration and compare source SHA, deployed web artifact, function versions and database journal in Lovable Cloud. Record a known-good rollback artifact. No Lovable AI prompts. Drizzle files are present but the authorized production migration runner is unconfirmed. Do not run schema push, reset or inferred deployment commands.

This change has no schema migration. For future changes, test the entire forward chain on isolated data, exercise existing policies and roles, record count and balance invariants, review locking, capture a recoverable backup and approve a forward repair before production.

## Architecture evidence and read-only verification

GitHub main is the PR base. The initial Lovable latest SHA matched main and the project reported published. That observation does not identify a connected branch or serving build. GitHub returned successful netlify/frustfreeops/deploy-preview and netlify/incomparable-fenglisu-ca7af8/deploy-preview statuses for 577ee40. The main baseline had no combined status entries. Neither reviewed SHA had a GitHub Actions run. The repository has no tracked workflow or netlify.toml. Its generic README links to a placeholder project. Vite builds dist. External build hooks and cloud-side automation remain possible.

Complete this inventory without clicking Publish, Deploy, Retry, Replay, Run migrations or changing a setting. Record IDs and timestamps only. Omit credentials and user data.

|Control|Where to look|Evidence needed before release|
|---|---|---|
|Source|Existing Lovable project settings, GitHub connection and branch selector. Compare GitHub branch history and integration activity.|Exact owner/repo, tracked branch, two-way sync status and latest synced SHA. Resolve drift before merging.|
|Production host|Check apex and www DNS and any proxy origin. Inspect custom domains on both Netlify sites and the existing Lovable published project.|Match the active domain and redirects to a production deployment. DNS or HTTPS headers alone are insufficient behind a proxy.|
|Frontend revision|Netlify Deploys, filter Production, then inspect published deploy ID, commit, context, build command and directory. Compare with Lovable publish history and release ID.|Compare served HTML asset names and JS digests to the exact release artifact. Exclude browser and CDN caches. If no SHA is exposed, record the artifact digest and release ID.|
|Merge behavior|Inspect each Netlify site's continuous deployment settings, production branch, branch builds and build hooks. Check GitHub installed apps, webhooks and deployment environments plus Lovable sync and publish history.|Trace a prior main SHA to any automatic frontend publish, function deploy or SQL execution. If uncertain, treat merge as a live deployment. Do not test with a push to main.|
|Edge functions|Cloud function list and per-function deployment history for whop-checkout, whop-webhook, refund-task, withdraw-funds and reconcile-withdrawal.|Record each revision, deployment trigger, gateway auth, environment and timestamp. Match bundled source including shared imports to the reviewed SHA or an immutable artifact. Verify anonymous webhook ingress still requires the application signature.|
|Database|Check Cloud migration history, release logs, database migration ledger and the existing authorized operator workflow. Compare drizzle/migrations/meta/_journal.json against applied SQL and checksums.|Confirm who applies SQL, when and with which runner. Verify 0183 and earlier live prerequisites. Do not infer application from Git sync or rerun historical SQL.|
|Finance|Use the existing authorized read-only SQL facility and aggregate-only results.|Confirm a single false control row and false RPC. Compare live and archived balances, profiles, role counts, tasks and pending posts before and after. Missing rows or access errors block release.|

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

Roll back web and edge releases together to the verified artifact under lock. Keep any newly configured signed route working or coordinate a verified delivery transition first. Use a reviewed forward migration for database repair. Never restore sandbox balances or overwrite newer records.

For suspected exposure, obtain rotation approval, scope replacement credentials to their functions, update only the secure manager, verify harmless signed delivery per endpoint and revoke superseded credentials after verification. Keep an audit trail without secret values. Require incident review, reconciled totals and separate written authorization before any money operation.
