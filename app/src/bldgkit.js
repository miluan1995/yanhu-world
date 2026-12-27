// module-m4 · M4 generic-building module kit (not landmarks). Own procedural code only, no photo pixels.
// Three archetypes common in 运城, drawn analytically in the wall shader (facades.js applyFacadeAtlas, ?bkit=all):
//   slab   residential 板楼 5–18 F: tile or paint body, window grid with frames + glass, enclosed-balcony columns
//          (solid parapet + glazed band), AC units beside the windows, floor-slab bands, pilaster accents, two-tone top,
//          parapet band at the roof line (the roof kit in roofs.js already adds parapets / water tanks / lift rooms)
//   shop   底商 podium 1–2 F: shop units of 1–2 bays, colour signage band with glyph-like marks (no text), glass
//          storefront or roller shutter, piers; 2nd podium floor = ribbon window
//   low    older 1–4 F (老城 / 平房 / 院落): grey brick (青砖), red brick or render, small windows with dark frames and
//          bars, doors on the ground floor, grey tile coping band, ring-beam lines
// Parameterised per building by footprint (wall length → bays), floors (aAge.y = v at the roof line), floor height
// (aAge.x), shop flag + style (aFac) and the wall colour (vertex colour, facades.json — sampled from the 豆包 F photos).
// Accent / sign / brick colours below are numbers sampled from the 豆包 F/G street photos (local crop board, work/module-m4
// pal.py: k-means wall colours; photos never leave the sandbox). Styles 7–12 (curtain wall, industrial, school, hospital,
// mall, civic) keep the r12 atlas — they are not generic buildings.
// LOD: every feature is a filtered box (fwidth); below ~2.5 px per cell the cell fades to its analytic average, so the
// far city keeps the mean colour without shimmer. Near the camera (north world, ≤ KIT_R m) the AC units are real
// instanced boxes (one InstancedMesh, rebuilt as the camera moves) at exactly the cells the shader paints them.
// URL: ?bkit=off|slice|all (1 = all, 0 = off). ?kit= belongs to the ?streets=1 street kit (?kit=0 turns that off) and no longer
// touches the building kit; only the unambiguous legacy values ?kit=slice / ?kit=all are still read here.
import * as THREE from 'three';

const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
// modes: 'all' (every generic building, north world + city LOD0), 'slice' (only the vertical-slice street, user 14:57: test
// in situ on one street first — 红旗街 F1, buildings within 40 m of its OSM centrelines), 'off' (r12 atlas = main).
// r1 gate: street_noon / temple_noon main↔all .091 / .078 > .015 (the intended facade change itself) → 'all' is opt-in.
export const KIT_DEFAULT = 'all';   // a1-one-view: main's player default for everyone (?kit=slice for the old F1 slice)   // 普通玩家默认全城启用模块立面，门禁镜头维持垂直切片不变
const KL = Q.get('kit'), KQ = (Q.get('bkit') ?? (KL === 'slice' || KL === 'all' ? KL : null) ?? KIT_DEFAULT);
export const KIT_MODE = KQ === '1' || KQ === 'all' ? 'all' : KQ === 'slice' ? 'slice' : 'off';
export const KIT = KIT_MODE !== 'off';
// slice streets: roads.json n regex (?bslice=红旗 overrides, for rolling the slice street by street), centroid distance m
export const KIT_SLICE = { roads: new RegExp(Q.get('bslice') || '红旗|解放|河东|人民'), dist: 40 };   // module-m4c/PR #121: + 人民南路
const KIT_R = +(Q.get('kitr') || 220), AC3D = Q.get('kitac') !== '0';

// sRGB hex sampled from the crop board (pal.py → palette.json), ×1.2 shading compensation 【估】 where marked *
export const KIT_PAL = {
  acc: ['#e3ddd2', '#cdc1b3', '#c09c8e', '#7d5a52', '#b4ada3', '#dcd3c2', '#9a8a7c', '#d9d8d6'],   // light trim, tan*, salmon*, brick*, greige*, cream, taupe, white tile
  sign: ['#8a1d22', '#8a1d22', '#a5302a', '#24508f', '#c49a2a', '#2f6e47', '#e4e1da', '#3a3c3e'],   // shop palette: sign reds (#731c21, #851019), blue, yellow, green, white, black
  low: ['#8f8d86', '#9a6450', '#b19269', '#c7c0b2', '#dcdcd6'],   // grey brick (#807769*), red brick (#885148*), yellow brick (#b19269), render (#c7c0b2), lime-wash white (#dadfde, low board k-means 17 %)
};
// module-m4e: per-street palettes (?bspal=0 = m4d: one global kit palette). Numbers from k-means of facade crops of each street's
// own 豆包 photos (work/module-m4e/pal_street.py, crops local only): body = lit wall clusters (L > 45) as 8 weighted slots, low =
// [grey brick, red brick, tan/yellow, render, white] like KIT_PAL.low. Red brick desaturated to half chroma (#9a6450 C 28 → #886b61
// C 14; photo red-brown lows read C 7–10, hdeye2's right block was the saturated #9a6450), yellow brick → the photos' tan.
export const KIT_SPAL = Q.get('bspal') !== '0';
export const KIT_STREETS = ['红旗', '解放', '河东', '人民'];
const LOW_DESAT = ['#8f8d86', '#886b61', '#b19269', '#c7c0b2', '#dcdcd6'];   // non-slice / unknown street: only the red brick changes
const STREET_PAL = {
  红旗: { body: ['#a89585', '#a89585', '#a89585', '#c3b8a7', '#c3b8a7', '#79716d', '#79716d', '#e6e2dc'],   // F1 01/02/05: tan, cream, warm grey, white
          low: ['#807971', '#886b61', '#bba58c', '#c7c0b2', '#dcdcd6'] },                                    // F1 04 low block: grey, red-brown, tan
  解放: { body: ['#95918e', '#95918e', '#95918e', '#787677', '#787677', '#b3b1ae', '#b3b1ae', '#e0ddd8'],   // F3 01/03/04/05: neutral greys (C ≤ 3)
          low: ['#8d857f', '#886b61', '#b3ab9f', '#c3bdbd', '#e6e4e0'] },                                    // F3 03/05: grey, red-brown, greige, render, white
  河东: { body: ['#b7b2a5', '#b7b2a5', '#9c938b', '#9c938b', '#83736f', '#83736f', '#83736f', '#e5e9e9'],   // F2 01/02 + G13 G9-02: stone, greige, red-brown tile
          low: ['#85837f', '#886b61', '#c9a68a', '#c7c0b2', '#dcdcd6'] },                                    // F2 02 low row: grey, red-brown, warm tan
  人民: { body: ['#d4cbb9', '#cbc1ae', '#b8b9ba', '#b8b9ba', '#c5c3be', '#aeb6be', '#dad4c6', '#e2dfd8'],   // PR #121 人民南路实景：米黄/暖米白/浅灰石材/冷灰蓝玻璃
          low: ['#9b9891', '#a89d8e', '#c7baa4', '#cfcac0', '#e0ded8'] },
};

