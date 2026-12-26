# Controlled live testing • proposal only

No execution authorized. First pass every readiness gate, including [payment launch checks](https://docs.whop.com/developer/payments/go-live-with-payments). Require written founder limits, a consenting real client and verified worker, Finance with MFA and a separate observer. Use legitimate work only. Start each case with a measured baseline. Require an isolated allowlist and cap before unlocking. Stop if these controls are unavailable.

## USD expectations

Migration 0012 sets each side below 20 at 10% with 1 minimum, below 100 at 8%, below 500 at 6%, then 5%. Check 0163 and the actual database quote before consent. Figures exclude unverified provider fees, FX and taxes. Obtain the exact amounts before spending. Each row is independent except withdrawal following the first row.

|Case|Consent and expected accounting|Evidence|
|---|---|---|
|Fixed work 25|Client 27 including 2 fee. No wallet credit on funding or milestone. After delivery and approval record gross 25, commission 2, net available +23 once.|payment.succeeded, payment lookup, funded post, task, one earnings entry|
|Withdraw 10 USD|Only after cleared funds and supported minimum. Available 23 to 13, reserved 0 to 10, then 0 after success. Bank receives quoted destination amount. Stop if fee treatment differs.|transfer.completed, payout.created and payout.updated, bank confirmation and matching provider references|
|Hourly|Two hours at 10, authorized ceiling two hours. Approved gross 20, client 21.60, worker 18.40. Pause time excluded. No bonus.|One approved claim, one payment.succeeded, one credit|
|Partial refund and Finance settlement|Separate 25 task funded at 27. Proposed worker award 15, fee 1.50, net 13.50. Proposed client refund 10 only if Finance preview confirms retained 2 client fee. Stop on any variation.|Use a genuine mutually agreed adjustment only. Hold until provider refund.created or refund.updated and GET confirms success. Verify immutable settlement and single credit. Simulate disputes if no genuine case.|
|Pro and cancellation|Only after FFO49 is enforceable. Consenting eligible client pays 49 in cycle one, expects 49 twice more then 97 if retained. No worker entry. Separate approval to cancel at period end. Simulate future renewals.|payment.succeeded and membership.activated with owner and plan verified. Confirm cancel_at_period_end on membership.updated or membership.cancel_at_period_end_changed, then membership.deactivated and expiry of benefits.|

Reconcile amounts, currency, processor fees, provider net, unique references, event IDs, timestamps and before/after balances after each step. A redirect never proves settlement. Simulate failed payments, expired quotes, reversals, chargebacks, duplicate and out-of-order events only. Freeze immediately on mismatch using the [recovery plan](FRUSTFREEOPS-DEPLOYMENT-AND-ROLLBACK.md). Never retry an uncertain operation.
