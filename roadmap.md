- [x] Create Cloud tables, signup profile/role provisioning, and row-level access rules.
- [x] Add five-factor ratings, 48-hour moderation, completion rehire prompt and public rehire percentage.
- [x] Add automatic protected admin activity logging and filterable admin review/log screens.
- [x] Verify rating and logging rules and signed-in screens; 15 tests pass, live admin queue/log and directory load without errors.
- [ ] Verify real completion → rating → admin approval through the UI — no submitted tasks or ratings exist; isolated database flow passed without altering real tasks.
- [x] Add required consent to both signup roles, server-stored acceptance/time, and Terms/Privacy placeholder pages; both roles' gates and links checked, 15 tests pass, deployed schema/trigger verified.
- [ ] Verify consent/time read back after a real signup — reserved test email domains are rejected; UI submission was simulated, and no live test account with a usable email was supplied.
- [x] Add two-step signup with role cards and optional client categories / worker skills and preferences; desktop/mobile interactions, schema, lint and 34 tests pass.
- [ ] Verify signup preferences read back from a newly created profile — Cloud rejects reserved test email domains, so real signup persistence remains unchecked.
- [x] Rebrand public pages and sharing metadata as FrustFreeOps task marketplace; retire agency navigation and booking routes; desktop/mobile and both signup CTA selections verified.
- [x] Standardize USD prices/input prefixes, task spacing/status badges, and admin sections; 24 tests pass and live admin desktop/mobile checked (current account is Worker, so client form was not exercised).
- [x] Add email/password signup and login with Client/Worker selection and email-confirmation messaging.
- [x] Add role-specific dashboards, task creation/browsing, and sign-out.
- [x] Validate database policies, app rendering, responsive navigation, and preview diagnostics.
- [x] Add validated client task posting with fixed categories, price, and deadline.
- [x] Add worker category/price filters and secure task locking.
- [x] Test task rules and validate dashboard types, lint, database rules, and preview build.
- [x] Add lock expiry (2h under $20, 24h otherwise), expired-lock release, locked tasks with countdown and Submit Work.
- [x] Submit Work with notes, file or link; client Approve / Request Revision / Dispute review.
- [x] Ratings after approval, worker rating/Verified badges, admin page (talawarsukesh@gmail.com).
- [ ] Verify a confirmed Client can post a task and a Worker can filter and lock it — test-account creation failed, so the real two-account round-trip remains unchecked.
- [x] Add permanent task/message/status audit records and server-checked dispute resolutions.
- [x] Add participant task chat and admin evidence, resolved history, all-task filters.
- [x] Test resolution amounts, database safeguards, signed-in evidence/filters/decision forms, and worker conversation access (24 checks pass).
- [ ] Verify an actual message send and final recorded resolution end-to-end — the only live task is a real dispute; no test messages or final decisions were saved to it.
- [x] Add secure worker balances, earnings ledger, withdrawal requests, worker wallet and admin payout tracking; saved preference read back through signed-in UI, desktop/mobile checked.
- [x] Credit net earnings atomically on approval with unique ledger entries; no retroactive credits.
- [x] Apply tiered client/worker fees: under $20 10% min $1; from $20 8%, from $100 6%, from $500 5%; fee snapshots and 44 tests pass.
- [ ] Verify approval → funded withdrawal → manual paid completion through live UI — only a real disputed task and zero balances exist; read-only test connection prevents rollback fixtures, so no real money records were fabricated.
- [x] Add sandbox Whop payout onboarding, worker dashboard verification banner, and verified status after return.
- [ ] Complete a real sandbox onboarding as a worker to confirm the Verified ✓ result end to end.

