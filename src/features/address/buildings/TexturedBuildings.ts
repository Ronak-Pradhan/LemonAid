import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from "maplibre-gl";
import { GROUND, STONE_SOFT_STOPS, STONE_STOPS, rgb } from "./palette.ts";
import { STRIDE, mercator, meterInMercator, type MapBuilding, type Mesh } from "./mesh.ts";
import type { LngLat } from "./footprints.ts";
import { createBuilder, type BuilderReply, type BuilderRequest } from "./meshWorker.ts";
import { FRAGMENT, VERTEX } from "./shaders.ts";

/*
  A MapLibre custom layer that draws the buildings around the searched address
  with brick, brownstone, limestone and glass facades (shaders.ts). It sits right
  after the map's own flat extrusions and shares their depth buffer; every
  building here is a little bigger than the map's copy, so it simply covers it.
  Further out the facades fade back to the flat colours, so the textured
  neighbourhood blends into the flat city around it.

  Per search: reset() when an address is searched, load() right away (the
  footprints download during the flight), land() once the camera has landed and
  the map's tiles are in. A worker then builds the mesh, each building raised to
  the map's own height for it, and the facades fade in (at once under reduced
  motion). If anything fails, the flat city simply stays.
*/
/** Facades fade from full to flat between these distances from the address (m). */
export const LOD_M: [number, number] = [430, 620];
const FADE_MS = 900;
const OPACITY = { normal: 0.95, washed: 0.86 };

export class TexturedBuildings implements CustomLayerInterface {
  readonly id = "textured-buildings";
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;

  private map: MLMap | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private ibo: WebGLBuffer | null = null;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private count = 0;
  private mesh: Mesh | null = null;
  private seq = 0;
  private instant = false;
  private visible = false;
  private fadeStart = 0;
  private raf = 0;
  /** Facade detail and neighbour wash, both 0..1, eased together. */
  private level = 0;
  private readonly lemon: string;
  private readonly worker: Worker | null = null;
  private readonly send: (m: BuilderRequest) => void;

