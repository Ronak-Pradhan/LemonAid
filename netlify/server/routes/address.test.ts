import express from "express";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, it, vi } from "vitest";
import { router as address } from "./address.ts";
import { router as pros } from "./pros.ts";
import { licensedPros } from "../lib/nyc/dobLicenses.ts";

vi.mock("../lib/nyc/dobLicenses.ts", () => ({ licensedPros: vi.fn() }));

it("serves both T12 routers under /api and rejects invalid query parameters", async () => {
  const server = createServer(express().use("/api", address, pros));
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api";
    for (const route of ["/address", "/address?q=hello", "/pros?trade=plumber", "/pros?trade=plumber&zip=ABC"]) {
      expect((await fetch(base + route)).status).toBe(400);
    }
    vi.mocked(licensedPros).mockResolvedValueOnce([]);
    const response = await fetch(base + "/pros?trade=plumber&zip=10458");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
    vi.mocked(licensedPros).mockRejectedValueOnce(new Error("DOB unavailable"));
    expect((await fetch(base + "/pros?trade=plumber&zip=10458")).status).toBe(503);
  } finally {
    server.close();
  }
});
