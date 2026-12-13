import { Router } from "express";
import { isMock } from "../lib/mock.ts";

export const router = Router();

router.get("/health", (_req, res) => {
  res.json({
    ok: true,
    mock: { ai: isMock("ai"), bilt: isMock("bilt"), whop: isMock("whop"), string: isMock("string") },
  });
});
