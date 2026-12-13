import BuildingFlow from "./features/building/BuildingFlow";
import NewcomerTraps from "./features/newcomer/NewcomerTraps";
import { Route, Routes } from "react-router";
import { Home } from "./features/home/Home.tsx";
import { KitPage } from "./features/kit/KitPage.tsx";
import { Placeholder } from "./features/home/Placeholder.tsx";
import { ReportFlow } from "./features/report/ReportFlow.tsx";
import { IssueScreen } from "./features/issue/IssueScreen.tsx";
import { ProJob } from "./features/pro/ProJob.tsx";
import { EscalateScreen } from "./features/escalate/EscalateScreen.tsx";
import { AddressScreen } from "./features/address/AddressScreen.tsx";
import { ExploreScreen } from "./features/explore/ExploreScreen.tsx";
import { LandlordScreen } from "./features/landlord/LandlordScreen.tsx";
import { ProofPackage } from "./features/issue/ProofPackage.tsx";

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
      <Route path="/issue/:id/proof" element={<ProofPackage />} />
      <Route path="/l/:id" element={<LandlordScreen />} />
      <Route path="/p/:id" element={<ProJob />} />
      <Route path="/escalate/:id" element={<EscalateScreen />} />
      <Route path="/address" element={<AddressScreen />} />
      <Route path="/explore" element={<ExploreScreen />} />
      <Route path="/building" element={<BuildingFlow initialAddress="" />} />
      <Route path="/newcomer" element={<NewcomerTraps />} />
      <Route path="/kit" element={<KitPage />} />
      <Route path="*" element={<Placeholder name="Page not found" />} />
    </Routes>
  );
}
