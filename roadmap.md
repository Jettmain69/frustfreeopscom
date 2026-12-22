- [x] Add Settings login-session tracker with per-device, other-device and all-device log-out; 9 rule/display tests and live/simulated signed-in controls verified without ending real sessions.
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
- [x] Email copies of deadline reminders — sent as email copies of notifications (see below).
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
- [ ] Follow-up requested: task recommendations and one-click rehire; keep Soon tags until that follow-up (favourite workers are built).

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
- [x] Admin is a dashboard with a left menu and one view per section (Users, Disputes, Reports, Activity Log, Revenue, Tasks, Payouts, Support); Ban / Delete Account with confirmation, reason and activity-log entry; ratings publish immediately; worker qualification review removed.
- [ ] Verify a real ban (lock-out screen and Activity Log entry) and a real rating appearing at once — needs a disposable member and a completed task; no real account was banned in the check.
- [x] Dashtask/Urgent tag (automatic under 24 hours, or set by the client) with urgent tasks listed only in Dashtask; Pay Now posting that creates the task only after the Whop payment; one-time work-started message; worker Decline on invitations and assigned tasks; Revision Round tab with notifications; rule tests pass.
- [ ] Verify a real paid post going live, a lock showing the one-time message, a worker decline and a full revision round with live client and worker accounts — needs a card payment and a second verified account.
- [x] Worker/Client parity: full task details and client profile for assigned workers, Report Client on that profile, worker Raise a Dispute, Mark all read / Clear all always shown, in-app alert for every chat message, worker's rating on the approval confirmation; rule tests pass and the worker screens were opened signed in.
- [ ] Verify a real worker dispute, a real chat-message alert and a real approval showing the updated rating — needs a live task with a second verified account; none was created or changed in the check.
- [x] Favorites (heart on worker cards and profiles, Favorites section in the client dashboard); price-range filter with Normal / Advanced / Elite bands and a calendar deadline range on task searches; Request Quotation brief, Featured tag for Pro on Home, Quotations screen with two-way conversations and notifications; rule tests pass and the screens were opened signed in.
- [ ] Verify a real quotation request, a real worker response and its notification with live client and worker accounts — no real request was sent in the check (it would be shown to every member and can only be closed, not deleted).
- [x] Milestone module: AI plan at the Project Agreement for tasks under $399, immutable versions, confirmation by both sides, Milestones tab (submit/verify/revision), dispute valuation for staff, guide topic; 19 rule tests pass and the generator was tried on sample briefs.
- [ ] Verify milestones end to end with a real client and worker (plan in agreement → both agree → submit → verify) — no task is currently at the agreement or in-progress stage.
- [ ] Milestones later phases: formal scope-change requests with new plan versions, client-entered estimated hours, file uploads as milestone evidence, review reminders/escalation, learning from completed projects.
- [x] Quotations: workers click "I am interested" and send a quote; client accepts one (rest rejected) or rejects; accepted quote is paid and starts a task with that worker.
- [x] Re-open: client sends scope, price and deadline; either side re-prices any time; accept/reject; paid task locks to the worker.
- [ ] Check the new quote and re-open screens signed in as a Pro client and a Pro worker — no test accounts available; rules covered by tests and a dry run.
- [x] Owner's list of 5 Dec: new welcome wording, client profile completion (ring, tracker, public profile), no Home section for clients, Managed Hiring box on Tasks, Web Development category, tag suggestions, Done on the date picker, cancel confirmation, "Milestone deliverables", accept → My Tasks, two approval pop-ups, Upgrade to Pro section.
- [ ] Check with real accounts: accept an interested worker (lands on the locked task), approve work through both pop-ups, the welcome popup for a new member, and the client profile as seen by a worker — needs a live task with a second account.
- [ ] "Grammatical mistake after submitting review" — the exact notification was not identified; wording of the rating messages was tidied, waiting on the owner's screenshot or text.

- [x] Remove Home from the client menu (8 sections left); client lands on Tasks; Coming Soon box stays in Tasks.
- [x] Match middle workspace to the glass panels; remove the left categories' enclosing box without changing hover animation.

