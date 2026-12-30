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

- [x] Fix workers linked only to an old test payout account being unable to start live payout setup (migration 0201, onboarding function, Payout details page).
- [x] Correct two staff records (Dhruva, Kaveendra) that still said Super Admin while their real access is Admin.
- [x] Verify with Whop quotes: standard Pro $97, FFO49 $49; live webhook signature/envelope checks; India $10 payout fee $1.50; financial fingerprints unchanged; legal pages published.

## Waiting on others (no money authorisation given)

- FFO49 stays off. Hosted checkout lets buyers remove the code. Supported route: card form in the app (Whop Checkout element confirmation token), server payment quote with promo_code_id, then a server payment with that quote_id; Whop refuses rather than charging full price. Build only on the owner's word.
- Whop must accept the test card: all eight earlier live attempts were blocked as high risk (score 92).
- Test worker (owner's answer, 30 Dec): a new person, not Dhruva; signs up with their own details, finishes live identity checks and saves a bank account; then exact payout quote.
- Test client (owner's answer, 30 Dec): the owner, on a new client account with his own credit card. Whop's go-live guide (docs.whop.com/developer/payments/go-live-with-payments, step 8) tells owners to make one low-price purchase of their own product with a real card. One attempt only, honest name and real billing address; sellers report bans after repeated self-purchases, and eight earlier live attempts were blocked, so Whop should clear the card first.
- Owner confirms `account.deleted` is saved in the Whop webhook, sends a Whop test event, and deletes the unused checkout link ch_GxfuTcpwuBJGFmW (the app key cannot delete it).
- Owner publishes the Payout details fix and separately authorises the $12.22 test.
- Staff two-step sign-in needs the staff members themselves. Automated signed-in checks stay blocked: temporary sessions carry no device ID, by design.
