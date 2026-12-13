import { afterEach, describe, expect, it } from "vitest";
import { demoPrefill } from "./escalate.ts";

describe("311 demo prefill", () => {
  afterEach(() => { delete process.env.NYC311_DEMO; });

  it("serves only known fields, and only to this machine", () => {
    process.env.NYC311_DEMO = JSON.stringify({ firstName: "Ana", lastName: "Lopez", heatTime: "All the time", token: "x" });
    expect(demoPrefill("localhost")).toEqual({ firstName: "Ana", lastName: "Lopez", heatTime: "All the time" });
    expect(demoPrefill("127.0.0.1")).toBeDefined();
    expect(demoPrefill("172.31.50.134")).toBeUndefined();
    expect(demoPrefill("lemonaid-nyc.netlify.app")).toBeUndefined();
  });

  it("is off without the setting or with bad JSON", () => {
    expect(demoPrefill("localhost")).toBeUndefined();
    process.env.NYC311_DEMO = "{not json";
    expect(demoPrefill("localhost")).toBeUndefined();
  });
});
