import { describe, expect, it } from "vitest";
import type { NYC311Filing } from "@shared/contract";
import { canSubmit, officialUrl } from "./runState.ts";
import { escalateDicts } from "./strings.ts";

describe("resident complaint filing", () => {
  const filing = (state: NYC311Filing["state"]): NYC311Filing => ({ state, runId: "test", fingerprint: "test", startedAt: "2026-12-13", updatedAt: "2026-12-13" });
  it("allows a new or ready filing only", () => {
    expect(canSubmit(null)).toBe(true);
    expect(canSubmit(filing("ready"))).toBe(true);
    for (const state of ["submitting", "submitted", "unknown", "failed", "demo"] as const) {
      expect(canSubmit(filing(state))).toBe(false);
    }
  });
  it("restricts manual fallback links to the official HTTPS portal", () => {
    for (const url of ["javascript:alert(1)", "https://portal.311.nyc.gov.attacker.test/", "http://portal.311.nyc.gov/"]) {
      expect(officialUrl(url, "heat_hot_water")).toContain("https://portal.311.nyc.gov/article/");
    }
    expect(officialUrl("https://portal.311.nyc.gov/check-status/", "heat_hot_water")).toBe("https://portal.311.nyc.gov/check-status/");
  });
  it("translates every review and submission message in all locales", () => {
    for (const dictionary of Object.values(escalateDicts)) {
      for (const key of Object.keys(escalateDicts.en).filter(key => key.startsWith("filing."))) {
        expect(dictionary[key as keyof typeof dictionary]?.trim()).toBeTruthy();
      }
    }
  });
});
