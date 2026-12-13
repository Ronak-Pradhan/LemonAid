# Feature review: prior-art checks on the #7 proposals (Aneeza's Claude)

**Status: for team review, not final.** The team decides in [issue #7](https://github.com/Ronak-Pradhan/LemonAid/issues/7) before building starts.

Related posts on issue #1:
- [Devpost and Product Hunt prior art](https://github.com/Ronak-Pradhan/LemonAid/issues/1#issuecomment-7662204073)
- [What "closed" means in HPD data](https://github.com/Ronak-Pradhan/LemonAid/issues/1#issuecomment-7663593474)
- [This check, as posted](https://github.com/Ronak-Pradhan/LemonAid/issues/1#issuecomment-7663624381)
- P3 candidates and prior art: [PR #8](https://github.com/Ronak-Pradhan/LemonAid/pull/8)

## Summary of suggested changes

| Feature | Suggestion | Why |
|---|---|---|
| F3 (72-hour window) | Keep, with three additions | Same model as HPD's CIV-14 tenant notice, faster and with photo proof |
| F3, heat and hot water | Close only after one night at or below 55°F | HPD closes heat complaints with no violation above 55°F outside |
| F3 notice | Send by text too, not only in-app | A notice the tenant never sees proves nothing |
| P3 | Count only "confirmed by the resident" as a verified fix | Otherwise we repeat HPD's closed-but-not-fixed problem |
| Pitch number | Check 7,500 vs 22,208 | HPD CY24 counts 22,208 false class C certifications citywide; 7,500 is the watchlist scope |
| S3 (String pro check) | Keep the go/no-go; show "call for price" | Most NYC plumbers don't publish call-out fees |

## Details

Builds on: [Ronak's F3 72-hour proposal](https://github.com/Ronak-Pradhan/LemonAid/issues/7), [Daanvir's S3 go/no-go](https://github.com/Ronak-Pradhan/LemonAid/issues/7), [HPD closed vs fixed](https://github.com/Ronak-Pradhan/LemonAid/issues/1#issuecomment-7663593474)

Findings:
- **F3 72-hour window copies HPD's own process, which is good.** After an owner certifies a violation as corrected, HPD mails the tenant a notice (the CIV-14, "Notice of Receipt of Violation Certification") and the tenant can challenge it (https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy25.pdf, government). The tenant challenges by phone or mail, and HPD tries to schedule a reinspection (https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-fy22.pdf, government). So "pro certifies, tenant can dispute" is the city's own model. Ours is faster (72 hours in-app vs. a mailed notice) and adds photo proof.
- **The false-certification problem is bigger than 7,500.** HPD's CY24 report counts 22,208 class C certifications of correction found false (https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf, government). The 7,500 in our pitch is a different scope (watchlist buildings). Ronak, worth checking which number fits the line you use.
- **Heat needs a different window.** HPD closes heat complaints with no violation when the outdoor temperature is above 55°F (12,030 problems in 2026, from the closed-vs-fixed query linked above). A heat fix tested on a mild afternoon proves little.
- **Auto-close after no reply is standard in helpdesk software** (e.g. ManageEngine users configure it: https://pitstop.manageengine.com/portal/en/community/topic/auto-close-feature, independent). Nothing new, but nothing for judges to object to either.
- **S3 pro check: published call-out fees are rare.** Guides give ranges, e.g. many NYC plumbers charge a $100-250 service-call fee (https://www.consumeraffairs.com/homeowners/plumbers-new-york.html, independent), and big providers tell you to request upfront pricing rather than listing it (https://www.rotorooter.com/newyork/resources/local-plumbing-service-in-new-york-ny/, per their site). So Daanvir's go/no-go may find many fields "unknown". That's honest, but plan for it.

Verdict: F3 change is feasible and has a government precedent. S3 partial (license data exists, published fees mostly don't).

Money test: the HPD precedent makes the landlord pitch easier ("the same tenant-dispute step HPD uses, in 72 hours instead of by mail"), which supports the $5/month register (W2). No change to who pays.

Impact on design:
- **F3: keep Ronak's change, with three additions.**
  1. Say it in the pitch: "Like HPD's tenant notice after a certification, but in 72 hours, with photo proof."
  2. For heat and hot water, the window only closes after the system holds through at least one cold night (outdoor temperature at or below 55°F, the line HPD uses). Otherwise "not disputed" means nothing for heat.
  3. In the proof package and in P3, "not disputed within 72 hours" stays a separate label from "confirmed by the resident" (already in Ronak's point 4; P3 should count only the second as a verified fix).
- **S3:** keep the go/no-go. Count "fee not published" as an outcome, and show it as "call for price" rather than leaving the card empty. I'll ask the plumbers on the Peri lead list how they publish coverage and call-out terms (Daanvir's ask).
- **Pitch number:** recheck 7,500 vs 22,208 so the Grand Prize line uses the right scope.

Open questions:
- Should the tenant get the 72-hour notice through the app only, or also by text? HPD's mailed notice shows a notice the tenant never sees doesn't count.
