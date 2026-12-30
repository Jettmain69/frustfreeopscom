# Current work — Final production execution (30 Dec 2026)

- [x] Read the final launch instruction; confirm merged checkout baseline and production migration/financial lock.
- [x] Retrieve existing FFO Pro and FFO49 configuration read-only; preserve provider settings.
- [x] Remove legacy test-secret exceptions from webhook settlement and subscription cancellation.
- [x] Apply the previously pending 0199 worker safeguards and 0200 financial-gate comment; verify journal hashes, function bodies and permissions; regenerate profile types.
- [x] Run 435 distinct targeted tests in 24 files, compilation and independent review; fix the review finding so existing subscribers can cancel after their purchase window while money remains enabled.
- [x] Deploy ten matching server functions and record submitted source fingerprints; signed-out requests all return 401. Exact live source-revision enumeration is unavailable.
- [x] Publish release e405ebc at 30 Dec 2026 16:23:42 UTC and verify public home, worker country notice, India exception, employee login and blocked admin access in the published browser.
- [x] Verify unchanged tasks, posts, earnings, payout requests, refunds and archive fingerprints; financial lock stays off. Owner profile refresh metadata changed during normal preview activity, not financial fields.
- [x] Prepare smallest full-lifecycle test: $11.11 task, $1.11 client fee, $12.22 checkout before taxes, $10 worker wallet; India indicative payout fee $1.50, exact saved-destination quote still required.

## External dependencies (no money authorisation given)

- FFO49 checkout stays unavailable until Whop provides a verified, non-removable promotion mechanism for hosted account-linked checkout; no full-price fallback.
- Real-money testing needs named client/worker accounts, Whop-approved account arrangement, completed live worker verification and saved payout method, exact payout quote, and founder authorisation.
- Staff two-step sign-in and a real employee invitation/password/suspension check need the staff members/owner.
- Live signed-in checks are blocked because the temporary preview session fails the application's real-device session gate; no authentication safeguard was bypassed.
- Production webhook selections were confirmed by the owner; API reading of their settings is unavailable with the existing key. No extra permission is requested.
