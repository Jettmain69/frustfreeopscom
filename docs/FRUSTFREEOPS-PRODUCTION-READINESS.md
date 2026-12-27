# FrustFreeOps production readiness • 26 December 2026

**BLOCKED — ACCESS OR DEPLOYMENT VERIFICATION REQUIRED**

PR #7 is ready for founder review. Keep it in draft and keep money disabled. No release is authorized.

## Approval gates

Release A remains on hold for technical sign-off, including 0184, rollback and backend provenance. Release B is separately blocked. External provider confirmations are pending. The coordinated operational evidence and dashboard selections are in the private founder report. Do not publish production credentials, operational logs or live account identifiers here.

## Immediate exposure and decision

**Stop release until new public purchases are contained.** The public asset retrieved from https://frustfreeops.com/assets/index-CciiV8yL.js on December 26 contained the public Pro product path, a validated URL variable and a direct window.open of that variable. Its SHA-256 was a39b8f5382832a8794c900011417e1320b029c8e924a4ca558b0496d9e2c0a2f. Both www.frustfreeops.com and frustfreeopscom.lovable.app returned 301 to the apex. This confirms the navigation exposure. No provider checkout was opened. Whether the listing accepts new orders or any purchases occurred is unknown. Zero coupon uses cannot rule out full-price orders.

The founder identifies the published frontend as 418cc9b2a5dcbbd1b4c23f2433204e9a29222068, published December 25, 2026 at 19:50 UTC. The observed public behavior agrees. An immutable hosting manifest would independently attest the SHA. The founder reports Lovable tracks main at 2b446c37c27a98bc0d59b434ad15b8bbadbbe39b, which matches the fetched GitHub ref. Synchronization updates editor preview. Manual Publish releases pending frontend changes together. Two Netlify preview statuses provide no production provenance.

### Founder actions in order

1. Ask Whop under esc_pcpZDsX1uMcW4ZkL to confirm a reversible block on new purchases through the public listing and any existing purchase URLs, including cached links. Preserve existing memberships, renewals, redemptions and coupon identity. Verify the restriction without purchasing. Review aggregate orders and unmatched memberships since the reported publish. Escalate surprises to Finance without automatic activation or refund.
2. Obtain read-only Cloud evidence using the [release checklist](FRUSTFREEOPS-DEPLOYMENT-AND-ROLLBACK.md). Require false for both live control and RPC, no unapproved jobs, signed delivery and preserved live and archived aggregates. Compare backend revisions, grants, applied migrations and job targets before authorizing a merge. Treat a missing control as an incident. An application lock cannot block external purchases or provider-managed renewals.
3. Under separate approval, resolve missing backend prerequisites with the lock closed. Review the whole pending release, including main. Confirm the exact editor snapshot after any approved merge. Before manual Publish verify the matched backend, preview, cached-client rejection and safe fallback. Require distinct approvals for merge, backend changes, Publish and any financial test.
4. Keep promotional purchases disabled until the [Whop checklist](FRUSTFREEOPS-WHOP-FINAL-CONFIGURATION.md) is satisfied. Require a dated standard-plan response, recurring consent, verified callback ownership and payout cost evidence before any unlock. An approved locked remediation release can leave FFO49 unavailable. No release or unlock was performed.

## Complete unpublished change comparison

|Range|Files|Release consequence|
|---|---:|---|
|418cc9b → 2b446c3|76|Five commits already on main. Publishing now would omit the PR corrections.|
|2b446c3 → ff980ef|21|Reviewed PR head before this follow-up.|
|418cc9b → ff980ef|88|Prior combined diff, with overlap counted once.|
|2b446c3 → 4e8aa20|25|Includes removal of obsolete public-link references and the new regression check.|
|418cc9b → 4e8aa20|91|Unique changed paths including tests, SQL, migration metadata, documentation and lockfile. Only the frontend build is known to follow manual Publish.|

**Current change set.** The 91-file comparison at 4e8aa20 has two additional paths for 0184, plus updates to existing test, journal and documentation paths. The result is 93 paths against the published source and 29 against main. The latest run passed all 900 tests in 126 files with no skips. Three additional tests verify effective privileges under explicit role grants. The migration ran twice in disposable PostgreSQL and PGlite. No production SQL was applied.

