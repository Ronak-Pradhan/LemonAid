# LemonAid demo video: shooting script v2 (3:00)

Judges watch every video at 9 AM and pick who gets a table visit, so the video has to sell the project on its own. This version is cut to fit one shoot between 4:00 and 6:30 AM: everything is filmed from seeded records, nothing is created live on camera, and the edit stops at 6:30 no matter what.

Rules for every frame: product on screen within the first 15 seconds, "LemonAid" said by second 10, every claim true on https://lemonaid-nyc.netlify.app. No real names, real tenants' addresses, link tokens, passwords or secrets in frame. Bilt pieces keep their "Prototype of a Bilt capability" badge; seeded records keep their "Demo data" badge. Never crop either.

## Timeline (Sun Dec 13)

| Time | What | Who |
|---|---|---|
| 4:00-4:15 | Pre-flight: health check, seed S0, S1, then S2, DM links, phones set up | Ronak |
| 4:15-4:35 | Laptop takes: home hero, address check, 311 rehearsals (free: it is our own practice page) | Ronak |
| 4:35-5:00 | Phone takes on S0 and S1, each phone recorded on its own (S1 before anyone taps "Still leaking") | Aneeza, Daanvir, Swastik |
| 5:00-5:10 | The three-phone live-sync shot on S1, recorded once | All four |
| 5:10-5:20 | 311 take from Phone A on S1, laptop records the live view | Aneeza, Ronak |
| 5:20-5:30 | S2: passed photo, confirm, proof package. Optional Bilt stopgap beat | All four |
| 5:30-6:30 | Voiceover recording and edit | Ronak (Swastik helps with captions) |
| **6:30** | **Hard edit cutoff.** Export what exists; any missing segment uses its fallback below | Ronak |
| 6:30-7:00 | Upload unlisted to YouTube, check it plays | Ronak |
| 7:15 | Paste the link into Devpost | Ronak |

## Cast and devices

