// CC0 PBR materials (Poly Haven, 1K) + procedural canvas textures. UVs everywhere are in metres,
// so `size` = how many metres one texture tile covers.
import * as THREE from 'three';
const TEX = import.meta.env.BASE_URL + 'tex/';
const loader = new THREE.TextureLoader();
let maxAniso = 8;
export function setAniso(a) { maxAniso = a; }

function tex(url, srgb, size) {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / size, 1 / size);
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function pbr(name, size, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex(TEX + name + '_Diffuse.webp', true, size),
    normalMap: tex(TEX + name + '_nor_gl.webp', false, size),
    roughnessMap: tex(TEX + name + '_arm.webp', false, size),
    roughness: 1, metalness: 0, ...opts,
  });
  m.normalScale = new THREE.Vector2(opts.normal ?? 1, opts.normal ?? 1);
  return m;
}

// --- procedural: residential facade bay (3.4 m wide × 3 m floor) ---
export function facadeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#d9d4cb'; g.fillRect(0, 0, 256, 256);
  // subtle render noise
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  // floor band
  g.fillStyle = '#c9c2b6'; g.fillRect(0, 236, 256, 20);
  // window (aluminium frame, blue-grey glass, 1.8 m × 1.5 m)
  const x = 60, y = 70, w = 136, h = 120;
  g.fillStyle = '#b8bcbf'; g.fillRect(x - 6, y - 6, w + 12, h + 12);
  const grd = g.createLinearGradient(0, y, 0, y + h); grd.addColorStop(0, '#5d6f7d'); grd.addColorStop(0.5, '#3a4752'); grd.addColorStop(1, '#2a333b');
  g.fillStyle = grd; g.fillRect(x, y, w, h);
  g.fillStyle = '#c4c7c9'; g.fillRect(x + w / 2 - 3, y, 6, h); g.fillRect(x, y + 34, w, 5);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + 50, y); g.lineTo(x + 80, y); g.lineTo(x + 30, y + h); g.fill();
  // sill + AC unit on some (drawn always; variety via tint)
  g.fillStyle = '#e6e2da'; g.fillRect(x - 10, y + h + 6, w + 20, 7);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  return t;
}
// --- 钟楼小区 13F high-rise, whole-height facade (2 bays × 3.4 m wide, 13 floors × 3 m tall), realism pass 1 ---
// Built only from existing refs (user 2026-12-02 18:37: 「做成现有资料一样的就行」): offline reference frames (not in repo) —
// 3F grey-brick 底商裙楼 with dark piers + shop sign band (正面灰砖/斜侧 frames), upper residential walls cream with
// red-brick strips and a yellow top band (阳台对望 frame). Colours from work/realism1/colour_samples.txt, lifted to
// albedo. Window rhythm, balcony/AC placement, sign colours, podium = same footprint as tower: all 【估】.
export function zl13Facade() {
  const W = 512, H = 1040, FL = H / 13, BW = W / 2;           // 80 px per floor, 256 px per bay
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [c, g] = mk(), [ce, ge] = mk();
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const yTop = (i) => H - (i + 1) * FL;                         // canvas y of the top of floor i (0 = ground)
  const noise = (x, y, w, h, n, a) => { for (let k = 0; k < n; k++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; g.fillRect(x + rnd() * w, y + rnd() * h, 2 + rnd() * 3, 1 + rnd() * 2); } };
  const bricks = (x, y, w, h, base, dark) => {                 // running bond, 0.24 × 0.06 m ≈ 18 × 2 px → draw coarser
    g.fillStyle = base; g.fillRect(x, y, w, h);
    g.fillStyle = dark; for (let yy = y; yy < y + h; yy += 5) { g.fillRect(x, yy, w, 1); const off = ((yy - y) / 5) % 2 ? 9 : 0; for (let xx = x + off; xx < x + w; xx += 18) g.fillRect(xx, yy, 1, 5); }
    noise(x, y, w, h, w * h / 60, 0.08);
  };
  const win = (x, y, w, h, frame, lit) => {
    g.fillStyle = frame; g.fillRect(x - 4, y - 4, w + 8, h + 8);
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#6a7a86'); gr.addColorStop(0.55, '#3b4650'); gr.addColorStop(1, '#2b333a');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.fillStyle = frame; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.3, w, 3);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.35, y); g.lineTo(x + w * 0.55, y); g.lineTo(x + w * 0.2, y + h); g.fill();
    ge.fillStyle = '#fff'; ge.fillRect(x + 2, y + 2, w - 4, h - 4);   // pass 2: glass mask for interior mapping (lit share decided in the shader)
  };
  // ground floor (0–3 m): shopfronts between grey-brick piers, sign band on top
  const SIGN = ['#b23a3a', '#c9a227', '#2d5d9c', '#b5486a'];
  bricks(0, yTop(2), W, FL * 3, '#87908f', '#6c7473');
  for (let b = 0; b < 2; b++) {
    const x0 = b * BW;
    g.fillStyle = '#6e7877'; g.fillRect(x0, yTop(0), 26, FL);                                   // dark pier
    const y = yTop(0) + 22, x = x0 + 34, w = BW - 44, h = FL - 24;
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#4a4640'); gr.addColorStop(1, '#2a2724'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.fillStyle = '#9aa0a2'; for (let k = 1; k < 4; k++) g.fillRect(x + k * w / 4, y, 3, h);
    g.fillStyle = SIGN[(b + 1) % 4]; g.fillRect(x0 + 26, yTop(0) + 2, BW - 26, 18);              // 门头 sign band
    g.fillStyle = 'rgba(255,255,255,0.85)'; for (let k = 0; k < 4; k++) g.fillRect(x0 + 70 + k * 30, yTop(0) + 6, 20, 10);
    ge.fillStyle = '#fff'; ge.fillRect(x, y, w, h);   // shopfront glass (pass 2 mask)
  }
  // podium floors 2–3: grey brick, dark piers, white-framed windows
  for (let i = 1; i <= 2; i++) for (let b = 0; b < 2; b++) {
    const x0 = b * BW; g.fillStyle = '#6e7877'; g.fillRect(x0, yTop(i), 26, FL);
    win(x0 + 70, yTop(i) + 18, 140, 46, '#e9e9e4', rnd() < 0.4);
  }
  g.fillStyle = '#a9aeab'; g.fillRect(0, yTop(2) - 8, W, 10);                                   // podium cornice
  g.fillStyle = '#5c6260'; g.fillRect(0, yTop(2) + 2, W, 2);
  // residential floors 4–12: cream render + red-brick strip on the pier between bays
  g.fillStyle = '#d3c9ae'; g.fillRect(0, yTop(12), W, FL * 9 - 8);
  noise(0, yTop(12), W, FL * 9, 9000, 0.05);
  for (let b = 0; b < 2; b++) { const x0 = b * BW; for (let yy = yTop(12); yy < yTop(3) + FL - 8; yy += 5) { g.fillStyle = '#8c5444'; g.fillRect(x0, yy, 34, 4); g.fillStyle = '#7a4639'; g.fillRect(x0 + ((yy / 5) % 2 ? 8 : 17), yy, 1, 4); } }
  for (let i = 3; i <= 12; i++) {
    g.fillStyle = 'rgba(120,100,80,0.18)'; g.fillRect(0, yTop(i) + FL - 4, W, 3);               // floor line / stain
    for (let b = 0; b < 2; b++) {
      const x0 = b * BW, bal = (b === 1);                                                         // every 2nd bay = enclosed balcony 【估】
      if (bal) {
        g.fillStyle = '#e3ddcc'; g.fillRect(x0 + 52, yTop(i) + 50, 180, 26);                     // balcony parapet
        win(x0 + 58, yTop(i) + 12, 168, 36, '#f0efe9', rnd() < 0.35);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x0 + 52, yTop(i) + 76, 180, 3);
      } else {
        win(x0 + 82, yTop(i) + 18, 104, 44, '#ecebe5', rnd() < 0.35);
        g.fillStyle = '#e4e0d6'; g.fillRect(x0 + 76, yTop(i) + 66, 116, 4);                      // sill
      }
      if (rnd() < 0.45) { const ax = x0 + (bal ? 200 : 196), ay = yTop(i) + 52; g.fillStyle = '#e8e8e4'; g.fillRect(ax, ay, 34, 22); g.fillStyle = '#9a9a96'; g.beginPath(); g.arc(ax + 12, ay + 11, 8, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(ax, ay + 22, 34, 3); }
      if (rnd() < 0.2) { g.fillStyle = 'rgba(70,60,50,0.18)'; g.fillRect(x0 + 120 + rnd() * 60, yTop(i) + 70, 4, 30); }   // rust/water streak
    }
  }
  // top floor band (floor 13) yellow, parapet
  g.fillStyle = '#c7b27c'; g.fillRect(0, 0, W, FL); noise(0, 0, W, FL, 1200, 0.06);
  for (let b = 0; b < 2; b++) win(b * BW + 82, 22, 104, 40, '#ecebe5', rnd() < 0.3);
  g.fillStyle = '#a99766'; g.fillRect(0, 0, W, 8);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  const e = new THREE.CanvasTexture(ce); e.wrapS = THREE.RepeatWrapping; e.wrapT = THREE.ClampToEdgeWrapping; e.colorSpace = THREE.SRGBColorSpace;
  return { map: t, emissive: e };
}
// glass mask for the generic residential bay (pass 2): white where facadeTexture() draws glass, one tile = one bay ×
// one floor (same UV as the facade). windows.js decides which rooms are lit (~60 %) and draws the interior.
export function facadeEmissive() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff'; g.fillRect(60, 70, 136, 120);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// --- 斗拱 band (painted brackets, 旋子彩画 style blue-green + gold) ---
export function dougongTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#2b3a3a'; g.fillRect(0, 0, 256, 128);
  for (const x0 of [0, 128]) {
    g.fillStyle = '#2f6d6a'; g.fillRect(x0 + 34, 70, 60, 40);   // 坐斗
    g.fillStyle = '#1f4f7a'; g.fillRect(x0 + 14, 46, 100, 20); // 拱
    g.fillStyle = '#2f6d6a'; g.fillRect(x0 + 4, 22, 120, 20);
    g.fillStyle = '#1f4f7a'; g.fillRect(x0 + 24, 2, 80, 18);
    g.strokeStyle = '#d7b15a'; g.lineWidth = 2; g.strokeRect(x0 + 34, 70, 60, 40); g.strokeRect(x0 + 14, 46, 100, 20); g.strokeRect(x0 + 4, 22, 120, 20);
  }
  g.fillStyle = '#6e3524'; g.fillRect(0, 112, 256, 16); // 额枋
  g.fillStyle = '#d7b15a'; g.fillRect(0, 112, 256, 2);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// --- 隔扇 lattice wall (red frame, 方格 lattice, paper behind) ---
