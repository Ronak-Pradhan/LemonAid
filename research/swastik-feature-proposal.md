# Feature proposal: Swastik (for team review, not final)

Proposal for the feature set in issue #7. IDs in brackets match #7. Changes from #7 are marked **CHANGE**. Nothing here is approved until all four boxes in #7 and #1 are ticked.

Constraint behind every choice: **the demo video is 3 minutes**, so every core feature must be showable in about 20 seconds. Anything that doesn't fit is built later or shown at the table.

## 1. Existing LemonAid (all kept, team rule)
- **Photo to problem** [E1]: photo in, AI names the problem and severity, applies NYC's heat rule.
- **Rights in your language** [E2]: en, es, zh, hi, bn, with official sources.
- **Letter to the landlord** [E3]: English plus the tenant's language. Its send time starts the clock and the abatement meter.
- **Building history** [E4]: 311 complaints and HPD violations on a map.
- **Tenant reports on the building timeline** [E5].
- **Newcomer cost check** [E6].

## 2. Core (built tonight, in the video)
1. **Shared repair record** [F1]: the tenant opens a repair; the landlord claims it from a text or email link (no app, no account). All screens update live over WebSockets on Netlify Server.
2. **Repair clock** [F2]: time since the landlord was notified, number of attempts, next action, and the likely HPD class "if cited". Our response targets are labeled as ours, never as legal deadlines.
3. **Proof of repair with attempts** [F3]: the pro's after-photo is checked by AI (same spot, problem gone, not reused, taken now). The tenant confirms or taps "Still leaking", which opens a new attempt. Supports Ronak's 72-hour "not disputed" close, with "not disputed" counted separately from "confirmed by the tenant" (Aneeza's addition).
4. **Rent abatement meter** [F4]: an estimated range of what the tenant may be owed, from past NYC court awards (e.g. no hot water 15-25% of rent per affected period), counted from the letter date. Example: $2,400 rent, no hot water for 21 days = about $248-$414. The landlord sees the same figure as their running cost. Always labeled "Estimate based on past NYC court decisions. Not legal advice. Keep paying rent."
5. **311 filled by String, submitted by the tenant** [F5] **CHANGE**: when a repair fails, the tenant chooses "File with 311". With the tenant's consent, String fills every step of the 311 apartment-complaint form in the live view (problem, location, address, apartment, contact) and stops on the Review page. **Only the tenant presses Submit.** Run log on screen (steps, time, success).
   - Testing and filming: String fills the whole form and **we never press Submit**. Use a teammate's own details, never someone else's or invented personal data. No real complaint gets filed. This replaces decision 19's "no one goes past step 1" and Daanvir's "Review next steps" version; the team needs to agree.
   - Note: the portal creates a draft record when the form opens (spike result), and the captcha position is still unknown. If a captcha appears, the tenant solves it in the live view.
6. **Verified resident sign-off** [P1] (prototype of a Bilt capability): when the tenant confirms a fix, LemonAid checks with Bilt that this person holds the lease at that apartment, and the record says "Confirmed fixed by the verified resident of Apt 4B (Bilt lease)". No address or personal details shown. Runs on labeled stand-in data (Bilt sign-in is rate-limited and nobody has an NYC lease on Bilt). End-card ask: a consented lease-check tool.
7. **Send a stopgap through Bilt Checkout** [P2]: during an outage the landlord buys a space heater or leak tray through Bilt's real staging checkout. Never changes repair status.
8. **Book a pro via Bilt + Thumbtack** [replaces S3 as the pro step] **CHANGE**: Bilt has no in-house repair pros; it partners with Thumbtack (Nov 10, 2026: members book pros and pay with points, see #1). So the landlord's "find a pro" is a "Book via Bilt + Thumbtack" button, logged on the repair. NYC DOB license lookup stays as a backup to verify a pro's license. String is not used to find pros.
9. **Check an address** [S2, promoted to core as String's centerpiece] **CHANGE**: a future tenant types an address or pastes a listing and gets one page:
   - City records (existing building history).
   - Neighborhood rent: typical asking rent for similar units nearby, pulled live by String from bot-protected rental sites, source shown.
   - Photos: building and listing photos, plus a reverse check for listing photos reused at another address (scam sign).
   - What current tenants say: public reviews pulled by String, summarized by AI with quotes and sources, worded "tenants have said...", never claims about the landlord as a person.
   - String run log in live view (sites, steps, time, success).
10. **Whop** [W1-W5] **OPEN**: the current Whop role (a $5/month landlord plan) feels forced. Swastik's Claude is researching better Whop uses; options will be posted on #7 for the team to choose.

## 3. Later (only after the core works on video)
- Building repair score [P3], building-wide merge [F6], deposit compliance [S1].

## 4. End card only (not built)
- Pay on proof [P4]: payment held until the tenant confirms.

## 5. Cut
- Landlord-pro chat, app inside Whop (unless the Whop research brings it back), make-it-right credit in Bilt Points.

## 6. The 3-minute run of show

| Time | What judges see | Features |
|---|---|---|
| 0:00-0:15 | HPD hook (decision 22 wording); ticket says "fixed", sink still leaks | Hook |
| 0:15-0:40 | Photo, problem, rights in Spanish, letter; clock and meter start | E1-E3, F2, F4 |
| 0:40-1:00 | Landlord claims from a link; three phones update live; space heater via Bilt Checkout; pro booked via Bilt + Thumbtack | F1, P2, pro booking |
| 1:00-1:25 | Fake after-photo rejected; "Still leaking" opens attempt B | F3 |
| 1:25-1:50 | String fills the whole 311 form live; tenant reviews; Submit shown, not pressed | F5 |
| 1:50-2:15 | Real fix; verified resident confirms; proof package | F3, P1 |
| 2:15-2:35 | Whop segment (to be decided) | W |
| 2:35-2:50 | "Thinking of renting?" address check | S2 |
| 2:50-3:00 | Bilt asks, tracks | End card |

If time runs short: the address check becomes a 5-second flash in the video and a full demo at the table.

## Money test
- Landlords pay for proof packages and compliance (exact Whop shape pending).
- Bilt: lease identity, Checkout volume, Thumbtack bookings from landlords (a new use of Bilt's Nov 10 partnership).
- String: sessions per 311 filing and per address check (bot-protected rental and review sites).
- Netlify: Server carries the live board, webhooks and String sessions.
