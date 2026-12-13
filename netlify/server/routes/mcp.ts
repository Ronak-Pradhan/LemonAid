// Bilt P6: the remote MCP endpoint, POST /mcp (Streamable HTTP, stateless).
// Netlify Server may answer each request from a fresh instance, so every request
// gets its own server and transport: no sessions to lose. Mounted in app.ts ahead
// of the app's JSON parser, with its own small body cap and a per-IP rate limit.
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { Router, type Request, type RequestHandler } from "express";
import type { IssueService } from "../lib/issuesService.ts";
import { createMcpServer, type McpDeps } from "../lib/mcp/tools.ts";
import { getStore, type Store } from "../lib/store.ts";
import { issueService } from "./issues.ts";

export const MCP_BODY_LIMIT = "64kb";
export const MCP_RATE = { max: 60, windowMs: 60_000 };

/** The caller's IP: Netlify's header first, then the proxy chain, then the socket. */
export function clientIp(req: Request): string {
  const nf = req.get("x-nf-client-connection-ip");
  if (nf) return nf.trim();
  const fwd = req.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.socket.remoteAddress || "unknown";
}

/** Fixed-window, in memory: enough for one Netlify Server instance and for local use. */
export function rateLimit(opts: { max: number; windowMs: number; now?: () => number }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  const now = opts.now ?? Date.now;
  return (req, res, next) => {
    const t = now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    const ip = clientIp(req);
    const entry = hits.get(ip);
    const cur = entry && entry.resetAt > t ? entry : { count: 0, resetAt: t + opts.windowMs };
    cur.count += 1;
    hits.set(ip, cur);
    if (cur.count > opts.max) {
      const retry = Math.ceil((cur.resetAt - t) / 1000);
      res.set("Retry-After", String(retry)).status(429).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: `Too many requests. Try again in ${retry} seconds.` },
        id: null,
      });
      return;
    }
    next();
  };
}

/** Public origin for the links the tools return. LEMONAID_ORIGIN wins; else the request's own host. */
export function originOf(req: Request): string {
  if (process.env.LEMONAID_ORIGIN) return process.env.LEMONAID_ORIGIN.replace(/\/$/, "");
  const proto = req.get("x-forwarded-proto")?.split(",")[0]?.trim() || req.protocol;
  const host = req.get("x-forwarded-host")?.split(",")[0]?.trim() || req.get("host") || "localhost";
  return `${proto}://${host}`;
}

type RouterDeps = Omit<McpDeps, "origin"> & { rate?: { max: number; windowMs: number } };

export function createMcpRouter(deps: RouterDeps): Router {
  const r = Router();
  r.use(rateLimit(deps.rate ?? MCP_RATE));
  r.use(express.json({ limit: MCP_BODY_LIMIT }));

  r.post("/", async (req, res, next) => {
    try {
      const server = createMcpServer({ ...deps, origin: originOf(req) });
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      next(err);
    }
  });

  // Stateless: no server-sent stream to open and no session to end.
  const notAllowed: RequestHandler = (_req, res) => {
    res.set("Allow", "POST").status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. Use POST." }, id: null });
  };
  r.get("/", notAllowed);
  r.delete("/", notAllowed);

  r.use(((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err?.type === "entity.too.large") {
      res.status(413).json({ jsonrpc: "2.0", error: { code: -32600, message: "Request too large." }, id: null });
      return;
    }
    if (err?.type === "entity.parse.failed") {
      res.status(400).json({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error." }, id: null });
      return;
    }
    console.error("[mcp]", err);
    res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error." }, id: null });
  }) as express.ErrorRequestHandler);

  return r;
}

export function defaultMcpRouter(service: IssueService = issueService, store: () => Promise<Store> = getStore): Router {
  return createMcpRouter({ service, getStore: store });
}

export const router = defaultMcpRouter();
