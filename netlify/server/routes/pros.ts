import { Router } from "express";
import { licensedPros } from "../lib/nyc/dobLicenses.ts";

export const router = Router();

type Pros = Awaited<ReturnType<typeof licensedPros>>;
/** DOB answers in about 3 s; licenses change slowly, so a found list is kept for a few hours. */
const CACHE_MS = 6 * 3600_000;
const cache = new Map<string, { at: number; pros: Pros }>();

router.get("/pros", async (req, res) => {
  const { trade, zip } = req.query;
  if (typeof trade !== "string" || !/^[a-z][a-z /-]{1,49}$/i.test(trade.trim()) ||
      typeof zip !== "string" || !/^\d{5}$/.test(zip)) {
    return res.status(400).json({ error: "Enter a trade and a five-digit business ZIP." });
  }
  const key = `${trade.trim().toLowerCase()}|${zip}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return res.json(hit.pros);
  try {
    const pros = await licensedPros(trade, zip);
    if (pros.length > 0) cache.set(key, { at: Date.now(), pros });
    return res.json(pros);
  } catch {
    return res.status(503).json({ error: "DOB licenses are temporarily unavailable." });
  }
});
