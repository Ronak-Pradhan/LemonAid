import { afterEach, expect, it, vi } from "vitest";
import { licensedPros } from "./dobLicenses.ts";

afterEach(() => vi.unstubAllGlobals());

it("only returns ACTIVE licenses for the requested trade and ZIP", async () => {
  const valid = { license_type: "MASTER PLUMBER", license_status: "ACTIVE", business_zip_code: "10458", license_number: "123", business_name: "Test Plumbing" };
  const fetcher = vi.fn(async (_url: string) => Response.json([valid, { ...valid, license_status: "EXPIRED" },
    { ...valid, license_type: "WELDER" }, { ...valid, business_zip_code: "10001" }]));
  vi.stubGlobal("fetch", fetcher);
  const result = await licensedPros("plumber", "10458");
  const query = new URL(fetcher.mock.calls[0][0]).searchParams;
  expect(query.get("license_status")).toBe("ACTIVE");
  expect(query.get("business_zip_code")).toBe("10458");
  expect(result).toEqual([{ name: valid.business_name, license: "123", status: "ACTIVE", verifyUrl: expect.stringContaining("123") }]);
});
