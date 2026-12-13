import { beforeEach, describe, expect, it } from "vitest";
import { fixedOnTime, rememberRepair, savedRepairs, stageOf } from "./myRepairs.ts";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  } as Storage;
});

describe("landlord repair list", () => {
  it("keeps the newest first without duplicates", () => {
    rememberRepair("a", "ta", new Date(1));
    rememberRepair("b", "tb", new Date(2));
    rememberRepair("a", "ta", new Date(3));
    expect(savedRepairs().map((r) => r.id)).toEqual(["a", "b"]);
  });
  it("survives broken storage", () => {
    store.set("lemonaid.landlord.repairs", "{not json");
    expect(savedRepairs()).toEqual([]);
  });
  it("names the stage in landlord words", () => {
    expect(stageOf("open")).toBe("new");
    expect(stageOf("claimed", "2026-12-13")).toBe("progress");
    expect(stageOf("fixed_pending", "x")).toBe("wait");
    expect(stageOf("confirmed", "x")).toBe("done");
  });
});

describe("fixed on time", () => {
  it("compares the fix to the class target", () => {
    expect(fixedOnTime("2026-12-01T00:00:00Z", "2026-12-06T00:00:00Z", "B")).toBe(true);
    expect(fixedOnTime("2026-12-01T00:00:00Z", "2026-12-03T00:00:00Z", "C")).toBe(false);
    expect(fixedOnTime(undefined, "2026-12-03T00:00:00Z", "C")).toBeNull();
  });
});
