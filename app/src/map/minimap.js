// map-1 (日常游玩默认开，M 切换全屏大地图): 接入全城规划图集 city_atlas.json（12分区/用地底色/20+ km 路网/26座地标分类直达）
import { viewMatrix, worldToScreen, zoomAt, panBy, tilesFor, pickLevel, levelPPM, TILE_PX, placeMinimap } from './mapmath.js';
import { fetchJSONCached } from '../core/json_cache.js';

const COL = {
  bg: '#6e6a5c',
  water: '#4f86ad',
  waterEdge: '#9cc3dc',
  salt: '#659f9c',
  dyke: '#8f8a76',
  land: '#8a8a6e',
  res: '#948f7f',
  vil: '#8f8775',
  ind: '#83878e',
  park: '#5e8c54',
  civic: '#9a9380',
  air: '#8a919c',
  plaza: '#ddd6c6',
  bldg: '#b2b4b8',
  bldgEdge: '#55585c',
  minor: '#c4beae',
  road: '#e2dccb',
  major: '#f0c36a',
  trunk: '#e8a84a',
  path: '#c9c2b0',
  causeway: '#efe6cf',
};
const POI_COL = {
  landmark: '#d9483b',
  transit: '#2563eb',
  hospital: '#0d9488',
  park: '#16a34a',
  civic: '#9333ea',
  estate: '#ea580c',
  village: '#eab308',
  school: '#3b82f6',
  mall: '#ec4899',
  gas: '#f59e0b',
};
const RAD_M = 340;
const BUCKET = 256;

