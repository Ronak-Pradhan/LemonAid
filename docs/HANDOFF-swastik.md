# Handoff: home page and UI polish (from Swastik, Dec 13, about 2:00 AM ET)

Branch: `swastik/T8b-home-3d`. PR 28 was squash-merged before the last home-page commits, so this branch carries them plus tonight's changes on top of main.

Deadlines: feature freeze and deploy 4:00 AM, bug bash 5:30 AM, video 7:00 AM, Devpost 8:00 AM ET.

## What is on this branch
- Home: light white and blue page. A detailed 3D walk-up (`src/features/home/BuildingBackdrop.tsx`, three.js, lazy loaded) stays centred behind the page and turns as you scroll.
- Night version with a clickable building: `/?hero=night` (`Building3D.tsx`).
- `/report` and `/address`: fire escape line art (`src/components/StreetBackdrop.tsx`).
- Fonts: Cormorant Garamond for page titles (h1), Jost for everything else.
- Frontend demo data removed: no fake address report, no local `/issue/demo`, no playable home example (still in git history, commit 16e3e09).

## Run it
`npm run dev`, then http://localhost:5173.
To open it from another device on the same Wi-Fi (PowerShell):
`npx.cmd concurrently -k -n web,api "vite --host 0.0.0.0" "npm:dev:api"`
(`npm run dev -- --host 0.0.0.0` does not work: the flag never reaches Vite.)

## To do, in order
1. Review and merge the PR, then deploy.
2. Add real keys to `.env` and Netlify. Without them `/api/health` reports AI, Bilt, Whop and String in mock mode, so server responses are recorded data.
3. Check the new building and fire escapes at 390px, in Spanish, and with reduced motion on. Only 1280px English was checked for the final building.
4. Decide on `/?hero=night`: its pinned apartment cards are hardcoded examples. Delete `Building3D.tsx` and `NightHero` if we want no sample data at all.
5. `/address`: switch the local `AddressReport` type (`src/features/address/types.ts`) to the server's shape in `netlify/server/lib/address/report.ts`, via `shared/contract.ts`.

## Check before merging
- Main still keeps a local `/issue/demo` record (updated in PR 40). This branch removes it, as Swastik asked for no demo data. If the video script opens `/issue/demo`, use a real record instead (`scripts/seed-demo.mjs`) or restore `src/features/report/demo.ts`.

## Small leftovers
- Unused strings in `src/lib/i18n.tsx`: `play.*`, `home.play.*`, `addr.demo`.
- `DESIGN.md` still describes the old fonts and palette.
- Google Maps 3D stays off (paid key). MapLibre is the free flyover.