export function latticeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#6a3220'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#3a2a22'; g.fillRect(16, 16, 224, 150);
  g.strokeStyle = '#7a3c26'; g.lineWidth = 5;
  for (let i = 16; i <= 240; i += 22) { g.beginPath(); g.moveTo(i, 16); g.lineTo(i, 166); g.stroke(); }
  for (let j = 16; j <= 166; j += 22) { g.beginPath(); g.moveTo(16, j); g.lineTo(240, j); g.stroke(); }
  g.fillStyle = '#5e2c1c'; g.fillRect(16, 182, 224, 58); // 裙板
  g.strokeStyle = '#c99a45'; g.lineWidth = 2; g.strokeRect(30, 192, 196, 38);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// --- road marking strip textures ---
export function markingTexture(kind) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 128; const g = c.getContext('2d');
  g.clearRect(0, 0, 32, 128);
  if (kind === 'dash') { g.fillStyle = '#f2f2ee'; g.fillRect(6, 0, 20, 48); }          // 白虚线 2 m / 4 m 间隔（按 6 m 周期）
  else if (kind === 'double') { g.fillStyle = '#e8c23a'; g.fillRect(0, 0, 10, 128); g.fillRect(22, 0, 10, 128); } // 黄双实线
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// box-project UVs in metres for any geometry (used for brick/plaster on landmarks)
export function boxUV(geo) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  const e = new THREE.Matrix4();
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; }
    else if (ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; }
    else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// --- photo-matched procedural textures (colours sampled from reference photos; no photo pixels used) ---