  /** @param lemon the searched building's colour, as on the map's lemon extrusion ("#rrggbb"). */
  constructor(lemon: string) {
    this.lemon = lemon;
    const receive = (r: BuilderReply) => this.receive(r);
    try {
      const w = new Worker(new URL("./meshWorker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<BuilderReply>) => receive(e.data);
      this.worker = w;
      this.send = (m) => w.postMessage(m);
    } catch {
      this.send = createBuilder(receive);
    }
  }

  onAdd(map: MLMap, gl: WebGL2RenderingContext) {
    this.map = map;
    this.gl = gl;
    const program = link(gl, VERTEX, FRAGMENT);
    if (!program) return;
    this.program = program;
    for (const name of ["u_lemon", "u_matrix", "u_lightpos", "u_lightintensity", "u_lightcolor", "u_detail", "u_wash", "u_opacity", "u_ground", "u_camera", "u_lod", "u_stops", "u_stone", "u_soft"]) {
      this.uniforms.set(name, gl.getUniformLocation(program, name));
    }
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    this.ibo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const bytes = STRIDE * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, bytes, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, bytes, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, bytes, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, bytes, 32);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bindVertexArray(null);
  }

  onRemove(_map: MLMap, gl: WebGL2RenderingContext) {
    cancelAnimationFrame(this.raf);
    this.worker?.terminate();
    gl.deleteBuffer(this.vbo);
    gl.deleteBuffer(this.ibo);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
    this.program = null;
    this.map = null;
    this.gl = null;
  }

  /** A new address: drop the old neighbourhood at once (the map's flat buildings are underneath) and start loading this one. */
  load(lat: number, lon: number) {
    cancelAnimationFrame(this.raf);
    this.seq++;
    this.mesh = null;
    this.visible = false;
    this.level = 0;
    this.count = 0;
    this.map?.triggerRepaint();
    this.send({ kind: "load", seq: this.seq, lat, lon, radius: LOD_M[1] + 40 });
  }

  /**
    The camera has landed. `point` is the address, `lit` the map's lemon footprint
    (lon/lat rings) and `map` the map's own buildings in view, for their heights.
  */
  land(point: LngLat, lit: LngLat[][], map: MapBuilding[], instant: boolean) {
    this.instant = instant;
    this.send({ kind: "build", seq: this.seq, map, point, lit });
  }

  private receive(r: BuilderReply) {
    if (r.seq !== this.seq || r.kind !== "mesh") return;
    this.mesh = r.mesh;
    this.upload(r.mesh);
    this.visible = true;
    cancelAnimationFrame(this.raf);
    if (this.instant) {
      this.level = 1;
      this.map?.triggerRepaint();
      return;
    }
    this.fadeStart = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - this.fadeStart) / FADE_MS);
      this.level = 1 - (1 - k) ** 3;
      this.map?.triggerRepaint();
      if (k < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private upload(mesh: Mesh) {
    const gl = this.gl;
    if (!gl || !this.vao || !this.vbo || !this.ibo) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.count = mesh.indices.length;
  }

  render(gl: WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const { map, mesh, program } = this;
    if (!this.visible || !map || !mesh || !program || !this.count) return;
    const [ox, oy] = mercator(mesh.origin);
    const s = meterInMercator(mesh.origin[1]);
    // Model (meters, y north) to Mercator, composed in doubles so nothing jitters.
    const model = [s, 0, 0, 0, 0, -s, 0, 0, 0, 0, s, 0, ox, oy, 0, 1];
    const matrix = multiply(args.defaultProjectionData.mainMatrix as ArrayLike<number>, model);

    const light = map.getLight() ?? {};
    const [r, azimuth, polar] = (light.position as [number, number, number] | undefined) ?? [1.15, 210, 30];
    const lp = sphericalToCartesian(r, azimuth, polar);
    if ((light.anchor ?? "viewport") === "viewport") {
      const b = (map.getBearing() * Math.PI) / 180;
      const [x, y] = lp;
      lp[0] = x * Math.cos(b) - y * Math.sin(b);
      lp[1] = x * Math.sin(b) + y * Math.cos(b);
    }
    const camera = cameraPosition(matrix);

    const u = (name: string) => this.uniforms.get(name) ?? null;
    gl.useProgram(program);
    gl.uniformMatrix4fv(u("u_matrix"), false, new Float32Array(matrix));
    gl.uniform3fv(u("u_lightpos"), lp);
    gl.uniform1f(u("u_lightintensity"), typeof light.intensity === "number" ? light.intensity : 0.5);
    gl.uniform3fv(u("u_lightcolor"), rgb(typeof light.color === "string" && light.color.startsWith("#") ? light.color : "#ffffff"));
    gl.uniform1f(u("u_detail"), this.level);
    gl.uniform1f(u("u_wash"), this.level);
    gl.uniform1f(u("u_opacity"), OPACITY.normal + (OPACITY.washed - OPACITY.normal) * this.level);
    gl.uniform3fv(u("u_ground"), rgb(GROUND));
    gl.uniform3fv(u("u_lemon"), rgb(this.lemon));
    gl.uniform3fv(u("u_camera"), camera);
    gl.uniform2fv(u("u_lod"), LOD_M);
    gl.uniform1fv(u("u_stops"), STONE_STOPS.map(([h]) => h));
    gl.uniform3fv(u("u_stone"), STONE_STOPS.flatMap(([, c]) => rgb(c)));
    gl.uniform3fv(u("u_soft"), STONE_SOFT_STOPS.flatMap(([, c]) => rgb(c)));

    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }
}

/** MapLibre's sphericalToCartesian: [radial, azimuthal (0 = north), polar] to tile-space x, y, z. */
function sphericalToCartesian(r: number, azimuthal: number, polar: number): [number, number, number] {
  const a = ((azimuthal + 90) * Math.PI) / 180;
  const p = (polar * Math.PI) / 180;
  return [r * Math.cos(a) * Math.sin(p), r * Math.sin(a) * Math.sin(p), r * Math.cos(p)];
}

/**
  The camera in the mesh's meters: the one point the projection sends to clip
  (0, 0, c, 0), so it is the inverse matrix applied to (0, 0, 1, 0).
*/
export function cameraPosition(m: number[]): [number, number, number] {
  const inv = invert(m);
  if (!inv) return [0, 0, 1000];
  const w = inv[11];
  return Math.abs(w) < 1e-12 ? [0, 0, 1000] : [inv[8] / w, inv[9] / w, inv[10] / w];
}

/** Column-major 4x4 inverse (gl-matrix's), or null if singular. */
function invert(a: number[]): number[] | null {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a;
  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  const d = 1 / det;
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * d,
    (a02 * b10 - a01 * b11 - a03 * b09) * d,
    (a31 * b05 - a32 * b04 + a33 * b03) * d,
    (a22 * b04 - a21 * b05 - a23 * b03) * d,
    (a12 * b08 - a10 * b11 - a13 * b07) * d,
    (a00 * b11 - a02 * b08 + a03 * b07) * d,
    (a32 * b02 - a30 * b05 - a33 * b01) * d,
    (a20 * b05 - a22 * b02 + a23 * b01) * d,
    (a10 * b10 - a11 * b08 + a13 * b06) * d,
    (a01 * b08 - a00 * b10 - a03 * b06) * d,
    (a30 * b04 - a31 * b02 + a33 * b00) * d,
    (a21 * b02 - a20 * b04 - a23 * b00) * d,
    (a11 * b07 - a10 * b09 - a12 * b06) * d,
    (a00 * b09 - a01 * b07 + a02 * b06) * d,
    (a31 * b01 - a30 * b03 - a32 * b00) * d,
    (a20 * b03 - a21 * b01 + a22 * b00) * d,
  ];
}

/** Column-major 4x4 a * b. */
export function multiply(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
  const out = new Array<number>(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram | null {
  const shader = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("textured buildings shader:", gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  };
  const v = shader(gl.VERTEX_SHADER, vs);
  const f = shader(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const p = gl.createProgram();
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.error("textured buildings program:", gl.getProgramInfoLog(p));
    return null;
  }
  return p;
}
