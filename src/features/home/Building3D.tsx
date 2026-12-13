import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import * as THREE from "three";
import { ArrowRight, X } from "lucide-react";
import { useLang } from "../../lib/i18n.tsx";

/*
  Hero 3D: a procedural NYC walk-up (brick, lit windows, cornice, water tower)
  on a small block of neighbours. Drag to spin, hover a window to light it,
  click a window to report that apartment. Three windows carry pinned cards
  (leak, no heat, confirmed). Auto-rotation is off under reduced motion.
  Everything is drawn in code; no model files.
*/

type Pin = { id: string; face: 0 | 1; col: number; floor: number; color: string; tone: "alert" | "wait" | "ok" };

const COLS = 4;
const FLOORS = 7;
const W = 8;
const H = 15;
const D = 6;
const FLOOR_H = 1.75;
const BASE = 1.6;

// Cards pinned to windows. Floor 0 is the ground floor.
const PINS: Pin[] = [
  { id: "4B", face: 0, col: 1, floor: 3, color: "#ff5a4a", tone: "alert" },
  { id: "6A", face: 0, col: 3, floor: 5, color: "#ffb020", tone: "wait" },
  { id: "2C", face: 1, col: 2, floor: 1, color: "#4ade80", tone: "ok" },
];

const aptName = (floor: number, col: number) => `${floor + 1}${"ABCD"[col]}`;