| Role | Device | Who | App language |
|---|---|---|---|
| Tenant | Phone A | Aneeza | Español (tenant links open in the record's language, Spanish) |
| Landlord | Phone B | Daanvir | English |
| Plumber | Phone C | Swastik | English |
| Voiceover, laptop (home, address check, 311 live view), side camera, edit | Laptop + a fourth phone on a stand | Ronak | English |

Each phone records its own screen with the built-in screen recorder, one take per screen. The fourth phone films the three phones side by side for the live-sync shot only.

## The three records

Base URL: https://lemonaid-nyc.netlify.app. Same address and photos in all three, so on screen they read as one story.

| Record | Seed command | State after seeding | Used in |
|---|---|---|---|
| S0 | `--until rejected --backdate-hours 24` | Attempt 1: the plumber's reused, old after-photo was rejected. Only its pro page is filmed | 1:00-1:12 |
| S1 | `--until passed --backdate-hours 48` | Clock at about 2 days. Attempt 1: a reused, old photo was rejected (a line in the history), then a real photo passed. Fixed, waiting for the resident | 0:34-1:50 |
| S2 | `--until waiting --backdate-hours 72` | Clock at about 3 days. Attempt 2 photo passed. Fixed, waiting for the resident | 1:50-2:35 |

---

## Pre-flight (4:00-4:15)

1. **Server awake.** Open https://lemonaid-nyc.netlify.app/api/health and wait for `{"ok":true,...}`. Expect `"ai":false` and `"string":false` (both live). Repeat one minute before every take: Netlify Server sleeps after 5 minutes idle.
2. **Seed** from the repo root in Git Bash. `DEMO_SECRET` comes from `.env`; never paste its value anywhere.
   ```
   export DEMO_SECRET=$(grep '^DEMO_SECRET=' .env | cut -d= -f2-)
   node scripts/seed-demo.mjs https://lemonaid-nyc.netlify.app --until rejected --backdate-hours 24
   node scripts/seed-demo.mjs https://lemonaid-nyc.netlify.app --until passed --backdate-hours 48
   node scripts/seed-demo.mjs https://lemonaid-nyc.netlify.app --until waiting --backdate-hours 72
   ```
   The runs are S0, S1 and S2, in that order (S2 last, so its 72 hours are fresh). A pre-check keeps only its latest photo, so S1 no longer shows the rejected photo itself: that is why S0 exists. Each prints tenant, landlord and pro links. DM each link only to the person filming that phone (landlord and pro links act as passwords). If the script stops with "did not pass the pre-check", tell Ronak's Claude; do not just rerun.
3. **Open the links** and leave the tabs open: Phone A gets the S1 and S2 tenant links, Phone B the S1 and S2 landlord links, Phone C the S0, S1 and S2 pro links.
4. **Phone A, report flow:** put `fixtures/demo/photos/before-leak-under-sink.jpg` in the gallery. Open https://lemonaid-nyc.netlify.app/report and pick Español once.
5. **Warm the address check** on the laptop: open https://lemonaid-nyc.netlify.app/address?q=260%20Ocean%20Parkway%2C%20Brooklyn%2C%20NY%2011218 and wait until every card has loaded and the 3D map is drawn. Then open https://lemonaid-nyc.netlify.app/address?q=https%3A%2F%2Fstreeteasy.com%2Frental%2Fdemo-260-ocean-parkway: if the "Scam signs" card loads, the optional scam line is in; if it shows an error, it is out (it failed at 2 AM).
6. **Phones:** Do Not Disturb on, brightness up, battery above 50%, other tabs closed, zoom 100%. Hide the URL bar on the landlord and pro phones, or crop it in the edit.

---

## Voiceover (one block, read by Ronak, 362 words)

Record it in one sitting after the takes, at an easy pace (about 2.3 words a second, about 2:50 spoken). The time marks are where each line lands in the edit; they are not read aloud. Two lines have an alternate: read the alternate only if its shot made it into the cut.

> (0:00) When New York City inspectors recheck repairs landlords swore were fixed, one in three isn't.
> (0:07) LemonAid makes every fix prove itself, in one record the tenant, the landlord and the plumber share.
> (0:19, after the Spanish line) Our tenant reads Spanish first. One photo, and LemonAid names the leak, explains her rights with the city's own sources, and writes the letter in English and Spanish.
> (0:31) Once it is sent, the repair clock starts, next to an abatement estimate from past NYC court decisions.
> (0:40) Her landlord opens a link. No account, no app. He sees the same clock, and the same estimate as his exposure.
> (0:50) He picks a licensed plumber from city license records, in a prototype of booking through Bilt, and sends the plumber a job link.
> (1:00) The plumber's first after-photo was reused from an old job. LemonAid checks the capture time and every stored photo, and an AI compares it with her before photo. Rejected.
> (1:12) His next photo passes, but she still has the last word: seventy-two hours to tap Still leaking.
> (1:19) All three phones update at once, from one Netlify Server.
> (1:25) Still broken? She can file with 311. String opens a practice copy of the 311 form in its live browser, and fills the problem, location, address and apartment. She types her own contact details. String stops before Submit. Nothing is filed.
> (1:50) Attempt two: same spot, leak gone, photo taken minutes ago. Passed.
> (1:56) She confirms, and the record says: confirmed by the verified resident of 4B. That badge is a prototype of a Bilt lease check, on sample lease data. Both sides get a proof package.
> (2:15) Who pays? Landlords: residents happy with their repairs are 81% more likely to renew, and a move-out costs nearly four thousand dollars.
> (2:24) Bilt could offer Alliance teams proof on every maintenance request, pay on proof for pros, and repair speed on listings. We plan a per-unit landlord price.
> (2:35) Thinking of renting? Type an address. A 3D map flies to the building, and String pulls asking rents and what tenants say, next to city records and how fast repairs get done.
> (2:50) For Bilt: maintenance requests in agent tools, consented lease proof, and Checkout for any payee. LemonAid. Fixed means fixed.

Alternates (same length as the line they replace):

- Stopgap shot made it (replaces the 0:50 line): "He sends a leak tray through a real Bilt Checkout staging session, and books a licensed plumber in a Bilt prototype."
- Scam card made it (replaces the 2:35 line): "Thinking of renting? Paste a listing. A 3D map flies to the building, String pulls rents and tenant quotes, and it flags reused listing photos."

Spanish line on camera (Aneeza, 0:15-0:18): "Hay una fuga debajo del fregadero." Subtitle: "There's a leak under the sink."

If a take runs long, cut words inside a line, never a whole segment.

---

## Shot list

All times are in the final cut. "Rec" is who records the screen. Captions are on-screen text added in the edit; keep each one up at least 3 seconds.

| Time | Screen / URL | Rec | On-screen caption |
|---|---|---|---|
| 0:00-0:08 | B-roll: dripping pipe under a sink, slow push in. At 0:03 cut to the HPD CY24 PDF page with 22,208 and 66,505 highlighted (https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf) | Ronak (camera, laptop capture) | "HPD report to the City Council, 2024: 22,208 of 66,505 rechecked repairs were not fixed." |
| 0:08-0:15 | Laptop 1280: https://lemonaid-nyc.netlify.app home hero. Hold on the example record as the REJECTED and PASSED stamps land and the clock ticks | Ronak | "LemonAid" wordmark stays in frame |
| 0:15-0:28 | Phone A: /report in Español. Pick the before photo from the gallery; the AI result names the leak and severity; scroll to the rights card with its official source link | Aneeza | "Rights and letters in 5 languages. Screens in English and Spanish." |
| 0:28-0:34 | Phone A: the letter, English and Spanish. Stop here. Do not tap send | Aneeza | none |
| 0:34-0:40 | Phone A: S1 tenant link. Repair clock and the abatement card ("Demo data" badge visible) | Aneeza | "Estimate based on past NYC court decisions. Not legal advice." |
| 0:40-0:50 | Phone B: S1 landlord link. Clock and exposure number, then the activity list showing the claim | Daanvir | "No account. No app. Just a link." |
| 0:50-1:00 | Phone B: "Book a licensed pro through Bilt" card (prototype badge visible), the DOB license list with "License active", then the plumber's job link | Daanvir | "Prototype of a Bilt capability. Licensed pros from NYC DOB records." |
| (optional, replaces 0:50-0:56) | Phone B: "Send a stopgap", leak tray, Bilt Checkout staging, wait for "Paid through Bilt". Only if Ronak unlocked the staging page before recording started | Daanvir | "Real Bilt Checkout staging session. No money moves." |
| 1:00-1:12 | Phone C: S0 pro link. The photo check card for attempt 1: did not pass, with its reasons (photo used before, not taken in the last 10 minutes). Scroll slowly through the reasons | Swastik | "Capture time and photo hash checked on our server. AI compares before and after." |
| 1:12-1:16 | Phone C: S1 pro link. The photo check card: passed | Swastik | none |
| 1:16-1:22 | Side camera: Phones A, B, C on the table. Aneeza taps "Sigue goteando", confirms in the sheet; all three show attempt 2. Cut in each phone's own screen recording for the close-ups | Ronak (side camera), each phone records itself | 1:19-1:22 overlay: "Netlify Server: one Express + WebSocket server, Netlify Blobs, a scheduled function every 15 minutes, Claude checks the repair photos" |
| 1:22-1:25 | Phone A close-up: "Intento 2" on the record | Aneeza | none |
| 1:25-1:50 | Phone A: S1 record, "Presentar al 311", consent, start. Then laptop 1280, already open on https://lemonaid-nyc.netlify.app/escalate/<S1 id> (the S1 tenant link with /issue/ changed to /escalate/): the String live view filling the practice form and the step log with times. Aneeza types "Demo Tenant", 555-0100, demo@example.com in the live view on the laptop (easier than on the phone), then the log shows the stop at Review. Hold 2 s on the log | Aneeza (phone), Ronak (laptop) | "String fills a practice copy of the 311 form. It stops before Submit. Nothing is filed." |
| 1:50-1:58 | Phone C: S2 pro link. Attempt 2 card, "Passed": same spot, problem gone, new photo, taken just now | Swastik | none |
| 1:58-2:10 | Phone A: S2 tenant link. Tap "Confirmar arreglado". The badge "Confirmado por el residente verificado del apto. 4B (contrato en Bilt)" appears with the prototype badge. Phone B (S2 landlord, recording at the same time) flips to confirmed | Aneeza, Daanvir | "Prototype of a Bilt capability. Sample lease data." |
| 2:10-2:15 | Phone A: tap "Paquete de pruebas" (Proof package); the printable package opens | Aneeza | "Proof package: print or save as PDF." |
| 2:15-2:35 | Phone B: S2 landlord screen, confirmed, scroll slowly. Overlays in sequence | Daanvir (footage), Ronak (overlays) | 2:15 "Residents happy with their repairs: 81% more likely to renew (AppFolio)". 2:20 "A move-out costs nearly $4,000 (Zego)". 2:24 "What Bilt could offer Alliance teams: proof of repair on every maintenance request, pay on proof for pro bookings, a repair-speed signal on listings". 2:31 "LemonAid for landlords: per-unit plan (planned, not built)" |
| 2:35-2:50 | Laptop 1280: /address, type or paste 260 Ocean Parkway, Brooklyn, NY 11218, press Enter. The 3D map flies to the building while cards come in: repair speed ("Demo data" badge), city records, asking rent, what tenants have said. Open "How we checked" | Ronak (60 fps) | "Asking rents and tenant quotes pulled live by String." Optional, only if the demo listing loaded in pre-flight: 2 s on the Scam signs card, caption "Reused photo and ACRIS deed owner check on a demo listing" |
| 2:50-3:00 | End card (edit): LemonAid wordmark, "Fixed means fixed.", https://lemonaid-nyc.netlify.app, Bilt asks as three lines, track row: Bilt, Netlify, String, Best UI/UX (Vert) | Ronak | "Asks for Bilt: maintenance requests in Bilt's agent tools. Consented proof a member holds a lease at an address. Checkout for services paid to any payee." |

### Shooting order on S1 (it matters)

"Still leaking" and the 311 run change S1 for good, so film every S1 screen that needs the "fixed, waiting" state first:

1. Phone A: S1 clock and meter (0:34-0:40).
2. Phone B: S1 landlord screen and the Bilt booking card (0:40-1:00).
3. Phone C: S1 pro page with the passed photo check (1:12-1:16). S0 is never changed, so its rejected shot can be refilmed any time.
4. Three-phone live-sync shot (1:16-1:25), once.
5. 311 take (1:25-1:50).

The /report take (0:15-0:34) creates nothing as long as nobody taps send, so it can be retaken freely.

---

## Fallbacks per segment

| Segment | If it breaks | Use instead |
|---|---|---|
| 0:08-0:15 home hero | The stamps are gone from the home page (PR #42 removes them if merged) | Laptop 1280: the S0 tenant link (attempt photo with the REJECTED stamp), then the S1 tenant link (PASSED stamp), 3 s each |
| 0:15-0:34 report | The AI result is slow (falls back to an estimate after 15 s) | Retake after a fresh `/api/health`. If still slow, skip to the letter and say only "One photo, and LemonAid writes the letter in English and Spanish" |
| 0:40-1:00 landlord | DOB list shows "We could not reach NYC license records" | Tap retry once; if it still fails, film the card header and the job link only, and drop "from city license records" from the voiceover |
| optional stopgap | Staging page locked or down, or no "Paid" | Leave it out. Never say "sends a leak tray" unless "Paid through Bilt" was on screen |
| 1:00-1:12 rejected photo | S0 did not seed, or its card shows no reasons | Reseed `--until rejected --backdate-hours 24`. If that fails too, film the S1 tenant history line "No pasó la revisión de la foto: ..." instead |
| 1:16-1:25 live sync | One phone did not update, or the tap was missed | Reseed `--until passed --backdate-hours 48` (about a minute) and shoot again. Hard stop at 5:15: after that, use Phone A's own screen recording plus Phone B's, side by side in the edit |
| 1:25-1:50 311 | The live String session fails to open | Tap "Ver la repetición de demostración" (Watch the demo replay) on the same screen: same steps, labeled as a replay, and change the caption to "Recorded String run on a practice copy of the 311 form". Rehearse freely before the take: the run only ever loads our own practice page |
| 1:50-2:15 S2 confirm | S2 is in the wrong state, or the confirm was missed | Reseed `--until waiting --backdate-hours 72` and shoot again |
| 2:15-2:35 who pays | No usable S2 landlord footage | Put the overlays over the home page's "1 in 3" band or the proof package page |
| 2:35-2:50 address | 3D map slow | The 2D fallback map is fine on camera; keep the cards in focus. If rents or quotes did not load, film the warmed 350 W 42nd St, New York, NY 10036 page instead and keep the voiceover to what is on screen |
| Anything at 6:30 | Edit not finished | Export as is. Drop the unfinished segment and close its gap with the voiceover; never miss the upload |

## B-roll (film during pre-flight, 5 minutes total)

1. A dripping pipe under a sink, slow push in (5 s). A wet sponge squeezed above the pipe works.
2. A hand taking a photo under the sink (3 s).
3. Three phones side by side on the table (3 s), for the live-sync shot setup.
4. The team at the table for the end card (2 s).

## Edit notes

- Subtitles on every spoken line; the Spanish line subtitled in English.
- Keep "Prototype of a Bilt capability" and "Demo data" badges readable.
- Crop URL bars on the landlord and pro phones; blur any link token that shows up anyway.
- Export 1080p, 3:00 or less.
