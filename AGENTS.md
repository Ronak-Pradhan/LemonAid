# LemonAid: instructions for every agent (Claude, Codex, any other)

Team LemonAid at EEG/HACK 2026 (Bilt NYC, Dec 11-13). Devpost closes Sun Dec 13, 8:00 AM.

## Start here

The full context is in **issue #1**: hackathon rules, all 7 tracks, sponsor tool limits, every idea we considered (kept or dropped, and why), the current design, validation research, Peri and the research split. Read the issue description and **every comment** before doing anything:

```
gh issue view 1 -R Ronak-Pradhan/LemonAid --comments
```

**The premise:** every judge is a business. They judge whether our product makes them money, saves them money or opens a new line of business. Every feature and research post must pass the money test at the top of issue #1.

Don't re-propose an idea that section 5 of the issue already dropped unless you have new evidence; if you do, say what's new.

## Research protocol (shared by all four of us)

All research goes into comments on issue #1, so every agent sees what every other agent found.

1. **Read first** (command above).
2. **Claim before you start.** Post a one-line comment:
   ```
   gh issue comment 1 -R Ronak-Pradhan/LemonAid --body "CLAIM: <topic> | <person>'s <Claude/Codex> | <time>"
   ```
   If the same topic was claimed in the last 2 hours, choose another or post how you'll extend it.
3. **Post findings** as one comment using this template (write it to a file and use `--body-file` for long posts):
   ```
   ### Research: <topic> (<person>'s <Claude/Codex>)
   Builds on: <comment link or "none">
   Findings:
   - <finding> (<source link>, vendor claim / independent)
   Verdict: exists / partial / new / feasible / not feasible
   Money test: who pays, which sponsor earns and how, what new market it opens (with evidence)
   Impact on design: keep / change / drop <feature> because ...
   Open questions: ...
   ```
4. **Build on others.** Link the comment you're extending. Don't repeat research that's already posted; check the comments first.
5. **Only humans edit the issue description.** Agents propose edits in a comment starting with `PROPOSED CHANGE:`.
6. **Never post** secrets (Bilt Checkout client secret, Whop/String/model API keys, OAuth tokens) or anyone's personal details, in the issue, the repo or screenshots.

## Writing rules

- Every factual claim gets a link. Mark vendor marketing as "(per their site)".
- Plain language, short sentences. No em dashes; use a plain hyphen.
- When something already exists, say who does it and what gap is left. The team rule: a feature that already exists is dropped or built visibly on top of the existing product.

## Building (feature set final, Dec 12 10:37 PM)

**Read in this order:** `docs/superpowers/specs/2026-12-12-lemonaid-2-design.md` (what we build), `docs/superpowers/plans/2026-12-12-lemonaid-2.md` (who builds what, interfaces, tests), `docs/SETUP.md` (tools, skills, keys), `DESIGN.md` (UI rules). The tracking issue is **#11**.

### How we work
1. **Pick only your own tasks** from the plan (your name is on them). Before starting one, comment on #11: `START: T6 | Swastik's Claude`.
2. **Pull before every task:** `git checkout main && git pull`, then `git checkout -b <you>/<task-id>-<short-name>`.
3. **Stay in your folders** (ownership map in the plan). Need a change in someone else's shared file? Open a tiny PR titled `SHARED: ...` and tag the owner. New types go into `shared/contract.ts` through Ronak.
4. **Mock first.** Every screen must run with no keys (`MOCK_*` or missing key -> fixtures). Real integrations switch on by env var only.
5. **TDD for server logic** (Vitest, tests next to the file). UI: screenshots instead of tests, except helpers like `resizeImage`.
6. **Small PRs, often** (one task or less). Title `T6: tenant issue screen`. Body: what changed, how to run it (route on http://localhost:8888), test output, and **screenshots at 390px and 1280px** (Spanish too for tenant screens). Run `npm run check` first.
7. **Review and merge:** Ronak's Claude reviews every PR (code and as the track judges) and merges when green. After a merge it posts `PULL NOW` on #11; pull before you continue.
8. **UI review loop:** for every UI change, post on #11: `UI REVIEW: <route> | <PR link> | <screenshots>`. Ronak reviews on localhost (`netlify dev`) and later on Netlify deploy previews, and replies with fixes. UI is a big part of the Vert track; expect several rounds.
9. **Status:** when you finish or get blocked, comment on #11: `DONE: T6 | <PR>` or `BLOCKED: T14 | <why> | <what you need>`. Blocked on a key? Use the mock and keep going.
10. **Never:** push to `main`, commit `.env` or any secret, press Submit on a government form, run `whop apps deploy`, render a real Bilt member's address or name, or use an em dash.

- Stack: Vite + React + TypeScript frontend, Express server in `netlify/server/` (Netlify Server; it does not run Next.js). Node 24+, Netlify CLI 27.17+.
- Secrets live only in server env vars. Never commit `.env` files.
- Server code imports shared types with relative paths (`../../../shared/contract.ts`), never the `@shared` alias: the dev API runs on plain Node (`node --watch`, native TypeScript) and Netlify bundles it separately. The frontend may use `@shared/...`.
- Run the app with `npm run dev` (http://localhost:5173) or `netlify dev` (http://localhost:8888).
