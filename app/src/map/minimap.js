// map-1 (?map=1, default off — main.js imports this file only when the flag is on): round heading-up minimap (top right)
// + full-screen north-up map (M / tap minimap; Esc / M closes; pan, wheel / pinch zoom, landmark labels).
// Static layers (salt-lake water, roads, causeway, building footprints) are rasterised lazily into world-metre tiles
// (mapmath.js TILE_M pyramid) on offscreen canvases; per frame the minimap only draws the cached tiles under one affine
// transform + the arrow / N / landmark icons. Own code; data = app/public/data (OSM ODbL, Overture/GloBFP CC BY, ESA WorldCover).
import { viewMatrix, worldToScreen, zoomAt, panBy, tilesFor, pickLevel, levelPPM, TILE_PX, placeMinimap } from './mapmath.js';

// map-1b: bg = neutral ground (no-data areas and land without features read as land, not a black hole)
const COL = { bg: '#6e6a5c', water: '#4f86ad', waterEdge: '#9cc3dc', dyke: '#8f8a76', land: '#8a8a6e', plaza: '#ddd6c6', bldg: '#b2b4b8', bldgEdge: '#55585c',
  road: '#e2dccb', major: '#f0c36a', path: '#c9c2b0', causeway: '#efe6cf' };
const RAD_M = 300;               // minimap radius in world metres
const BUCKET = 256;              // feature index cell (m)

