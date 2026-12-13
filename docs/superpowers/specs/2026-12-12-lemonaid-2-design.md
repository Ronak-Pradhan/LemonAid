# LemonAid 2: final feature set (design)

Finalized by the team on Sat Dec 12, 2026, 10:37 PM. Full deliberation, evidence and sources: issue #7 (feature set) and issue #1 (context, decisions 1-22). This file is the build spec; if it disagrees with an issue comment, this file wins.

## Product in one line

LemonAid is the accountability layer for NYC repairs: one record the tenant owns and the landlord can see, with the clock running, proof that a repair really happened, and escalation to the city when it didn't. Before renting, it shows how a building really treats its tenants.

## Users

- **Tenant** (primary, phone): often a newcomer, often reading in a second language. Free.
- **Small landlord or super** (no property software): claims the issue from a link, no install. Pays (Whop).
- **Pro** (plumber, handyman): opens a job link, uploads the after-photo.
- **Future tenant**: checks an address before signing.

## Pitch hook (verified)

"When NYC inspectors recheck repairs landlords swore were fixed, one in three isn't." HPD CY24 report to the City Council: 22,208 of 66,505 completed reinspections of class C certifications were false (33%); HPD's own recommendation 6 is to improve the tenant challenge process. https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf

Other allowed numbers: decision 22 in issue #1 only. Never state a Bilt fee.

## Features to build

### Existing LemonAid (non-negotiable, ported from the Next.js app in skarwa1210/open-ai-hack)
- **E1 Photo to issue:** photo in, AI names the problem, severity, NYC heat rule.
- **E2 Rights in your language:** en, es, zh, hi, bn, official sources.
- **E3 Letter to the landlord:** English plus the tenant's language. Sending it records the notice time that starts the clock (F2) and the meter (F4).
- **E4 Building history:** 311 complaints and HPD violations for an address.
- **E5 Tenant reports on the building timeline.**
- **E6 Newcomer cost check.**

### Core loop
- **F1 Shared repair record:** tenant opens an issue; landlord claims it from a link (no account); pro opens a job link. All screens update live over WebSockets.
- **F2 Repair clock:** time since notice, attempt count, next action, HPD class (A/B/C) with "if cited" wording. Our response targets are labeled as ours, never as legal deadlines.
- **F3 Proof of repair with attempts:** pro or landlord takes a live after-photo; AI pre-check (same spot as the before photo, problem gone, photo not reused, taken just now). Pass: "Fixed (pending resident)". Tenant has 72 hours to tap "Still leaking" (opens the next attempt); otherwise it closes as "not disputed". Tenant can confirm early. "Not disputed" and "confirmed by the resident" are always separate labels. Heat and hot water: the window only closes after at least one night at or below 55°F outside. The 72-hour notice is shown in-app and offered as a text message. Exportable proof package (the Whop unlock).
- **F4 Abatement meter, both sides:** estimated range from past NYC decisions, counted from the letter date. Label: "Estimate based on past NYC court decisions. Not legal advice. Keep paying rent." Landlord sees the same number as exposure.
- **F5 311 with String:** when the tenant chooses "File with 311", String opens the official 311 apartment-complaint flow in a live view and fills the non-personal fields (problem, location type, address, apartment). The tenant types name, phone and email in the live view. String stops on Review. **Nobody ever presses Submit, in testing, filming or the demo.** Run log (steps, time) on screen. At most one rehearsal plus one filming run against the real portal (it creates a draft when the flow opens); all other development uses a recorded fixture.

### Bilt (labeled "Prototype of a Bilt capability" where mocked)
- **P1 Verified resident sign-off (prototype):** when the tenant confirms, the record says "Confirmed by the verified resident of Apt 4B (Bilt lease)". Uses the Bilt MCP `list_my_leases` response shape with labeled stand-in data (no team member has a lease on Bilt).
- **P2 Send a stopgap via Bilt Checkout (real staging):** landlord buys a space heater or leak tray during an outage. Real staging checkout session with our own line items; "Paid" only after the server confirms. Never changes repair status.
- **Book a pro through Bilt (prototype):** button on the landlord view, "what this looks like in the Alliance portal", logged on the record. The real, working part is S3.
- **End card asks:** consented lease check for partners; maintenance requests in the Member MCP; property owners booking Thumbtack pros for a resident's open repair; pay on proof (P4).

### Whop
- **W1 Sign in with Whop** for landlords.
- **W2 Embedded checkout** for the landlord's NYC compliance register ($5/month per landlord) on the landlord screen.
- **W3 Webhooks** (`payment.succeeded`, `membership.activated` / `deactivated`) unlock bulk HPD-ready proof exports. Single proof stays free for tenants.
- Code is product-agnostic (plan and product ids in env), so the product being sold can change without code changes. W4 chat: stretch. W5 app inside Whop: cut.

### Before you rent
- **S2 Check an address, with a 3D flyover:** type an address or paste a listing. Camera starts over the neighborhood in 3D, flies to the building and circles it while cards slide in, in this order: measured repair speed from LemonAid records ("confirmed fixed in about X days", seeded demo data, labeled), scam flags (listing photos reused elsewhere, lister vs. deed owner), city records (E4), neighborhood asking rent (String), tenant quotes with sources ("tenants have said..."). Nearby buildings with open violations highlighted. Renderer: Google Photorealistic 3D Tiles; fallback MapLibre with OpenStreetMap 3D buildings; 2D fallback if 3D fails.
- **S3 Licensed pros nearby:** NYC DOB license lookup (trade, active, ZIP, verification link), or invite your own pro by link.

### Later, only if the core is done and filmed
F6 building-wide merge, S1 deposit compliance, W4 Whop chat, P3 as a full Bilt-style listing screen.

### Cut
Neighborhood perks, scraped listing marketplace, tenant-only deposit video, rent autopay, our own pro marketplace, Bilt Points credit, app inside Whop.

## Video (3:00, Swastik's run of show)

| Time | Shows |
|---|---|
| 0:00-0:15 | Hook line; a ticket says "fixed", the sink still leaks |
| 0:15-0:40 | Photo, problem, rights in Spanish, letter; clock and meter start |
| 0:40-1:00 | Landlord claims from a link; three screens update live; stopgap via Bilt Checkout; licensed plumber |
| 1:00-1:25 | Fake after-photo rejected; "Still leaking" opens attempt B |
| 1:25-1:50 | String fills the 311 form live; tenant types contact; Submit never pressed |
| 1:50-2:15 | Real fix; verified resident confirms; proof package |
| 2:15-2:35 | Landlord signs in with Whop, embedded checkout, export unlocks |
| 2:35-2:50 | "Thinking of renting?" 3D flyover and address check |
| 2:50-3:00 | Bilt asks, tracks |

## Constraints

- Deploy on Netlify; backend on Netlify Server (Express, self-started on `process.env.PORT`, wrapped in `node:http` for WebSockets). No Next.js. Node 24+, Netlify CLI 27.17+.
- Secrets only in server env vars; never in the repo, issues or screenshots. The Bilt staging page password is never written anywhere.
- No em dashes in any file or UI copy.
- Bilt member data: never show real addresses or names.
- Never submit any government form.
- Every mocked capability is labeled on screen.
- Mobile-first: checked at 390px and 1280px; body text at least 16px; contrast at least 4.5:1; touch targets at least 44px; `prefers-reduced-motion` respected; Spanish must not break layout.
