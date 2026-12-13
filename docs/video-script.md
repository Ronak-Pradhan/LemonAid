# LemonAid demo video: shooting script (3:00)

From the spec's run of show (`docs/superpowers/specs/2026-12-12-lemonaid-2-design.md`, "Video"). Judges watch every video at 9 AM and pick who gets a table visit, so the video has to sell the project on its own.

Pacing: about 2.3 spoken words per second. Every line below is timed to fit its segment with a breath to spare. If a take runs long, cut words, not segments.

## Cast and phones (proposed, swap names freely, keep one person per phone)

| Role | Device | Who | App language |
|---|---|---|---|
| Tenant | Phone A | Aneeza | Español (pick it once in the header menu; the choice sticks on that phone. A tenant link opens in the record's language anyway until someone picks one) |
| Landlord | Phone B | Daanvir | English |
| Pro (plumber) | Phone C | Swastik | English |
| Voiceover, laptop screens (address check, 311 live view), edit | Laptop + camera | Ronak | English |

Each phone records its own screen with the built-in screen recorder. A second camera (any phone on a stand) films all three phones side by side on a table for the "updates live" moments.

## The three records

Same address, same photo, so on screen they read as one story. Seed them in the pre-flight (commands below).

| Record | How it is made | Used in |
|---|---|---|
| L (live) | Created on camera by the tenant in segment 2 | 0:15-1:12 |
| S1 | `--until passed`: attempt 1 passed, waiting for the resident | 1:12-1:50 |
| S2 | `--until waiting`: attempt 2 passed, waiting for the resident | 1:50-2:35 |

Base URL for everything: https://lemonaid-nyc.netlify.app

---

## Pre-flight checklist (start 45 minutes before the first take)

1. **Deploy is current.** `git pull` on main, confirm the latest deploy finished on Netlify, open https://lemonaid-nyc.netlify.app/api/health. Expect `"ai":false` (live AI). Note whether `"string"` and `"whop"` say true (mock) or false (live).
2. **Seed the demo records** from the repo root (Git Bash). `DEMO_SECRET` comes from `.env` (same value as on Netlify; never paste it anywhere else):
   ```
   export DEMO_SECRET=$(grep '^DEMO_SECRET=' .env | cut -d= -f2-)
   node scripts/seed-demo.mjs https://lemonaid-nyc.netlify.app --until passed --backdate-hours 48
   node scripts/seed-demo.mjs https://lemonaid-nyc.netlify.app --until waiting --backdate-hours 72
   ```
   The first run is S1, the second is S2. Each prints the tenant, landlord and pro links and how long ago the letter was sent. Send each link only to the teammate filming that phone (DM, not a shared channel: the landlord and pro links act as passwords for that record).
   - `--backdate-hours` moves the story into the past, so the clock reads about 2 days (S1) and 3 days (S2) and the meter is above $0. The hours are spread over the steps (claim the next day, a rejected photo, "Still leaking" the day after the fix), and the last step always happens now, so S1 and S2 are both "fixed, waiting for the resident" with the full 72 hours left. Backdated records show the "Demo data" badge on the tenant and landlord screens. `--backdate-hours 0` turns it off.
   - If the model is busy (429 or 5xx), the script starts over with a new record by itself (up to 3 runs). If it stops with "did not pass the pre-check", that is a real verdict: tell Ronak's Claude, do not just rerun.
   - Seed S2 last and no more than a few hours before filming segment 6, so its 72 hours are nowhere near closing.
3. **Open the links on the right phones** and leave each tab open: Phone A gets the S1 and S2 tenant links, Phone B the S1 and S2 landlord links, Phone C the S2 pro link.
4. **Tenant phone setup.** Pick Español in the header menu. Put `fixtures/demo/photos/before-leak-under-sink.jpg` in Phone A's photo gallery (AirDrop, USB or a DM to yourself). Do not use a photo with a real person, address or name in it.
5. **Warm the address cache.** On the laptop, open each URL once and wait until every card has loaded and the 3D building is drawn:
   - https://lemonaid-nyc.netlify.app/address?q=260%20Ocean%20Parkway%2C%20Brooklyn%2C%20NY%2011218
   - https://lemonaid-nyc.netlify.app/address?q=350%20W%2042nd%20St%2C%20New%20York%2C%20NY%2010036
6. **Cold start before every take.** Netlify Server sleeps after 5 minutes idle. One minute before each take, open https://lemonaid-nyc.netlify.app/api/health (browser or `curl`) and wait for `{"ok":true,...}`.
7. **String 311: one run only.** The real String run happens once, during the filming take of segment 5. Rehearse with the mock or the recorded replay, never with a live run. In the live view, type demo contact details only (name "Demo Tenant", phone 555-0100, email demo@example.com), never a real person's. **Never press Submit**, not in rehearsal, not in the take, not after. If the take fails, use the recorded replay; do not start a second live run.
8. **Bilt Checkout.** Start recording only after the staging page is unlocked. The staging password and the client secret never appear on camera, in the edit or in the Devpost.
9. **Phones.** Do Not Disturb on, notifications off, brightness up, battery above 50%, same clock time format on all three. Close every other tab. Zoom at 100%.
10. **Labels on screen.** Check that "Prototype of a Bilt capability" and "Demo data" badges are visible where they apply. Do not crop them out in the edit.

---

## Run of show

### 1. Hook (0:00-0:15)

- **Screen:** B-roll, then Phone C (pro) on record L later reused as the cutaway. No app UI for the first 6 seconds.
- **Who records:** Ronak (camera).
- **On screen:** Close-up of a dripping pipe under a kitchen sink (B-roll shot 1). A repair ticket stamped "FIXED" slides in (edit overlay). Hard cut to the pre-check card saying "did not pass". Caption at the bottom, small: "HPD Certification of Corrections report, CY2024: 22,208 of 66,505 reinspected class C certifications were false."
- **Spoken (Ronak, voiceover):**
  > "When New York City inspectors recheck repairs landlords swore were fixed, one in three isn't. This sink was marked fixed. It still leaks. LemonAid makes every fix prove itself."

### 2. Report, rights, letter (0:15-0:40)

- **Screen:** Phone A (tenant), https://lemonaid-nyc.netlify.app/report, in Español. Creates record L.
- **Who records:** Aneeza (screen recording on Phone A); Ronak films her hand for the first 2 seconds.
- **On-screen action:**
  1. Tap the photo button, pick `before-leak-under-sink.jpg` from the gallery.
  2. The AI result appears in Spanish (the leak under the sink, severity). Hold 2 seconds.
  3. Scroll to the rights card with the official source link. Hold 2 seconds.
  4. Open the letter: English and Spanish side by side. Tap send.
  5. The record opens: repair clock and "Lo que te podrían deber" (abatement meter) are on screen.
  6. Tap the share card and send the landlord link to Phone B by text.
- **Spoken (Aneeza, in Spanish, on camera, 3 seconds):**
  > "Hay una fuga debajo del fregadero."
  (Subtitle: "There's a leak under the sink.")
- **Spoken (Ronak, voiceover):**
  > "She reads Spanish first. One photo: LemonAid names the leak, shows her rights with the city's sources, and writes the letter in English and Spanish. The moment she sends it, the repair clock and an abatement estimate start."

### 3. Landlord claims, live updates, stopgap, plumber (0:40-1:00)

- **Screen:** Phone B (landlord), the record L landlord link from the text. Side camera on all three phones.
- **Who records:** Daanvir (screen recording on Phone B); Ronak (side camera on the three phones).
- **On-screen action:**
  1. Open the link from the text message. No sign-in.
  2. Tap "Claim this repair". Side camera: the tenant phone flips to claimed at the same moment.
  3. Show the clock and the exposure number (same as the tenant's meter).
  4. "Send a stopgap": leak tray, Bilt Checkout staging, pay. Wait for "Paid".
  5. Licensed plumbers nearby (DOB records, active license, verification link). Copy the pro job link and send it to Phone C.
- **Spoken (Ronak, voiceover):**
  > "Her landlord opens the link. No account, no app. He claims it, and all three screens update live. He sees the same clock as his exposure, sends a leak tray through Bilt Checkout, and picks a licensed plumber from city records."

### 4. Fake photo rejected, "Still leaking" opens attempt 2 (1:00-1:25)

- **Part A (1:00-1:12). Screen:** Phone C (pro), record L pro link from the text.
- **Who records:** Swastik (screen recording on Phone C).
- **On-screen action:** Tap "Take the after-photo" and photograph a different, dry sink (or any other pipe). The result: "Did not pass the photo check: this does not look like the same spot as the before photo." Side camera: the landlord and tenant activity lists show the failed attempt.
- **Spoken (Ronak, voiceover):**
  > "The plumber says it's done and sends a photo of a different sink. The pre-check compares it with her before photo and sends it back. Old or reused photos fail too."
- **Part B (1:12-1:25). Screen:** Phone A (tenant) on the S1 tenant link, Phone B on the S1 landlord link. Side camera on both.
- **Who records:** Aneeza (Phone A), Ronak (side camera).
- **On-screen action:** The tenant screen shows "Arreglado, falta el residente" (Fixed, waiting for the resident) with the passed photo check. Tap "Sigue goteando" (Still leaking). Both phones show "Attempt 2" at the same moment.
- **Spoken (Ronak, voiceover):**
  > "When a photo passes, she still has the last word: seventy-two hours to tap Still leaking. Attempt two opens on every screen."

### 5. String files the 311 form, Submit never pressed (1:25-1:50)

- **Screen:** Phone A (tenant) on the S1 tenant record, "Presentar al 311" (File with 311), then the String live view. Laptop at 1280 records the same live view for a clean close-up.
- **Who records:** Aneeza (Phone A), Ronak (laptop screen recording).
- **On-screen action:**
  1. Tap "Presentar al 311", read the consent line, start.
  2. The live view opens. Steps appear in the run log with times: open, problem, location, address, apartment.
  3. The contact step is handed to the tenant: she types "Demo Tenant", 555-0100, demo@example.com.
  4. The run stops on Review: "Stopped at Review. Nothing was filed." Hold 2 seconds on the run log.
  5. Optional caption: "341,824 heat and hot water complaints last season, the most since 311 records began (NYC 311 data)."
- **Spoken (Ronak, voiceover):**
  > "Still broken? She can file with 311. String opens the complaint form in a live browser and fills the problem, location, address and apartment. She types her own contact details. It stops at Review. We never press Submit."
- **Hard rule:** one live run, this take only. Nobody touches Submit.

### 6. Real fix, verified resident confirms, proof package (1:50-2:15)

- **Screen:** Phone C (pro) on the S2 pro link, then Phone A (tenant) on the S2 tenant link, then Phone B (landlord) on the S2 landlord link.
- **Who records:** Swastik (Phone C), Aneeza (Phone A), Ronak (side camera).
- **On-screen action:**
  1. Phone C: the attempt 2 card, "Passed the photo check": same spot, problem fixed, new photo, taken in the last 10 minutes. Hold 2 seconds.
  2. Phone A: tap "Confirmar arreglado" (Confirm fixed). The record says "Confirmed by the verified resident of Apt 4B (Bilt lease)" with the "Prototype of a Bilt capability" badge visible.
  3. Phone B updates live to confirmed.
  4. Tap "Download proof package" (export).
- **Spoken (Ronak, voiceover):**
  > "Attempt two: the plumber finishes the new valve, and this photo passes. She confirms, and the record says: confirmed by the verified resident of 4B, a prototype of a Bilt lease check. Both sides get a proof package."

### 7. Landlord pays with Whop, export unlocks (2:15-2:35)

Only if Whop (T16) shipped. If not, give these 20 seconds to segment 8 (longer flyover, open "How we checked") and to the Netlify line in segment 9.

- **Screen:** Phone B (landlord) on the S2 landlord link.
- **Who records:** Daanvir (Phone B).
- **On-screen action:** "Sign in with Whop". Open the NYC compliance register, $5 per month. Embedded checkout on the page, sandbox test card 4242 4242 4242 4242. After the webhook lands, "Export all proof packages" unlocks.
- **Spoken (Ronak, voiceover):**
  > "Tenants never pay. Landlords sign in with Whop, pay five dollars a month for the compliance register right on the page, and bulk HPD-ready exports unlock for every unit."

### 8. Thinking of renting? Address check with the 3D flyover (2:35-2:50)

- **Screen:** Laptop at 1280, https://lemonaid-nyc.netlify.app/address?q=260%20Ocean%20Parkway%2C%20Brooklyn%2C%20NY%2011218 (warmed in pre-flight).
- **Who records:** Ronak (laptop screen recording at 60 fps).
- **On-screen action:** Type or paste the address, press Enter. The camera starts over the neighborhood, flies to the building and circles it while the cards slide in: repair speed (Demo data badge visible), scam flags, city records, asking rent, tenant quotes. Open "How we checked" for the String run log.
- **Spoken (Ronak, voiceover):**
  > "Thinking of renting? Type an address. We fly to the building and show how fast repairs get confirmed, scam flags, city records, asking rents and what tenants say, each with a source."

### 9. Bilt asks and tracks (2:50-3:00)

- **Screen:** End card (edit): LemonAid logo, "Fixed means fixed.", the URL https://lemonaid-nyc.netlify.app, and a row of track names: Bilt, Netlify, String, Vert (Best UI/UX), plus Whop if it shipped.
- **Who records:** Ronak (edit).
- **Spoken (Ronak, voiceover):**
  > "For Bilt: a consented lease check, maintenance requests in the Member MCP, and pay on proof. LemonAid. Fixed means fixed."

---

## Fallbacks per segment

| Segment | If it breaks on camera | Use instead |
|---|---|---|
| 2 | The AI call is slow (it falls back to an estimate after 15 s) | Retake after a fresh `/api/health`; or film the S1 tenant record and the letter screen |
| 3 | Bilt Checkout staging is down | Skip the stopgap beat, keep claim and plumbers; say "sends a leak tray" only if it showed "Paid" |
| 4A | The different-sink photo passes by chance | Photograph a wall or the floor instead; the "not the same spot" reason is the shot |
| 4B, 6 | A seeded record is in the wrong state | Seed a new one with the matching `--until` stage |
| 5 | The live String run fails | The recorded replay (same steps, same timing). Never a second live run |
| 7 | Whop webhook slow | Cut after checkout; show the unlocked export in a second take on the same landlord link |
| 8 | 3D tiles slow | The MapLibre fallback looks fine on camera; keep it |

## B-roll shot list

1. Close-up: a dripping pipe under a kitchen sink, slow push in (5 s). Any sink at the venue: a drop of water from a wet sponge works.
2. A hand holding a phone, taking a photo under the sink (3 s).
3. Three phones side by side on a table, one screen changes and the other two follow (4 s). Film twice: claim, and Still leaking.
4. A landlord's hand opening a text message on Phone B (2 s).
5. The plumber's hands with a wrench on a valve (3 s).
6. Screen capture: the HPD CY24 report PDF, page with the reinspection results, the 22,208 and 66,505 highlighted (3 s). https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf
7. Laptop: the String live view filling fields, tight crop on the run log (3 s).
8. Laptop: the 3D flyover from the start, full screen, no cursor (8 s).
9. NYC street of walk-up buildings, any block, no faces or house numbers in focus (3 s).
10. The team at the table for the end card (2 s).

## Edit notes

- Subtitles on every spoken line, Spanish lines subtitled in English.
- Keep "Prototype of a Bilt capability" and "Demo data" badges readable; never crop them.
- No real names, addresses of real people, link tokens in close-up URL bars, passwords or secrets anywhere in the frame. Crop the browser address bar on the landlord and pro phones.
- Export 1080p, under 3:00 total. Upload unlisted to YouTube and paste the link into Devpost by 7:15 AM.
