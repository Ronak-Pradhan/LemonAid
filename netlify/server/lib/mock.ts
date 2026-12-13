import { readFileSync } from "node:fs";
import path from "node:path";
import { projectFile } from "./paths.ts";

export type Integration = "ai" | "bilt" | "whop" | "string" | "maps" | "weather";

const KEY_FOR: Record<Integration, string[]> = {
  ai: ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "NETLIFY_AI_GATEWAY_KEY"],
  bilt: ["BILT_CLIENT_SECRET"],
  whop: ["WHOP_API_KEY"],
  string: ["STRING_API_KEY"],
  maps: ["VITE_GOOGLE_MAPS_KEY"],
  weather: [], // Open-Meteo needs no key: real unless MOCK_WEATHER=1
};

/** True when MOCK_<NAME>=1 or none of the integration's keys is set (key-less ones: only MOCK_<NAME>=1). */
export function isMock(name: Integration): boolean {
  if (process.env[`MOCK_${name.toUpperCase()}`] === "1") return true;
  const keys = KEY_FOR[name];
  return keys.length > 0 && !keys.some((k) => Boolean(process.env[k]));
}

// fixtures/ sits at the repo root; resolve it from this file so it works locally
// and inside the Netlify Server bundle (included via includedFiles).
const FIXTURES = projectFile("fixtures");

/** Reads fixtures/<relPath> as JSON. */
export function fixture<T>(relPath: string): T {
  return JSON.parse(readFileSync(path.join(FIXTURES, relPath), "utf8")) as T;
}
