import { describe, expect, it } from "vitest";
import { kindOf, summarize } from "./nearby.ts";

describe("explore nearby", () => {
  it("labels buildings by how many violations stay open", () => {
    expect(kindOf(20, 1)).toBe("good");
    expect(kindOf(2, 0)).toBe("mixed"); // too few to call
    expect(kindOf(25, 15)).toBe("bad");
    expect(kindOf(12, 4)).toBe("mixed");
  });
  it("merges open counts, drops far or broken rows, good ones first", () => {
    const all = [
      { bbl: "1", housenumber: "10", streetname: "OCEAN PARKWAY", boro: "BROOKLYN", zip: "11218", latitude: "40.6400", longitude: "-73.9720", n: "20" },
      { bbl: "2", housenumber: "12", streetname: "OCEAN PARKWAY", boro: "BROOKLYN", zip: "11218", latitude: "40.6401", longitude: "-73.9721", n: "30" },
      { bbl: "3", latitude: "41.0", longitude: "-73.9", n: "5" },
      { bbl: "4", latitude: "x", longitude: "-73.97", n: "5" },
    ];
    const open = [{ bbl: "2", n: "20" }];
    const out = summarize(all, open, 40.64, -73.972);
    expect(out.map((b) => [b.bbl, b.kind, b.open])).toEqual([["1", "good", 0], ["2", "bad", 20]]);
    expect(out[0].address).toBe("10 Ocean Parkway, Brooklyn, 11218");
  });
});
