import { describe, expect, it } from "vitest";
import {
  validMonthlyRent,
  validStreetAddress,
  individualRental,
  safePath,
  relevantDiscussion,
} from "./quality.ts";

describe("String search quality", () => {
  it("rejects fees and invalid rental amounts", () => {
    for (const value of [29, 0, -1, NaN, Infinity, "3950"]) {
      expect(validMonthlyRent(value)).toBe(false);
    }
    expect(validMonthlyRent(3950)).toBe(true);
  });

  it("rejects ZIP-only addresses", () => {
    expect(validStreetAddress("11218 brooklyn ny")).toBe(false);
    expect(validStreetAddress("11217 ny")).toBe(false);
    expect(validStreetAddress("300 Ashland Place #25C")).toBe(true);
    expect(validStreetAddress("260 Ocean Parkway")).toBe(true);
  });

  it("rejects neighborhood and search pages", () => {
    expect(individualRental(
      new URL("https://redfin.com/zipcode/11217/cheap-apartments-for-rent"),
      "redfin.com",
    )).toBe(false);
    expect(individualRental(
      new URL("https://apartments.com/brooklyn-ny-11218/3"),
      "apartments.com",
    )).toBe(false);
  });

  it("accepts supported individual rental page paths", () => {
    expect(individualRental(
      new URL("https://streeteasy.com/rental/1234567"),
      "streeteasy.com",
    )).toBe(true);
    expect(individualRental(
      new URL("https://zillow.com/homedetails/example/123456_zpid/"),
      "zillow.com",
    )).toBe(true);
  });

  it("retains exact building reviews but rejects closed listings", () => {
    expect(relevantDiscussion(
      "openigloo.com",
      "300 Ashland Place",
      "13 reviews, 4.6 average rating",
      "/nyc buildings/brooklyn/fort greene/300 ashland place",
    )).toBe(true);
    expect(relevantDiscussion(
      "openigloo.com",
      "Studio apartment for rent",
      "This apartment is no longer available",
      "/nyc listings/brooklyn/300 ashland place",
    )).toBe(false);
  });

  it("rejects unrelated events while retaining housing discussion", () => {
    expect(relevantDiscussion(
      "facebook.com",
      "Soul in the Horn Block Party",
      "Fun event at 300 Ashland Place",
      "/videos/123",
    )).toBe(false);
    expect(relevantDiscussion(
      "reddit.com",
      "Any insight into 300 Ashland Place",
      "Great transit and one of the better high rises",
      "/r/brooklyn/comments/example",
    )).toBe(true);
  });

  it("handles malformed encoded URLs without crashing", () => {
    expect(safePath(new URL("https://example.com/%ZZ"))).toBe("/%ZZ");
  });
});