function windowTexture(cols: number, rows: number, seed: number) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1c2a4a";
  g.fillRect(0, 0, c.width, c.height);
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const cw = c.width / cols;
  const rh = c.height / rows;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const lit = rnd() > 0.45;
      g.fillStyle = lit ? `rgba(255, ${200 + Math.floor(rnd() * 40)}, ${120 + Math.floor(rnd() * 60)}, ${0.55 + rnd() * 0.45})` : "#101a33";
      g.fillRect(x * cw + cw * 0.22, y * rh + rh * 0.2, cw * 0.56, rh * 0.55);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function Building3D() {
  const { t } = useLang();
  const host = useRef<HTMLDivElement>(null);
  const cards = useRef<Record<string, HTMLDivElement | null>>({});
  const [picked, setPicked] = useState<{ apt: string; x: number; y: number } | null>(null);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "pan-y";

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog("#14213d", 30, 70);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);

    scene.add(new THREE.HemisphereLight("#cfd9ff", "#14213d", 1.1));
    const sun = new THREE.DirectionalLight("#ffe3b0", 2.2);
    sun.position.set(10, 18, 12);
    scene.add(sun);
    const rim = new THREE.DirectionalLight("#7aa2ff", 1.2);
    rim.position.set(-12, 8, -10);
    scene.add(rim);

    // Ground
    const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 64), new THREE.MeshStandardMaterial({ color: "#0f1a33", roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const grid = new THREE.GridHelper(120, 60, "#2a3a63", "#1d2b4d");
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    grid.position.y = 0.01;
    scene.add(grid);

    // Neighbours: dark boxes with a canvas window pattern.
    const city = new THREE.Group();
    const spots: [number, number, number, number, number][] = [
      [-10, -9, 6, 9, 5], [10, -8, 5, 11, 5], [0, -16, 10, 18, 6], [-19, -6, 5, 13, 5], [19, -5, 5, 8, 5], [-26, -14, 6, 16, 6], [26, -12, 6, 12, 6],
    ];
    spots.forEach(([x, z, w, h, d], i) => {
      const tex = windowTexture(4, Math.round(h / 1.6), i + 3);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const side = new THREE.MeshStandardMaterial({ color: "#1f2b48", emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.55, map: tex, roughness: 0.9 });
      const top = new THREE.MeshStandardMaterial({ color: "#22304f", roughness: 1 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, top, side, side]);
      m.position.set(x, h / 2, z);
      city.add(m);
    });
    scene.add(city);

    // The building
    const bldg = new THREE.Group();
    scene.add(bldg);
    const brick = new THREE.MeshStandardMaterial({ color: "#a9573d", roughness: 0.85 });
    const stone = new THREE.MeshStandardMaterial({ color: "#e8dcc4", roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), brick);
    body.position.y = H / 2;
    bldg.add(body);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, BASE, D + 0.3), stone);
    plinth.position.y = BASE / 2;
    bldg.add(plinth);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 0.5, D + 0.8), stone);
    cornice.position.y = H + 0.25;
    bldg.add(cornice);
    for (let f = 1; f < FLOORS; f++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.12, D + 0.12), stone);
      band.position.y = BASE + f * FLOOR_H + 0.05;
      bldg.add(band);
    }
    // Door with a lemon light
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 0.2), new THREE.MeshStandardMaterial({ color: "#14213d", emissive: "#ffd84d", emissiveIntensity: 0.35 }));
    door.position.set(0, 0.75, D / 2 + 0.1);
    bldg.add(door);

    // Water tower
    const wood = new THREE.MeshStandardMaterial({ color: "#7a5a3a", roughness: 0.9 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 20), wood);
    tank.position.set(-1.8, H + 2.6, -0.8);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.9, 20), wood);
    cone.position.set(-1.8, H + 3.95, -0.8);
    bldg.add(tank, cone);
    const leg = new THREE.MeshStandardMaterial({ color: "#3a3f4a" });
    [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].forEach(([dx, dz]) => {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6), leg);
      l.position.set(-1.8 + dx, H + 1.1, -0.8 + dz);
      bldg.add(l);
    });

    // Windows: front (face 0, +z) and back (face 1, -z) get COLS, sides get 3.
    const windows: THREE.Mesh[] = [];
    const winGeo = new THREE.PlaneGeometry(1.05, 1.15);
    const pinMesh: Record<string, THREE.Mesh> = {};
    const faces: { face: number; cols: number; pos: (c: number, y: number) => THREE.Vector3; rotY: number }[] = [
      { face: 0, cols: COLS, pos: (c, y) => new THREE.Vector3(-W / 2 + (W / COLS) * (c + 0.5), y, D / 2 + 0.02), rotY: 0 },
      { face: 1, cols: COLS, pos: (c, y) => new THREE.Vector3(W / 2 - (W / COLS) * (c + 0.5), y, -D / 2 - 0.02), rotY: Math.PI },
      { face: 2, cols: 3, pos: (c, y) => new THREE.Vector3(W / 2 + 0.02, y, D / 2 - (D / 3) * (c + 0.5)), rotY: Math.PI / 2 },
      { face: 3, cols: 3, pos: (c, y) => new THREE.Vector3(-W / 2 - 0.02, y, -D / 2 + (D / 3) * (c + 0.5)), rotY: -Math.PI / 2 },
    ];
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (const fc of faces)
      for (let f = 0; f < FLOORS; f++)
        for (let c = 0; c < fc.cols; c++) {
          const pin = PINS.find((p) => p.face === fc.face && p.col === c && p.floor === f);
          const lit = pin ? 1 : rnd();
          const base = pin ? new THREE.Color(pin.color) : new THREE.Color(lit > 0.35 ? "#ffd59a" : "#22304f");
          const mat = new THREE.MeshStandardMaterial({ color: "#0d1526", emissive: base, emissiveIntensity: pin ? 1.4 : lit > 0.35 ? 0.35 + lit * 0.6 : 0.15, roughness: 0.3 });
          const m = new THREE.Mesh(winGeo, mat);
          m.position.copy(fc.pos(c, BASE + f * FLOOR_H + FLOOR_H * 0.55));
          m.rotation.y = fc.rotY;
          m.userData = { apt: fc.face < 2 ? aptName(f, c) : aptName(f, c), base: base.clone(), intensity: mat.emissiveIntensity, pin: pin?.id };
          bldg.add(m);
          windows.push(m);
          if (pin) pinMesh[pin.id] = m;
          // Sill
          const sill = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.18), stone);
          sill.position.copy(m.position).add(new THREE.Vector3(0, -0.65, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), fc.rotY));
          sill.rotation.y = fc.rotY;
          bldg.add(sill);
        }

    // Rising lemon sparks
    const N = 70;
    const sparkPos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      sparkPos[i * 3] = (Math.random() - 0.5) * 30;
      sparkPos[i * 3 + 1] = Math.random() * 24;
      sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: "#ffd84d", size: 0.12, transparent: true, opacity: 0.8 }));
    scene.add(sparks);

    // Sizing: on wide screens the building sits right of the headline.
    let wide = false;
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      wide = w >= 1024;
      bldg.position.x = wide ? 9 : 0;
      city.position.x = wide ? 9 : 0;
      camera.position.set(wide ? 3 : 0, wide ? 14 : 11, wide ? 45 : 36);
      camera.lookAt(wide ? 3 : 0, wide ? 8 : 8.5, 0);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    // Interaction: drag to spin with inertia, hover and click windows.
    let rotY = -0.45;
    let vel = 0;
    let dragging = false;
    let lastX = 0;
    let moved = 0;
    let idleAt = performance.now();
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let hovered: THREE.Mesh | null = null;
    let selected: THREE.Mesh | null = null;

    const pick = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects([...windows, body], false)[0];
      return hit && windows.includes(hit.object as THREE.Mesh) ? (hit.object as THREE.Mesh) : null;
    };
    const light = (m: THREE.Mesh | null, on: boolean) => {
      if (!m) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissive.set(on ? "#ffd84d" : m.userData.base);
      mat.emissiveIntensity = on ? 2.2 : m.userData.intensity;
    };
    const onDown = (e: PointerEvent) => {
      dragging = true;
      moved = 0;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        moved += Math.abs(dx);
        vel = dx * 0.006;
        rotY += vel;
        idleAt = performance.now();
        return;
      }
      const m = pick(e);
      if (m !== hovered) {
        if (hovered !== selected) light(hovered, false);
        hovered = m;
        light(hovered, true);
        setHover(!!m);
      }
    };
    const onUp = (e: PointerEvent) => {
      dragging = false;
      idleAt = performance.now();
      if (moved < 6) {
        const m = pick(e);
        if (selected && selected !== m) light(selected, false);
        selected = m;
        light(selected, !!m);
        if (m) {
          const r = el.getBoundingClientRect();
          setPicked({ apt: m.userData.apt, x: Math.max(8, Math.min(e.clientX - r.left, r.width - 248)), y: Math.max(8, e.clientY - r.top - 130) });
        } else setPicked(null);
      }
    };
    const onLeave = () => {
      if (hovered !== selected) light(hovered, false);
      hovered = null;
      setHover(false);
    };
    const cv = renderer.domElement;
    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerup", onUp);
    cv.addEventListener("pointerleave", onLeave);

    // Loop
    const v = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
    io.observe(el);
    let last = performance.now();
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!dragging) {
        vel *= 0.94;
        rotY += vel;
        if (!reduced && now - idleAt > 1500) rotY += dt * 0.18;
      }
      bldg.rotation.y = rotY;
      city.rotation.y = rotY * 0.3;

      // Problem windows pulse.
      const tt = now / 1000;
      for (const p of PINS) {
        const m = pinMesh[p.id];
        if (m === hovered || m === selected) continue;
        (m.material as THREE.MeshStandardMaterial).emissiveIntensity = reduced ? 1.4 : 1.1 + Math.sin(tt * 3 + p.floor) * 0.5;
      }
      if (!reduced) {
        const pos = sparkGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < N; i++) {
          let y = pos.getY(i) + dt * (0.6 + (i % 5) * 0.15);
          if (y > 24) y = 0;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }

      renderer.render(scene, camera);

      // Pin cards follow their windows and fade when the window faces away.
      const { clientWidth: w, clientHeight: h } = el;
      camera.getWorldDirection(camDir);
      for (const p of PINS) {
        const card = cards.current[p.id];
        const m = pinMesh[p.id];
        if (!card || !m) continue;
        m.getWorldPosition(v);
        normal.set(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion()));
        const facing = -normal.dot(camDir);
        v.project(camera);
        const x = (v.x * 0.5 + 0.5) * w;
        const y = (-v.y * 0.5 + 0.5) * h;
        card.style.transform = `translate(${x}px, ${y}px)`;
        card.style.opacity = String(Math.max(0, Math.min(1, (facing - 0.15) * 3)));
      }
    };
    frame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      cv.removeEventListener("pointerdown", onDown);
      cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("pointerup", onUp);
      cv.removeEventListener("pointerleave", onLeave);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mt) => {
          (mt as THREE.MeshStandardMaterial).map?.dispose();
          mt.dispose();
        });
      });
      renderer.dispose();
      cv.remove();
    };
  }, []);

  return (
    <div ref={host} className={`absolute inset-0 ${hover ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}>
      {PINS.map((p) => (
        <div
          key={p.id}
          ref={(n) => {
            cards.current[p.id] = n;
          }}
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 opacity-0 will-change-transform"
        >
          <div className="relative -translate-x-1/2 -translate-y-[calc(100%+14px)]">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#0e1830]/85 px-3 py-2 text-sm whitespace-nowrap text-white shadow-lg backdrop-blur">
              <span className={`size-2.5 shrink-0 rounded-full ${p.tone === "alert" ? "bg-[#ff5a4a]" : p.tone === "wait" ? "bg-[#ffb020]" : "bg-[#4ade80]"} animate-pulse motion-reduce:animate-none`} />
              <span className="font-bold">
                {t("issue.apt")} {p.id}
              </span>
              <span className="text-white/80">{t(`hero3d.pin.${p.id}`)}</span>
            </div>
            <span className="absolute top-full left-1/2 h-3.5 w-px -translate-x-1/2 bg-white/40" />
          </div>
        </div>
      ))}
      {picked && (
        <div className="absolute z-10" style={{ left: picked.x, top: picked.y }}>
          <div className="w-60 animate-[card-in_240ms_var(--ease-out)] rounded-xl bg-sheet p-4 text-ink shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <p className="font-bold">
                {t("issue.apt")} {picked.apt}
              </p>
              <button onClick={() => setPicked(null)} aria-label={t("hero3d.close")} className="-m-2 grid size-9 place-items-center rounded-full hover:bg-paper">
                <X aria-hidden className="size-4" />
              </button>
            </div>
            <p className="mt-1 text-sm text-ink-2">{t("hero3d.picked")}</p>
            <Link to="/report" className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ink px-3 font-bold text-white">
              {t("home.report.cta")} <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
