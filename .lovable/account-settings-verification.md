# Settings and recurring tasks — verification

Main project, Lovable Cloud. Migrations 0155–0160 add the account Settings contract, privacy and notification controls, role separation, recurring publication checks, canonical verified function definitions and private account-refresh doorbell. No test transferred money, erased an account or changed an existing business record.

| Check | Result |
|---|---|
| Focused regression suite | 85 tests passed across ten files |
| New Settings code lint | No errors; one existing-style fast-refresh warning |
| Latest application check | build OK |
| Main-project migration application | 0155–0160 applied |
| Independent review | One migration reliability finding fixed by full canonical definitions in 0159 |
| Recurring discovery | Isolated tests cover paid/unpaid, preferred-worker privacy, expired dates, paused/cancelled schedules and duplicate cards |
| Client Pro role separation | Isolated test covers Client Pro → Worker Free → Client Pro |
| Settings privacy, verification, deletion, preferences and export | Isolated permission/rule tests passed |
| Desktop/mobile ordinary login | Browser checked at 1280×1800 and 390×844 |
| Untrackable automatic session | Browser confirms protected Settings refusal and return to sign in |
| Signed-in Settings final browser pass | Blocked: automatic session lacks a device session ID; protection was not weakened |
| Real financial and irreversible actions | Not performed |
| Email/push delivery and SMS verification | Not exercised end-to-end |

Earlier Settings desktop/mobile navigation and a private JSON export were checked before tracked-session enforcement. They are not a final post-enforcement check. Whop card removal is integrated with provider deletion and rejects cards needed for active obligations, but no real card was removed in testing. Category wording remains as it was pending the owner's answer.
