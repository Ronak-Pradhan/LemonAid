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
- **Future tenant** (phone or laptop, deciding whether to sign).
- **The audience today:** judges watching a **3-minute video** (run of show in the spec). Every screen must read in a 20-second clip at 1280px, and on a phone held up to the camera at 390px.

## One job per screen

| Screen | Route | Its one job | The moment that must land |
|---|---|---|---|
| Home | `/` | Send people to the right flow in one tap | The two hero buttons over the 3D walk-up (hover or focus explains each), then "1 in 3" |
| Report | `/report` | Photo in; problems, rights, letter out | Problems found on the photo, then the letter in two languages |
| Repair record (tenant) | `/issue/:id` | Show where the repair stands and the one next action | The clock, then "Still leaking" or "Confirm fixed" |
| Landlord | `/l/:id` | Claim it, fix it, upload the after-photo | Book a licensed pro through Bilt (prototype) first, then the after-photo with the AI pre-check passing or failing, with reasons; clock and exposure (same number the tenant sees), send a stopgap |
| File with 311 | `/escalate/:id` | Watch String fill the form, type your contact, stop at Review | The live run log; Submit is never pressed |
| Check an address | `/address` | Decide whether to sign | 3D flyover lands on the building while the cards arrive |
| Building, newcomer | `/building`, `/newcomer` | Ported LemonAid 1 screens | City records timeline |

## Direction

- **Palette (iteration 3): lemon leads, on warm paper with navy ink** (tokens in `src/styles/tokens.css`; components never use raw hex):
  - warm paper `#FAF7EF`, white sheet, ink navy `#14213D`, secondary ink `#3D4A63`, rule `#E2DACB`;
  - **lemon `#FFD84D`** carries the brand: the main home button, the highlighter under the first phrase of the home title, the "1 in 3" band, the clock digits on the dark clock board. Text on lemon is always ink (11.5:1); lemon is never a text colour on light surfaces. `lemon-deep #F2C230` is the logo's lemon and the hover on lemon buttons; `lemon-soft #FFF3C2` sits behind icons and step numbers;
  - **brick `#A8432C`** (tint `#F6E3DC`) echoes the walk-up: small accents only (the address icon, the rotating language word);
  - **blue `#1D4ED8`** (`info`) is secondary: focus rings, links and the info status;
  - status: ok `#1E7A4C`, wait `#8A4B00`, alert `#B42318`, info `#1D4ED8`, each with a pale tint. Status colour is information, not decoration.
- **Logo:** the header uses the app icon itself (`public/icon.svg`, the favicon) next to the name, so the tab and the header always match.
- **Type:** Cormorant Garamond (`--font-display`) for page titles (h1) only, weight 600, italic in blue for the first phrase on home. Jost (`--font-sans`) for everything else, including the letter and the proof package. Tabular figures (`tabular` utility) for every time and money value.
- **Spend the boldness in one place per screen:** on the repair record it is the clock board; on home it is the "1 in 3" band. Never two bold blocks on one screen.
- **Cards:** white sheet, thin rule (`border-rule/80`) and a very soft ink-tinted shadow (`shadow-card`). `Card tone="record"` adds an ink rule on the left for city data, the letter and proof. No 2px black borders on cards.
- **Buttons:** pills (`--radius-button`), with a slight press (`active:scale-[0.98]`). Disabled buttons use a pale fill and muted text, never a dark block. Button-like links use the same radius.
- **Radii carry hierarchy:** 10px inputs and tiles, 14px surfaces, full pill for buttons and status.
- **Home backdrop:** a red-brick three.js walk-up (brick coursing, limestone lintels and sills, dark window frames, black iron fire escape, stone stoop to a lemon door, wooden water tower) (`src/features/home/BuildingBackdrop.tsx`, lazy loaded, no model files). From 640px it is fixed behind the page and turns as you scroll; on phones it is a block under the hero buttons. Reduced motion: it stands still. No sample records on home.
- **Street art:** fire escape line art on `/report` and `/address` (`src/components/StreetBackdrop.tsx`).
- **Address map buildings:** the city is coloured by height (red brick, brownstone, limestone, grey glass). Within about 600 m of the searched address every building gets a real facade once the camera lands: brick in running bond, brownstone, limestone or a glass curtain wall by its age and height (NYC Building Footprints), windows that fit each wall with limestone lintels and sills, a cornice, and a sunk roof behind a stone coping (`src/features/address/buildings/`, procedural shaders, no image files). Facades fade back to the flat colours at the edge, and the searched building stays the one lemon thing.
- **Avoid the generic kit:** heavy grey shadows, gradient washes, ALL-CAPS labels (the Passed / Rejected rubber stamps are the one exception), arrows on buttons or links, emoji icons (use `lucide-react`), a terracotta accent colour on UI (brick belongs to the building, not to buttons).
- **Language names in running text** follow the reader's language: lowercase in Spanish ("en español", "en inglés"); names in their own script stay native (中文, हिन्दी, বাংলা).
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
- Language: all UI strings go through `useT()` (`src/lib/i18n.tsx`, keys `screen.thing`) or a feature dictionary next to the screen. All five languages (en, es, zh, hi, bn) are complete in every dictionary; `src/lib/i18n.test.ts` fails if a key or a `{placeholder}` is missing. Numbers, dates, money and plurals go through `src/lib/locale.ts` (Intl with the language's locale). Spanish runs about 20% longer and Hindi and Bengali need taller lines (handled in `tokens.css`): check them.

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

- **Clock board:** the repair clock is a dark ink panel with lemon tabular digits (days, hours, min, sec) that tick every second, every cell two digits ("06", "14"), labels in sentence case. It is the one bold element on the record. In running text units are spelled out ("6 d 14 h", "3 h 12 min").
- **Stamps:** proof of repair uses a rubber stamp (Passed in ok green, Rejected in alert red, -6deg) on the after photo. It lands with `stamp-in` once; reduced motion shows it at rest.
- **Before and after** photos sit side by side at 4:3, `object-cover`, labeled on the photo.
- **Progress tracker** under the record title: letter sent, repair claimed, photo checked, you confirm.
- **Meter:** day 0 shows the daily rate, never "$0 - $0". After that the range counts up once.
- **Home** has no example record: hero (title, two buttons, 3D walk-up), the "1 in 3" band, then "How it works" (repair steps, and the address search that goes straight to results).
- Motion: transform and opacity only, `rise-in` / `card-in` / `stamp-in`, one or two moments per screen, all off under reduced motion.
