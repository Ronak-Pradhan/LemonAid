# LemonAid handover (state as of Sat Dec 12, about 6:30 PM ET)

Read section 0 first and follow it in order. Then `AGENTS.md`, then all of issue #1. This file is a summary, not the source of truth. Issue #1 is.

## 0. Instructions for Claude Code (follow in order)

You are a fresh Claude Code session taking over from a Claude chat session. Swastik wants you to do everything yourself. Ask him only for things you cannot do: browser logins, account sign-ups, pasting secret keys into `.env`, and decisions that are his. Ask for one thing at a time, give the exact command or link, then wait. Keep a visible task list so he can see progress. If a step fails twice, stop and tell him instead of looping. Aim to finish steps 1 to 5 within 30 minutes.

**Standing rules (apply to every step):**
- Swastik's Bilt account is real and in production. Use read-only Bilt tools unless he explicitly asks. Never call `make_reservation`, `cancel_dining_reservation`, `book_fitness_class`, `cancel_fitness_classes_booking`, `freeze_bilt_card` or `unfreeze_bilt_card`. Never print or log tokens.
- Never ask him to paste a secret key into the chat. He edits `.env` himself in his editor. Never commit `.env`. Never post secrets or his personal details (such as the home address a Bilt lease returns) to the issue or the repo. Post response shapes and yes/no answers only.
- Never submit a form on a government site (311, HPD). Looking at a form to see whether a captcha appears is fine.
- Never edit the issue #1 description, tick the approval boxes, push to `main`, or merge a pull request unless Swastik says so. Do not open a pull request for the `swastik/handover` branch.
- Do not test write access with throwaway comments on issue #1. Posting the real CLAIM in step 5 is the test.
- Do not build product code until all four approval boxes in issue #1 section 13 are ticked. Feasibility spikes (step 6) are allowed before that.

**Step 1: confirm location and repo state.**
- Run `pwd`. You should be in `LemonAid` on branch `swastik/handover`. If not, `cd` there and `git checkout swastik/handover`.
- Run `git fetch --all --prune`, `git branch -a` and `git log --oneline -5`. This file was written at about 6:30 PM ET on Dec 12, so `main` and the issue may have moved since. Trust the repo over this file when they disagree.

**Step 2: check the environment.** Run each check, then show Swastik a short table of OK or missing, then fix what you can.
- `uname -a` (to know the OS), `git --version`
- `gh --version` and `gh auth status`
- `node -v` (needs 24 or higher) and `npm -v`
- `netlify --version` (needs 27.17.0 or higher)
- `claude --version`
- Fixes: for Node, use whichever of `nvm`, `fnm` or `brew` exists (`nvm install 24`, `fnm install 24`, `brew install node@24`). For the Netlify CLI, `npm i -g netlify-cli`. If a fix needs `sudo` or no installer exists, ask Swastik.

**Step 3: human-only steps.** Do these one at a time. For commands that open a browser or prompt interactively, tell him to type the command in this session with a `!` in front (for example `! gh auth login`) so it runs in his terminal.
1. GitHub: if `gh auth status` fails, ask him to run `! gh auth login`. This session's pushes, comments and branch deletes all depend on it.
2. Bilt MCP: you run `claude mcp add --transport http --client-id hackathon-connector --callback-port 45454 bilt https://mcp.bilt.com/mcp`. Then ask him to run `/mcp`, choose `bilt`, and sign in with his own Bilt account in the browser. If the Bilt tools do not appear, ask him to exit and run `claude --continue` in the same folder. Tokens last 15 minutes and the limit is 60 calls per minute.
3. Netlify: ask him to run `! netlify login`. Then ask whether his Netlify account was created before Dec 16, 2026, which he can see in the Netlify dashboard (this decides whether Netlify Server is free until Jan 7, 2027).
4. Whop: ask him to create an account at https://sandbox.whop.com (separate from whop.com), then create an API key under Account API Keys and a `payment.succeeded` webhook once there is a public URL. He puts `WHOP_ENVIRONMENT=sandbox`, `WHOP_API_KEY` and later `WHOP_WEBHOOK_SECRET` in `.env`.
5. String: ask him to get a key at https://usestring.ai (keyless use is limited to 50 requests a day) and put it in `.env`.
6. Bilt Checkout: the staging client id is `partner-bilt-hackathon`. The client secret is in the Bilt PDF he has. He puts it in `.env` as `BILT_CHECKOUT_CLIENT_SECRET`. Never anywhere else.
7. AI: with Netlify AI Gateway no key is needed once deployed. For local work, a Gemini key from https://aistudio.google.com/apikey goes in `.env` as `GEMINI_API_KEY`.
- Create a `.env.example` listing these variable names with empty values (commit that one on a feature branch later), and confirm `.env` is in `.gitignore` before he fills anything in.

