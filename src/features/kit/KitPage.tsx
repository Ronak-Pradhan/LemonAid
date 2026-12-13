import { useState, type ReactNode } from "react";
import { Camera, FileText, Siren, ThumbsUp } from "lucide-react";
import { Badge, Button, Card, Figure, LangSwitch, Sheet, Skeleton, SkeletonLines, StatusPill, type IssueStatus } from "../../components/ui";

const STATUSES: IssueStatus[] = ["open", "claimed", "fixed_pending", "confirmed", "not_disputed", "escalated"];

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="border-t border-rule pt-6">
      <h2 className="text-2xl font-bold">{title}</h2>
      {note && <p className="mt-1 max-w-[70ch] text-ink-2">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const SWATCHES = [
  ["paper", "#FAF7EF", "Page"],
  ["sheet", "#FFFFFF", "Raised surface"],
  ["ink", "#14213D", "Text, primary action"],
  ["ink-2", "#3D4A63", "Secondary text"],
  ["rule", "#E2DACB", "Borders"],
  ["lemon", "#FFD84D", "Lead colour: main buttons, the 1 in 3 band, highlighter"],
  ["lemon-deep", "#F2C230", "Logo lemon, hover on lemon"],
  ["brick", "#A8432C", "Walk-up facade, small accents"],
  ["ok", "#1E7A4C", "Fixed, confirmed"],
  ["wait", "#8A4B00", "Waiting"],
  ["alert", "#B42318", "Open, failed check"],
  ["info", "#1D4ED8", "Focus, links, landlord on it"],
] as const;

export function KitPage() {
  const [sheet, setSheet] = useState(false);
  const [loading, setLoading] = useState(false);

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-4xl font-extrabold">Kit</h1>
        <p className="mt-2 max-w-[70ch] text-lg text-ink-2">
          Every shared component in every state. Import from <code className="rounded bg-sheet px-1">src/components/ui</code>. Rules in DESIGN.md.
        </p>
      </header>

      <Section title="The bold element" note="One Figure per screen, on the lemon highlighter. On the repair record it is the clock.">
        <Card tone="record" className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
          <Figure value="6d 14h" caption="Since the landlord got the letter on Dec 6, 9:12 AM" />
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <StatusPill status="claimed" />
            <Badge>Attempt 2 of 2</Badge>
            <Badge kind="info">Class C if cited</Badge>
          </div>
        </Card>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Card title="Estimated rent abatement">
            <Figure size="md" mark={false} value="$248 to $414" caption="Estimate based on past NYC court decisions. Not legal advice. Keep paying rent." />
          </Card>
          <Card title="Heat complaints this season">
            <Figure size="md" mark={false} value="41" caption="City records show 41 heat complaints since Oct 1." />
          </Card>
        </div>
      </Section>

      <Section title="Colour" note="Status colours are information. Lemon marks the key number only.">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SWATCHES.map(([name, hex, use]) => (
            <li key={name} className="rounded-[var(--radius-control)] border border-rule bg-sheet p-2">
              <div className="h-12 rounded-md border border-rule" style={{ background: `var(--color-${name})` }} />
              <p className="mt-2 font-semibold">{name}</p>
              <p className="tabular text-sm text-ink-2">{hex}</p>
              <p className="text-sm text-ink-2">{use}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type" note="Cormorant Garamond for page titles (h1) only. Jost for everything else, letter included. Tabular figures for time and money.">
        <div className="space-y-3">
          <p className="font-[family-name:var(--font-display)] text-6xl leading-none font-semibold">
            <span className="text-info italic">Get repairs done.</span> Know a building.
          </p>
          <p className="text-3xl font-bold">Your rights in your language</p>
          <p className="text-xl font-semibold">The landlord claimed this repair</p>
          <p className="max-w-[65ch] text-base">Body 16px. Plain language, short sentences, active verbs. Buttons say what happens.</p>
          <p className="text-sm text-ink-2">Small 14px, only for sources and timestamps.</p>
          <Card tone="record" className="font-serif text-lg leading-relaxed">
            <p>Dear property owner,</p>
            <p className="mt-3 max-w-[62ch]">I am writing to tell you that the kitchen sink in Apartment 4B has been leaking since December 6. Please repair it.</p>
          </Card>
        </div>
      </Section>

      <Section title="Buttons" note="44px minimum, 56px for the main action on a screen. Labels say what happens.">
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" icon={<FileText aria-hidden className="size-5" />}>Write my letter</Button>
          <Button>Send to landlord</Button>
          <Button variant="secondary" icon={<Camera aria-hidden className="size-5" />}>Take a photo</Button>
          <Button variant="quiet">Not now</Button>
          <Button variant="danger" icon={<Siren aria-hidden className="size-5" />}>Still leaking</Button>
          <Button disabled>Confirm fixed</Button>
          <Button loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1800); }}>
            {loading ? "Checking the photo" : "Check the photo"}
          </Button>
        </div>
        <div className="mt-4 max-w-sm">
          <Button block size="lg" icon={<ThumbsUp aria-hidden className="size-5" />}>Confirm fixed</Button>
        </div>
      </Section>

      <Section title="Status pills" note="Every IssueStatus. 'Not disputed' and 'Confirmed by the resident' always look different.">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => <StatusPill key={s} status={s} />)}
        </div>
      </Section>

      <Section title="Badges" note="Required wherever a capability is mocked or numbers are seeded.">
        <div className="flex flex-wrap gap-2">
          <Badge kind="prototype" />
          <Badge kind="demo" />
          <Badge kind="estimated" />
          <Badge kind="info">Official source</Badge>
          <Badge>Attempt 1</Badge>
        </div>
      </Section>

      <Section title="Cards" note="White sheets with a thin rule and a very soft shadow. Tone carries meaning.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card title="Plain">A neutral block for grouped content.</Card>
          <Card tone="record" title="Record">City records and letters get the ink rule on the left.</Card>
          <Card tone="ok" title="No open violations">City records show no open HPD violations for this building. That is good news.</Card>
          <Card tone="wait" title="Waiting for the resident">The tenant has until Dec 16, 9:00 AM to say if it is still leaking.</Card>
          <Card tone="alert" title="This photo did not pass" action={<Badge kind="estimated" />}>
            <ul className="list-disc pl-5">
              <li>Not the same spot as the first photo</li>
              <li>Taken before the repair was claimed</li>
            </ul>
          </Card>
          <Card title="Empty">
            <p className="text-ink-2">No repairs yet. When you report a problem it shows up here.</p>
          </Card>
        </div>
      </Section>

      <Section title="Loading" note="Skeletons with a spoken label. The photo check takes a few seconds.">
        <Card className="space-y-4">
          <Skeleton className="h-40 w-full" label="Loading the photo" />
          <SkeletonLines lines={3} label="Finding problems in your photo" />
        </Card>
      </Section>

      <Section title="Language and sheet" note="Switch to Spanish to check that nothing breaks. The sheet is a bottom sheet on phones, a side panel on wide screens.">
        <div className="flex flex-wrap items-center gap-3">
          <LangSwitch />
          <Button variant="secondary" onClick={() => setSheet(true)}>Open the sheet</Button>
        </div>
        <Sheet
          open={sheet}
          onClose={() => setSheet(false)}
          title="Still leaking?"
          footer={<Button block size="lg" variant="danger" onClick={() => setSheet(false)}>Yes, still leaking</Button>}
        >
          <p>This opens attempt 2. The landlord sees it right away and the clock keeps running.</p>
        </Sheet>
      </Section>
    </div>
  );
}