const KIT_GLSL1 = /* glsl */`
uniform vec3 uKitAcc[8]; uniform vec3 uKitSign[8]; uniform vec3 uKitLow[25]; uniform vec3 uKitBody[32];   // m4e/PR121: low ×5 groups (0 global, 1–4 streets), body ×4 streets
uint kH(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
int kI(float x) { return int(floor(x + 0.5)); }   // r2: round — the per-building seed is an interpolated varying (523.9999 → 523 flipped the hash per pixel)
float kR(float i, float j, float s, float k) {
  uint a = uint(kI(i) + 4096) * 747796405u + uint(kI(j) + 4096) * 2891336453u + uint(kI(s)) * 277803737u + uint(kI(k)) * 1664525u;
  return float(kH(a) >> 8u) / 16777216.0; }
float kL(float x, float lo, float hi, float w) { return smoothstep(lo - w, lo + w, x) * (1.0 - smoothstep(hi - w, hi + w, x)); }
float kB(vec2 f, vec4 r, vec2 w) { return kL(f.x, r.x, r.z, w.x) * kL(f.y, r.y, r.w, w.y); }
// thin line: fades out once it is under ~1 px wide (r2: sub-pixel lines aliased into moiré / barcode noise)
float kT(float x, float lo, float hi, float w) { return kL(x, lo, hi, w) * (1.0 - smoothstep(hi - lo, 2.5 * (hi - lo), w)); }
vec3 kGlass(vec2 f, float y0, float y1, float h) {   // reflective glass: sky gradient + per-window tone + soft diagonal sheen
  float t = clamp((f.y - y0) / max(y1 - y0, 1e-3), 0.0, 1.0);
  vec3 g = mix(vec3(0.075, 0.095, 0.12), vec3(0.25, 0.33, 0.42), t);
  vec3 drape = mix(vec3(0.38, 0.34, 0.28), vec3(0.32, 0.34, 0.36), step(0.55, fract(h * 13.7)));
  g = mix(g, drape, step(h, 0.38) * 0.48);                            // curtains / blinds behind ~38 % of windows
  g *= mix(0.84, 1.18, fract(h * 7.31));
  float sh = 1.0 - smoothstep(0.0, 0.08, abs(f.x - 0.25 - (f.y - y0) * 0.6)); return g + sh * 0.045; }   // r2: edge0 < edge1 (reversed smoothstep is undefined)
// returns albedo (linear) in rgb, glass mask in a. fu = (bays, floors) facade uv, body = wall colour (linear),
// A = aAge (metres per v, v at the roof line, seed), st = style, shop = 1 for 底商
vec4 kitFacade(vec2 fu, vec3 body, vec3 A, float st, float shop, float sp) {   // sp: street palette 1–4 (KIT_STREETS), ≤ 0 = global
  int sg = sp > 0.5 && sp < 4.5 ? int(sp + 0.5) : 0;
  vec2 cell = floor(fu), f = fract(fu), dfu = fwidth(fu), w = max(dfu * 0.75, vec2(1e-4));   // r2: derivatives only here (uniform flow)
  float seed = A.z, hm = max(A.x, 2.5), ci = cell.x, cj = cell.y;
  float nF = max(A.y - shop * max(4.3 - hm, 0.0) / hm, 1.0);         // aAge.y = h / floor height; a shop row is ~4.3 m tall
  float far = smoothstep(0.16, 0.42, max(w.x, w.y));                 // r2: cell 6 → 2.4 px → average (was 3.3 → 1.5 px)
  float b1 = kR(0.0, 0.0, seed, 1.0), b2 = kR(0.0, 0.0, seed, 2.0), b3 = kR(0.0, 0.0, seed, 3.0), b4 = kR(0.0, 0.0, seed, 4.0);
  float b5 = kR(0.0, 0.0, seed, 5.0), b6 = kR(0.0, 0.0, seed, 6.0), b7 = kR(0.0, 0.0, seed, 7.0);
  if (sg > 0) body = uKitBody[(sg - 1) * 8 + int(kR(0.0, 0.0, seed, 21.0) * 7.99)] * (0.94 + 0.12 * kR(0.0, 0.0, seed, 22.0));   // m4e per-street body
  vec3 acc = uKitAcc[int(b7 * 7.99)];
  bool low = st > 4.5 || nF < 4.5;
  bool pod = shop > 0.5 && (cj < 0.5 || (nF < 2.3 && cj < 1.5)) && cj > -0.5;
  vec3 col = body * 0.86; float glass = 0.0; vec3 avg = col;
  if (cj < -0.5) {                                                    // skirt below ground (v < 0)
    return vec4(body * 0.5, 0.0);
  }
  if (pod) {                                                          // ---- shop podium ----
    float uw = b5 < 0.5 ? 1.0 : 2.0, u = floor(ci / uw), lx = (ci - u * uw + f.x) / uw;
    float hs = kR(u, cj, seed, 22.0), ty = kR(u, cj, seed, 23.0);
    vec3 sc = uKitSign[int(hs * 7.99)], pier = mix(body, vec3(0.42, 0.41, 0.39), 0.45) * 0.9;
    vec2 wl = vec2(w.x / uw, w.y);
    if (nF < 1.75) { f.y = clamp(fu.y / nF, 0.0, 1.0); wl.y = w.y / nF; cj = 0.0; }   // one-storey shop: whole wall = shop row
    if (cj < 0.5) {
      vec3 sf;
      float gl = 0.0;
      if (ty < 0.62) { sf = mix(vec3(0.05, 0.045, 0.04), vec3(0.16, 0.13, 0.10), smoothstep(0.03, 0.7, f.y));   // lit interior behind glass
        sf = mix(sf, vec3(0.42, 0.42, 0.40), max(kT(fract(lx * 3.0), 0.0, 0.035, wl.x * 3.0), kT(f.y, 0.62, 0.66, wl.y)) * (1.0 - far)); gl = 1.0; }
      else if (ty < 0.87) { sf = vec3(0.36, 0.37, 0.37) * (0.86 + 0.14 * step(0.5, fract(f.y * hm / 0.09)) * (1.0 - far)); }
      else { float up = step(0.45, f.y); sf = mix(vec3(0.07, 0.06, 0.05), vec3(0.36, 0.37, 0.37), up); gl = 1.0 - up; }
      float band = kL(f.y, 0.70, 0.97, wl.y), front = kL(f.y, 0.03, 0.68, wl.y) * kL(lx, 0.05, 0.95, wl.x);   // r2: sign 0.9 → 1.1 m
      // glyph-like marks on the sign (no text): 3×3 stroke cells per character, ~0.6 band high
      float nc = max(2.0, floor(3.0 * uw)), cx = (lx - 0.12) / 0.76 * nc, cy = (f.y - 0.74) / 0.19;
      vec2 sub = floor(vec2(fract(cx) * 3.0, cy * 3.0));
      float gly = step(0.0, cx) * step(cx, nc) * kL(cy, 0.0, 1.0, wl.y / 0.19) * kL(fract(cx), 0.12, 0.88, wl.x * nc / 0.76) * (1.0 - smoothstep(0.08, 0.2, wl.x * nc))
        * step(0.45, kR(floor(cx) * 3.0 + sub.x, sub.y + u * 5.0, seed, 24.0));
      vec3 ink = mix(vec3(0.92, 0.9, 0.84), vec3(0.95, 0.78, 0.25), step(0.6, hs)) * (dot(sc, vec3(0.33)) > 0.5 ? 0.08 : 1.0);
      vec3 sgn = mix(sc, ink, gly * 0.8 * (1.0 - far));
      col = pier; col = mix(col, sgn, band); col = mix(col, sf, front); col *= mix(1.0, 0.55, kL(f.y, 0.0, 0.03, wl.y));
      glass = gl * front;
      avg = pier * 0.12 + sc * 0.25 + (ty < 0.62 ? vec3(0.09, 0.08, 0.065) : vec3(0.33)) * 0.58 + vec3(0.02);
    } else {                                                          // 2nd podium floor: ribbon window + small sign
      float rib = kL(f.y, 0.24, 0.80, w.y);
      vec3 g = kGlass(f, 0.24, 0.80, hs); g = mix(g, vec3(0.62), kT(fract(lx * 2.0), 0.0, 0.03, wl.x * 2.0));
      col = mix(body * 0.86, g, rib); glass = rib;
      float tb = kL(f.y, 0.86, 0.97, w.y) * step(0.5, ty); col = mix(col, sc, tb);
      avg = mix(body * 0.86, vec3(0.12), 0.56) * (1.0 - 0.11 * step(0.5, ty)) + sc * 0.11 * step(0.5, ty);
    }
  } else if (low) {                                                   // ---- low / older 1–4 F ----
    float m = kR(0.0, 0.0, seed, 11.0);
    int lb = sg * 5; vec3 wall = (m < 0.3 ? uKitLow[lb] : (m < 0.42 ? uKitLow[lb + 1] : (m < 0.5 ? uKitLow[lb + 2] : (m < 0.64 ? uKitLow[lb + 4] : body)))) * 0.86;   // m4c: + lime-wash white
    wall = max(wall, vec3(0.24, 0.23, 0.21));
    float brick = step(m, 0.5);
    float rowv = 0.065 / hm, row = floor(fu.y / rowv), off = mod(row, 2.0) * 0.5;
    float jw = max(dfu.y / rowv, dfu.x * 3.4 / 0.24) + 1e-4;              // r2: both axes (grazing walls aliased)
    float bf = brick * (1.0 - smoothstep(0.25, 0.6, jw));
    float joint = bf * max(kL(fract(fu.y / rowv), 0.0, 0.14, jw * 0.5), kL(fract(fu.x * 3.4 / 0.24 + off), 0.0, 0.08, jw * 0.5));
    wall *= 1.0 - 0.22 * joint - 0.04 * brick * (1.0 - bf);                 // joints' mean darkening kept when faded
    wall *= 1.0 + 0.2 * (kR(ci * 13.0 + floor(fu.x * 14.0), row, seed, 12.0) - 0.5) * bf;
    float topF = nF - fu.y;                                           // floors below the roof line
    vec3 fr = b3 < 0.5 ? vec3(0.13, 0.09, 0.06) : (b3 < 0.8 ? vec3(0.11, 0.15, 0.13) : vec3(0.62, 0.62, 0.60));
    bool door = cj < 0.5 && mod(ci + floor(b2 * 3.0), 3.0) < 0.5 && nF > 0.9;
    vec4 wr = door ? vec4(0.34, 0.0, 0.66, 0.74) : vec4(0.30, 0.30, 0.70, 0.78);
    float wo = kB(f, wr + vec4(-0.035, -0.03, 0.035, 0.03), w), wi = kB(f, wr, w);
    // m4c: old windows read as dark warm holes (dim interior, dusty single glazing), not sky-blue reflections — the low board
    // palette has ~20 % #271f19 darks and no blue-grey; kGlass sky tone made low ΔE 12.28 (> band 12.21)
    vec3 g = door ? vec3(0.09, 0.075, 0.06) : kGlass(f, wr.y, wr.w, kR(ci, cj, seed, 13.0)) * vec3(0.55, 0.50, 0.45);
    float bars = (cj < 0.5 || b4 < 0.5) && !door ? kT(fract((f.x - 0.3) / 0.4 * 6.0), 0.0, 0.18, w.x * 15.0) * (1.0 - far) : 0.0;
    col = wall; col = mix(col, fr, wo); col = mix(col, g, wi); col = mix(col, vec3(0.16), bars * wi * 0.8);
    glass = door ? 0.0 : wi;
    col = mix(col, wall * 0.78, kT(f.y, 0.0, 0.05, w.y) * step(0.5, cj));               // ring beam
    float cop = kL(topF, 0.0, 0.16, w.y);                                                 // coping band under the roof line
    col = mix(col, b6 < 0.55 ? vec3(0.17, 0.18, 0.185) : wall * 1.12, cop);
    col *= mix(1.0, 0.8, kL(f.y, 0.0, 0.12, w.y) * step(cj, 0.5));                       // plinth
    avg = mix(wall, mix(fr, vec3(0.05, 0.045, 0.04), 0.8), (door ? 0.24 : 0.19) + 0.03) * (1.0 - 0.06 * brick);
  } else {                                                            // ---- residential slab ----
    float P = b1 < 0.35 ? 2.0 : (b1 < 0.75 ? 3.0 : 0.0), off = floor(b2 * 3.0);
    bool bal = P > 0.0 && mod(ci + off, P) < 0.5 && cj > 0.5 && fu.y < nF - 0.3;
    vec3 fr = b3 < 0.65 ? vec3(0.70, 0.71, 0.70) : vec3(0.16, 0.17, 0.18);
    float tile = (st > 0.5 && st < 1.5) || (st > 2.5 && st < 3.5) || b5 < 0.4 ? 1.0 : 0.0;
    vec3 wall = min(body * 0.86, vec3(0.76, 0.74, 0.70));
    float wt = kR(0.0, 0.0, seed, 29.0);
    wall *= mix(vec3(1.04, 0.99, 0.93), vec3(0.94, 0.97, 1.02), wt) * (0.91 + 0.18 * kR(0.0, 0.0, seed, 30.0));
    if (b6 < 0.25 && fu.y > nF - 2.0) wall = acc * 0.86;                                // two-tone top floors
    if (nF >= 4.5 && cj < 1.5) wall = mix(wall * 0.74, vec3(0.28, 0.27, 0.25), 0.38);   // 1-2F granite podium base
    float tw = dfu.x * 3.4 / 0.2 + 1e-4;
    tw = max(tw, dfu.y * hm / 0.1);
    wall *= 1.0 - 0.07 * tile * (1.0 - smoothstep(0.2, 0.6, tw)) * max(kL(fract(fu.x * 3.4 / 0.2), 0.0, 0.08, tw * 0.5), kL(fract(fu.y * hm / 0.1), 0.0, 0.08, tw * 0.5));
    float h = kR(ci, cj, seed, 13.0);
    vec3 c;
    if (bal) {                                                         // enclosed balcony: parapet + glazed band
      float band = kB(f, vec4(0.05, 0.36, 0.95, 0.93), w), par = kB(f, vec4(0.04, 0.0, 0.96, 0.36), w);
      vec3 g = kGlass(f, 0.36, 0.93, h); g = mix(g, fr, kT(fract((f.x - 0.05) / 0.9 * 3.0), 0.0, 0.04, w.x * 3.3) * (1.0 - far));   // r2: 3 lights
      g = mix(g, fr, max(kT(f.y, 0.36, 0.40, w.y), kT(f.y, 0.89, 0.93, w.y)) * (1.0 - far));
      c = mix(wall, mix(acc, wall, 0.35) * 0.95, par); c = mix(c, g, band); c *= mix(1.0, 0.72, kL(f.y, 0.0, 0.035, w.y));
      glass = band;
      avg = mix(mix(wall, acc * 0.95, 0.33), vec3(0.13), 0.52);
    } else {                                                           // window + AC
      float wo = kB(f, vec4(0.20, 0.27, 0.80, 0.84), w), wi = kB(f, vec4(0.23, 0.30, 0.77, 0.81), w);
      vec3 g = kGlass(f, 0.30, 0.81, h);
      g = mix(g, fr, max(kT(f.x, 0.485, 0.515, w.x), kT(f.y, 0.62, 0.65, w.y) * step(b3, 0.65)) * (1.0 - far));   // r2: transom only on light frames
      c = mix(wall, fr, wo); c = mix(c, g, wi);
      c = mix(c, wall * 1.08, kB(f, vec4(0.18, 0.24, 0.82, 0.27), w));                    // sill
      if (cj < 0.5) c *= mix(1.0, 0.62, kL(f.y, 0.0, 0.22, w.y));                         // stone plinth
      float ac = step(h, 0.45) * step(0.5, cj);
      float acb = kB(f, vec4(0.81, 0.06, 0.97, 0.25), w) * ac;
      vec3 acc_ = vec3(0.70, 0.71, 0.69) * (1.0 - 0.35 * kT(fract(f.x * 40.0), 0.0, 0.4, w.x * 40.0) * kB(f, vec4(0.83, 0.09, 0.93, 0.22), w) * (1.0 - far));
      c = mix(c, acc_, acb); c *= 1.0 - 0.45 * kB(f, vec4(0.81, 0.02, 0.97, 0.06), w) * ac;  // unit + shadow under it
      glass = wi;
      avg = mix(wall, vec3(0.12), 0.30) * 0.97 + vec3(0.7) * 0.02 * step(h, 0.45);
    }
    c = mix(c, mix(wall, acc * 0.86, 0.6), kT(f.y, 0.0, 0.035, w.y) * step(0.5, cj) * (bal ? 0.0 : 1.0));   // floor-slab band
    if (nF >= 4.5 && cj >= 0.5 && cj < 1.5) c = mix(c, acc * 0.94, kT(f.y, 0.92, 1.0, w.y));                 // podium cornice
    c *= 1.0 + 0.07 * kT(f.y, 0.95, 1.0, w.y) - 0.16 * kT(f.y, 0.87, 0.95, w.y);                             // drip shadow & cornice highlight
    float pil = step(b4, 0.4) * step(mod(ci, b4 < 0.2 ? 2.0 : 4.0), 0.5) * kT(f.x, 0.0, 0.07, w.x);       // pilaster accent
    c = mix(c, acc * 0.86, pil); avg = mix(avg, acc * 0.86, step(b4, 0.4) * 0.07 / (b4 < 0.2 ? 2.0 : 4.0));
    float topF = nF - fu.y; c = mix(c, acc * 0.9, kL(topF, 0.0, 0.25, w.y)); col = c;
  }
  col = mix(col, avg, far); glass *= 1.0 - far;
  return vec4(col, glass);
}
`;
// det-bldg-1 (?bldg2=1, default off; off = KIT_GLSL1 byte for byte): R1 = G10 sill height, G4 45×95 tile, G1 window recess + sill;
// R2 = reveal faces by ray exit depth + head shadow + contact AO (near only), tile joints box-filtered + per-axis fwidth fade
export const BLDG2 = Q.get('bldg2') !== '0';   // a1b-defaults: on (user 12-08 02:15「还行」for R4); ?bldg2=0 off
const KIT_GLSL2 = KIT_GLSL1.replace(`uniform vec3 uKitAcc[8];`, `vec3 gKitPx = vec3(0.0);   // det-bldg-1: set per pixel before kitFacade (facades.js)
// R2: box-filtered periodic pulse [a, b] over a footprint fw (periods) — exact pixel-area coverage, no grazing moiré
float kPI(float x, float a, float b) { return floor(x) * (b - a) + clamp(fract(x), a, b) - a; }
float kFP(float x, float a, float b, float fw) { fw = max(fw, 1e-4); return (kPI(x + 0.5 * fw, a, b) - kPI(x - 0.5 * fw, a, b)) / fw; }
uniform vec3 uKitAcc[8];`).replace(`    float tw = dfu.x * 3.4 / 0.2 + 1e-4;
    tw = max(tw, dfu.y * hm / 0.1);
    wall *= 1.0 - 0.07 * tile * (1.0 - smoothstep(0.2, 0.6, tw)) * max(kL(fract(fu.x * 3.4 / 0.2), 0.0, 0.08, tw * 0.5), kL(fract(fu.y * hm / 0.1), 0.0, 0.08, tw * 0.5));
`, `    // det-bldg-1 G4 (JGJ 126-2015): 45×95 mm tiles laid landscape, 5.5 mm light-grey joints (pitch 100×50 mm, half bond),
    // 20 mm movement joints at every bay (≤ 3.4 m < 6 m) and every floor; joints' mean kept when the grid fades out
    vec2 tq = vec2(fu.x * 3.4 / 0.1, fu.y * hm / 0.05); tq.x += 0.5 * mod(floor(tq.y), 2.0);
    float tw = max(dfu.x * 3.4 / 0.1, dfu.y * hm / 0.05) + 1e-4, tfade = tile * (1.0 - smoothstep(0.2, 0.6, tw));
    // R2: per-axis footprint (tiles/px); each joint family is box-filtered and fades to its mean coverage as it nears 1 px;
    // vertical joints and tile tone also fade with the row footprint (half-bond row offset aliases first at grazing angles)
    vec2 dtq = vec2(dfu.x * 3.4 / 0.1, dfu.y * hm / 0.05) + 1e-4;
    float fx = 1.0 - smoothstep(0.12, 0.45, max(dtq.x, 0.5 * dtq.y)), fy = 1.0 - smoothstep(0.12, 0.45, dtq.y);
    float jv = mix(0.055, kFP(tq.x, 0.0, 0.055, dtq.x), fx), jh = mix(0.11, kFP(tq.y, 0.0, 0.11, dtq.y), fy);
    float jn = jv + jh - jv * jh;
    float mj = max(kT(f.x, 0.0, 0.02 / 3.4, w.x), kT(f.y, 0.0, 0.02 / hm, w.y));
    vec3 jc = mix(wall, vec3(0.50, 0.50, 0.48), 0.55), tv = wall * (1.0 + 0.06 * min(fx, fy) * (kR(floor(tq.x), floor(tq.y), seed, 31.0) - 0.5));
    wall = mix(wall, mix(wall, jc, 0.16), tile);
    wall = mix(wall, mix(tv, jc, jn), tfade);
    wall = mix(wall, jc * 0.9, mj * tile * (1.0 - far));
`).replace(`      float wo = kB(f, vec4(0.20, 0.27, 0.80, 0.84), w), wi = kB(f, vec4(0.23, 0.30, 0.77, 0.81), w);
      vec3 g = kGlass(f, 0.30, 0.81, h);
      g = mix(g, fr, max(kT(f.x, 0.485, 0.515, w.x), kT(f.y, 0.62, 0.65, w.y) * step(b3, 0.65)) * (1.0 - far));   // r2: transom only on light frames
      c = mix(wall, fr, wo); c = mix(c, g, wi);
      c = mix(c, wall * 1.08, kB(f, vec4(0.18, 0.24, 0.82, 0.27), w));                    // sill
`, `      // det-bldg-1 G10 (GB 50096-2011 5.8.1): opening bottom 0.87 m → glass ≥ 0.90 m above the floor at any storey height
      float y0 = max(0.27, 0.87 / hm), fy = 0.087 / hm;
      vec4 O = vec4(0.20, y0, 0.80, 0.84);
      // G1: frame + glass plane 0.12 m 【估】 behind the wall face (analytic parallax, gKitPx = fu shift per metre of depth)
      vec2 q = f + gKitPx.xy * 0.12 * (1.0 - far);
      float inO = kB(f, O, w), qin = kB(q, O, w), wi = kB(q, vec4(0.23, y0 + fy, 0.77, 0.81), w);
      vec3 g = kGlass(q, y0 + fy, 0.81, h);
      g = mix(g, fr, max(kT(q.x, 0.485, 0.515, w.x), kT(q.y, 0.62, 0.65, w.y) * step(b3, 0.65)) * (1.0 - far));
      // R2: reveal faces found by where the view ray leaves the opening (td = depth 0 wall face … 1 frame plane):
      // soffit (faces down) .40, sill top (faces up) 1.06, jambs .66, all darkening toward the frame (AO ×.70 at full depth);
      // head shadow 0.18 m (0.12 m × tan ~56° sun) ×.50 and 6 cm contact AO round the frame. nk fades R2 to R1 shading from
      // ~60 → ~34 px per bay so the 80 m frame keeps the R1 look.
      float nk = 1.0 - smoothstep(0.012, 0.022, max(w.x, w.y));
      vec2 dq = q - f;
      float tX = q.x < O.x ? (f.x - O.x) / max(-dq.x, 1e-5) : (q.x > O.z ? (O.z - f.x) / max(dq.x, 1e-5) : 2.0);
      float tY = q.y < O.y ? (f.y - O.y) / max(-dq.y, 1e-5) : (q.y > O.w ? (O.w - f.y) / max(dq.y, 1e-5) : 2.0);
      float td = clamp(min(tX, tY), 0.0, 1.0);
      float rk1 = q.y > O.w ? 0.55 : (q.y < O.y ? 1.04 : 0.80), rk2 = (tY < tX ? (q.y > O.w ? 0.40 : 1.06) : 0.66) * mix(1.0, 0.70, td);
      vec3 rv = wall * mix(rk1, rk2, nk);                                                 // reveal: soffit / sill top / jamb
      float lsh = 1.0 - mix(0.35 * smoothstep(O.w - 0.16 / hm, O.w, q.y), 0.50 * smoothstep(O.w - 0.18 / hm, O.w - 0.03 / hm, q.y), nk);   // head shadow
      float ed = min(min(q.x - O.x, O.z - q.x) * 3.4, min(q.y - O.y, O.w - q.y) * hm);   // metres to the opening edge on the frame plane
      lsh *= 1.0 - 0.25 * nk * (1.0 - smoothstep(0.0, 0.06, ed));                          // contact AO
      c = mix(wall, mix(rv, mix(fr, g, wi) * lsh, qin), inO);
      wi *= qin * inO;
      c = mix(c, wall * 1.12, kB(f, vec4(0.18, y0 - 0.06 / hm, 0.82, y0), w));            // G1 sill 0.06 m, projects 0.04 m: lit top
      c *= 1.0 - (0.35 + 0.15 * nk) * kB(f, vec4(0.185, y0 - 0.11 / hm, 0.815, y0 - 0.06 / hm), w);    // and its 0.05 m shadow (R2: ×.50 near)
`);
// det-bldg-1 R3 = M5 weathering (?bldg2=1&bage=1, default off; needs ?bldg2=1 — ?bage=1 alone does nothing; ?age=0 also turns it off).
// Dorsey/Pedersen/Hanrahan SIGGRAPH 1996 "Flow and Changes in Appearance" (method only, written as analytic masks, no particles):
// water off a sill runs down from its two ENDS (not a sheet under the middle); pale "spilled milk" streaks under light sills
// of old blocks; rust under the AC brackets (#7a5a44 【估】); splash-back grime 0.2–0.3 m above each floor band; saturated
// darkening of the base 0.3–1.4 m; streaks on tile are short + sharp, on paint long + diffuse. Spider-Man (GDC19 / DF 2023
// "50 years of rain"): world-space low-frequency grime breaks the tiling; one age knob per building (old heavy, new light).
// Every mask hangs on the kit cell (same sill / AC rect the kit paints), each fades to its analytic cell mean below ~1 px and
// the cell is divided by that mean → a distribution change, facade mean L* kept (far = unchanged).
// 0 texture bytes, 0 draws, 0 tris. aging.js skips its own (misaligned) sill drips + ground splash on kit pixels (gKitAg).
const _bageRaw = Q.get('bage');
const _bage = _bageRaw !== null ? _bageRaw : '2';   // a1b-defaults: R4 ageing by default (user 12-08 02:15); ?bage=1 R3, ?age=0 off
export const BAGE = BLDG2 && ['1', '2', '3'].includes(_bage) && Q.get('age') !== '0';
// det-bldg-1 R4 (?bldg2=1&bage=2, default off; user 12-08 00:33「太干净，两版没啥差别」): visibly 20–30-year-old 运城 blocks at 15 m.
// The mean-preserving rule of R3 is dropped (facade allowed a few L* darker / yellow-greyer). bage=1 stays R3 byte for byte.
export const BAGE2 = BAGE && (_bage === '2' || _bage === '3');
// det-bldg-1 R5 (?bldg2=1&bage=3): R4 + brick / tile weathering (kitAge3) + aging.js grime on old non-kit facades
export const BAGE3 = BAGE2 && _bage === '3';
const KIT_GLSL3 = KIT_GLSL2.replace(`vec3 gKitPx = vec3(0.0);`, `vec3 gKitPx = vec3(0.0);
#define KIT_AG 1
float gKitAg = 0.0;                 // R3: 1 on pixels the kit drew (aging.js then skips its sill drips + ground splash)
vec4 gAgS = vec4(0.0);              // R3: this cell's sill: x0, x1 (cell u), underside (cell v), light sill (1)
float gAgAC = 0.0, gAgT = 0.0, gAgB = 0.0;   // AC unit in this cell, tile wall (1) / brick (.5) / paint (0), floor band below
`).replace(`vec4 kitFacade(vec2 fu, vec3 body, vec3 A, float st, float shop, float sp) {`, `float kVN(vec2 p) { vec2 i = floor(p), u = fract(p); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(kR(i.x, i.y, 0.0, 41.0), kR(i.x + 1.0, i.y, 0.0, 41.0), u.x), mix(kR(i.x, i.y + 1.0, 0.0, 41.0), kR(i.x + 1.0, i.y + 1.0, 0.0, 41.0), u.x), u.y); }
// one vertical streak from a point source: dx across (m), dy below the source (m), half-width sw, length L, spread (paint widens)
float kStk(float dx, float dy, float sw, float L, float spread) {
  float wd = sw * (1.0 + spread * clamp(dy / L, 0.0, 1.0));
  return (1.0 - smoothstep(0.35 * wd, wd, dx)) * smoothstep(0.0, 0.03, dy) * (1.0 - smoothstep(0.35 * L, L, dy)); }
vec3 kitAge(vec3 col, vec2 fu, vec2 dfu, vec3 A, float st, float nF, bool low, float gl) {
  float hm = max(A.x, 2.5), seed = A.z, s0 = kR(0.0, 0.0, seed, 40.0);
  vec2 cell = floor(fu), f = fract(fu), m = vec2(f.x * 3.4, f.y * hm);                // metres inside the kit cell
  // per-building age (hash by archetype/era): 1990s tile .7–1, renovated grey .3–.55, pink tile .55–.85, new high-rise .15–.45,
  // old shophouse / lane .8–1, generic .4–.8; low (1–4 F, older) ≥ .75
  float age = st < 0.5 ? mix(0.4, 0.8, s0) : (st < 1.5 ? mix(0.7, 1.0, s0) : (st < 2.5 ? mix(0.3, 0.55, s0) : (st < 3.5 ? mix(0.55, 0.85, s0) : (st < 4.5 ? mix(0.15, 0.45, s0) : mix(0.8, 1.0, s0)))));
  if (low) age = max(age, mix(0.75, 1.0, s0));
  float pxm = max(dfu.x * 3.4, dfu.y * hm) + 1e-4;                                     // metres per pixel
  vec3 wp = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;             // world position (no new varying)
  vec2 wq = vec2((wp.x + wp.z) / 9.0, wp.y / 6.0);
  float gw = kVN(wq) * 0.65 + kVN(wq * 2.7 + 5.3) * 0.35;                             // world-space low-freq grime 0..1, mean ~.5
  float tl = gAgT, sw = mix(0.10, 0.03, tl), Ls = mix(1.6, 0.45, tl), spr = mix(1.2, 0.15, tl);
  float wall = 1.0 - gl;
  float D = 0.0, Dm = 0.0, W = 0.0, Wm = 0.0, R = 0.0, Rm = 0.0;                     // dark / white / rust and their cell means
  float area = 3.4 * hm;
  if (gAgS.y > gAgS.x) {
    float ys = gAgS.z * hm, I = 0.30 * age * (0.6 + 0.8 * gw);
    float fs = smoothstep(0.6, 1.6, pxm / sw);                                         // streak under ~1 px → its mean
    for (int e = 0; e < 2; e++) {
      float xe = e == 0 ? gAgS.x * 3.4 + 0.02 : gAgS.y * 3.4 - 0.02;                   // just inside each sill end
      float dx = abs(m.x - xe);
      float L0 = Ls * mix(0.6, 1.3, kR(cell.x * 2.0 + float(e), cell.y, seed, 42.0));
      float L1 = Ls * mix(0.6, 1.3, kR(cell.x * 2.0 + float(e), cell.y + 1.0, seed, 42.0));
      float st0 = kStk(dx, ys - m.y, sw, L0, spr);                                     // this floor's sill
      float st1 = (cell.y + 1.0 < nF - 0.5) ? kStk(dx, ys + hm - m.y, sw, L1, spr) : 0.0;   // the floor above's sill (long paint streaks)
      float bnd = mix(1.0, 0.75 + 0.25 * step(0.5, fract(m.y / 0.05)), tl * (1.0 - fs));     // tile: streak broken by the joints
      float sm = I * 1.3 * sw * (1.0 + 0.5 * spr) * 0.65 * L0 / area;                  // analytic cell mean of one streak
      D += mix(max(st0, st1) * I * bnd, sm, fs); Dm += sm;
    }
    // pale "spilled milk" streaks under a light sill of an old block (lime/cement washed out of the sill)
    if (gAgS.w > 0.5 && age > 0.55 && kR(cell.x, cell.y, seed, 43.0) < 0.6) {
      float n = 6.0, xs = (f.x - gAgS.x) / (gAgS.y - gAgS.x) * n, dxw = abs(fract(xs) - 0.5) * (gAgS.y - gAgS.x) * 3.4 / n;
      float Lw = mix(0.12, 0.35, kR(floor(xs), cell.y, seed, 44.0)) * mix(1.0, 0.6, tl);
      float on = step(0.0, xs) * step(xs, n) * step(0.45, kR(floor(xs), cell.y, seed, 45.0));
      float fw = smoothstep(0.6, 1.6, pxm / 0.02), Iw = 0.14 * age;
      float wm = Iw * 0.55 * 1.3 * 0.02 * 1.15 * 0.65 * 0.23 * n / area;
      W = mix(on * kStk(dxw, ys - m.y, 0.02, Lw, 0.3) * Iw, wm, fw); Wm = wm;
    }
  }
  // rust under the two AC bracket legs (kit AC rect u .81–.97, v .06–.25) + a dark condensate trail from the drain
  float acA = (cell.y + 1.0 < nF - 0.3) ? step(kR(cell.x, cell.y + 1.0, seed, 13.0), 0.45) * gAgS.w : 0.0;   // AC of the floor above
  if (gAgAC + acA > 0.0) {
    float ya = 0.06 * hm, Ir = 0.55 * age, fr = smoothstep(0.6, 1.6, pxm / 0.025);
    for (int e = 0; e < 2; e++) {
      float xl = (e == 0 ? 0.84 : 0.94) * 3.4, dx = abs(m.x - xl);
      float Lr = mix(0.35, 0.9, kR(cell.x * 2.0 + float(e), cell.y, seed, 46.0));
      float r = max(gAgAC * kStk(dx, ya - m.y, 0.025, Lr, 0.4), acA * kStk(dx, ya + hm - m.y, 0.025, Lr, 0.4));
      float rm = Ir * 1.3 * 0.025 * 1.2 * 0.65 * Lr / area * max(gAgAC, acA);
      R += mix(r * Ir, rm, fr); Rm += rm;
    }
    float xd = 0.89 * 3.4, Ld = mix(0.5, 1.3, kR(cell.x, cell.y, seed, 47.0)), fd = smoothstep(0.6, 1.6, pxm / 0.04);
    float dr = max(gAgAC * kStk(abs(m.x - xd), ya - m.y, 0.04, Ld, 0.8), acA * kStk(abs(m.x - xd), ya + hm - m.y, 0.04, Ld, 0.8));
    float dm = 0.16 * age * 1.3 * 0.04 * 1.4 * 0.65 * Ld / area * max(gAgAC, acA);
    D += mix(dr * 0.16 * age, dm, fd); Dm += dm;
  }
  // splash-back grime 0.2–0.3 m above the floor band (slab window cells)
  if (gAgB > 0.5) {
    float b0 = 0.035 * hm, hb = mix(0.2, 0.3, kR(cell.x, cell.y, seed, 48.0)), y = m.y - b0;
    float sp = step(0.0, y) * (1.0 - smoothstep(0.0, hb, y)) * smoothstep(0.45, 0.75, kVN(m * vec2(16.0, 22.0) + seed));
    float fsp = smoothstep(0.6, 1.6, pxm / 0.04), Is = 0.16 * age, smn = Is * 0.5 * 0.3 * hb / hm;
    D += mix(sp * Is, smn, fsp); Dm += smn;
  }
  float gwm = 1.0 + 0.10 * age * (gw - 0.5);                                          // world grime, zero mean, breaks tiling
  float comp = (1.0 - Dm - 0.5 * Rm + Wm);                                            // cell mean of (dark, rust ≈ −50 %, white)
  vec3 c = col * (1.0 - D * wall) * gwm;
  c = mix(c, vec3(0.195, 0.102, 0.058) * 1.4, clamp(R, 0.0, 0.6) * wall);             // #7a5a44 rust (linear) 【估】
  c = mix(c, max(c, vec3(0.62, 0.61, 0.58)) * 1.03, W * wall);                       // pale wash toward a light cement grey
  c /= clamp(comp, 0.5, 1.5);
  // base: splash grime 0–0.3 m + saturated (wet-dark) band 0.3–~1.4 m with a noisy top. Replaces aging.js step 3 on kit pixels
  // with about the same integral darkening (~0.18 m·(1−L) at age .65), so the facade mean holds.
  float hM = fu.y * hm, top = 1.25 + 0.3 * kVN(vec2((wp.x + wp.z) / 1.3, 3.0)) - 0.15;
  float sat = smoothstep(0.25, 0.35, hM) * (1.0 - smoothstep(top - 0.12, top + 0.04, hM));
  float spl = 1.0 - smoothstep(0.22, 0.34, hM);
  float ka = mix(0.7, 1.3, age);
  c *= mix(vec3(1.0), vec3(0.86, 0.845, 0.82), sat * ka);
  c *= mix(vec3(1.0), vec3(0.70, 0.66, 0.60), spl * 0.75 * ka * (0.7 + 0.6 * kVN(vec2((wp.x + wp.z) * 3.0, hM * 9.0))));
  return c;
}
vec4 kitFacade(vec2 fu, vec3 body, vec3 A, float st, float shop, float sp) {`).replace(`    glass = door ? 0.0 : wi;
`, `    glass = door ? 0.0 : wi;
    gAgS = door ? vec4(0.0) : vec4(0.265, 0.735, 0.27, 0.0); gAgT = 0.5 * brick;   // R3: low block opening (frame outer) as the sill
`).replace(`    float tile = (st > 0.5 && st < 1.5) || (st > 2.5 && st < 3.5) || b5 < 0.4 ? 1.0 : 0.0;
`, `    float tile = (st > 0.5 && st < 1.5) || (st > 2.5 && st < 3.5) || b5 < 0.4 ? 1.0 : 0.0;
    gAgT = tile;
`).replace(`      float ac = step(h, 0.45) * step(0.5, cj);
`, `      float ac = step(h, 0.45) * step(0.5, cj);
      gAgAC = ac; gAgB = step(0.5, cj); gAgS = vec4(0.18, 0.82, y0 - 0.06 / hm, 1.0);   // R3: same sill / AC rect as painted here
`).replace(`  col = mix(col, avg, far); glass *= 1.0 - far;
`, `  col = mix(col, avg, far); glass *= 1.0 - far;
  gKitAg = 1.0; col = kitAge(col, fu, dfu, A, st, nF, low, glass);                    // R3 M5 weathering
`);

