# Devpost submission (paste-ready, v2)

Each section below is one Devpost field. Paste the text under the heading as is: plain paragraphs, no markdown inside the fields.

Every sentence below was checked against https://lemonaid-nyc.netlify.app and the code on main on Sun Dec 13, 2026, at about 2 AM. Before pasting at 7:15 AM, run these checks and cut any sentence that is no longer true:

1. **Listing scam check.** Open https://lemonaid-nyc.netlify.app/address?q=https%3A%2F%2Fstreeteasy.com%2Frental%2Fdemo-260-ocean-parkway. If the "Scam signs" card shows the reused photo and the deed owner check, keep the sentences marked [SCAM] (delete the marker). If the page shows an error, delete those sentences. At 2 AM it showed "The address lookup is temporarily unavailable": with String live, the demo listing URL goes to String instead of the recorded replay.
2. **Claude.** The AI runs on Claude through the Anthropic API, with our own `ANTHROPIC_API_KEY` in the Netlify site's env vars (set by hand, so Netlify AI Gateway does not proxy it). Open https://lemonaid-nyc.netlify.app/api/health: `ai.provider` should be `anthropic`. If it is not, the Claude switch is not deployed yet: cut the Claude sentences.
3. **Peri.** Paste the Peri section only if a consult with a business name, the person's name and role, and a direct quote exists. Otherwise leave the track out.
4. Paste the video link into the video field. Enter the tracks listed under "Track fit". Whop is not entered: nothing Whop ships in this build.

