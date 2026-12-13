// LemonAid 1 tenant report APIs: photo analysis, rights, landlord letter, tenant reports per building.
import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import multer from "multer";
import {
  CATEGORIES,
  type ApiError,
  type Category,
  type LetterRequest,
  type LetterResponse,
  type ReportResponse,
  type ReportsResponse,
  type RightsResponse,
  type TenantReport,
} from "../../../shared/contract.ts";
import { analyzePhoto } from "../lib/ai/index.ts";
import { translateTexts } from "../lib/ai/translate.ts";
import { buildLetter, buildTranslatedCopy } from "../lib/letter.ts";
import { getRightsLocalized, isCategory } from "../lib/rights.ts";
import { getStore, type Backend } from "../lib/store.ts";
import { MAX_PHOTO_BYTES } from "./photos.ts";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PHOTO_BYTES } });

// A BBL is 10 digits: borough (1-5), block (5), lot (4).
const BBL = /^[1-5]\d{9}$/;

const bad = (res: Response, error: string) => res.status(400).json({ error } satisfies ApiError);

export const router = Router();

router.post("/analyze-photo", (req, res) => {
  upload.single("image")(req, res, async (err) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "That photo is too large (8 MB max). Try again; the app shrinks photos before sending." });
      return;
    }
    if (err) {
      res.status(400).json({ error: "We couldn't read that photo. Try taking it again." });
      return;
    }
    if (!req.file || !req.file.mimetype.startsWith("image/")) {
      res.status(400).json({ error: "Add a photo (JPEG or PNG)." });
      return;
    }
    const lang = typeof req.body?.lang === "string" && req.body.lang ? req.body.lang : "en";
    const { backend } = await getStore();
    res.json(await analyzePhoto({ mime: req.file.mimetype, bytes: new Uint8Array(req.file.buffer) }, lang, { backend }));
  });
});

router.post("/rights", async (req, res) => {
  const { categories, lang } = (req.body ?? {}) as { categories?: unknown; lang?: unknown };
  if (!Array.isArray(categories) || !categories.every(isCategory)) {
    bad(res, "categories must be an array of Category values");
    return;
  }
  const rights = await getRightsLocalized(categories, typeof lang === "string" ? lang : "en");
  res.json({ rights } satisfies RightsResponse);
});

router.post("/letter", async (req, res) => {
  const body = (req.body ?? {}) as Partial<LetterRequest>;
  if (typeof body.address !== "string" || !body.address.trim()) {
    bad(res, "address is required");
    return;
  }
  const issues = Array.isArray(body.issues)
    ? body.issues.filter((i) => i && isCategory(i.category) && typeof i.label === "string")
    : [];
  if (!issues.length) {
    bad(res, "issues must contain at least one detected issue");
    return;
  }
  const request: LetterRequest = {
    address: body.address.trim(),
    issues,
    lang: typeof body.lang === "string" ? body.lang : "en",
    tenant_name: typeof body.tenant_name === "string" ? body.tenant_name : undefined,
    unit: typeof body.unit === "string" && body.unit.trim() ? body.unit.trim() : undefined,
  };
  const letter: LetterResponse = buildLetter(request);
  const base = request.lang.toLowerCase().split("-")[0];
  if (base !== "en" && !letter.letter_translated) {
    letter.letter_translated = await buildTranslatedCopy(request, base, (texts) => translateTexts(texts, base, "rights"));
  }
  res.json(letter);
});

router.get("/reports", async (req, res) => {
  const bbl = typeof req.query.bbl === "string" ? req.query.bbl : "";
  if (!BBL.test(bbl)) {
    bad(res, "bbl must be a 10-digit NYC BBL");
    return;
  }
  const { backend } = await getStore();
  res.json({ reports: await listReports(backend, bbl) } satisfies ReportsResponse);
});

router.post("/reports", async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object") {
    bad(res, "expected a JSON body");
    return;
  }
  const { bbl, categories, note } = body as Record<string, unknown>;
  if (typeof bbl !== "string" || !BBL.test(bbl)) {
    bad(res, "bbl must be a 10-digit NYC BBL");
    return;
  }
  if (
    !Array.isArray(categories) ||
    categories.length === 0 ||
    !categories.every((c) => (CATEGORIES as readonly string[]).includes(c as string))
  ) {
    bad(res, "categories must be a non-empty list of known categories");
    return;
  }
  if (note !== undefined && (typeof note !== "string" || note.length > 500)) {
    bad(res, "note must be text of at most 500 characters");
    return;
  }
  const { backend } = await getStore();
  const report = await addReport(backend, {
    bbl,
    categories: [...new Set(categories as Category[])],
    note: typeof note === "string" && note.trim() ? note.trim() : undefined,
  });
  res.status(201).json({ id: report.id } satisfies ReportResponse);
});

// One key per report (reports/<bbl>/<id>), so concurrent saves never overwrite each other.
const reportPrefix = (bbl: string) => `reports/${bbl}/`;

export async function addReport(
  backend: Backend,
  input: { bbl: string; categories: Category[]; note?: string },
): Promise<TenantReport> {
  const report: TenantReport = { id: randomUUID(), created_at: new Date().toISOString(), ...input };
  await backend.setJSON(reportPrefix(input.bbl) + report.id, report);
  return report;
}

/** Reports for one building, newest first. */
export async function listReports(backend: Backend, bbl: string): Promise<TenantReport[]> {
  const keys = await backend.listKeys(reportPrefix(bbl));
  const all = await Promise.all(keys.map((k) => backend.getJSON<TenantReport>(k)));
  return all
    .filter((r): r is TenantReport => r !== null)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