- [x] Add task price ranges, secure admin pricing review, client revisions, and clear statuses; 35 focused tests pass, live posting → request changes → edit/resubmit → decline verified with a permanently retained declined test record, mobile layouts checked.
- [ ] Verify in-range pricing approval → worker feed with a real task — no authorized task to publish was supplied; test task stayed private and declined to avoid offering nonexistent work.
- [x] Add confirmation, exclusive five-minute standard-task negotiations, isolated chat, and client accept/decline with acceptance-only locking.
- [x] Verify negotiation/premium database rules and simulated client/worker screens; 35 tests pass and desktop/mobile dialogs checked.
- [ ] Verify negotiation with two live participants — no authorized test task and verified worker supplied; isolated database functions and simulated UI flows passed without changing real tasks.
- [x] Add protected subscription-member premium access, $700+ project classification, a separate worker feed, and admin access toggles.
- [x] Replace premium worker self-acceptance with client-selected tag matches ranked by rating; no numeric cutoff is invented.
- [x] Set Premium subscription display to $97 every month.
- [ ] Connect recurring premium payments — billing provider not connected; admin access toggles do not collect payment.
- [x] Add explicit client Premium placement and task tags, pricing-approved matching notifications, ranked worker selection, and direct final assignment/chat without negotiation.
- [x] Test premium matching, notification privacy, final selection, and standard-flow regression; isolated database flow and simulated desktop/mobile posting, selection/chat and notification readback pass.
- [ ] Verify premium pricing approval → notifications → final selection with live participants — no authorized premium test task and verified matching worker supplied; real tasks were not changed.
- [x] Add 48h dispute window, Mark as Used/Delivered Final, worker revision-round proposals, all-admin dispute alerts with admin chat, and client-approved extra charges.
- [ ] Verify the dispute window and extra-charge approval with live client/worker accounts — no authorized test task supplied.
- [x] In-app worker deadline reminders at 50%, 24h and 2h before deadline, skipped once submitted.
- [ ] Email copies of deadline reminders — waits on the user setting up an email sending domain.
- [x] Client verification before posting; non-blocking worker payout banner, daily in-app reminder, withdrawals gated on verification.
- [ ] Verify client sandbox verification end to end with a real client account.
- [x] Expand Users with all accounts, role/verification filters and sorting, and complete filtered CSV export; live signed-in filtered CSV downloaded and desktop/mobile checked.
- [x] Replace email-based admin checks with protected team roles and super-admin-only assignments; bootstrap checked, 111 tests pass, live admin access/export verified.
- [ ] Verify changing a team role through the live UI — no disposable account supplied; existing real staff permissions were not changed, isolated assignment/security tests pass.

- [x] Add private account identity submissions and admin review queue; identity approval immediately enables task posting/interest/premium selection independent of qualification and payout verification, with withdrawal-only Whop checks and three monthly reminder periods; 122 tests pass and simulated desktop/mobile upload/reject/resubmit/approve workflow passes.
- [ ] Verify live identity upload and staff approval through the UI — disposable account creation failed; no real identity documents or account approvals were fabricated.

- [x] Add protected Free/Pro plans, fixed monthly high-value feed allocations, client active-task limits and Pro rated-worker direct selection; remove per-task Premium; 141 tests and simulated desktop/mobile posting/selection/chat checks pass.

- [x] Connect paid Pro subscription checkout — supplied Whop link is connected; super-admins activate Pro only after confirming payment, with no automatic webhook yet.

- [x] Set Pro display to $97 USD/month and confirm seller business country India.

- [x] Check paid Pro subscription provider eligibility for confirmed seller country India; built-in providers are not available for this seller/product combination.

- [ ] Verify live Free/Pro posting and direct worker selection — disposable account creation failed; no real tasks or account plans were altered.

