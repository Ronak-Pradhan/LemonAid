import { Router } from "express";
import { CATEGORIES, type AbatementEstimate, type Category } from "../../../shared/contract.ts";
import { estimate } from "../lib/abatement.ts";

export const router = Router();

// GET /api/abatement?category=heat_hot_water&rent=2400&from=2026-11-21T00:00:00Z[&to=2026-12-01T00:00:00Z]
// `to` stops the count (a fix waiting for the resident, or a closed record); never later than now.
router.get("/abatement", (req, res) => {
  const { category, rent, from, to } = req.query;
  if (typeof category !== "string" || !(CATEGORIES as readonly string[]).includes(category)) {
    res.status(400).json({ error: "Pick a problem type (category)." });
    return;
  }
  const rentUsd = typeof rent === "string" && rent.trim() !== "" ? Number(rent) : NaN;
  if (!Number.isFinite(rentUsd) || rentUsd <= 0) {
    res.status(400).json({ error: "Enter your monthly rent in dollars (rent)." });
    return;
  }
  if (typeof from !== "string" || Number.isNaN(Date.parse(from))) {
    res.status(400).json({ error: "Add the date the landlord was told (from), like 2026-12-01." });
    return;
  }
  if (to !== undefined && (typeof to !== "string" || Number.isNaN(Date.parse(to)))) {
    res.status(400).json({ error: "The end date (to) must be a date, like 2026-12-05." });
    return;
  }
  const until = new Date(Math.min(Date.now(), typeof to === "string" ? Date.parse(to) : Infinity));
  const body: AbatementEstimate = estimate(category as Category, rentUsd, from, until);
  res.json(body);
});
