# P3 Building Response Score: candidate features (owner: Aneeza)

**Status: candidates, not final.** This lists every feature we could build for P3 so the team can choose together in [issue #7](https://github.com/Ronak-Pradhan/LemonAid/issues/7). Nothing here is approved.

## Why P3

- Bilt's CTO said prototypes of capabilities Bilt doesn't have yet are welcome, and "Bilt would want to build this in-house" is a winning criterion (issue #7, new inputs).
- Bilt's CEO, Nov 10: "How a building responds when something goes wrong is one of the clearest measures of its service." (quoted in issue #1, money test table)
- Existing tools show complaints and violations, not verified repair speed: [311 Tracker](https://www.producthunt.com/p/311-tracker/311-tracker) (complaint history and HPD violations by address, per their page), plus JustFix and Openigloo (issue #1, section 7). None know when a repair was really fixed, because none have the tenant's confirmation. LemonAid creates that data (F3), and P1 makes it trustworthy.
- Money for Bilt: buildings that fix fast rank higher where renters choose apartments, so landlords have a reason to join Bilt's network.

## Not proposed: outage make-good (gym class or dinner during an outage)

Considered and set aside. Bilt already offers dinner or fitness perks during repairs ([Bilt maintenance request management](https://newsroom.biltrewards.com/maintenance-request-mgmt)), HappyCo gives credits at nearby businesses during outages ([Bilt](https://newsroom.biltrewards.com/HappyCo-neighborhoodOS)), and issue #1 (N3) noted the tenant would spend their own points when the landlord failed. Issue #7 section G lists it as dropped.

## Candidate features

| ID | Feature | What it shows | Real or labeled | Suggested priority |
|---|---|---|---|---|
| B1 | Score on the listing card | In a Rent a Home style search, each building shows "Fixes repairs in about 2.4 days, verified by residents" and a score | Prototype of a Bilt capability | Must |
| B2 | Building detail page | Median days to fix, share fixed on the first try, open issues now, and how many fixes a leaseholder confirmed (P1) | Seeded LemonAid demo data, labeled | Must |
| B3 | "Why this score" | Plain breakdown: speed, first-try fixes, reopened issues, matching city records (311 and HPD) | City records real (E4); the rest demo data | Must |
| B4 | Landlord view | "Your score: C. Buildings at A or B show first in Bilt search." Three things pulling it down, each linked to the open LemonAid issue | Prototype | Must |
| B5 | Live update moment | Tenant confirms a fix in LemonAid and the building's score changes on the Bilt screen | Real if wired to the team board, otherwise a scripted step | Must |
| B6 | Compare two buildings | Side by side before renting | Prototype | Nice |
| B7 | "Ask about this building" via Bilt's agent | Shows what a maintenance tool in the MCP would enable (P6) | Prototype | Nice |

## Rules for any version we build

- Every screen carries the label "Prototype of a Bilt capability" (CTO guidance, issue #7).
- Only leaseholder-confirmed fixes count toward the score, so a landlord can't raise it by marking issues fixed. This is why P3 depends on P1.
- No real tenant or landlord names. Demo buildings use public addresses with city records only.
- Video end card names the ask: add maintenance requests to the Bilt MCP so this score can run on Bilt's own data (issue #1, "what's missing" ask 1).

## Prior art (what exists, what is left)
Builds on: [P3 candidates on #7](https://github.com/Ronak-Pradhan/LemonAid/issues/7#issuecomment-7663497929), [PR #8](https://github.com/Ronak-Pradhan/LemonAid/pull/8)

**Short version:** a building grade exists (Rentlogic), tenant ratings of landlord responsiveness exist (Openigloo), and Bilt itself already collects verified resident reviews. What nobody shows is **measured** repair speed: the time from report to a fix the leaseholder confirmed, per repair. That is the only part of P3 worth building.

Findings:
- **Rentlogic** gives every NYC rental building an A-F letter grade, like restaurant grades, from government data and violations, and shows it as a pop-up on listing sites (https://www.timeout.com/newyork/blog/protect-yourself-from-shady-landlords-with-these-letter-grades-of-nyc-buildings-072017, independent). It also charges landlords for inspections so they can display a grade placard (https://techcrunch.com/?p=1685798, independent). Its grades come from violations, not repair times, and one reporter's building got an F even though the landlord always fixed things (https://www.fastcompany.com/90134183/meet-the-nyc-renter-who-built-a-business-exposing-bad-landlords, independent).
- **Openigloo** has tenants rate buildings 1-5 on owner responsiveness, heat, pests and more, next to city data like violations (https://apps.apple.com/app/id1521697583, per their page). These are opinions, not measured times.
- **Bilt Resident Reviews (Jul 2025):** Bilt already collects "verified feedback from residents who have made payments through Bilt" for Alliance properties (https://newsroom.biltrewards.com/introducing-resident-reviews, vendor). So "verified by residents" alone is already Bilt's.
- **Bilt Rent a Home (Nov 10 2026):** apartment search inside Bilt, powered by Apartment List; Alliance communities rank higher (https://www.credaily.com/?p=225440, independent). No repair or service score is mentioned (https://newsroom.biltrewards.com/ApartmentList-neighborhoodOS, vendor). Still worth confirming with the CTO.
- **Bilt Neighborhood OS** brings maintenance requests into the Bilt app for large operators like RPM (https://newsroom.biltrewards.com/RPM-neighborhoodOS, vendor). So for Alliance buildings, Bilt could compute repair speed from its own data. Small landlords with no software are outside it.
- Landlord-side tools (Buildium, AppFolio) already track response time and time to completion internally (https://www.buildium.com/blog/how-tenants-evaluate-property-management-maintenance/, vendor). Renters never see it.

### Feature by feature
| ID | Status | What exists | Gap left |
|---|---|---|---|
| B1 score on listing card | Partial | Rentlogic grade pop-up on listings; Alliance ranking in Rent a Home | A score built on measured, leaseholder-confirmed repair speed |
| B2 building detail | Partial | Openigloo, Rentlogic, HPD Online show violations and ratings | Median days to confirmed fix, first-try fix rate |
| B3 why this score | Exists (for violations) | Rentlogic, Openigloo, 311 Tracker | Only the repair-speed part is new |
| B4 landlord view | Partial | Rentlogic sells landlords inspections and placards; Bilt Alliance portal answers reviews | Small landlords outside Alliance seeing what pulls their score down, linked to open issues |
| B5 live update | New | Nothing found | Score moves when a tenant confirms a fix |
| B6 compare buildings | Exists | Openigloo, Rentlogic, listing sites | Drop |
| B7 ask via Bilt agent | Partial | Bilt Neighborhood Concierge books things; MCP has no maintenance tool | Keep only as the end-card ask |

Verdict: partial. The grade and the reviews exist. Measured, leaseholder-confirmed repair speed is new.

Money test: Bilt earns when better buildings join the Alliance and rank higher in Rent a Home. A score from measured repair speed gives small landlords outside Bilt a reason to join (to show a good score), and gives renters something Rentlogic and Openigloo can't: how fast this building actually fixes things. Bilt's own Resident Reviews only cover Alliance buildings.

Impact on design:
- **Change** B1-B3: lead with one measured number ("fixes repairs in about 2.4 days, confirmed by the leaseholder"), not a general grade. Say openly that Rentlogic and Openigloo grade buildings and that we add the number they can't measure.
- **Change** the open decision on score format: avoid an A-F letter grade, since that is Rentlogic's format. Use the plain number of days plus first-try fix rate.
- **Keep** B4 and B5. **Drop** B6. **B7** becomes the end-card ask (maintenance requests in the MCP).

Open questions:
- CTO: does Rent a Home or Resident Reviews show any repair-speed number for Alliance buildings yet?
- Is a score from a few LemonAid issues meaningful? Proposal: show it only after a minimum number of confirmed repairs, and say "not enough data yet" otherwise.

## City data check: "closed" is not "fixed"

From one live NYC Open Data query (HPD complaints and problems, dataset `ygpa-z7cr`, closed problems received since 2026-01-01, top 12 closure reasons, 859,234 problems): 28.9% closed because the inspector couldn't get in or couldn't finish, and only 28.1% closed with any sign of a fix (mostly a phone call). 25.7% were inspected with no violation, and 17.2% had a violation issued. So a score built on city closure dates would reward landlords whose tenants weren't home. Full numbers and the query: [research comment on #1](https://github.com/Ronak-Pradhan/LemonAid/issues/1#issuecomment-7663593474).

What this changes in the candidates:
- B2 and B3 show two numbers side by side: "City says closed in X days" (real HPD data) and "Confirmed fixed in Y days" (LemonAid).
- If the team adopts the 72-hour dispute window for F3, "closed with no dispute" counts separately from "confirmed by the tenant".

## Open decisions for the team

1. B5: real link to the team board, or a scripted step? Proposal: start scripted, switch to real if the board is ready.
2. Score format: proposal changed after the prior-art check. Not a letter grade (that is Rentlogic's format). Show measured days to a confirmed fix plus first-try fix rate.
3. Build inside the team app, or as a separate page that links to it? Proposal: separate page, so nobody's code breaks tonight.
4. Existence check still pending: ask Bilt's CTO whether Rent a Home or Resident Reviews show any repair-speed number yet. If yes, change direction before building.
5. Ronak owns the Bilt track: confirm P3 doesn't overlap his P1 and P2 work.