Allowed numbers (fact-check in issue #1, nothing else): HPD 22,208 of 66,505 rechecked repairs not fixed (one in three); 341,824 heat and hot water complaints to 311 last season; Bilt 8M+ members; Bilt maintenance request management launched May 21, 2026, HappyCo and Thumbtack partnerships Nov 10, 2026; residents happy with their repairs 81% more likely to renew (AppFolio); a move-out costs nearly $4,000 (Zego). Never state a Bilt fee. Never imply a Bilt partnership: Bilt pieces are "prototype" or "what Bilt could offer".

---

## Project name

LemonAid

## Tagline

NYC repairs that prove themselves: one shared record, a checked after-photo, and the resident has the last word.

## Inspiration

When NYC inspectors recheck repairs landlords swore were fixed, one in three isn't. That is the city's own number: in its 2024 report to the City Council, HPD found 22,208 of 66,505 reinspected class C certifications of correction were false (https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf). HPD's own recommendation is to make it easier for tenants to challenge a false certification. Heat alone drew 341,824 complaints to 311 last season.

The people this hurts most are newcomers reading in a second language, who often do not know what the landlord owes them or how to prove a repair never happened. And the small landlord or super who did fix it has no easy way to prove that either. We wanted one record both sides trust: when the landlord was told, who did what, an after-photo that was actually checked, and the resident's answer.

## What it does

A tenant takes a photo of the problem. LemonAid names it, rates how serious it is, and explains the tenant's rights with links to official sources. Rights and the letter to the landlord come in five languages (English, Spanish, Chinese, Hindi, Bengali), and the app screens are in English and Spanish. The letter is written in English plus the tenant's language. Sending it starts the repair clock and an estimated rent abatement range based on past NYC court decisions, labeled "Not legal advice. Keep paying rent."

The landlord gets a link, with no account and no app. They claim the repair and see the same clock, with the same abatement estimate shown as their exposure. They pick a licensed plumber from NYC Department of Buildings license records and send the plumber a job link. Tenant, landlord and plumber screens update live the moment anyone acts.

When the plumber says it is fixed, they take a live after-photo. The pre-check compares it with the tenant's before photo: same spot, problem gone, not a reused photo, taken in the last 10 minutes. A reused or old photo is rejected on the spot. If it passes, the record says "Fixed, waiting for the resident" and the tenant has 72 hours to tap "Still leaking", which opens the next attempt. If nobody disputes, it closes as "not disputed", which is always shown apart from "confirmed by the resident". For heat and hot water, the window only closes after at least one night at or below 55 degrees outside. Any record can be printed or saved as a proof package.

Two Bilt pieces are labeled prototypes on screen. "Book a licensed pro through Bilt" shows what booking could look like in the Bilt Alliance portal and logs the booking on the record. When the tenant confirms, the record can say "Confirmed by the verified resident of Apt 4B (Bilt lease)", built on sample lease data. One Bilt piece is real: during an outage the landlord can send a stopgap, such as a leak tray or a space heater, through a real Bilt Checkout staging session (staging moves no money). A stopgap never changes the repair status.

If a repair keeps failing, the tenant can choose "File with 311". String opens a practice copy of the 311 apartment complaint form in its live browser and fills the problem, location type, address and apartment. The tenant types their own name and contact details in the live view. The run stops before Submit, with a step log on screen. Nothing is filed.

Before renting, anyone can check an address. A 3D map flies to the building while cards come in: how fast repairs get done there (demo data, labeled), HPD violations and 311 complaints from city records with nearby open violations on the map, and neighborhood asking rents and what tenants have said, pulled live by String. Each card has a source, and a "How we checked" log lists every site. [SCAM] Paste a listing link instead and it also checks for scam signs: listing photos that appear elsewhere, and whether the lister matches the owner on the building's ACRIS deed.

## How we built it

The frontend is Vite, React 19, TypeScript and Tailwind 4, built mobile-first. The backend is one Express server on Netlify Server, wrapped in node:http so it also holds WebSockets. Every open screen joins a room for its repair record and gets the latest state pushed after each change; landlord and plumber link tokens are stripped before anything leaves the server. Records and photos live in Netlify Blobs, so a record survives the server scaling to zero, and a Netlify scheduled function knocks every 15 minutes to close repair windows that ran out. The AI is Claude (Anthropic API), called from the server with structured JSON output: it reads the resident's photo into housing issues, judges the repair photos, and translates the fixed letter and rights text.

The status rules are pure functions evaluated on every read: the 72-hour window, the heat rule (checked against real NYC hourly temperatures from Open-Meteo) and the attempt history are right whenever someone opens the page, with no timer running. The photo pre-check splits the work: freshness and reuse are exact checks on our side (capture time, and a SHA-256 hash of every stored photo), and Claude compares the before and after photos against the problem the resident reported, judging same spot and problem gone, with a one-line reason in English and in the resident's language. If the model is slow or down, the check falls back and says "estimated" on screen.

String does two jobs. For 311 it runs a String browser session with a live view and a hand-off to the tenant. For the address check it searches and extracts from public pages: asking rents from Realtor.com listings and tenant reviews from openigloo. City records come from NYC Open Data (311, HPD violations, DOB licenses, ACRIS deeds) and NYC GeoSearch. The 3D map is MapLibre with OpenStreetMap buildings. Bilt Checkout runs server-side against Bilt's staging environment, so the client secret never reaches the browser. The verified-resident badge reads sample data in the shape of the Bilt Member MCP lease response. Every external service has a mock mode with fixtures, and every mocked or sample capability is labeled on screen.

## Challenges we ran into

Opening the official 311 complaint flow creates a city draft as soon as it loads, so careless testing would have written to city systems. We load a practice copy of the form into String's browser instead, the run stops before Submit, and nobody presses Submit, in testing, filming or the demo.

Netlify Server scales to zero after five minutes idle. A landlord opening a claim link the next morning has to see the record, and a phone that drops its socket has to refetch instead of showing a stale status. We pinned both with tests before building screens.

An AI that says "looks fixed" is easy to fool with an old photo. We moved the checks that can be exact out of the model: the server remembers every after-photo by its hash and checks the capture time, so a reused photo fails no matter what the model says.

Wording mattered as much as code. Our response targets are labeled as ours, never as legal deadlines. HPD classes say "if cited". "Not disputed" never turns into "confirmed".

## Accomplishments that we're proud of

Three phones, one record, live: the tenant reading in Spanish, the landlord and the plumber in English, all seeing the same clock and the same history. The pre-check rejects a reused after-photo every time, and a "fixed" the resident disputes opens the next attempt instead of closing the ticket. The whole flow runs on Netlify today, and the app never submits a government form.

## What we learned

The city already runs this process on paper: an owner certifies a fix, HPD tells the tenant, and the tenant can challenge it. Our job was to make that loop fast, shared and backed by photo proof. The money is on the landlord's side. Residents who are happy with their repairs are 81% more likely to renew (AppFolio survey, a correlation), and each move-out costs a landlord nearly $4,000 (Zego survey of large communities). A landlord with proof of repair keeps tenants and has an answer when HPD asks. Our model is a per-unit monthly plan for landlords; it is planned, not built.

## What's next for LemonAid

Bilt launched maintenance request management for property teams on May 21, 2026, and partnerships with HappyCo and Thumbtack on November 10, 2026, and has more than 8 million members. LemonAid is the step after the request: did the repair really happen, and does the resident agree? Three things would let it run on Bilt for real: maintenance requests in Bilt's agent tools (the Member MCP), a consented way to prove a member holds a lease at an address, and Bilt Checkout for services paid to any payee, so a pro can be paid when the resident confirms. On our side: the per-unit landlord plan, merging the same problem across a building, and the 14-day security deposit check.

## Built with

react, typescript, vite, tailwindcss, node.js, express, websockets, netlify, netlify-server, netlify-blobs, netlify-scheduled-functions, claude, anthropic-api, string, bilt-checkout, Bilt Member MCP response shape (prototype), maplibre, openstreetmap, nyc-open-data, nyc-geosearch, open-meteo, vitest

---

## Track fit

One paragraph per track. Use them in the Devpost "additional info" or per-track questions.

### Grand Prize (EEG x Bilt)

When NYC inspectors recheck repairs landlords swore were fixed, one in three isn't. LemonAid turns that into one record both sides trust: the tenant reports in their own language, the landlord claims from a link, the plumber proves the repair with a checked photo, and the resident has 72 hours to say it is still broken. It runs end to end on three phones today, live on Netlify, with real NYC records, a real AI pre-check and a 311 run that stops before Submit. Landlords are who pays: residents happy with their repairs are 81% more likely to renew, and a move-out costs nearly $4,000. Our model is a per-unit monthly plan for landlords (planned, not built).

### Bilt

Bilt launched maintenance request management on May 21, 2026, and partnerships with HappyCo and Thumbtack on November 10, 2026. LemonAid is the proof layer after the request: did the repair really happen, and does the resident agree? What Bilt could offer Alliance property teams with it: proof of repair on every maintenance request, which means fewer move-outs (residents happy with repairs are 81% more likely to renew, and a move-out costs nearly $4,000); pay on proof for pro bookings; and a repair-speed signal on listings. What we built: a stopgap sent through a real Bilt Checkout staging session (no money moves, and it never changes repair status); a verified-resident sign-off, "Confirmed by the verified resident of Apt 4B (Bilt lease)", a labeled prototype built on the Member MCP lease response shape with sample lease data, because none of us has a lease on Bilt; and "Book a licensed pro through Bilt", a labeled prototype of what the Alliance portal flow could look like, logged on the record. What is missing today: maintenance requests in Bilt's agent tools; consented proof that a member holds a lease at an address; and Checkout for services paid to any payee.

### Netlify

Netlify Server runs the whole backend: one Express + WebSocket server (Express wrapped in node:http), where every open screen joins a room for its repair record, so an action on one phone shows up on the other two right away. Records and photos are in Netlify Blobs, so a claim link still works after the server scales to zero. A Netlify scheduled function knocks every 15 minutes so repair windows close on time even when nobody has the page open. The AI (Claude, through the Anthropic API) runs inside the same server. Secrets (Bilt Checkout, String) live only in server env vars, and landlord and plumber tokens are stripped before any message leaves the server.

### String

String does two jobs in LemonAid. First, escalation: when a repair keeps failing, String opens a browser session with a live view, loads a practice copy of the 311 apartment complaint form, fills the problem, location type, address and apartment, hands the contact fields to the tenant in the live view, and stops before Submit. The step log shows every step and its time. Nothing is filed. Second, the address check: String search and structured extraction pull neighborhood asking rents from Realtor.com listings and tenant reviews from openigloo, live, with a "How we checked" log of every site, how long it took and whether it worked. [SCAM] For a pasted listing it also checks the listing photos for reuse elsewhere and compares the lister with the owner on the building's ACRIS deed.

### Best UI/UX (Vert)

The main user is a newcomer reading in a second language on a phone, and a landlord who will never install an app. So the app is mobile-first, the screens work in English and Spanish, and rights and letters come in five languages. The repair screen answers three questions at a glance: how long since the landlord was told, what happens next, and what the tenant may be owed. Status words never overclaim: "Fixed, waiting for the resident", "Not disputed" and "Confirmed by the resident" are always different. Design rules we follow: phone and desktop layouts with no sideways scrolling, body text at 16px or more, 44px touch targets, visible focus, 4.5:1 contrast, and reduced motion respected. On the address check, the 3D map puts city records on the actual building and the blocks around it.

### Forward Deployed Challenge (Peri)

Include only if a consult with name, role and quote exists.

We consulted [BUSINESS NAME], [PERSON'S NAME], [ROLE], during the hackathon. Their problem: [ONE SENTENCE IN THEIR WORDS]. What they said: "[DIRECT QUOTE]". What we changed because of it: [ONE SENTENCE]. Evidence: [photo, screenshot or quote, with their permission].
