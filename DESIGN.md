# Design brief: LemonAid 2

Read this before touching any UI. Owner: Swastik. Build tracking: issue #11. Live reference: the `/kit` page (every shared component in every state).

## Tools in this repo (Claude Code loads them automatically)

| Skill | Use it for |
|---|---|
| `frontend-design` (`.claude/skills/frontend-design`) | Visual direction and avoiding the "AI-generated page" look. |
| `ui-ux-pro-max` (`.claude/skills/ui-ux-pro-max`) | Checks and lookups: accessibility, touch targets, forms, states. Run from the repo root, e.g. `python .claude/skills/ui-ux-pro-max/scripts/search.py "form error states" --domain ux` |

If they disagree, this brief wins, then `frontend-design`.

## Who and where

- **Tenant** (phone, often a newcomer, often reading in a second language, often stressed: no heat, a leak).
- **Small landlord or super** (phone, opened a link from a text, no account, wants to know "how bad is this and what do I do").
- **Pro** (phone, on a job, one hand free: one big button to take the after-photo).
- **Future tenant** (phone or laptop, deciding whether to sign).
- **The audience today:** judges watching a **3-minute video** (run of show in the spec). Every screen must read in a 20-second clip at 1280px, and on a phone held up to the camera at 390px.

## One job per screen

| Screen | Route | Its one job | The moment that must land |
|---|---|---|---|
| Home | `/` | Send people to the right flow in one tap | "Something's wrong at home" vs "Thinking of renting here" |
| Report | `/report` | Photo in; problems, rights, letter out | Problems found on the photo, then the letter in two languages |
| Repair record (tenant) | `/issue/:id` | Show where the repair stands and the one next action | The clock, then "Still leaking" or "Confirm fixed" |
| Landlord | `/l/:id` | Claim it and fix it | Clock and exposure (same number the tenant sees), book a pro, send a stopgap |
| Pro job | `/p/:id` | Take the after-photo | The AI pre-check passing or failing, with reasons |
| File with 311 | `/escalate/:id` | Watch String fill the form, type your contact, stop at Review | The live run log; Submit is never pressed |
| Check an address | `/address` | Decide whether to sign | 3D flyover lands on the building while the cards arrive |
| Building, newcomer | `/building`, `/newcomer` | Ported LemonAid 1 screens | City records timeline |

## Direction

- **Palette** (tokens in `src/styles/tokens.css`; components never use raw hex):
  - cool paper `#F4F6F9`, white sheet, ink navy `#14213D`, secondary ink `#3D4A63`, rule `#C9D1DE`;
  - **lemon `#FFD84D`**: the brand, used as a highlighter band behind the one key number on a screen, and the main button on dark blocks;
  - status: ok `#1E7A4C`, wait `#8A4B00`, alert `#B42318`, info `#1D4ED8`, each with a pale tint. Status colour is information, not decoration.
- **Type:** Public Sans for the whole app, tabular figures (`tabular` utility) for every time and money value. Source Serif 4 only inside the letter and the proof package, so they read like paper you could print.
- **Spend the boldness in one place per screen:** the `Figure` component (big tabular number on the lemon band). On the repair record it is the clock. On home it is "1 in 3". Never two Figures with the highlighter on one screen.
- **Records look like records:** `Card tone="record"` has an ink rule on the left. Use it for city data, the letter and proof. No drop shadows anywhere.
- **Radii carry hierarchy:** 10px controls, 14px surfaces, full pill only for status.
- **Avoid the generic kit:** identical rounded cards with grey shadows, gradient washes, ALL-CAPS eyebrow labels, `->` on buttons, emoji icons (use `lucide-react`), cream background with a terracotta accent.
- **Don't recreate NYC, HPD, 311, Bilt or Whop branding.** Sponsor UI that is theirs (Bilt Checkout, Whop embedded checkout) is shown as theirs, inside our frame.

## Labels the plan requires

- Mocked Bilt capability: `<Badge kind="prototype" />` ("Prototype of a Bilt capability").
- Seeded numbers: `<Badge kind="demo" />` ("Demo data").
- AI fell back to the mock: `<Badge kind="estimated" />`.
- Abatement: "Estimate based on past NYC court decisions. Not legal advice. Keep paying rent." on every screen that shows the number.
- "Not disputed" and "Confirmed by the resident" are always different pills (`StatusPill`).

## Must-haves (quality floor)

- Mobile-first, checked at **390px and 1280px**, no horizontal scroll.
- Body text at least 16px; contrast at least 4.5:1; nothing important in light grey.
- Touch targets at least 44px (`min-h-11`); main action on a screen 56px (`Button size="lg"`).
- Visible focus (global `:focus-visible` ring); `prefers-reduced-motion` respected globally (the 3D flight is skipped too).
- Every state designed: loading (`Skeleton`, `SkeletonLines` with a spoken label), empty (say good news like good news), error (what happened and what to do next, no apologies).
- Language: all UI strings go through `useT()` (`src/lib/i18n.tsx`, keys `screen.thing`). English and Spanish complete; zh, hi, bn fall back to English per key. Spanish runs about 20% longer: check it.

## Words

- Plain language, sentence case, active verbs. Buttons say what happens ("Send to landlord", "Still leaking", "Confirm fixed").
- Data wording: "City records show...", "Tenants have said...". Never claims about a landlord as a person. Never "safe". No legal advice.
- Our response targets are "our target", never a legal deadline. HPD class is "Class C if cited".
- No em dashes anywhere.

## Shared components (`src/components/ui`, import from the index)

`Button` (primary, secondary, quiet, danger; md, lg; icon, loading, block), `Card` (plain, record, ok, wait, alert; title, action), `Badge`, `StatusPill`, `Skeleton`, `SkeletonLines`, `Sheet` (bottom sheet on phones, side panel from 768px; built on `<dialog>`), `LangSwitch`, `Figure`, `Wordmark`, `cx`. Need another shared component? Ask Swastik or open a `SHARED:` PR.

## Before every UI PR

1. Screenshots at 390px and 1280px (and Spanish for tenant screens).
2. `npm run check`.
3. Post `UI REVIEW: <route> | <PR> | <screenshots>` on #11.

## T8 additions (wow pass)

- **Clock board:** the repair clock is a dark ink panel with lemon tabular digits (days, hours, min, sec) that tick every second. It is the one bold element on the record. Units are always spelled out ("6 d 14 h", "3 h 12 min").
- **Stamps:** proof of repair uses a rubber stamp (Passed in ok green, Rejected in alert red, -6deg) on the after photo. It lands with `stamp-in` once; reduced motion shows it at rest.
- **Before and after** photos sit side by side at 4:3, `object-cover`, labeled on the photo.
- **Progress tracker** under the record title: letter sent, repair claimed, photo checked, you confirm.
- **Meter:** day 0 shows the daily rate, never "$0 - $0". After that the range counts up once.
- **Home hero** shows a live example record (labeled "Example") on one raised surface with a soft shadow and lemon glow. That is the only drop shadow in the app.
- Motion: transform and opacity only, `rise-in` / `card-in` / `stamp-in`, one or two moments per screen, all off under reduced motion.
