// veg-kit-2 · procedural species presets for the tree kit (own code, MIT like the repo; 0 B texture files, canvas cards at runtime).
// Each preset = treeTrunk params + leafCrownLobed params + leaf card painter + summer colour (HSL) + leaf roughness.
// Specs (运城 2024–2026 采购/苗木规格, RESEARCH_veg2.md): 白蜡 胸径12–15 cm, 分枝点 2.8 m, 高 5–7 m, 冠幅 3–3.5 m, 卵圆冠, 奇数羽状复叶;
// 大叶女贞 胸径 6–15 cm, 分枝点 2.0–2.5 m, 高 4.5–6 m, 冠幅 2.2–3.5 m, 浓密圆卵冠, 常绿革质有光泽, 深绿.
import * as THREE from 'three';
import { M2, treeTrunk, leafCrownLobed } from './vegetation.js';
import { fatongTree, FATONG } from './fatong.js';
import { trees6Tree, TREES6 } from './trees6.js';

const rng = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
function cardTex(cv, cov) { if (cov) return cov(cv, 0.5); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// 白蜡: pinnate compound leaves — 7 lanceolate leaflets on a rachis, ~9 leaves per card, bright luminance
export function pinnateCard(size = 128, seed = 53, cov = null) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), r = rng(seed); g.clearRect(0, 0, size, size);
  for (let k = 0; k < 11; k++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * size * 0.3, x = size / 2 + Math.cos(a) * d, y = size / 2 + Math.sin(a) * d, L = size * (0.26 + r() * 0.1);
    g.save(); g.translate(x, y); g.rotate(r() * 6.283);
    g.strokeStyle = 'rgb(150,160,110)'; g.lineWidth = size * 0.006; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
    for (let j = 0; j < 7; j++) { const u = -L / 2 + (j + 0.5) * L / 7, side = j === 6 ? 0 : (j % 2 ? 1 : -1), Lm = (170 + r() * 80) | 0;
      for (const sgn of side === 0 ? [0] : [1, -1]) { g.save(); g.translate(j === 6 ? L / 2 : u, 0); g.rotate(sgn ? sgn * (0.95 + r() * 0.2) : 0);
        g.fillStyle = `rgb(${(Lm * 0.9) | 0},${Lm},${(Lm * 0.72) | 0})`; g.beginPath(); g.ellipse(size * 0.034, 0, size * 0.036, size * 0.012, 0, 0, 6.283); g.fill(); g.restore(); } }
    g.restore(); }
  return cardTex(cv, cov);
}
// 大叶女贞: opposite elliptic glossy leaves, dense, a pale highlight stripe per leaf (wax sheen), darker luminance
export function ellipticCard(size = 128, seed = 61, cov = null) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), r = rng(seed); g.clearRect(0, 0, size, size);
  for (let k = 0; k < 150; k++) { const a = r() * 6.283, d = Math.pow(r(), 0.55) * size * 0.43, x = size / 2 + Math.cos(a) * d, y = size / 2 + Math.sin(a) * d, L = (120 + r() * 90) | 0;
    g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${(L * 0.86) | 0},${L},${(L * 0.78) | 0})`;
    g.beginPath(); g.ellipse(0, 0, size * 0.05, size * 0.024, 0, 0, 6.283); g.fill();
    g.fillStyle = `rgba(255,255,240,${0.18 + r() * 0.12})`; g.beginPath(); g.ellipse(-size * 0.008, -size * 0.006, size * 0.03, size * 0.006, 0, 0, 6.283); g.fill(); g.restore(); }
  return cardTex(cv, cov);
}

export const SPECIES = {
  baila: { zh: '白蜡', id: 've.baila', deciduous: true, roughness: 0.82,
    trunk: { seed: 11, height: 3.6, r0: 0.1, taper: 0.4, flare: 0.04, forkH: 2.8, limbs: 5, limbEl: 0.7, limbLen: 1.25, limbR: 0.055, twigs: 3 },
    crown: { cards: 150, cy: 4.9, rx: 1.75, ry: 1.55, seed: 37, spread: 0.78, size: [1.35, 0.6] }, colour: [0.25, 0.44, 0.25], card: pinnateCard },
  nvzhen: { zh: '大叶女贞', id: 've.nvzhen_tree', deciduous: false, roughness: 0.5,
    trunk: { seed: 23, height: 2.9, r0: 0.085, taper: 0.38, flare: 0.04, forkH: 2.2, limbs: 6, limbEl: 0.85, limbLen: 1.0, limbR: 0.05, twigs: 3 },
    crown: { cards: 190, cy: 4.0, rx: 1.55, ry: 1.45, seed: 43, spread: 0.7, size: [1.15, 0.55] }, colour: [0.31, 0.42, 0.14], card: ellipticCard },
  // veg-fatong: 杯状形 三股六叉十二枝 skeleton + 5-lobed twig-cluster cards + Voronoi camouflage bark (own module, fatong.js)
  fatong: { zh: '法桐', id: 've.fatong', deciduous: true, build: fatongTree, presets: FATONG },
  // veg-trees6 (trees6.js): tiered spray plates + hanging sprays / hanging frond strands / fan-leaf spur clusters; opt.season = summer|autumn
  xuesong: { zh: '雪松', id: 've.xuesong', deciduous: false, seasons: true, build: (age, o = {}) => trees6Tree('xuesong', age, o.season), presets: TREES6.xuesong },
  chuiliu: { zh: '垂柳', id: 've.chuiliu', deciduous: true, seasons: true, build: (age, o = {}) => trees6Tree('chuiliu', age, o.season), presets: TREES6.chuiliu },
  yinxing: { zh: '银杏', id: 've.yinxing', deciduous: true, seasons: true, build: (age, o = {}) => trees6Tree('yinxing', age, o.season), presets: TREES6.yinxing },
};

// near tree for a preset: { trunk, crown, trunkMat, crownMat, box, crownCentre, colour }
export function speciesTree(key, cov = null, opt = {}) {
  if (SPECIES[key].build) return SPECIES[key].seasons ? SPECIES[key].build(opt.age || 'mature', opt) : SPECIES[key].build(opt.age || 'mature');
  const S = SPECIES[key], T = { ...M2.trunk, ...S.trunk }, C = S.crown, TK = treeTrunk(T);
  const crown = leafCrownLobed(TK.tips, Math.round(C.cards * (opt.cardsMul || 1)), C.cy, C.rx, C.ry, C.seed, [1, 1, 1], 1, C.spread, C.size);
  const trunkMat = new THREE.MeshStandardMaterial({ color: M2.bark.color, roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({ map: S.card(128, C.seed, cov), alphaTest: 0.5, side: THREE.DoubleSide, roughness: S.roughness, vertexColors: true });
  TK.geo.computeBoundingBox(); crown.computeBoundingBox(); const box = TK.geo.boundingBox.clone().union(crown.boundingBox);
  return { trunk: TK.geo, crown, trunkMat, crownMat, box, crownCentre: crown.boundingBox.getCenter(new THREE.Vector3()), colour: S.colour, spec: S };
}
