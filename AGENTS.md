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

## Building (after the team approves the design in issue #1)

- Stack: Vite + React + TypeScript frontend, Express server in `netlify/server/` (Netlify Server; it does not run Next.js). Node 24+, Netlify CLI 27.17+.
- Secrets live only in server env vars. Never commit `.env` files.
- Work on a branch and open a pull request; don't push to `main` directly.
