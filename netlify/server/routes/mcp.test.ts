import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { AnalyzeResponse, PrecheckResult, RepairIssue } from "../../../shared/contract.ts";
import { createIssueService } from "../lib/issuesService.ts";
import { classifyByKeywords } from "../lib/mcp/classify.ts";
import { fetchPhoto, isPrivateAddress } from "../lib/mcp/fetchPhoto.ts";
import { createStore, memoryBackend } from "../lib/store.ts";
import { createMcpRouter } from "./mcp.ts";

const PASS: PrecheckResult = { sameSpot: true, problemGone: true, reused: false, fresh: true, pass: true, reasons: ["Same spot."] };
const PHOTO_ANALYSIS: AnalyzeResponse = {
  issues: [{ category: "mold_leak", label: "Leak under the sink", severity: "high", evidence: "Water pooling", confidence: 0.9, label_en: "Leak under the sink", evidence_en: "Water pooling" }],
  summary: "A leak.",
};

let server: Server | undefined;
let client: Client | undefined;
afterEach(async () => {
  await client?.close().catch(() => {});
  client = undefined;
  await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
  server = undefined;
});

async function start(opts: { rate?: { max: number; windowMs: number } } = {}) {
  const store = createStore(memoryBackend());
  const service = createIssueService({
    getStore: async () => store,
    hub: { publish: vi.fn() },
    coldNightSince: async () => true,
    precheck: async () => PASS,
  });
  const classify = vi.fn(async (problem: string, _lang: string, category?: RepairIssue["category"]) => ({
    detected: [classifyByKeywords(problem, category)],
    estimated: false,
  }));
  const analyze = vi.fn(async () => PHOTO_ANALYSIS);
  const download = vi.fn(async () => ({ bytes: new Uint8Array([0xff, 0xd8, 0xff, 1, 2]), contentType: "image/jpeg" }));
  const app = express();
  app.use("/mcp", createMcpRouter({ service, getStore: async () => store, classify, analyze, fetchPhoto: download, rate: opts.rate }));
  server = app.listen(0);
  await new Promise((r) => server!.once("listening", r));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}/mcp`;
  return { url, store, service, classify, analyze, download };
}

async function connect(url: string) {
  client = new Client({ name: "lemonaid-test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  return client;
}

type Out = Record<string, unknown> & { issueId: string; status: string; next_step: string };
async function call(c: Client, name: string, args: Record<string, unknown>) {
  const res = await c.callTool({ name, arguments: args });
  const text = (res.content as { type: string; text: string }[])[0]?.text ?? "";
  return { res, text, out: res.structuredContent as Out };
}

describe("MCP server (Bilt P6)", () => {
  it("lists the five resident tools with input schemas", async () => {
    const { url } = await start();
    const c = await connect(url);
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["confirm_fix", "file_repair", "get_proof_package", "get_repair_status", "send_repair_notice"]);
    const file = tools.find((t) => t.name === "file_repair")!;
    expect(Object.keys(file.inputSchema.properties ?? {})).toEqual(["address", "unit", "problem", "category", "lang", "photo_url"]);
    expect(file.inputSchema.required).toEqual(["address", "unit", "problem"]);
  });

  it("files from text, sends the notice, reads status, confirms, and returns the proof: never a link token", async () => {
    const { url, store, classify } = await start();
    const c = await connect(url);

    const filed = await call(c, "file_repair", { address: "123 Demo St, Brooklyn, NY 11201", unit: "4B", problem: "The kitchen sink is leaking under the cabinet", lang: "es" });
    expect(filed.res.isError).toBeFalsy();
    expect(classify).toHaveBeenCalledWith("The kitchen sink is leaking under the cabinet", "es", undefined);
    const id = filed.out.issueId;
    expect(filed.out).toMatchObject({ status: "open", category: "mold_leak", classified_from: "text", has_photo_of_problem: false, filed_by: "an AI agent (MCP)" });
    expect(filed.out.tenantUrl).toMatch(new RegExp(`^http://127\\.0\\.0\\.1:\\d+/issue/${id}$`));

    const saved = (await store.getIssue(id))!;
    expect(saved.lang).toBe("es");
    expect(saved.beforePhotoUrl).toBe("");
    expect(saved.landlordLinkPending).toBe(true);
    expect(saved.events[0]).toMatchObject({ kind: "created", params: { via: "mcp" } });
    const secrets = [saved.landlordToken, saved.proToken];

    const notice = await call(c, "send_repair_notice", { issueId: id });
    expect(notice.res.isError).toBeFalsy();
    expect(notice.out.clock).toMatchObject({ hpd_class: expect.any(String) });
    expect((notice.out.clock as { notice_sent_at: string }).notice_sent_at).toMatch(/ET$/);
    const again = await call(c, "send_repair_notice", { issueId: id });
    expect(again.out.clock).toEqual(notice.out.clock);
    expect((await store.getIssue(id))!.events.filter((e) => e.kind === "notice.sent")).toHaveLength(1);
    expect((await store.getIssue(id))!.events.at(-1)).toMatchObject({ kind: "notice.sent", params: { via: "mcp" } });

    const status = await call(c, "get_repair_status", { issueId: id });
    expect(status.out).toMatchObject({ status: "open", resident_can: ["get_repair_status", "get_proof_package"], latest_precheck: null });
    expect(status.out.next_step).toContain("landlord");

    // Confirming before any fix is refused with the screen's own rule.
    const early = await call(c, "confirm_fix", { issueId: id, still_broken: false });
    expect(early.res.isError).toBe(true);
    expect(early.text).toBe("There is no repair waiting for your answer right now.");

    // The landlord fixes it (outside MCP), then the resident confirms through the agent.
    const fixedAt = new Date().toISOString();
    await store.putIssue({
      ...(await store.getIssue(id))!,
      beforePhotoUrl: "/api/photos/b",
      status: "fixed_pending",
      claimedAt: fixedAt,
      attempts: [{ n: 1, startedAt: fixedAt, fixedAt, precheck: PASS, afterPhotoUrl: "/api/photos/a" }],
    });
    const pending = await call(c, "get_repair_status", { issueId: id });
    expect(pending.out).toMatchObject({ status: "fixed_pending", latest_precheck: { attempt: 1, pass: true } });
    expect(pending.out.resident_can).toContain("confirm_fix");
    expect(pending.out.next_step).toContain("confirm_fix");

    const confirmed = await call(c, "confirm_fix", { issueId: id, still_broken: false });
    expect(confirmed.out.status).toBe("confirmed");
    expect((await store.getIssue(id))!.events.at(-1)).toMatchObject({ kind: "attempt.confirmed", params: { via: "mcp" } });

    const proof = await call(c, "get_proof_package", { issueId: id });
    expect(proof.out).toMatchObject({ id, title: "LemonAid repair proof", status: "confirmed" });
    expect((proof.out as unknown as { attempts: { afterPhotoUrl: string }[] }).attempts[0].afterPhotoUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/api\/photos\/a$/);
    expect((proof.out as unknown as { timeline: { actor: string }[] }).timeline[0].actor).toBe("Resident, through an AI agent (MCP)");

    for (const r of [filed, notice, again, status, early, pending, confirmed, proof]) {
      for (const s of secrets) expect(r.text).not.toContain(s);
      expect(r.text).not.toMatch(/landlordToken|proToken|[?&]t=/);
    }
  });

  it("disputes with still_broken: true, opening the next attempt", async () => {
    const { url, store, service } = await start();
    const c = await connect(url);
    const { issue } = await service.createRecord({ address: "1 Main St, Bronx, NY 10451", unit: "2", lang: "en", detected: [], beforePhotoUrl: "/api/photos/b" });
    const at = new Date().toISOString();
    await store.putIssue({ ...(await store.getIssue(issue.id))!, status: "fixed_pending", attempts: [{ n: 1, startedAt: at, fixedAt: at, precheck: PASS }] });
    const r = await call(c, "confirm_fix", { issueId: issue.id, still_broken: true });
    expect(r.out.status).toBe("claimed");
    expect(r.out.attempts).toHaveLength(2);
    expect((await store.getIssue(issue.id))!.events.at(-1)).toMatchObject({ kind: "attempt.still_leaking", params: { via: "mcp" } });
  });

  it("runs the photo analysis when a photo_url is given, and honors a given category", async () => {
    const { url, store, analyze, download, classify } = await start();
    const c = await connect(url);
    const r = await call(c, "file_repair", { address: "9 Elm St, Queens, NY 11101", unit: "3C", problem: "leak", photo_url: "https://example.com/leak.jpg" });
    expect(download).toHaveBeenCalledWith("https://example.com/leak.jpg");
    expect(analyze).toHaveBeenCalledOnce();
    expect(classify).not.toHaveBeenCalled();
    expect(r.out).toMatchObject({ category: "mold_leak", classified_from: "photo", has_photo_of_problem: true });
    const saved = (await store.getIssue(r.out.issueId))!;
    expect(saved.beforePhotoUrl).toMatch(/^\/api\/photos\//);
    expect(saved.landlordLinkPending).toBe(true);

    const cat = await call(c, "file_repair", { address: "9 Elm St, Queens, NY 11101", unit: "3C", problem: "the door lock is broken", category: "safety_structural" });
    expect(cat.out.category).toBe("safety_structural");
  });

  it("rejects bad input and unknown ids as tool errors", async () => {
    const { url } = await start();
    const c = await connect(url);
    const bad = await c.callTool({ name: "file_repair", arguments: { address: "x", unit: "", problem: "" } });
    expect(bad.isError).toBe(true);
    const lang = await c.callTool({ name: "file_repair", arguments: { address: "123 Demo St", unit: "1", problem: "leak", lang: "fr" } });
    expect(lang.isError).toBe(true);
    const missing = await call(c, "get_repair_status", { issueId: "doesNotExist1" });
    expect(missing.res.isError).toBe(true);
    expect(missing.text).toBe("We couldn't find this repair. Check the link.");
  });

  it("caps the body size and rate-limits per IP", async () => {
    const { url } = await start({ rate: { max: 2, windowMs: 60_000 } });
    const big = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { pad: "x".repeat(70_000) } }),
    });
    expect(big.status).toBe(413);
    expect((await fetch(url)).status).toBe(405);
    const limited = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
  });
});

