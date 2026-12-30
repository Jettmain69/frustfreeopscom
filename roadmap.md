# Current work — Final production readiness (26 Dec 2026)

- [x] Payout country rules built and tested in the draft "Payout country rules" (30 Dec): server rule, Whop country checks, payout page, sign-up notice, finance list, report.
- [ ] Owner to approve accepting that draft, then publishing. Both wait on his word.
- [x] Owner confirmed in Whop that the live webhook includes payout_method.created and identity_profile.updated (30 Dec).
- [x] Saved payout methods count only when Whop reports them as created or active (30 Dec).
- [ ] First real worker to finish identity checks and save a payout method: until then these steps are proven only against simulated Whop answers.

- [x] Set sign-in emails' reply address to reach@frustfreeops.com and redeploy (29 Dec).
- [x] Run the skipped admin-users (9), payout-reconciliation (32) and production-readiness (11) database tests: all 52 passed (29 Dec, isolated fixtures; no live writes).

- [x] Launch red flags (29 Dec): server-only payment functions and closed defaults; controlled-launch gate; pre-launch projects cannot reactivate; second-subscription, old-cancellation and re-subscribe fixes; payout quote checks; payout account recovery; push and code-quality errors; stale npm lock.
- [x] FFO49 replaced and retrieved for verification (29 Dec): exactly one active code, FFO Pro only, $48 off for three cycles, ends 28 Feb 2027 18:30 UTC, new-users-only off, one per customer. Old unused coupon deactivated; no payment initiated.
- [ ] Kavi and Dhruva need to set up two-step sign-in (owner to ask them).
- [ ] Publish, then test one real employee invitation, password setup and suspension on /team-login.
- [ ] Controlled real-money tests, one approval each: Pro $49, fixed task $6, hourly $8, withdrawal $10, refund $6. Waits on the owner's go-ahead and the test accounts to use.

- [x] Extend FFO49 in FFO to 1 March 2027 00:00 IST; preserve $49 for three cycles then $97 and existing eligibility.
- [x] Verify stored live keys, company/product/plan ownership, billing and payout permissions; retrieve the existing coupon.
- [x] Add durable private authenticated locked-webhook inbox with manual-only review, no automatic replay.
- [x] Add Finance hold/dispute summaries, read-only provider checks, fresh authenticator approval, locked settlement, confirmed refunds, once-only credits and lookup-only delayed-refund recovery.
- [x] Protect other project funding, wallet liabilities, unknown outcomes and historical quarantine; remove inherited browser financial-table privileges.
- [x] Pass 313 tests in 29 files, four simulated browser checks, deployed authentication/signature checks, compilation and lint. Fix the independent review finding.
- [x] Deploy checkout, webhook and dispute reconciliation; produce consolidated readiness and rollback report.
- [x] Safer FFO49 replacement has provider-enforced expiry and product restriction; manual archiving at expiry is no longer required.
- [x] Pro checkout reads the product from the configured plan, uses the active FFO49 and adds it to the link (28 Dec).
- [x] Publish the Pro checkout link and hide the retired Whop product (28 Dec).
- [ ] Both keys still lack developer:manage_webhook. Actual 37-event configuration, legacy overlap and genuine test delivery wait on this permission and provider evidence.
- [ ] Account-specific marketplace, country, KYC, bank ownership, reserves and chargeback approval remain Whop-confirmation requirements.
- [ ] Over-released/withdrawn dispute awards and unresolved provider holds remain blocked for explicit recovery review; no automatic debit or provider chargeback acceptance.
- [x] Close the last open and two in-progress test tasks (28 Dec, taken down with a reason).
- [ ] Founder approved one live $49 Pro purchase (28 Dec): open for one account until 31 Dec 2026 20:00 UTC. Waits on the owner buying it from the preview; then verify the payment, membership and Pro status.
- [x] Apply the merged team-access database changes 0184-0194 (28 Dec, owner approved); type errors cleared.
- [ ] Team access: Admin users and team pages still need a check while signed in as staff, and publishing puts the new screens live.
- [ ] All other real transactions wait on explicit founder approval. money_enabled=false; 14 accounts, 60 historical tasks, 66 pending posts and $8,830 archive stay preserved.
- [ ] Published dashboard performance comparison needs new visitor readings after publication.
