import { readFileSync } from "node:fs";
import path from "node:path";
import { projectFile } from "./paths.ts";

export type Integration = "ai" | "bilt" | "whop" | "string" | "maps";

const KEY_FOR: Record<Integration, string[]> = {
  ai: ["OPENAI_API_KEY", "GEMINI_API_KEY", "NETLIFY_AI_GATEWAY_KEY"],
  bilt: ["BILT_CLIENT_SECRET"],
  whop: ["WHOP_API_KEY"],
  string: ["STRING_API_KEY"],
  maps: ["VITE_GOOGLE_MAPS_KEY"],
};

/** True when MOCK_<NAME>=1 or none of the integration's keys is set. */
export function isMock(name: Integration): boolean {
  if (process.env[`MOCK_${name.toUpperCase()}`] === "1") return true;
  return !KEY_FOR[name].some((k) => Boolean(process.env[k]));
}

// fixtures/ sits at the repo root; resolve it from this file so it works locally
// and inside the Netlify Server bundle (included via includedFiles).
const FIXTURES = projectFile("fixtures");

/** Reads fixtures/<relPath> as JSON. */
export function fixture<T>(relPath: string): T {
  return JSON.parse(readFileSync(path.join(FIXTURES, relPath), "utf8")) as T;
}
