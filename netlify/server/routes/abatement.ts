import { Router } from "express";
import { CATEGORIES, type AbatementEstimate, type Category } from "../../../shared/contract.ts";
import { estimate } from "../lib/abatement.ts";

export const router = Router();

// GET /api/abatement?category=heat_hot_water&rent=2400&from=2026-11-21T00:00:00Z
router.get("/abatement", (req, res) => {
  const { category, rent, from } = req.query;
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
  const body: AbatementEstimate = estimate(category as Category, rentUsd, from, new Date());
  res.json(body);
});
