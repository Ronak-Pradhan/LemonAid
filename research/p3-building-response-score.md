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

## Open decisions for the team

1. B5: real link to the team board, or a scripted step? Proposal: start scripted, switch to real if the board is ready.
2. Score format: 0-100, or a letter grade (A-F) like NYC restaurant grades? Proposal: letter grade, since judges read it instantly.
3. Build inside the team app, or as a separate page that links to it? Proposal: separate page, so nobody's code breaks tonight.
4. Existence check still pending: ask Bilt's CTO whether Rent a Home shows any building service score yet. If yes, change direction before building.
5. Ronak owns the Bilt track: confirm P3 doesn't overlap his P1 and P2 work.
