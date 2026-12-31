# Growth & Operations

## Integration

The Vite React app already routes /admin/:section through Admin.tsx and the shared AuthProvider. The growth section uses the directory capability in team-access.ts and the database team_can function from 0194. The admin_ RPC prefix is required by check_request_access for team-only identities. current_team_role handles employee revocation. Only is_super_admin unlocks the complete response, exports, private file reads and founder actions. Admin staff get CRM, success follow-ups and operational digests. Other roles have no access. Assigning a record never grants access. Owners are active linked identities from employees.

Migration drizzle/migrations/0205_growth.sql follows 0204. Apply first to a disposable staging copy using the existing migration runner after review. No change is required to customer checkout, Whop handlers or profile writes. The growth schema is private, RLS enabled with no browser policies, and accessed through explicit security-definer functions with empty search paths. A service role or restricted database operator can load the separate reporting ledger. Keep this schema outside the exposed API schemas. Never put a database URL into the Vite environment. Revert the UI first if needed and retain private history.

## Operator guide

1. Sign in via /team-login and open /admin/growth. Use UTC date controls on Overview, Marketing and Conversion. Refresh fetches a new snapshot. Notification topics produce an in-app digest at load or refresh, deduplicated per viewer and message over 24 hours. Open Notifications to toggle topics or review history. No email or background worker runs. Set a ticket follow-up to High or Urgent for escalation since support_tickets has no priority.
2. Add leads with consented details. Email uniqueness ignores case and surrounding whitespace. A matching confirmed profile shows its registration date on read. Archive via Stage to retain prior versions. Assign customer cases through Customer Success. Assignments here are records for the admin team, with no automatic delivery to non-admin assignees.
3. Select Muse Reports and the month, then Import or enter Muse report. Supply one content record per import. CSV and first-sheet XLSX accept headers and one row, or two-column field/value pairs. Use literal values and a text YYYY-MM month. Text PDFs accept one Field: value per line, up to 30 pages. Files are limited to 5 MB. Review the values, supply missing counts only with evidence and save. A recognized file with unsupported layout can be preserved with manual entry. Originals are private immutable bytes attached to the record. Treat downloads as untrusted third-party documents. No OCR or malware scanning is included.

```csv
Month,Platform,Campaign,Content,Type,Videos,Views,Reach,Impressions,Engagement,Likes,Comments,Shares,Clicks,Visits,Leads,Conversions,Funnel,Results,Notes
```

4. Use the same platform as the tagged channel and the same campaign label as utm_campaign. Content is the stable comparison key. Engagement is a count, divided by impressions. Ranking stays within platform, campaign and month. Site figures repeat for each item in a campaign. Never sum them or reach across content. The match indicates campaign-level association only.
5. In Monthly Business Reports choose a month and Generate and save. Use Print / Save PDF or CSV. Open a snapshot and Record feedback to link a founder decision. Use the tracker to update status, results and completion notes. Previous decisions also appear in subsequent snapshots.
6. Referrals are reviewed manually. Use a distinct invitation code for each pair of verified accounts, attach evidence as text and record the qualifying date. Automatic attribution and payouts are disabled. Review for shared identities before marking eligible. Different emails alone cannot prove distinct people.

## Evidence and limits

Visitor-days count a browser once per UTC day on page load. Browser IDs reuse the funnel key and respect DNT and GPC. Only short labels are retained. Pre-signup first visits link within 30 days on the same browser, one account per identifier. This is first-party attribution evidence, not proof of identity. Blockers, shared devices and deleted storage can affect results. No historical backfill of anonymous visitors. Counts before instrumentation reflect only captured rows. Treat the public visit endpoint as untrusted and monitor volume at the existing gateway.

Confirmed profiles excluding team identities use main_role. Activity uses retained login records. Missing sign-ins can overstate inactivity. Tasks use live rows and creation dates, approvals use the first approved task snapshot, response checks use current fixed applications, offers or assignments, and locks are shown separately from selected fixed hires. No-response status can change after a report is generated. Archived snapshots preserve what was observed. CRM qualification counts distinct leads whose qualified state was saved in the window. Active Pro and MRR use the last covered start or renewal unless cancelled. Churn is the fraction of opening members absent at close. Renewal share uses renewals divided by renewals plus cancellations. It cannot establish the number of contracts due. Task refunds use live completion dates. Gross USD excludes deductions. Blank evidence is displayed as a dash for unsupported billing periods.

The read RPC currently returns full operational snapshots to authorized roles. Load-test before large-volume rollout and consider paginated reporting for long histories. Validate existing email/retention obligations, report file size limits at the gateway and query latency before release. The isolated tests exercise an abbreviated schema and team capability function, not a deployed Supabase instance.

## Live subscription evidence

Existing Pro verification updates profile state. Payment references do not supply a complete user-level Pro amount, renewal and cancellation history. Do not infer amounts from plan labels or replay the webhook inbox. Obtain a reconciled complete USD export from the authoritative live provider, with stable event IDs and verified marketplace profile mappings. No automatic sync is enabled. Use one effective membership per member at a time. Include every previous event on subsequent imports. The JSON contract is:

- currency must be USD, completeFromInception must be true, cutoff must be a UTC ISO timestamp through which coverage is complete.
- events is an array. Each row requires reference (unique string), member (profile UUID), occurred (UTC ISO timestamp), event (start, renew, cancel, fail or refund), cents and monthly_cents (nonnegative integers), promo (boolean), environment (live), archived (false). Start and renewal require positive paid amounts. Use effective termination dates. A refund alone does not cancel a membership.

Validate offline with `node scripts/growth-billing.mjs /secure/path/report.json`. Only after separate approval, an operator can set GROWTH_DATABASE_URL and append `--import` to run the atomic database import. The account needs temporary tables, profile ID read access and reporting ledger grants. The script refuses regressing coverage, missing or modified prior evidence and unknown members. It cannot authenticate the origin of a file. Require reconciliation before import. Refresh coverage each reporting cycle. No credentials, reports or production migrations are included.

## Checks

Use Node 22, npm ci and TZ=UTC. Run npm test, npx tsc -p tsconfig.app.json, npx tsc -p tsconfig.node.json and npm run build. Run npx vitest run src/growth for the isolated feature suite. Browser previews use synthetic fixtures with external network requests blocked. Validate deployed role sessions, PDF printing, provider reconciliation and end-to-end staging migration before release.
