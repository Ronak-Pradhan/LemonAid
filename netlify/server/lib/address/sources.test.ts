import { describe, expect, it } from "vitest";
import { distanceM, parseListing, parseQuotes, parseRent, parseTinEye, siteOf } from "./sources.ts";

describe("String result parsers", () => {
  it("parseRent takes the median of rents quoted for that ZIP only", () => {
    const rent = parseRent(
      [
        { title: "Average rent in 10036", url: "https://a.example/10036", snippet: "The median asking rent in 10036 is $4,300 a month." },
        { title: "10036 rentals", url: "https://b.example/x", snippet: "10036 rentals range from $3,100 studios to $6,200 two-bedrooms." },
        { title: "Average rent in 10451", url: "https://c.example/10451", snippet: "The median rent in 10451 is $3,395." },
      ],
      "10036",
    )!;
    expect(rent.medianUsd).toBe(4300);
    expect(rent.sampleSize).toBe(3);
    expect(rent.sources).toEqual(["https://a.example/10036", "https://b.example/x"]);
    expect(parseRent([], "10036")).toBeNull();
  });

  it("parseQuotes keeps first-person experiences and drops listing copy", () => {
    const quotes = parseQuotes([
      { title: "r/AskNYC", url: "https://www.reddit.com/r/AskNYC/1", snippet: "We lived here two years and the heat went out every January. Management took weeks to respond.Read more" },
      { title: "Condo for sale", url: "https://listing.example/1", snippet: "2-bed, 2-bath condo for sale with doorman and amenities, 1068 sq ft. Call me today!" },
      { title: "short", url: "https://x.example", snippet: "I liked it." },
    ]);
    expect(quotes).toEqual([
      { text: "We lived here two years and the heat went out every January. Management took weeks to respond.", sourceUrl: "https://www.reddit.com/r/AskNYC/1", site: "reddit.com" },
    ]);
  });

  it("siteOf uses the display URL for String redirect links", () => {
    expect(siteOf("https://request.usestring.ai/v1/search/link/abc", "https://www.renthop.com › average-rent-in")).toBe("renthop.com");
    expect(siteOf("https://www.zillow.com/x")).toBe("zillow.com");
  });

  it("parseListing finds the address, photos and lister", () => {
    const md = "# Sunny 1BR\n\n260 Ocean Parkway, Brooklyn\n\n![living room](https://img.example.com/a.jpg)\n![kitchen](https://img.example.com/b.webp?w=800)\n\nListed by: Ocean Parkway Prime Rentals LLC\n";
    expect(parseListing(md)).toEqual({
      address: "260 Ocean Parkway, Brooklyn",
      photoUrls: ["https://img.example.com/a.jpg", "https://img.example.com/b.webp?w=800"],
      listerName: "Ocean Parkway Prime Rentals LLC",
    });
    expect(parseListing("no address here")).toBeNull();
  });

  it("parseTinEye returns other pages with the photo, not TinEye or the listing site", () => {
    const md = "Found 3 results\n[a](https://tineye.com/help) [b](https://stock.example.com/photo/123) [c](https://listings.example.com/rental/1) [d](https://img.example.com/x.jpg)";
    expect(parseTinEye(md, "listings.example.com")).toEqual(["https://stock.example.com/photo/123"]);
    expect(parseTinEye("0 results", "x")).toEqual([]);
  });

  it("distanceM is about 111 km per degree of latitude", () => {
    expect(Math.round(distanceM(40, -74, 41, -74) / 1000)).toBe(111);
  });
});