Owner's list of 6 Dec 2026:
- [x] Logo readable in light mode (left panel).
- [x] Uploads up to 2 GB per file (storage ceiling); remove 20 MB checks.
- [x] File attachments in task chat (client and worker).
- [x] Task details: every revision counted and listed; submission timeline for both sides and staff.
- [x] Several workers can be interested in one task at once; decline shows without refresh.
- [x] Work timer shows the real deadline when it is sooner than the lock window.
- [x] Client "Reject" after submission: reason required, task returns to the worker, payment held.
- [x] Client active status on the worker's screens.
- [x] Auto-approve 24h after submission when the client has not reviewed; final, no revisions.
- [x] Extra charges can be proposed/decided while a requested revision is in progress.
- [x] No worker Decline after accepting a task.
- [x] Worker sees submitted tasks as "awaiting review", never overdue.
- [x] Dispute evidence: file attachments for client and worker.
- [x] Workers section removed for workers.
- [x] Set button on calendars.
- [x] Milestones tab replaced by Progress tab: progress bar + phase checkboxes; client notified in app.
- [x] Email copy of phase notifications — sent as email copies of notifications (see below).
- [ ] Check with two live accounts: two workers interested at once, chat file, dispute evidence file, Reject, ticking phases in the Progress tab, and a real 24-hour automatic approval — the owner's account has no assigned task, so these screens were not exercised; rules are covered by tests.

Owner's second list of 6 Dec 2026:
- [x] Skill suggestions at sign-up; warning for an email that already has an account; "Choose a category" message.
- [x] "My Tasks" menu name; worker's "Ongoing tasks" tab (selected and ongoing only); Workers section for admins only.
- [x] Work timer runs until the task deadline (ongoing tasks updated).
- [x] Plan made at posting becomes active when a worker is accepted (worker ticks phases, client reviews); no "Prepare milestone plan" on such tasks.
- [x] Dispute alerts to both sides; acceptance pop-up wording; pop-ups missed while away show on the next visit and stay in Notifications; phase due reminders in the app.
- [ ] Phone/browser push notifications when the app is closed — not built; reminders appear in the app only. Email copies wait on a sending domain.
- [ ] Check with a worker account: the Ongoing tasks tab, ticking a phase, the acceptance pop-up and a dispute alert — the owner's account is a client with no ongoing task of its own, so these screens were not opened.

- [x] Web Push (VAPID): device registration, delivery function, database triggers, Settings switch, home-screen manifest; encryption round-trip, key endpoint and refusals checked.
- [ ] Confirm a push arrives on a real phone/browser — the test browser here cannot subscribe to a push service; owner to turn it on in Settings and press "Send a test notification".
- [x] Hourly background check so deadline and phase-due reminders are created (and pushed) with the app closed.

- [x] Hourly pricing (6 Dec 2026): Fixed/Hourly choice when posting, rate + maximum hours, no milestone plan, card authorized at posting and charged at the end for approved hours; worker start/stop timer plus reported hours; client approves hours. Rule tests pass; posting form checked signed in.
- [ ] Verify a real hourly task end to end (post → worker timer → hours → approve → card charge → worker credited) — needs a second verified worker account and a real card; the saved-card charge has not been run against Whop, and cards saved before 6 Dec 2026 fall back to the Whop payment page.

## Dashboard separation, 8 Dec 2026
- [x] Remove Activity's Task conversations section; separate interest, agreements and calls by active role and reset lists/dialogs on role switches. Two role-filter tests pass; signed-in client Activity and Completed tasks checked.

## Owner's list, 7 Dec 2026 (uploaded text)
- [x] AI keyword suggestions in search, skills and tag boxes; worker search and posting tags checked signed in
- [x] Terms: confidentiality (shared sources such as Git), circumvention (no contact/payment details; deduction and suspension), 24h automatic approval; seen on /terms
- [x] Worker can offer a revision round on approved work; client approves or declines (rule tested)
- [x] Recent earnings shows the task name; Search button after the filters; quotation "Not Interested"; confirmation before a worker declines an agreement
- [x] Expired timer on the worker's card after work is sent back past the deadline (timer and reminders follow the new time allowed)
- [x] Already in place, re-checked in code: chat files, dispute files for both sides, revision count in task details, several workers' interest with live refresh, Workers tab hidden
- [ ] Verify the worker-only screens (wallet names, Search button, Not Interested, decline pop-up, revision offer) signed in as a worker — only the owner's client/staff account was available
- [ ] Withdrawals fail at the Whop transfer step (15 of 16); the reason is now saved with each failed withdrawal — needs one new attempt to read it
- [ ] Upload size: task files already allow up to 2 GB (storage ceiling); raising it to 5 GB waits on the owner
- [x] 9 Dec list: Worker details only, Accept/Decline on post, single timeline under 24h, overdue section, hourly to Dashtask with menu number
- [x] Worker request history reflects Ongoing / Completed / Closed task state; closed worker requests have no action button.