// R4 GLSL = R3 with: streak / rust / splash / world-grime gains ×2–3 and longer paint streaks, no mean compensation, plus kitAge2:
// per-building colour family + fade (米黄涂料 / 白面砖 / 灰面砖 / 浅粉 / 旧水泥灰, ~22 % renovated & fresh), eave run-off band 1–3 m,
// 1 m yellow tide + salt crust at the base, repainted patches, and shader-drawn clutter: protruding burglar cages (Ø18 mm bars
// at 0.11 m, stainless or rusty, with cast shadow), clothes racks with hanging clothes, drain pipes, extra AC units (3D boxes
// added at the same cells in kitProps). Every element is exact box-filtered in metres (kSg), so sub-pixel parts average out
// instead of aliasing (no moiré at 80 m / night). 0 texture bytes, 0 draws; extra 3D AC instances = the same 12-tri InstancedMesh.
const KIT_GLSL4 = KIT_GLSL3.replace(`float gAgAC = 0.0, gAgT = 0.0, gAgB = 0.0;`, `float gAgAC = 0.0, gAgT = 0.0, gAgB = 0.0, gAgP = 0.0, gAgBal = 0.0;   // R4: + podium / balcony cell`)
  .replace(`float ys = gAgS.z * hm, I = 0.30 * age`, `float ys = gAgS.z * hm, I = 0.22 * age`)
  .replace(`Ls = mix(1.6, 0.45, tl)`, `Ls = mix(1.0, 0.35, tl)`)
  .replace(`Ir = 0.55 * age`, `Ir = 0.36 * age`)
  .replace(`Is = 0.16 * age`, `Is = 0.30 * age`)
  .replace(`float gwm = 1.0 + 0.10 * age * (gw - 0.5);`, `float gwm = 1.0 + 0.30 * age * (gw - 0.5);`)
  .replace(`  c /= clamp(comp, 0.5, 1.5);
`, `  // R4: no mean compensation (the facade is allowed to get darker)
`)
  .replace(`  if (pod) {                                                          // ---- shop podium ----`, `  gAgP = pod ? 1.0 : 0.0;
  if (pod) {                                                          // ---- shop podium ----`)
  .replace(`    if (bal) {                                                         // enclosed balcony: parapet + glazed band`, `    gAgBal = bal ? 1.0 : 0.0;
    if (bal) {                                                         // enclosed balcony: parapet + glazed band`)
  .replace(`vec4 kitFacade(vec2 fu, vec3 body, vec3 A, float st, float shop, float sp) {   // sp:`, `float kSg(float x, float a, float b, float pw) { pw = max(pw, 1e-4); return (clamp(x + 0.5 * pw, a, b) - clamp(x - 0.5 * pw, a, b)) / pw; }   // exact box-filtered [a,b]
float kBx(vec2 m, vec4 r, vec2 pw) { return kSg(m.x, r.x, r.z, pw.x) * kSg(m.y, r.y, r.w, pw.y); }
float kAgeOf(float seed, float st, bool low) { float s0 = kR(0.0, 0.0, seed, 40.0);
  float age = st < 0.5 ? mix(0.4, 0.8, s0) : (st < 1.5 ? mix(0.7, 1.0, s0) : (st < 2.5 ? mix(0.3, 0.55, s0) : (st < 3.5 ? mix(0.55, 0.85, s0) : (st < 4.5 ? mix(0.15, 0.45, s0) : mix(0.8, 1.0, s0)))));
  if (low) age = max(age, mix(0.75, 1.0, s0));
  return mix(age, 0.10, step(kR(0.0, 0.0, seed, 60.0), 0.22) * step(st, 4.5)); }   // ~22 % renovated / repainted: fresh
vec3 kitAge2(vec3 col, vec2 fu, vec2 dfu, vec3 A, float st, float nF, bool low, inout float gl) {
  float hm = max(A.x, 2.5), seed = A.z;
  vec2 cell = floor(fu), f = fract(fu), m = vec2(f.x * 3.4, f.y * hm), pw = vec2(dfu.x * 3.4, dfu.y * hm) + 1e-4;
  vec3 wp = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition; float wh = wp.x + wp.z, hM = fu.y * hm;
  float age = kAgeOf(seed, st, low), ren = step(age, 0.11), wall = 1.0 - gl, pod = gAgP;
  // 1 per-building colour family (linear of sRGB #d4c39e 米黄 / #dcdad3 白面砖 / #a8a6a0 灰面砖 / #d4b3a6 浅粉 / #96928a 旧水泥) + fade
  float fh = kR(0.0, 0.0, seed, 61.0);
  vec3 fam = fh < 0.30 ? vec3(0.66, 0.54, 0.34) : (fh < 0.50 ? vec3(0.72, 0.70, 0.65) : (fh < 0.66 ? vec3(0.50, 0.49, 0.46) : (fh < 0.80 ? vec3(0.66, 0.45, 0.38) : vec3(0.47, 0.45, 0.41))));
  vec3 lw = vec3(0.2126, 0.7152, 0.0722); float lc = dot(col, lw), lf = dot(fam, lw);
  vec3 rc = fam * (mix(lc, lc * lf / 0.45, 0.45) / lf);                              // family hue, luminance pulled 45 % toward the family
  float kf = 0.70 * wall * (1.0 - pod);
  vec3 c = mix(col, rc, kf);
  float bF = mix(0.84, 1.06, kR(0.0, 0.0, seed, 62.0)) * mix(1.04, 0.86, age);       // per-building brightness, old darker
  float lc2 = dot(c, lw);
  c = mix(c, mix(vec3(lc2), c, mix(1.15, 0.55, age)) * bF, wall * (1.0 - 0.5 * pod)); // faded (desat) old / fresh renovated
  c = mix(c, c * vec3(1.03, 1.0, 0.90), 0.6 * age * wall);                           // yellow-grey dust cast
  if (pod < 0.5) {
    // 2a eave / parapet run-off: dark band 1–3 m under the roof line, streaky (column noise), stronger on old blocks
    float tM = (nF - fu.y) * hm;
    float Lb = mix(1.0, 3.0, kVN(vec2(wh * 0.35, seed))) * mix(0.6, 1.25, kVN(vec2(wh * 2.4, 7.0)));
    float sk = mix(mix(0.45, 1.0, kVN(vec2(wh * 4.0, tM * 0.35))), 0.72, smoothstep(0.04, 0.12, pw.x));
    float ev = step(-0.05, tM) * (1.0 - smoothstep(0.25 * Lb, Lb, tM)) * sk;
    c *= 1.0 - 0.22 * age * ev * vec3(1.0, 1.02, 1.06);
    // 2b base: yellow tide 0–~1 m (泛黄) + pale salt crust (泛碱) along its noisy top
    float top = 0.75 + 0.45 * kVN(vec2(wh / 1.7, seed + 3.0));
    float tide = 1.0 - smoothstep(top - 0.15, top + 0.03, hM);
    c *= mix(vec3(1.0), vec3(0.80, 0.74, 0.58), tide * mix(0.5, 1.0, age) * wall);
    float crust = kSg(hM, top - 0.05, top + 0.04, pw.y) * smoothstep(0.35, 0.7, kVN(vec2(wh * 3.0, 1.0)));
    c = mix(c, vec3(0.62, 0.60, 0.54), crust * 0.55 * age * wall);
    // 2c repainted patches (paint walls) / replaced-tile patches (tile walls): facade-metre blocks 1.2–3.5 m, ~30 % active
    vec2 pm = vec2(fu.x * 3.4, hM), pc = floor(pm / vec2(2.3, 1.7));
    float pa = step(kR(pc.x, pc.y, seed, 66.0), 0.30 * smoothstep(0.3, 0.6, age));
    vec2 pl = pm - pc * vec2(2.3, 1.7);
    vec4 pr = vec4(0.2 + 0.6 * kR(pc.x, pc.y, seed, 67.0), 0.2 + 0.4 * kR(pc.x, pc.y, seed, 68.0), 1.5 + 0.8 * kR(pc.x, pc.y, seed, 69.0), 1.0 + 0.7 * kR(pc.x, pc.y, seed, 70.0));
    float pb = pa * kBx(pl, pr, pw) * wall;
    c *= mix(vec3(1.0), mix(vec3(1.10, 1.08, 1.04), vec3(0.86, 0.85, 0.82), step(0.5, kR(pc.x, pc.y, seed, 71.0))), pb * mix(0.55, 1.0, 1.0 - gAgT * 0.4));
  }
  // 3 clutter on window cells (gAgS = this cell's sill; slab w = 1, low w = 0)
  bool win = gAgS.y > gAgS.x && pod < 0.5;
  float x0 = gAgS.x * 3.4, x1 = gAgS.y * 3.4, ys = gAgS.z * hm, yt = (gAgS.w > 0.5 ? 0.86 : 0.80) * hm;
  // 3a drain pipe at the left edge of every 2nd/3rd bay (grey PVC or old cast iron), collars every floor, damp stain beside it
  float Pp = kR(0.0, 0.0, seed, 72.0) < 0.5 ? 2.0 : 3.0;
  if (pod < 0.5 && mod(cell.x + floor(kR(0.0, 0.0, seed, 73.0) * 3.0), Pp) < 0.5 && age > 0.25 && fu.y < nF - 0.02) {
    vec3 pcol = kR(0.0, 0.0, seed, 74.0) < 0.6 ? vec3(0.50, 0.50, 0.47) : vec3(0.13, 0.12, 0.11);
    float pp = kSg(m.x, 0.06, 0.17, pw.x), col_ = kSg(m.x, 0.045, 0.185, pw.x) * kSg(m.y, 0.0, 0.06, pw.y);
    c *= 1.0 - 0.30 * kSg(m.x, 0.17, 0.21, pw.x) * wall;                              // shadow right of the pipe
    c *= 1.0 - 0.25 * age * kSg(m.x, 0.0, 0.30, pw.x) * (1.0 - pp) * wall;             // damp stain beside it
    c = mix(c, pcol * (0.9 + 0.2 * kSg(m.x, 0.08, 0.11, pw.x)), max(pp, col_));
  }
  if (win) {
    // 3b extra AC units (left of the window; 3D boxes at the same cells in kitProps), yellowed plastic, louvres, shadow + rust
    float h2 = kR(cell.x, cell.y, seed, 65.0);
    float ac2 = (gAgS.w > 0.5 && cell.y > 0.5 && h2 < 0.10 + 0.40 * age) ? 1.0 : 0.0;
    if (ac2 > 0.5) {
      vec4 ar = vec4(0.02 * 3.4, 0.06 * hm, 0.18 * 3.4, 0.25 * hm);
      float ab = kBx(m, ar, pw);
      vec3 acl = vec3(0.66, 0.64, 0.57) * mix(0.8, 1.0, kR(cell.x, cell.y, seed, 75.0)) * (1.0 - 0.3 * kFP(m.x / 0.025, 0.0, 0.4, pw.x / 0.025) * kBx(m, ar + vec4(0.06, 0.08, -0.25, -0.06), pw));
      c *= 1.0 - 0.45 * kBx(m, vec4(ar.x, ar.y - 0.12, ar.z, ar.y), pw);              // shadow under it
      float rs = max(kStk(abs(m.x - ar.x - 0.08), ar.y - m.y, 0.025, 0.7, 0.4), kStk(abs(m.x - ar.z + 0.08), ar.y - m.y, 0.025, 0.6, 0.4));
      c = mix(c, vec3(0.195, 0.102, 0.058) * 1.4, 0.6 * age * rs * mix(1.0, 0.3, smoothstep(0.02, 0.05, pw.x)));
      c = mix(c, acl, ab);
    }
    // 3c protruding burglar cage (防盗窗): old blocks, low floors almost always, upper floors by age
    float cg = kR(cell.x, cell.y, seed, 63.0);
    float cage = (age > 0.35 && (cell.y < 3.5 || gAgS.w < 0.5 ? cg < 0.85 : cg < 0.55 * age)) ? 1.0 : 0.0;
    if (cage > 0.5) {
      bool rusty = kR(cell.x, cell.y, seed, 76.0) < age - 0.35;
      vec3 bc = rusty ? vec3(0.14, 0.085, 0.06) : vec3(0.60, 0.61, 0.61);
      vec4 R = vec4(x0 - 0.05, ys - 0.03, x1 + 0.05, yt + 0.02);
      float inR = kBx(m, R, pw);
      float bars = kFP(m.x / 0.11, 0.0, 0.018 / 0.11, pw.x / 0.11);                    // Ø18 mm uprights at 0.11 m (GB 50096 5.6.2)
      float rails = max(max(kSg(m.y, R.y, R.y + 0.03, pw.y), kSg(m.y, R.w - 0.03, R.w, pw.y)), kSg(m.y, 0.5 * (R.y + R.w) - 0.015, 0.5 * (R.y + R.w) + 0.015, pw.y));
      float edge = max(kSg(m.x, R.x, R.x + 0.03, pw.x), kSg(m.x, R.z - 0.03, R.z, pw.x));
      float bk = clamp(max(max(bars, rails), edge), 0.0, 1.0) * inR;
      vec2 so = vec2(-0.05, 0.10);                                                      // cast shadow on the wall / glass behind (sun up-right)
      float sb = clamp(max(kFP((m.x + so.x) / 0.11, 0.0, 0.018 / 0.11, pw.x / 0.11), kSg(m.y + so.y, R.y, R.y + 0.03, pw.y)), 0.0, 1.0) * kBx(m + so, R, pw);
      c *= 1.0 - 0.35 * sb * (1.0 - bk);
      c *= 1.0 - 0.35 * kBx(m, vec4(R.x, R.y - 0.12, R.z, R.y), pw);                   // cage floor shadow on the wall below
      c = mix(c, bc, bk);
      gl *= 1.0 - bk;
    }
    // 3d clothes rack under the window head with a few hanging clothes (old blocks)
    if (age > 0.4 && kR(cell.x, cell.y, seed, 64.0) < 0.35 * age) {
      float yr = yt - 0.06, rod = kSg(m.y, yr - 0.012, yr + 0.012, pw.y) * kSg(m.x, x0 - 0.1, x1 + 0.1, pw.x);
      float k = floor((m.x - x0) / 0.36), lx = m.x - x0 - k * 0.36;
      float on = step(0.0, k) * step(k, (x1 - x0) / 0.36 - 1.0) * step(kR(cell.x * 8.0 + k, cell.y, seed, 77.0), 0.65);
      float Lc = mix(0.35, 0.75, kR(cell.x * 8.0 + k, cell.y, seed, 78.0));
      float cl = on * kSg(lx, 0.05, 0.31, pw.x) * kSg(m.y, yr - Lc, yr, pw.y);
      float ci = kR(cell.x * 8.0 + k, cell.y, seed, 79.0);
      vec3 cc = ci < 0.25 ? vec3(0.45, 0.06, 0.05) : (ci < 0.5 ? vec3(0.06, 0.12, 0.30) : (ci < 0.75 ? vec3(0.62, 0.62, 0.60) : (ci < 0.88 ? vec3(0.05, 0.05, 0.05) : vec3(0.40, 0.30, 0.12))));
      c *= 1.0 - 0.30 * on * kSg(lx + 0.05, 0.05, 0.31, pw.x) * kSg(m.y + 0.08, yr - Lc, yr, pw.y) * (1.0 - cl);
      c = mix(c, cc * (0.85 + 0.3 * smoothstep(yr - Lc, yr, m.y)), cl);
      c = mix(c, vec3(0.45, 0.46, 0.46), rod);
      gl *= 1.0 - max(cl, rod);
    }
  }
  return c;
}
vec4 kitFacade(vec2 fu, vec3 body, vec3 A, float st, float shop, float sp) {   // sp:`)
  .replace(`  gKitAg = 1.0; col = kitAge(col, fu, dfu, A, st, nF, low, glass);                    // R3 M5 weathering
`, `  gKitAg = 1.0; col = kitAge(col, fu, dfu, A, st, nF, low, glass);                    // R3 M5 weathering
  col = kitAge2(col, fu, dfu, A, st, nF, low, glass);                                 // R4 visible age + clutter
`);
// det-bldg-1 R5 (?bldg2=1&bage=3, default off; bage=2 = R4 byte for byte; user 12-08 02:16「红砖还是太干净」): old 1980s–90s 运城
// red / grey brick (bm.bay_low_brick) and brick-like tile walls read weathered and dirty — per course + per brick colour
// (over-fired dark / pale bricks, clusters of soot-dark brick), mortar darkened + eroded (shadow under each course), soot under
// windows + coal-stove smudges above window heads, rain-wash vertical streaks (dark dirt / washed-clean), base grime band
// 0.8–1.2 m, efflorescence (white salt bloom, strongest in the joints — 运城 is a salt-lake city), cement patch repairs,
// spalled (face-lost) bricks / fallen tiles, faded whitewash on some low blocks (R5b: slogans dropped), and an age-scaled grime
// film so old blocks sit L* −3…−8 below main at street distance. R4's family recolour keeps hue only (no luminance pull,
// which lifted the 15 m slab +1 L* in R4) and leaves brick walls their brick colour. Every element is box-filtered in metres
// or fades to its analytic mean under ~1 px (no moiré at 80 m). Same rule: 0 texture bytes, 0 draws, 0 new programs.
const KIT_GLSL5 = KIT_GLSL4
  .replace(`  vec3 rc = fam * (mix(lc, lc * lf / 0.45, 0.45) / lf);                              // family hue, luminance pulled 45 % toward the family
  float kf = 0.70 * wall * (1.0 - pod);`, `  vec3 rc = fam * (lc / lf);                                                          // R5: family hue only (no luminance pull)
  float kf = 0.70 * wall * (1.0 - pod) * (1.0 - step(0.25, gAgT) * step(gAgT, 0.75));   // R5: brick keeps its brick colour`)
  .replace(`vec4 kitFacade(vec2 fu, vec3 body, vec3 A, float st, float shop, float sp) {   // sp:`, `vec3 kitAge3(vec3 c, vec2 fu, vec2 dfu, vec3 A, float st, float nF, bool low, float gl) {
  if (gAgP > 0.5) return c;                                                           // shop podium: untouched
  float hm = max(A.x, 2.5), seed = A.z;
  vec2 cell = floor(fu), f = fract(fu), m = vec2(f.x * 3.4, f.y * hm), pw = vec2(dfu.x * 3.4, dfu.y * hm) + 1e-4;
  float hM = fu.y * hm, xm = fu.x * 3.4, tM = (nF - fu.y) * hm, pxm = max(pw.x, pw.y);
  float age = kAgeOf(seed, st, low), wall = 1.0 - gl;
  float brk = step(0.25, gAgT) * step(gAgT, 0.75), tl = step(0.75, gAgT);
  float bw = wall * max(brk, 0.65 * tl);                                              // brick-ness (tile walls get most of it)
  float dk = mix(0.75, 1.0, brk);                                                     // dirt strength: brick > tile/paint
  // A grime film (coal-era soot + dust), age-scaled
  c *= 1.0 - (0.12 + 0.06 * brk) * age * wall;                                       // R5b: .05/.10 → .12/.18 (L* −3…−8 on old blocks)
  // B per course / per brick colour: 240×53 brick at 0.24 × 0.065 m (tile 0.10 × 0.05 m), half bond
  vec2 bp = brk > 0.5 ? vec2(0.24, 0.065) : vec2(0.10, 0.05);
  float row = floor(hM / bp.y), bx = xm / bp.x + 0.5 * mod(row, 2.0), bi = floor(bx);
  float fb = 1.0 - smoothstep(0.35, 0.8, max(pw.x / bp.x, pw.y / bp.y));            // unit detail → its mean under ~1 px
  float hb1 = kR(bi, row, seed, 81.0), hb2 = kR(bi, row, seed, 82.0), hr = kR(row, 0.0, seed, 83.0);
  float sp_ = step(hb2, 0.05 * age);                                                   // spalled unit (face lost): dark, rough
  vec3 pb = vec3(1.0 + 0.10 * (hr - 0.5) + 0.26 * (hb1 - 0.5));
  pb *= hb2 > 0.05 * age && hb2 < 0.13 ? vec3(0.64, 0.56, 0.52) : (hb2 > 0.93 ? vec3(1.17, 1.15, 1.05) : vec3(1.0));   // over-fired / pale
  pb = mix(pb, (brk > 0.5 ? vec3(0.70, 0.60, 0.56) : vec3(0.62, 0.62, 0.60)) * (0.85 + 0.3 * kVN(vec2(xm, hM) * 30.0)), sp_);
  float pbM = 1.0 - 0.08 * 0.40 + 0.07 * 0.16 - 0.05 * age * 0.36;                    // analytic mean of pb (luma)
  c *= mix(vec3(1.0), mix(vec3(pbM), pb, fb), bw);
  // clusters of sooted / weathered bricks 0.4–2 m (survive to mid distance)
  float bl = kVN(vec2(xm / 0.9, hM / 0.6) + seed) * 0.6 + kVN(vec2(xm / 2.6, hM / 1.8) + seed * 1.7) * 0.4;
  c *= 1.0 - 0.24 * bw * age * smoothstep(0.42, 0.78, bl);
  // C mortar darkened + eroded: soot in every joint, recessed shadow in the top half of each bed joint (box-filtered pulses)
  float jh = kFP(hM / bp.y, 0.0, 0.14, pw.y / bp.y), jv = kFP(bx, 0.0, brk > 0.5 ? 0.06 : 0.055, pw.x / bp.x);
  float jt = jh + jv - jh * jv, je = kFP(hM / bp.y, 0.07, 0.14, pw.y / bp.y);
  c *= 1.0 - bw * age * (mix(0.16, 0.30, brk) * jt + 0.22 * brk * je);
  // window cells: soot wash under the opening, coal-stove smudge above the head
  float x0 = gAgS.x * 3.4, x1 = gAgS.y * 3.4, ys = gAgS.z * hm, yt = (gAgS.w > 0.5 ? 0.86 : 0.80) * hm;
  if (gAgS.y > gAgS.x) {
    float Lw = mix(0.6, 1.6, kR(cell.x, cell.y, seed, 84.0)), dy = ys - m.y;
    float clz = mix(mix(0.35, 1.0, kVN(vec2(m.x * 9.0 + cell.x * 31.0, dy * 1.5))), 0.68, smoothstep(0.03, 0.10, pw.x));
    float sw = kSg(m.x, x0 + 0.10, x1 - 0.10, pw.x + 0.28) * smoothstep(0.0, 0.05, dy)   // R5d: soft sides (was hard x0+.04…x1−.04)
      * (1.0 - smoothstep(0.2 * Lw, Lw, dy)) * clz;
    c *= 1.0 - mix(0.20, 0.36, brk) * age * sw * wall;
    if (kR(cell.x, cell.y, seed, 85.0) < 0.35 * age) {                               // stove vent smudge rising 0.3–0.9 m
      float Ls = mix(0.3, 0.9, kR(cell.x, cell.y, seed, 86.0)), uy = m.y - yt, cx = mix(x0, x1, mix(0.2, 0.8, kR(cell.x, cell.y, seed, 87.0)));
      float sm = (1.0 - smoothstep(0.05, 0.16 + 0.25 * clamp(uy / Ls, 0.0, 1.0), abs(m.x - cx))) * smoothstep(0.0, 0.04, uy) * (1.0 - smoothstep(0.3 * Ls, Ls, uy));
      c *= 1.0 - 0.45 * age * sm * wall;
    }
  }
  // D rain-wash vertical streaks over the wall height (from the coping down): dark dirt runs + washed-clean light runs
  // R5d: streaks meander ±6 cm, soft profile (no hard edge), broken along their length, −26 → −18 % (R5c right block read as barcode)
  float rc = xm * 2.5 + 0.30 * (kVN(vec2(xm * 0.6, hM * 0.35 + seed)) - 0.5), ri = floor(rc), rw = abs(fract(rc) - 0.5) / 2.5;
  float sW = mix(0.04, 0.12, kR(ri, 1.0, seed, 88.0)), Lr = mix(2.0, 9.0, kR(ri, 2.0, seed, 89.0));
  float rk = step(0.7, kR(ri, 0.0, seed, 90.0)) * (1.0 - smoothstep(0.0, 1.3 * sW, rw)) * smoothstep(0.15, 0.85, kVN(vec2(ri * 3.7, hM * 0.9 + seed)));
  rk = mix(rk, 0.3 * 0.65 * 0.08 * 2.5 * 2.0, smoothstep(0.6, 1.6, pw.x / sW)) * step(-0.05, tM) * (1.0 - smoothstep(0.3 * Lr, Lr, tM));
  c *= kR(ri, 3.0, seed, 91.0) < 0.3 ? 1.0 + 0.08 * age * rk * wall : 1.0 - 0.18 * dk * age * rk * wall;   // R5b: 30 % of columns, −26 % (R5 50 % / −34 % read as barcode)
  // E base grime / splash band, top 0.8–1.2 m (noisy), then F efflorescence (white salt bloom) over it, strongest in joints
  float gT = mix(0.8, 1.2, kVN(vec2(xm / 2.0, seed + 4.0)));
  // R5c: soft damp/dirt — wide soft top (gT −0.5 … +0.1 m), low-freq noise only, .80 → .45 (R5b band + spall + bloom + R4 crust
  // stacked into a hard-edged "camo" strip 0–1 m)
  float gb = (1.0 - smoothstep(gT - 0.5, gT + 0.1, hM)) * (0.8 + 0.4 * kVN(vec2(xm * 0.8, hM * 1.5 + seed)));
  c *= mix(vec3(1.0), vec3(0.74, 0.71, 0.66), gb * 0.45 * dk * age * wall);
  // R5b: finer + lower + fainter (R5 0.45–1.1 m / α .55 blobs read as snow): 0.25–0.7 m, 0.2 × 0.12 m mottling, α .32, joints first
  float eT = mix(0.25, 0.7, kVN(vec2(xm / 1.4, seed + 9.0)));
  // R5c: α .32 → .20, a soft vertical gradient from the ground (no edge) × low-contrast 0.5 × 0.3 m mottle
  float ez = (1.0 - smoothstep(0.0, eT + 0.2, hM)) * mix(0.55, 1.0, smoothstep(0.3, 0.8, kVN(vec2(xm / 0.5, hM / 0.3) + seed * 2.0)));
  c = mix(c, vec3(0.74, 0.73, 0.69), 0.20 * ez * mix(0.5, 1.0, jt) * age * wall * mix(0.6, 1.0, brk));
  // G cement patch repairs (plain grey render over brick / tile), 2.0 × 1.5 m cells, ragged edge; kept off the openings
  vec2 pm = vec2(xm, hM), pc = floor(pm / vec2(2.0, 1.5)), pl = pm - pc * vec2(2.0, 1.5);
  float pa = step(kR(pc.x, pc.y, seed, 92.0), 0.24 * age) * bw;
  vec2 pe = vec2(kVN(pm * 7.0 + seed), kVN(pm * 7.0 + seed + 3.0)) * 0.10;
  vec4 pr = vec4(0.2 + 0.6 * kR(pc.x, pc.y, seed, 93.0), 0.15 + 0.4 * kR(pc.x, pc.y, seed, 94.0), 0.0, 0.0);
  pr.zw = pr.xy + vec2(0.3 + 0.9 * kR(pc.x, pc.y, seed, 95.0), 0.25 + 0.6 * kR(pc.x, pc.y, seed, 96.0));
  float pb2 = pa * kBx(pl + pe, pr, pw) * (gAgS.y > gAgS.x ? 1.0 - kBx(m, vec4(x0 - 0.05, ys - 0.03, x1 + 0.05, yt + 0.04), pw) : 1.0);
  // R5d: the patches read as pale paper stuck on dark brick (L* ~61 vs ~40) → weathered cement grey (lin .30 → .19), dirtied with
  // age + a soft 0.6 m tone so they sit in the wall, 85 % cover (old render thins at its edges)
  c = mix(c, vec3(0.19, 0.186, 0.175) * mix(0.85, 1.05, kR(pc.x, pc.y, seed, 97.0)) * (1.0 - 0.15 * gb) * (1.0 - 0.12 * age * kVN(pm / 0.6 + seed)), 0.85 * pb2);
  // H spalling / fallen tiles: noise blobs where the face is gone (moist zones: base + under sills), darker + redder
  // R5c: rarer + smaller + lighter (thr .70–.80 → .80–.95, 0.35 → 0.18 m, ×.70 → ×.85), no pile-up at the base, gone under ~1 px
  float sz = smoothstep(0.80, 0.95, kVN(pm / 0.18 + seed * 3.1)) * (0.75 + 0.25 * (1.0 - smoothstep(0.5, 2.0, hM))) * (1.0 - smoothstep(0.03, 0.09, pxm));
  c = mix(c, brk > 0.5 ? c * vec3(0.85, 0.80, 0.78) : mix(c, vec3(0.42, 0.415, 0.40), 0.6), sz * bw * age * (1.0 - pb2));
  // I faded whitewash remnant on some old low blocks (lower ~2 m): thin chalky layer, finely peeled (R5b: no slogans — the
  // abstract red strokes read as glitch squares; whitewash α .45 blobs → α .22, 0.3 × 0.2 m peel)
  if (low && age > 0.6 && kR(0.0, 0.0, seed, 98.0) < 0.45) {
    float wT = 1.8 + 0.4 * kVN(vec2(xm / 1.5, seed + 6.0));
    // R5d: THIS was the base "camo" (bdbg renders D5d_1–3: off → camo gone; B soot clusters off → no change): the 0.3 × 0.2 m
    // noise cut by smoothstep(.42, .62) gave hard-edged 0.3–0.8 m pale blobs up to ~2 m. Now a soft ground-rising gradient
    // (strongest at the foot, 0.5 m soft top), low-contrast 1.6 × 0.9 m tone variation (no threshold), α .22 → .12
    float ww = (1.0 - smoothstep(wT - 0.5, wT, hM)) * mix(1.0, 0.55, clamp(hM / wT, 0.0, 1.0)) * mix(0.7, 1.0, kVN(pm / vec2(1.6, 0.9) + seed * 5.0));
    c = mix(c, vec3(0.66, 0.65, 0.61), 0.12 * ww * wall);
  }
  return c;
}
vec4 kitFacade(vec2 fu, vec3 body, vec3 A, float st, float shop, float sp) {   // sp:`)
  .replace(`  col = kitAge2(col, fu, dfu, A, st, nF, low, glass);                                 // R4 visible age + clutter
`, `  col = kitAge2(col, fu, dfu, A, st, nF, low, glass);                                 // R4 visible age + clutter
  col = kitAge3(col, fu, dfu, A, st, nF, low, glass);                                 // R5 brick / tile weathering
`)
  // R5c (bage=3 only): the R4 base — salt-crust line off, yellow tide softer (top edge 0.18 → 0.55 m wide, strength ×.6) — and the
  // R3 splash band's 0.3 m × 0.1 m noise → 0.8 m × 0.25 m, so the 0–1 m zone reads as one soft damp/dirt gradient
  .replace(`    float tide = 1.0 - smoothstep(top - 0.15, top + 0.03, hM);
    c *= mix(vec3(1.0), vec3(0.80, 0.74, 0.58), tide * mix(0.5, 1.0, age) * wall);`, `    float tide = 1.0 - smoothstep(top - 0.45, top + 0.10, hM);
    c *= mix(vec3(1.0), vec3(0.80, 0.74, 0.58), tide * 0.6 * mix(0.5, 1.0, age) * wall);`)
  .replace(`    c = mix(c, vec3(0.62, 0.60, 0.54), crust * 0.55 * age * wall);`, `    // R5c: R4 salt-crust line off under bage=3`)
  .replace(`(0.7 + 0.6 * kVN(vec2((wp.x + wp.z) * 3.0, hM * 9.0)))`, `(0.85 + 0.3 * kVN(vec2((wp.x + wp.z) * 1.2, hM * 4.0)))`)
  // R5d (bage=3 only): soften the barcode-like vertical soot — R3/R4 sill-end streaks: soft lateral profile (same integral) + .62 → .42;
  // R4 eave run-off: column noise 0.25 m → 0.6 m period, less contrast
  .replace(`  return (1.0 - smoothstep(0.35 * wd, wd, dx)) * smoothstep(0.0, 0.03, dy)`, `  return (1.0 - smoothstep(0.0, 1.4 * wd, dx)) * smoothstep(0.0, 0.03, dy)`)
  .replace(`float ys = gAgS.z * hm, I = 0.62 * age`, `float ys = gAgS.z * hm, I = 0.42 * age`)
  .replace(`float sk = mix(mix(0.45, 1.0, kVN(vec2(wh * 4.0, tM * 0.35))), 0.72,`, `float sk = mix(mix(0.62, 1.0, kVN(vec2(wh * 1.6, tM * 0.6))), 0.80,`);
