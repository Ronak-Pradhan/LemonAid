import { router as building } from "./routes/building.ts";
import { router as address } from "./routes/address.ts";
import { router as explore } from "./routes/explore.ts";
import { router as pros } from "./routes/pros.ts";
import { router as escalate } from "./routes/escalate.ts";
import express, { type ErrorRequestHandler, type Router } from "express";
import { router as health } from "./routes/health.ts";
import { router as photos } from "./routes/photos.ts";
import { router as abatement } from "./routes/abatement.ts";
import { router as report } from "./routes/report.ts";
import { router as issues } from "./routes/issues.ts";
import { router as cron } from "./routes/cron.ts";
import { router as landlord } from "./routes/landlord.ts";
import { router as stopgap } from "./routes/stopgap.ts";
import { router as exportRoutes } from "./routes/export.ts";
import { router as demo } from "./routes/demo.ts";
import { router as mcp } from "./routes/mcp.ts";

// Every feature adds its router here (one line each, see the plan's ownership map).
const routers: Router[] = [health, photos, abatement, report, issues, cron, landlord, building, address, explore, pros, escalate, stopgap, exportRoutes, demo];

export function createApp() {
  const app = express();
  app.use("/mcp", mcp); // Bilt P6: remote MCP server, its own body cap and rate limit (before the app's parser)
  app.use(express.json({ limit: "1mb" }));
  for (const r of routers) app.use("/api", r);
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found." });
  });
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err?.type === "entity.parse.failed") {
      res.status(400).json({ error: "That request wasn't valid JSON." });
      return;
    }
    if (err?.type === "entity.too.large") {
      res.status(413).json({ error: "That request is too large." });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong on our side. Try again in a moment." });
  };
  app.use(onError);
  return app;
}
