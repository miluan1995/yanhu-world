// modules/studio.js — Lightweight Material & Lighting Calibration Studio (MIT, self-authored)
// Inspired by EnglandRPG's Lighting Studio & GGX optics checks, lazy-loaded ONLY on ?studio=1 or ?shot=studio.
// Zero runtime cost on normal gameplay, zero external asset bytes, reuses existing v10_kit01..06 PBR+Emissive WebPs.
import * as THREE from 'three';
import { setWetnessOverride, getWetnessOverride, WET_U } from './wetness.js';

export const STUDIO_ORIGIN = new THREE.Vector3(0, 120, 0);
export const STUDIO_CAM = {
  p: new THREE.Vector3(0, 123.8, 10.6),
  t: new THREE.Vector3(0, 121.5, -1.0),
  fov: 50,
};

function mkCanvasTex(w, h, drawFn, repeatX = 1, repeatY = 1) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  drawFn(ctx, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

function makeStudioTextures() {
  const floor = mkCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#737578';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, w, h);
  }, 6, 5);

  const asphalt = mkCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#404347';
    ctx.fillRect(0, 0, w, h);
    let sd = 419;
    for (let i = 0; i < 4000; i++) {
      sd = (sd * 16807) % 2147483647; const x = sd % w;
      sd = (sd * 16807) % 2147483647; const y = sd % h;
      const v = 50 + (sd % 36);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = 'rgba(232,234,236,0.85)';
    for (let y = 14; y < h; y += 64) ctx.fillRect(w * 0.5 - 3, y, 6, 30);
    ctx.fillStyle = 'rgba(220,224,228,0.70)';
    ctx.fillRect(10, 0, 5, h);
    ctx.fillRect(w - 15, 0, 5, h);
  }, 1, 1);

  const paver = mkCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#68645d';
    ctx.fillRect(0, 0, w, h);
    const rows = 8, cols = 4, rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const hh = Math.sin((r * 23 + c * 17) * 12.9898) * 43758.5453;
        const d = Math.floor(((hh - Math.floor(hh)) - 0.5) * 26);
        ctx.fillStyle = `rgb(${156 + d},${151 + d},${142 + d})`;
        ctx.fillRect(c * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
      }
    }
  }, 1, 1);

  const ground = mkCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b8270';
    ctx.fillRect(0, 0, w, h);
    let sd = 773;
    for (let i = 0; i < 4200; i++) {
      sd = (sd * 16807) % 2147483647; const x = sd % w;
      sd = (sd * 16807) % 2147483647; const y = sd % h;
      const t = sd % 3;
      ctx.fillStyle = t === 0 ? 'rgba(116,108,88,0.45)' : t === 1 ? 'rgba(162,152,130,0.38)' : 'rgba(84,96,56,0.30)';
      ctx.fillRect(x, y, 3, 3);
    }
  }, 1, 1);

  return { floor, asphalt, paver, ground };
}