- [x] Detailed worker task history and Closed labels for ended incomplete assignments; verified on the owner’s five history entries.

## Client Tools implementation, 11 Dec 2026
- [x] Hourly tasks show one whole-project delivery milestone, without generated or hour-based phases.
- [x] Featured workers means Pro clients' own Preferred Workers list; existing page and Add option verified without changing saved workers.
- [x] Post countdown expiry and no-Stop worker timer verified with browser-only data; server tests cover expiry, reusable drafts, assignment/interest refusal, timer start and automatic stop. Offline cleanup stays hourly.
- [x] Move all five Client Tools into a client-only left-menu category; My Tasks sections, five tool links, legacy redirects, Free template upgrade popup and desktop/mobile navigation verified; six regression tests pass.
- [x] Add secure template management and reuse in the existing posting form.
- [x] Add timezone-aware recurring schedules, draft generation and review without automatic charges.
- [x] Add spending insights using confirmed payments and completed refunds; older records lacking actual receipt amounts are explicitly excluded.
- [x] Add filterable, paginated historical client activity with correct references.
- [x] Extend favorites with private Pro preferred-worker notes and task preselection.
- [x] Add five live dashboard cards; Free UI navigation and filters checked on desktop/mobile, 33 unit/database tests pass; callback and webhook deployed.
- [ ] Verify live Pro creation → use template → payment, recurring draft → publication, and preferred-worker note → paid task — disposable account creation is refused by the existing signup trigger; no real account plan or card charge was altered.
- [ ] Reconcile historical spending with actual provider receipts — older confirmed tasks have no stored received amount; no estimated amounts are presented as actual spending.
- [x] Keep overdue client cards mounted during timer expiry refresh; clear the Expired / Overdue badge on viewing with owner-checked persisted read status. Browser-only task checks and 40 rule tests pass.
- [x] Slow background refresh timers (My Tasks 5s → 60s, notifications 15s → 120s, reminders every 5 min) and spread shared board refreshes; live rings still update screens at once.
- [ ] Load-test before relying on 5,000 simultaneous members — needs a larger Lovable Cloud instance; not measured.
- [x] Email copies of task notifications (incl. pre-acceptance chats and reminders), quotation alerts, team messages and support replies from frustfreeops.com; 4 rule tests pass, designs rendered, sender refuses a wrong token. A real inbox delivery is not yet confirmed.
- [x] Add optional private milestone feedback attachments; browser-only upload/history/open checks and seven upload/revision tests pass; independent review clean.

- [x] Replace the post-approval rehire prompt with Preferred Workers Yes/No, Pro-only; Free clients skip to rating. Five rule tests and browser-only fixed/hourly Yes/No checks pass; no real task or payment changed.

- [x] Remove the selected account-menu Support option and update Dashtask heading/description; browser checks passed (Dashtask used temporary staff-access response); task filters and billing unchanged.

- [x] Remove the platform 24-hour maximum from hourly posting and saved configurations; client-set maximum and worker reporting protections retained; browser and server tests pass.

- [x] Remove budget ceilings from fixed/hourly posting, templates, quotations and re-opening, unlock price bands and remove High-Value Projects Coming Soon. 130 tests pass; browser-only $40,000 payment review and 10,000-hour form checks pass; no provider charge attempted.
- [x] Recurring Tasks sections moved behind a View dropdown (Active Schedules, Paused Schedules, Upcoming Tasks, Past Recurrences); browser check confirms exactly one list shows at a time.

