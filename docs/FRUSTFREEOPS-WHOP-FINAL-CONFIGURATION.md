# Whop configuration review • 26 December 2026

**Prioritize containment.** The public frontend still navigates outside the money gate. Ask Whop to confirm a reversible block on new purchases without affecting existing memberships before changing settings. This is a candidate configuration. Actual grants, UI labels, endpoints and deliveries remain UNVERIFIED. KEEP SELECTED means the founder reported this grant and the feature uses it. Reconcile against the live dashboard before acting. No Full Access.

## Changes only

1. Preserve the financial lock. Obtain proof of deployment, account approval, production grants and signed deliveries first.
2. Keep webhook management off billing. Prefer manual inspection. If the optional owner diagnostic is needed, authorize a separate short-lived key.
3. Request in-place coupon expiry and a binding checkout mechanism. Keep promotional purchases paused.
4. Verify parent and child delivery before deciding whether to add a child endpoint. Leave legacy hooks intact. No country changes.

## A–C • Credential review

B means WHOP_API_KEY, P means WHOP_LIVE_ACCOUNT_API_KEY. A means optional WHOP_WEBHOOK_ADMIN_API_KEY for refund-task's owner check only. All operations use Bearer auth on https://api.whop.com/api/v1 with intended Api-Version-Date 2026-11-25. See [OpenAPI](https://api.whop.com/api/v1/openapi.json), [version history](https://docs.whop.com/developer/api/versioning) and [guides](https://docs.whop.com/llms.txt). Operation summaries below are API descriptions. Exact checkbox wording requires dashboard evidence.

|Key|Scope|Recommendation|
|---|---|---|
|B|`checkout_configuration:create`|KEEP SELECTED|
|B|`plan:basic:read`|KEEP SELECTED|
|B|`payment:basic:read`|KEEP SELECTED|
|B|`payment:charge`|KEEP SELECTED|
|B|`payment:manage`|KEEP SELECTED|
|B|`payment:dispute:read`|KEEP SELECTED|
|B|`member:basic:read`|KEEP SELECTED|
|B|`membership:cancel`|KEEP SELECTED|
|B|`member:payment_methods:read`|KEEP SELECTED|
|B|`member:payment_methods:manage`|KEEP SELECTED|
|B|`checkout_configuration:basic:read`|OPTIONAL for read-only verification|
|B|`promo_code:basic:read`|OPTIONAL for read-only verification|
|B|`developer:manage_webhook`|NOT REQUIRED|
|B|`promo_code:update`|NOT REQUIRED|
|P|`company:basic:read`|KEEP SELECTED|
|P|`company:balance:read`|KEEP SELECTED|
|P|`company:create_child`|KEEP SELECTED|
|P|`payout:destination:read`|KEEP SELECTED|
|P|`payout:transfer:read`|KEEP SELECTED|
|P|`payout:transfer_funds`|KEEP SELECTED|
|P|`payout:withdrawal:read`|KEEP SELECTED|
|P|`payout:withdraw_funds`|KEEP SELECTED|
|P|`payout:account:read`|UNVERIFIED for hosted onboarding. Check link capabilities before removal|
|P|`identity:read`|UNVERIFIED for hosted onboarding. Check link capabilities before removal|
|P|`identity:write`|UNVERIFIED for hosted onboarding. Check link capabilities before removal|
|P|`company:delete_child`|NOT REQUIRED for current hosted flows|
|P|`payout:create_destination`|NOT REQUIRED for current hosted flows|
|A|`developer:manage_webhook`|OPTIONAL with approval. Remove after inspection|

### Operation map

Required for the corresponding feature except the optional A check. Security alternatives come from OpenAPI. Use the narrow matching grant above. A blank scope array means bearer authentication with no named scope listed. Confirm account-level authorization separately. Source references are relative to supabase/functions. Entry points use Deno.serve. Shared functions include whopProvider, whopRequest and findRefund. Static matching includes related call sites in each resource family and cannot prove runtime reachability.

