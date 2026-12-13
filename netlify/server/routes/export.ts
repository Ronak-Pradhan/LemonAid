// Proof export (T17, F3). One record's proof package is free and readable by
// anyone holding a valid link for the issue: the resident (no token), the
// landlord or the pro (?t=). A wrong token is refused. The package never carries
// tokens. Bulk export for landlords (gated by Whop, T16) reuses buildProofPackage.
import { Router, type Request, type RequestHandler } from "express";
import type { ProofPackage } from "../../../shared/contract.ts";
import { ActionError } from "../lib/issues.ts";
import type { IssueService } from "../lib/issuesService.ts";
import { buildProofPackage } from "../lib/proof.ts";
import { issueService } from "./issues.ts";

function token(req: Request): string | undefined {
  return typeof req.query.t === "string" && req.query.t ? req.query.t : undefined;
}

export function createExportRouter(service: IssueService, now: () => Date = () => new Date()): Router {
  const r = Router();

  const proof: RequestHandler = async (req, res, next) => {
    try {
      // get() checks the token and brings the 72-hour window up to date first.
      const { issue } = await service.get(String(req.params.id), token(req));
      const body: ProofPackage = buildProofPackage(issue, now());
      res.set("Cache-Control", "no-store").json(body);
    } catch (err) {
      if (err instanceof ActionError) res.status(err.status).json({ error: err.message });
      else next(err);
    }
  };
  r.get("/issues/:id/proof", proof);

  return r;
}

export const router = createExportRouter(issueService);