- [x] Remove worker revision request/offer controls; five rule tests and browser checks with temporary submitted/approved tasks confirm client requests and worker responses remain.
- Done (15 Dec): gold changed to #FAE421, outlined Upgrade to Pro button in the left menu, frosted glass for Pro members, outlined search boxes and Search button.
- Done (15 Dec): dark black-and-gold glass theme from the owner's brand board is the default look (gold gradient buttons, glass cards, bold italic headings); Light stays in the theme switch.
- Waiting on the owner: the Positec Bold Italic font file; the owner's font pack (15 Dec) held Inter Bold Italic, which headings now use (add an @font-face named 'Positec' and it takes over through --font-display).

- [x] Add persistent incoming-message counts to task conversation buttons and exact notification links; 17 tests and browser-only client/worker, worker-request, switched-role and late-fetch checks pass. Real messages and existing read status were not changed by browser checks.
- [x] Recurring Tasks: Timezone is a searchable dropdown of all timezones; list, search and selection checked in the form.
- [x] Activity Centre: every successful paid-task activity shows Transaction details; disputed and taken-down tasks use their own statuses. 28 focused tests pass; signed-in successful/disputed cards and transaction dialog checked, with taken-down rules covered by the isolated database test.
- [x] Spending Insights: Download report exports the active filters, summary, comparison, chart figures and transactions as CSV; signed-in download matched the three visible transactions and produced no browser errors.

- [x] Payout reconciliation (19 Dec brief): withdrawal states + permanent ledger, unknown-outcome handling, late reversals, checked database errors, Finance role + reconciliation section; 37 new mocked-Whop tests pass, screen opened as owner.
- [ ] Run one real sandbox withdrawal, failed payout and reversal against Whop, and enable transfer.completed / transfer.failed / payout.* on the Whop webhook — needs the owner's Whop sandbox dashboard; only mocked Whop responses were used.
- [ ] Two older pricing tests (pricing.database.test.ts) still fail on wording checks unrelated to payouts.

- [x] Connecting (19 Dec brief), foundation and marketplace link: menu entry, /connecting, live 3D globe with cosmic background, country lookup, worker task discovery with filters/list/interest, client live-task card with interested workers, own connection arcs by state, My Connections, History with replay, withdrawal and earnings views, post-payment and withdrawal redirects, on/off switches in Admin → Tasks → Connecting; 13 rule tests pass, desktop and phone screens checked (interest arcs with simulated data).
- [ ] Connecting: accept/select a worker, approve, request revision and raise a dispute directly on the globe (today these buttons open the existing My Tasks screens).
- [ ] Connecting: milestone counts on the active project card, per-event celebration animations (assignment turning green, completion pulse) the moment they happen, saved-task action, admin usage figures.
- Country policy (19 Dec): owner chose mandatory country at registration rather than a new Settings country selector; existing members without a country are not assigned an invented location.
- [ ] Connecting: two-account live check (worker interest → client sees the arc) and database privacy tests for connecting_overview — needs a second real test account.

- [x] Require a recognised country for Client and Worker registration, including skipped preferences; saved owner location India / Karnataka / Dharwar. 22 tests pass; registration gate and real Connecting replay checked in browser.
- [x] Show recorded states (not cities) in Connecting and keep same-state replay within conservative state interiors; 22 geography/privacy tests pass, live History and simulated same-state replay checked. The current connection’s worker has no recorded state, so it explicitly falls back to country-level.

