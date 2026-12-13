# Design brief

Read this before touching any UI. Owner: Swastik. Plan and live status: issue #1.

## Tools in this repo (Claude Code loads them automatically)

| Skill | Use it for |
|---|---|
| `frontend-design` (`.claude/skills/frontend-design`) | The visual direction: palette, type, layout, and avoiding the "AI-generated page" look. Follow its two-pass process (plan, check against this brief, then build). |
| `ui-ux-pro-max` (`.claude/skills/ui-ux-pro-max`) | Checks and lookups: accessibility, touch targets, forms, states, font pairings. Run from the repo root, e.g. `python .claude/skills/ui-ux-pro-max/scripts/search.py "form error states" --domain ux` |

`frontend-design` sets the direction. `ui-ux-pro-max` is the checklist and reference. If they disagree, this brief wins, then `frontend-design`.

## Who and where

- **Users:** newcomers to NYC housing. That means international students, low-income tenants, people with less formal education, and people reading in their second language. They are stressed (no heat, mold) or making a big decision (signing a lease). Many use a phone.
- **The real audience today:** OpenAI judges watching a **90-second live demo** on a projector, driven from a phone or a narrow browser window. Every screen must read from the back of the room.

## What each screen must do (one job each)

| Screen | Its one job | The moment that must land |
|---|---|---|
| Home `/` | Send people to the right flow in one tap | "Something's wrong at home" vs "Thinking of renting here" |
| Report `/report` (flow A) | Photo in, then problems found, your rights, letter ready | The problems appearing on the photo result, then the letter in two languages |
| Building `/building` (flow B) | Show what living here has been like, before you sign | **The building record: years of city records, with the new tenant report sitting among them.** This is the demo's punchline. |

## Direction (choices, not a full design system)

- **Spend the boldness in one place: the building record.** It should feel like an official record you can trust: the building's history as a clear timeline, with the big number (heat complaints this season) unmissable. Keep everything else quiet and calm.
- **Tone: calm, trustworthy, on the tenant's side.** Not alarmist red everywhere, not a cheerful startup. Severity colours are information (high, medium, low), not decoration.
- **The letter should look like a letter:** a paper-like block with real letter typography. People should feel they could print it.
- **Avoid the generic kit** (see `frontend-design`): identical rounded cards with grey shadows, gradient washes, ALL-CAPS eyebrow labels, `→` on buttons, a cream background with a terracotta accent.
- **Replace emoji icons with SVG icons.** `components/ui.ts` currently uses emoji (🔥 💧 🐜 ...) in `CATEGORY_META`. Use `lucide-react` or inline SVG. Adding a dependency to `package.json` means posting on issue #1 first.
- **Don't recreate the MTA's or NYC's own branding.** Take inspiration from civic records, not their logos or signage.

## Must-haves (quality floor)

- **Mobile-first**, checked at 390px wide and on the projector width (1280px). No horizontal scroll.
- **Projector legibility:**
  - body text at least 16px, key numbers large;
  - contrast at least 4.5:1;
  - nothing important in light grey.
- **Every state designed:**
  - loading, with skeletons or clear progress during the photo analysis (it takes a few seconds);
  - empty ("No city records found for this building" is good news, so say it like good news);
  - error (what happened and what to do next, no apologies).
- **Touch targets at least 44px**, visible keyboard focus, and `prefers-reduced-motion` respected.
- **Language:** switching to Spanish must not break layout. Spanish runs about 20% longer than English.

## Words

- Plain language, sentence case, active verbs. Buttons say what happens ("Write my letter", "Check this building").
- Data wording: **"City records show..."**, never claims about a landlord as a person.
- Never say "safe", and no legal advice. We show information plus official sources (`source_url` becomes an "Official source" link).
- No em dashes anywhere in the UI.

## Don't break

- Response shapes in `lib/contract.ts`. The UI reads them; don't change them for styling reasons.
- The demo path: home, then report (upload photo, problems, rights, letter, save report), then building (same address, report visible). Run it end to end after every UI PR.

## Process (time-boxed, about 45 minutes)

1. **5 min:** run the `frontend-design` plan pass. Post the plan on issue #1 in five lines (palette, type, layout idea, the one bold element, what you rejected as generic).
2. **30 min:** build. Start with the building record and the letter, since they're the demo moments. Then home and report.
3. **10 min:**
   - take screenshots at 390px and 1280px, e.g. `npx playwright screenshot --viewport-size=390,844 http://localhost:3000/building out.png`;
   - fix anything that looks off;
   - run `npm run build`;
   - PR, merge, and comment on the issue.
