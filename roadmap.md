# Current work — Final production execution (30 Dec 2026)

## Homepage video placement (1 Jan 2027)

- [x] Move the video directly below the hero, retaining the globe, headline and free signup buttons; add a quiet overview link.
- [x] Add clear play and duration labels over the existing branded poster; keep muted, user-started playback and download restrictions.
- [x] Add the process caption and repeat both free signup buttons under the video.
- [x] Desktop (1280px) and mobile (390px) browser checks passed: direct placement, poster and caption, signup links, no overflow, muted playback and sound controls; compilation passed.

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

- [x] Minimum withdrawal lowered from $10 to $5, with a check of the saved bank's own Whop minimum before money moves (most banks: $10).
- [x] Real money turned on for everyone on the owner's word (30 Dec 2026); FFO49 checkout stays off.
- [x] Full reset of pre-launch test history on the owner's word (31 Dec 2026); accounts, staff access, identity checks and settings kept; locked recovery copy in reset_archive.

## FFO49 resumption (31 Dec 2026)

- [x] Confirm live FFO49: active, $48 off for three billing cycles, unlimited redemptions, not new-users-only, one per customer, restricted to FFO Pro, expires 28 February 2027 18:30 UTC.
- [x] Resume promotional checkout and replace paused wording using the owner-approved hosted checkout with a clear full-price warning. Deployed whop-checkout; 41 tests, lint, independent review and isolated desktop/mobile display checks passed. Signed-in browser is blocked by temporary sessions having no trackable device; no real purchase was attempted.

## Waiting on others

