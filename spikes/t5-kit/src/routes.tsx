import { createBrowserRouter } from "react-router";
import { App } from "./App";
import { Home } from "./features/home/Home";
import { KitPage } from "./features/kit/KitPage";
import { Placeholder } from "./features/home/Placeholder";

/*
  Route table (plan T5). Feature owners replace each Placeholder with their screen:
  /report, /issue/:id (T6), /l/:id (T13), /p/:id (T3), /escalate/:id (T11),
  /address (T7), /building and /newcomer (T9).
*/
export const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    children: [
      { index: true, element: <Home /> },
      { path: "report", element: <Placeholder name="Report a problem" task="T6" /> },
      { path: "issue/:id", element: <Placeholder name="Repair record" task="T6" /> },
      { path: "l/:id", element: <Placeholder name="Landlord view" task="T13" /> },
      { path: "p/:id", element: <Placeholder name="Pro job" task="T3" /> },
      { path: "escalate/:id", element: <Placeholder name="File with 311" task="T11" /> },
      { path: "address", element: <Placeholder name="Check an address" task="T7" /> },
      { path: "building", element: <Placeholder name="Building history" task="T9" /> },
      { path: "newcomer", element: <Placeholder name="Newcomer cost check" task="T9" /> },
      { path: "kit", element: <KitPage /> },
      { path: "*", element: <Placeholder name="Page not found" /> },
    ],
  },
]);