export const KIT_GLSL = BAGE3 ? KIT_GLSL5 : BAGE2 ? KIT_GLSL4 : (BAGE ? KIT_GLSL3 : (BLDG2 ? KIT_GLSL2 : KIT_GLSL1));
// facades.js map_fragment prelude under BLDG2: view ray → facade (u, v) shift per metre of recess depth (uniform flow, before kitFacade)
export const KIT_PX_GLSL = `{ vec3 kq = -vViewPosition, kp1 = dFdx(kq), kp2 = dFdy(kq); vec2 kd1 = dFdx(fu), kd2 = dFdy(fu);
  float kdet = kd1.x * kd2.y - kd2.x * kd1.y; vec3 kN = normalize(cross(kp1, kp2)), kV = normalize(vViewPosition);
  if (dot(kN, kV) < 0.0) kN = -kN;
  if (abs(kdet) > 1e-12) { vec3 du = (kp1 * kd2.y - kp2 * kd1.y) / kdet, dv = (kp2 * kd1.x - kp1 * kd2.x) / kdet; float vn = max(dot(kV, kN), 0.2);
    gKitPx = vec3(-dot(kV, du) / (max(dot(du, du), 1e-6) * vn), -dot(kV, dv) / (max(dot(dv, dv), 1e-6) * vn), 0.0); } }`;

