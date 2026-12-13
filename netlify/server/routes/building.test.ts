import assert from "node:assert/strict";
import { test } from "vitest";
import { buildHistory } from "../lib/nyc/building.ts";
const building = {
  bbl: "3053570005",
  bin: "3125448",
  address: "260 Ocean Parkway, Brooklyn, NY, USA",
  borough: "Brooklyn",
  lat: 40.64,
  lon: -73.97,
};
test("city counts use the NYC two-year cutoff and distinguish lead hazards and closed violations", () => {
  const history = buildHistory(building, {
    complaints: [
      { unique_key: "1", created_date: "2024-12-04", complaint_type: "HEAT/HOT WATER" },
      { unique_key: "2", created_date: "2024-12-05", complaint_type: "Heat/Hot Water" },
      { unique_key: "3", created_date: "2026-12-04", complaint_type: "HEAT/HOT WATER" },
      { unique_key: "4", created_date: "2026-12-04", complaint_type: "Paint/Plaster" },
      { unique_key: "5", created_date: "2026-12-04", complaint_type: "Unsanitary Condition", descriptor: "Pests" },
    ],
    violations: [
      { violationid: "1", novissueddate: "2020-01-01", novdescription: "Repair boiler", violationstatus: "Open" },
      { violationid: "2", inspectiondate: "2026-12-04", novdescription: "Repair boiler", violationstatus: "Close" },
      { violationid: "3", inspectiondate: "2026-12-04", novdescription: "Abate lead paint", violationstatus: "Open" },
    ],
  }, [{
    bbl: building.bbl,
    categories: ["heat_hot_water"],
    created_at: "2026-12-05T02:00:00.000Z",
  }], new Date("2026-12-05T15:00:00.000Z"));

  const categories = new Map(history.categories.map((summary) => [summary.category, summary]));
  assert.deepEqual(categories.get("heat_hot_water"), {
    category: "heat_hot_water",
    city: { complaints_2y: 2, open_violations: 1, last_date: "2026-12-04" },
    tenant_reports: { count: 1, last_date: "2026-12-04" },
  });
  assert.equal(categories.get("lead_paint")!.city.complaints_2y, 0);
  assert.equal(categories.get("lead_paint")!.city.open_violations, 1);
  assert.equal(categories.get("other")!.city.complaints_2y, 1);
  assert.equal(categories.get("pests")!.city.complaints_2y, 1);
  assert.equal(history.timeline[0].source, "tenant");
  assert.equal(history.timeline.at(-1)!.date, "2020-01-01");
});

test("a leap-day lookup includes February 28 at the two-year boundary", () => {
  const history = buildHistory(building, {
    complaints: [{
      unique_key: "1",
      created_date: "2022-02-28",
      complaint_type: "Heat/Hot Water",
    }],
    violations: [],
  }, [], new Date("2024-02-29T15:00:00.000Z"));
  assert.equal(history.categories.find(({ category }) => category === "heat_hot_water")?.city.complaints_2y, 1);
});

