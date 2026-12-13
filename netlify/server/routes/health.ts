import { Router } from "express";
import { providerModel, resolveProvider } from "../lib/ai/provider.ts";
import { isMock } from "../lib/mock.ts";

export const router = Router();

router.get("/health", (_req, res) => {
  const provider = resolveProvider();
  res.json({
    ok: true,
    mock: { ai: isMock("ai"), bilt: isMock("bilt"), whop: isMock("whop"), string: isMock("string") },
    // The model behind photo analysis, the repair pre-check and translations (null in mock mode).
    ai: provider ? { provider, model: providerModel(provider) } : null,
  });
});
