import express from "express";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it, vi } from "vitest";
import { sampleIssue } from "../testing.ts";
import { createStore, memoryBackend } from "../store.ts";
import { createEscalateRouter } from "../../routes/escalate.ts";
import { replay311, recording } from "./run311.ts";

afterEach(() => vi.restoreAllMocks());

it("run never targets the Submit control and replays in recorded order and time", async () => {
  const wait = vi.fn(async (_ms: number) => {});
  const progress = vi.fn(async (_step: string) => {});
  await replay311(progress, wait);
  expect(recording.steps.map(s => s.action)).toEqual([
    "open", "problem", "location", "address", "apartment", "contact", "review",
  ]);
  expect(progress.mock.calls.flat()).toEqual(recording.steps.map(s => s.action));
  expect(wait.mock.calls.flat().reduce((a, b) => a + b, 0)).toBe(recording.steps.at(-1)!.atMs);
});

async function harness() {
  const store = createStore(memoryBackend());
  await store.putIssue(sampleIssue());
  const app = express();
  app.use(express.json());
  const publish = vi.fn();
  app.use("/api", createEscalateRouter(async () => store, publish));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const path = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/issues/issue-1/escalate';
  return { store, publish, path, post: (body: unknown, query = "") => fetch(path + query, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }), close: () => server.close() };
}

it("escalate without consent returns 400 and role links cannot start a run", async () => {
  const h = await harness();
  try {
    for (const consent of [undefined, false, "true", 1]) {
      expect((await h.post({ consent })).status).toBe(400);
    }
    expect((await h.post({ consent: true }, "?t=land-issue-1")).status).toBe(403);
    expect(h.publish).not.toHaveBeenCalled();
  } finally { h.close(); }
});