export function kitUniforms() {
  const L = (a) => a.map(h => new THREE.Color(h));
  const low = KIT_SPAL ? [...LOW_DESAT, ...KIT_STREETS.flatMap(k => STREET_PAL[k].low)] : Array(5).fill(KIT_PAL.low).flat();
  const body = KIT_STREETS.flatMap(k => STREET_PAL[k].body);
  return { uKitAcc: { value: L(KIT_PAL.acc) }, uKitSign: { value: L(KIT_PAL.sign) }, uKitLow: { value: L(low) }, uKitBody: { value: L(body) } };
}

// JS mirror of the GLSL hash (uint arithmetic) so the 3D AC units sit exactly where the shader paints them
function kH(x) { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0; x ^= x >>> 16; return x >>> 0; }
export function kR(i, j, s, k) {
  const a = (Math.imul((i | 0) + 4096, 747796405) + Math.imul((j | 0) + 4096, 2891336453 | 0) + Math.imul(s | 0, 277803737) + Math.imul(k | 0, 1664525)) >>> 0;
  return (kH(a) >>> 8) / 16777216;
}

// R4: JS mirror of GLSL kAgeOf for slab walls (low = false: kitProps only places slab units)
function kAgeJ(seed, st) { const s0 = kR(0, 0, seed, 40), m = (a, b) => a + (b - a) * s0;
  const age = st < 0.5 ? m(0.4, 0.8) : st < 1.5 ? m(0.7, 1.0) : st < 2.5 ? m(0.3, 0.55) : st < 3.5 ? m(0.55, 0.85) : st < 4.5 ? m(0.15, 0.45) : m(0.8, 1.0);
  return kR(0, 0, seed, 60) <= 0.22 && st <= 4.5 ? 0.10 : age; }
