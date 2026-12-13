/** True when the browser can draw WebGL (the 3D hero falls back to the plain night scene otherwise). */
export function hasWebGL3D() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
