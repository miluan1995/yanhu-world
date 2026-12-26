// r12 (v0.13): per-building facades — one canvas atlas of 8 facade styles × (upper floor | ground-floor shop), picked per
// building by attribute aFac = (style, shopfront) from data/facades.json (tools/facades/gen_facades.py).
// Own procedural drawing only (no photo pixels): proportions, window rhythm, balcony type and the wall colours (sRGB hex
// numbers, applied as per-building vertex colour through a tint mask) were read off the 豆包 F-group street photos, which
// stay local reference. One tile = one bay × one floor of its style (uv = bays, floors), so every style keeps the
// interior-window cell grid (windows.js) and the weathering pass (aging.js) of the generic bay. Shop sign bands are plain
// colour bands (no text), colour per bay from a hash. ?fac=0 → the v0.12 generic bay everywhere.
import * as THREE from 'three';
import { KIT, KIT_MODE, KIT_GLSL, kitUniforms, BLDG2, BAGE, BAGE2, BAGE3, KIT_PX_GLSL } from './bldgkit.js';   // module-m4 generic-building kit (?bkit=off|slice|all)

export const FAC_COLS = 13, FAC_ROWS = 2, T = 256, PAD = 8;   // atlas 3328 × 512 (city-6: + 5 class styles), 8 px wrap gutter per tile
const S = T - 2 * PAD;