function linearToSrgbByte(lin) {
  const c = Math.max(0, Math.min(1, lin));
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

function makeLabelTexture(text) {
  return mkCanvasTex(448, 56, (ctx, w, h) => {
    ctx.fillStyle = '#1e2228';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8ecf2';
    ctx.font = 'bold 22px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w * 0.5, h * 0.5 + 1);
  });
}

function makeLabelMat(track, text) {
  return track(new THREE.MeshStandardMaterial({
    map: track(makeLabelTexture(text)),
    roughness: 0.92,
    metalness: 0.0,
    color: 0xe6e8ec,
  }));
}

function buildStudioHud({ weather, setTimeMode, state, onToggle }) {
  if (typeof document === 'undefined') return null;
  const openParam = (() => { try { return new URLSearchParams(location.search).get('studiohud') === '1'; } catch { return false; } })();
  let collapsed = !openParam;
  const el = document.createElement('div');
  el.id = 'yhStudioHud';
  el.style.cssText = `position:fixed;right:14px;top:58px;z-index:20;width:${collapsed ? '176px' : '248px'};background:rgba(16,20,26,.86);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:${collapsed ? '8px 10px' : '12px'};color:#edf1f7;font:12px/1.45 "Microsoft YaHei",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);`;
  el.innerHTML = `
    <div style="font-weight:700;font-size:12px;margin-bottom:${collapsed ? '0' : '8px'};display:flex;justify-content:space-between;align-items:center;gap:6px;">
      <span>材质灯光验收棚</span>
      <button data-st-collapse style="font-size:11px;color:#8cb8ff;border:1px solid rgba(140,184,255,.35);background:rgba(43,50,61,.65);padding:1px 6px;border-radius:4px;cursor:pointer;">${collapsed ? '展开 ▾' : '收起 ▴'}</button>
    </div>
    <div id="yhStBody" style="display:${collapsed ? 'none' : 'block'};">
    <div style="margin-bottom:6px;color:#b8c2d0;">时段</div>
    <div style="display:flex;gap:4px;margin-bottom:8px;">
      <button data-st-t="noon" style="flex:1;padding:4px 0;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">正午(1)</button>
      <button data-st-t="dusk" style="flex:1;padding:4px 0;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">黄昏(2)</button>
      <button data-st-t="night" style="flex:1;padding:4px 0;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">夜晚(3)</button>
    </div>
    <div style="margin-bottom:6px;color:#b8c2d0;">路面湿度 (W)</div>
    <div style="display:flex;gap:4px;margin-bottom:8px;">
      <button data-st-w="0" style="flex:1;padding:4px 0;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">干燥</button>
      <button data-st-w="0.48" style="flex:1;padding:4px 0;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">微湿</button>
      <button data-st-w="1" style="flex:1;padding:4px 0;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">积水</button>
    </div>
    <div style="display:flex;gap:4px;margin-bottom:8px;">
      <button data-st-key style="flex:1;padding:4px 0;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2f5a3f;color:#fff;cursor:pointer;">主光(U)</button>
      <button data-st-fill style="flex:1;padding:4px 0;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#5a4b2f;color:#fff;cursor:pointer;">暖灯(I)</button>
    </div>
    <div style="display:flex;gap:4px;margin-bottom:8px;align-items:center;">
      <button data-st-exp="-0.2" style="padding:3px 9px;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">[ -</button>
      <span id="yhStExp" style="flex:1;text-align:center;color:#dce3ed;">EV +0.0</span>
      <button data-st-exp="0.2" style="padding:3px 9px;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">+ ]</button>
      <button data-st-reset style="padding:3px 8px;border-radius:5px;border:1px solid rgba(255,255,255,.18);background:#2b323d;color:#fff;cursor:pointer;">R</button>
    </div>
    <div id="yhStReadout" style="font-size:11px;color:#9aa8bc;border-top:1px solid rgba(255,255,255,.12);padding-top:6px;">初始化中…</div>
    </div>
  `;
  document.body.appendChild(el);

  const applyCollapsed = () => {
    el.style.width = collapsed ? '176px' : '248px';
    el.style.padding = collapsed ? '8px 10px' : '12px';
    const hdr = el.firstElementChild;
    if (hdr) hdr.style.marginBottom = collapsed ? '0' : '8px';
    const body = el.querySelector('#yhStBody');
    if (body) body.style.display = collapsed ? 'none' : 'block';
    const btn = el.querySelector('[data-st-collapse]');
    if (btn) btn.textContent = collapsed ? '展开 ▾' : '收起 ▴';
  };
  const toggleHud = () => { collapsed = !collapsed; applyCollapsed(); };

  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-st-collapse')) { toggleHud(); onToggle?.(); return; }
    if (b.dataset.stT) setTimeMode?.(b.dataset.stT);
    if (b.dataset.stW !== undefined) {
      const wv = +b.dataset.stW;
      setWetnessOverride(wv);
      if (wv >= 0.7) weather?.setMode?.('rain');
      else weather?.setMode?.('clear');
    }
    if (b.hasAttribute('data-st-key')) state.keyOn = !state.keyOn;
    if (b.hasAttribute('data-st-fill')) state.fillOn = !state.fillOn;
    if (b.dataset.stExp) state.expTrim = Math.max(-2.0, Math.min(2.0, state.expTrim + (+b.dataset.stExp)));
    if (b.hasAttribute('data-st-reset')) {
      state.keyOn = true; state.fillOn = true; state.expTrim = 0;
      setWetnessOverride(0);
      weather?.setMode?.('clear');
      setTimeMode?.('noon');
    }
    onToggle?.();
  });

  const onKey = (ev) => {
    if (ev.key === 'u' || ev.key === 'U') { state.keyOn = !state.keyOn; onToggle?.(); }
    else if (ev.key === 'i' || ev.key === 'I') { state.fillOn = !state.fillOn; onToggle?.(); }
    else if (ev.key === 'w' || ev.key === 'W') {
      const cur = getWetnessOverride() ?? 0;
      const nxt = cur < 0.2 ? 0.48 : (cur < 0.8 ? 1.0 : 0.0);
      setWetnessOverride(nxt);
      weather?.setMode?.(nxt >= 0.7 ? 'rain' : 'clear');
      onToggle?.();
    } else if (ev.key === '[') { state.expTrim = Math.max(-2.0, state.expTrim - 0.2); onToggle?.(); }
    else if (ev.key === ']') { state.expTrim = Math.min(2.0, state.expTrim + 0.2); onToggle?.(); }
    else if (ev.key === 'h' || ev.key === 'H') { toggleHud(); onToggle?.(); }
    else if (ev.key === 'r' || ev.key === 'R') {
      state.keyOn = true; state.fillOn = true; state.expTrim = 0;
      setWetnessOverride(0); weather?.setMode?.('clear'); setTimeMode?.('noon'); onToggle?.();
    }
  };
  window.addEventListener('keydown', onKey);

  return {
    isCollapsed: () => collapsed,
    toggleHud,
    refresh(lighting) {
      const keyBtn = el.querySelector('[data-st-key]');
      const fillBtn = el.querySelector('[data-st-fill]');
      if (keyBtn) keyBtn.style.background = state.keyOn ? '#2f5a3f' : '#4a2b2b';
      if (fillBtn) fillBtn.style.background = state.fillOn ? '#6e582a' : '#3a342a';
      const evEl = el.querySelector('#yhStExp');
      if (evEl) evEl.textContent = `EV ${state.expTrim >= 0 ? '+' : ''}${state.expTrim.toFixed(1)}`;
      const ro = el.querySelector('#yhStReadout');
      if (ro) {
        ro.textContent = `太阳角 ${(lighting?.sunEl ?? 0).toFixed(1)}° · 湿度 ${Math.round(WET_U.uWet.value * 100)}% · 降雨 ${Math.round(WET_U.uWetRain.value * 100)}% · 曝光 ${(lighting?.exposure ?? 1).toFixed(2)}`;
      }
    },
    dispose() {
      window.removeEventListener('keydown', onKey);
      el.remove();
    },
  };
}

