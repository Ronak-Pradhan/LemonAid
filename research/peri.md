# Peri Track: Research and Consulting Log (owner: Aneeza)

**Track:** Forward Deployed Challenge (Peri)
**Project:** LemonAid 2, two-sided repair accountability for NYC renters and landlords
**Version:** v2 (Sat Dec 12, evening). Changes from v1 are listed at the bottom.

---

## 1. What Peri requires

- Solve a real problem for a **real business we consult during the hackathon** (shop, family business, restaurant, startup; student orgs and clubs also qualify). It stacks on any track.
- **Submit:** the business name, the person's name and role, and **one piece of evidence** (screenshot, photo, short video or a direct quote).
- **Judged on:** real-world need, usability (could they adopt it immediately) and execution (works end to end).
- Source: https://hack.nyueeg.org/tracks/

**What wins** (HackPrinceton Fall '26 pattern, from section 9 of issue #1): one named person, their own numbers, and one feature we changed because of what they said. Restock's line: "Owners don't want a dashboard; they want one text and a 'yes'." https://devpost.com/software/restock-v3pkq8

## 2. Who to consult for LemonAid 2

The deli consults from this morning were for an older direction and **do not count** for LemonAid 2 (judge review). The consult has to be one of:

1. **A small landlord or property manager** (best fit: proof packages next to HPD certifications, the 14-day deposit statement, the $5 register).
2. **A plumber or handyman** (pro side: job link, quote, before and after proof). Many are open 24 hours, so this is the fastest path tonight.
3. **A building super** (on site in the evenings; knows how repairs really get reported and closed).
4. **Someone's own landlord or super, by text.** That's a real business and fully valid.

## 3. Consult questions (about 5 minutes; asks from all three teammates merged)

Open with: "We're students at a hackathon at Bilt building a free tool for repairs between tenants and landlords. Can I ask you 5 minutes of questions? Nothing to buy."

1. Walk me through the last repair that went badly. What did it cost you (money, time, a violation)?
2. When a tenant reports a problem, how do you hear about it: call, text, email, an app?
3. How do you prove a repair was done, to the tenant or to HPD? **How did you last put that proof together, and how long did it take?** (Daanvir)
4. Has a tenant ever said they reported something and you had no record? What happened?
5. How do you track deadlines: HPD violations, the 14-day deposit statement? (texts, email, Excel, software?)
6. **Have you ever needed proof across several units at once** (for HPD, insurance, a sale)? (Daanvir)
7. If one link showed each open issue, who reported it and proof it was fixed, and warned you before a deadline, would you use it tomorrow? What would stop you?
8. **Would you pay for it? Which would you accept: a flat $5 per month for all your units, or $5 per unit per month?** (Daanvir and Ronak; this is the Whop money-test evidence)
9. May we use your name, role and a quote? Can I take a photo with you or a screenshot of our chat?

Questions 1, 3, 7 and 8 matter most: they give us **their own numbers**, which is what Peri judges and the Bilt and Grand Prize money test need.

Prior-art note for framing (see the [prior-art research comment](https://github.com/Ronak-Pradhan/LemonAid/issues/1#issuecomment-7662204073)): tenant-confirms-the-fix and photo-proof tools already exist, some free. So in question 8, listen for whether they'd pay for the **NYC compliance part** (HPD deadline wording, the 14-day deposit statement, proof aimed at HPD certification checks), since that's what they can't get elsewhere.

## 4. Lead list for tonight (Sat Dec 12), fastest first

Public business listings near Bilt HQ (837 Washington St). Hours are per Google listings; call to confirm.

**Repair pros (open late or 24 hours)**
| Business | Area | Phone | Hours (per listing) |
|---|---|---|---|
| Local Plumbing Company (PlumbingBO) | 153 7th Ave, Chelsea | (315) 228-9299 | 24 hours |
| 24/7 Quick Fix Plumbers NYC | 71 W 12th St | (315) 284-2020 | 24 hours |
| NYC Plumbing Solutions 24/7 | W 10th St | (332) 233-7252 | 24 hours |
| West Village Handyman Fixers | West Village | (929) 547-6175 | until 10:30 PM |
| Titan Handyman Manhattan | W 23rd St | (929) 249-5277 | until 9 PM |
| Mr NYC Handyman | W 29th St | (347) 727-6679 | 24 hours |
| Soho Handyman Services | Sullivan St | (347) 699-7697 | 24 hours |

**Small property managers (best fit, likely voicemail tonight, follow up Sunday morning)**
| Business | Why | Phone |
|---|---|---|
| Kahana Management | Focuses on individual apartments and small buildings; lists maintenance coordination and NYC compliance, and takes texts (per listing) | (212) 228-5675 |
| Superior Management | Residential rentals, 50 Bank St (West Village) | (212) 243-7757 |
| Chelsmore Apts | Chelsea rentals, 205 W 15th St | (212) 924-7991 |

**Already in flight** (from section 9): emails sent Dec 12 to Atlas NYC, Berman Realty, Eric Goodman Realty, Brennan, Fine Times, NYU and Columbia off-campus housing, EHS, Listings Project and JustFix. Check replies first.

**Walk-in option:** supers in walk-up buildings in the West Village and Chelsea are often on site in the evening.

## 5. Evidence checklist (required for submission)

- [ ] Business name
- [ ] Person's name and role
- [ ] Direct quote, plus a photo or screenshot (with permission)
- [ ] Their numbers (cost of the last bad repair, time to assemble proof, price they'd accept)
- [ ] **What we changed because of them** (one feature)
- [ ] Their numbers appear in the Devpost and the video

## 6. Consult log

### Primary consult (TO DO)
- **Business:**
- **Person and role:**
- **Date and time:**
- **Verbatim quotes:**
- **Their numbers:**
- **Price they'd accept (flat per landlord or per unit):**
- **Would they use it tomorrow? What would stop them:**
- **What we changed because of them:**
- **Evidence captured:**

### Earlier consults (older direction, do not count for LemonAid 2)
- Two delis on W 14th St (Dec 12 morning), about delivery-app fees. Logged only so the team knows they happened.

## 7. How the consult feeds the other tracks

- **Bilt + Grand Prize:** frame LemonAid 2 as a product Bilt could offer the landlords it already works with: fewer violations, fewer move-outs (maintenance satisfaction drives renewals), and proof of repair. Say "building-level repair response is a quality signal for Bilt's network". **Do not** say repair data feeds lending or mortgage models (dropped per judge review). The consult's answers to questions 1 and 3 are the evidence.
- **Turnover cost number:** Ronak's Claude claimed the fact-check of pitch numbers (including turnover cost). Two candidate sources for him: a 2023 survey of multifamily managers putting it at almost $4,000 per vacated unit (Statista: https://www.statista.com/statistics/1082441/turnover-cost-multifamily-properties-usa/) and NAA guidance of $1,800 per move-out as summarized here: https://ainora.lt/blog/tenant-retention-lease-renewal-statistics-2026 . Best of all is the consult's own number.
- **Whop:** question 8 is the only evidence for the $5 register price. If they say no, decision 12 says cut the segment.
- **Payments:** the landlord paying a pro through Bilt Checkout isn't possible (pinned staging merchant); follow decision 9.

## 8. Bilt staff questions (my task from section 12)

Ask a Bilt engineer before the end of the night:
1. Does any test or demo account return an NYC lease through the MCP lease tool? (decides whether lease identity in the video is real)
2. What does the Checkout staging merchant actually sell? Can we use one real item?
3. Is a scoped "prove my lease address" or maintenance-request tool on the MCP roadmap? (our "what's missing" asks)

## 9. Open questions

- Which one business is our named Peri consult? Lock one tonight.
- Do we have written permission plus one piece of evidence?
- If no consult lands by the video cut, we don't enter Peri (section 9 says Peri is optional).

---

### Changes from v1
- Removed "repair data feeds Bilt's lending and mortgage risk models" (judge review: drop it).
- Marked the deli consults as not counting for LemonAid 2.
- Added Daanvir's and Ronak's consult asks (proof across units, how proof was last assembled, price basis, would you pay).
- Added "What we changed because of them" to the log and checklist.
- Added a sourced lead list for tonight and the Bilt staff questions.
- Replaced the unsourced "$4k per move-out" with two candidate sources, deferring to Ronak's fact-check.
- Removed em dashes (team writing rule).
