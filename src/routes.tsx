import BuildingFlow from "./features/building/BuildingFlow";
import NewcomerTraps from "./features/newcomer/NewcomerTraps";
import { Route, Routes, useParams, useSearchParams } from "react-router";
import { useIssue } from "./lib/useIssue.ts";
import { Home } from "./features/home/Home.tsx";
import { KitPage } from "./features/kit/KitPage.tsx";
import { Placeholder } from "./features/home/Placeholder.tsx";
import { ReportFlow } from "./features/report/ReportFlow.tsx";
import { IssueScreen } from "./features/issue/IssueScreen.tsx";
import { ProJob } from "./features/pro/ProJob.tsx";
import { AddressScreen } from "./features/address/AddressScreen.tsx";

/*
  Route table (plan T5). Keep in sync with the SPA redirects in netlify.toml.
  Owners replace their Placeholder: /report and /issue/:id (T6), /l/:id (T13),
  /p/:id (T3), /escalate/:id (T11), /address (T7), /building and /newcomer (T9).
*/
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/report" element={<ReportFlow />} />
      <Route path="/issue/:id" element={<IssueScreen />} />
      <Route path="/l/:id" element={<LiveIssue />} />
      <Route path="/p/:id" element={<ProJob />} />
      <Route path="/escalate/:id" element={<Placeholder name="File with 311" task="T11" />} />
      <Route path="/address" element={<AddressScreen />} />
      <Route path="/building" element={<BuildingFlow initialAddress="" />} />
      <Route path="/newcomer" element={<NewcomerTraps />} />
      <Route path="/kit" element={<KitPage />} />
      <Route path="*" element={<Placeholder name="Page not found" />} />
    </Routes>
  );
}

/** T0 debug view of the live record, kept until T6, T13 and T3 replace it. */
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
