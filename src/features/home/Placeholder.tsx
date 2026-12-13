import { Link } from "react-router";
import { Card } from "../../components/ui";

export function Placeholder({ name, task }: { name: string; task?: string }) {
  return (
    <Card tone="record" title={name}>
      <p className="text-ink-2">{task ? `This screen is being built in ${task}.` : "There is nothing at this address."}</p>
      <Link to="/" className="mt-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Go to the home page</Link>
    </Card>
  );
}
