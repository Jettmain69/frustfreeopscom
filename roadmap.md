# Current work — Final production readiness (26 Dec 2026)

- [x] Extend FFO49 in FFO to 1 March 2027 00:00 IST; preserve $49 for three cycles then $97 and existing eligibility.
- [x] Verify stored live keys, company/product/plan ownership, billing and payout permissions; retrieve the existing coupon.
- [x] Add durable private authenticated locked-webhook inbox with manual-only review, no automatic replay.
- [x] Add Finance hold/dispute summaries, read-only provider checks, fresh authenticator approval, locked settlement, confirmed refunds, once-only credits and lookup-only delayed-refund recovery.
- [x] Protect other project funding, wallet liabilities, unknown outcomes and historical quarantine; remove inherited browser financial-table privileges.
- [x] Pass 313 tests in 29 files, four simulated browser checks, deployed authentication/signature checks, compilation and lint. Fix the independent review finding.
- [x] Deploy checkout, webhook and dispute reconciliation; produce consolidated readiness and rollback report.
- [ ] Owner, in Whop: give FFO49 the 1 March 2027 00:00 IST end date and limit it to FFO Pro. Until limited it can also be typed on project checkouts, where a $48 shortfall fails the exact-amount check. Pro checkout refuses to open after the deadline if the code is still active.
- [x] Pro checkout reads the product from the configured plan, uses the active FFO49 and adds it to the link (28 Dec).
- [ ] Publish: the live site still sends Pro buttons to the retired product page, which charges without activating Pro. Owner should also hide that product in Whop.
- [ ] Both keys still lack developer:manage_webhook. Actual 37-event configuration, legacy overlap and genuine test delivery wait on this permission and provider evidence.
- [ ] Account-specific marketplace, country, KYC, bank ownership, reserves and chargeback approval remain Whop-confirmation requirements.
- [ ] Over-released/withdrawn dispute awards and unresolved provider holds remain blocked for explicit recovery review; no automatic debit or provider chargeback acceptance.
- [ ] Real transactions remain NOT YET LIVE TESTED and wait on explicit founder approval. money_enabled=false; 14 accounts, 60 historical tasks, 66 pending posts and $8,830 archive stay preserved.
- [ ] Published dashboard performance comparison needs new visitor readings after publication.
