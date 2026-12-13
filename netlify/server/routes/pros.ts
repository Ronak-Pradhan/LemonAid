// S3: GET /api/pros?trade=plumber&zip=10036 -> LicensedPro[] (NYC DOB licenses, ACTIVE only).
import { Router } from "express";
import { PRO_TRADES, type ApiError, type LicensedPro, type ProTrade } from "../../../shared/contract.ts";
import { findLicensedPros } from "../lib/nyc/dobLicenses.ts";

export const router = Router();

router.get("/pros", async (req, res) => {
  const trade = typeof req.query.trade === "string" ? req.query.trade : "plumber";
  if (!(PRO_TRADES as readonly string[]).includes(trade)) {
    res.status(400).json({ error: `trade must be one of: ${PRO_TRADES.join(", ")}` } satisfies ApiError);
    return;
  }
  const zip = typeof req.query.zip === "string" ? req.query.zip.trim() : "";
  if (zip && !/^\d{5}$/.test(zip)) {
    res.status(400).json({ error: "zip must be a 5-digit ZIP code" } satisfies ApiError);
    return;
  }
  const pros: LicensedPro[] = await findLicensedPros(trade as ProTrade, zip || undefined);
  res.set("Cache-Control", "public, max-age=900").json(pros);
});
