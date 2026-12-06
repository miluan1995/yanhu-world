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
import { WINHASH_GLSL } from './modules/bldgwin.js';   // building-1 A4: one shared window hash (kH/kR moved there)

const Q = new URLSearchParams(location.search);
// modes: 'all' (every generic building, north world + city LOD0), 'slice' (only the vertical-slice street, user 14:57: test
// in situ on one street first — 红旗街 F1, buildings within 40 m of its OSM centrelines), 'off' (r12 atlas = main).
// r1 gate: street_noon / temple_noon main↔all .091 / .078 > .015 (the intended facade change itself) → 'all' is opt-in.
export const KIT_DEFAULT = 'slice';   // module-m4b 16:4x: slice passed (f1eye ΔE 10.69→8.72, f1air/f1eye2 flat inside the F1 real-vs-real band; 8 salt-lake shots + regs pass)
const KL = Q.get('kit'), KQ = (Q.get('bkit') ?? (KL === 'slice' || KL === 'all' ? KL : null) ?? KIT_DEFAULT);
export const KIT_MODE = KQ === '1' || KQ === 'all' ? 'all' : KQ === 'slice' ? 'slice' : 'off';
export const KIT = KIT_MODE !== 'off';
// slice streets: roads.json n regex (?bslice=红旗 overrides, for rolling the slice street by street), centroid distance m
export const KIT_SLICE = { roads: new RegExp(Q.get('bslice') || '红旗|解放|河东'), dist: 40 };   // module-m4c: + 解放路 (F3), + 河东街 (F2 + G13) — both stayed inside their real-vs-real bands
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
export const KIT_STREETS = ['红旗', '解放', '河东'];
const LOW_DESAT = ['#8f8d86', '#886b61', '#b19269', '#c7c0b2', '#dcdcd6'];   // non-slice / unknown street: only the red brick changes
const STREET_PAL = {
  红旗: { body: ['#a89585', '#a89585', '#a89585', '#c3b8a7', '#c3b8a7', '#79716d', '#79716d', '#e6e2dc'],   // F1 01/02/05: tan, cream, warm grey, white
          low: ['#807971', '#886b61', '#bba58c', '#c7c0b2', '#dcdcd6'] },                                    // F1 04 low block: grey, red-brown, tan
  解放: { body: ['#95918e', '#95918e', '#95918e', '#787677', '#787677', '#b3b1ae', '#b3b1ae', '#e0ddd8'],   // F3 01/03/04/05: neutral greys (C ≤ 3)
          low: ['#8d857f', '#886b61', '#b3ab9f', '#c3bdbd', '#e6e4e0'] },                                    // F3 03/05: grey, red-brown, greige, render, white
  河东: { body: ['#b7b2a5', '#b7b2a5', '#9c938b', '#9c938b', '#83736f', '#83736f', '#83736f', '#e5e9e9'],   // F2 01/02 + G13 G9-02: stone, greige, red-brown tile
          low: ['#85837f', '#886b61', '#c9a68a', '#c7c0b2', '#dcdcd6'] },                                    // F2 02 low row: grey, red-brown, warm tan
};

