import { Router } from "express";
import multer from "multer";
import type { PhotoResponse } from "../../../shared/contract.ts";
import { getStore } from "../lib/store.ts";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PHOTO_BYTES } });

export const router = Router();

router.post("/photos", (req, res) => {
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
    const store = await getStore();
    const saved: PhotoResponse = await store.putPhoto(new Uint8Array(req.file.buffer), req.file.mimetype);
    res.status(201).json(saved);
  });
});

router.get("/photos/:key", async (req, res) => {
  const store = await getStore();
  const photo = await store.getPhoto(req.params.key);
  if (!photo) {
    res.status(404).json({ error: "Photo not found." });
    return;
  }
  res.set("content-type", photo.contentType);
  res.set("cache-control", "public, max-age=31536000, immutable");
  res.send(Buffer.from(photo.bytes));
});