export function initStudio({ scene, lighting, weather, base = './', isShot = false, setTimeMode = null }) {
  const assetBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const texBase = assetBase + 'tex/';
  const root = new THREE.Group();
  root.name = 'MaterialLightingStudio';
  root.position.copy(STUDIO_ORIGIN);

  const disposables = [];
  const track = (x) => { if (x) disposables.push(x); return x; };
  const tex = makeStudioTextures();
  track(tex.floor); track(tex.asphalt); track(tex.paver); track(tex.ground);

  // Neutral studio bay floor + backdrop wall
  const floorMat = track(new THREE.MeshStandardMaterial({ map: tex.floor || undefined, color: 0xffffff, roughness: 0.88, metalness: 0.0 }));
  const floor = new THREE.Mesh(track(new THREE.BoxGeometry(19, 0.3, 15)), floorMat);
  floor.position.set(0, -0.15, 0);
  floor.receiveShadow = true;
  root.add(floor);

  const wallMat = track(new THREE.MeshStandardMaterial({ color: 0x62666c, roughness: 0.94, metalness: 0.0 }));
  const wall = new THREE.Mesh(track(new THREE.BoxGeometry(19, 6.2, 0.35)), wallMat);
  wall.position.set(0, 3.1, -5.2);
  wall.receiveShadow = true;
  root.add(wall);

  const trimMat = track(new THREE.MeshStandardMaterial({ color: 0x262b32, roughness: 0.65, metalness: 0.35 }));
  const wallCap = new THREE.Mesh(track(new THREE.BoxGeometry(19.2, 0.14, 0.5)), trimMat);
  wallCap.position.set(0, 6.25, -5.2);
  root.add(wallCap);

  // Rack 1: GGX Roughness & Metallic Ladder (2 rows x 7 spheres)
  const roughs = [0.05, 0.15, 0.30, 0.45, 0.60, 0.80, 0.95];
  const spGeo = track(new THREE.SphereGeometry(0.42, 32, 24));
  const barGeo = track(new THREE.BoxGeometry(8.4, 0.08, 0.18));
  const railTop = new THREE.Mesh(barGeo, trimMat); railTop.position.set(0, 2.75, -3.55); root.add(railTop);
  const railBot = new THREE.Mesh(barGeo, trimMat); railBot.position.set(0, 1.50, -3.55); root.add(railBot);
  const postGeo = track(new THREE.BoxGeometry(0.10, 3.6, 0.14));
  for (const px of [-4.15, 4.15]) {
    const post = new THREE.Mesh(postGeo, trimMat);
    post.position.set(px, 1.8, -3.55);
    root.add(post);
  }
  roughs.forEach((rg, idx) => {
    const x = -3.6 + idx * 1.2;
    const dMat = track(new THREE.MeshStandardMaterial({ color: 0xdcdad4, roughness: rg, metalness: 0.0 }));
    const dMesh = new THREE.Mesh(spGeo, dMat);
    dMesh.position.set(x, 2.75, -3.0);
    dMesh.castShadow = true; dMesh.receiveShadow = true;
    root.add(dMesh);

    const mMat = track(new THREE.MeshStandardMaterial({ color: 0xd9c7a0, roughness: rg, metalness: 1.0 }));
    const mMesh = new THREE.Mesh(spGeo, mMat);
    mMesh.position.set(x, 1.50, -3.0);
    mMesh.castShadow = true; mMesh.receiveShadow = true;
    root.add(mMesh);
  });
  const ggxSign = new THREE.Mesh(track(new THREE.PlaneGeometry(4.4, 0.55)), makeLabelMat(track, 'GGX 粗糙度阶梯 0.05–0.95'));
  ggxSign.position.set(0, 3.92, -3.45);
  root.add(ggxSign);

  // Rack 2: Calibrated Neutral Grey + Yuncheng Architectural Albedo Chart (left)
  const easel = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 2.6, 0.14)), trimMat);
  easel.position.set(-6.4, 2.1, -2.9);
  easel.rotation.y = 0.28;
  easel.castShadow = true;
  root.add(easel);
  const legGeo = track(new THREE.BoxGeometry(0.10, 1.0, 0.12));
  for (const lx of [-1.45, 1.45]) {
    const leg = new THREE.Mesh(legGeo, trimMat);
    leg.position.set(lx, -1.6, 0);
    leg.castShadow = true;
    easel.add(leg);
  }
  const swGeo = track(new THREE.BoxGeometry(0.46, 0.46, 0.06));
  const greyLin = [0.05, 0.15, 0.30, 0.50, 0.70, 0.90];
  greyLin.forEach((lv, i) => {
    const b = linearToSrgbByte(lv);
    const hex = (b << 16) | (b << 8) | b;
    const sw = new THREE.Mesh(swGeo, track(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.90, metalness: 0.0 })));
    sw.position.set(-1.35 + i * 0.54, 0.55, 0.09);
    easel.add(sw);
  });
  const ycColors = [0xc9beab, 0x8f5646, 0x8f8c84, 0x3b3d42, 0x526430, 0x2a6672]; // sandstone, brick, granite, asphalt, olive turf, salt-lake brine
  ycColors.forEach((hex, i) => {
    const sw = new THREE.Mesh(swGeo, track(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88, metalness: 0.0 })));
    sw.position.set(-1.35 + i * 0.54, -0.15, 0.09);
    easel.add(sw);
  });
  const chartLbl = new THREE.Mesh(track(new THREE.PlaneGeometry(3.2, 0.40)), makeLabelMat(track, '灰阶 & 运城色卡'));
  chartLbl.position.set(0, -0.88, 0.09);
  easel.add(chartLbl);

  // Rack 3: Foreground Wetness Test Slabs (asphalt / paving / ground)
  const slabGeo = track(new THREE.BoxGeometry(3.8, 0.16, 3.0));
  const slabSpecs = [
    { x: -4.2, tex: tex.asphalt, wetKind: 'asphalt', label: '柏油路面（湿润/积水）' },
    { x: 0.0, tex: tex.paver, wetKind: 'paving', label: '花岗岩铺装（湿润/积水）' },
    { x: 4.2, tex: tex.ground, wetKind: 'ground', label: '城市地表（湿润/积水）' },
  ];
  for (const s of slabSpecs) {
    const mat = track(new THREE.MeshStandardMaterial({ map: s.tex || undefined, color: 0xffffff, roughness: 0.90, metalness: 0.0 }));
    mat.userData.wetKind = s.wetKind;
    const mesh = new THREE.Mesh(slabGeo, mat);
    mesh.position.set(s.x, 0.08, 2.0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    const lbl = new THREE.Mesh(track(new THREE.PlaneGeometry(3.1, 0.39)), makeLabelMat(track, s.label));
    lbl.position.set(s.x, 0.18, 3.55);
    lbl.rotation.x = -0.7;
    root.add(lbl);
  }

  // Rack 4: All 6 V10 Architectural Kit PBR + Emissive Sample Columns (right)
  const kitMats = [];
  const tl = new THREE.TextureLoader();
  const prep = (t, srgb) => {
    t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return track(t);
  };
  const kitGrp = new THREE.Group();
  kitGrp.position.set(6.4, 0, -2.9);
  kitGrp.rotation.y = -0.28;
  root.add(kitGrp);
  const kGeo = track(new THREE.BoxGeometry(0.54, 2.35, 0.16));
  for (let k = 1; k <= 6; k++) {
    const mr = prep(tl.load(`${texBase}v10_kit0${k}_mr.webp`), false);
    const em = prep(tl.load(`${texBase}v10_kit0${k}_e.webp`), true);
    const km = track(new THREE.MeshStandardMaterial({
      map: prep(tl.load(`${texBase}v10_kit0${k}_c.webp`), true),
      normalMap: prep(tl.load(`${texBase}v10_kit0${k}_n.webp`), false),
      roughnessMap: mr,
      metalnessMap: mr,
      emissive: new THREE.Color(0xffdfa8),
      emissiveMap: em,
      emissiveIntensity: 0,
      roughness: 1.0,
      metalness: 1.0,
    }));
    kitMats.push(km);
    const panel = new THREE.Mesh(kGeo, km);
    panel.position.set(-1.5 + (k - 1) * 0.60, 1.95, 0);
    panel.castShadow = true; panel.receiveShadow = true;
    kitGrp.add(panel);
  }
  const kLegGeo = track(new THREE.BoxGeometry(0.10, 0.8, 0.12));
  for (const lx of [-1.5, 1.5]) {
    const leg = new THREE.Mesh(kLegGeo, trimMat);
    leg.position.set(lx, 0.4, 0);
    leg.castShadow = true;
    kitGrp.add(leg);
  }
  const kitLbl = new THREE.Mesh(track(new THREE.PlaneGeometry(3.3, 0.41)), makeLabelMat(track, 'V10 六套外立面样板'));
  kitLbl.position.set(0, 0.56, 0.14);
  kitGrp.add(kitLbl);

  // Independent warm studio PointLight (toggleable with I)
  const fillLight = new THREE.PointLight(0xffd79e, 32, 22, 1.8);
  fillLight.position.set(-3.2, 4.6, 2.6);
  root.add(fillLight);

  scene.add(root);
  lighting?.register?.(root);

  const state = { keyOn: true, fillOn: true, expTrim: 0, baseSunMul: 1 };
  let hideStyle = null;
  if (typeof document !== 'undefined') {
    hideStyle = document.createElement('style');
    hideStyle.id = 'yhStudioHideStyle';
    hideStyle.textContent = isShot
      ? '#hud,#topbar,#panel,#tpmenu,#toast,#photoexit,#help,#credit,#joy,#jump,#yhMini,#yhMap,#stradaHud,#stradaTouch{display:none!important}'
      : '#yhMini,#yhMap,#stradaHud,#stradaTouch{display:none!important}';
    document.head.appendChild(hideStyle);
  }
  const hud = isShot ? null : buildStudioHud({
    weather,
    setTimeMode,
    state,
    onToggle: () => hud?.refresh?.(lighting),
  });

  function update(_dt, nightFactor = 0) {
    const n = Math.max(0, Math.min(1, Number.isFinite(nightFactor) ? nightFactor : 0));
    const emI = n > 0.01 ? Math.pow(n, 0.55) * 1.15 : 0;
    for (const km of kitMats) km.emissiveIntensity = emI;

    // Studio key light toggle (applies only when studio mode is active)
    if (!state.keyOn) {
      if (lighting?.csm) for (const l of lighting.csm.lights) l.intensity = 0;
      if (lighting?.sunLight) lighting.sunLight.intensity = 0;
      if (lighting?.sun) lighting.sun.intensity = 0;
    }
    fillLight.intensity = state.fillOn ? (n > 0.05 ? 36 * (lighting?.lampK || 0.35) * 2.2 : 24) : 0;

    if (Math.abs(state.expTrim) > 0.001 && lighting?.renderer) {
      const mul = Math.pow(2, state.expTrim);
      lighting.renderer.toneMappingExposure = (lighting.exposure || 1) * mul;
    }
    hud?.refresh?.(lighting);
    if (typeof window !== 'undefined') {
      window.__yhStudio = {
        ready: true,
        wet: +WET_U.uWet.value.toFixed(3),
        rain: +WET_U.uWetRain.value.toFixed(3),
        keyOn: state.keyOn,
        fillOn: state.fillOn,
        expTrim: +state.expTrim.toFixed(2),
        hudCollapsed: hud ? hud.isCollapsed() : true,
        toggleHud: () => hud?.toggleHud?.(),
      };
    }
  }

  function dispose() {
    hud?.dispose?.();
    hideStyle?.remove?.();
    scene.remove(root);
    for (const d of disposables) d?.dispose?.();
  }

  return { cam: STUDIO_CAM, update, dispose };
}