export const KIT_GLSL = /* glsl */`
uniform vec3 uKitAcc[8]; uniform vec3 uKitSign[8]; uniform vec3 uKitLow[20]; uniform vec3 uKitBody[24];   // m4e: low ×4 groups (0 global, 1–3 streets), body ×3 streets
${WINHASH_GLSL}
float kL(float x, float lo, float hi, float w) { return smoothstep(lo - w, lo + w, x) * (1.0 - smoothstep(hi - w, hi + w, x)); }
float kB(vec2 f, vec4 r, vec2 w) { return kL(f.x, r.x, r.z, w.x) * kL(f.y, r.y, r.w, w.y); }
// thin line: fades out once it is under ~1 px wide (r2: sub-pixel lines aliased into moiré / barcode noise)
float kT(float x, float lo, float hi, float w) { return kL(x, lo, hi, w) * (1.0 - smoothstep(hi - lo, 2.5 * (hi - lo), w)); }
#ifndef YH_BD1
vec3 kGlass(vec2 f, vec4 r, float h) {   // reflective glass: sky gradient + per-window tone + soft diagonal sheen (r = window rect in the cell)
  float y0 = r.y, y1 = r.w, t = clamp((f.y - y0) / max(y1 - y0, 1e-3), 0.0, 1.0);
  vec3 g = mix(vec3(0.055, 0.062, 0.07), vec3(0.17, 0.20, 0.235), t);
  g = mix(g, vec3(0.30, 0.27, 0.22), step(h, 0.28) * 0.45);            // curtains / blinds behind ~28 % of windows
  g *= mix(0.8, 1.2, fract(h * 7.31));
  float sh = 1.0 - smoothstep(0.0, 0.08, abs(f.x - 0.25 - (f.y - y0) * 0.6)); return g + sh * 0.035; }   // r2: edge0 < edge1 (reversed smoothstep is undefined)
#else
// building-1 A1: room box behind the glass. imRoomBoxUV is three-fenestra src/shader/chunks.ts (MIT © 2026 Edgar Perez), here
// fed the view ray directly; the "room image" it indexes is coloured analytically (no atlas, project rule): back wall where
// |uv − .5| < backScale/2, side walls / floor / ceiling by the diagonal of the projected box. Gaxil Unity-InteriorMapping (MIT)
// depth fade col *= sat(1 − dist / 2). Linear albedo .04–.09 (BUILDINGS.md A1). Mean-preserving: scaled per window so its
// nominal mean equals the old gradient glass (+ curtain + tone) mean → far/LOD colour unchanged, only the structure changes.
// Frame (gBd*) comes from screen derivatives in facades.js (uniform flow), as windows.js does.
vec3 gBdT, gBdB, gBdN, gBdV; vec2 gBdS;
vec2 imRoomBoxUV(vec3 dir, vec2 localXY, float depth, float backScale, out vec3 hit) {
  vec3 origin = vec3(localXY, 0.0);
  vec3 invDir = 1.0 / dir;
  vec3 tNear  = (vec3(-0.5, -0.5, -depth) - origin) * invDir;
  vec3 tFar   = (vec3(0.5, 0.5, 0.0) - origin) * invDir;
  vec3 tMax   = max(tNear, tFar);
  float t     = min(min(tMax.x, tMax.y), tMax.z);
  hit         = origin + dir * t;
  float bs      = clamp(backScale, 0.05, 0.999);
  float camDist = bs * depth / (1.0 - bs);
  float scale   = camDist / (camDist - hit.z);
  return hit.xy * scale + 0.5; }
const float BD_DEPTH = 0.83, BD_BS = 0.57;               // fenestra asia-building demo (window units)
const vec3 BD_BACK = vec3(0.085, 0.074, 0.062);           // dim warm grey (linear)
const vec3 BD_MEAN = vec3(0.0524, 0.0457, 0.0383);        // nominal mean of kRoom over windows and street/aerial views (work/building-1/roommean.py)
vec3 kGlass(vec2 f, vec4 r, float h) {
  vec2 ext = max(r.zw - r.xy, vec2(1e-3)), sz = ext * gBdS; float m = max(max(sz.x, sz.y), 1e-3);
  vec2 lxy = clamp((f - 0.5 * (r.xy + r.zw)) / ext, -0.4999, 0.4999);
  vec3 d = vec3(dot(gBdV, gBdT) / max(sz.x, 1e-3), dot(gBdV, gBdB) / max(sz.y, 1e-3), min(dot(gBdV, gBdN), -0.03) / m);
  vec3 hit; vec2 uv = imRoomBoxUV(normalize(d), lxy, BD_DEPTH, BD_BS, hit), q = abs(uv - 0.5);
  float tone = mix(0.75, 1.25, winHash(h * 4096.0, 1.0, 0.0, 31.0));
  vec3 c = BD_BACK * tone * mix(vec3(1.04, 1.0, 0.94), vec3(0.94, 0.99, 1.06), winHash(h * 4096.0, 2.0, 0.0, 32.0));
  if (max(q.x, q.y) < 0.5 * BD_BS) {                     // back wall: a darker furniture mass on its lower part
    float fy = (uv.y - 0.5) / BD_BS + 0.5, fx = (uv.x - 0.5) / BD_BS + 0.5, fh = mix(0.25, 0.45, winHash(h * 4096.0, 3.0, 0.0, 33.0));
    float fx0 = winHash(h * 4096.0, 4.0, 0.0, 34.0) * 0.5;
    c *= 1.0 - 0.45 * step(fy, fh) * step(fx0, fx) * step(fx, fx0 + 0.5);
  } else if (q.x > q.y) c *= 0.8;                        // side walls
  else c *= uv.y < 0.5 ? 0.6 : 1.1;                       // floor / ceiling
  c *= clamp(1.0 - (-hit.z) / 2.0, 0.0, 1.0);             // Gaxil depth fade (DepthFade 2)
  // curtains / blinds as a front layer in front of the room (~28 % of windows, as before), drawn from both sides
  float cur = step(h, 0.28), op = mix(0.12, 0.42, fract(h * 13.7)), cov = cur * smoothstep(op - 0.02, op + 0.02, abs(lxy.x));
  vec3 cc = vec3(0.30, 0.27, 0.22) * mix(0.85, 1.0, 0.5 + 0.5 * sin(lxy.x * 40.0 + h * 50.0));
  c = mix(c, cc, cov);
  // mean preservation: old nominal mean (gradient mean, curtain tint .45, tone) / new nominal mean (room mean, curtain cover)
  vec3 mOld = mix(vec3(0.1125, 0.131, 0.1525), vec3(0.30, 0.27, 0.22), cur * 0.45) * mix(0.8, 1.2, fract(h * 7.31));
  vec3 mNew = mix(BD_MEAN * 1.0, vec3(0.30, 0.27, 0.22) * 0.925, cur * (1.0 - 2.0 * op));
  return c * mOld / max(mNew, vec3(1e-3)); }
#endif
// returns albedo (linear) in rgb, glass mask in a. fu = (bays, floors) facade uv, body = wall colour (linear),
// A = aAge (metres per v, v at the roof line, seed), st = style, shop = 1 for 底商
vec4 kitFacade(vec2 fu, vec3 body, vec3 A, float st, float shop, float sp) {   // sp: street palette 1–3 (KIT_STREETS), ≤ 0 = global
  int sg = sp > 0.5 && sp < 3.5 ? int(sp + 0.5) : 0;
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
      vec3 g = kGlass(f, vec4(0.0, 0.24, 1.0, 0.80), hs); g = mix(g, vec3(0.62), kT(fract(lx * 2.0), 0.0, 0.03, wl.x * 2.0));
      col = mix(body * 0.86, g, rib); glass = rib;
      float tb = kL(f.y, 0.86, 0.97, w.y) * step(0.5, ty); col = mix(col, sc, tb);
      avg = mix(body * 0.86, vec3(0.12), 0.56) * (1.0 - 0.11 * step(0.5, ty)) + sc * 0.11 * step(0.5, ty);
    }
  } else if (low) {                                                   // ---- low / older 1–4 F ----
    float m = kR(0.0, 0.0, seed, 11.0);
    int lb = sg * 5; vec3 wall = (m < 0.3 ? uKitLow[lb] : (m < 0.42 ? uKitLow[lb + 1] : (m < 0.5 ? uKitLow[lb + 2] : (m < 0.64 ? uKitLow[lb + 4] : body)))) * 0.86;   // m4c: + lime-wash white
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
    vec3 g = door ? vec3(0.09, 0.075, 0.06) : kGlass(f, wr, kR(ci, cj, seed, 13.0)) * vec3(0.55, 0.50, 0.45);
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
    vec3 wall = body * 0.86;
    if (b6 < 0.25 && fu.y > nF - 2.0) wall = acc * 0.86;                                // two-tone top floors
    float tw = dfu.x * 3.4 / 0.2 + 1e-4;
    tw = max(tw, dfu.y * hm / 0.1);
    wall *= 1.0 - 0.07 * tile * (1.0 - smoothstep(0.2, 0.6, tw)) * max(kL(fract(fu.x * 3.4 / 0.2), 0.0, 0.08, tw * 0.5), kL(fract(fu.y * hm / 0.1), 0.0, 0.08, tw * 0.5));
    float h = kR(ci, cj, seed, 13.0);
    vec3 c;
    if (bal) {                                                         // enclosed balcony: parapet + glazed band
      float band = kB(f, vec4(0.05, 0.36, 0.95, 0.93), w), par = kB(f, vec4(0.04, 0.0, 0.96, 0.36), w);
      vec3 g = kGlass(f, vec4(0.05, 0.36, 0.95, 0.93), h); g = mix(g, fr, kT(fract((f.x - 0.05) / 0.9 * 3.0), 0.0, 0.04, w.x * 3.3) * (1.0 - far));   // r2: 3 lights
      g = mix(g, fr, max(kT(f.y, 0.36, 0.40, w.y), kT(f.y, 0.89, 0.93, w.y)) * (1.0 - far));
      c = mix(wall, mix(acc, wall, 0.35) * 0.95, par); c = mix(c, g, band); c *= mix(1.0, 0.72, kL(f.y, 0.0, 0.035, w.y));
      glass = band;
      avg = mix(mix(wall, acc * 0.95, 0.33), vec3(0.13), 0.52);
    } else {                                                           // window + AC
      float wo = kB(f, vec4(0.20, 0.27, 0.80, 0.84), w), wi = kB(f, vec4(0.23, 0.30, 0.77, 0.81), w);
      vec3 g = kGlass(f, vec4(0.23, 0.30, 0.77, 0.81), h);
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
    float pil = step(b4, 0.4) * step(mod(ci, b4 < 0.2 ? 2.0 : 4.0), 0.5) * kT(f.x, 0.0, 0.07, w.x);       // pilaster accent
    c = mix(c, acc * 0.86, pil); avg = mix(avg, acc * 0.86, step(b4, 0.4) * 0.07 / (b4 < 0.2 ? 2.0 : 4.0));
    float topF = nF - fu.y; c = mix(c, acc * 0.9, kL(topF, 0.0, 0.25, w.y)); col = c;
  }
  col = mix(col, avg, far); glass *= 1.0 - far;
  return vec4(col, glass);
}
`;

