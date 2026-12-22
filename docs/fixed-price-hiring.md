# Fixed-price hiring rollout

## Deployment order

1. Use a disposable Supabase environment with migrations through 0152, test accounts, and Whop in sandbox mode. Verify the database target and the preview's Supabase settings before testing. Never point a preview at live payment credentials.
2. Apply `drizzle/migrations/0153_fixed_price_hiring.sql` through the existing Drizzle migration runner (`npx drizzle-kit migrate` with `LOVABLE_DB_MIGRATION_URL` set securely for that target). Verify the PostgREST schema cache exposes `configure_fixed_call`, `fixed_board`, `my_fixed_projects` and `fixed_decision` to authenticated users.
3. Deploy the frontend to the same environment. No checkout or webhook deployment is needed. The new guards reject old interest actions on qualifying posts, so release the UI promptly after the database change. A Netlify preview by itself does not migrate Supabase.
4. After review and separate production approval, use the same order. Preserve application records and assignment guards if rolling the UI back. Older clients cannot manage new high-value applications.

The registration triggers apply prospectively. Fixed posts qualify on the stored price before fees. The existing verified payment callback links the post to its task. Old posts, hourly work, quotation purchases and negotiated reopenings keep their previous flows. The private tables have no member grants. The board gets a call flag and the current worker's status. Only the owner and currently shortlisted workers on an open project get the booking URL via My Tasks.

## Sandbox walkthrough

Use a client and two eligible workers with separate sessions. Give each project a future deadline.

- **Call off.** Post a $400 fixed project, leave the toggle off, review and pay via sandbox checkout. Wait for the verified payment. Have both workers apply for $400 on Home or Dashtask and refresh. In My Tasks, open Applicants, view a profile and go Back. Hire one worker after checking the name and price. Check the other worker sees Not selected.
- **Call on.** Post another $400 project. Turn on Require a call before hiring and supply an HTTPS appointment page. Fund it, collect two applications, shortlist one and check My applications in both worker sessions. Only the shortlisted worker should see Book a call. Opening the page must leave the project open. Decline that worker and verify the link disappears on refresh. Shortlist the second worker and, after the call, use Confirm call completed & hire.
- **Agreement.** Check Activity in both accounts. The project stays pending until both parties agree. Verify one worker starts work and no earnings are released at selection.
- **Controls.** Post $399.99 and check that normal interest still works despite checkout fees. Request quotations separately and verify workers can still propose prices.

Booking URL validation checks HTTPS syntax and rejects common room and public calendar URLs. The client is responsible for supplying a working appointment page. No external service is contacted to verify meetings.