// ---------- near-camera 3D AC units (north world walls) ----------
// walls: [{id, ax, az, bx, bz, nx, nz, y0, bays, fl, gH (0 = no shop row), nF, seed, st, shop}]
export function kitProps(scene, walls, camera) {
  if (!AC3D || !walls.length) return null;
  const MAX = 6000, box = new THREE.BoxGeometry(1, 1, 1);
  const g = box.index ? box.toNonIndexed() : box; const cols = new Float32Array(g.attributes.position.count * 3), P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { const front = N.getZ(i) > 0.5, k = front ? 0.62 : (N.getY(i) > 0.5 ? 0.86 : 0.78); cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = new THREE.MeshStandardMaterial({ color: 0xdcddda, vertexColors: true, roughness: 0.6, metalness: 0.1 });
  const im = new THREE.InstancedMesh(g, mat, MAX); im.count = 0; im.castShadow = Q.get('kitacsh') === '1'; im.receiveShadow = true; im.name = 'kit-ac'; im.frustumCulled = false; im.userData.noAO = true;
  scene.add(im);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(0.82, 0.56, 0.28), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let last = null; const bid = im.userData.bid = new Array(MAX);   // phase 2: instance → footprint id
  const rebuild = () => {
    const p = camera.position; if (last && Math.hypot(p.x - last.x, p.z - last.z) < 40) return; last = { x: p.x, z: p.z };
    let n = 0;
    for (const w of walls) {
      if (typeof window !== 'undefined' && window.__hiddenBldgIds?.has(w.id)) continue;
      const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2, len = Math.hypot(w.bx - w.ax, w.bz - w.az);
      if (Math.hypot(mx - p.x, mz - p.z) > KIT_R + len / 2) continue;
      if (w.st > 4.5 || w.nF < 4.5) continue;   // slab archetype only (as the shader)
      const b1 = kR(0, 0, w.seed, 1), b2 = kR(0, 0, w.seed, 2), P_ = b1 < 0.35 ? 2 : (b1 < 0.75 ? 3 : 0), off = Math.floor(b2 * 3);
      q.setFromAxisAngle(Y, Math.atan2(w.nx, w.nz));
      const nTop = Math.floor(w.nF - 0.3);
      for (let ci = 0; ci < w.bays; ci++) {
        const u = (ci + 0.89) / w.bays, x = w.ax + (w.bx - w.ax) * u, z = w.az + (w.bz - w.az) * u;
        for (let cj = 1; cj <= nTop; cj++) {
          if (P_ > 0 && ((ci + off) % P_) === 0) continue;                       // balcony cell
          const y = w.y0 + (w.gH > 0 ? w.gH + (cj - 1 + 0.155) * w.fl : (cj + 0.155) * w.fl);
          if (Number.isFinite(w.h) && y + 0.30 > w.y0 + w.h) continue;
          if (BAGE2 && kR(ci, cj, w.seed, 65) < 0.10 + 0.40 * kAgeJ(w.seed, w.st) && n < MAX) {   // R4: extra AC left of the window (shader kitAge2 3b)
            const u2 = (ci + 0.10) / w.bays, x2 = w.ax + (w.bx - w.ax) * u2, z2 = w.az + (w.bz - w.az) * u2;
            v.set(x2 + w.nx * 0.15, y, z2 + w.nz * 0.15); M.compose(v, q, sc); bid[n] = w.id; im.setMatrixAt(n++, M);
          }
          if (kR(ci, cj, w.seed, 13) >= 0.45) continue;
          v.set(x + w.nx * 0.15, y, z + w.nz * 0.15); M.compose(v, q, sc); bid[n] = w.id; im.setMatrixAt(n++, M);
          if (n >= MAX) break;
        }
        if (n >= MAX) break;
      }
      if (n >= MAX) break;
    }
    im.count = n; im.instanceMatrix.needsUpdate = true;
  };
  rebuild(); setInterval(rebuild, 500);
  window.__kitAC = () => im.count;
  window.__rebuildKitAC = () => { last = null; rebuild(); };
  return im;
}

// ---------- lookdev row (?shot=lookdev_bldg): one of each archetype at a free spot in the north world ----------
// free rectangle x 2170–2370, z 662–762 (no footprint / road within 5 m; work/module-m4 search), facades face south (+z);
// row x 2207–2338 fits the 60° eye-level frame from (2272, 758) with every building whole.
export const LOOKDEV = { x0: 2207, zf: 690, cam: [2272, 1.7, 758, 2272, 15.0, 680, 60],
  // det-bldg-1 R0 (&bcam=): close-ups of LD1 (11 F slab with tile, shop podium; x 2230.5–2254.5, facade z 690 facing +z).
  // 2: 2 m off the facade at 3rd-floor window height, looking 20° oblique so the reveal shows; 15: eye level 15 m out, 30° oblique;
  // 80: 78 m out square-on (whole slab). y is metres above the ground at the camera.
  near: { 2: [2245.0, 9.6, 692.0, 2241.6, 9.0, 690.0, 60], 15: [2236.0, 1.7, 703.0, 2246.0, 13.0, 690.0, 60], 80: [2242.5, 1.7, 768.0, 2242.5, 17.0, 690.0, 50],
  // R5: lo = eye level 12 m in front of the low row LD5–LD7 (2–4 F old blocks, x 2302.5–2337.5), oblique toward LD6
  lo: [2309.0, 1.7, 702.0, 2322.0, 4.5, 690.0, 60],
  // R5c: 15o = the 15 m framing (eye level, ~13 m out, 30° oblique) on LD2 (6 F 1990s tile walk-up, age ~.9). LD1 (bcam=15) hashes
  // into the ~22 % 'renovated' group (kR(0,0,917,60) = .043 < .22 → age .10), so it stays clean under any bage by design.
  '15o': [2262.5, 1.7, 703.0, 2268.5, 9.0, 690.0, 60] } };
export function lookdevBuildings(heightAt) {
  // [width m, depth m, floors, style, shop, wall colour (sRGB, palette.json crop-board walls ×1.2*)]
  const L = [[22, 14, 18, 4, 0, '#cdc1b3'], [24, 13, 11, 3, 1, '#c09c8e'], [18, 12, 6, 1, 1, '#d9d8d6'],
    [12, 10, 1, 1, 1, '#bdb4ac'], [12, 10, 2, 2, 1, '#c4bcb0'], [11, 10, 3, 5, 0, '#c7bca6'], [10, 9, 2, 5, 0, '#a69c8a'], [11, 10, 4, 5, 0, '#d2c4b5']];
  const ST = BLDG2 ? { 1: [3.3, 2.8], 2: [3.6, 3.0], 3: [3.3, 2.8], 4: [3.6, 2.8], 5: [3.6, 3.4] }   // det-bldg-1 G10: residential storey 2.80 m (GB 50096-2011 5.5.1)
    : { 1: [3.3, 2.9], 2: [3.6, 3.0], 3: [3.3, 2.9], 4: [3.6, 2.9], 5: [3.6, 3.4] }, GH = { 1: 4.2, 2: 4.5, 3: 4.2, 4: 4.5, 5: 4.0 };
  const out = []; let x = LOOKDEV.x0;
  for (let i = 0; i < L.length; i++) {
    const [W, D, nf, s, shop, col] = L[i], [bay, fl] = ST[s];
    const zf = LOOKDEV.zf, p = [[x, zf], [x + W, zf], [x + W, zf - D], [x, zf - D]];
    const y = Math.min(...p.map(([a, b]) => heightAt(a, b)));
    const h = shop ? GH[s] + (nf - 1) * fl : nf * fl;
    out.push({ id: 'LD' + i, h, y, p, fac: { s, shop, color: col, bay, floor: fl } });
    x += W + 1.5;
  }
  return out;
}