describe("fetchPhoto (photo_url safety)", () => {
  it("refuses non-https, credentials and private addresses", async () => {
    await expect(fetchPhoto("http://example.com/a.jpg")).rejects.toMatchObject({ status: 400 });
    await expect(fetchPhoto("https://user:pw@example.com/a.jpg")).rejects.toMatchObject({ status: 400 });
    await expect(fetchPhoto("https://127.0.0.1/a.jpg")).rejects.toMatchObject({ status: 400 });
    await expect(fetchPhoto("https://internal.test/a.jpg", { resolve: async () => ["10.0.0.5"] })).rejects.toMatchObject({ status: 400 });
    for (const ip of ["169.254.169.254", "192.168.1.1", "172.16.0.1", "100.64.0.1", "::1", "fd00::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    expect(isPrivateAddress("93.184.216.34")).toBe(false);
  });

  it("accepts a public image and refuses other content types", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const ok = await fetchPhoto("https://photos.example/a.png", {
      resolve: async () => ["93.184.216.34"],
      fetch: async () => new Response(png, { headers: { "content-type": "image/png" } }),
    });
    expect(ok).toEqual({ bytes: png, contentType: "image/png" });
    await expect(
      fetchPhoto("https://photos.example/a.html", {
        resolve: async () => ["93.184.216.34"],
        fetch: async () => new Response("<html>", { headers: { "content-type": "text/html" } }),
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("classifyByKeywords (no AI)", () => {
  it("maps common words to a category and keeps the resident's words", () => {
    expect(classifyByKeywords("No heat since Monday").category).toBe("heat_hot_water");
    expect(classifyByKeywords("roaches in the kitchen").category).toBe("pests");
    expect(classifyByKeywords("something odd").category).toBe("other");
    expect(classifyByKeywords("anything", "electrical").category).toBe("electrical");
    expect(classifyByKeywords("The sink leaks").evidence_en).toBe("Resident reports: The sink leaks");
  });
});

describe("via tagging", () => {
  it("labels only the resident's own events, not the system's response", async () => {
    const { tagVia } = await import("../lib/issuesService.ts");
    const { sampleIssue } = await import("../lib/testing.ts");
    const issue = sampleIssue({
      events: [
        { at: "2026-12-12T15:00:00.000Z", actor: "tenant", kind: "created", text: "a" },
        { at: "2026-12-12T16:00:00.000Z", actor: "tenant", kind: "attempt.confirmed", text: "b" },
        { at: "2026-12-12T16:00:00.000Z", actor: "system", kind: "pay.released", text: "c" },
      ],
    });
    const tagged = tagVia(issue, 1, "mcp");
    expect(tagged.events.map((e) => e.params?.via)).toEqual([undefined, "mcp", undefined]);
  });
});
