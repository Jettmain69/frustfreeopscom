# FrustFreeOps Homepage Redesign — Operational Infrastructure Positioning

Reposition the homepage from "VA agency" to "Operational infrastructure for online businesses." Dark premium SaaS aesthetic, founder-focused, outcome-driven copy, dashboard/workflow visuals throughout.

## Global theme shift

- Switch homepage to a dark premium theme matching the violet header (`hsl(252 45% 12%)` base, `hsl(252 85% 60%)` primary accent, soft violet glows).
- Keep existing brand tokens; add a few dark-surface utilities (card bg, hairline borders, glow shadows) in `index.css`.
- Smooth section transitions, subtle grid/noise backgrounds, framer-motion fades (0.6s, 10–15px y, 80–120ms stagger per memory).

## Section-by-section plan

### 1. Hero (rewrite `Hero.tsx`)
- Headline: "Stop drowning in operations."
- Sub: "We build the backend systems — executive support, customer ops, workflows, and AI automation — that keep fast-growing online businesses running smoothly."
- Eyebrow badge: "Operational infrastructure for $300K+/mo businesses"
- Primary CTA: "Book Strategy Call" → /book-call (tracked)
- Secondary CTA: "See How We Work" → #how-it-works
- Right/below: stylized **operational dashboard mockup** built in pure HTML/CSS (cards showing "Inbox cleared", "SOPs live", "Automations running", task list, sparkline) — no external images.

### 2. Trust strip (new `TrustStrip.tsx`)
Compact dark band under hero with 5 authority pills + small stat tiles:
- "$300K+/mo operations supported", "48-hr deployment", "AI + Human hybrid", "NDA-protected", "Dedicated ops pod".

### 3. Services — outcome cards (new `ServicesGrid.tsx`)
4 premium dark cards with icon, outcome headline, bullet outcomes:
1. **Executive Support** — "Get your time back." (inbox, calendar, follow-ups, founder assist)
2. **Operations Management** — "Run on systems, not chaos." (SOPs, team coordination, dashboards)
3. **Customer Support Systems** — "Never drop a customer again." (tickets, onboarding, refunds, CRM)
4. **Automation & AI Systems** — "Scale without adding headcount." (workflows, AI agents, lead tracking)

### 4. Operational Systems We Build (new `SystemsShowcase.tsx`)
"Operational Systems We Build" — grid of 6 stylized mockup tiles built in HTML/CSS:
- Notion-style dashboard, workflow map (nodes + lines), CRM pipeline (kanban), automation flow, support inbox, task board. Subtle violet glow on hover.

### 5. Before / After (new `Transformation.tsx`)
Two-column comparison card. Left "Before FrustFreeOps" (red/muted X icons, chaos bullets). Right "After FrustFreeOps" (green/primary check icons, clarity bullets). Center divider with arrow.

### 6. How It Works (replace `HowItWorks.tsx` content)
4 numbered steps in a horizontal connected timeline:
1. Book onboarding call
2. We analyze your workflows
3. We build systems & structure
4. Your business runs smoother

### 7. Pricing — reposition tiers (rewrite `Pricing.tsx`)
Replace hourly/VA framing with operational tiers. Keep existing CTA links (Wise checkout + Calendly per memory).
- **Starter Support** — $14/hr flex framing repositioned as "Embedded support, minimum 10 hrs/wk" → Calendly
- **Growth Operations** — $1,200/mo (Most Popular, visually dominant, scale 1.05, glow ring) → Wise link, with onboarding Calendly secondary
- **Scale Infrastructure** — $20/hr task-based repositioned as "Project execution + system builds" → Calendly
Outcome-led descriptions, no "cheap VA" language.

### 8. Final CTA (existing `FinalCTA.tsx` — light copy refresh)
Headline: "Ready to run on systems instead of stress?" Primary CTA Book Strategy Call.

### 9. Page composition (`Index.tsx`)
Order: Header → Hero → TrustStrip → ServicesGrid → SystemsShowcase → Transformation → HowItWorks → Pricing → FinalCTA → Footer.

Update SEO title/description to operational infrastructure positioning.

## Files

**New**
- `src/components/landing/TrustStrip.tsx`
- `src/components/landing/ServicesGrid.tsx`
- `src/components/landing/SystemsShowcase.tsx`
- `src/components/landing/Transformation.tsx`

**Rewrite**
- `src/components/landing/Hero.tsx` (new copy + dashboard mockup)
- `src/components/landing/HowItWorks.tsx` (4-step operational version)
- `src/components/landing/Pricing.tsx` (operational tier framing, same links)
- `src/pages/Index.tsx` (new section order + SEO)

**Touch**
- `src/components/landing/FinalCTA.tsx` (copy refresh)
- `src/index.css` (optional: add dashboard-mockup utilities, glow shadow)

## Out of scope
- /scaling and /book-call pages (unchanged)
- Backend/data changes
- New images/photography (all visuals are CSS-built mockups)
- Partner/client name drops (per brand constraint)

Approve and I'll build it.