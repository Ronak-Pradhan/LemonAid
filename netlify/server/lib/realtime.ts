import type { Server } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import type { IssueSocketMessage, PublicIssue, RepairIssue, Role } from "../../../shared/contract.ts";
import { clockState } from "./clock.ts";
import { roleFor } from "./issues.ts";
import { forRole } from "./roleView.ts";

/**
 * What leaves the server for one role: the secret token stripped (and an old
 * record's dead pro token), the resident's private 311 prep removed for the
 * landlord (roleView.ts), plus the repair clock (T10).
 */
export function toPublic(issue: RepairIssue, now: Date = new Date(), role: Role = "tenant"): PublicIssue {
  const view = forRole(issue, role) as RepairIssue & { proToken?: string };
  const { landlordToken: _l, proToken: _legacy, ...rest } = view;
  return { ...rest, clock: clockState(view, now) };
}

/** The role a socket's link token gives; null for a token that matches nothing (it gets no updates, like the HTTP API's 403). */
function socketRole(issue: RepairIssue, token: string | null): Role | null {
  try {
    return roleFor(issue, token ?? undefined);
  } catch {
    return null;
  }
}

/**
 * One WebSocket per open screen, grouped by issue: /ws?issue=<id>.
 * Read-only: clients act through the HTTP API, the hub only pushes updates.
 * The free plan runs one instance, so in-memory fan-out reaches everyone.
 */
export function createHub() {
  const rooms = new Map<string, Set<WebSocket>>();
  /** The link token each socket connected with (?t=), so it gets its role's view. */
  const tokens = new WeakMap<WebSocket, string | null>();
  let wss: WebSocketServer | undefined;

  return {
    attach(server: Server) {
      wss = new WebSocketServer({ server, path: "/ws" });
      wss.on("connection", (ws, req) => {
        const query = new URL(req.url ?? "", "http://x").searchParams;
        const id = query.get("issue");
        if (!id) {
          ws.close(1008, "issue id required");
          return;
        }
        const room = rooms.get(id) ?? new Set();
        tokens.set(ws, query.get("t"));
        room.add(ws);
        rooms.set(id, room);
        ws.on("close", () => {
          room.delete(ws);
          if (room.size === 0) rooms.delete(id);
        });
      });
    },
    publish(issue: RepairIssue) {
      const data = new Map<Role, string>();
      for (const ws of rooms.get(issue.id) ?? []) {
        if (ws.readyState !== ws.OPEN) continue;
        const role = socketRole(issue, tokens.get(ws) ?? null);
        if (!role) continue;
        if (!data.has(role)) {
          const msg: IssueSocketMessage = { type: "issue.updated", issue: toPublic(issue, new Date(), role) };
          data.set(role, JSON.stringify(msg));
        }
        ws.send(data.get(role)!);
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
