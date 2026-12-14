import { MATERIAL, fetchFootprints, type Footprint, type LngLat } from "./footprints.ts";
import { buildMesh, reconcile, targetIds, type MapBuilding, type Mesh } from "./mesh.ts";

/*
  Fetches the neighbourhood's footprints and builds its mesh off the main thread:
  a few thousand buildings take a noticeable moment on a phone, and the camera's
  orbit must not stutter on landing. Runs as a module worker; createBuilder() is
  also the main-thread fallback where workers are unavailable.

  Protocol: "load" when an address is searched (fetching starts during the
  flight), "build" when the camera has landed; the reply is the mesh for the
  latest search only.
*/
export type BuilderRequest =
  | { kind: "load"; seq: number; lat: number; lon: number; radius: number }
  | { kind: "build"; seq: number; map: MapBuilding[]; point: LngLat; lit: LngLat[][] };
export type BuilderReply = { kind: "mesh"; seq: number; mesh: Mesh } | { kind: "failed"; seq: number };

type Reply = (r: BuilderReply, transfer?: Transferable[]) => void;

/** The footprints lined up with the map's own buildings, the searched one in lemon, as one mesh. */
export function neighbourhood(footprints: Footprint[], origin: LngLat, radius: number, map: MapBuilding[], point: LngLat, lit: LngLat[][]): Mesh {
  const list = reconcile(footprints, map, origin, radius);
  const target = targetIds(list, point, lit);
  return buildMesh(list.map((f) => (target.has(f.id) ? { ...f, material: MATERIAL.lemon } : f)), origin);
}

export function createBuilder(reply: Reply, load = fetchFootprints) {
  let seq = -1;
  let origin: LngLat = [0, 0];
  let radius = 0;
  let footprints: Promise<Footprint[]> | null = null;
  let abort: AbortController | null = null;
  return (msg: BuilderRequest) => {
    if (msg.kind === "load") {
      abort?.abort();
      abort = new AbortController();
      seq = msg.seq;
      origin = [msg.lon, msg.lat];
      radius = msg.radius;
      footprints = load(msg.lat, msg.lon, msg.radius, abort.signal);
      footprints.catch(() => {});
      return;
    }
    if (msg.seq !== seq || !footprints) return;
    const [at, r] = [origin, radius];
    footprints.then(
      (list) => {
        if (msg.seq !== seq) return;
        const mesh = neighbourhood(list, at, r, msg.map, msg.point, msg.lit);
        reply({ kind: "mesh", seq: msg.seq, mesh }, [mesh.vertices.buffer, mesh.indices.buffer]);
      },
      () => msg.seq === seq && reply({ kind: "failed", seq: msg.seq }),
    );
  };
}

// Inside a worker: answer the page.
const scope = globalThis as unknown as {
  WorkerGlobalScope?: unknown;
  onmessage: ((e: MessageEvent<BuilderRequest>) => void) | null;
  postMessage(r: BuilderReply, transfer?: Transferable[]): void;
};
if (scope.WorkerGlobalScope !== undefined) {
  const handle = createBuilder((r, transfer) => scope.postMessage(r, transfer ?? []));
  scope.onmessage = (e) => handle(e.data);
}
