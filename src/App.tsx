import BuildingFlow from "./features/building/BuildingFlow";
import NewcomerTraps from "./features/newcomer/NewcomerTraps";
import { Link, Route, Routes, useParams, useSearchParams } from "react-router";
import { useIssue } from "./lib/useIssue.ts";

// Placeholder shell from T0. Swastik owns this file from T5 on; each task
// replaces its placeholder route with the real screen. Routes must match the
// SPA redirects in netlify.toml.
export function App() {
  return (
    <main className="mx-auto max-w-xl p-6 text-base">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/issue/:id" element={<LiveIssue />} />
        <Route path="/l/:id" element={<LiveIssue />} />
        <Route path="/p/:id" element={<LiveIssue />} />
        <Route path="/building" element={<BuildingFlow initialAddress="" />} />
        <Route path="/newcomer" element={<NewcomerTraps />} />
        {["/report", "/escalate/:id", "/address", "/kit"].map((p) => (
          <Route key={p} path={p} element={<Placeholder path={p} />} />
        ))}
      </Routes>
    </main>
  );
}

function Home() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-semibold">LemonAid</h1>
      <p>Foundation is running. Screens arrive with their tasks (see issue #11).</p>
      <ul className="list-disc pl-6">
        {["/report", "/address", "/building", "/newcomer", "/kit"].map((p) => (
          <li key={p}>
            <Link className="underline" to={p}>
              {p}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Placeholder({ path }: { path: string }) {
  return <p>{path}: coming in its task.</p>;
}

/** Debug view: proves the live record works end to end until T6/T13 land. */
function LiveIssue() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const { issue, role, error } = useIssue(id, params.get("t") ?? undefined);
  if (error) return <p role="alert">{error}</p>;
  if (!issue) return <p>Loading...</p>;
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold">
        {issue.address}, Apt {issue.unit}
      </h1>
      <p>
        Role: {role}. Status: {issue.status}
      </p>
      <ol className="list-decimal pl-6">
        {issue.events.map((e, i) => (
          <li key={i}>{e.text}</li>
        ))}
      </ol>
    </section>
  );
}
