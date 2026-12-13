import { Router } from "express";
import { AddressError, addressReport } from "../lib/address/report.ts";

export const router = Router();

router.get("/address", async (req, res) => {
  if (typeof req.query.q !== "string") return res.status(400).json({ error: "Enter a NYC address or listing URL." });
  try {
    return res.set("Cache-Control", "no-store").json(await addressReport(req.query.q));
  } catch (err) {
    if (err instanceof AddressError) return res.status(err.status).json({ error: err.message });
    return res.status(503).json({ error: "The address lookup is temporarily unavailable." });
  }
});