|Key|Feature|Request|Scopes or alternatives|Source family|
|---|---|---|---|---|
|B|Create a checkout configuration|POST `/checkout_configurations`|checkout_configuration:create|charge-hourly-task\index.ts, create-dynamic-checkout\index.ts, whop-checkout\index.ts|
|B|Retrieve Variant|GET `/variants/{id}`|plan:basic:read|whop-checkout\index.ts|
|B|Create Payment|POST `/payments`|payment:charge|charge-hourly-task\index.ts, reconcile-dispute\index.ts, whop-webhook\index.ts, withdraw-funds\index.ts, _shared\whop-refunds.ts, _shared\whop-safety-events.ts|
|B|Retrieve Payment|GET `/payments/{id}`|payment:basic:read|charge-hourly-task\index.ts, reconcile-dispute\index.ts, whop-webhook\index.ts, withdraw-funds\index.ts, _shared\whop-refunds.ts, _shared\whop-safety-events.ts|
|B|Refund Payment|POST `/payments/{id}/refund`|payment:manage|charge-hourly-task\index.ts, reconcile-dispute\index.ts, whop-webhook\index.ts, withdraw-funds\index.ts, _shared\whop-refunds.ts, _shared\whop-safety-events.ts|
|B|List Refunds|GET `/refunds`|payment:basic:read|reconcile-dispute\index.ts, refund-task\index.ts, whop-webhook\index.ts, _shared\whop-refunds.ts|
|B|Retrieve Refund|GET `/refunds/{id}`|payment:basic:read|reconcile-dispute\index.ts, refund-task\index.ts, whop-webhook\index.ts, _shared\whop-refunds.ts|
|B|Retrieve Dispute|GET `/disputes/{id}`|payment:dispute:read|_shared\whop-safety-events.ts|
|B|List Memberships|GET `/memberships`|member:basic:read|manage-subscription\index.ts, whop-webhook\index.ts|
|B|Retrieve Membership|GET `/memberships/{id}`|member:basic:read|manage-subscription\index.ts, whop-webhook\index.ts|
|B|Cancel Membership|POST `/memberships/{id}/cancel`|membership:cancel or member:manage|manage-subscription\index.ts, whop-webhook\index.ts|
|B|Retrieve payment method|GET `/payment_methods/{id}`|member:payment_methods:read|payment-method\index.ts|
|B|Delete payment method|DELETE `/payment_methods/{id}`|member:payment_methods:manage|payment-method\index.ts|
|P|Create Account|POST `/accounts`|company:create or company:create_child|create-whop-subaccount\index.ts, reconcile-dispute\index.ts, reconcile-withdrawal\index.ts, withdraw-funds\index.ts, _shared\whop-safety-events.ts|
|P|Retrieve Account|GET `/accounts/{id}`|company:basic:read or company:balance:read|create-whop-subaccount\index.ts, reconcile-dispute\index.ts, reconcile-withdrawal\index.ts, withdraw-funds\index.ts, _shared\whop-safety-events.ts|
|P|Create account link|POST `/account_links`|Bearer|create-whop-subaccount\index.ts, withdraw-funds\index.ts|
|P|List Saved Payout Methods|GET `/payouts/methods`|payout:destination:read|withdraw-funds\index.ts, _shared\payout-flow.ts, _shared\whop-env.ts|
|P|Create Transfer|POST `/transfers`|payout:transfer_funds or payout:withdraw_funds or airdrop_link:manage|_shared\payout-flow.ts|
|P|List Transfers|GET `/transfers`|payout:transfer:read|_shared\payout-flow.ts|
|P|Retrieve Transfer|GET `/transfers/{id}`|payout:transfer:read|_shared\payout-flow.ts|
|P|Create Payout Quote|POST `/payouts/quotes`|payout:withdraw_funds|withdraw-funds\index.ts, _shared\payout-flow.ts, _shared\whop-env.ts|
|P|Create Payout|POST `/payouts`|payout:withdraw_funds|withdraw-funds\index.ts, _shared\payout-flow.ts, _shared\whop-env.ts|
|P|List Payouts|GET `/payouts`|payout:withdrawal:read|withdraw-funds\index.ts, _shared\payout-flow.ts, _shared\whop-env.ts|
|P|Retrieve Payout|GET `/payouts/{id}`|payout:withdrawal:read|withdraw-funds\index.ts, _shared\payout-flow.ts, _shared\whop-env.ts|
|A|List Webhooks|GET `/webhooks`|developer:manage_webhook or user:webhook:create|refund-task\index.ts|

Hosted account links handle verification and bank setup. No dedicated scoped token, direct KYC write, destination deletion or ledger listing was established. Reconciliation uses stored IDs and provider reads. Inspect balances on account retrieval. Check all pages of payout methods before selecting a destination. withdraw-funds currently reads only the first 50. Do not grant destructive permissions to fix visibility.

## D–F • Webhooks and secrets

