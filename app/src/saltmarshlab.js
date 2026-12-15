// veg-saltmarsh lookdev bench (own code, MIT): 运城盐湖 brine pool + shore — 芦苇 belt along the water, red 碱蓬 carpet on the wet
// crust nearest the brine, green/yellow 碱蓬 patches on the drier crust behind, an earth dyke. Lab only, not a scene.
// ?cam=n2|m10|m30|f120|a70  ?t=noon|dusk  ?season=summer|autumn|winter (default autumn)  ?sm=0 (asset off)  ?smwind=0  ?smshadow=0  (SM knobs: smjn smln smlb smk0 smjc smlc)
import * as THREE from 'three';
import { makeSaltmarsh, scatterJianpeng, scatterLuwei, voronoi, paintGroundTint, hash2, SM } from './modules/saltmarsh.js';
const q = new URLSearchParams(location.search), cam = q.get('cam') || 'm10', T = q.get('t') || 'noon', ON = q.get('sm') !== '0';
const R = new THREE.WebGLRenderer({ antialias: true }); R.setSize(innerWidth, innerHeight); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = T === 'dusk' ? 0.9 : 1.0; document.body.appendChild(R.domElement);
const S = new THREE.Scene(); const skyC = new THREE.Color(T === 'dusk' ? 0xe0b48e : 0xb4cbe0); S.background = skyC; S.fog = new THREE.Fog(skyC, 220, 1400);
S.add(new THREE.HemisphereLight(T === 'dusk' ? 0xf2c9a6 : 0xd2e2f2, 0x6a6258, T === 'dusk' ? 1.1 : 1.6));
const sun = new THREE.DirectionalLight(T === 'dusk' ? 0xffa766 : 0xfff2df, T === 'dusk' ? 2.3 : 3.0);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -28; sc.right = sc.top = 28; sc.far = 260; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; S.add(sun);

// ---------- terrain: shoreline x = s(z); water for x < s; crust rising gently; dyke at e = 52–60 m
const s = (z) => 2 * Math.sin(z * 0.05) + 1.2 * Math.sin(z * 0.13 + 1);
const DY0 = 52, DY1 = 60;
const hgt = (x, z) => { const e = x - s(z); if (e < 0) return -Math.min(0.55, -e * 0.09);
  let y = Math.min(0.22, e * 0.015) + 0.015 * Math.sin(x * 0.7 + z * 0.4) * Math.min(1, e);
  if (e > DY0 - 4 && e < DY1 + 4) y += 1.3 * Math.min(1, Math.max(0, Math.min(e - (DY0 - 4), DY1 + 4 - e) / 4));
  return y; };
