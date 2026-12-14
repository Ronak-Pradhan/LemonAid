/*
  Procedural NYC facades for the textured buildings (no image files): red and buff
  brick in running bond, brownstone, limestone, each with punched windows that fit
  the wall, limestone lintels and sills and a cornice; glass towers with mullions,
  spandrel bands and a sky reflection. Small details fade to their average colour
  once they shrink under a few pixels, so distant blocks never shimmer.

  Light is MapLibre's own fill-extrusion lighting (same light, same vertical
  gradient, same translucency over the paper ground), so at u_detail = 0 a
  building looks exactly like the map's flat extrusion it replaces, and the
  textures can fade in on top without a pop.
*/
export const VERTEX = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_uv;
layout(location = 3) in vec4 a_info; // wall length, roof height, material, seed
out vec3 v_pos;
out vec3 v_normal;
out vec2 v_uv;
flat out vec4 v_info;
void main() {
  v_pos = a_pos;
  v_normal = a_normal;
  v_uv = a_uv;
  v_info = a_info;
  gl_Position = u_matrix * vec4(a_pos, 1.0);
}`;

export const FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_pos;
in vec3 v_normal;
in vec2 v_uv;
flat in vec4 v_info;
out vec4 fragColor;

uniform vec3 u_lightpos;
uniform float u_lightintensity;
uniform vec3 u_lightcolor;
uniform float u_detail;   // 0 flat map colour, 1 full facade
uniform float u_wash;     // 0 normal, 1 neighbours washed towards paper (the lit building stands out)
uniform float u_opacity;  // the map's extrusion opacity, matched over the ground
uniform vec3 u_ground;
uniform vec3 u_lemon;     // the searched building, flat lemon like the map's own lit extrusion
uniform vec3 u_camera;    // camera position in the mesh's meters
uniform vec2 u_lod;       // facades fade back to flat colour between these distances (m)
uniform float u_stops[6];
uniform vec3 u_stone[6];
uniform vec3 u_soft[6];

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Smooth value noise, for weathering.
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// How much of a pixel (w wide, centred on x) falls inside [a, b]: a box-filtered, antialiased band.
float band(float x, float a, float b, float w) {
  w = max(w, 1e-5);
  return clamp((min(b, x + 0.5 * w) - max(a, x - 0.5 * w)) / w, 0.0, 1.0);
}

// 0 while a repeating feature of this size spans a few pixels, 1 once it would alias.
float tiny(float size, float w) {
  return smoothstep(0.22, 0.45, w / max(size, 1e-5));
}

vec3 heightColor(vec3 c[6], float h) {
  vec3 col = c[0];
  for (int i = 1; i < 6; i++) {
    float k = clamp((h - u_stops[i - 1]) / (u_stops[i] - u_stops[i - 1]), 0.0, 1.0);
    col = h > u_stops[i - 1] ? mix(c[i - 1], c[i], k) : col;
  }
  return col;
}

vec3 hex(float r, float g, float b) { return vec3(r, g, b) / 255.0; }

// Running-bond brick with mortar joints; fades to its average when a course is under ~2 px.
vec3 brickWall(vec2 uv, vec2 fw, vec3 brick, vec3 mortar, float seed) {
  const float course = 0.0762;
  const float len = 0.2032;
  float row = floor(uv.y / course);
  float x = uv.x / len + 0.5 * mod(row, 2.0);
  float col = floor(x);
  float tint = hash(vec2(col, row) + seed * 97.0) - 0.5;
  vec3 b = brick * (1.0 + 0.16 * tint);
  float joint = 1.0 - band(fract(uv.y / course) * course, 0.009, course, fw.y) * band(fract(x) * len, 0.009, len, fw.x);
  vec3 detailed = mix(b, mortar, joint);
  vec3 average = mix(brick, mortar, 0.16);
  return mix(detailed, average, tiny(course, max(fw.y, fw.x * 0.4)));
}

// Glass reflecting a pale sky, darker at grazing-up angles, brighter towards the horizon.
vec3 skyGlass(vec3 base, vec3 n, float tint) {
  vec3 view = normalize(v_pos - u_camera);
  vec3 r = reflect(view, n);
  vec3 sky = mix(hex(214.0, 224.0, 229.0), hex(148.0, 170.0, 190.0), clamp(r.z * 1.4, 0.0, 1.0));
  vec3 street = mix(hex(118.0, 112.0, 104.0), hex(196.0, 200.0, 198.0), clamp(1.0 + r.z * 3.0, 0.0, 1.0));
  vec3 env = r.z > 0.0 ? sky : street;
  float fresnel = 0.2 + 0.8 * pow(1.0 - clamp(dot(-view, n), 0.0, 1.0), 3.0);
  return mix(base, env, clamp(fresnel * 0.85 + tint, 0.0, 1.0));
}

/*
  Punched windows in a masonry wall: bays sized to fit this wall, floors from the
  street up, a lintel over and a sill under each window, a cornice at the top.
  Returns the wall colour; glass is where the window mask is 1.
*/
vec3 masonry(vec2 uv, vec2 fw, float L, float H, vec3 wall, vec3 trim, vec3 glass,
             float floorH, float bay, float winW, float winH, float sill, float corniceH, float seed) {
  vec3 col = wall;
  // Grime: a little darker towards the street, faint streaks down the wall.
  col *= 1.0 - 0.07 * (1.0 - smoothstep(0.0, 4.0, uv.y));
  col *= 0.96 + 0.08 * noise(vec2(uv.x * 0.6, uv.y * 0.08) + seed * 31.0);

  float margin = min(0.8, L * 0.1);
  float n = floor((L - 2.0 * margin) / bay);
  if (n >= 1.0 && H > 4.0) {
    float cell = (L - 2.0 * margin) / n;
    float fx = (fract((uv.x - margin) / cell) - 0.5) * cell;           // m from the bay's centre
    float storey = floor(uv.y / floorH);
    float fy = uv.y - storey * floorH;                                // m above this floor
    // Whole windows only: none cut by the cornice.
    float fits = step(storey * floorH + sill + winH + 0.25, H - corniceH);
    float onWall = band(uv.x, margin, L - margin, fw.x) * fits;
    float win = band(fx, -winW * 0.5, winW * 0.5, fw.x) * band(fy, sill, sill + winH, fw.y);
    float lintel = band(fx, -winW * 0.5 - 0.12, winW * 0.5 + 0.12, fw.x) * band(fy, sill + winH, sill + winH + 0.24, fw.y);
    float sillM = band(fx, -winW * 0.5 - 0.08, winW * 0.5 + 0.08, fw.x) * band(fy, sill - 0.1, sill, fw.y);
    // Far away a bay is a few pixels: use each feature's share of the wall instead.
    float far = max(tiny(cell, fw.x), tiny(floorH, fw.y));
    win = mix(win, (winW / cell) * (winH / floorH), far) * onWall;
    float trimM = mix(max(lintel, sillM), (winW / cell) * (0.34 / floorH), far) * onWall;
    // Some windows have blinds or curtains drawn.
    vec2 id = vec2(floor((uv.x - margin) / cell), floor(uv.y / floorH));
    float blind = step(0.78, hash(id + seed * 13.0)) * (1.0 - far);
    vec3 pane = mix(glass, mix(glass, hex(222.0, 211.0, 189.0), 0.55), blind);
    col = mix(col, trim, trimM);
    col = mix(col, pane, win);
  }
  // Cornice and parapet coping.
  float cornice = band(uv.y, H - corniceH, H + 1.0, fw.y);
  col = mix(col, trim * 0.92, cornice);
  return col;
}

// A glass curtain wall: panes between slim mullions, an opaque spandrel band at each
// floor slab, every pane reflecting a slightly different bit of sky.
vec3 curtainWall(vec2 uv, vec2 fw, vec3 n, float H, float seed) {
  float mull = 1.35 + 0.45 * fract(seed * 7.0);
  float floorH = 3.9;
  float spandrel = 1.1;
  vec3 base = seed < 0.3 ? hex(58.0, 88.0, 116.0) : seed < 0.55 ? hex(66.0, 102.0, 106.0) : seed < 0.8 ? hex(98.0, 118.0, 136.0) : hex(92.0, 84.0, 74.0);
  float far = max(tiny(mull, fw.x), tiny(floorH, fw.y));
  float panel = (hash(floor(uv / vec2(mull, floorH)) + seed * 51.0) - 0.5) * (1.0 - far);

  vec3 view = normalize(v_pos - u_camera);
  vec3 r = reflect(view, n);
  float up = clamp(uv.y / max(H, 1.0), 0.0, 1.0);
  vec3 sky = mix(hex(176.0, 198.0, 216.0), hex(228.0, 236.0, 240.0), up);
  vec3 env = mix(hex(96.0, 100.0, 104.0), sky, smoothstep(-0.75, 0.2, r.z));
  float fresnel = 0.3 + 0.7 * pow(1.0 - clamp(dot(-view, n), 0.0, 1.0), 2.0);
  vec3 glass = mix(base, env, clamp(fresnel * 0.62 + 0.12 * panel, 0.0, 1.0));

  float slab = band(mod(uv.y, floorH), 0.0, spandrel, fw.y);
  float frame = 1.0 - band(fract(uv.x / mull) * mull, 0.06, mull - 0.06, fw.x);
  slab = mix(slab, spandrel / floorH, far);
  frame = mix(frame, 0.12 / mull, far);
  vec3 col = mix(glass, mix(base * 0.55, hex(112.0, 120.0, 126.0), 0.45), slab * 0.9);
  return mix(col, hex(196.0, 202.0, 206.0), frame * 0.75);
}

vec3 roof(vec2 xy, vec2 fw, float material, float seed, bool coping) {
  bool glassTower = material > 2.5 && material < 3.5;
  if (coping) return glassTower ? hex(168.0, 174.0, 178.0) : material > 0.5 && material < 1.5 ? hex(150.0, 106.0, 84.0) : hex(226.0, 216.0, 198.0);
  // Tar and silver-coated roofs, a few shades apart.
  vec3 c = glassTower ? hex(140.0, 140.0, 136.0) : mix(hex(122.0, 116.0, 110.0), hex(152.0, 146.0, 138.0), fract(seed * 5.3));
  float gravel = noise(xy * 3.0 + seed * 11.0);
  c *= 0.95 + 0.1 * mix(gravel, 0.5, tiny(0.33, max(fw.x, fw.y)));
  c *= 0.97 + 0.06 * noise(xy * 0.15 + seed * 5.0);
  return c;
}

vec3 facade(float material, float seed, vec2 uv, vec2 fw, float L, float H, vec3 n) {
  vec3 stone = hex(232.0, 222.0, 204.0);
  vec3 darkGlass = skyGlass(hex(34.0, 40.0, 50.0), n, 0.0) * 0.5;
  if (material < 0.5) {
    // Red brick walk-up or prewar apartment house.
    vec3 brick = seed < 0.35 ? hex(192.0, 92.0, 64.0) : seed < 0.7 ? hex(176.0, 82.0, 58.0) : hex(156.0, 74.0, 56.0);
    vec3 wall = brickWall(uv, fw, brick, hex(206.0, 180.0, 160.0), seed);
    return masonry(uv, fw, L, H, wall, stone, darkGlass, 3.05, 2.3, 1.0, 1.55, 0.85, 0.75, seed);
  }
  if (material < 1.5) {
    // Brownstone: chocolate sandstone, tall parlour windows, a heavy dark cornice.
    vec3 wall = mix(hex(112.0, 72.0, 56.0), hex(126.0, 84.0, 64.0), seed);
    wall *= 0.95 + 0.1 * mix(noise(uv * vec2(2.0, 4.0) + seed * 17.0), 0.5, tiny(0.25, fw.y));
    return masonry(uv, fw, L, H, wall, hex(150.0, 106.0, 84.0), darkGlass, 3.3, 2.1, 0.95, 1.85, 0.8, 0.9, seed);
  }
  if (material < 2.5) {
    // Limestone: pale coursed stone, paired windows, a deep cornice.
    vec3 wall = mix(hex(214.0, 200.0, 176.0), hex(226.0, 216.0, 196.0), seed);
    float courses = 1.0 - band(mod(uv.y, 0.6), 0.02, 0.6, fw.y);
    wall *= 1.0 - 0.06 * mix(courses, 0.04 / 0.6, tiny(0.6, fw.y));
    return masonry(uv, fw, L, H, wall, hex(240.0, 232.0, 216.0), darkGlass, 3.2, 1.9, 1.0, 1.7, 0.85, 1.1, seed);
  }
  if (material < 3.5) return curtainWall(uv, fw, n, H, seed);
  // Buff (tan) brick of the postwar slabs, with plain wide windows.
  vec3 brick = seed < 0.5 ? hex(196.0, 160.0, 118.0) : hex(178.0, 138.0, 104.0);
  vec3 wall = brickWall(uv, fw, brick, hex(214.0, 204.0, 186.0), seed);
  return masonry(uv, fw, L, H, wall, hex(206.0, 198.0, 186.0), darkGlass, 2.8, 2.6, 1.5, 1.4, 0.9, 0.5, seed);
}

void main() {
  float L = v_info.x;
  float H = v_info.y;
  float material = v_info.z;
  float seed = v_info.w;
  vec3 n = normalize(v_normal);
  bool isRoof = n.z > 0.5;
  vec2 fw = fwidth(v_uv);

  bool lemon = material > 4.5;
  vec3 flatColor = mix(heightColor(u_stone, H), heightColor(u_soft, H), u_wash);
  float lod = 1.0 - smoothstep(u_lod.x, u_lod.y, length(v_pos.xy));
  float d = lemon ? 1.0 : u_detail * lod;
  vec3 albedo = flatColor;
  if (lemon) {
    albedo = u_lemon;
  } else if (d > 0.001) {
    vec3 tex = isRoof ? roof(v_uv, fw, material, seed, L > 0.5) : facade(material, seed, v_uv, fw, L, H, n);
    // Washed less than the flat city: the street around the address stays vivid, the lemon still leads.
    tex = mix(tex, u_ground, 0.12 * u_wash);
    albedo = mix(flatColor, tex, d);
  }

  // MapLibre's fill-extrusion lighting (fill_extrusion.vertex.glsl), per fragment.
  float colorvalue = dot(albedo, LUMA);
  vec3 color = albedo + 0.03;
  vec3 normalTile = vec3(n.x, -n.y, n.z); // tiles run y south
  float directional = clamp(dot(normalTile, u_lightpos), 0.0, 1.0);
  directional = mix(1.0 - u_lightintensity, max(1.0 - colorvalue + u_lightintensity, 1.0), directional);
  if (!isRoof) {
    float lo = mix(0.7, 0.98, 1.0 - u_lightintensity);
    float t = clamp(v_uv.y / max(H, 0.1), 0.0, 1.0);
    directional *= mix(lo, clamp(pow(H / 150.0, 0.5), lo, 1.0), t);
  }
  vec3 lit = clamp(color * directional * u_lightcolor, mix(vec3(0.0), vec3(0.3), 1.0 - u_lightcolor), vec3(1.0));
  // The flat city is slightly see-through over the paper; facades are solid.
  fragColor = vec4(mix(u_ground, lit, mix(u_opacity, 1.0, d)), 1.0);
}`;