## Public Connecting (19 Dec brief)
- [x] Public globe on the homepage hero (matched to the owner's hero design) and /explore, navigation, labelled sample journey, trust and pricing sections, registration intent with return journeys, client task draft, shareable task links, Share Journey with preview and revoke, admin funnel report, on/off switch. 64 rule and database tests pass; visitor flow checked on desktop and phone, member screens checked signed in as the owner without saving anything.
- [x] Owner's rule: new standard tasks public by default with an opt-out at posting; existing tasks and posts already awaiting payment stay private until the client opts in; switch on each open task; previews vanish when assigned, cancelled, expired or removed.
- [x] Owner's country rule: no country choice in Settings or Connecting; one-time locked prompt for legacy accounts; "Location unavailable" where missing.
- [ ] Public Connecting, not yet verified live: a real visitor registering as a worker, confirming the email and landing on the chosen task; a real paid post appearing publicly; creating and revoking a real shared journey; the country prompt on a real legacy account; a device without 3D. No test account or payment was available.
- [ ] Public Connecting, not built: link previews (title/image) for social apps on shared task and journey links, because pages are drawn in the browser; funnel events email_verified/onboarding as browser events (counted from records instead); hourly tasks are not public by default (opt-in on the task); Lovable visitor-analytics custom events (not available in this workspace run, a first-party report is used).
- [ ] Homepage shows "Completed projects: 29" from real approved tasks; confirm with the owner whether test projects should count.

## Founding Members and live community totals (19 Dec brief)
- [x] Homepage section (three live counters, progress, CTA), server-side founding memberships with 500 + 500 caps, badge on profiles/cards/Connecting/dashboard, admin controls with audit log. 14 rule and database tests pass; visitor view checked on desktop and phone, admin and signed-in homepage checked as the owner, live refresh confirmed with a test signal.
- [x] Owner confirmed: the 13 existing accounts are test accounts; marked, counters start from zero (un-markable in Admin).
- [ ] Not verified live: a real new registration raising a counter and receiving the badge, and two people competing for the last place at the same instant (the rule is covered by an isolated database test run one request at a time). No real member account exists yet.
- [ ] Email confirmation alone does not ring the live bell (no trigger on the sign-in records); that change shows on the next two-minute refresh.
- [ ] Old homepage rule tension: pre-existing test in pricing.database.test.ts still fails (unrelated).

- [x] Require country-dependent State / Region below Country for Client and Worker registration; changing country clears state, both validation layers enforce it and the profile retains it. Desktop/mobile registration steps and isolated account creation checked; no real new account was created.
- Founding 1,000 (19 Dec brief): owner uploaded the card reference image 'Founding member section with premium badge.png'; match the homepage section and card to it.

## Founding 1,000 programme (19 Dec brief)
- [x] Permanent numbered memberships (FFO-C/FFO-F 0001-0500) on the existing founding records, locked allocation, statuses, append-only history, duplicate-mailbox check, account holds; homepage section with the interactive card matched to the owner's reference, How to qualify, Settings → Founding Membership, one-time welcome pop-up, notice, welcome email, PNG download and sharing, new badge, early access switches, admin section (overview, memberships, backfill preview, early access). 30 rule and database tests pass; visitor homepage checked on desktop and phone, admin as the owner, member screens with a simulated membership answer.
- [ ] Not verified live: a real new registration receiving a number, the welcome email arriving, and two awards at the same instant (PGlite runs one request at a time; row locks cover it). No genuine member exists yet and no production membership was created for testing.
- [ ] Not built: push notification for the award, an Early Access tag on a real feature (no feature uses a flag yet), hourly background reconciliation (awards are retried on the member's next visit or from Backfill preview).

## Extra-charge checkout and revision destinations
- [x] Connect extra-charge approval to Whop payment, confirmed-only payment records and the same project Messages return; payment and webhook functions deployed.
- [x] Open the respective project's Messages from revision notifications, including the app-wide notification panel; both participant roles checked.
- [x] Check payment rules, finance totals, destination links and browser flows without charging a real card; 25 tests and seven desktop/mobile browser checks pass; independent review finding fixed.
- [ ] Verify a real extra-charge checkout payment and its signed Whop confirmation end to end — requires a client to complete payment with a card; all browser payments used simulated responses.

## Connecting return and line controls (22 Dec)
- [x] Add Back to connections to projects opened from Connecting, returning to History.
- [x] Add status-only line filters for both roles without changing records.
- [x] Test filter rules and desktop/mobile navigation: 16 tests pass; browser-only project data verified both screen sizes, filter persistence and all eight status controls.

## Cosmic workspace background (22 Dec)
- [x] Share Connecting's cosmic backdrop across the other signed-in sections, respecting effect and motion settings; desktop/mobile and light/dark readability checked in My Tasks, Quotations and Settings.

## Cosmic readability layer (22 Dec)
- [x] Shared charcoal reading layer, lighter helper text and solid menus in cosmic dark mode; contrast measured on client sections (My Tasks, Activity, Client Tools, Quotations, Messages, Upgrade, Suggestions, Support, Settings) on desktop and mobile, top and scrolled, plus an open dropdown; light mode unchanged.
- [ ] Not checked with a worker or staff account: Home, Dashtask, Wallet, DTO and Admin (they share the same layout; the signed-in check account is client-only).
