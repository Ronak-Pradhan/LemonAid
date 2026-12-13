/** Longest side of the upload. Phone photos (12 MB HEIC/JPEG) shrink to well under the 8 MB server limit. */
export const MAX_PX = 1600;

/** Scale (w, h) to fit inside maxPx on the long side, never upscaling. */
export function fitWithin(width: number, height: number, maxPx = MAX_PX) {
  const scale = Math.min(1, maxPx / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

type Bitmap = { width: number; height: number; close?: () => void };
type Canvas = {
  width: number;
  height: number;
  getContext(kind: "2d"): { drawImage(img: unknown, x: number, y: number, w: number, h: number): void } | null;
  toBlob(cb: (b: Blob | null) => void, type: string, quality: number): void;
};

export type ResizeDeps = {
  decode: (file: Blob) => Promise<Bitmap>;
  makeCanvas: () => Canvas;
};

/* Browser defaults. imageOrientation "from-image" applies the EXIF rotation, so a
   sideways phone photo comes out upright. */
const browserDeps: ResizeDeps = {
  decode: (file) => createImageBitmap(file, { imageOrientation: "from-image" }),
  makeCanvas: () => document.createElement("canvas"),
};

/**
 * Resize a photo to a JPEG at most maxPx on the long side, with EXIF orientation applied.
 * If the browser cannot decode it (for example HEIC on desktop Chrome), returns the original
 * file and lets the server answer.
 */
export async function resizeImage(file: Blob, maxPx = MAX_PX, deps: ResizeDeps = browserDeps): Promise<Blob> {
  let bitmap: Bitmap;
  try {
    bitmap = await deps.decode(file);
  } catch {
    return file;
  }
  const size = fitWithin(bitmap.width, bitmap.height, maxPx);
  const canvas = deps.makeCanvas();
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close?.();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob ?? file;
}