// drawing helpers: c = colour ctx, m = mask ctx (R glass, G wall-tint, B sign band)
function tileCtx() {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = T; return [c, c.getContext('2d')]; };
  const [cc, c] = mk(), [mc, m] = mk(); m.fillStyle = '#000'; m.fillRect(0, 0, T, T);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rect = (x, y, w, h, col, mk = '#000') => { c.fillStyle = col; c.fillRect(x, y, w, h); m.fillStyle = mk; m.fillRect(x, y, w, h); };
  const wall = (x, y, w, h, base = '#ededeb') => rect(x, y, w, h, base, '#00ff00');
  const noise = (x, y, w, h, n, a) => { for (let k = 0; k < n; k++) { c.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * a})`; c.fillRect(x + rnd() * w, y + rnd() * h, 2, 2); } };
  const tiles = (x, y, w, h, tw, th, a = 0.10) => { c.fillStyle = `rgba(0,0,0,${a})`; for (let yy = y; yy < y + h; yy += th) c.fillRect(x, yy, w, 1); for (let xx = x; xx < x + w; xx += tw) c.fillRect(xx, y, 1, h); };
  const glass = (x, y, w, h, top = '#5a768d', bot = '#212b35') => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, top); g.addColorStop(0.45, '#3b5163'); g.addColorStop(1, bot); c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(200,225,248,0.16)'; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w * .34, y); c.lineTo(x + w * .54, y); c.lineTo(x + w * .2, y + h); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x, y, w, Math.max(4, Math.floor(h * 0.12))); m.fillStyle = '#ff0000'; m.fillRect(x, y, w, h); };
  const win = (x, y, w, h, frame = '#c8cacb', fw = 6, mull = 2) => { rect(x - fw, y - fw, w + 2 * fw, h + 2 * fw, frame); glass(x, y, w, h);
    c.fillStyle = frame; for (let k = 1; k < mull; k++) c.fillRect(x + k * w / mull - 2, y, 4, h); c.fillRect(x, y + h * 0.32, w, 4);
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x - fw, y - fw - 5, w + 2 * fw, 5);
    c.fillStyle = 'rgba(245,242,235,0.65)'; c.fillRect(x - fw - 2, y + h + fw, w + 2 * fw + 4, 4); };
  const shutter = (x, y, w, h, col = '#a9adb0') => { rect(x, y, w, h, col); c.fillStyle = 'rgba(0,0,0,0.18)'; for (let yy = y; yy < y + h; yy += 5) c.fillRect(x, yy, w, 1); noise(x, y, w, h, w * h / 90, .08); };
  const sign = (x, y, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(x, y, w, h); m.fillStyle = '#0000ff'; m.fillRect(x, y, w, h); };
  const shopGlass = (x, y, w, h, frame = '#9aa0a2', n = 3) => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#4a4640'); g.addColorStop(1, '#22201d'); c.fillStyle = g; c.fillRect(x, y, w, h);
    m.fillStyle = '#ff0000'; m.fillRect(x, y, w, h); c.fillStyle = frame; for (let k = 1; k < n; k++) c.fillRect(x + k * w / n - 2, y, 4, h); c.fillRect(x, y, w, 4); };
  return { cc, mc, c, m, rect, wall, noise, tiles, glass, win, shutter, sign, shopGlass, rnd };
}

// style painters: (k, ground) → draws one tile. y = 0 top of the floor, 256 = floor line; x = 0..256 one bay.
const STYLES = [
  // 0 generic (v0.12 residential bay, materials.js facadeTexture)
  (k) => { k.wall(0, 0, T, T, '#e4e0d8'); k.noise(0, 0, T, T, 2500, .05); k.wall(0, 236, T, 20, '#d6d0c5');
    k.win(60, 70, 136, 120, '#b8bcbf', 6, 2); k.rect(50, 196, 156, 7, '#e6e2da'); },
  // 1 tile90: 1990s walk-up, small square tiles, window with white frame + steel guard, AC on the right (东城墙路/南城墙街/银湖街/滨湖佳苑)
  (k) => { k.wall(0, 0, T, T, '#ecebe7'); k.tiles(0, 0, T, T, 8, 8, .06); k.noise(0, 0, T, T, 1500, .05); k.wall(0, 226, T, 30, '#dcd9d2');
    k.win(58, 62, 130, 124, '#e9ebec', 7, 3); k.c.fillStyle = 'rgba(70,74,78,0.75)'; for (let x = 58; x < 190; x += 13) k.c.fillRect(x, 62, 2, 124);
    k.rect(48, 192, 150, 8, '#f2f1ee'); k.rect(204, 120, 38, 28, '#e3e4e2'); k.c.fillStyle = '#9da1a3'; k.c.fillRect(208, 126, 30, 2); k.c.fillRect(208, 134, 30, 2); },
  // 2 greyren: renovated grey-tiled block, dark-framed wide windows between piers, bands (南城墙街/02, 银湖街/02, 解放路/05)
  (k) => { k.wall(0, 0, T, T, '#e6e6e4'); k.tiles(0, 0, T, T, 32, 16, .07); k.wall(0, 0, 22, T, '#d2d2d0'); k.wall(234, 0, 22, T, '#d2d2d0');
    k.wall(0, 214, T, 42, '#d9d9d6'); k.win(40, 50, 176, 150, '#3c4044', 5, 3); },
  // 3 pink: pink-tiled block, white frames, small sill + AC hood (葡萄园街/02)
  (k) => { k.wall(0, 0, T, T, '#eeeeec'); k.tiles(0, 0, T, T, 12, 6, .05); k.noise(0, 0, T, T, 1200, .05);
    k.win(62, 64, 120, 122, '#f4f4f2', 8, 2); k.rect(52, 192, 140, 9, '#f6f6f4'); k.rect(196, 96, 44, 30, '#e8e8e6'); k.rect(0, 232, T, 24, '#f0efed'); },
  // 4 highrise: 板楼 bay with a projecting balcony slab + railing and a tall window (红旗街/楠枫华庭/中银大道)
  (k) => { k.wall(0, 0, T, T, '#ebeae7'); k.noise(0, 0, T, T, 1800, .05); k.wall(0, 0, 18, T, '#dedcd8');
    k.win(44, 30, 168, 150, '#d6d8d9', 5, 3); k.rect(30, 186, 196, 14, '#f3f3f1'); k.c.fillStyle = '#7d8286'; for (let x = 32; x < 226; x += 9) k.c.fillRect(x, 140, 2, 46); k.c.fillRect(30, 138, 196, 3);
    k.rect(30, 200, 196, 6, '#c4c4c2'); },
  // 5 oldshop: 1960s–80s brick-concrete shophouse upper floor: brick piers, timber/steel casements, plaster band (凤凰南路/府东街/老西街/老东街)
  (k) => { k.wall(0, 0, T, T, '#e7e3dc'); k.c.fillStyle = 'rgba(80,60,40,0.10)'; for (let y = 0; y < T; y += 6) { k.c.fillRect(0, y, T, 1); const o = (y / 6) % 2 ? 10 : 0; for (let x = o; x < T; x += 20) k.c.fillRect(x, y, 1, 6); }
    k.noise(0, 0, T, T, 2500, .09); k.wall(0, 0, T, 26, '#dcd6cc'); k.win(66, 70, 124, 120, '#6e5a46', 6, 3); k.rect(58, 196, 140, 8, '#cfc9be'); },
  // 6 lane: one-storey 青砖 house, whole wall height in one tile: brick, small window, grey-tile eave strip on top (老城巷弄)
  (k) => { k.wall(0, 0, T, T, '#e9e5de'); k.c.fillStyle = 'rgba(40,36,30,0.16)'; for (let y = 40; y < T; y += 7) { k.c.fillRect(0, y, T, 1); const o = (y / 7) % 2 ? 11 : 0; for (let x = o; x < T; x += 22) k.c.fillRect(x, y, 1, 7); }
    k.noise(0, 0, T, T, 3000, .1); k.rect(0, 0, T, 34, '#4a4e50'); k.c.fillStyle = 'rgba(0,0,0,0.25)'; for (let x = 0; x < T; x += 12) k.c.fillRect(x, 0, 2, 34);
    k.win(92, 92, 72, 70, '#5a4636', 5, 2); k.rect(0, 236, T, 20, '#9a958c'); },
  // 7 comm: commercial curtain wall: glass + spandrel panels, aluminium mullions (河东街 恒隆, 解放路/04)
  (k) => { k.wall(0, 0, T, T, '#e2e3e4'); k.glass(10, 10, 236, 176, '#6f8592', '#33414c'); k.c.fillStyle = '#b9bec2'; k.c.fillRect(126, 10, 5, 176); k.c.fillRect(10, 96, 236, 4);
    k.wall(0, 186, T, 70, '#d9dbdc'); },
  // ---- city-6 (v0.19) class styles for the city tiles (build_city.py bclass / CLS_STY; drawing 【估】; city-12: the wall tint
  // palettes now come from the 豆包 H-group photos via pipeline/city/photo_facades.json — schools white/red/orange/beige,
  // hospitals cream/salmon tile, malls 米黄 metal panel / stone, civic grey aluminium, industrial cream + grey cladding) ----
  // 8 industrial: one 6 m portal-frame bay × 6 m: vertical ribbed steel cladding, high strip window, concrete plinth
  (k) => { k.wall(0, 0, T, T, '#e2e4e6'); k.c.fillStyle = 'rgba(0,0,0,0.10)'; for (let x = 0; x < T; x += 8) k.c.fillRect(x, 0, 2, T);
    k.c.fillStyle = 'rgba(255,255,255,0.10)'; for (let x = 3; x < T; x += 8) k.c.fillRect(x, 0, 1, T); k.noise(0, 0, T, T, 1200, .05);
    k.rect(0, 0, 6, T, '#9a9da0'); k.glass(14, 40, 228, 44, '#7c8c96', '#46525a'); k.c.fillStyle = '#b8bcbf'; for (let x = 14; x < 242; x += 57) k.c.fillRect(x, 40, 4, 44);
    k.rect(0, 226, T, 30, '#a3a19a'); k.noise(0, 226, T, 30, 300, .1); },
  // 9 school: 3.6 m bay × 3.6 m storey, white tile, wide 3-light window, terracotta spandrel band (no tint) under it
  (k) => { k.wall(0, 0, T, T, '#f1eee8'); k.tiles(0, 0, T, T, 16, 8, .05); k.noise(0, 0, T, T, 1200, .04);
    k.win(28, 52, 200, 128, '#f2f2f0', 7, 3); k.rect(0, 196, T, 44, '#b4553f'); k.c.fillStyle = 'rgba(0,0,0,0.12)'; k.c.fillRect(0, 196, T, 2); k.rect(0, 240, T, 16, '#ece9e2'); },
  // 10 hospital: 3.9 m bay × 3.9 m storey, white tile, continuous blue-green ribbon glazing, thin light-blue stripe
  (k) => { k.wall(0, 0, T, T, '#f2f2ef'); k.tiles(0, 0, T, T, 24, 12, .05); k.glass(0, 58, T, 118, '#7fa7b0', '#3f5e66');
    k.c.fillStyle = '#d9dddc'; k.c.fillRect(0, 58, T, 5); k.c.fillRect(0, 171, T, 5); k.c.fillRect(126, 58, 4, 118);
    k.rect(0, 200, T, 10, '#7fb3cc'); },
  // 11 mall: 6 m bay × 5 m storey, dark curtain-wall glass with aluminium mullions and a spandrel panel band
  (k) => { k.wall(0, 0, T, T, '#dcdedf'); k.glass(6, 6, 244, 182, '#5b6e7a', '#26313a'); k.c.fillStyle = '#c3c7ca'; for (let x = 6; x < 250; x += 61) k.c.fillRect(x, 6, 4, 182);
    k.c.fillRect(6, 92, 244, 3); k.wall(0, 188, T, 68, '#cfd2d3'); k.c.fillStyle = 'rgba(0,0,0,0.10)'; for (let x = 0; x < T; x += 32) k.c.fillRect(x, 188, 1, 68); },
  // 12 civic / office: 3.9 m bay × 3.6 m storey, stone-clad piers, tall recessed window, stone ledge
  (k) => { k.wall(0, 0, T, T, '#ebe6dc'); k.tiles(0, 0, T, T, 64, 32, .07); k.noise(0, 0, T, T, 1500, .05);
    k.wall(0, 0, 44, T, '#e0d9cc'); k.wall(212, 0, 44, T, '#e0d9cc'); k.rect(72, 24, 112, 176, '#8d8a84'); k.glass(78, 30, 100, 164, '#5f6c74', '#2c343a');
    k.c.fillStyle = '#8d8a84'; k.c.fillRect(126, 30, 4, 164); k.rect(60, 206, 136, 10, '#f0ece4'); },
];
// ground-floor shop row: sign band (colour per bay in the shader) over glazed shopfront or roller shutter
const SHOP = (k, s) => {
  if (s === 6 || s >= 8) return STYLES[s](k);   // city-6: class styles have no shop row
  const pier = { 1: '#ecebe7', 2: '#d2d2d0', 3: '#eeeeec', 4: '#ebeae7', 5: '#e7e3dc', 7: '#e2e3e4', 0: '#e4e0d8' }[s];
  k.wall(0, 0, T, T, pier); k.noise(0, 0, T, T, 1500, .06); k.wall(0, 0, 20, T, pier);
  k.sign(20, 14, 236, s === 7 ? 46 : 40);
  if (s === 5 || s === 1) { k.shutter(32, 66, 196, 184); k.rect(32, 60, 196, 8, '#8b8f92'); }
  else k.shopGlass(30, 66, 206, 184, s === 2 || s === 7 ? '#3c4044' : '#9aa0a2', s === 7 ? 2 : 3);
  k.rect(0, 250, T, 6, '#8e8a84');
};

let atlas = null;
const YCTEX = typeof location !== 'undefined' && new URLSearchParams(location.search).get('yctex') === '1';
if (typeof window !== 'undefined') window.__ycTexReady = !YCTEX;

function loadImg(url) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = url;
  });
}

export function facadeAtlas() {
  if (atlas) return atlas;
  const W = FAC_COLS * T, Hh = FAC_ROWS * T;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = Hh; c.width = W; return [c, c.getContext('2d')]; };
  const [ac, a] = mk(), [mc, m] = mk();
  const blit = (dst, src, col, row) => {   // tile drawn at S px inside its cell, gutter = wrapped copy of the opposite edge
    const x0 = col * T, y0 = row * T, sc = S / T, p = PAD / sc;
    dst.drawImage(src, 0, 0, T, T, x0 + PAD, y0 + PAD, S, S);
    dst.drawImage(src, T - p, 0, p, T, x0, y0 + PAD, PAD, S); dst.drawImage(src, 0, 0, p, T, x0 + T - PAD, y0 + PAD, PAD, S);
    dst.drawImage(dst.canvas, x0, y0 + PAD + S - PAD, T, PAD, x0, y0, T, PAD); dst.drawImage(dst.canvas, x0, y0 + PAD, T, PAD, x0, y0 + T - PAD, T, PAD);
  };
  for (let s = 0; s < FAC_COLS; s++) for (let row = 0; row < FAC_ROWS; row++) {
    const k = tileCtx(); (row ? (kk) => SHOP(kk, s) : STYLES[s])(k);
    blit(a, k.cc, s, row); blit(m, k.mc, s, row);
  }
  const map = new THREE.CanvasTexture(ac); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const mask = new THREE.CanvasTexture(mc); mask.colorSpace = THREE.NoColorSpace; mask.anisotropy = 8; mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping;
  if (YCTEX && typeof Image !== 'undefined') {
    const B = (import.meta.env?.BASE_URL || './') + 'tex/city/';
    Promise.all([
      loadImg(B + 'yuncheng_old_residential_facade_1024_ai.webp'),
      loadImg(B + 'yuncheng_street_shopfront_trim_1024_ai.webp'),
      loadImg(B + 'yuncheng_oldtown_trim_sheet_1024_ai.webp'),
      loadImg(B + 'jinnan_qingbrick_graytile_1024_ai.webp'),
    ]).then(([oldRes, shop, oldTown, qb]) => {
      for (let s = 0; s < FAC_COLS; s++) {
        // Row 0: 标准层高精正交立面替换 (s = 0..6)
        if (s <= 6) {
          const k = tileCtx();
          STYLES[s](k);
          if (oldRes && (s === 0 || s === 3 || s === 4)) {
            k.c.drawImage(oldRes, 0, 525, 1024, 235, 0, 0, T, T);
            k.m.fillStyle = '#00b800'; k.m.fillRect(0, 0, T, T);
            k.c.drawImage(oldRes, 16, 776, 480, 212, 32, 48, 192, 146);
            k.m.fillStyle = '#ff0000'; k.m.fillRect(42, 60, 172, 122);
          } else if (oldRes && s === 1) {
            k.c.drawImage(oldRes, 0, 265, 1024, 238, 0, 0, T, T);
            k.m.fillStyle = '#00c800'; k.m.fillRect(0, 0, T, T);
            k.c.drawImage(oldRes, 264, 776, 480, 212, 36, 54, 184, 140);
            k.m.fillStyle = '#ff0000'; k.m.fillRect(46, 66, 164, 116);
          } else if (oldRes && s === 2) {
            k.c.drawImage(oldRes, 0, 18, 1024, 230, 0, 0, T, T);
            k.m.fillStyle = '#00b800'; k.m.fillRect(0, 0, T, T);
            k.c.drawImage(oldRes, 520, 776, 480, 212, 34, 48, 188, 152);
            k.m.fillStyle = '#ff0000'; k.m.fillRect(44, 60, 168, 128);
          } else if (s === 5 && qb && oldTown) {
            k.c.drawImage(oldTown, 0, 200, 1024, 190, 0, 0, T, 68);
            k.c.drawImage(qb, 0, 0, 1024, 490, 0, 68, T, T - 68);
            k.c.drawImage(oldTown, 48, 405, 920, 180, 44, 86, 168, 110);
            k.m.fillStyle = '#009000'; k.m.fillRect(0, 0, T, T);
            k.m.fillStyle = '#ff0000'; k.m.fillRect(58, 100, 140, 82);
          } else if (s === 6 && qb && oldTown) {
            k.c.drawImage(qb, 0, 520, 1024, 480, 0, 0, T, 46);
            k.c.drawImage(oldTown, 0, 210, 1024, 175, 0, 46, T, 42);
            k.c.drawImage(qb, 0, 0, 1024, 490, 0, 88, T, 146);
            k.c.drawImage(oldTown, 0, 795, 1024, 210, 0, 234, T, 22);
            k.m.fillStyle = '#008000'; k.m.fillRect(0, 88, T, 146);
          }
          blit(a, k.cc, s, 0); blit(m, k.mc, s, 0);
        }
        // Row 1: 一楼临街底商高精图集替换 (s = 0..5, 7)
        if (shop && (s <= 5 || s === 7)) {
          const k = tileCtx();
          k.m.fillStyle = '#000000'; k.m.fillRect(0, 0, T, T);
          k.c.drawImage(shop, (s % 2) * 512, 0, 512, 240, 0, 0, T, 62);
          k.m.fillStyle = '#0000ff'; k.m.fillRect(0, 0, T, 62);
          if (s === 1 || s === 5) {
            k.c.drawImage(shop, 16, 275, 480, 490, 8, 62, T - 16, 170);
          } else {
            k.c.drawImage(shop, 524, 275, 484, 490, 8, 62, T - 16, 170);
            k.m.fillStyle = '#ff0000'; k.m.fillRect(28, 86, T - 56, 134);
          }
          k.c.drawImage(shop, 0, 790, 1024, 150, 0, 232, T, 24);
          blit(a, k.cc, s, 1); blit(m, k.mc, s, 1);
        }
      }
      map.needsUpdate = true;
      mask.needsUpdate = true;
      if (typeof window !== 'undefined') window.__ycTexReady = true;
    });
  }
  atlas = { map, mask };
  return atlas;
}

const SIGN_PAL = ['#b23a3a', '#c9a227', '#2d5d9c', '#b5486a', '#2f7d4f', '#d2691e', '#8c2f2f', '#e8e4da'];

// Patch a MeshStandardMaterial (vertexColors on; geometry has aFac = (style, shop)) to sample the atlas. Call after the
// other hooks (interiorWindows / ageFacade): it swaps the map read and feeds the glass mask to the window pass.
export function applyFacadeAtlas(mat) {
  const { map, mask } = facadeAtlas();
  mat.map = map; mat.vertexColors = true; mat.color.set(0xffffff);
  if (mat.emissiveMap) mat.emissiveMap = mask;
  const pal = SIGN_PAL.map(h => new THREE.Color(h));
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uFacMask = { value: mask }; sh.uniforms.uSignPal = { value: pal };
    const kitOk = !YCTEX && KIT && sh.fragmentShader.includes('varying vec3 vAge;');   // module-m4: needs aAge (ageFacade hook)
    if (kitOk) Object.assign(sh.uniforms, kitUniforms());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFac; varying vec2 vFac;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFac = aFac;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vFac; uniform sampler2D uFacMask; uniform vec3 uSignPal[8]; float gFacGlass = 0.0;
      float facH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }${kitOk ? KIT_GLSL : ''}`)
      .replace('#include <map_fragment>', `{
        vec2 fu = vMapUv, cell = floor(fu), f = fract(fu);
        vec2 sc = vec2(${(S / T / FAC_COLS).toFixed(6)}, ${(S / T / FAC_ROWS).toFixed(6)});
        vec2 gx = dFdx(fu) * sc, gy = dFdy(fu) * sc;
        float row = (vFac.y > 0.5 && fu.y < 1.0) ? 0.0 : 1.0;   // flipY: canvas row 1 (shop) sits at atlas v 0..0.5
        vec2 auv = (vec2(floor(vFac.x + 0.5), row) + ${(PAD / T).toFixed(6)} + f * ${(S / T).toFixed(6)}) / vec2(${FAC_COLS}.0, ${FAC_ROWS}.0);
        vec4 tex = textureGrad(map, auv, gx, gy), msk = textureGrad(uFacMask, auv, gx, gy);
        vec3 col = tex.rgb * mix(vec3(1.0), vColor.rgb, msk.g);
        int si = int(facH(cell + vec2(vFac.x * 3.1, floor(vColor.r * 97.0))) * 7.99);
        col = mix(col, tex.rgb * uSignPal[si], msk.b);
        ${kitOk && BLDG2 ? KIT_PX_GLSL + '\n        ' : ''}${kitOk ? `if (vFac.x < 6.5${KIT_MODE === 'slice' ? ' && vFac.y > 1.5' : ''}) { vec4 kf = kitFacade(fu, vColor.rgb, vAge, floor(vFac.x + 0.5), mod(vFac.y, 2.0), floor(vFac.y * 0.5 + 0.01) - 1.0); col = kf.rgb; msk.r = kf.a; }   // module-m4 kit (slice: aFac.y + 2 marks the slice buildings)` : ''}
        diffuseColor.rgb *= col; gFacGlass = msk.r;
      }`)
      .replace('#include <color_fragment>', '')
      .replace('texture2D(emissiveMap, vEmissiveMapUv).r', 'gFacGlass');
  };
  mat.customProgramCacheKey = () => YCTEX ? 'facatlas-c6-yctex' : (KIT ? 'facatlas-c6-kit-' + KIT_MODE + (BLDG2 ? '-b2' : '') + (BAGE ? '-ag' : '') + (BAGE2 ? '2' : '') + (BAGE3 ? '-r5' : '') : 'facatlas-c6');
  mat.needsUpdate = true;
  return mat;
}

// per-building facade parameters from facades.json ('city' | 'strip' block), index-aligned with buildings.json 'b'
// n = length of the buildings file it was generated from: a rebuilt buildings.json with another count → no facades (v0.12 bay)
export function facadeFor(F, set, i, total) {
  const blk = F && F[set]; if (!blk || i >= blk.n || (total !== undefined && total !== blk.n)) return null;
  const s = parseInt(blk.s[i], 36), st = F.styles[s];   // city-7: base-36 char (class styles 8..12 = '8'..'c')
  return { s, shop: blk.shop[i] === '1' ? 1 : 0, color: blk.c[i], bay: st.bay, floor: st.floor };
}