function rnd(s) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
// 青灰城砖, running bond. 512 px = 2 m → brick 0.42 × 0.105 m. Base colour ≈ #a6a29e (钟楼城台, 2025 aerial).
export function greyBrickTexture(base = [166, 162, 158], seed = 7) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = rnd(seed);
  g.fillStyle = `rgb(${base.map(v => v + 14)})`; g.fillRect(0, 0, 512, 512); // mortar (lighter)
  const bh = 27, bw = 107;
  for (let row = 0; row * bh < 512; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < 512 + bw; x += bw) {
      const k = (r() - 0.5) * 22, b2 = (r() - 0.5) * 8;
      g.fillStyle = `rgb(${base[0] + k},${base[1] + k},${base[2] + k + b2})`;
      g.fillRect(x + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
      if (r() < 0.25) { g.fillStyle = `rgba(60,55,50,${r() * 0.12})`; g.fillRect(x + off + 1.5 + r() * 60, row * bh + 1.5, 20 + r() * 40, bh - 3); }
    }
  }
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${r() * 0.06})`; g.fillRect(r() * 512, r() * 512, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  const bump = new THREE.CanvasTexture(c); bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map: t, bump };
}
export function greyBrickMat(size = 2, base, seed) {
  const { map, bump } = greyBrickTexture(base, seed); map.repeat.set(1 / size, 1 / size); bump.repeat.set(1 / size, 1 / size);
  return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.5, roughness: 0.92 });
}
// 筒瓦 roof: u across eave (m), v up slope (m). 256 px = 1 m; 筒瓦 pitch 0.25 m, tile course 0.3 m.
export function tongwaTexture(body = [126, 124, 118], seed = 3) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rnd(seed);
  g.fillStyle = `rgb(${body.map(v => v - 30)})`; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 64) {
    for (let y = 0; y < 256; y += 77) {
      const k = (r() - 0.5) * 14;
      const gr = g.createLinearGradient(x, 0, x + 64, 0);
      gr.addColorStop(0, `rgb(${body.map(v => v - 40 + k)})`); gr.addColorStop(0.15, `rgb(${body.map(v => v - 15 + k)})`);
      gr.addColorStop(0.5, `rgb(${body.map(v => v + 12 + k)})`); gr.addColorStop(0.85, `rgb(${body.map(v => v - 15 + k)})`); gr.addColorStop(1, `rgb(${body.map(v => v - 40 + k)})`);
      g.fillStyle = gr; g.fillRect(x + 14, y, 36, 75);
      g.fillStyle = `rgba(0,0,0,0.35)`; g.fillRect(x + 14, y + 72, 36, 4);
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  const bump = new THREE.CanvasTexture(c); bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map: t, bump };
}
export function tongwaMat(body, opts = {}) {
  const { map, bump } = tongwaTexture(body); return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2, roughness: 0.75, ...opts });
}
