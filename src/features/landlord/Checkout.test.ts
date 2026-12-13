import { describe, expect, it } from "vitest";
import { estimateFor, slotsFrom } from "./Checkout.tsx";

describe("checkout helpers", () => {
  it("offers today's afternoon only in the morning", () => {
    expect(slotsFrom(new Date(2026, 11, 13, 9)).map((s) => s.id)).toEqual(["d0-14", "d1-9", "d1-13"]);
    expect(slotsFrom(new Date(2026, 11, 13, 15)).map((s) => s.id)).toEqual(["d1-9", "d1-13", "d2-10"]);
  });
  it("estimates by trade and falls back to general", () => {
    expect(estimateFor("plumber")).toBe(185);
    expect(estimateFor("roofer")).toBe(160);
  });
});
