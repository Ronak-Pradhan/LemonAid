import { afterEach, describe, expect, it, vi } from "vitest";
import { displayName, licenseType, licensedPros, verifyUrl } from "./dobLicenses.ts";

afterEach(() => vi.unstubAllGlobals());

it("only returns ACTIVE licenses for the requested trade and ZIP", async () => {
  const valid = { license_type: "MASTER PLUMBER", license_status: "ACTIVE", business_zip_code: "10458", license_number: "123", business_name: "TEST PLUMBING" };
  const fetcher = vi.fn(async (_url: string) => Response.json([valid, { ...valid, license_status: "EXPIRED" },
    { ...valid, license_type: "WELDER" }, { ...valid, business_zip_code: "10001" }]));
  vi.stubGlobal("fetch", fetcher);
  const result = await licensedPros("plumber", "10458");
  const query = new URL(fetcher.mock.calls[0][0]).searchParams;
  expect(query.get("license_status")).toBe("ACTIVE");
  expect(query.get("business_zip_code")).toBe("10458");
  expect(result).toEqual([{ name: "Test Plumbing", license: "123", status: "ACTIVE", verifyUrl: expect.stringContaining("licno=000123") }]);
});

it("maps the 'general' trade the landlord screen sends to general contractors", () => {
  expect(licenseType("general")).toBe("GENERAL CONTRACTOR");
});

describe("displayName", () => {
  it("title-cases the all-caps DOB names without rewriting them", () => {
    expect(displayName("A-LINE PLBG AND HTG INC")).toBe("A-Line Plbg and Htg Inc");
    expect(displayName("ALLCOUNTY PLBG & HTG CORP")).toBe("Allcounty Plbg & Htg Corp");
    expect(displayName("HENRY TRAKTMAN LIC. PLBR")).toBe("Henry Traktman Lic. Plbr");
  });

  it("keeps entity suffixes, initials and roman numerals readable", () => {
    expect(displayName("NESS MECHANICAL P & H INC")).toBe("Ness Mechanical P & H Inc");
    expect(displayName("J.R. HEATING OF NYC LLC")).toBe("J.R. Heating of NYC LLC");
    expect(displayName("O'BRIEN & SONS II")).toBe("O'Brien & Sons II");
    expect(displayName("THE BEST PLUMBING CO")).toBe("The Best Plumbing Co");
  });

  it("collapses stray spaces", () => {
    expect(displayName("  ACME   HVAC  CORP ")).toBe("Acme HVAC Corp");
  });
});

describe("verifyUrl", () => {
  it("opens the DOB license page for that number, not raw data", () => {
    const url = new URL(verifyUrl("MASTER PLUMBER", "2033"));
    expect(url.origin).toBe("https://a810-bisweb.nyc.gov");
    expect(url.pathname).toBe("/bisweb/LicenseQueryServlet");
    expect(url.searchParams.get("licensetype")).toBe("P");
    expect(url.searchParams.get("licno")).toBe("002033");
  });

  it("uses the DOB code for each trade", () => {
    expect(new URL(verifyUrl("ELECTRICAL CONTRACTOR", "13075")).searchParams.get("licensetype")).toBe("A");
    expect(new URL(verifyUrl("GENERAL CONTRACTOR", "623047")).searchParams.get("licensetype")).toBe("G");
  });

  it("falls back to the DOB licensee search for types it has no code for", () => {
    expect(verifyUrl("SOMETHING NEW", "1")).toBe("https://a810-bisweb.nyc.gov/bisweb/LicenseTypeServlet?vlfirst=N");
  });
});
