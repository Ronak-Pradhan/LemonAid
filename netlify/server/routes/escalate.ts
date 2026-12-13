import { Router } from "express";
import { createHash, randomUUID } from "node:crypto";
import { isMock } from "../lib/mock.ts";
import { issueService } from "./issues.ts";
import type { IssueService } from "../lib/issuesService.ts";
import { getFilingStore } from "../lib/nyc311Store.ts";
import { file311 } from "../lib/string/run311.ts";
import { initialDetails, manualUrl, validateDetails } from "../lib/string/details311.ts";
import type { NYC311Filing } from "../../../shared/contract.ts";

export function createEscalateRouter(
  service: IssueService = issueService,
  filingsFor = getFilingStore,
  execute = file311,
) {
  const router = Router();
  const endpoint = "/issues/:id/escalate";
  router.use(endpoint, (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if ("t" in req.query || req.body?.token || req.body?.t) return void res.status(403).json({ error: "Open your resident repair record." });
    next();
  });

  async function sync(id: string, filing: NYC311Filing) {
    await service.update(id, undefined, current => {
      if (current.escalation?.filing?.runId === filing.runId && current.escalation.filing.state === filing.state) return null;
      const confirmed = filing.state === "submitted" && !!filing.confirmationNumber;
      return {
        ...current,
        status: confirmed && !["confirmed", "not_disputed"].includes(current.status) ? "escalated" : current.status,
        escalation: { runId: filing.runId, filing },
        events: [...current.events, {
          at: new Date().toISOString(), actor: "system", kind: "string.filing",
          text: confirmed ? "NYC311 confirmed receipt of the complaint." : filing.state === "demo" ? "Demo complaint completed. Simulated result." : filing.state === "unknown" ? "NYC311 outcome is unknown. Check with NYC311 before filing again." : filing.state === "failed" ? "NYC311 filing could not complete." : "Preparing the authorized NYC311 complaint.",
          params: { state: filing.state },
        }],
      };
    });
  }

  router.get(endpoint, async (req, res) => {
    const id = String(req.params.id);
    const { issue } = await service.loadWithRole(id);
    const filing = await (await filingsFor()).read(id);
    if (filing) await sync(id, filing);
    else if (issue.escalation?.stoppedAt === "review" && !issue.escalation.filing) {
      await service.update(id, undefined, current => {
        if (current.escalation?.filing || current.escalation?.stoppedAt !== "review") return null;
        const pending = current.attempts.at(-1);
        return { ...current, escalation: undefined,
          status: current.status === "escalated"
            ? pending?.fixedAt && !pending.outcome ? "fixed_pending" : current.claimedAt ? "claimed" : "open"
            : current.status };
      });
    }
    res.json({ details: initialDetails(issue), filing, mode: isMock("string") ? "demo" : "live",
      enabled: process.env.ENABLE_NYC311_FILING === "1", manualUrl: manualUrl(issue.category) });
  });

  router.post(endpoint, async (req, res) => {
    if (req.body?.consent !== true) return void res.status(400).json({ error: "Authorize submission before filing." });
    let details;
    try { details = validateDetails(req.body.details); }
    catch (error) { return void res.status(400).json({ error: (error as Error).message }); }
    const id = String(req.params.id);
    const { issue } = await service.loadWithRole(id);
    if (["confirmed", "not_disputed"].includes(issue.status)) return void res.status(409).json({ error: "This repair is already closed." });
    const demo = isMock("string");
    if (!demo && process.env.ENABLE_NYC311_FILING !== "1") return void res.status(503).json({ error: "Automated filing is disabled. Use the official manual filing page.", manualUrl: manualUrl(details.category) });
    const store = await filingsFor();
    const previous = await store.read(id);
    if (previous) return void res.json(previous);
    const now = new Date().toISOString();
    const filing: NYC311Filing = {
      runId: randomUUID(), fingerprint: createHash("sha256").update(JSON.stringify(details)).digest("hex"),
      state: "submitting", startedAt: now, updatedAt: now,
    };
    if (!await store.claim(id, filing)) return void res.json(await store.read(id));
    await sync(id, filing);
    res.status(202).json(filing);
    // The claimed persisted state survives process exit. An interrupted run is
    // reconciled to unknown rather than automatically executing again.
    void (async () => {
      let result: Partial<NYC311Filing>;
      try {
        result = demo ? { state: "demo" } : await execute(details, { consent: true });
      } catch {
        result = { state: "unknown", error: "Outcome unknown. Check NYC311 before trying again." };
      }
      const final: NYC311Filing = { ...filing, ...result, updatedAt: new Date().toISOString() };
      if (final.state === "submitted" && !final.confirmationNumber) final.state = "unknown";
      await store.update(id, filing.runId, final);
      await sync(id, final);
    })().catch(() => { /* The persisted claim prevents a duplicate after a write failure. */ });
  });
  return router;
}
export const router = createEscalateRouter();