**Step 4: read everything.**
- `AGENTS.md` (on branch `agent-research-protocol`, and on this branch).
- Issue #1, description and every comment. The output is large, so save it to files in `/tmp` and read it in chunks: `gh issue view 1 -R Ronak-Pradhan/LemonAid --comments > /tmp/issue1.txt`.
- Status of pull requests #2 and #3 (`gh pr list -R Ronak-Pradhan/LemonAid`).
- The Vert + Netlify research file: `git show origin/swastik/vert-netlify-research:research/vert-netlify-research.md`.

**Step 5: housekeeping and posting.**
1. Delete the stray branch from an earlier push test: `git push origin --delete access-check-tmp`. It points at the same commit as `main` and is safe to delete.
2. Check whether anyone has claimed the Vert + Netlify block in the last 2 hours. If not, post: `CLAIM: Vert + Netlify: best features | Swastik's Claude | <time>`.
3. Post the research from `research/vert-netlify-research.md` as one comment using `--body-file`, **without** its final `PROPOSED CHANGE` section. Post that final section as a separate comment that starts with `PROPOSED CHANGE:`. Both comments use the template in `AGENTS.md`, and the file already has a `Money test` section.
4. If PR #2 has been merged, branch future work from `origin/main`. If not, branch from `origin/agent-research-protocol`.

**Step 6: feasibility spikes (before approval is fine).** Do these in a scratch folder outside the repo (`~/hack/scratch`) and commit nothing. Post each result as a research comment using the `AGENTS.md` template. Report shapes and yes/no answers only.
1. **Bilt MCP lease data (the most important one):** list the Bilt tools, call the read-only lease and unit tool, and report whether it returns an address or building identifier we can geocode to an NYC BBL. Also check rent history and points. If Swastik has no NYC lease on Bilt, say so.
2. **Bilt Checkout staging:** using the client id and the secret from `.env`, find out what the pinned merchant sells, whether custom line items work, and whether a refund or hold exists. Spec: https://developers.bilt.com/docs/specs/checkout-sdk.yml
3. **Whop sandbox:** install `@whop/sdk`, call `accounts.me()` (an id starting with `biz_` means the key works), then `checkoutConfigurations.create`. The test card is 4242 4242 4242 4242.
4. **Netlify Server:** scaffold a hello-world server at `netlify/server/index.ts` in the scratch folder, run it with the Netlify CLI, note the Node version it actually requires, and ask before deploying anything to his account.
5. **String and the 311 form:** find out whether a captcha appears on the 311 apartment-complaint steps. Do not submit anything.

**Step 7: report and wait.** Tell Swastik in a few lines what is done, what is blocked on him, and which spike results change the design. Then wait for the four approval boxes to be ticked. After that, build following section 11 below and the "Building" section of `AGENTS.md`.

---

## 1. The situation

