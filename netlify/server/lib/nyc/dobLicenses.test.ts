import { afterEach, describe, expect, it, vi } from "vitest";
import { findLicensedPros } from "./dobLicenses.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const rows = [
  { license_type: "MASTER PLUMBER", license_number: "2426", first_name: "SAZAN", last_name: "META", business_name: "DONATO PLUMBING, INC", business_zip_code: "10036", license_status: "ACTIVE", business_phone_number: "2120000000" },
  { license_type: "MASTER PLUMBER", license_number: "7541", first_name: "DAVID", last_name: "TROODLER", business_name: "DAVID TROODLER", business_zip_code: "10036", license_status: "EXPIRED" },
  { license_type: "MASTER PLUMBER", license_number: "299", first_name: "MAURICE", last_name: "SCHNAKENBERG", business_zip_code: "10036", license_status: "DECEASED" },
  { license_type: "MASTER PLUMBER", license_number: "1180", first_name: "ANA", last_name: "RUIZ", business_zip_code: "10036", license_status: "ACTIVE" },
];

describe("findLicensedPros", () => {
  it("pros only returns ACTIVE licenses", async () => {
    const urls: URL[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      urls.push(new URL(String(input)));
      return Response.json(rows);
    });
    const pros = await findLicensedPros("plumber", "10036");
    expect(pros.map((p) => p.license)).toEqual(["2426", "1180"]);
    expect(pros.every((p) => p.status === "ACTIVE")).toBe(true);
    expect(pros[0]).toEqual({ name: "Donato Plumbing, Inc", license: "2426", status: "ACTIVE", verifyUrl: expect.stringMatching(/^https:\/\//) });
    expect(pros[1].name).toBe("Ana Ruiz");
    // Never leaks contact details from the dataset.
    expect(JSON.stringify(pros)).not.toContain("2120000000");
    // Asks the city for ACTIVE master plumbers in that ZIP.
    const where = urls[0].searchParams.get("$where")!;
    expect(urls[0].pathname).toBe("/resource/t8hj-ruu2.json");
    expect(where).toContain("license_status = 'ACTIVE'");
    expect(where).toContain("'MASTER PLUMBER'");
    expect(where).toContain("business_zip_code = '10036'");
  });

  it("falls back to the recorded fixture, still ACTIVE only, when the city is down", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(null, { status: 503 }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const pros = await findLicensedPros("plumber", "10036");
    expect(pros.length).toBeGreaterThan(0);
    expect(pros.every((p) => p.status === "ACTIVE")).toBe(true);
  });
});
