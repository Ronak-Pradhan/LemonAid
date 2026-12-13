import { useEffect, useRef } from "react";
import * as THREE from "three";

/*
  Iteration 2 backdrop: one white and blue walk-up, centred, fixed behind the
  whole home page. It does not take clicks. Scrolling from top to bottom turns
  it one full turn and lifts the camera from street level to the roof line.
  It fades back after the first screen so text on top stays readable.
  Drawn in code; no model files.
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
const BLUE = "#1d4ed8";
const SKY = "#9cbcf5";

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  r.addColorStop(0, "rgba(29, 78, 216, 0.28)");
  r.addColorStop(1, "rgba(29, 78, 216, 0)");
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
    box(W, H, D, H / 2, white);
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

    // Scroll drives the turn and the camera height; a lerp keeps it smooth.
    const progress = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    };
    let cur = progress();
    let target = cur;
    let narrow = false;
    const place = (p: number) => {
      bldg.rotation.y = -0.55 + p * Math.PI * 2;
      // e: 0 on the first screen, 1 once the hero has scrolled away.
      const e = Math.min(1, scrollY / (innerHeight * 0.8));
      const ease = e * e * (3 - 2 * e);
      camera.position.set(0, (narrow ? 9 : 7) + p * 12, narrow ? 54 : 46);
      // Look high at first so the building rises from below the headline.
      camera.lookAt(0, (narrow ? 24 : 21) * (1 - ease) + (narrow ? 11.5 : 10) * ease - p * 3, 0);
      el.style.opacity = String(1 - ease * 0.62);
    };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      narrow = w < 640;
      camera.fov = narrow ? 36 : 30;
      camera.updateProjectionMatrix();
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

  return <div ref={host} aria-hidden className="pointer-events-none fixed inset-0 -z-10" />;
}
