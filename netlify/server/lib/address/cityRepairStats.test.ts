import { expect, it } from "vitest";
import { calculateCityRepairStats } from "./cityRepairStats.ts";

const now = new Date("2026-12-13T12:00:00Z");

it("calculates median complaint closure duration", () => {
  const result = calculateCityRepairStats([
    { unique_key: "1", created_date: "2026-11-01", closed_date: "2026-11-03", status: "Closed" },
    { unique_key: "2", created_date: "2026-11-01", closed_date: "2026-11-11", status: "Closed" }
  ], [], now);

  expect(result.complaints).toEqual({
    medianDays: 6, sampleSize: 2
  });
});

it("does not invent durations for missing or invalid dates", () => {
  const result = calculateCityRepairStats([
    { unique_key: "1", created_date: "2026-11-01", status: "Open" },
    { unique_key: "2", created_date: "2026-11-10", closed_date: "2026-11-01", status: "Closed" }
  ], [], now);

  expect(result.complaints).toBeNull();
});

it("calculates HPD duration separately from complaint closure", () => {
  const result = calculateCityRepairStats([], [
    { violationid: "1", novissueddate: "2026-10-01", currentstatusdate: "2026-10-15", violationstatus: "Close" },
    { violationid: "2", violationstatus: "Open" }
  ], now);

  expect(result.violations).toEqual({
    medianDays: 14, sampleSize: 1
  });
  expect(result.openViolations).toBe(1);
  expect(result.closedViolations).toBe(1);
});

it("returns unavailable rather than simulated values for empty records", () => {
  const result = calculateCityRepairStats([], [], now);
  expect(result.complaints).toBeNull();
  expect(result.violations).toBeNull();
});

it("excludes records outside the reporting period", () => {
  const result = calculateCityRepairStats([
    { unique_key: "1", created_date: "2020-01-01", closed_date: "2020-01-03", status: "Closed" }
  ], [], now);

  expect(result.complaints).toBeNull();
});