const X0 = -150, X1 = 250, Z0 = -200, Z1 = 200, GW = X1 - X0;
const gGeo = new THREE.PlaneGeometry(GW, Z1 - Z0, 400, 400); gGeo.rotateX(-Math.PI / 2); gGeo.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
{ const p = gGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hgt(p.getX(i), p.getZ(i))); gGeo.computeVertexNormals(); }
// ground canvas (runtime, no files): crust / rime / wet mud band / dyke earth / underwater mud, then the patch tint (far LOD carrier)
const GC = 2048, mpp = GW / GC, gcv = document.createElement('canvas'); gcv.width = gcv.height = GC; const gg = gcv.getContext('2d');
const toPx = (x, z) => [(x - X0) / mpp, (z - Z0) / mpp];
const vn = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);   // smooth value noise
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), e = hash2(xi + 1, zi + 1); return a + (b - a) * ux + (c - a) * uz + (a - b - c + e) * ux * uz; };
{ const img = gg.createImageData(GC, GC), d = img.data;
  for (let py = 0; py < GC; py++) for (let px = 0; px < GC; px++) { const x = X0 + px * mpp, z = Z0 + py * mpp, e = x - s(z), o = (py * GC + px) * 4;
    const n1 = vn(x * 1.7, z * 1.7) * 0.6 + vn(x * 5.3, z * 5.3) * 0.4, n3 = vn(x / 9, z / 9), rime = vn(x / 2.2 + 7, z / 2.2 + 3) * 0.7 + vn(x * 0.9, z * 0.9) * 0.3;
    let c = [216 - 22 * n3, 212 - 20 * n3, 202 - 16 * n3];   // salt crust #D8D4CA, broad variation
    if (rime > 0.62) { const k = Math.min(1, (rime - 0.62) * 8); c = c.map((v, i) => v + ([238, 237, 231][i] - v) * k); }   // rime (芒硝 white) flecks, irregular
    c = c.map(v => v - 16 * (n1 - 0.5));
    const wet = 1 - Math.min(1, Math.max(0, (e - 0.2) / 2.2)); if (e > -1) c = c.map((v, k) => v * (1 - 0.72 * wet) + [58, 53, 48][k] * 0.72 * wet);   // wet black mud band (盐湖黑泥)
    if (e <= -1) c = [70, 66, 60].map(v => v - 12 * (n1 - 0.5));
    if (e > DY0 - 4 && e < DY1 + 4) c = [138 - 14 * (n1 - 0.5), 122 - 12 * (n1 - 0.5), 98 - 10 * (n1 - 0.5)];   // dyke earth
    d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
  gg.putImageData(img, 0, 0); }

// ---------- plants
const REED_Z = 15;
const reedEnd = (z) => 4.5 + 1.5 * Math.sin(z * 0.21);
const inReed = (x, z) => { const e = x - s(z); if (z < REED_Z && e > -3 && e < reedEnd(z)) return true; if (Math.abs(e - 30) < 1.2 && z > -60 && z < 60) return true; return false; };
const jp = scatterJianpeng(-10, 60, -110, 110, (x, z) => {
  const e = x - s(z); if (e < 0.4 || e > DY1 + 2 || inReed(x, z) || inReed(x - 0.6, z) || inReed(x + 0.6, z)) return null;
  if (e > DY0 - 4 && e < DY1 + 4 && Math.abs(e - (DY0 + DY1) / 2) > 3.2) return null;   // dyke slopes bare, sparse on top
  const brine = z >= REED_Z ? 1 - THREE.MathUtils.smoothstep(e, 3, 22) : 0.75 * (1 - THREE.MathUtils.smoothstep(e, 6, 24));
  const zone = Math.min(1, Math.max(0, brine + (voronoi(x, z, 7, 11).h - 0.5) * 0.35));
  const v = voronoi(x, z, 3, 5), cover = 0.32 + 0.38 * zone; if (v.h > cover || v.d > 0.55 + 0.25 * hash2(x * 3.1, z * 2.7)) return null;
  return { zone, spacing: zone > 0.6 ? 0.2 : 0.32, y: hgt(x, z) - 0.01, scale: 0.85 + 0.3 * voronoi(x, z, 3, 5).h };
}, 5, 0.2);
const lw = scatterLuwei(-12, 40, -110, REED_Z + 0.5, (x, z) => { if (!inReed(x, z)) return null; const e = x - s(z), v = voronoi(x, z, 4, 21);
  const edge = Math.min(1, Math.max(0, Math.min(e + 3, reedEnd(z) - e) / 1.5));   // ragged, shorter at the stand edges
  return { vigour: (0.35 + 0.65 * v.h) * (0.55 + 0.45 * edge), density: 45 * (0.6 + 0.4 * edge), y: Math.max(hgt(x, z), -0.55) }; }, 9, 0.9, [1.0, 2.2]);
// far-LOD carrier: patch tint on its own layer, faded in with distance (cards thin out → the ground carries the colour; GoT far LOD)
const tcv = document.createElement('canvas'); tcv.width = tcv.height = GC; const tg = tcv.getContext('2d');
paintGroundTint(tg, toPx, mpp, jp, lw);
const ttex = new THREE.CanvasTexture(tcv); ttex.colorSpace = THREE.SRGBColorSpace; ttex.anisotropy = 8;
const gtex = new THREE.CanvasTexture(gcv); gtex.colorSpace = THREE.SRGBColorSpace; gtex.anisotropy = 8;
const gmat = new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.95 });
{ const dc = document.createElement('canvas'); dc.width = dc.height = 256; const dg = dc.getContext('2d'), im = dg.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const x = i % 256, y = (i / 256) | 0, v = 200 + 55 * hash2(x, y) * (0.6 + 0.4 * hash2(x >> 3, y >> 3)); im.data.set([v, v, v, 255], i * 4); }
  dg.putImageData(im, 0, 0); const dt = new THREE.CanvasTexture(dc); dt.wrapS = dt.wrapT = THREE.RepeatWrapping;
  gmat.onBeforeCompile = (sh) => { sh.uniforms.uDet = { value: dt }; sh.uniforms.uTint = { value: ttex }; sh.uniforms.uTintOn = { value: ON ? 1 : 0 };
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform sampler2D uDet; uniform sampler2D uTint; uniform float uTintOn; varying vec3 vWp;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.82, 1.0, texture2D(uDet, vWp.xz / 2.3).r) * mix(0.9, 1.05, texture2D(uDet, vWp.xz / 17.0).g);\n{ vec4 tn = texture2D(uTint, vMapUv); float fd = smoothstep(14.0, 60.0, distance(vWp, cameraPosition)); diffuseColor.rgb = mix(diffuseColor.rgb, tn.rgb, tn.a * mix(0.25, 1.0, fd) * uTintOn); }'); }; }
const ground = new THREE.Mesh(gGeo, gmat); ground.receiveShadow = true; S.add(ground);
// brine: milky green-blue, low gloss, sky reflection from a tiny gradient environment
const pm = new THREE.PMREMGenerator(R), skyS = new THREE.Scene();
{ const sg = new THREE.SphereGeometry(50, 32, 16), cols = []; const top = new THREE.Color(T === 'dusk' ? 0x8aa0c0 : 0x6f9ccc), hor = skyC.clone();
  for (let i = 0; i < sg.attributes.position.count; i++) { const y = sg.attributes.position.getY(i) / 50; const c = hor.clone().lerp(top, Math.max(0, y)); if (y < 0) c.multiplyScalar(0.5); cols.push(c.r, c.g, c.b); }
  sg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); skyS.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); }