export async function initMap({ base, getPos, getBearing, landmarks, isMobile }) {
  const fj = (f) => fetch(base + f).then(r => (r.ok ? r.json() : null)).catch(() => null);
  // map-1b: + the salt-lake strip layers saltlake.js builds in 3D: dykes (land between ponds), features (观景平台 platform,
  // 堤坝路 dykeroad, island + its ring road), saltlake/buildings.json (village footprints)
  const [roads, bj, water, cw, dykes, ft, sb] = await Promise.all(['roads.json', 'buildings.json', 'saltlake/water.json', 'saltlake/causeway.json',
    'saltlake/dykes.json', 'saltlake/features.json', 'saltlake/buildings.json'].map(fj));

  // ---- feature index: every feature with its AABB, bucketed by BUCKET-m cell ----
  const feats = [], grid = new Map();
  const add = (f) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const r of f.rings) for (const [x, z] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    f.bb = [x0 - (f.w || 0), z0 - (f.w || 0), x1 + (f.w || 0), z1 + (f.w || 0)]; const id = feats.push(f) - 1;
    for (let j = Math.floor(f.bb[1] / BUCKET); j <= Math.floor(f.bb[3] / BUCKET); j++) for (let i = Math.floor(f.bb[0] / BUCKET); i <= Math.floor(f.bb[2] / BUCKET); i++) {
      const k = i + ',' + j; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(id); } };
  // draw order (z): water 0, dykes / island 0.5, platform 0.7, buildings 1, minor roads 2, roads 3, major 4, dyke + ring roads 4.5, causeway 5
  const poly = (o) => [o.p, ...(o.h || []).filter(h => h.length > 2)];
  for (const p of water?.ponds || []) if (p.p?.length > 2) add({ z: 0, kind: 'water', rings: poly(p) });
  for (const d of dykes?.d || []) if (d.p?.length > 2) add({ z: 0.5, kind: 'dyke', rings: poly(d) });
  if (ft?.island?.p?.length > 2) add({ z: 0.5, kind: 'land', rings: poly(ft.island) });
  if (ft?.platform?.p?.length > 2) add({ z: 0.7, kind: 'plaza', rings: [ft.platform.p] });
  for (const b of [...(bj?.b || []), ...(sb?.b || [])]) if (b.p?.length > 2) add({ z: 1, kind: 'bldg', rings: [b.p] });
  for (const r of roads || []) if (r.p?.length > 1) {
    const minor = /footway|path|steps|pedestrian/.test(r.c), major = /trunk|primary/.test(r.c);
    add({ z: minor ? 2 : major ? 4 : 3, kind: minor ? 'path' : major ? 'major' : 'road', rings: [r.p], w: Math.max(r.w || (minor ? 3 : 8), 2) });
  }
  // dykeroad: drawn width = its carriageways + median (sec −8…+24.5 m about p; centre-line offset ignored 【估】)
  if (ft?.dykeroad?.p?.length > 1) add({ z: 4.5, kind: 'road', rings: [ft.dykeroad.p], w: 40 });
  if (ft?.ringroad?.p?.length > 1) add({ z: 4.5, kind: 'road', rings: [ft.ringroad.p], w: (ft.ringroad.w || 7) / 0.8 });
  if (cw?.cl?.length > 1) add({ z: 5, kind: 'causeway', rings: [cw.cl], w: cw.width || 24 });
  const lms = (landmarks || []).filter(l => Number.isFinite(l.x)).map(l => ({ name: l.name, x: l.x, z: l.z }));

  // ---- tile cache (LRU) ----
  const cache = new Map(), CAP = 120, mk = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const key = (t) => t.i + ':' + t.tx + ':' + t.tz;
  function renderTile(t) {
    // map-1b: 1 px bleed on every side (drawn at −1,−1) so rotated / fractional tile edges overlap instead of showing seams;
    // tiles are opaque ground colour first, so areas with no feature data read as neutral land
    const cv = mk(TILE_PX + 2, TILE_PX + 2), g = cv.getContext('2d'), ppm = levelPPM(t.i);
    g.fillStyle = COL.bg; g.fillRect(0, 0, TILE_PX + 2, TILE_PX + 2);
    g.setTransform(ppm, 0, 0, ppm, 1 - t.x0 * ppm, 1 - t.z0 * ppm); g.lineJoin = g.lineCap = 'round';
    const bl = 1 / ppm, ids = new Set(), x1 = t.x0 + t.size + bl, z1 = t.z0 + t.size + bl;
    for (let j = Math.floor((t.z0 - bl) / BUCKET); j < Math.ceil(z1 / BUCKET); j++) for (let i = Math.floor((t.x0 - bl) / BUCKET); i < Math.ceil(x1 / BUCKET); i++)
      for (const id of grid.get(i + ',' + j) || []) { const b = feats[id].bb; if (b[0] < x1 && b[2] > t.x0 - bl && b[1] < z1 && b[3] > t.z0 - bl) ids.add(id); }
    const list = [...ids].map(i => feats[i]).sort((a, b) => a.z - b.z), minPx = 1 / ppm;
    for (const f of list) {
      g.beginPath();
      if (f.w == null) {   // polygon layers (water, dyke, land, plaza, bldg)
        for (const r of f.rings) { g.moveTo(r[0][0], r[0][1]); for (let k = 1; k < r.length; k++) g.lineTo(r[k][0], r[k][1]); g.closePath(); }
        g.fillStyle = COL[f.kind]; g.fill('evenodd');
        if (f.kind === 'water') { g.strokeStyle = COL.waterEdge; g.lineWidth = 1.2 * minPx; g.stroke(); }
        else if (f.kind === 'bldg' && ppm >= 1) { g.strokeStyle = COL.bldgEdge; g.lineWidth = 0.8 * minPx; g.stroke(); }
      } else {
        const r = f.rings[0]; g.moveTo(r[0][0], r[0][1]); for (let k = 1; k < r.length; k++) g.lineTo(r[k][0], r[k][1]);
        g.strokeStyle = COL[f.kind]; g.lineWidth = Math.max(f.w * (f.kind === 'path' ? 0.6 : 0.8), (f.kind === 'path' ? 0.8 : 1.6) * minPx); g.stroke();
      }
    }
    return cv;
  }
  // draw the tiles of view v onto ctx (W×H device px); build at most `budget` missing tiles this call; where a tile is still
  // missing, the coarser cached levels are drawn underneath. Returns the number of missing tiles (caller redraws next frame).
  function drawTiles(ctx, v, W, H, budget) {
    const L = pickLevel(v.s), m = viewMatrix(v), ready = []; let made = 0, missing = 0;
    const drawOne = (t, c) => { const k = t.size / TILE_PX;
      ctx.setTransform(m[0] * k, m[1] * k, m[2] * k, m[3] * k, m[0] * t.x0 + m[2] * t.z0 + m[4], m[1] * t.x0 + m[3] * t.z0 + m[5]); ctx.drawImage(c, -1, -1); };
    for (const t of tilesFor(v, W, H, L)) { const k = key(t); let c = cache.get(k);
      if (c) { cache.delete(k); cache.set(k, c); }
      else if (made < budget) { c = renderTile(t); made++; cache.set(k, c); if (cache.size > CAP) cache.delete(cache.keys().next().value); }
      if (c) ready.push([t, c]); else missing++; }
    if (missing) for (let i = 0; i < L; i++) for (const u of tilesFor(v, W, H, i)) { const c = cache.get(key(u)); if (c) drawOne(u, c); }
    for (const [t, c] of ready) drawOne(t, c);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return missing;
  }

  // ---- DOM ----
  const st = document.createElement('style');
  st.textContent = `#yhMini{position:fixed;right:10px;top:calc(56px + env(safe-area-inset-top,0px));width:180px;height:180px;border-radius:50%;overflow:hidden;z-index:6;cursor:pointer;box-shadow:0 2px 10px #0008;border:2px solid #fffc;background:${COL.bg}}
#yhMini canvas{width:100%;height:100%;display:block}
#yhMap{position:fixed;inset:0;z-index:30;background:${COL.bg};display:none;touch-action:none}
#yhMap canvas{width:100%;height:100%;display:block;cursor:grab}
#yhMap .x{position:absolute;right:14px;top:14px;width:40px;height:40px;border-radius:50%;border:1px solid #fff6;background:#000a;color:#fff;font-size:20px;cursor:pointer}
#yhMap .h{position:absolute;left:14px;bottom:12px;color:#fff;font-size:12px;opacity:.8;text-shadow:0 1px 2px #000;pointer-events:none}
#yhMap .n{position:absolute;left:14px;top:14px;color:#fff;font:600 14px sans-serif;background:#000a;border-radius:6px;padding:4px 8px;pointer-events:none}`;
  document.head.appendChild(st);
  const mini = document.createElement('div'); mini.id = 'yhMini'; mini.title = '地图 (M)'; const mc = document.createElement('canvas'); mini.appendChild(mc); document.body.appendChild(mini);
  const full = document.createElement('div'); full.id = 'yhMap';
  full.innerHTML = '<canvas></canvas><button class="x" aria-label="关闭地图">×</button><div class="n">N ↑</div><div class="h">拖动平移 · 滚轮/双指缩放 · M / Esc 关闭</div>';
  document.body.appendChild(full); const fc = full.querySelector('canvas');
  // map-1b: size + column from placeMinimap (never over #panel / #act / #jump / #joy / #hud); re-placed on resize and every
  // ~1 s (the #panel wrap changes with fonts / width); no room → hidden (M / full map still work)
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches, wantPx = () => (innerWidth <= 640 || (coarse && innerWidth <= 900) ? 116 : 180);
  const rb = (id) => { const e = document.getElementById(id); return e ? e.getBoundingClientRect().bottom : 0; };
  let placed = '';
  const placeMini = () => { const r = placeMinimap({ W: innerWidth, H: innerHeight, coarse, want: wantPx(), panelBottom: Math.max(rb('topbar'), rb('panel'), rb('tpmenu')), hudBottom: rb('hud') });
    const k = r ? r.side + r.top + ',' + r.size : 'none'; if (k === placed) return; placed = k;
    if (!r) { mini.style.display = 'none'; return; }
    Object.assign(mini.style, { display: 'block', top: r.top + 'px', width: r.size + 'px', height: r.size + 'px', left: r.side === 'left' ? '10px' : 'auto', right: r.side === 'right' ? '10px' : 'auto' }); };
  placeMini(); addEventListener('resize', placeMini); setInterval(placeMini, 1000);
  document.getElementById('topbar')?.addEventListener('click', () => requestAnimationFrame(placeMini));

  const api = { open: false, ms: 0 };
  let fv = null; // full-map view (CSS px)
  const show = (on) => { if (api.open === on) return; api.open = on; full.style.display = on ? 'block' : 'none';
    if (on) { const p = getPos(); fv = { cx: p.x, cz: p.z, s: 1, b: 0, sx: innerWidth / 2, sy: innerHeight / 2 }; dirty = true; }
    api.onToggle && api.onToggle(on); };
  mini.addEventListener('pointerdown', (e) => e.stopPropagation());
  mini.addEventListener('click', (e) => { e.stopPropagation(); show(true); });
  full.querySelector('.x').addEventListener('click', () => show(false));
  // capture phase on window: runs before Controls' keydown listener; while open, game keys are swallowed
  addEventListener('keydown', (e) => {
    const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    if (e.code === 'KeyM' && !e.repeat) { show(!api.open); e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (api.open) { if (e.code === 'Escape') show(false); e.stopImmediatePropagation(); }
  }, true);

  // full map: pan (1 pointer), pinch (2), wheel
  const ptr = new Map(); let pinch = null, dirty = true;
  fc.addEventListener('pointerdown', (e) => { fc.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = null; });
  fc.addEventListener('pointermove', (e) => { const q = ptr.get(e.pointerId); if (!q || !fv) return;
    if (ptr.size === 1) { fv = panBy(fv, e.clientX - q.x, e.clientY - q.y); }
    else if (ptr.size === 2) { const [a, b] = [...ptr.values()], o = a === q ? b : a;
      const d0 = Math.hypot(q.x - o.x, q.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y), mx = (e.clientX + o.x) / 2, my = (e.clientY + o.y) / 2;
      if (d0 > 4) fv = zoomAt(fv, d1 / d0, mx, my); if (pinch) fv = panBy(fv, mx - pinch.x, my - pinch.y); pinch = { x: mx, y: my }; }
    q.x = e.clientX; q.y = e.clientY; dirty = true; });
  const up = (e) => { ptr.delete(e.pointerId); pinch = null; }; fc.addEventListener('pointerup', up); fc.addEventListener('pointercancel', up);
  fc.addEventListener('wheel', (e) => { e.preventDefault(); if (fv) { fv = zoomAt(fv, Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); dirty = true; } }, { passive: false });

  const arrow = (g, u, v, ang, r, fill) => { g.save(); g.translate(u, v); g.rotate(ang); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.38); g.lineTo(-r * 0.72, r * 0.8); g.closePath();
    g.fillStyle = fill; g.fill(); g.lineWidth = Math.max(1.5, r * 0.18); g.strokeStyle = '#fff'; g.stroke(); g.restore(); };
  const sizeCanvas = (cv, el, dpr) => { const r = el.getBoundingClientRect(), W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } return [W, H]; };

  let last = '';
  function drawMini() {
    if (mini.style.display === 'none') return;
    const dpr = Math.min(devicePixelRatio || 1, 2), [W, H] = sizeCanvas(mc, mini, dpr), p = getPos(), b = getBearing();
    const R = W / 2, v = { cx: p.x, cz: p.z, s: R / RAD_M, b, sx: R, sy: R };
    const sig = W + '|' + p.x.toFixed(1) + '|' + p.z.toFixed(1) + '|' + b.toFixed(3) + '|' + cache.size;
    if (sig === last && !pendMini) return; last = sig;
    const g = mc.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = COL.bg; g.fillRect(0, 0, W, H);
    pendMini = drawTiles(g, v, W, H, 1) > 0;
    for (const l of lms) { const q = worldToScreen(v, l.x, l.z); if (Math.hypot(q.u - R, q.v - R) < R - 6 * dpr) { g.beginPath(); g.arc(q.u, q.v, 4.5 * dpr, 0, 7); g.fillStyle = '#c0392b'; g.fill(); g.lineWidth = 1.5 * dpr; g.strokeStyle = '#fff'; g.stroke(); } }
    arrow(g, R, R, 0, 9 * dpr, '#ff5a36');
    // N on the rim: north is at screen angle −b from up
    const nr = R - 11 * dpr, nu = R + Math.sin(-b) * nr, nv = R - Math.cos(-b) * nr;
    g.beginPath(); g.arc(nu, nv, 8 * dpr, 0, 7); g.fillStyle = '#000b'; g.fill();
    g.fillStyle = '#fff'; g.font = `600 ${11 * dpr}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nu, nv + 0.5 * dpr);
  }
  let pendMini = false, lastP = '';
  function drawFull() {
    const dpr = Math.min(devicePixelRatio || 1, 2), [W, H] = sizeCanvas(fc, full, dpr), p = getPos(), b = getBearing();
    const ps = p.x.toFixed(1) + p.z.toFixed(1) + b.toFixed(2); if (!dirty && ps === lastP && !pendFull) return; dirty = false; lastP = ps;
    fv.sx = innerWidth / 2; fv.sy = innerHeight / 2;
    const v = { ...fv, cx: fv.cx, cz: fv.cz, s: fv.s * dpr, sx: fv.sx * dpr, sy: fv.sy * dpr };
    const g = fc.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = COL.bg; g.fillRect(0, 0, W, H);
    pendFull = drawTiles(g, v, W, H, 6) > 0;
    g.font = `600 ${13 * dpr}px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
    for (const l of lms) { const q = worldToScreen(v, l.x, l.z); g.beginPath(); g.arc(q.u, q.v, 6 * dpr, 0, 7); g.fillStyle = '#c0392b'; g.fill(); g.lineWidth = 2 * dpr; g.strokeStyle = '#fff'; g.stroke();
      g.lineWidth = 3 * dpr; g.strokeStyle = '#000c'; g.strokeText(l.name, q.u + 10 * dpr, q.v); g.fillStyle = '#fff'; g.fillText(l.name, q.u + 10 * dpr, q.v); }
    const q = worldToScreen(v, p.x, p.z); arrow(g, q.u, q.v, b, 12 * dpr, '#ff5a36');
    // scale bar
    const m = [10, 20, 50, 100, 200, 500, 1000, 2000].find(x => x * fv.s >= 70) || 2000, L = m * v.s;
    g.fillStyle = '#fff'; g.fillRect(W - 20 * dpr - L, H - 22 * dpr, L, 3 * dpr); g.textAlign = 'right'; g.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', W - 20 * dpr, H - 34 * dpr);
  }
  let pendFull = false;
  api.frame = () => { const t0 = performance.now(); try { if (api.open) drawFull(); else drawMini(); } catch (e) { if (!api.err) console.warn('map', e); api.err = String(e); }
    api.ms = api.ms * 0.95 + (performance.now() - t0) * 0.05; };
  api.show = show;
  api.el = mini;
  window.__yhMap = api;
  return api;
}
