import { describe, expect, it } from "vitest";
import { eventText, parseDay, plural, prettyAddress, sentenceCase } from "./format.ts";

const dict: Record<string, string> = {
  "cat.mold_leak": "Mold and leaks",
  "cat.other": "Other",
  "event.violation": "{cat} violation",
  "event.violationOther": "Other violation",
  "event.class": "Class {c}",
  "event.open": "open",
  "event.closed": "closed",
  "event.cityWording": "",
  "x.one": "{n} complaint",
  "x.other": "{n} complaints",
};
const t = (k: string) => dict[k] ?? k;

describe("address formatting", () => {
  it("title-cases addresses and drops state, ZIP and country", () => {
    expect(prettyAddress("260 OCEAN PARKWAY, Brooklyn, NY, USA")).toBe("260 Ocean Parkway, Brooklyn");
    expect(prettyAddress("350 WEST 42 STREET, New York, NY 10036")).toBe("350 West 42 Street, New York");
    expect(prettyAddress("12-34 31ST AVENUE, Queens, NY, USA")).toBe("12-34 31st Avenue, Queens");
  });

  it("parses date-only strings at local noon so they never slip a day", () => {
    const d = parseDay("2026-11-25");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 10, 25]);
  });

  it("picks the plural form", () => {
    expect(plural(t, "en", "x", 1)).toBe("1 complaint");
    expect(plural(t, "en", "x", 3)).toBe("3 complaints");
  });

  it("sentence-cases the city's all-caps wording only", () => {
    expect(sentenceCase("WATER LEAK (slow leak, at wall or ceiling)")).toBe("Water leak (slow leak, at wall or ceiling)");
    expect(sentenceCase("No heat in apartment")).toBe("No heat in apartment");
  });

  it("rebuilds HPD violations from class and status, including old text-only records", () => {
    expect(eventText(t, { date: "2026-11-13", source: "hpd", category: "mold_leak", text: "x", violationClass: "C", status: "open" }).main).toBe("Mold and leaks violation (Class C, open)");
    expect(eventText(t, { date: "2026-11-13", source: "hpd", category: "other", text: "Other violation (Class B, closed)" }).main).toBe("Other violation (Class B, closed)");
  });
});