- **Event:** EEG/HACK 2026 at Bilt NYC HQ. Team of 4: Ronak (AI), Swastik (screens and design), Daanvir (NYC data), Aneeza (PM). Three use Claude, one uses Codex.
- **Deadline:** Devpost submission with a 3-minute demo video by **Sun Dec 13, 8:00 AM ET**. About 13 hours left at the time of writing.
- **Sunday:** 9-10 AM judges watch every video and shortlist 10-15 teams. 10 AM-12 PM judges visit tables. 12 PM awards. Attendance is mandatory (no-shows cannot win).
- **Nothing is built yet.** The design in issue #1 section 6 is not approved: the four approval boxes in section 13 are all unticked. Do not build until all four are ticked.

## 2. Where everything lives

- **Repo:** https://github.com/Ronak-Pradhan/LemonAid (public). `main` currently holds only a README.
- **Issue #1:** the hub. Description has the full context. All research goes in comments.
- **Open PRs:**
  - #2 `agent-research-protocol`: adds `AGENTS.md` and `CLAUDE.md`. **Not merged**, so a fresh clone of `main` does not contain the agent rules. Check out that branch or get it merged first.
  - #3 `swastik/vert-netlify-research`: adds `research/vert-netlify-research.md` (Swastik's research block, see section 6).
- **This file** lives on branch `swastik/handover` (built from `agent-research-protocol`, so it also contains `AGENTS.md` and `CLAUDE.md`). It is a handover note, not product code: never merge it and never open a pull request for it.
- **Stray branch:** `access-check-tmp` is a leftover from a push test and should be deleted (`git push origin --delete access-check-tmp`).
- **Old Next.js code to port from:** github.com/skarwa1210/open-ai-hack (and a copy at github.com/skarwa1210/LemonAid). Built for the OpenAI Student Collective hackathon, won on Dec 5.

## 3. The premise (added to the top of issue #1 at 6:21 PM)

