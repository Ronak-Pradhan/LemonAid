import { afterEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import WebSocket from "ws";
import { createHub } from "./realtime.ts";
import { sampleIssue } from "./testing.ts";
import type { IssueSocketMessage, RepairIssue } from "../../../shared/contract.ts";

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

function listen(): Promise<{ hub: ReturnType<typeof createHub>; port: number }> {
  server = createServer();
  const hub = createHub();
  hub.attach(server);
  return new Promise((resolve) =>
    server!.listen(0, () => resolve({ hub, port: (server!.address() as AddressInfo).port })),
  );
}

function connect(port: number, issue: string, token?: string): Promise<{ ws: WebSocket; messages: IssueSocketMessage[] }> {
  const ws = new WebSocket(`ws://localhost:${port}/ws?issue=${issue}${token ? `&t=${token}` : ""}`);
  const messages: IssueSocketMessage[] = [];
  ws.on("message", (raw) => messages.push(JSON.parse(String(raw))));
  return new Promise((resolve) => ws.on("open", () => resolve({ ws, messages })));
}

const tick = () => new Promise((r) => setTimeout(r, 50));

describe("realtime hub", () => {
  it("publish reaches subscribers of that issue only, without tokens", async () => {
    const { hub, port } = await listen();
    const a = await connect(port, "a");
    const b = await connect(port, "b");

    hub.publish(sampleIssue({ id: "a" }));
    await tick();

    expect(a.messages).toHaveLength(1);
    expect(a.messages[0].type).toBe("issue.updated");
    expect(a.messages[0].issue.id).toBe("a");
    expect("landlordToken" in a.messages[0].issue).toBe(false);
    expect("proToken" in a.messages[0].issue).toBe(false);
    expect(b.messages).toHaveLength(0);
    hub.closeAll();
  });

  it("sends each screen its role's view: the landlord never gets the 311 practice steps; a wrong or old pro token gets nothing", async () => {
    const { hub, port } = await listen();
    const tenant = await connect(port, "a");
    const landlord = await connect(port, "a", "land-a");
    const oldPro = await connect(port, "a", "pro-a");
    const unknown = await connect(port, "a", "not-a-token");
    const step = { at: "2026-12-12T16:00:00.000Z", actor: "system" as const, kind: "string.step", text: "Filled in the building address." };

    hub.publish({ ...sampleIssue({ id: "a", status: "escalated", escalation: { runId: "r1", stoppedAt: "review" }, events: [step] }), proToken: "pro-a" } as RepairIssue);
    await tick();

    expect(tenant.messages[0].issue.events).toHaveLength(1);
    expect(tenant.messages[0].issue.escalation).toBeDefined();
    expect("proToken" in tenant.messages[0].issue).toBe(false);
    expect(landlord.messages[0].issue.events).toHaveLength(0);
    expect(landlord.messages[0].issue.escalation).toBeUndefined();
    expect(oldPro.messages).toHaveLength(0);
    expect(unknown.messages).toHaveLength(0);
    hub.closeAll();
  });

  it("rejects connections without an issue id", async () => {
    const { port } = await listen();
    const ws = new WebSocket(`ws://localhost:${port}/ws`);
    const code = await new Promise<number>((resolve) => ws.on("close", (c) => resolve(c)));
    expect(code).toBe(1008);
  });
});
