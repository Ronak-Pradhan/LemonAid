# Devpost submission (paste-ready)

Each section below is one Devpost field. Paste the text under the heading as is: plain paragraphs, no markdown inside the fields.

Before pasting at 7:15 AM, check these against what actually merged and delete or reword any sentence that is not true on https://lemonaid-nyc.netlify.app:

1. Stopgap through Bilt Checkout (T14), verified resident sign-off (T15), Whop (T16), proof package export (T17), the 311 screen (T11). Each one has its own sentence below so it is easy to cut.
2. The 311 run: main loads a practice copy of the 311 form into String's browser (`openLive311` in `netlify/server/lib/string/run311.ts`), so nothing can be filed. The text says exactly that. If the team switches to the official portal for the single filming run, change "a practice copy of the city's 311 apartment complaint form" to "the official 311 apartment complaint form".
3. Paste the video link into the video field. Enter the tracks listed under "Track fit". Peri only if the consult evidence exists; Whop only if T16 merged.

Allowed numbers only (spec hook line and decision 22 in issue #1). Never state a Bilt fee.

---

## Project name

LemonAid

## Tagline

One repair record for NYC tenants, landlords and pros: the clock runs, the after-photo gets checked, and the resident has the last word.

## Inspiration

When NYC inspectors recheck repairs landlords swore were fixed, one in three isn't. That is the city's own number: in its 2024 report to the City Council, HPD found 22,208 of 66,505 reinspected class C certifications of correction were false (https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf). HPD's own recommendation is to improve how tenants challenge a false certification. Today a tenant learns about a certification from a mailed notice and challenges it by phone or mail.

The people this hurts most are newcomers reading in a second language, who often do not know what the landlord owes them or how to prove a repair never happened. And the small landlord or super who did fix it has no easy way to prove that either. We wanted one record both sides trust: when the notice went out, who did what, a photo of the repair that was actually checked, and the resident's answer.

## What it does

A tenant takes a photo of the problem. LemonAid names it, rates how serious it is, and explains the tenant's rights in their language (English, Spanish, Chinese, Hindi or Bengali) with links to official sources. It writes the letter to the landlord in English plus the tenant's language. Sending the letter starts the repair clock and an estimated rent abatement range based on past NYC court decisions, labeled "Not legal advice. Keep paying rent."

The landlord gets a link, with no account and no app. They claim the repair, see the same clock and the same abatement number as their exposure, find licensed plumbers nearby from NYC DOB records, and forward a job link to their pro. Tenant, landlord and pro screens update live as soon as anyone acts.

When the pro says it is fixed, they take a live after-photo. An AI pre-check compares it with the tenant's before photo: same spot, problem gone, not a reused photo, taken just now. A reused or old photo is rejected on the spot. If it passes, the record says "Fixed, pending the resident" and the tenant has 72 hours to tap "Still leaking", which opens the next attempt. If nobody disputes, it closes as "not disputed", which is always shown separately from "confirmed by the resident". For heat and hot water, the window only closes after at least one night at or below 55 degrees outside.

The landlord can send a stopgap during an outage, such as a space heater or a leak tray, through a real Bilt Checkout staging session. When the tenant confirms, the record can say "Confirmed by the verified resident of Apt 4B (Bilt lease)". This sign-off is a prototype of a Bilt capability and runs on labeled stand-in lease data. The finished record exports as a proof package.

If a repair keeps failing, the tenant can choose "File with 311". String opens a practice copy of the city's 311 apartment complaint form in a live browser view and fills in the non-personal fields: problem, location type, address and apartment. The tenant types their own name and contact details in the live view, and the run stops on Review with a visible step log. Nothing is ever submitted.

Before renting, anyone can check an address. The camera flies over the neighborhood in 3D to the building while cards slide in: how fast repairs get confirmed there (demo data, labeled), scam flags such as listing photos that also appear at another address, 311 complaints and HPD violations, neighborhood asking rents and what tenants have said, with sources.

## How we built it

The frontend is Vite, React 19, TypeScript and Tailwind 4, built mobile-first and checked at 390 and 1280 pixels in English and Spanish. The backend is one Express server on Netlify Server, wrapped in node:http so it can hold WebSockets. Every open screen joins a room for its repair record and gets the latest state pushed after each change; landlord and pro link tokens are stripped before anything leaves the server. Records and photos live in Netlify Blobs, so a record survives the server sleeping, and a Netlify scheduled function knocks every 15 minutes to close repair windows that ran out.

The status rules are pure functions evaluated on every read: the 72-hour window, the heat rule (checked against real NYC hourly temperatures from Open-Meteo) and the attempt history are always right when someone simply opens the page later, with no timer running. The photo pre-check splits the work: freshness and reuse are exact checks on our side (capture time and a hash of every stored photo), and a vision model (Gemini) judges same spot and problem gone. If the model is slow or down, the check falls back and says "estimated" on screen.

String does two jobs: the 311 run through its browser sessions, and the address check, where it searches and extracts asking rents, listings and tenant quotes from public pages with a run log of every site and how long it took. City records come from NYC Open Data (311, HPD violations, DOB licenses) and NYC GeoSearch. The 3D flyover uses Google Photorealistic 3D Tiles, with a MapLibre and OpenStreetMap fallback. Bilt Checkout runs server-side on staging, so the client secret never reaches the browser. Every external service has a mock mode with fixtures, and every mocked capability is labeled on screen.

## Challenges we ran into

Opening the official 311 complaint flow creates a city draft as soon as it loads, so careless testing would have written to city systems. We built the 311 run against a practice copy of the form, made the String run stop at Review, and never press Submit, in testing, filming or the demo.

Netlify Server scales to zero after five minutes. A landlord opening a claim link the next morning has to see the record, and a phone that drops its socket has to refetch instead of showing a stale status. We pinned both with tests before building screens.

An AI that says "looks fixed" is easy to fool with an old photo. We moved the checks that can be exact out of the model: the server remembers every after-photo by its hash and checks the capture time, so a reused photo fails no matter what the model says.

Wording mattered as much as code. Our response targets are labeled as ours, never as legal deadlines. HPD classes say "if cited". "Not disputed" never turns into "confirmed".

## Accomplishments that we're proud of

Three phones, one record, live: the tenant reading in Spanish, the landlord and the plumber in English, all seeing the same clock and the same history. The pre-check rejects a reused after-photo every time, and a fake "fixed" sends the job back instead of closing the ticket. The whole flow works end to end on Netlify, and the app never submits a government form.

## What we learned

The city already runs this process on paper: an owner certifies a fix, HPD mails the tenant a notice, and the tenant can challenge it. Our job was to make that loop fast, shared and backed by photo proof. We also learned that the money is on the landlord's side. Residents who are happy with their repairs are 81% more likely to renew (AppFolio, a correlation), and each move-out costs a landlord nearly $4,000 (Zego survey of communities with 250+ units). A landlord with proof of repair keeps tenants and has an answer when HPD asks.

## What's next for LemonAid

Bilt launched maintenance request management on May 21, 2026, and partnerships with HappyCo and Thumbtack on November 10, 2026. Bilt has more than 8 million members and works with one in four U.S. apartment buildings. What would let LemonAid run on Bilt for real: a consented lease check for partners, maintenance requests in the Member MCP, property owners booking Thumbtack pros for a resident's open repair, and pay on proof, where a pro is paid when the resident confirms. After that: an HPD-ready export for landlords, merging the same problem across a building, and the 14-day security deposit check.

## Built with

react, typescript, vite, tailwindcss, node.js, express, websockets, netlify, netlify-server, netlify-blobs, netlify-scheduled-functions, gemini, string, bilt-checkout, bilt-mcp, whop, maplibre, google-maps-3d-tiles, nyc-open-data, open-meteo, vitest

(Drop "whop" if T16 did not merge.)

---

## Track fit

One paragraph per track. Use them in the Devpost "additional info" or per-track questions.

### Grand Prize (EEG x Bilt)

When NYC inspectors recheck repairs landlords swore were fixed, one in three isn't. LemonAid turns that into a shared record both sides trust: the tenant reports in their own language, the landlord claims from a link, the pro proves the repair with a checked photo, and the resident has 72 hours to say it is still broken. It works end to end on three phones today, live on Netlify, with real NYC records, a real AI pre-check and a 311 escalation that never submits. The money is on the landlord side: fewer move-outs, an answer when HPD asks, and a paid register for landlords with more than one unit.

### Bilt

Bilt launched maintenance request management on May 21, 2026, and partnerships with HappyCo and Thumbtack on November 10, 2026. LemonAid is the proof layer that comes after the request: did the repair really happen, and does the resident agree? We built three Bilt pieces. A stopgap sent through a real Bilt Checkout staging session, which never changes repair status. A verified resident sign-off ("Confirmed by the verified resident of Apt 4B (Bilt lease)"), a prototype of a Bilt capability built on the Member MCP `list_my_leases` response shape with labeled stand-in data, because none of us has a lease on Bilt. And "Book a pro through Bilt", a prototype of what the Alliance portal flow could look like, logged on the record. What is missing today to ship it: a consented lease check for partners, maintenance requests in the Member MCP, property owners booking Thumbtack pros for a resident's open repair, and pay on proof.

### Netlify

The backend is one Express server on Netlify Server, wrapped in node:http so it holds WebSockets: every open screen joins a room for its repair record, and an action on one phone shows up on the other two right away. Landlord and pro tokens are stripped before any message leaves the server. Records and photos are in Netlify Blobs, so a claim link still works after the server sleeps. A Netlify scheduled function knocks every 15 minutes so repair windows close on time even when nobody has the page open. Secrets (Bilt Checkout, String, AI keys) live only in server env vars.

### String

String does two jobs in LemonAid. First, escalation: when a repair keeps failing, String opens a browser session with a live view, walks a practice copy of the 311 apartment complaint form step by step, fills the problem, location type, address and apartment, hands the contact fields to the tenant in the live view, and stops at Review. The run log shows every step and its time. Nothing is ever submitted. Second, the address check: String searches and extracts neighborhood asking rents, listings and tenant quotes from public pages, with a "How we checked" log of every site, how long it took and whether it worked.

### Best UI/UX (Vert)

The main user is a newcomer reading in a second language on a phone, and a landlord who will never install an app. So the whole app is mobile-first and every screen works in Spanish without breaking the layout. The repair screen answers three questions at a glance: how long since the landlord was told, what happens next, and what the tenant may be owed. Status words are honest and never overclaim: "Fixed, pending the resident", "Not disputed" and "Confirmed by the resident" are always different. Checked at 390 and 1280 pixels, 16px+ body text, 44px touch targets, visible focus, 4.5:1 contrast, reduced motion respected. The 3D flyover on the address check puts the city data on the actual building and the blocks around it.

### Forward Deployed Challenge (Peri) (include only if the consult evidence exists)

We consulted [BUSINESS NAME], [PERSON'S NAME], [ROLE], during the hackathon. Their problem: [ONE SENTENCE IN THEIR WORDS]. What they said: "[DIRECT QUOTE]". What we changed because of it: [ONE SENTENCE]. Evidence: [photo, screenshot or quote, with their permission].

### Best Use of Whop (include only if Whop shipped)

Whop is how LemonAid makes money from landlords. A landlord signs in with Whop, opens the NYC compliance register on the landlord screen and pays $5 per month through Whop's embedded checkout, without leaving the page. Whop webhooks (payment.succeeded, membership.activated and membership.deactivated) unlock and lock bulk HPD-ready proof exports for all their units. A single proof package stays free for tenants, and proof stays visible even if a plan lapses. Plan and product ids live in env vars, so what we sell can change without code changes. Who it is for: small NYC landlords and supers with no property software. How we find them: every tenant who opens a repair invites their landlord by link.