export async function initMap({ base, atlas: initialAtlas = null, getPos, getBearing, landmarks, isMobile }) {
  const fj = (f) => fetchJSONCached(base + f, { allowNull: true });
  const [roads, bj, water, cw, dykes, ft, sb, atlasLoaded, amapEstates, amapVC] = await Promise.all([
    fj('roads.json'),
    fj('buildings.json'),
    fj('saltlake/water.json'),
    fj('saltlake/causeway.json'),
    fj('saltlake/dykes.json'),
    fj('saltlake/features.json'),
    fj('saltlake/buildings.json'),
    initialAtlas ? Promise.resolve(initialAtlas) : fj('city_atlas.json'),
    fj('amap_estates.json'),
    fj('amap_villages_civic.json'),
  ]);

  const feats = [], grid = new Map();
  const add = (f) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const r of f.rings) {
      for (const [x, z] of r) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
    }
    f.bb = [x0 - (f.w || 0), z0 - (f.w || 0), x1 + (f.w || 0), z1 + (f.w || 0)];
    const id = feats.push(f) - 1;
    for (let j = Math.floor(f.bb[1] / BUCKET); j <= Math.floor(f.bb[3] / BUCKET); j++) {
      for (let i = Math.floor(f.bb[0] / BUCKET); i <= Math.floor(f.bb[2] / BUCKET); i++) {
        const k = i + ',' + j;
        let a = grid.get(k);
        if (!a) grid.set(k, a = []);
        a.push(id);
      }
    }
  };

  // 全城功能用地与细颗粒地块色块（住宅/城中村/工业/公园绿地/水系/盐池/机场/商服文教）
  const pushZoneList = (list, baseOrd) => {
    if (!Array.isArray(list)) return;
    for (const z of list) {
      if (!z.p || z.p.length < 3) continue;
      const lu = z.lu;
      const kind = lu === 'WATER' ? 'water'
        : lu === 'SALT' ? 'salt'
        : (lu === 'PARK' || lu === 'GRN') ? 'park'
        : lu === 'AIR' ? 'air'
        : lu === 'RES' ? 'res'
        : lu === 'VIL' ? 'vil'
        : lu === 'IND' ? 'ind'
        : 'civic';
      const ord = kind === 'res' || kind === 'vil' || kind === 'ind'
        ? 0.04
        : kind === 'water' ? 0.08
        : kind === 'salt' ? 0.12
        : kind === 'park' ? 0.35
        : 0.42;
      add({ z: baseOrd + ord, kind, rings: [z.p] });
    }
  };
  pushZoneList(atlasLoaded?.zones, 0);
  pushZoneList(atlasLoaded?.parcels, 0.46);

  // 全城 20+ km 路网底线（东区/北区/西区，位于 N0 细路下方提供完整背景，绝不留空白）
  if (Array.isArray(atlasLoaded?.roads)) {
    for (const r of atlasLoaded.roads) {
      if (!r.p || r.p.length < 2) continue;
      const c = r.c || '';
      const isTrunk = /motorway|trunk/.test(c);
      const isMajor = /primary/.test(c);
      const isMinor = /residential|unclassified|service/.test(c);
      add({
        z: isTrunk ? 3.85 : isMajor ? 3.6 : isMinor ? 1.8 : 2.6,
        kind: isTrunk ? 'trunk' : isMajor ? 'major' : isMinor ? 'minor' : 'road',
        rings: [r.p],
        w: Math.max(r.w || (isTrunk ? 24 : isMajor ? 18 : 10), 4),
      });
    }
  }

  const poly = (o) => [o.p, ...(o.h || []).filter(h => h.length > 2)];
  for (const p of water?.ponds || []) if (p.p?.length > 2) add({ z: 0.1, kind: 'water', rings: poly(p) });
  for (const d of dykes?.d || []) if (d.p?.length > 2) add({ z: 0.5, kind: 'dyke', rings: poly(d) });
  if (ft?.island?.p?.length > 2) add({ z: 0.5, kind: 'land', rings: poly(ft.island) });
  if (ft?.platform?.p?.length > 2) add({ z: 0.7, kind: 'plaza', rings: [ft.platform.p] });
  for (const b of [...(bj?.b || []), ...(sb?.b || [])]) if (b.p?.length > 2) add({ z: 1, kind: 'bldg', rings: [b.p] });
  for (const r of roads || []) if (r.p?.length > 1) {
    const minor = /footway|path|steps|pedestrian/.test(r.c), major = /trunk|primary/.test(r.c);
    add({ z: minor ? 2 : major ? 4 : 3, kind: minor ? 'path' : major ? 'major' : 'road', rings: [r.p], w: Math.max(r.w || (minor ? 3 : 8), 2) });
  }
  if (ft?.dykeroad?.p?.length > 1) add({ z: 4.5, kind: 'road', rings: [ft.dykeroad.p], w: 40 });
  if (ft?.ringroad?.p?.length > 1) add({ z: 4.5, kind: 'road', rings: [ft.ringroad.p], w: (ft.ringroad.w || 7) / 0.8 });
  if (cw?.cl?.length > 1) add({ z: 5, kind: 'causeway', rings: [cw.cl], w: cw.width || 24 });

  // 合并全城分类 POI（去重）
  const lms = [];
  const pushPoi = (poi) => {
    if (!Number.isFinite(poi?.x) || !Number.isFinite(poi?.z)) return;
    if (lms.some(u => Math.hypot(u.x - poi.x, u.z - poi.z) < 40 || u.name === poi.name)) return;
    lms.push({ name: poi.name, x: poi.x, z: poi.z, cat: poi.cat || 'landmark', spot: poi.spot || null });
  };
  for (const p of atlasLoaded?.pois || []) pushPoi(p);
  for (const l of landmarks || []) pushPoi({ name: l.name, x: l.x, z: l.z, cat: 'landmark', spot: l.kind === 'zhonglou' ? 'zhonglou' : null });

  // ---- 瓦片缓存 (LRU) ----
  const cache = new Map(), CAP = 240;
  let tileVer = 0;
  const mk = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const key = (t) => t.i + ':' + t.tx + ':' + t.tz;
  function renderTile(t) {
    const cv = mk(TILE_PX + 2, TILE_PX + 2), g = cv.getContext('2d'), ppm = levelPPM(t.i);
    g.fillStyle = COL.bg; g.fillRect(0, 0, TILE_PX + 2, TILE_PX + 2);
    g.setTransform(ppm, 0, 0, ppm, 1 - t.x0 * ppm, 1 - t.z0 * ppm); g.lineJoin = g.lineCap = 'round';
    const bl = 1 / ppm, ids = new Set(), x1 = t.x0 + t.size + bl, z1 = t.z0 + t.size + bl;
    for (let j = Math.floor((t.z0 - bl) / BUCKET); j < Math.ceil(z1 / BUCKET); j++) {
      for (let i = Math.floor((t.x0 - bl) / BUCKET); i < Math.ceil(x1 / BUCKET); i++) {
        for (const id of grid.get(i + ',' + j) || []) {
          const b = feats[id].bb;
          if (b[0] < x1 && b[2] > t.x0 - bl && b[1] < z1 && b[3] > t.z0 - bl) ids.add(id);
        }
      }
    }
    const list = [...ids].map(i => feats[i]).sort((a, b) => a.z - b.z), minPx = 1 / ppm;
    for (const f of list) {
      g.beginPath();
      if (f.w == null) {
        for (const r of f.rings) { g.moveTo(r[0][0], r[0][1]); for (let k = 1; k < r.length; k++) g.lineTo(r[k][0], r[k][1]); g.closePath(); }
        g.fillStyle = COL[f.kind] || COL.land; g.fill('evenodd');
        if (f.kind === 'water') { g.strokeStyle = COL.waterEdge; g.lineWidth = 1.2 * minPx; g.stroke(); }
        else if (f.kind === 'bldg' && ppm >= 1) { g.strokeStyle = COL.bldgEdge; g.lineWidth = 0.8 * minPx; g.stroke(); }
      } else {
        const r = f.rings[0]; g.moveTo(r[0][0], r[0][1]); for (let k = 1; k < r.length; k++) g.lineTo(r[k][0], r[k][1]);
        g.strokeStyle = COL[f.kind] || COL.road;
        g.lineWidth = Math.max(f.w * (f.kind === 'path' ? 0.6 : 0.78), (f.kind === 'path' ? 0.8 : f.kind === 'minor' ? 1.1 : 1.7) * minPx);
        g.stroke();
      }
    }
    return cv;
  }

  function drawTiles(ctx, v, W, H, budget) {
    const L = pickLevel(v.s), m = viewMatrix(v), ready = []; let made = 0, missing = 0;
    const drawOne = (t, c) => {
      const k = t.size / TILE_PX;
      ctx.setTransform(m[0] * k, m[1] * k, m[2] * k, m[3] * k, m[0] * t.x0 + m[2] * t.z0 + m[4], m[1] * t.x0 + m[3] * t.z0 + m[5]);
      ctx.drawImage(c, -1, -1);
    };
    for (const t of tilesFor(v, W, H, L)) {
      const k = key(t); let c = cache.get(k);
      if (c) { cache.delete(k); cache.set(k, c); }
      else if (made < budget) { c = renderTile(t); made++; tileVer++; cache.set(k, c); if (cache.size > CAP) cache.delete(cache.keys().next().value); }
      if (c) ready.push([t, c]); else missing++;
    }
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
#yhMap .h{position:absolute;left:14px;bottom:12px;color:#fff;font-size:12px;opacity:.88;text-shadow:0 1px 2px #000;pointer-events:none;background:#0007;padding:4px 9px;border-radius:6px}
#yhMap .leg{position:absolute;left:14px;top:52px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:#fff;font-size:11.5px;background:#0008;padding:4px 10px;border-radius:8px;pointer-events:none}
#yhMap .leg i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:3px;border:1px solid #fff}
#yhMap .n{position:absolute;left:14px;top:14px;color:#fff;font:600 14px sans-serif;background:#000a;border-radius:6px;padding:4px 8px;pointer-events:none}`;
  document.head.appendChild(st);

  const mini = document.createElement('div'); mini.id = 'yhMini'; mini.title = '地图 (M)';
  const mc = document.createElement('canvas'); mini.appendChild(mc); document.body.appendChild(mini);
  const full = document.createElement('div'); full.id = 'yhMap';
  full.innerHTML = '<canvas></canvas><button class="x" aria-label="关闭地图">×</button><div class="n">N ↑ 运城盐湖全城地图</div>'
    + '<div class="leg"><span><i style="background:#d9483b"></i>地标</span><span><i style="background:#2563eb"></i>交通</span><span><i style="background:#0d9488"></i>医疗</span><span><i style="background:#16a34a"></i>公园</span><span><i style="background:#9333ea"></i>商圈</span></div>'
    + '<div class="h">拖动平移 · 滚轮缩放 · 点击高亮地标直达 · M / Esc 关闭</div>';
  document.body.appendChild(full); const fc = full.querySelector('canvas');

  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  const wantPx = () => (innerWidth <= 640 || (coarse && innerWidth <= 900) ? 116 : 180);
  const rb = (id) => { const e = document.getElementById(id); return e ? e.getBoundingClientRect().bottom : 0; };
  let placed = '';
  const placeMini = () => {
    const r = placeMinimap({ W: innerWidth, H: innerHeight, coarse, want: wantPx(), panelBottom: Math.max(rb('topbar'), rb('panel'), rb('tpmenu')), hudBottom: rb('hud') });
    const k = r ? r.side + r.top + ',' + r.size : 'none'; if (k === placed) return; placed = k;
    if (!r) { mini.style.display = 'none'; return; }
    Object.assign(mini.style, { display: 'block', top: r.top + 'px', width: r.size + 'px', height: r.size + 'px', left: r.side === 'left' ? '10px' : 'auto', right: r.side === 'right' ? '10px' : 'auto' });
  };
  placeMini(); addEventListener('resize', placeMini); setInterval(placeMini, 1000);
  document.getElementById('topbar')?.addEventListener('click', () => requestAnimationFrame(placeMini));

  const api = { open: false, ms: 0 };
  let fv = null;
  let hitPois = [];
  const show = (on) => {
    if (api.open === on) return;
    api.open = on;
    full.style.display = on ? 'block' : 'none';
    if (on) {
      const p = getPos();
      fv = { cx: p.x, cz: p.z, s: 0.22, b: 0, sx: innerWidth / 2, sy: innerHeight / 2 };
      dirty = true;
    }
    api.onToggle && api.onToggle(on);
  };
  mini.addEventListener('pointerdown', (e) => e.stopPropagation());
  mini.addEventListener('click', (e) => { e.stopPropagation(); show(true); });
  full.querySelector('.x').addEventListener('click', () => show(false));

  addEventListener('keydown', (e) => {
    const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    if (e.code === 'KeyM' && !e.repeat) { show(!api.open); e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (api.open) { if (e.code === 'Escape') show(false); e.stopImmediatePropagation(); }
  }, true);

  const ptr = new Map(); let pinch = null, dirty = true, downPos = null, dragDist = 0;
  const pickPoiAt = (clientX, clientY) => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const px = clientX * dpr, py = clientY * dpr, thr = 22 * dpr;
    let best = null, bestD = thr;
    for (const h of hitPois) {
      if (!h.poi.spot) continue;
      const d = Math.hypot(px - h.u, py - h.v);
      if (d < bestD) { bestD = d; best = h.poi; }
    }
    return best;
  };
  fc.addEventListener('pointerdown', (e) => {
    fc.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downPos = { x: e.clientX, y: e.clientY };
    dragDist = 0;
    pinch = null;
  });
  fc.addEventListener('pointermove', (e) => {
    const q = ptr.get(e.pointerId);
    if (!q) {
      fc.style.cursor = pickPoiAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
      return;
    }
    if (!fv) return;
    if (ptr.size === 1) {
      const dx = e.clientX - q.x, dy = e.clientY - q.y;
      dragDist += Math.hypot(dx, dy);
      fv = panBy(fv, dx, dy);
    } else if (ptr.size === 2) {
      const [a, b] = [...ptr.values()], o = a === q ? b : a;
      const d0 = Math.hypot(q.x - o.x, q.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y), mx = (e.clientX + o.x) / 2, my = (e.clientY + o.y) / 2;
      dragDist += 10;
      if (d0 > 4) fv = zoomAt(fv, d1 / d0, mx, my);
      if (pinch) fv = panBy(fv, mx - pinch.x, my - pinch.y);
      pinch = { x: mx, y: my };
    }
    q.x = e.clientX; q.y = e.clientY; dirty = true;
  });
  const up = (e) => {
    const wasTap = ptr.size === 1 && downPos && dragDist < 7;
    ptr.delete(e.pointerId); pinch = null;
    if (wasTap) {
      const poi = pickPoiAt(e.clientX, e.clientY);
      if (poi?.spot) {
        show(false);
        window.__yhGoSpot?.(poi.spot);
      }
    }
  };
  fc.addEventListener('pointerup', up); fc.addEventListener('pointercancel', up);
  fc.addEventListener('wheel', (e) => { e.preventDefault(); if (fv) { fv = zoomAt(fv, Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); dirty = true; } }, { passive: false });

  const arrow = (g, u, v, ang, r, fill) => {
    g.save(); g.translate(u, v); g.rotate(ang); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.38); g.lineTo(-r * 0.72, r * 0.8); g.closePath();
    g.fillStyle = fill; g.fill(); g.lineWidth = Math.max(1.5, r * 0.18); g.strokeStyle = '#fff'; g.stroke(); g.restore();
  };
  const sizeCanvas = (cv, el, dpr) => {
    const r = el.getBoundingClientRect(), W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    return [W, H];
  };

  let last = '', miniFirst = true;
  function drawMini() {
    if (mini.style.display === 'none') return;
    const dpr = Math.min(devicePixelRatio || 1, 2), [W, H] = sizeCanvas(mc, mini, dpr), p = getPos(), b = getBearing();
    const R = W / 2, v = { cx: p.x, cz: p.z, s: R / RAD_M, b, sx: R, sy: R };
    const sig = W + '|' + p.x.toFixed(1) + '|' + p.z.toFixed(1) + '|' + b.toFixed(3) + '|' + tileVer;
    if (sig === last && !pendMini) return; last = sig;
    const g = mc.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = COL.bg; g.fillRect(0, 0, W, H);
    pendMini = drawTiles(g, v, W, H, 6) > 0;
    miniFirst = false;
    const miniOrdered = [...lms].sort((a, b) => (a.spot ? 1 : 0) - (b.spot ? 1 : 0));
    let nearSpot = null, nearDist = 140;
    for (const l of miniOrdered) {
      if (l.spot) {
        const dWorld = Math.hypot(l.x - p.x, l.z - p.z);
        if (dWorld < nearDist) { nearDist = dWorld; nearSpot = l; }
      }
      const q = worldToScreen(v, l.x, l.z);
      if (Math.hypot(q.u - R, q.v - R) < R - 6 * dpr) {
        if (l.spot) {
          const dr = 5.8 * dpr;
          g.beginPath();
          g.moveTo(q.u, q.v - dr);
          g.lineTo(q.u + dr, q.v);
          g.lineTo(q.u, q.v + dr);
          g.lineTo(q.u - dr, q.v);
          g.closePath();
          g.fillStyle = POI_COL[l.cat] || POI_COL.landmark; g.fill();
          g.lineWidth = 2 * dpr; g.strokeStyle = '#ffe599'; g.stroke();
          g.beginPath(); g.arc(q.u, q.v, 1.7 * dpr, 0, 7); g.fillStyle = '#fff'; g.fill();
        } else {
          g.beginPath(); g.arc(q.u, q.v, 4.2 * dpr, 0, 7);
          g.fillStyle = POI_COL[l.cat] || POI_COL.landmark; g.fill();
          g.lineWidth = 1.4 * dpr; g.strokeStyle = '#fff'; g.stroke();
        }
      }
    }
    arrow(g, R, R, 0, 9 * dpr, '#ff5a36');
    const nr = R - 11 * dpr, nu = R + Math.sin(-b) * nr, nv = R - Math.cos(-b) * nr;
    if (nearSpot) {
      const label = nearDist < 35 ? `${nearSpot.name} · 打卡点` : `${nearSpot.name} ${Math.round(nearDist)}m`;
      g.font = `600 ${10 * dpr}px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif`;
      const tw = g.measureText(label).width;
      const pw = Math.min(W - 34 * dpr, tw + 12 * dpr), ph = 17 * dpr;
      const px = R - pw / 2, py = nv > H - 44 * dpr ? 16 * dpr : H - 28 * dpr, rr = ph / 2;
      g.beginPath();
      g.moveTo(px + rr, py);
      g.arcTo(px + pw, py, px + pw, py + ph, rr);
      g.arcTo(px + pw, py + ph, px, py + ph, rr);
      g.arcTo(px, py + ph, px, py, rr);
      g.arcTo(px, py, px + pw, py, rr);
      g.closePath();
      g.fillStyle = 'rgba(15,22,32,0.84)'; g.fill();
      g.lineWidth = 1 * dpr; g.strokeStyle = 'rgba(255,229,153,0.72)'; g.stroke();
      g.fillStyle = '#fff8dc'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, R, py + ph / 2 + 0.5 * dpr, pw - 8 * dpr);
    }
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
    pendFull = drawTiles(g, v, W, H, 8) > 0;

    // 远景全城视野下渲染 12 大规划分区淡虚线框与分区简称水印，缩进街区自动淡隐
    if (fv.s <= 0.16 && Array.isArray(atlasLoaded?.areas)) {
      g.save();
      g.setLineDash([6 * dpr, 5 * dpr]);
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.lineWidth = 1.2 * dpr;
      g.font = `600 ${12 * dpr}px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const a of atlasLoaded.areas) {
        if (!Array.isArray(a?.p) || a.p.length < 3) continue;
        g.beginPath();
        a.p.forEach((pt, idx) => {
          const sp = worldToScreen(v, pt[0], pt[1]);
          if (idx === 0) g.moveTo(sp.u, sp.v); else g.lineTo(sp.u, sp.v);
        });
        g.closePath();
        g.stroke();
        if (Array.isArray(a.bb) && a.short) {
          const c = worldToScreen(v, (a.bb[0] + a.bb[2]) * 0.5, (a.bb[1] + a.bb[3]) * 0.5);
          if (c.u > 20 && c.u < W - 20 && c.v > 20 && c.v < H - 20) {
            g.fillStyle = 'rgba(255,255,255,0.42)';
            g.fillText(a.short, c.u, c.v);
          }
        }
      }
      g.restore();
    }

    g.font = `600 ${12.5 * dpr}px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
    const labelBoxes = [];
    const dotBoxes = [];
    hitPois = [];
    const hitsBox = (x0, y0, x1, y1) => labelBoxes.some(b => x0 < b.x1 && x1 > b.x0 && y0 < b.y1 && y1 > b.y0);
    // 优先排布可点击直达的地标，再排其余辅助地标；极远全城缩放时跳过密集次要圆点避免挤成一团
    const ordered = [...lms].sort((a, b) => (b.spot ? 1 : 0) - (a.spot ? 1 : 0));
    const sparseFar = fv.s < 0.08;
    for (const l of ordered) {
      const q = worldToScreen(v, l.x, l.z);
      if (q.u < -30 || q.u > W + 30 || q.v < -30 || q.v > H + 30) continue;
      if (sparseFar && !l.spot && dotBoxes.some(d => Math.hypot(q.u - d.u, q.v - d.v) < 14 * dpr)) continue;
      dotBoxes.push({ u: q.u, v: q.v });
      hitPois.push({ u: q.u, v: q.v, poi: l });
      const rad = (l.spot ? 6.5 : 5.0) * dpr;
      g.beginPath(); g.arc(q.u, q.v, rad, 0, 7);
      g.fillStyle = POI_COL[l.cat] || POI_COL.landmark; g.fill();
      g.lineWidth = (l.spot ? 2.2 : 1.5) * dpr; g.strokeStyle = l.spot ? '#ffe599' : '#fff'; g.stroke();
      const tw = g.measureText(l.name).width;
      const lx0 = q.u + 9 * dpr, ly0 = q.v - 8 * dpr, lx1 = lx0 + tw + 6 * dpr, ly1 = ly0 + 16 * dpr;
      if (!hitsBox(lx0 - 6 * dpr, ly0 - 4 * dpr, lx1 + 6 * dpr, ly1 + 4 * dpr)) {
        labelBoxes.push({ x0: lx0 - 6 * dpr, y0: ly0 - 4 * dpr, x1: lx1 + 6 * dpr, y1: ly1 + 4 * dpr });
        g.lineWidth = 3 * dpr; g.strokeStyle = '#000c'; g.strokeText(l.name, lx0, q.v);
        g.fillStyle = l.spot ? '#fff8dc' : '#fff'; g.fillText(l.name, lx0, q.v);
      }
    }
    // 高德实采村社(724)与公建/商场/加油站/公园(890)：按缩放层级自动标注
    if (fv.s >= 0.06 && amapVC?.items?.length) {
      g.font = `600 ${11.5 * dpr}px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif`;
      for (const it of amapVC.items) {
        if (it.cat !== 'village' && fv.s < 0.16) continue;
        const qv = worldToScreen(v, it.x, it.z);
        if (qv.u < -20 || qv.u > W + 20 || qv.v < -20 || qv.v > H + 20) continue;
        if (dotBoxes.some(d => Math.hypot(qv.u - d.u, qv.v - d.v) < (it.cat === 'village' ? 22 : 18) * dpr)) continue;
        dotBoxes.push({ u: qv.u, v: qv.v });
        hitPois.push({ u: qv.u, v: qv.v, poi: { name: it.name, x: it.x, z: it.z, cat: it.cat, spot: null } });
        g.beginPath(); g.arc(qv.u, qv.v, 4.0 * dpr, 0, 7);
        g.fillStyle = POI_COL[it.cat] || POI_COL.civic; g.fill();
        g.lineWidth = 1.2 * dpr; g.strokeStyle = '#fff'; g.stroke();
        const tw = g.measureText(it.name).width;
        const lx0 = qv.u + 7 * dpr, ly0 = qv.v - 7 * dpr, lx1 = lx0 + tw + 4 * dpr, ly1 = ly0 + 14 * dpr;
        if (!hitsBox(lx0 - 5 * dpr, ly0 - 3 * dpr, lx1 + 5 * dpr, ly1 + 3 * dpr)) {
          labelBoxes.push({ x0: lx0 - 5 * dpr, y0: ly0 - 3 * dpr, x1: lx1 + 5 * dpr, y1: ly1 + 3 * dpr });
          g.lineWidth = 2.6 * dpr; g.strokeStyle = '#000c'; g.strokeText(it.name, lx0, qv.v);
          g.fillStyle = it.cat === 'village' ? '#fef08a' : '#e0f2fe'; g.fillText(it.name, lx0, qv.v);
        }
      }
    }
        // 高德实采 1,394 住宅小区：大地图放大后（fv.s >= 0.22）按碰撞避让自动标注，避免缩放总览拥挤
    if (fv.s >= 0.22 && amapEstates?.items?.length) {
      g.font = `500 ${11 * dpr}px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif`;
      for (const e of amapEstates.items) {
        const qe = worldToScreen(v, e.x, e.z);
        if (qe.u < -20 || qe.u > W + 20 || qe.v < -20 || qe.v > H + 20) continue;
        if (dotBoxes.some(d => Math.hypot(qe.u - d.u, qe.v - d.v) < 16 * dpr)) continue;
        dotBoxes.push({ u: qe.u, v: qe.v });
        hitPois.push({ u: qe.u, v: qe.v, poi: { name: e.name, x: e.x, z: e.z, cat: 'estate', spot: null } });
        g.beginPath(); g.arc(qe.u, qe.v, 3.6 * dpr, 0, 7);
        g.fillStyle = POI_COL.estate; g.fill();
        g.lineWidth = 1.2 * dpr; g.strokeStyle = '#fff'; g.stroke();
        const tw = g.measureText(e.name).width;
        const lx0 = qe.u + 7 * dpr, ly0 = qe.v - 7 * dpr, lx1 = lx0 + tw + 4 * dpr, ly1 = ly0 + 14 * dpr;
        if (!hitsBox(lx0 - 4 * dpr, ly0 - 3 * dpr, lx1 + 4 * dpr, ly1 + 3 * dpr)) {
          labelBoxes.push({ x0: lx0 - 4 * dpr, y0: ly0 - 3 * dpr, x1: lx1 + 4 * dpr, y1: ly1 + 3 * dpr });
          g.lineWidth = 2.5 * dpr; g.strokeStyle = '#000c'; g.strokeText(e.name, lx0, qe.v);
          g.fillStyle = '#fed7aa'; g.fillText(e.name, lx0, qe.v);
        }
      }
    }
        const q = worldToScreen(v, p.x, p.z); arrow(g, q.u, q.v, b, 12 * dpr, '#ff5a36');
    const m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(x => x * fv.s >= 70) || 5000, L = m * v.s;
    g.fillStyle = '#fff'; g.fillRect(W - 20 * dpr - L, H - 22 * dpr, L, 3 * dpr); g.textAlign = 'right';
    g.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', W - 20 * dpr, H - 34 * dpr);
  }

  let pendFull = false;
  api.frame = () => {
    const t0 = performance.now();
    try { if (api.open) drawFull(); else drawMini(); } catch (e) { if (!api.err) console.warn('map', e); api.err = String(e); }
    api.ms = api.ms * 0.95 + (performance.now() - t0) * 0.05;
  };
  api.show = show;
  api.el = mini;
  window.__yhMap = api;
  try { drawMini(); } catch {}
  return api;
}