- [x] Add role-specific Pro upsell on account/dashboard/wallet visits with server-persisted 12-hour cooldown and twice-daily cap; 27 targeted tests pass, live Client dismissal persists across reload/visits, desktop/mobile popup checked.
- [x] Add super-admin plan toggle for manually confirmed payments; protected activation tests pass, live confirmation/cancel checked without changing a real plan.
- [x] Connect Pro popup checkout to the supplied Whop $97/month payment link; exact destination verified in the live popup.
- [x] Payment Due flow: approval → payment_due + fee, client Pay Now (Whop), webhook or admin Mark Paid opens task; admin take-down; automatic Pro on payment.
- [ ] Live Whop payments — waits on Whop API key, company ID and webhook secret from the user.
- [ ] Next prompts: navigation restructure, worker profiles/history + client onboarding, admin revenue + unified styling.
- [x] Prompt 2: navigation, workers directory, fast feed, suggestion box, account menu, last seen
- [x] Prompt 3: worker history/reviews, client onboarding gate
- [x] Prompt 4: admin revenue, unified internal styling
- [x] Streamline worker Whop onboarding, client profile-only posting, retire manual review; 22 new rule tests pass and signed-in client screens checked.
- [x] Switch worker payout onboarding to live Whop; sandbox account references preserved and never accepted as live approval; dedicated live key passes account-access check.
- [ ] Complete a real worker’s live Whop identity check — requires a worker to supply their ID/bank details to Whop; test-account creation failed. Pending/approved UI transitions checked with simulated states.
- [x] Deploy automatic Whop cancellation refunds with confirmed status, retry safety and protection-fee exclusion; 32 focused tests pass.
- [ ] Enable live Whop refunds — current WHOP_API_KEY receives 403 on refund reads; needs payment:basic:read/payment:manage, plus refund.created/refund.updated webhook events (developer:manage_webhook for automatic configuration). No Whop-paid tasks exist for a live refund test.
- [x] Grant Dhruva complimentary Pro and Support access without falsifying payout verification; signed-in /auth redirects to Admin.
- [x] Protect primary owner's roles/account from other staff; live Support role-change attempt blocked and isolated security tests pass.
- [x] Fix work submission blocked by notification types; meeting link on booked calls (cleared on "not a fit"); worker skill tags on profile and directory.
- [ ] Verify meeting link + skill tags with live client/worker accounts — no sign-in details available to the agent.
- [x] Notifications in left panel, theme selector removed from Settings, personal track record, email-code sign-in and authenticator 2-step sign-in; signed-in Settings and panel checked.
- [ ] Verify a real emailed sign-in code and a real authenticator setup — needs the user's inbox and phone; the agent's test session cannot enroll.
- [ ] Future: team onboarding for large projects — idea only, not yet specified.

- [ ] Offer Pro to workers again — waiting on the user's list of worker benefits; until then the Pro offer is hidden for workers (proBenefits in src/lib/pro-upsell.ts).
- [x] Pro for workers: $400+ projects Pro-only (server-checked), extra filters and sorting, benefits listed.
- [x] Support desk: user ticket form with screenshot upload, admin Support Tickets tab with status and replies.
- [x] Forgot-password countdown timer with light red alert.

- [x] Replace the retired introductory price with regular Client Pro at $97/month.
- [x] Show BETA49 ($49/month for 3 months, then $97/month) on the home page for 30 days; 9 tests pass and desktop/mobile plus automatic expiry/reload verified.
- [ ] Verify Whop coupon billing — BETA49 was configured by the owner; no real discounted payment has been made.
- [ ] Follow-up requested: build favourite workers, task recommendations and one-click rehire; keep Soon tags until that follow-up.

- [x] No team approval: a posted task goes live once the client pays; every client reviews an interested worker's profile and accepts or declines; rule tests pass.
- [x] Profile pictures for clients and workers; Support and role switch only in the account/profile menu; Meet the Team on the home page (photos pending from the owner).
- [ ] Verify post → pay → live → interest → accept → assigned with real client and worker accounts and a real Whop payment — needs a second verified account and a card payment.
- [x] Home is the explorer feed (full task details, poster, posted time, funded label, keyword suggestions, filters, sorting); Coming Soon moved to Home by role; Tasks tab shows the task list first.
- [x] PDF updates: Home category rows with Not Interested, Coming Soon top right, email login link, any secure link or file upload, cross-role reports with optional description, Revoke Access, notification popups with Mark all read / Clear all, five client rating questions, Client Free vs Pro table, BETA49 banner on the client dashboard only, Meet the Team on About.
- [ ] Verify a real emailed login link, a worker's Not Interested, and revoking a real member — needs the user's inbox, a worker account and a disposable member.
- [x] Mandatory Terms of Service popup at sign-in (Accept / Decline signs out with a notice), one-time role welcome, acceptance time stored per account, and the FAQ & Guide page in the main navigation.
- [x] Terms popup and /terms page show the owner's draft Terms PDF word for word.
- [ ] Final Terms of Service text — the owner will supply it later; his draft still holds bracketed notes for a lawyer and an unfilled "[X days]".
- [ ] Verify Accept → welcome message and Decline → sign-out notice with a real account — a test member cannot be created (signup requires consent details) and pressing either button as the owner would record his acceptance or sign him out everywhere.