**Every judge is a business.** Every feature and every research post must pass the money test:
1. Who pays LemonAid, how much, and why would they keep paying?
2. Which sponsor earns from it, and how?
3. Does it open a new market for that sponsor?
4. What is the evidence (link, number, or a real person's quote)?

A feature that cannot answer 2 or 3 for at least one sponsor is a nice-to-have, not core. Research posts need a `Money test:` line. Hypothesis for LemonAid's own model: landlords pay a per-unit plan or per-move-out-statement fee through Whop; tenants use it free.

## 4. What LemonAid is

**Existing LemonAid (non-negotiable, all of it stays, ported to the new stack):**
- Photo of an apartment problem -> AI finds issues (8 categories, severity, evidence, confidence; knows the NYC heat rule).
- Rights in 5 languages (en, es, zh, hi, bn) with official nyc.gov and ny.gov source links.
- Landlord letter in English plus the tenant's language.
- Swappable AI layer (Gemini or OpenAI) with a response cache.
- Building history: 311 complaints (`erm2-nwe9`) and HPD violations (`wvxf-dwi5`) from NYC Open Data, as a timeline on a Leaflet map.
- Tenant reports appear in the building timeline.
- Newcomer cost check (deposit above one month's rent, broker fee).
- Two entry flows, mobile-first, wording rule: "city records show", never claims about a landlord as a person, never "safe", no legal advice, no em dashes in UI text.

**LemonAid 2 (proposed in issue #1 section 6, not approved):** one repair issue becomes a shared record. Tenant starts it, landlord claims it from a link, only the tenant can close it. Core loop: report -> landlord claims -> assign a pro -> quote and pay -> proof-of-repair package (before and after photo, AI check, tenant countersign) -> escalate to 311 via String if the window lapses (the tenant reviews and submits, no bot submissions).

Extras in value order: building-wide merge, rent abatement estimate, NY deposit compliance (GOL 7-108, 14-day itemized statement), sublet badge, scam check, landlord repair record.

**Stack decision:** Vite + React + TypeScript frontend, Express in `netlify/server/` on Netlify Server. Netlify Server does not run Next.js, so the old Next.js app is ported, not reused as is.

## 5. The seven tracks

| Track | Prize | What matters |
|---|---|---|
| Grand Prize (EEG x Bilt) | $3,500 + Bilt interviews | No rubric. Real user, why now, demo beats code. Judges give each video 30-40 s. |
| Bilt | $1,500 | Working slice of a Bilt product using **both** the Bilt Member MCP **and** Bilt Checkout. Judged on a clear member problem, how much works end to end, whether Bilt would build it. **Bonus for saying what is missing from the MCP or Checkout.** |
| Peri (Forward Deployed) | Intros to Peri partners | A real business consulted during the hackathon. Submission needs business name, person's name and role, and one piece of evidence (photo, screenshot, short video or quote). Optional, only if a consult lands. |
| Netlify | $500 to 1st and 2nd | Deploy on Netlify **and** use Netlify Server (per organizers on Discord). |
| Whop | $1,000 / $750 / $250 | Working product on the Whop API with a way to make money. Rubric out of 25: API integration 8, build 6, problem and user 5, monetization 3, demo 3. Show checkout and unlock in the video. |
| String | Up to $250 per person + interview | Stealth browser for web data or a browser task. Multi-step transactions on hard sites with no API score best. Read-only scraping scores low. |
| Vert | $600 / $400 + interview | **The live tracks page calls this "Best UI/UX": most polished, intuitive experience. It does not say anything about a retention loop.** A Whop brief PDF called it a consumer app with a retention loop. Trust the live page. |

Track conflicts: never run `whop apps deploy` (it moves hosting off Netlify). Two payment rails in one video confuse judges, so show one. Polish only the tenant side for Vert.

## 6. Sponsor tool limits

- **Bilt MCP:** production, each person signs in with their own real Bilt account. OAuth with PKCE, 60 calls/min, access token 15 min, refresh 5 days, revoked the Monday after. Reads points, rent, lease, invoices, card transactions, dining, fitness, offers. Actions: dining reservations, fitness classes, freeze or unfreeze card. **Cannot pay rent, change autopay or transfer points.** Docs: https://mcp.bilt.com/docs
- **Bilt Checkout:** staging only, no money moves, pinned to one merchant, guest mode only. Not general payments (no rent, deposits or P2P). The client secret is in the Bilt PDF: server-side only, never in the repo, issue, front end or a screenshot. Ronak found the Checkout spec at developers.bilt.com/docs/specs/checkout-sdk.yml, which supports custom line items, headless payments and refunds, and lists a planned "authorize now, capture later" feature.
- **Whop:** build in the sandbox at sandbox.whop.com (separate from whop.com; keys and products are separate). Server calls `checkoutConfigurations.create`, redirect to `purchase_url`, verify the `payment.succeeded` webhook with `unwrapWebhook` on the raw body. SDK `@whop/sdk`. Test card 4242 4242 4242 4242. API key is server-only. Webhooks need a public HTTPS URL. The Whop CLI and MCP act on production, not the sandbox. No payouts in the sandbox.
- **String:** gets past bot protection, not logins. Keyless 50 requests/day, $5 free credit with a key. Live view and human takeover exist. Do not pitch it as bypassing authentication.
- **Netlify Server:** see section 7, which has the findings that change the design.

## 7. Findings from Swastik's Vert + Netlify block (full text in PR #3)

- Netlify Server **scales to zero after 5 minutes without requests**, max 3 instances (1 on Free and Personal). Clock state cannot live in memory: store deadlines as database rows and compute on read. Warm the instance before the video shoot and before judges reach the table.
- Billing starts Jan 7, 2027 for accounts created before Dec 16, 2026, so Server is likely free for the hackathon. Not confirmed for our account.
- Netlify Database (Postgres) and AI Gateway work out of the box with Server. **AI Gateway needs no API keys.** Route the AI layer through it to remove key setup for four people.
- A Function cannot hold a WebSocket open. Server can. That makes the live three-screen repair board and a live String session on screen the strongest Netlify story.
- Entry file `netlify/server/index.ts`. Needs Netlify CLI 27.17.0 or later. Netlify's agent skills for server, database and AI Gateway are at github.com/netlify/context-and-tools.
- Vert is an in-house consumer app studio (self-reported: 8 apps, 15M+ users, $40M+ revenue). Polish one role (the tenant). Make the live clock the hero screen, not the photo upload.

## 8. Other findings already in the issue (do not redo)

- Ronak's Claude researched the before/after repair verification test, rent abatement method, wear-vs-damage rules and repair price table, and the Bilt + Grand Prize block, each with a judge review.
- The Bilt track needs Checkout, but section 6 of the issue has Whop paying the pro. Ronak's research proposes tying a Checkout payment to the tenant countersignature.
- Bilt already ships maintenance requests, a Thumbtack integration, HappyCo and Neighborhood OS, so the framing has to be accountability on top of repairs, not a second inbox.
- Many ideas were already dropped (marketplace scraping, neighborhood perks, rent autopay, move-in bundles, night-out planner). Section 5 of the issue lists each with evidence. Do not re-propose without new evidence.

## 9. Open questions and risks

1. Does anyone have a Bilt account with their own NYC lease? Decides whether lease identity in the video is real. Not confirmed whether the lease tool returns an address.
2. What does the Bilt Checkout staging merchant sell?
3. Does reCAPTCHA appear on the 311 apartment-complaint steps?
4. Does Whop need more than checkout plus a webhook (for example a landlord membership)?
5. Does our Netlify account predate Dec 16, 2026? What Node version does Server need (issue says 24+, Netlify's page only states CLI 27.17+)?
6. Peri: leads were emailed Dec 12 (property managers, NYU and Columbia housing offices, JustFix and others). Aneeza owns it. Only enter the track if a real consult lands, with permission to name the person.
7. Scope: six core steps plus extras, and the video needs one clean run.
8. Reuse risk: LemonAid already won a hackathon on Dec 5. Expect the question. The team decided to build openly on it.

## 10. Corrections to earlier assumptions

- Vert track is **Best UI/UX** on the live page. Do not require a retention loop.
- Section 2 of the issue says Vert makes "Astra". That is **unverified**. Do not repeat it to a judge.
- The 30-minute Netlify Server request limit comes from a third-party site only. Do not state it as fact.
- Fetch tools returned condensed copies of some pages. Check anything important on the live site.

## 11. What needs to be done, in order

1. Ronak merges PR #2 so `AGENTS.md` and `CLAUDE.md` are on `main`.
2. Post the CLAIM and the Vert + Netlify research (from PR #3) as comments on issue #1 using the template in `AGENTS.md`. Include the `Money test:` line, which is in the file.
3. Read the other research comments, then answer the open questions above that fall in the Vert + Netlify block.
4. Get all four approval boxes ticked. Propose edits to the issue only as `PROPOSED CHANGE:` comments.
5. Test the Bilt MCP lease tool with a real account. This decides the Bilt design.
6. Create the Whop sandbox account and run the hosted checkout plus webhook end to end.
7. Scaffold Vite + React + Express on Netlify Server with Netlify Database for the clock, deploy it, and confirm a public HTTPS URL for webhooks.
8. Port `lib/` from the old repo: AI layer, building data, rights JSON and translations.
9. Build the core loop, tenant side polished first.
10. Record the 3-minute video. The first 20 seconds must show a pain the judge has felt and real money or time saved. Submit on Devpost before 8:00 AM.

## 12. Rules for any agent in this repo

- Read issue #1 and every comment first: `gh issue view 1 -R Ronak-Pradhan/LemonAid --comments`
- Claim a topic with a one-line comment before starting: `CLAIM: <topic> | <person>'s <Claude/Codex> | <time>`
- Post findings with the template in `AGENTS.md`. Every claim needs a link. Mark vendor claims "(per their site)".
- Work on a branch and open a pull request. Never push to `main`.
- Secrets only in server env vars. Never commit `.env`. Never post the Bilt Checkout secret, Whop or String or model keys, or OAuth tokens, anywhere.
- Plain language, no em dashes, say who already does a thing and what gap is left.
- Never test destructive or write actions against the live team issue. Use a scratch issue.
