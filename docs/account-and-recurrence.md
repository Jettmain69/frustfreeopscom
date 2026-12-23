# Account settings and recurring work

## Release order

Apply migrations 0155, 0156 and 0157 in order after 0154. Deploy the changed Edge Functions after the SQL, then the app. No production data changes are needed to populate Home. The migration uses the existing draft-to-task links.

- **0155** uses the scheduler's unique schedule and occurrence index. Creating a schedule saves a schedule only. Use **Review first posting** or **Upcoming Tasks** to publish through the normal paid or hourly flow. The scheduler never charges a card. Subsequent drafts require their own review. An idempotency key handles retried schedule creation. Each fixed occurrence is due at the next interval in the original time zone, including the last occurrence. The recurrence end limits advertising and generation. Historical tasks retain their deadlines.
- **0156** adds private account records, moderation of profile visibility, verified contact synchronisation, alert preferences and real session history. Current sessions seed the history. Approximate locations are unavailable without trusted device location data. The migration installs a PostgREST pre-request check. If the database already uses a custom pre-request function, the migration stops so the two checks can be chained. The deployment role must be able to set the authenticator configuration and add triggers to auth.sessions and auth.users.
- **0157** enforces session validity in Storage and authenticated Edge Functions and adds mode-aware payment method removal. The migration role must be able to add a restrictive policy to storage.objects. Reload PostgREST configuration and schema if the host does not process the migration notifications. Verify that a revoked device's previous access token fails a profile read.

## Provider requirements

Use Supabase Auth with secure email change and the configured Auth email hook (or templates containing the OTP), verified SMS delivery, and TOTP enrolment and verification. Keep email confirmation enabled. Configure Auth's current-password requirement where supported for direct provider clients. The app also verifies credentials in an isolated non-persistent Auth client. Social sign-in passwords stay with the identity provider.

Use matching Whop environments in the web app, database and Edge Functions. Setup uses the existing hosted checkout and verified payment method webhook. A previously saved method without environment metadata must be authorised again before removal. Whop requires a member-scoped reference and member:payment_methods:manage permission for removal. A subscription may prevent deletion. Use the provider's management URL when available. Private billing address and VAT details are account records. They do not rewrite Whop invoices or override provider tax calculations.

Configure the existing email and Web Push delivery functions and dispatch secrets. Category preferences apply to new alerts. Muting a category does not remove its underlying task, chat, ledger or payout. Auth emails and provider receipts remain separate.

## Member experience

The Worker editor counts a meaningful short bio, at least one skill, saved years of experience including zero, and a portfolio URL. Each is worth 25%. There is no completion gate. Contact, payment and subscription details do not affect the result.

Settings uses hash panels under /settings, preserving links to the Founding Member card, professional fields, client profile, notifications, subscription and sessions. A restricted profile stays accessible to existing project partners and administrators. Blocks affect discovery and preserve project access. There was no general member block list in the previous schema.

Deletion is a request. Review member_settings.deletion_requested_at through privileged operations, recheck obligations before processing, and preserve transactions and dispute evidence. No automatic erasure job runs. Exports are generated for auth.uid() and downloaded in the same signed-in browser with no public storage URL.
