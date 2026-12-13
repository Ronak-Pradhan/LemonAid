import type { Server } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import type { IssueSocketMessage, PublicIssue, RepairIssue } from "../../../shared/contract.ts";
import { clockState } from "./clock.ts";

/** Strips the secret tokens before anything leaves the server and adds the repair clock (T10). */
export function toPublic(issue: RepairIssue, now: Date = new Date()): PublicIssue {
  const { landlordToken: _l, proToken: _p, ...rest } = issue;
  return { ...rest, clock: clockState(issue, now) };
}

/**
 * One WebSocket per open screen, grouped by issue: /ws?issue=<id>.
 * Read-only: clients act through the HTTP API, the hub only pushes updates.
 * The free plan runs one instance, so in-memory fan-out reaches everyone.
 */
export function createHub() {
  const rooms = new Map<string, Set<WebSocket>>();
  let wss: WebSocketServer | undefined;

  return {
    attach(server: Server) {
      wss = new WebSocketServer({ server, path: "/ws" });
      wss.on("connection", (ws, req) => {
        const id = new URL(req.url ?? "", "http://x").searchParams.get("issue");
        if (!id) {
          ws.close(1008, "issue id required");
          return;
        }
        const room = rooms.get(id) ?? new Set();
        room.add(ws);
        rooms.set(id, room);
        ws.on("close", () => {
          room.delete(ws);
          if (room.size === 0) rooms.delete(id);
        });
      });
    },
    publish(issue: RepairIssue) {
      const msg: IssueSocketMessage = { type: "issue.updated", issue: toPublic(issue) };
      const data = JSON.stringify(msg);
      for (const ws of rooms.get(issue.id) ?? []) {
        if (ws.readyState === ws.OPEN) ws.send(data);
      }
    },
    /** Close every socket (shutdown or tests); clients reconnect on 1012. */
    closeAll() {
      for (const ws of wss?.clients ?? []) ws.close(1012, "Server restarting");
      wss?.close();
    },
  };
}

export type Hub = ReturnType<typeof createHub>;
export const hub = createHub();
