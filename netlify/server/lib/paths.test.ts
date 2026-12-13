import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { projectFile } from "./paths.ts";

describe("projectFile", () => {
  it("finds data/ from the bundled layout (netlify/server/index.mjs)", () => {
    const root = mkdtempSync(path.join(tmpdir(), "bundle-"));
    mkdirSync(path.join(root, "netlify/server"), { recursive: true });
    mkdirSync(path.join(root, "data"));
    writeFileSync(path.join(root, "data/x.json"), "{}");
    expect(projectFile("data/x.json", path.join(root, "netlify/server"))).toBe(path.join(root, "data/x.json"));
  });

  it("finds the repo's real data files from source", () => {
    expect(projectFile("data/rights.json")).toMatch(/data[\\/]rights\.json$/);
  });

  it("throws a clear error when the file is nowhere above", () => {
    expect(() => projectFile("nope-dir/x.json", tmpdir())).toThrow(/Could not find nope-dir/);
  });
});
