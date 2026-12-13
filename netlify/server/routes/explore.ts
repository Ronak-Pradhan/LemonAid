import { Router } from "express";
import { exploreNearby } from "../lib/explore/nearby.ts";

export const router = Router();

/** GET /api/explore?lat=&lon= : buildings near a point in NYC and how their owners handle violations. */
router.get("/explore", async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  // Roughly the five boroughs.
  if (!(lat > 40.47 && lat < 40.93 && lon > -74.27 && lon < -73.68)) return res.status(400).json({ error: "Pick a spot in New York City." });
  return res.set("Cache-Control", "public, max-age=600").json(await exploreNearby(lat, lon));
});
