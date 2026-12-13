import express from "express";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, it, vi } from "vitest";
import { router as pros } from "./pros.ts";
import { licensedPros } from "../lib/nyc/dobLicenses.ts";

vi.mock("../lib/nyc/dobLicenses.ts", () => ({ licensedPros: vi.fn() }));

it("remembers a found list so the landlord screen does not wait on DOB twice", async () => {
  const server = createServer(express().use("/api", pros));
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api";
    const list = [{ name: "Test Plumbing", license: "123", status: "ACTIVE" as const, verifyUrl: "https://example.test" }];
    vi.mocked(licensedPros).mockResolvedValue(list);
    for (let i = 0; i < 2; i++) {
      const response = await fetch(base + "/pros?trade=plumber&zip=11218");
      expect(await response.json()).toEqual(list);
    }
    expect(licensedPros).toHaveBeenCalledTimes(1);
    // An empty answer is not remembered: the next request asks DOB again.
    vi.mocked(licensedPros).mockResolvedValue([]);
    await fetch(base + "/pros?trade=plumber&zip=10001");
    await fetch(base + "/pros?trade=plumber&zip=10001");
    expect(licensedPros).toHaveBeenCalledTimes(3);
  } finally {
    server.close();
  }
});
