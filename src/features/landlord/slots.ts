import type { ComponentType } from "react";
import type { PublicIssue } from "@shared/contract";
import { StopgapPanel } from "./StopgapPanel.tsx";

/** Props every landlord-screen panel gets. */
export type LandlordPanelProps = {
  issue: PublicIssue;
  /** The landlord link token (?t=), for landlord-only routes. */
  token: string;
  /** POST /api/issues/:id/<action>?t=<token> via useIssue; the socket updates every screen. */
  act: (action: string, body?: unknown) => Promise<unknown>;
};

/*
  Panels that later tasks drop into the landlord screen. null = hidden.
  T14: set `stopgap` to the "Send a stopgap" panel (Bilt Checkout).
  T16: set `register` to ComplianceRegister (Whop).
  Each is one import and one line here; the layout already has the slot.
*/
export const LANDLORD_PANELS: {
  stopgap: ComponentType<LandlordPanelProps> | null;
  register: ComponentType<LandlordPanelProps> | null;
} = {
  stopgap: StopgapPanel,
  register: null,
};
