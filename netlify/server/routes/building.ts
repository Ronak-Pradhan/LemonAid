import { Router } from "express";
import { lookupBuilding } from "../lib/nyc/address.ts";
import { buildingHistory } from "../lib/nyc/hpd.ts";

export const router = Router();
router.get("/building", async (req, res) => {
  const address = typeof req.query.address === "string" ? req.query.address.trim().replace(/\s+/g," ") : "";
  if (!address || address.length > 200) return res.status(400).json({ error: "Enter a valid NYC street address." });
  try {
    const building = await lookupBuilding(address);
    if (!building) return res.status(404).json({ error: "No NYC building found at that address." });
    return res.set("Cache-Control", "no-store").json({building, ...await buildingHistory(building.bbl)});
  } catch {
    return res.status(503).json({ error: "Building history is temporarily unavailable." });
  }
});
