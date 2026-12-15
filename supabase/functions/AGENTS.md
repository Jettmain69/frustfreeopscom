- Whop task checkouts send an inline `variant` + `account_id` and pin `Api-Version-Date`; legacy inline `plan` is rejected.
- Withdrawals run in withdraw-funds: payout method check (else payouts_portal link) → request_withdrawal reserve → Whop transfer → quote → payout; webhook payout.*/transfer.failed settle via service-role RPCs, and failed payouts are pulled back from the worker's Whop balance before refunding the wallet so no one is paid twice.
- Whop balance transfers must send `type: "balance"`; whop() logs only the error type and message.
- manage-subscription shows/cancels the caller's own Pro membership (profiles.whop_membership_id, cancel at period end); the plan changes only via whop-webhook, and Pro without a membership is complimentary.

- Whop rejects dynamic plan titles over 30 characters and non-https redirect URLs, so checkout titles are cut to fit and a localhost origin cannot start a task checkout.
- Pro checkout sends `variant_id` (the plan of the owner's Whop Pro page, PRO_PLAN_ID) with kind 'pro' metadata; legacy `plan_id` is rejected. PRO_CHECKOUT_URL (pro-upsell.ts) is only the fallback page: an untagged payment carries no user_id, so the webhook cannot upgrade the account.
- send-push accepts push endpoints only on the browser vendors' hosts (isPushEndpoint mirrors is_push_endpoint()); it reads the notification row itself, so callers pass only source + id and message text is never taken from the request.
- reminder-sweep is called only by the managed hourly schedule (authenticateCronRequest) and only runs sync_all_reminders(); it sends nothing itself.

- Auth emails use the managed SDK handler scaffold and retain its versioned imports; brand templates without replacing verification or delivery logic.
- send-notification-email is called only by the database with the push_config token; it reads the row and the member's address itself (emailFor in message.ts), never quotes chat or reply text, and returns EmailAPIError codes instead of retrying. App email templates share layout.tsx; redeploy it with preview-transactional-email after any template change.
