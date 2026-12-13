import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Absolute path of a file shipped with the server (data/**, fixtures/**).
 * Netlify bundles the server into one file (netlify/server/index.mjs) and
 * places includedFiles relative to the project root, so a fixed "../../.."
 * from the source file breaks in the cloud. Walk up from this module until
 * the first path segment exists instead; works locally, in tests and deployed.
 */
export function projectFile(relPath: string, from: string = import.meta.dirname): string {
  const first = relPath.split(/[\\/]/)[0];
  let dir = from;
  for (let i = 0; i < 8; i++) {
    if (existsSync(path.join(dir, first))) return path.join(dir, relPath);
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  throw new Error(`Could not find ${relPath} above ${from}`);
}
