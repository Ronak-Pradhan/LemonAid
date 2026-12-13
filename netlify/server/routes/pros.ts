import { Router } from "express";
import { licensedPros } from "../lib/nyc/dobLicenses.ts";

export const router = Router();

router.get("/pros", async (req, res) => {
  const { trade, zip } = req.query;
  if (typeof trade !== "string" || !/^[a-z][a-z /-]{1,49}$/i.test(trade.trim()) ||
      typeof zip !== "string" || !/^\d{5}$/.test(zip)) {
    return res.status(400).json({ error: "Enter a trade and a five-digit business ZIP." });
  }
  try {
    return res.json(await licensedPros(trade, zip));
  } catch {
    return res.status(503).json({ error: "DOB licenses are temporarily unavailable." });
  }
});