- [x] Owner chose hosted FFO49 checkout with a clear warning; no in-app card form required.
- Whop must accept the test card: all eight earlier live attempts were blocked as high risk (score 92).
- Test worker (owner's answer, 30 Dec): a new person, not Dhruva; signs up with their own details, finishes live identity checks and saves a bank account; then exact payout quote.
- Test client (owner's answer, 30 Dec): the owner, on a new client account with his own credit card. Whop's go-live guide (docs.whop.com/developer/payments/go-live-with-payments, step 8) tells owners to make one low-price purchase of their own product with a real card. One attempt only, honest name and real billing address; sellers report bans after repeated self-purchases, and eight earlier live attempts were blocked, so Whop should clear the card first.
- Webhook `account.deleted` and test event confirmed by owner screenshots (30 Dec). Owner still deletes the unused checkout link ch_GxfuTcpwuBJGFmW (the app key cannot delete it).
- Owner publishes the site so the $5 minimum and the Payout details fix show; then runs the $12.22 test and tells us, so the records can be checked.
- Staff two-step sign-in needs the staff members themselves. Automated signed-in checks stay blocked: temporary sessions carry no device ID, by design.
- Owner decides whether to erase the locked recovery copy and the 99 old uploaded test files (98 task files, 1 support attachment).

## Whop account access (31 Dec 2026)

- [x] Add secure, read-only account-link access without changing payout actions.
- [x] Add Manage Whop account to Worker Wallet and Payout details.
- [x] Deploy the updated link service; 87 regression tests, independent review, compilation and isolated desktop/mobile button checks passed; signed-out management returns 401. Real signed-in Wallet and Whop account editing remain unverified because the temporary session has no trackable device; no real account link or money action was requested.

## Task payment refused by Whop (31 Dec 2026)

- [x] Find the cause: the live billing key lacks Create plans, Create products and Update products, so every task payment returns 403 (Pro checkout uses an existing plan and is unaffected). Confirmed with a repeat of the same request; no money moved.
- [x] Record Whop's reason in the logs and show the real reason on screen.
- Owner turns on the three permissions on the billing key in Whop; then re-check the key and a $14.30 checkout before he pays.

## Task payment permission fix (31 Dec 2026)

- [x] Found the cause of the 403 on the $14.30 payment: the live billing key was missing Create plans, Create products and Update products.
- [x] Owner granted all three (31 Dec 2026); re-checked the key and repeated the exact task-payment request without charging anyone - Whop now returns a working checkout link instead of 403.
- [x] Checkout handlers now show and record Whop's real reason instead of "Checkout is not available right now."
- [ ] Owner deletes the leftover check product "Task: verification" ($14.30, one-time, visible) from the Whop dashboard; the app key is not allowed to delete or hide products.
- [ ] Owner pays for only one of the two awaiting_payment copies of the $13.00 task (both still open), then tells us so the records can be checked.

## Worker withdrawal availability (31 Dec 2026)

- [x] Show verified Whop settlement dates next to the balance and in withdrawal messages, with no money movement.
- [x] 51 targeted tests and lint passed, independent review clean; deployed withdraw-funds; signed-out availability refused (401), simulated desktop/mobile date notice checked. Real signed-in Wallet is unverified because the temporary session has no trackable device.

## Dhruva team-only account (31 Dec 2026)

- [x] Delete only dhruvanaik27@gmail.com and its removed employee entry on the owner’s approval; verified zero Auth identities, profiles, marketplace roles, employee records and sessions. Other worker account still holds $11.70. Protected audit and legacy recovery records retained.
- Owner re-adds Dhruva through Add Employee as Admin using Pending · Send invitation email, not Link existing marketplace account.
- Old private avatar file remains in storage; file-deletion tooling is not available in this session.

## Sukesh Super Admin access (31 Dec 2026)

- [x] Grant sukeshtalawar18@gmail.com Super Admin access with an active linked employee entry and permanent approval log; leave both marketplace identities and primary ownership untouched.
- Owner confirms sign-in as the new Super Admin before a separately approved protected-primary-owner transition and fresh team-only recreation of talawarsukesh@gmail.com.

## FrustFreeOps explainer video

- [x] Confirm topic (How FrustFreeOps works), dark-and-techy style and English narration with captions.
- [x] Owner approved the 45-second landscape storyboard and workspace credit spending; Achird English narration, captions and no music.
- [x] Render the approved explainer MP4 for Files (45 s, 1920×1080, 60 fps, narration and captions, no music); frames, encoded speech transcript and audio levels checked. Real-time motion and listening review remain unverified; delivered as a draft. App unchanged.

## Homepage explainer playback (31 Dec 2026)

- [x] Add the approved 45-second explainer to the public homepage's How It Works section using CDN-hosted media and a poster frame.
- [x] Start muted, provide Unmute/Mute, remove download and picture-in-picture controls, and block the video context menu. Desktop and mobile browser checks passed for visibility, sound state and playback.
- Browser developer tools cannot be fully prevented from accessing media that a browser can play; no claim of complete copy protection.

## Launch homepage updates (31 Dec 2026)

- [x] Add the 1 January 2027 launch announcement to the homepage hero.
- [x] Add the Free to join / Commission only / launch line directly under the founding heading.
- [x] Add Contact, Terms and Instagram to the footer while retaining Privacy Policy; Terms opens the existing live page.
- [x] Use “personalized” throughout homepage content, including the homepage membership card, without changing other app screens.
- [x] Desktop and mobile browser checks and changed-file lint passed; Privacy and Terms page content was not changed.

## Lighter background checks (31 Dec 2026)

- [x] Live signals carry the kind of change, so a screen reloads only what it affects; hidden tabs wait and catch up once; idle safety-net timers slowed from 1-2 to 5 minutes, with one-minute checks while the live connection is down.
- [x] Workers' Home board keeps its one-minute check and live updates; simulated Home check showed posted, edited and removed tasks in 3-8 seconds without a refresh.
- [x] Unread chat counts read only the member's own conversations; payout rechecks no longer repeat on every tab switch. Server payout rules unchanged.
- [x] Independent review clean. Real signed-in Home not checked: the app refuses the temporary test login as an untracked device.

## Now-live homepage (1 Jan 2027)

- [x] Replace launch wording and update hero buttons with the free-joining line.
- [x] Repeat the buttons at the bottom and add a sticky mobile bar without covering the footer.
- [x] Checked 1280px desktop and 390px/320px phones: wording, signup links, sticky bar, footer clearance and no horizontal overflow. Compilation and changed-file lint passed; payments and legal pages unchanged.

## Professional role wording (1 Jan 2027)

- [x] Rename public, workspace, admin, profile, legal role terminology and Founding Member card labels without changing internal roles or membership numbers.
- [x] Align notifications, email and push role wording without changing delivery or stored records; deploy the matching services.
- [x] Check copy coverage, existing role behaviour and desktop/mobile signup displays; 146 targeted tests, compilation, changed-file lint and independent review passed. Real signed-in screens and actual notification delivery were not exercised; no live account or money action was taken. Existing rendered video narration, delivered emails, member-created content and stored historical records stay unchanged.

## Homepage search annotations and FAQs (1 Jan 2027)

- [x] Add matching visible FAQs, homepage process and category annotations, and static Organization/WebSite information without moving the existing sections.
- [x] Desktop (1280px) and mobile (390px) FAQ interactions passed; all answers and steps match search annotations, no horizontal overflow, video remains directly below the opening, and homepage-only annotations clear on legal navigation. Compilation and changed-file lint passed.