Expected existing URL is the verified production SUPABASE_URL plus /functions/v1/whop-webhook. Confirm the actual gateway URL and anonymous transport settings before use. Require Standard Webhooks verification inside the function. Proposed names are FFO production parent and FFO production child. Pin v1 and 2026-11-25 on both. Parent uses child_resource_events=false and WHOP_WEBHOOK_SECRET. Optional child uses the same URL with ?delivery=child, true and a distinct WHOP_CHILD_WEBHOOK_SECRET. Provision only if approved. The existing URL continues to admit confirmed children to preserve combined delivery. The child route rejects parent scope.

[Webhook guide](https://docs.whop.com/developer/guides/webhooks) describes combined delivery. The [creation schema](https://docs.whop.com/api-reference/webhooks/create-webhook) describes child-only. Use separate routes for planning. Verify the actual pin, resource ID, enabled state, event list, last failure, duplicate targets and delivery history for each of the reported 37, 103 and 10 event subscriptions. Keep the disabled one disabled. Use only approved nonfinancial tests with known parent and verified child scopes. Compare delivery IDs, signature acceptance, inbox hashes and absence of balance changes. If combined delivery is proven, prefer one verified subscription. Never rotate or retire a hook until its replacement passes and the founder approves.

WHOP_COMPANY_ID maps to the parent business. WHOP_PRO_PLAN_ID maps to plan_qDwTYc6bkczpv. Keep all signing and API credentials in the cloud secret manager. No key values belong in this file.

### Event coverage

The current create-webhook enum is authoritative for this candidate list. Dashboard grouping, actual selection and dated delivery remain UNVERIFIED for every row. P denotes parent, C confirmed child. A source match means whop-webhook/index.ts recognizes the name, including imported safety lists. Validate every side effect before activation. Legacy went_valid and went_invalid are excluded.

Candidate recognized names by route, pending actual ownership and delivery evidence, total 26 parent and 13 child. Do not select Everything.

|Family|Event|Scope|Handler and action|Classification|
|---|---|---|---|---|
|account|account.deleted|P+C|recognized • refresh account status|UNVERIFIED|
|account|account.financing_approved|P+C|No mapped handler • review only|OPTIONAL|
|account|account.financing_denied|P+C|No mapped handler • review only|OPTIONAL|
|account|account.financing_disabled|P+C|No mapped handler • review only|OPTIONAL|
|account|account.updated|P+C|recognized • refresh account status|UNVERIFIED|
|deposit|deposit.succeeded|P|No mapped handler • review only|OPTIONAL|
|dispute|dispute.created|P|recognized • hold and reconcile|UNVERIFIED|
|dispute|dispute.updated|P|recognized • hold and reconcile|UNVERIFIED|
|dispute_alert|dispute_alert.created|P|recognized • review risk|UNVERIFIED|
|financial_activity|financial_activity.funds_available|P+C|No mapped handler • review only|OPTIONAL|
|identity_profile|identity_profile.approved|P+C|recognized • refresh KYC|UNVERIFIED|
|identity_profile|identity_profile.needs_action|P+C|recognized • refresh KYC|UNVERIFIED|
|identity_profile|identity_profile.rejected|P+C|recognized • refresh KYC|UNVERIFIED|
|identity_profile|identity_profile.updated|P+C|recognized • refresh KYC|UNVERIFIED|
|ledger_account|ledger_account.funds_available|P+C|No mapped handler • review only|OPTIONAL|
|membership|membership.activated|P|recognized • re-read entitlement|UNVERIFIED|
|membership|membership.cancel_at_period_end_changed|P|recognized • re-read entitlement|UNVERIFIED|
|membership|membership.deactivated|P|recognized • re-read entitlement|UNVERIFIED|
|membership|membership.trial_ending_soon|P|No mapped handler • review only|OPTIONAL|
|membership|membership.updated|P|recognized • re-read entitlement|UNVERIFIED|
|payment|payment.authorized|P|No mapped handler • review only|OPTIONAL|
|payment|payment.canceled|P|No mapped handler • review only|OPTIONAL|
|payment|payment.created|P|No mapped handler • review only|OPTIONAL|
|payment|payment.failed|P|recognized • verify funding and ownership|UNVERIFIED|
|payment|payment.pending|P|No mapped handler • review only|OPTIONAL|
|payment|payment.requires_action|P|recognized • verify funding and ownership|UNVERIFIED|
|payment|payment.succeeded|P|recognized • verify funding and ownership|UNVERIFIED|
|payout|payout.created|P+C|recognized • match reserved withdrawal|UNVERIFIED|
|payout|payout.reversed|P+C|recognized • match reserved withdrawal|UNVERIFIED|
|payout|payout.updated|P+C|recognized • match reserved withdrawal|UNVERIFIED|
|payout_account|payout_account.status_updated|P+C|recognized • refresh payout eligibility|UNVERIFIED|
|payout_method|payout_method.created|P+C|No mapped handler • review only|OPTIONAL|
|refund|refund.created|P|recognized • match refund claim|UNVERIFIED|
|refund|refund.updated|P|recognized • match refund claim|UNVERIFIED|
|resolution_center_case|resolution_center_case.created|P|No mapped handler • review only|OPTIONAL|
|resolution_center_case|resolution_center_case.decided|P|No mapped handler • review only|OPTIONAL|
|resolution_center_case|resolution_center_case.updated|P|No mapped handler • review only|OPTIONAL|
|setup_intent|setup_intent.canceled|P|No mapped handler • review only|OPTIONAL|
|setup_intent|setup_intent.requires_action|P|No mapped handler • review only|OPTIONAL|
|setup_intent|setup_intent.succeeded|P|recognized • refresh instrument|UNVERIFIED|
|transfer|transfer.completed|P+C|recognized • reconcile by reference|UNVERIFIED|
|transfer|transfer.created|P+C|No mapped handler • review only|OPTIONAL|
|transfer|transfer.failed|P+C|recognized • reconcile by reference|UNVERIFIED|
|verification|verification.succeeded|P+C|recognized • verify account|UNVERIFIED|

## G • FFO49

The founder reports promo_kzDpzLi5nmAT on prod_5MAjNkQY3PqfI, Beta Launch (FFO pro Subscription). Verify by GET /promo_codes/{id} with promo_code:basic:read. Require the same parent, product and plan eligibility, active code FFO49, USD flat discount 48 against 97 for three cycles, then 97. Require expires_at 2027-02-28T18:30:00Z (1 March 2027 midnight IST). Support escalation esc_pcpZDsX1uMcW4ZkL confirms the existing coupon is active with zero redemptions, USD 48 off for three months and no expiry. The expiry check therefore fails. Expiry must affect new redemptions only.

[Creation guide](https://docs.whop.com/developer/payments/create-promo-codes) supports setting expiry at creation. [Dashboard instructions](https://docs.whop.com/manage-your-business/growth-marketing/promo-codes) cover manual expiry. OpenAPI provides retrieval, activation, deactivation and deletion but no general update for this ID. Do not delete, recreate, manually expire early or request update scope.

### Server-side recurring payment assessment

Support reports that a direct promoCode can be omitted and an embedded code can be removed. Neither satisfies the advertised-price requirement. The [Create Payment operation](https://docs.whop.com/api-reference/payments/create-payment) and [OpenAPI](https://api.whop.com/api/v1/openapi.json) describe a possible server validation step. No payment was attempted and no alternate flow was implemented. Require confirmation for the production pin 2026-11-25 and this account.

|Question|Evidence and decision|
|---|---|
|Can the code be mandatory?|PaymentInput accepts promo_code or promo_code_id, never both. Invalid or ineligible values return promo_invalid. Blank strings count as absent. Refuse missing values, never retry without the discount. Direct and embedded checkout remain disabled for this promotion.|
|Does this create the recurring subscription?|[Subscription guidance](https://docs.whop.com/developer/payments/sell-a-subscription) establishes recurring variants and a checkout configuration path. Create Payment accepts variant_id, but the membership_id input adds a one-time item to an existing order. Do not use that input to create a subscription. Require written evidence that a saved-method purchase of this variant creates one managed renewable membership.|
|How many charges are discounted?|[Promo duration](https://docs.whop.com/developer/payments/create-promo-codes) counts billing intervals. Require repeating duration 3, zero initial fee and USD 97 renewal. Obtain an example showing 49, 49, 49, then 97 before tax, including crossing the redemption cutoff. Verify no loss of redeemed cycles on expiry. Never create three independent charges.|
|Who owns the membership?|[Saved-method guidance](https://docs.whop.com/developer/guides/save-payment-methods) requires matched member and method for the saved-card route. The latest schema also describes a confirmation token in other contexts. Do not assume that alternative is enabled. Create Payment promises payment metadata. Checkout documents membership propagation. Require proof of propagation for this route, including returned membership ID, variant, product and seller. Verify independently fetched paid payment and membership before entitlement.|
|Consent and SCA|A stored method does not demonstrate subscription consent. Require explicit authorization for cadence, three discounted payments, future full price, taxes and cancellation. Model buyer-present authentication with off_session false, HTTPS return_url, provider next action and [payment status](https://docs.whop.com/api-reference/payments/retrieve-payment-status). A redirect or initial creation response cannot grant access. Verify the dated 3DS challenge and return behavior.|
|Failures and retries|Collection is asynchronous. Preserve original references on timeout. Look up payment status and membership, reconcile signed events, and respect provider renewal retries and past_due. Never submit a new charge as a retry. Confirm the first-payment failure and abandoned challenge paths.|
|Cancellation and refunds|The existing end-of-period cancellation and payment refund operations are separate. Confirm whether refund, dispute or failed renewal changes access, renewal scheduling and remaining discounts. No automatic refund or cancellation.|
|Idempotency|Create Payment supports Idempotency-Key. The key alone cannot prevent duplicate subscriptions from distinct requests. A future implementation needs a durable single pending intent per account and variant, stable request key, atomic entitlement reconciliation and duplicate protection across tabs and delayed events. No new implementation here.|

**Follow up on esc_pcpZDsX1uMcW4ZkL** — Please confirm safe containment of new public orders while retaining existing renewals. Set the existing coupon expiry in place to 2027-02-28T18:30:00Z. Confirm this account's dated saved-method Create Payment support for a recurring variant plus a mandatory promo, membership and payment metadata, three discounted cycles followed by automatic USD 97 renewals, consent, 3DS, failed or duplicate attempts, cancellation and refund behavior. Provide sanitized nonfinancial examples or an approved isolated validation procedure. If unsupported, identify a provider-enforced subscription checkout. No message sent.

## H • Geographic eligibility

For IN, US, GB, CA, AU, AE and each European or additional country, client acceptance, KYC, provider minimum, currencies and worker rails remain UNVERIFIED. No country expansion. With approved account access use GET /payouts/supported_methods with country, account_id, USD amount, party_type and first. Follow page_info.end_cursor as after until has_next_page is false. Stop on repeated or missing cursors. Compare generic_only results separately with account-specific results, actual verification, destination currency, limits, fee, FX, arrival and quote. A generic rail does not establish buyer acceptance. FFO minimum is USD 10. See [payout launch](https://docs.whop.com/developer/payouts/go-live-with-payouts).

## I–J • Blockers and compliance

The December 6 support summary describes individual onboarding in India, delayed transfers, commission retention, partial refunds and later incorporation. Original emails were unavailable. [Seller terms](https://whop.com/seller-terms/) assign Whop a limited card-network and settlement role. [Transfer collection guidance](https://docs.whop.com/developer/platforms/collect-payments-for-subaccounts) assigns original payment responsibility, fees, disputes and refunds to the platform. FFO must budget for reversals. Verify the applicable tax mode, jurisdiction and remittance duties with qualified advisers. [Platform choice](https://docs.whop.com/developer/payouts/marketplace-or-payouts-platform) depends on who sells and who is owed. [Restrictions](https://whop.com/prohibited-products-and-services/) flag financial services including escrow and payment facilitation. Technical access cannot authorize a regulated model.

Obtain written confirmation for this Indian individual account, including project categories, delayed release and holds, internal wallet accounting, cross-border workers, maximum hold duration, reserves, chargeback allocation, tax mode and later entity transition. Ask which licensing or underwriting conditions apply. Seek dated webhook clarification if delivery tests cannot settle the discrepancy. Verify the provider-supported enforcement of promotional pricing before launch. No correspondence sent.

## K–L • Coordinated founder session

1. Provide read-only access to Cloud release identifiers, aggregate counts, secret names and Whop dashboard grants and deliveries. Never paste secret values. Record the financial lock before and after.
2. Reconcile the tables with actual labels and dated grants. Confirm the production endpoint, gateway, raw body integrity, plan response and coupon. Resolve approval and country issues. Approve only the necessary deltas.
3. After separately approved deployment, verify the new code revision and an approved harmless signed delivery per scope. Check duplicate/hash conflict handling, locked inbox retention, zero transactions and no automatic replay. Review legacy cleanup separately.
4. Require isolated role tests, checkout price evidence, user-visible payout costs, reconciled logs, signed release approval and a separate test window before any live operation.
