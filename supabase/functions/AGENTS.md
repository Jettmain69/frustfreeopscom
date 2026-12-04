- Whop task checkouts send an inline `variant` + `account_id` and pin `Api-Version-Date`; legacy inline `plan` is rejected.
- Withdrawals run in withdraw-funds: payout method check (else payouts_portal link) → request_withdrawal reserve → Whop transfer → quote → payout; webhook payout.*/transfer.failed settle via service-role RPCs, and failed payouts are pulled back from the worker's Whop balance before refunding the wallet so no one is paid twice.
- Whop balance transfers must send `type: "balance"`; whop() logs only the error type and message.
- manage-subscription shows/cancels the caller's own Pro membership (profiles.whop_membership_id, cancel at period end); the plan changes only via whop-webhook, and Pro without a membership is complimentary.

- Whop rejects dynamic plan titles over 30 characters and non-https redirect URLs, so checkout titles are cut to fit and a localhost origin cannot start a task checkout.
- Pro checkout sends `variant_id` (the plan of the owner's Whop Pro page, PRO_PLAN_ID) with kind 'pro' metadata; legacy `plan_id` is rejected. PRO_CHECKOUT_URL (pro-upsell.ts) is only the fallback page: an untagged payment carries no user_id, so the webhook cannot upgrade the account.
