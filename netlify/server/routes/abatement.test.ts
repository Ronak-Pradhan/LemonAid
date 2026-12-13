import { afterEach, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { AbatementEstimate, ApiError } from "../../../shared/contract.ts";
import { router } from "./abatement.ts";

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

function listen(): Promise<string> {
  const app = express();
  app.use("/api", router);
  return new Promise((resolve) => {
    server = app.listen(0, () => resolve(`http://localhost:${(server!.address() as AddressInfo).port}`));
  });
}

describe("GET /api/abatement", () => {
  it("returns an estimate", async () => {
    const base = await listen();
    const from = new Date(Date.now() - 21 * 86_400_000).toISOString();
    const res = await fetch(`${base}/api/abatement?category=heat_hot_water&rent=2400&from=${encodeURIComponent(from)}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as AbatementEstimate;
    expect(body.days).toBe(21);
    expect(body.lowUsd).toBe(248);
    expect(body.highUsd).toBe(414);
  });

  it("stops counting at `to` (a fix waiting for the resident) and never counts past now", async () => {
    const base = await listen();
    const from = new Date(Date.now() - 21 * 86_400_000).toISOString();
    const to = new Date(Date.now() - 14 * 86_400_000).toISOString();
    const q = `${base}/api/abatement?category=heat_hot_water&rent=2400&from=${encodeURIComponent(from)}`;
    const paused = (await (await fetch(`${q}&to=${encodeURIComponent(to)}`)).json()) as AbatementEstimate;
    expect(paused.days).toBe(7);
    const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const capped = (await (await fetch(`${q}&to=${encodeURIComponent(future)}`)).json()) as AbatementEstimate;
    expect(capped.days).toBe(21);
    expect((await fetch(`${q}&to=later`)).status).toBe(400);
  });

  it("route returns 400 for a missing rent", async () => {
    const base = await listen();
    const res = await fetch(`${base}/api/abatement?category=pests&from=2026-12-01`);
    expect(res.status).toBe(400);
    const body = (await res.json()) as ApiError;
    expect(body.error).toMatch(/rent/i);
  });

  it("returns 400 for an unknown category or a bad date", async () => {
    const base = await listen();
    const a = await fetch(`${base}/api/abatement?category=ghosts&rent=2400&from=2026-12-01`);
    expect(a.status).toBe(400);
    const b = await fetch(`${base}/api/abatement?category=pests&rent=2400&from=someday`);
    expect(b.status).toBe(400);
  });
});
