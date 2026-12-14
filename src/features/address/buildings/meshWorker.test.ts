import { describe, expect, it } from "vitest";
import { MATERIAL, type Footprint, type LngLat } from "./footprints.ts";
import { createBuilder, type BuilderReply } from "./meshWorker.ts";
import { STRIDE } from "./mesh.ts";

const ORIGIN: LngLat = [-73.97475, 40.6429];
const D = 0.0001;
const ring = (x: number, y: number): LngLat[] => [[x, y], [x, y + D], [x + D, y + D], [x + D, y], [x, y]];
const building = (id: string, x: number): Footprint => ({ id, rings: [ring(x, ORIGIN[1])], height: 20, year: 1920, material: MATERIAL.brick, seed: 0.3 });

function setup(load: () => Promise<Footprint[]>) {
  const replies: BuilderReply[] = [];
  const send = createBuilder((r) => replies.push(r), load);
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return { replies, send, settle };
}

describe("createBuilder", () => {
  it("meshes the latest search once the camera has landed, the searched building in lemon", async () => {
    const { replies, send, settle } = setup(() => Promise.resolve([building("home", ORIGIN[0]), building("next", ORIGIN[0] + 2 * D)]));
    send({ kind: "load", seq: 1, lat: ORIGIN[1], lon: ORIGIN[0], radius: 600 });
    await settle();
    expect(replies).toHaveLength(0);
    send({ kind: "build", seq: 1, map: [], point: [ORIGIN[0] + D / 2, ORIGIN[1] + D / 2], lit: [] });
    await settle();
    expect(replies).toHaveLength(1);
    const r = replies[0];
    if (r.kind !== "mesh") throw new Error("no mesh");
    const materials = new Set<number>();
    for (let i = 10; i < r.mesh.vertices.length; i += STRIDE) materials.add(r.mesh.vertices[i]);
    expect([...materials].sort()).toEqual([MATERIAL.brick, MATERIAL.lemon]);
  });

  it("ignores a build for an older search and reports a failed download", async () => {
    let fail = false;
    const { replies, send, settle } = setup(() => (fail ? Promise.reject(new Error("offline")) : Promise.resolve([building("a", ORIGIN[0])])));
    send({ kind: "load", seq: 1, lat: ORIGIN[1], lon: ORIGIN[0], radius: 600 });
    fail = true;
    send({ kind: "load", seq: 2, lat: ORIGIN[1], lon: ORIGIN[0], radius: 600 });
    send({ kind: "build", seq: 1, map: [], point: ORIGIN, lit: [] });
    send({ kind: "build", seq: 2, map: [], point: ORIGIN, lit: [] });
    await settle();
    expect(replies).toEqual([{ kind: "failed", seq: 2 }]);
  });
});
