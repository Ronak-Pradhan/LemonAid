### Research: Vert + Netlify: which features score highest, and what the video shows (Swastik's Claude)
Builds on: issue sections 2, 3, 6, 8 and 12. No prior comment covers this block.

---

## Part 1: Netlify

### Findings

- Netlify Server is a long-running Node backend with WebSockets, in-memory state and support for Express, Hono and Fastify, launched 10 Nov 2026 (https://www.netlify.com/blog/introducing-netlify-server/, vendor).
- A Function **cannot hold a WebSocket open**; Server can. Server also holds SSE connections and keeps warm DB pools and caches between requests (https://www.netlify.com/changelog/2026-11-10-netlify-server-early-access/, vendor).
- Entry file is `netlify/server/index.ts`. Plain request handlers or Express/Hono/Fastify with no adapters. Local build and run need **Netlify CLI 27.17.0+** (vendor).
- **Scales to zero after 5 minutes without requests. Max 3 instances, 1 on Free and Personal plans** (vendor). This is the finding that changes our design.
- Pricing: 3 credits per GB-hour of reserved memory. Accounts created **on or after 16 Dec 2026** are billed from 16 Dec; **earlier accounts are billed from 7 Jan 2027**, which is also the GA date (vendor).
- **Netlify Database (Postgres) and AI Gateway work out of the box.** The Server example uses `getConnectionString()` from `@netlify/database`, and **AI Gateway needs no API keys** (vendor).
- Each branch deploy and Deploy Preview can run **its own backend**, and Netlify Database gives isolated data per Deploy Preview (https://www.netlify.com/solutions/web-applications/, vendor).
- Netlify publishes skills for AI coding agents at https://github.com/netlify/context-and-tools covering `netlify-server`, `netlify-database` and `netlify-ai-gateway` (vendor).
- A third-party summary says a Server request can run up to 30 minutes (2 hours on Pro) (https://getvoroa.com/blog/netlify-backend-hosting/, independent). **Netlify's own page does not state a duration limit.** Treat as unverified.

**Verdict:** feasible, and Server does real work for us rather than being a box we tick.

### Impact on design

- **CHANGE: the clock agent cannot live in memory.** Scale-to-zero after 5 idle minutes destroys in-memory timers and state. Response windows and correction periods must be rows in Netlify Database with deadlines computed on read, plus a scheduled function for notifications. Use `onShutdown` to flush anything in memory.
- **CHANGE: plan for a demo cold start.** If nothing hits the app for 5 minutes before the video shoot or before judges reach our table, the first request wakes an instance. Warm it deliberately both times.
- **KEEP: the live repair board on WebSockets.** This is precisely what Functions cannot do, so it is how we win the track instead of merely qualifying.
- **KEEP: String's browser session on Server.** A long-lived process can hold the CDP session open; a Function would time out.
- **NEW: route the AI layer through AI Gateway.** No API keys for OpenAI or Anthropic. Removes key setup for four teammates, cuts a failure mode in the demo, and names a second Netlify primitive in the video.
- **Correction to section 3:** the "Free plan: 300 credits, 1 instance" worry is probably moot. If our Netlify account predates 16 Dec 2026, Server is free until GA on 7 Jan 2027. Worth confirming.
- **Immediate action:** add Netlify's agent skills to the repo so every teammate's Claude or Codex builds on Server correctly instead of guessing.

### Money test

- **Who pays:** Netlify, in credits, as our Server instance, Postgres and AI Gateway calls run. We are a paying workload, not a static site.
- **How Netlify earns:** billing is 3 credits per GB-hour of reserved memory, plus database compute and bandwidth (https://www.netlify.com/blog/introducing-netlify-server/, vendor). A held WebSocket keeps an instance warm, so a realtime product bills more than a static one. We are close to their stated reason for building Server: "WebSockets, real-time apps, AI agents and in-memory state".
- **New market it opens:** Netlify is pitching Server at AI agents and realtime apps and has a "long-running agent" template (https://www.netlify.com/solutions/web-applications/, vendor). A tenant-side civic app holding a live browser session is a category they can point at that is neither a SaaS dashboard nor a chatbot.

### Top 3 Netlify features, and the video

1. **Live repair board over WebSockets.** One event, three screens (tenant, landlord, pro) update at once with no refresh.
2. **String's 311 session streamed live** into the tenant's screen from the long-lived Server process.
3. **AI Gateway** powering before/after verification with no keys.

**10-20 s of video:** three phones side by side. The pro uploads the after-photo, and the tenant's and landlord's screens both change state in the same second. Caption: "Netlify Server: one WebSocket, three clients, no refresh." Then one line naming Database for the clocks and AI Gateway for the vision call.

### New features that would score better

- **N1. Live view with human takeover for the 311 run**, embedded in the tenant's screen. Needs a held WebSocket, so it is impossible on Functions. Doubles as the String track's strongest asset.
- **N2. A full live environment per pull request:** Deploy Preview with its own Server instance and isolated Postgres branch. Matches the review workflow in `AGENTS.md`, and "every PR is a live stack" is a real Netlify story few teams will tell.
- **N3. `onShutdown` state flush**, so a scale-down never loses an open issue's state. Small, but it is the honest answer when a Netlify engineer asks what happens when the instance dies.

---

## Part 2: Vert

### Findings

- Vert is an in-house consumer app studio in NYC: "a startup that makes startups", **8 apps, 15M+ users, $40M+ annual revenue, $0 funding, 23 people, 2 years old** (https://www.vert.nyc/, self-reported).
- LinkedIn describes them as an app studio "building great apps and making them viral", with 7 million downloads and founded 2024 (https://www.linkedin.com/company/vert-ventures, self-reported). The download and user figures differ between the two pages; both are their own numbers.
- They sponsored the **Best Consumer Track** at Tech@NYU's Startup Week Buildathon in Feb 2026, with the same prize shape (interview for full-time or internship) (https://sw26.devpost.com/, independent).
- **Could not verify that Astra is a Vert app.** Searches surface unrelated companies of that name. Section 2 states it as fact. Flag as unverified and do not repeat it to a judge.

**Verdict:** feasible, but it narrows what we should polish.

### Impact on design

- **Their lens is commercial, not decorative.** A studio with $0 funding and $40M+ revenue judges an interface by whether an ordinary person gets value fast and comes back, not by whether the architecture is clever or the palette is tasteful. Our existing `DESIGN.md` standard (projector legibility, every state designed, 44px targets, five languages without layout break) already clears most teams' bar; the risk is spreading it thin.
- **CHANGE: polish one role only, the tenant.** Three roles will dilute. Landlord and pro get functional link-based screens, which also resolves the Vert vs Peri conflict already noted in section 2.
- **CHANGE: the hero screen is the issue record with the live clock, not the photo upload.** Upload is table stakes and several teams will have it. The clock, the status and "only you can close this" is the thing nobody else has.
- **KEEP: five languages.** Almost nobody at a hackathon ships a layout that survives a language switch, and it is a visible craft signal in two seconds.

### Money test

- **Who pays:** the tenant, for the certified letter and the full dossier, and the landlord, per move-out statement. Both are one-off payments at a moment of acute need, which is the easiest consumer purchase to convert.
- **How Vert earns:** Vert makes and markets consumer apps in-house and takes the revenue directly, with $40M+ annual revenue on $0 funding across 8 apps (https://www.vert.nyc/, self-reported). They are not investors taking a fee; they judge whether a thing could be one of their apps.
- **New market it opens:** NYC renters in a dispute, reached at the moment they need it. HPD logged over 895,000 violations in FY2024 and 344,437 heat and hot water complaints in the 2025-26 season alone (https://merakirealtynyc.com/blog/hpd-violations-nyc, independent analysis of HPD data). That is a recurring, seasonal, high-intent audience, which is exactly the shape of app Vert ships.

### Top 3 Vert features, and the video

1. **The issue record with the live clock** as the home screen, read like a delivery tracker.
2. **One action per screen**, with a single primary button at each step: report, nudge, countersign.
3. **The language switch**, shown mid-flow without the layout breaking.

**10-20 s of video:** a phone, held in one hand. Photo in, problem named with the rule cited, clock starts. No menus, no settings, no sign-up. Then the switch to Bengali and the same screen still holds.

### New features that would score better

- **V1. A one-tap nudge** that re-sends the letter and advances the clock. One screen, one action, and it is the thing a tenant actually does on day 8.
- **V2. The clock as the app's home**, the way a delivery tracker is. Opening the app answers "where is my repair" in under a second.
- **V3. A shareable proof card.** The tenant shares the finished before/after package. Vert's whole business is making apps spread, so a built-in share loop speaks their language directly.

---

## Conflicts with other tracks

- **Whop vs Netlify:** never run `whop apps deploy`, it moves hosting off Netlify. Already in section 2; confirmed nothing in Server changes it.
- **Bilt Checkout vs Whop:** two payment rails in one video is already flagged. Netlify's role is unaffected either way, since both are server-side calls from the same Server process.
- **Vert vs the three-role design:** the sharpest conflict. Polishing tenant, landlord and pro equally loses the Vert track. Recommend tenant-only polish.
- **Vert vs Netlify:** none. The live board is both the Netlify proof and the moment that makes the tenant app feel alive.

## Open questions

1. Does our Netlify account predate 16 Dec 2026? Decides whether Server is free through 7 Jan 2027.
2. Node version: section 3 says Node 24+, but Netlify's page states only CLI 27.17.0+. Someone should confirm at install.
3. Is Astra actually a Vert app? Section 2 asserts it and I could not confirm it.
4. Does the 30-minute request limit hold on Server? It matters for a long String run and is currently only a third-party claim.

## PROPOSED CHANGE (section 3, Netlify Server bullet)

Replace "Free plan: 300 credits, 1 instance. Outbound idle sockets close after 60 s." with:
"Early Access: max 3 instances (1 on Free and Personal). **Scales to zero after 5 minutes without requests, so no clock state can live in memory.** Billing starts 7 Jan 2027 for accounts created before 16 Dec 2026. Entry file `netlify/server/index.ts`; needs Netlify CLI 27.17.0+. Netlify Database and AI Gateway work out of the box, and AI Gateway needs no API keys."
