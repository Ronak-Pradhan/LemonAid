import { afterEach, expect, it, vi } from "vitest";
import { askingRent, setStringBudget } from "./string.ts";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("reuses cached rental responses without spending another request", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("STRING_API_KEY", "cache-test-only");
  const source = "https://www.realtor.com/rentals/details/example-unit";
  const mock = vi.fn(async () => Response.json({ listings: [{ url: source, zip: "11217", monthlyUsd: 3500 }] }));
  vi.stubGlobal("fetch", mock);
  const a = new AbortController().signal;
  setStringBudget(a, 1);
  expect(await askingRent("11217", a)).toMatchObject({ medianUsd: 3500 });
  const b = new AbortController().signal;
  setStringBudget(b, 0);
  expect(await askingRent("11217", b)).toMatchObject({ medianUsd: 3500 });
  expect(mock).toHaveBeenCalledTimes(1);
});

it("stops outbound calls when the request budget is exhausted", async () => {
  vi.stubEnv("STRING_API_KEY", "budget-test-only");
  const mock = vi.fn(async () => Response.json({ listings: [] }));
  vi.stubGlobal("fetch", mock);
  const signal = new AbortController().signal;
  setStringBudget(signal, 1);
  await askingRent("11217", signal);
  await expect(askingRent("11218", signal)).rejects.toThrow("budget");
  expect(mock).toHaveBeenCalledTimes(1);
});

it("backs off after a 402 instead of retrying other sources", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("STRING_API_KEY", "cooldown-test-only");
  const mock = vi.fn(async () => new Response("Payment required", { status: 402 }));
  vi.stubGlobal("fetch", mock);
  const signal = new AbortController().signal;
  setStringBudget(signal, 5);
  await expect(askingRent("11217", signal)).rejects.toThrow("402");
  await expect(askingRent("11218", signal)).rejects.toThrow("cooldown");
  expect(mock).toHaveBeenCalledTimes(1);
});