**Published baseline.** ProUpgradeButton and ClientTools navigate directly to Whop. The source at 418cc9b has no live_money_enabled gate in the application, function or migration paths reviewed. Its Whop environment module selects sandbox. That does not restrict the separate public listing and does not prove what backend is deployed. Its promotional deadline was January 1, 2027 at 10:19:12 UTC. Never restore this UI as a financial fallback.

**Pending main.** Commits fa35ac2, 9326a0d, 749d75c, f3b9564 and 2b446c3 introduce the live cutover, provider clearance, updated promotion clock, account-tagged Pro checkout, wallet filtering, Finance holds and reconciliation. Main still checks the coupon before starting a plan checkout without a mandatory provider discount. Do not publish main alone as the corrected release. The commit title Deployed v4.1.11 financial changes and roadmap are historical leads, not Cloud receipts.

**Frontend after this PR.** Sixteen application and type files cover the two upgrade actions, popup and upgrade page, promotion banner, plan table, promotion timer and constants, checkout helpers, wallet, live payout eligibility, Admin Finance panel, hold details and generated database types. The candidate bundle contains live_money_enabled and the standard consent marker. It contains neither the direct product path nor a literal Whop checkout URL. Public URLs already issued remain external to the bundle. The remaining 17 src paths are tests.

**Backend scope.** Eleven edge entry points, eleven shared modules and one instruction file differ. The nine guarded entry points include whop-checkout, create-dynamic-checkout, charge-hourly-task, manage-subscription, refund-task, withdraw-funds, reconcile-withdrawal, reconcile-dispute and whop-webhook. The owner refund diagnostic is read-only before the gate. The webhook can still record safety events. create-whop-subaccount and payment-method are separate account and saved-method operations. They can change provider state independently of payment gating. Do not exercise them as harmless tests.

**Database scope.** 0173 introduces the disabled control, historical quarantine, live environment and profile safeguards. 0174 strengthens settlement isolation. 0175–0177 cover clearance, private grants, hold scope and worker funding. 0178 adds the durable inbox, Finance step-up, settlement quote, approval and history. 0179–0183 cover refund claims, once-only accounting, final funding checks, lookup-only recovery, restricted grants and project liabilities. Verify these 11 SQL migrations, 11 snapshots, journal and six SQL reference files without replaying them. PR #7 now adds the separately reviewed 0184 grant migration and snapshot. No evidence that manual Publish applies them.

**Safety checks.** Confirm live role and MFA requirements on Finance preview and approval. Require refund success and matched provider ownership before once-only settlement. Check signed raw payloads, account scope, claim IDs, body hashes and locked manual-only inbox rows. Verify duplicate delivery has no second effect. Never replay unresolved financial events. Verify whop_legacy_profiles and environment-specific ledger totals, live-only payment references and confirmed worker subaccounts. Local checks do not attest deployment.

Recheck aggregate-only counts for 14 profiles, 60 tasks, 66 pending posts, 14 archived snapshots, USD 8,830 archived and zero live wallet balance. Investigate differences without altering records. Last recorded money_enabled=false. Require service-side confirmation before any release. No production writes.

## Review and implementation

