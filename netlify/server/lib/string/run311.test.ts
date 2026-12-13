import express from "express";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it, vi } from "vitest";
import { sampleIssue } from "../testing.ts";
import { createStore, memoryBackend } from "../store.ts";
import { createEscalateRouter } from "../../routes/escalate.ts";
import { openLive311, replay311, recording, stepText } from "./run311.ts";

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

it("live run never targets the Submit control: it only fills the four fields and watches for Review", async () => {
  const calls: { url: string; method: string; body: { url?: string; script?: string } }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ url, method, body });
    const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });
    if (method === "DELETE") return new Response(null, { status: 204 });
    if (url.endsWith("/v1/sessions")) return json({ id: "s1", webDriverUrl: "https://iad.browser.usestring.ai/wd/s1" });
    if (url.endsWith("/wd/s1/session")) return json({ value: { sessionId: "w1" } });
    if (url.endsWith("/links")) return json({ url: "https://iad.browser.usestring.ai/view/s1" });
    // The tenant pressed "Continue to Review" in the live view.
    if (url.endsWith("/execute/sync")) return json({ value: body.script?.includes("#review") ? true : null });
    return json({});
  });

  const live = await openLive311(sampleIssue({ category: "plumbing", address: "1 Demo St", unit: "2A" }), "live-test");
  const steps: string[] = [];
  await live.run(async (step) => void steps.push(step));

  expect(steps).toEqual(["open", "problem", "location", "address", "apartment", "contact", "review"]);
  expect(live.liveViewUrl).toBe("https://iad.browser.usestring.ai/view/s1");
  // The browser only ever loads the local practice document, never the city's portal.
  const navigations = calls.filter((c) => c.url.endsWith("/url")).map((c) => c.body.url ?? "");
  expect(navigations).toHaveLength(1);
  expect(navigations[0].startsWith("data:text/html")).toBe(true);
  // Every script it runs sets one of the four fields, reveals the contact step, or reads whether Review is showing.
  const scripts = calls.filter((c) => c.url.endsWith("/execute/sync")).map((c) => c.body.script ?? "");
  expect(scripts.length).toBeGreaterThan(5);
  for (const script of scripts) {
    expect(script).not.toMatch(/click|submit|#next|dispatchEvent|requestSubmit|\.form\b/i);
  }
  // No WebDriver element clicks or key presses either.
  expect(calls.some((c) => /\/element\b|\/click\b|\/actions\b/.test(c.url))).toBe(false);
}, 10_000);

it("steps arrive as string.step events on the issue and the run stops at review", async () => {
  vi.stubEnv("MOCK_STRING", "1");
  const h = await harness();
  try {
    const res = await h.post({ consent: true });
    expect(res.status).toBe(200);
    const { runId, liveViewUrl } = (await res.json()) as { runId: string; liveViewUrl: string };
    expect(runId).toMatch(/^replay-/);
    expect(liveViewUrl).toBe("/api/issues/issue-1/escalate/replay/" + runId);

    const until = Date.now() + 12_000;
    while (!(await h.store.getIssue("issue-1"))?.escalation?.stoppedAt && Date.now() < until) {
      await new Promise((r) => setTimeout(r, 100));
    }
    const issue = (await h.store.getIssue("issue-1"))!;
    expect(issue.escalation).toEqual({ runId, stoppedAt: "review" });
    expect(issue.status).toBe("escalated");
    const steps = issue.events.filter((e) => e.kind === "string.step").map((e) => e.text);
    expect(steps).toEqual(recording.steps.map((s) => stepText[s.action as keyof typeof stepText]));
    // Every event reached the open screens.
    expect(h.publish).toHaveBeenCalledTimes(recording.steps.length + 1);

    const status = await (await fetch(h.path)).json();
    expect(status.session).toMatchObject({ runId, stoppedAt: "review", mode: "replay", interrupted: false });
  } finally {
    h.close();
    vi.unstubAllEnvs();
  }
}, 20_000);


it("rejects invalid confirmed complaint details before starting String", async () => {
  const h = await harness();
  try {
    for (const details of [
      { address: "", unit: "2A", category: "plumbing" },
      { address: "123 Demo St", unit: 42, category: "plumbing" },
      { address: "123 Demo St", unit: "2A", category: "invalid" },
    ]) {
      const response = await h.post({ consent: true, details });
      expect(response.status).toBe(400);
    }

    expect(h.publish).not.toHaveBeenCalled();
  } finally {
    h.close();
  }
});