export function kitUniforms() {
  const L = (a) => a.map(h => new THREE.Color(h));
  const low = KIT_SPAL ? [...LOW_DESAT, ...KIT_STREETS.flatMap(k => STREET_PAL[k].low)] : Array(4).fill(KIT_PAL.low).flat();
  const body = KIT_STREETS.flatMap(k => STREET_PAL[k].body);
  return { uKitAcc: { value: L(KIT_PAL.acc) }, uKitSign: { value: L(KIT_PAL.sign) }, uKitLow: { value: L(low) }, uKitBody: { value: L(body) } };
}

// JS mirror of the GLSL hash (uint arithmetic) so the 3D AC units sit exactly where the shader paints them
function kH(x) { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0; x ^= x >>> 16; return x >>> 0; }
export function kR(i, j, s, k) {
  const a = (Math.imul((i | 0) + 4096, 747796405) + Math.imul((j | 0) + 4096, 2891336453 | 0) + Math.imul(s | 0, 277803737) + Math.imul(k | 0, 1664525)) >>> 0;
  return (kH(a) >>> 8) / 16777216;
}

// ---------- near-camera 3D AC units (north world walls) ----------
// walls: [{id, ax, az, bx, bz, nx, nz, y0, bays, fl, gH (0 = no shop row), nF, seed, st, shop}]
export function kitProps(scene, walls, camera) {
  if (!AC3D || !walls.length) return null;
  const MAX = 6000, box = new THREE.BoxGeometry(1, 1, 1);
  const g = box.toNonIndexed(); const cols = new Float32Array(g.attributes.position.count * 3), P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { const front = N.getZ(i) > 0.5, k = front ? 0.62 : (N.getY(i) > 0.5 ? 0.86 : 0.78); cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = new THREE.MeshStandardMaterial({ color: 0xdcddda, vertexColors: true, roughness: 0.6, metalness: 0.1 });
  const im = new THREE.InstancedMesh(g, mat, MAX); im.count = 0; im.castShadow = true; im.receiveShadow = true; im.name = 'kit-ac'; im.frustumCulled = false;
  scene.add(im);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(0.82, 0.56, 0.28), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let last = null; const bid = im.userData.bid = new Array(MAX);   // phase 2: instance → footprint id
  const rebuild = () => {
    const p = camera.position; if (last && Math.hypot(p.x - last.x, p.z - last.z) < 40) return; last = { x: p.x, z: p.z };
    let n = 0;
    for (const w of walls) {
      const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2, len = Math.hypot(w.bx - w.ax, w.bz - w.az);
      if (Math.hypot(mx - p.x, mz - p.z) > KIT_R + len / 2) continue;
      if (w.st > 4.5 || w.nF < 4.5) continue;   // slab archetype only (as the shader)
      const b1 = kR(0, 0, w.seed, 1), b2 = kR(0, 0, w.seed, 2), P_ = b1 < 0.35 ? 2 : (b1 < 0.75 ? 3 : 0), off = Math.floor(b2 * 3);
      q.setFromAxisAngle(Y, Math.atan2(w.nx, w.nz));
      const nTop = Math.floor(w.nF - 0.3);
      const u0 = w.u0 ?? 0, u1 = w.u1 ?? w.bays;   // building-1 A6: the wall's u range inside its run (cells keep counting across walls)
      if (u1 - u0 < 1e-3) continue;                // run too short for a window → plain wall
      for (let ci = Math.ceil(u0 - 0.89 - 1e-6); ci + 0.89 <= u1 + 1e-6; ci++) {
        const u = (ci + 0.89 - u0) / (u1 - u0); if (u < 0) continue;
        const x = w.ax + (w.bx - w.ax) * u, z = w.az + (w.bz - w.az) * u;
        for (let cj = 1; cj <= nTop; cj++) {
          if (P_ > 0 && ((ci + off) % P_) === 0) continue;                       // balcony cell
          if (kR(ci, cj, w.seed, 13) >= 0.45) continue;
          const y = w.y0 + (w.gH > 0 ? w.gH + (cj - 1 + 0.155) * w.fl : (cj + 0.155) * w.fl);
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
  return im;
}

// ---------- lookdev row (?shot=lookdev_bldg): one of each archetype at a free spot in the north world ----------
// free rectangle x 2170–2370, z 662–762 (no footprint / road within 5 m; work/module-m4 search), facades face south (+z);
// row x 2207–2338 fits the 60° eye-level frame from (2272, 758) with every building whole.
export const LOOKDEV = { x0: 2207, zf: 690, cam: [2272, 1.7, 758, 2272, 15.0, 680, 60] };
export function lookdevBuildings(heightAt) {
  // [width m, depth m, floors, style, shop, wall colour (sRGB, palette.json crop-board walls ×1.2*)]
  const L = [[22, 14, 18, 4, 0, '#cdc1b3'], [24, 13, 11, 3, 1, '#c09c8e'], [18, 12, 6, 1, 1, '#d9d8d6'],
    [12, 10, 1, 1, 1, '#bdb4ac'], [12, 10, 2, 2, 1, '#c4bcb0'], [11, 10, 3, 5, 0, '#c7bca6'], [10, 9, 2, 5, 0, '#a69c8a'], [11, 10, 4, 5, 0, '#d2c4b5']];
  const ST = { 1: [3.3, 2.9], 2: [3.6, 3.0], 3: [3.3, 2.9], 4: [3.6, 2.9], 5: [3.6, 3.4] }, GH = { 1: 4.2, 2: 4.5, 3: 4.2, 4: 4.5, 5: 4.0 };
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
