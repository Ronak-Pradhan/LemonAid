// Repair record routes (F1, F3). Role comes from ?t=<token>: none = tenant,
// landlord link token = landlord, pro link token = pro. Responses never carry tokens.
import { Router, type Request, type RequestHandler, type Response } from "express";
import multer from "multer";
import type { ColdNightSince } from "../lib/attempts.ts";
import { ActionError } from "../lib/issues.ts";
import { createIssueService, type IssueService } from "../lib/issuesService.ts";
import { hub } from "../lib/realtime.ts";
import { getStore } from "../lib/store.ts";

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PHOTO_BYTES } });

let warnedColdNight = false;
/** Until the repair clock (T10) lands: no cold night is ever seen, so heat fixes stay pending. */
export const stubColdNightSince: ColdNightSince = async () => {
  if (!warnedColdNight) {
    warnedColdNight = true;
    console.warn("coldNightSince: weather check not wired yet (T10); heat repairs stay pending.");
  }
  return false;
};

function token(req: Request): string | undefined {
  return typeof req.query.t === "string" && req.query.t ? req.query.t : undefined;
}

function id(req: Request): string {
  return String(req.params.id);
}

/** Runs a service call and maps refused actions to their status and message. */
function handle(fn: (req: Request, res: Response) => Promise<unknown>, status = 200): RequestHandler {
  return async (req, res, next) => {
    try {
      res.status(status).json(await fn(req, res));
    } catch (err) {
      if (err instanceof ActionError) res.status(err.status).json({ error: err.message });
      else next(err);
    }
  };
}

const parseImage: RequestHandler = (req, res, next) => {
  upload.single("image")(req, res, (err) => {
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
    next();
  });
};

export function createIssuesRouter(service: IssueService): Router {
  const r = Router();

  r.post("/issues", handle((req) => service.create(req.body), 201));
  r.get("/issues/:id", handle((req) => service.get(id(req), token(req))));
  r.post("/issues/:id/notice", handle((req) => service.notice(id(req), token(req))));
  r.post("/issues/:id/claim", handle((req) => service.claim(id(req), token(req))));
  r.post(
    "/issues/:id/after-photo",
    parseImage,
    handle((req) => {
      const capturedAt = typeof req.body?.capturedAt === "string" ? req.body.capturedAt : "";
      if (!capturedAt) throw new ActionError(400, "Take the photo with the camera in the app so we know when it was taken.");
      return service.afterPhoto(id(req), token(req), {
        bytes: new Uint8Array(req.file!.buffer),
        contentType: req.file!.mimetype,
        capturedAt,
      });
    }),
  );
  r.post("/issues/:id/still-leaking", handle((req) => service.stillLeaking(id(req), token(req))));
  r.post("/issues/:id/confirm", handle((req) => service.confirm(id(req), token(req))));

  return r;
}

export const router = createIssuesRouter(
  createIssueService({ getStore, hub, coldNightSince: stubColdNightSince }),
);