const env = pm.fromScene(skyS).texture;
const water = new THREE.Mesh(new THREE.PlaneGeometry(GW, Z1 - Z0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8faaa2, roughness: 0.18, metalness: 0, envMap: env, envMapIntensity: 0.9, transparent: true, opacity: 0.86 }));
water.position.set((X0 + X1) / 2, -0.04, (Z0 + Z1) / 2); water.receiveShadow = true; S.add(water);

// ---------- cameras
const E = 1.6;
const P = { n2: [[s(17.2) + 3.0, E, 17.2], [s(14) + 1.6, 0.75, 14.0]], m10: [[s(24) + 7.0, E, 24], [s(14) + 1.0, 0.8, 14]], m30: [[s(40) + 22, 1.7, 40], [s(15) + 2, 0.6, 15]],
  f120: [[s(110) + 40, 3.0, 110], [s(0) + 3, 0.5, 0]], a70: [[s(40) + 40, 70, 40], [s(0) + 8, 0, -5]] }[cam] || [[s(24) + 7, E, 24], [s(14) + 1, 0.8, 14]];
const C = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 3000); C.position.set(...P[0]); C.lookAt(...P[1]);
const tgt = new THREE.Vector3(...P[1]); if (cam === 'f120' || cam === 'a70') tgt.lerp(C.position, 0.0);
sun.target.position.copy(tgt); S.add(sun.target);
if (T === 'dusk') sun.position.set(-70, 8, 18); else sun.position.set(10, 34, 30); sun.position.add(sun.target.position);

let SMG = null; const t0 = performance.now();
if (ON) { SMG = makeSaltmarsh({ jp, lw, camera: C, renderer: R }); S.add(SMG.group); if (q.get('atlas') === '1') window.__atlas = SMG.atlas.canvas.toDataURL(); }
const buildMs = performance.now() - t0;
let f = 0; const tick = () => { SMG && SMG.update(); R.render(S, C); f++;
  if (f === 6 && SMG) { SMG.group.visible = false; R.render(S, C); const b = { ...R.info.render }; SMG.group.visible = true; R.render(S, C); const a = R.info.render;
    window.__stats = { cam, t: T, season: SM.season, draws: a.calls, tris: a.triangles, base: { draws: b.calls, tris: b.triangles }, smDraws: a.calls - b.calls, smTris: a.triangles - b.triangles,
      saltmarsh: window.__saltmarsh || null, buildMs: Math.round(buildMs), err: R.getContext().getError(), placed: { jp: jp.length, lwClumps: lw.length } };
    window.__done = true; }
  else if (f === 6) { const a = R.info.render; window.__stats = { cam, draws: a.calls, tris: a.triangles, err: R.getContext().getError() }; window.__done = true; }
  else requestAnimationFrame(tick); };
requestAnimationFrame(tick);
