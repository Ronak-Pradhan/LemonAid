import { describe, expect, it } from "vitest";
import { fitWithin, resizeImage, type ResizeDeps } from "./resizeImage.ts";

function fakeDeps(width: number, height: number, opts: { failDecode?: boolean } = {}) {
  const drawn: { w: number; h: number }[] = [];
  const out: { type?: string } = {};
  const deps: ResizeDeps = {
    decode: async () => {
      if (opts.failDecode) throw new Error("cannot decode");
      return { width, height };
    },
    makeCanvas: () => {
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: (_i: unknown, _x: number, _y: number, w: number, h: number) => drawn.push({ w, h }) }),
        toBlob: (cb: (b: Blob | null) => void, type: string) => {
          out.type = type;
          cb(new Blob([new Uint8Array(canvas.width * canvas.height > 0 ? 10 : 0)], { type }));
        },
      };
      return canvas;
    },
  };
  return { deps, drawn, out };
}

describe("resizeImage", () => {
  it("outputs JPEG at most 1600px on the long side", async () => {
    const { deps, drawn, out } = fakeDeps(4032, 3024);
    const blob = await resizeImage(new Blob(["x"], { type: "image/heic" }), 1600, deps);
    expect(blob.type).toBe("image/jpeg");
    expect(out.type).toBe("image/jpeg");
    expect(drawn[0]).toEqual({ w: 1600, h: 1200 });
  });

  it("keeps portrait photos within the limit on the tall side", async () => {
    const { deps, drawn } = fakeDeps(3024, 4032);
    await resizeImage(new Blob(["x"]), 1600, deps);
    expect(drawn[0]).toEqual({ w: 1200, h: 1600 });
  });

  it("never upscales a small photo", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("returns the original file when the browser cannot decode it", async () => {
    const original = new Blob(["heic"], { type: "image/heic" });
    const { deps } = fakeDeps(0, 0, { failDecode: true });
    expect(await resizeImage(original, 1600, deps)).toBe(original);
  });
});
