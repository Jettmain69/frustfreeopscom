# FrustFreeOps production readiness • 26 December 2026

**BLOCKED — ACCESS OR DEPLOYMENT VERIFICATION REQUIRED**

## Baseline

GitHub main and Lovable latest_commit_sha matched 2b446c37c27a98bc0d59b434ad15b8bbadbbe39b. Lovable reported published. The serving commit, connected deployment branch, gateway, deployed function revisions, migration journal and credentials could not be verified. Fresh clone was clean. Open PRs #5 and #6 and the unmerged account-recurring and team-access-original-roles branches remain independent. Development uses feature/whop-production-finalization.

Only the pasted historical summary and repository roadmap were available. Recheck aggregate-only counts for 14 profiles, 60 tasks, 66 pending posts, 14 archived snapshots, USD 8,830 archived and zero live wallet balance. Investigate differences without altering records. Last recorded money_enabled=false. Require service-side confirmation before any release. No production writes.

## Review and implementation

1. Preserve database gates, account linkage, roles, MFA, holds, existing fees and historical isolation. Drizzle migration files through 0183 are present. No migration proposed.
2. Standard Pro requires a distinct affirmative confirmation and exact server consent value. A provider read verifies account, product, variant, price, renewal period, currency, quantity and trial conditions. Missing fields block. The checkout configuration schema exposes no enforced coupon parameter. Promotional checkout stays unavailable. Recheck price, tax and provider UI before launch. Consent from the browser is not a durable consent record.
3. Validate nonempty quote token, method, gross USD and expiry with a five-second safety margin before payout. [Version history](https://docs.whop.com/developer/api/versioning) requires quotes from 2026-11-03, covering 2026-11-25. Preserve the existing withdrawal keys and uncertain outcome reconciliation. Still require pre-confirmation fee, FX, net, minimum and expiry presentation and proof of recovery after a transfer succeeds but a quote expires.
4. Keep raw-body signature verification, five-minute freshness, confirmed account checks, event hash comparison and durable locked inbox. Added separate optional child routing and rejected conflicting account identifiers. The owner refund diagnostic now requires a dedicated credential and rejects ambiguous results. It cannot prove delivery. Review deployment compatibility with existing callers.
5. Existing Pro webhook reads membership and checks metadata, account and plan. Before launch, demonstrate binding to an authenticated checkout and settled payment, prevent stale membership events from affecting another subscription and verify renewal, cancellation, refund and dispute policy. Review parallel requests, atomicity of profile updates, ledger races and RLS using isolated authenticated clients. No complete production security sign-off.

## Local evidence

Historical targeted baseline was 313 passes in 29 files. New full run on Node 20.18, UTC, experimental WebSocket, Vitest 2.1.9, two workers — 862 passed, zero failed, 27 skipped across 120 passing and six skipped files. Twenty added cases cover consent rejection, plan drift, quotes, routing and refund coverage. Normalized CRLF in the isolated hourly fixture without removing assertions. Earlier runs exposed Windows newline, timezone and WebSocket dependencies. Recheck local-time deadline behavior outside UTC.

PGlite and mock tests include fixed-price approvals, hourly ceilings and settlement, recurring scheduling, high-value restrictions, milestone progress, wallets, disputes, finance holds, signature checks and role isolation. Six external DB suites (wallet, disputes, pricing, moderation, signup, terms) require a disposable database. No live provider, RLS deployment, browser or full migration-chain verification. No production counts were read.

Application TypeScript, production Vite build, changed-file lint and Deno checks of checkout, refund-task, webhook and payout-flow passed. Full ESLint failed with 12 errors and 36 warnings. npm ci failed due to stale lock data. Used npm install with legacy-peer-deps, package-lock=false and ignore-scripts, then locally selected the lockfile SWC 1.13.2 because the newer SWC cache failed on Windows. Reconcile dependency locks separately before deployment.

See [configuration](FRUSTFREEOPS-WHOP-FINAL-CONFIGURATION.md), [test plan](FRUSTFREEOPS-CONTROLLED-LIVE-TESTING.md) and [recovery](FRUSTFREEOPS-DEPLOYMENT-AND-ROLLBACK.md).
