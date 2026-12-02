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
    map: tex(TEX + name + '_Diffuse.jpg', true, size),
    normalMap: tex(TEX + name + '_nor_gl.jpg', false, size),
    roughnessMap: tex(TEX + name + '_arm.jpg', false, size),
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
// lit-window emissive for night
export function facadeEmissive() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffcf8a'; g.fillRect(62, 72, 132, 116);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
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
  g.fillStyle = '#8b1d16'; g.fillRect(0, 112, 256, 16); // 额枋
  g.fillStyle = '#d7b15a'; g.fillRect(0, 112, 256, 2);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// --- 隔扇 lattice wall (red frame, 方格 lattice, paper behind) ---
export function latticeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#7a1912'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#3a2a22'; g.fillRect(16, 16, 224, 150);
  g.strokeStyle = '#8f2318'; g.lineWidth = 5;
  for (let i = 16; i <= 240; i += 22) { g.beginPath(); g.moveTo(i, 16); g.lineTo(i, 166); g.stroke(); }
  for (let j = 16; j <= 166; j += 22) { g.beginPath(); g.moveTo(16, j); g.lineTo(240, j); g.stroke(); }
  g.fillStyle = '#6d1610'; g.fillRect(16, 182, 224, 58); // 裙板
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
