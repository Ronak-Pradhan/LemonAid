import { useEffect, useRef } from "react";
import * as THREE from "three";

/*
  Iteration 2 backdrop: one white and blue walk-up, centred, fixed behind the
  whole home page. It does not take clicks. Scrolling from top to bottom turns
  it one full turn and lifts the camera from street level to the roof line.
  Details: fire escape, stoop, shopfronts, cornice, water tower, street.
  Drawn in code; no model files.
  On phones it is a block in the hero under the buttons (it scrolls with the
  page) instead of a fixed backdrop, so the hero reads as one composed block
  at any text length. Reduced motion: it stands still.
*/

const COLS = 4;
const FLOORS = 7;
const W = 8;
const H = 15;
const D = 6;
const FLOOR_H = 1.75;
const BASE = 1.6;

const WHITE = "#f7f9fc";
const PALE = "#dbe6f7";
const BLUE = "#14213d";
const SKY = "#9cbcf5";

/** Faint brick courses so the white walls read as brick. */
function brickTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = WHITE;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "#cfdcf3";
  g.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    const y = row * 16;
    g.strokeRect(-1, y, 130, 16);
    for (let x = row % 2 ? 16 : 0; x < 128; x += 32) g.strokeRect(x, y, 0, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 6);
  t.anisotropy = 4;
  return t;
}

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  r.addColorStop(0, "rgba(255, 216, 77, 0.32)");
  r.addColorStop(1, "rgba(255, 216, 77, 0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

export function BuildingBackdrop() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight("#ffffff", "#c9d8f2", 2.2));
    const sun = new THREE.DirectionalLight("#ffffff", 1.6);
    sun.position.set(8, 20, 14);
    scene.add(sun);

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    scene.add(shadow);

    const bldg = new THREE.Group();
    scene.add(bldg);
    const white = new THREE.MeshStandardMaterial({ color: WHITE, roughness: 0.6 });
    const pale = new THREE.MeshStandardMaterial({ color: PALE, roughness: 0.6 });
    const line = new THREE.LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0.55 });

    const box = (w: number, h: number, d: number, y: number, mat: THREE.Material, x = 0, z = 0, edges = true) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      bldg.add(m);
      if (edges) {
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), line);
        e.position.copy(m.position);
        bldg.add(e);
      }
      return m;
    };
    box(W, H, D, H / 2, new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.7 }));
    box(W + 0.3, BASE, D + 0.3, BASE / 2, pale);
    box(W + 0.8, 0.45, D + 0.8, H + 0.22, pale);
    for (let f = 1; f < FLOORS; f++) box(W + 0.1, 0.1, D + 0.1, BASE + f * FLOOR_H + 0.05, pale, 0, 0, false);
    box(1.4, 1.5, 0.2, 0.75, new THREE.MeshStandardMaterial({ color: BLUE }), 0, D / 2 + 0.1, false);

    // Water tower, white with blue lines.
    const tank = new THREE.CylinderGeometry(1.1, 1.1, 1.8, 24);
    const tankM = new THREE.Mesh(tank, white);
    tankM.position.set(-1.8, H + 2.6, -0.8);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.9, 24), pale);
    cone.position.set(-1.8, H + 3.95, -0.8);
    const tankE = new THREE.LineSegments(new THREE.EdgesGeometry(tank, 30), line);
    tankE.position.copy(tankM.position);
    bldg.add(tankM, cone, tankE);
    const leg = new THREE.MeshStandardMaterial({ color: SKY });
    for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6), leg);
      l.position.set(-1.8 + dx, H + 1.1, -0.8 + dz);
      bldg.add(l);
    }

    // Blue glass windows with a white sill. A few are a deeper blue.
    const glassGeo = new THREE.PlaneGeometry(1.05, 1.15);
    const glass = [
      new THREE.MeshStandardMaterial({ color: "#bcd3ff", roughness: 0.15, metalness: 0.2 }),
      new THREE.MeshStandardMaterial({ color: "#7ea6ee", roughness: 0.15, metalness: 0.2 }),
      new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.15, metalness: 0.2 }),
    ];
    const faces: { cols: number; pos: (c: number, y: number) => THREE.Vector3; rotY: number }[] = [
      { cols: COLS, pos: (c, y) => new THREE.Vector3(-W / 2 + (W / COLS) * (c + 0.5), y, D / 2 + 0.02), rotY: 0 },
      { cols: COLS, pos: (c, y) => new THREE.Vector3(W / 2 - (W / COLS) * (c + 0.5), y, -D / 2 - 0.02), rotY: Math.PI },
      { cols: 3, pos: (c, y) => new THREE.Vector3(W / 2 + 0.02, y, D / 2 - (D / 3) * (c + 0.5)), rotY: Math.PI / 2 },
      { cols: 3, pos: (c, y) => new THREE.Vector3(-W / 2 - 0.02, y, -D / 2 + (D / 3) * (c + 0.5)), rotY: -Math.PI / 2 },
    ];
    const up = new THREE.Vector3(0, 1, 0);
    let seed = 11;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (const fc of faces)
      for (let f = 0; f < FLOORS; f++)
        for (let c = 0; c < fc.cols; c++) {
          const r = rnd();
          const m = new THREE.Mesh(glassGeo, glass[r > 0.9 ? 2 : r > 0.55 ? 1 : 0]);
          m.position.copy(fc.pos(c, BASE + f * FLOOR_H + FLOOR_H * 0.55));
          m.rotation.y = fc.rotY;
          bldg.add(m);
          const sill = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.18), pale);
          sill.position.copy(m.position).add(new THREE.Vector3(0, -0.65, 0.05).applyAxisAngle(up, fc.rotY));
          sill.rotation.y = fc.rotY;
          bldg.add(sill);
        }

    // Details that make it a New York walk-up rather than a plain block.
    const blue = new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.5 });
    const sky = new THREE.MeshStandardMaterial({ color: SKY, roughness: 0.6 });
    const bar = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material = blue) => box(w, h, d, y, mat, x, z, false);

    // Window lintels and cross frames on every face.
    for (const fc of faces)
      for (let f = 0; f < FLOORS; f++)
        for (let c = 0; c < fc.cols; c++) {
          const at = fc.pos(c, BASE + f * FLOOR_H + FLOOR_H * 0.55);
          const part = (w: number, h: number, d: number, dy: number, dz: number, mat: THREE.Material) => {
            const m = bar(w, h, d, 0, 0, 0, mat);
            m.position.copy(at).add(new THREE.Vector3(0, dy, dz).applyAxisAngle(up, fc.rotY));
            m.rotation.y = fc.rotY;
          };
          part(1.3, 0.17, 0.2, 0.68, 0.06, pale);
          part(0.06, 1.15, 0.05, 0, 0.02, white);
          part(1.05, 0.06, 0.05, 0.05, 0.02, white);
          if ((f * 3 + c * 5 + fc.cols) % 11 === 0) part(0.62, 0.34, 0.42, -0.4, 0.2, pale); // window AC
        }

    // Fire escape down the middle of the front: platforms, railings, stairs.
    const FE_W = 4.3;
    const z = D / 2 + 0.55;
    for (let f = 1; f < FLOORS; f++) {
      const y = BASE + f * FLOOR_H + 0.1;
      bar(FE_W, 0.07, 1, 0, y, z);
      bar(FE_W, 0.06, 0.06, 0, y + 0.62, D / 2 + 1.03);
      for (let k = 0; k <= 14; k++) bar(0.035, 0.62, 0.035, -FE_W / 2 + (FE_W / 14) * k, y + 0.31, D / 2 + 1.03);
      for (const sx of [-FE_W / 2, FE_W / 2]) bar(0.05, 0.05, 1, sx, y + 0.62, z);
      if (f < FLOORS - 1) {
        const dir = f % 2 ? 1 : -1;
        const run = 2.6;
        for (const dz of [0.42, 0.82]) {
          const st = bar(Math.hypot(run, FLOOR_H), 0.06, 0.05, 0, y + FLOOR_H / 2, D / 2 + dz);
          st.rotation.z = dir * Math.atan2(FLOOR_H, run);
        }
        for (let k = 1; k < 8; k++) bar(0.14, 0.03, 0.42, dir * (-run / 2 + (run / 8) * k), y + (FLOOR_H / 8) * k, D / 2 + 0.62);
      }
    }
    for (const sx of [-0.25, 0.25]) bar(0.05, 1.5, 0.05, FE_W / 2 - 0.6 + sx, BASE + FLOOR_H - 0.65, D / 2 + 1);

    // Cornice brackets and a stepped parapet.
    for (let k = 0; k <= 16; k++) {
      const x = -W / 2 + (W / 16) * k;
      for (const side of [1, -1]) bar(0.14, 0.42, 0.3, x, H - 0.2, side * (D / 2 + 0.12), pale);
    }
    for (let k = 1; k < 12; k++) for (const side of [1, -1]) bar(0.3, 0.42, 0.14, side * (W / 2 + 0.12), H - 0.2, -D / 2 + (D / 12) * k, pale);
    box(W + 0.2, 0.5, D + 0.2, H + 0.7, white);
    box(3, 0.45, 0.3, H + 1.15, pale, 0, D / 2);

    // Arched entrance, stoop and railings.
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.16, 8, 24, Math.PI), pale);
    arch.position.set(0, 1.5, D / 2 + 0.2);
    bldg.add(arch);
    for (let k = 0; k < 3; k++) box(2.3 + k * 0.3, 0.18, 0.4, 0.45 - k * 0.18, pale, 0, D / 2 + 0.35 + k * 0.38);
    for (const sx of [-1.25, 1.25]) {
      const rail = bar(0.05, 0.05, 1.35, sx, 0.85, D / 2 + 0.75);
      rail.rotation.x = 0.4;
      for (let k = 0; k < 3; k++) bar(0.05, 0.62, 0.05, sx, 0.75 - k * 0.18, D / 2 + 0.3 + k * 0.45);
    }

    // Shopfronts either side of the door, with striped awnings.
    for (const sx of [-2.65, 2.65]) {
      bar(2.1, 0.95, 0.08, sx, 0.72, D / 2 + 0.18, sky);
      for (const dx of [-0.52, 0, 0.52]) bar(0.05, 0.95, 0.1, sx + dx, 0.72, D / 2 + 0.2, white);
      for (let k = 0; k < 8; k++) {
        const slat = bar(0.29, 0.06, 0.75, sx - 1.015 + k * 0.29, 1.38, D / 2 + 0.48, k % 2 ? white : blue);
        slat.rotation.x = 0.36;
      }
    }

    // Roof: stair bulkhead, chimneys, water tower hoops and bracing.
    box(1.8, 1.3, 1.6, H + 1.35, white, 2.1, -1.2);
    bar(0.6, 0.95, 0.06, 2.1, H + 1.18, -0.38);
    for (const [cx, cz] of [[3.3, 1.6], [2.5, 1.9], [-3.4, 1.7]]) {
      box(0.45, 1, 0.45, H + 1.2, pale, cx, cz);
      bar(0.55, 0.12, 0.55, cx, H + 1.76, cz);
    }
    for (const y of [H + 1.95, H + 2.6, H + 3.25]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.11, 0.04, 6, 32), blue);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(-1.8, y, -0.8);
      bldg.add(hoop);
    }
    for (const dz of [-1.5, -0.1])
      for (const tilt of [0.75, -0.75]) bar(1.95, 0.04, 0.04, -1.8, H + 1.05, dz).rotation.z = tilt;

    // Street: sidewalk, hydrant, lamp post and two street trees.
    box(12.5, 0.14, 10.5, 0.07, white);
    const post = (r: number, h: number, x: number, y: number, pz: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), mat);
      m.position.set(x, y, pz);
      bldg.add(m);
    };
    post(0.16, 0.6, 3.3, 0.44, 4.5, blue);
    post(0.22, 0.1, 3.3, 0.76, 4.5, blue);
    post(0.06, 3.4, -5.6, 1.8, 4.3, blue);
    bar(0.7, 0.06, 0.06, -5.3, 3.5, 4.3);
    bar(0.3, 0.2, 0.3, -4.95, 3.38, 4.3, sky);
    for (const [tx, tz] of [[5.4, 3.9], [-5.3, -3.6]]) {
      post(0.11, 1.5, tx, 0.85, tz, blue);
      for (const [dx, dy, r] of [[0, 2, 0.8], [0.45, 1.65, 0.5], [-0.45, 1.7, 0.55]]) {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), sky);
        leaf.position.set(tx + dx, dy, tz);
        bldg.add(leaf);
      }
    }

    // Scroll drives the turn and the camera height; a lerp keeps it smooth.
    const progress = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    };
    let cur = progress();
    let target = cur;
    let narrow = false;
    // The camera never moves while you scroll, so the building stays put on screen.
    // Scroll only turns it (not under reduced motion); after the first screen it fades back a little.
    const REST = -0.55;
    const place = (p: number) => {
      bldg.rotation.y = REST + (reduced ? 0 : p * Math.PI * 2);
      const e = Math.min(1, scrollY / (innerHeight * 0.8));
      el.style.opacity = String(1 - e * e * (3 - 2 * e) * 0.5);
    };
    const corner = new THREE.Vector3();
    /** Top and bottom of the building on screen, in px, at its resting angle. */
    const span = (h: number) => {
      const turn = bldg.rotation.y;
      bldg.rotation.y = REST;
      bldg.updateMatrixWorld(true);
      camera.updateMatrixWorld();
      const b = new THREE.Box3().setFromObject(bldg);
      bldg.rotation.y = turn;
      let top = Infinity;
      let bottom = -Infinity;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
        const y = ((1 - corner.y) / 2) * h;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      return { top, bottom };
    };
    const aim = (h: number) => {
      camera.clearViewOffset();
      camera.position.set(0, 11.5, narrow ? 60 : 50);
      camera.lookAt(0, 9.5, 0);
      if (!narrow) return;
      // Phones: the canvas is its own block under the buttons; fill it, feet on the bottom edge.
      const s0 = span(h);
      const scale = (h - 16) / (s0.bottom - s0.top);
      camera.position.set(0, 11.5, 60 / scale);
      camera.lookAt(0, 9.5, 0);
      const s1 = span(h);
      camera.setViewOffset(el.clientWidth, h, 0, s1.bottom - (h - 8), el.clientWidth, h);
    };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      narrow = w < 640;
      camera.fov = narrow ? 36 : 30;
      camera.updateProjectionMatrix();
      aim(h);
      place(cur);
      renderer.render(scene, camera);
    };

    let raf = 0;
    const tick = () => {
      raf = 0;
      cur += (target - cur) * (reduced ? 1 : 0.12);
      if (Math.abs(target - cur) < 0.0005) cur = target;
      place(cur);
      renderer.render(scene, camera);
      if (cur !== target) raf = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      target = progress();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    resize();
    const ro = new ResizeObserver(() => {
      resize();
      onScroll();
    });
    ro.observe(el);
    ro.observe(document.body);
    addEventListener("scroll", onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener("scroll", onScroll);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mt) => {
          (mt as THREE.MeshBasicMaterial).map?.dispose();
          mt.dispose();
        });
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={host}
      aria-hidden
      className="pointer-events-none relative mt-2 h-[17rem] w-full max-sm:max-w-sm sm:fixed sm:inset-0 sm:-z-10 sm:mt-0 sm:h-auto sm:max-w-none"
    />
  );
}