1. Preserve database gates, account linkage, roles, MFA, holds, existing fees and historical isolation. Review pending 0184 separately. Apply no migration without approval.
2. Standard Pro requires a distinct affirmative confirmation and exact server consent value. A provider read verifies account, product, variant, price, renewal period, currency, quantity and trial conditions. Missing fields block. The checkout configuration schema exposes no enforced coupon parameter. Promotional checkout stays unavailable. Recheck price, tax and provider UI before launch. Consent from the browser is not a durable consent record.
3. Validate nonempty quote token, method, gross USD and expiry with a five-second safety margin before payout. [Version history](https://docs.whop.com/developer/api/versioning) requires quotes from 2026-11-03, covering 2026-11-25. Preserve the existing withdrawal keys and uncertain outcome reconciliation. Still require pre-confirmation fee, FX, net, minimum and expiry presentation and proof of recovery after a transfer succeeds but a quote expires.
4. Keep raw-body signature verification, five-minute freshness, confirmed account checks, event hash comparison and durable locked inbox. Added separate optional child routing and rejected conflicting account identifiers. The owner refund diagnostic now requires a dedicated credential and rejects ambiguous results. It cannot prove delivery. Review deployment compatibility with existing callers.
5. Existing Pro webhook reads membership and checks metadata, account and plan. Before launch, demonstrate binding to an authenticated checkout and settled payment, prevent stale membership events from affecting another subscription and verify renewal, cancellation, refund and dispute policy. Review parallel requests, atomicity of profile updates, ledger races and RLS using isolated authenticated clients. No complete production security sign-off.

## Pre-deployment correction pass

The previous correction pass started at 577ee400956855b121ed14167df1f830f37300b1. The integration baseline remains main at 2b446c3. No production database, role or credential changes were made. No provider requests using credentials. Never run the historical reset or archive migrations against an existing release to reproduce local tests.

### Provider contract findings

- The [Whop variant schema](https://docs.whop.com/api-reference/variants/retrieve-variant) and [OpenAPI](https://api.whop.com/api/v1/openapi.json) describe recurring first price as initial plus renewal. Both numeric prices use major currency units. The prior 97 plus 97 condition risked a 194 USD first bill. Require zero initial fee, 97 renewal, 30 days and no trial, deferred start, quantity increase or adaptive pricing. When present, initial_price_due must be Money for 97 USD before discounts and tax. Confirm the actual dated response and final hosted total. Never weaken the check to pass a mismatched plan.
- A successful payment must match the fetched payment ID, paid status, variant, product and membership. Check current membership ID, seller, variant, product and account metadata. First linkage requires the client role and a conditional update of an unlinked Free profile. Membership-only events cannot bind new accounts. A different saved membership requires review. A payment arriving before active status is retryable. Verify existing subscriptions, stale events, duplicate delivery, failed renewal, cancellation and subsequent resubscription in isolation. Profile binding and the plan RPC remain separate writes. Monitor interrupted transitions and require reconciliation. This PR does not add an atomic database transaction or a persisted checkout intent.
- [Quote contract](https://docs.whop.com/api-reference/payouts/create-payout-quote) uses Money objects with exact decimal strings in major units. Reject malformed USD fees, nonpositive net, inconsistent gross and net, method mismatch, stale server time or insufficient lifetime after request latency. The five-second margin is local policy. Do not approve FX payouts without testing destination amount, converted fees and final user disclosures. No proof of live fee acceptance.
- Preserve the existing URL and signature algorithm. Child routing is optional and never falls back to the original secret. Confirm the gateway preserves the query string and parent/child account identifiers before introducing a route. When the optional management key is absent the owner diagnostic returns 503, without altering refund execution. Its configuration check cannot confirm signed delivery.
- Keep FFO49 paused across all purchase surfaces. The founder must verify promo_kzDpzLi5nmAT in place. See the [configuration checklist](FRUSTFREEOPS-WHOP-FINAL-CONFIGURATION.md) for the unsent provider request. The three-cycle terms remain unchanged.

### Local evidence

The earlier PR run recorded 862 passes and 27 skips. The original historical targeted baseline was 313 passes. The UTC run and final Asia/Kolkata run each passed 897 tests in 126 files with no skips, including all 27 previously gated tests. Three outdated assertions initially failed. Tests now check the minimum and equal prices without a retired upper cap, client-set fixed pricing in legacy admin review, and the state column together with explicit signup consent and server time. Recurring deadline checks validate local display format and the exact UTC instant.

A disposable PostgreSQL 19 cluster listened on loopback only. Local schema preparation used placeholder auth, realtime and storage structures, synthetic owner data, normalized line endings, no pg_net extension and omitted the one-time 0171 revoked-membership reset. The original journal listed 184 entries through 0183. Entry 0184 is a subsequent grant-only change. This is partial migration evidence only. The 27 catalog and safeguard checks ran against this local schema. Both whop_production_control.money_enabled and live_money_enabled() returned false locally. Full hosted RLS, gateway behavior, deployed balances, real signatures and provider payloads remain unverified.

### Reproduction and quality checks

Use Node 22.24. Clean installs succeeded with npm 10.8.2 and 11.1. The older Node 20 runtime raised engine warnings. The lock now includes 17 previously inconsistent direct declarations. package.json is unchanged. Clean npm ci succeeded without legacy peer resolution or a manual SWC override. Never set SUPABASE_DB_URL to production. Provide only a disposable local database for the six catalog suites. Run npm test -- --maxWorkers=2 --minWorkers=1, npm run build, tsc --noEmit -p tsconfig.app.json, npm run lint and deno check on the five function entry points listed in the rollback guide.

Application and Node TypeScript, Vite build, changed-file lint and eleven Deno entry points passed. Repository lint still fails. The two earlier test chaining errors were already corrected in the reviewed head. Remaining errors are two empty interfaces in command.tsx and textarea.tsx, seven explicit any uses in transactional-email-templates and a require import in tailwind.config.ts. Warnings comprise 35 Fast Refresh export warnings and one Connecting.tsx hook dependency warning. These files are outside the PR diff. No rule was disabled. Address separately if required by the release gate.

See [configuration](FRUSTFREEOPS-WHOP-FINAL-CONFIGURATION.md), [test plan](FRUSTFREEOPS-CONTROLLED-LIVE-TESTING.md) and [recovery](FRUSTFREEOPS-DEPLOYMENT-AND-ROLLBACK.md).

## File inventory

A means added, M modified and a dash unchanged in that range. Main compares published source with 2b446c3. PR compares main with the reviewed candidate. The inventory includes this document. Use GitHub's exact diff for code review. No row asserts a deployment.

|Path|Main|PR|Release surface|
|---|---|---|---|
|`docs/FRUSTFREEOPS-CONTROLLED-LIVE-TESTING.md`|–|A|Documentation|
|`docs/FRUSTFREEOPS-DEPLOYMENT-AND-ROLLBACK.md`|–|A|Documentation|
|`docs/FRUSTFREEOPS-PRODUCTION-READINESS.md`|–|A|Documentation|
|`docs/FRUSTFREEOPS-WHOP-FINAL-CONFIGURATION.md`|–|A|Documentation|
|`drizzle/migrations/0173_whop_live_financial_isolation.sql`|A|–|Database|
|`drizzle/migrations/0174_whop_live_settlement_guards.sql`|A|–|Database|
|`drizzle/migrations/0175_whop_financial_clearance.sql`|A|–|Database|
|`drizzle/migrations/0176_whop_private_financial_grants.sql`|A|–|Database|
|`drizzle/migrations/0177_whop_hold_review_scope.sql`|A|–|Database|
|`drizzle/migrations/0178_production_readiness_finance_inbox.sql`|A|–|Database|
|`drizzle/migrations/0179_production_settlement_safety.sql`|A|–|Database|
|`drizzle/migrations/0180_production_settlement_final_liability_check.sql`|A|–|Database|
|`drizzle/migrations/0181_production_dispute_lookup_resume.sql`|A|–|Database|
|`drizzle/migrations/0182_production_private_financial_grants.sql`|A|–|Database|
|`drizzle/migrations/0183_production_project_funding_obligations.sql`|A|–|Database|
|`drizzle/migrations/0184_whop_service_function_grants.sql`|–|A|Database|
|`drizzle/migrations/meta/0173_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0174_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0175_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0176_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0177_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0178_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0179_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0180_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0181_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0182_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0183_snapshot.json`|A|–|Migration metadata|
|`drizzle/migrations/meta/0184_snapshot.json`|–|A|Migration metadata|
|`drizzle/migrations/meta/_journal.json`|M|M|Migration metadata|
|`package-lock.json`|–|M|Dependencies|
|`roadmap.md`|M|–|Documentation|
|`src/components/HomeProPromotion.tsx`|M|M|Frontend|
|`src/components/PlansOutline.tsx`|M|M|Frontend|
|`src/components/ProUpgradeButton.tsx`|M|–|Frontend|
|`src/components/ProUpsellPopup.tsx`|–|M|Frontend|
|`src/components/client-tools/ClientTools.tsx`|M|–|Frontend|
|`src/components/wallet/FinancialHolds.tsx`|A|–|Frontend|
|`src/hooks/use-pro-promotion.ts`|A|–|Frontend|
|`src/integrations/supabase/types.ts`|M|–|Types|
|`src/lib/account-settings.test.ts`|–|M|Tests|
|`src/lib/checkout.ts`|–|M|Frontend|
|`src/lib/dispute-settlement.test.ts`|A|–|Tests|
|`src/lib/hourly-ceiling.database.test.ts`|–|M|Tests|
|`src/lib/live-payments.test.ts`|A|M|Tests|
|`src/lib/live-payments.ts`|A|M|Frontend|
|`src/lib/payouts.test.ts`|M|–|Tests|
|`src/lib/payouts.ts`|M|–|Frontend|
|`src/lib/plans.test.ts`|M|M|Tests|
|`src/lib/pricing.database.test.ts`|–|M|Tests|
|`src/lib/pro-promotion.test.ts`|M|–|Tests|
|`src/lib/pro-promotion.ts`|M|–|Frontend|
|`src/lib/pro-upsell.ts`|–|M|Frontend|
|`src/lib/production-readiness.database.test.ts`|A|–|Tests|
|`src/lib/signup.database.test.ts`|–|M|Tests|
|`src/lib/wallet.database.test.ts`|M|–|Tests|
|`src/lib/whop-clearance.test.ts`|A|–|Tests|
|`src/lib/whop-contract.test.ts`|–|A|Tests|
|`src/lib/whop-financial-clearance.database.test.ts`|A|–|Tests|
|`src/lib/whop-isolation.database.test.ts`|A|M|Tests|
|`src/lib/whop-live.test.ts`|A|–|Tests|
|`src/lib/whop-safety-events.test.ts`|A|–|Tests|
|`src/pages/Admin.tsx`|M|–|Frontend|
|`src/pages/UpgradePro.tsx`|–|M|Frontend|
|`src/pages/Wallet.tsx`|M|–|Frontend|
|`supabase/functions/AGENTS.md`|M|–|Documentation|
|`supabase/functions/_shared/dispute-settlement.ts`|A|–|Edge|
|`supabase/functions/_shared/payout-flow.ts`|–|M|Edge|
|`supabase/functions/_shared/pro-promotion.ts`|A|M|Edge|
|`supabase/functions/_shared/whop-clearance.ts`|A|–|Edge|
|`supabase/functions/_shared/whop-env.ts`|M|–|Edge|
|`supabase/functions/_shared/whop-live.ts`|A|–|Edge|
|`supabase/functions/_shared/whop-payouts.ts`|M|–|Edge|
|`supabase/functions/_shared/whop-refunds.ts`|M|–|Edge|
|`supabase/functions/_shared/whop-safety-events.ts`|A|–|Edge|
|`supabase/functions/_shared/whop-signature.ts`|A|M|Edge|
|`supabase/functions/_shared/worker-funding.ts`|A|–|Edge|
|`supabase/functions/charge-hourly-task/index.ts`|M|–|Edge|
|`supabase/functions/create-dynamic-checkout/index.ts`|M|–|Edge|
|`supabase/functions/create-whop-subaccount/index.ts`|M|–|Edge|
|`supabase/functions/manage-subscription/index.ts`|M|–|Edge|
|`supabase/functions/payment-method/index.ts`|M|–|Edge|
|`supabase/functions/reconcile-dispute/index.ts`|A|–|Edge|
|`supabase/functions/reconcile-withdrawal/index.ts`|M|–|Edge|
|`supabase/functions/refund-task/index.ts`|M|M|Edge|
|`supabase/functions/whop-checkout/index.ts`|M|M|Edge|
|`supabase/functions/whop-webhook/index.ts`|M|M|Edge|
|`supabase/functions/withdraw-funds/index.ts`|M|–|Edge|
|`supabase/sql/production-funding-obligations.sql`|A|–|Database|
|`supabase/sql/production-private-financial-grants.sql`|A|–|Database|
|`supabase/sql/production-readiness.sql`|A|–|Database|
|`supabase/sql/production-settlement-final-check.sql`|A|–|Database|
|`supabase/sql/production-settlement-resume.sql`|A|–|Database|
|`supabase/sql/production-settlement-safety.sql`|A|–|Database|
