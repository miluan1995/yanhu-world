// 运城实时天气 (Open-Meteo, no key) + manual 晴/雨/雪/雾. Particles follow the camera.
// weather-fix-1 · live apply path. Until now the `this.live = j.current; … apply()` statement sat inside a `//` comment
// (city-11), so the real-time button never used the real weather (only the live aerosol depth + wind got through).
// · Default (?lwx=0 off) applies the live Open-Meteo reading (current cloud_cover / weather_code / precipitation / visibility + CAMS
//   aerosol depth) as one of the weather conditions below, easing between them (≈8 s time constant, every frame; the sky calibration re-meters per .01 of overcast, async).
//   ?lwx=0 = the old fixed auto day (cloud 20 %, clear-day visibility).
// · Never under a review camera (?cam / ?shot / ?lookdev = wind.js FROZEN): those keep the fixed default and the 晴 click,
//   live readings are ignored. ?lwxcode= pins a condition in ANY mode, review cameras included (tests / gate renders):
//   a WMO code (0 晴, 2 少云, 3 阴, 45 雾, 61 雨, 71 雪, …) or a name (clear, cloudy, overcast, haze, fog, rain, snow);
//   ?lwxcc= ?lwxvis= ?lwxaod= override the pinned reading's cloud %, visibility m and aerosol depth. Pinned = no easing.
// · Fetch failure / no data → the fixed default day (as before); a reading older than 3 h is dropped.
import * as THREE from 'three';
import { setLiveWind, FROZEN } from './wind.js';   // cloud-1: live wind → clouds, cloud shadows, tree sway
const LAT = 35.0153, LON = 110.9910;
const WMO = (c) => c === 0 ? '晴' : c <= 2 ? '少云' : c === 3 ? '阴' : c <= 48 ? '雾' : c <= 57 ? '毛毛雨' : c <= 67 ? '雨' : c <= 77 ? '雪' : c <= 82 ? '阵雨' : c <= 86 ? '阵雪' : '雷雨';
const Q = new URLSearchParams(location.search);
export const LWX = Q.get('lwx') !== '0';   // weather-fix-1: live weather is the default off review cameras (step 1 was opt-in ?lwx=1)
// pinned test readings (Open-Meteo "current" shape) 【估: typical 运城 values for each condition】
const PINS = { clear: [0, 5, 30000, 0.2], cloudy: [2, 50, 24000, 0.3], overcast: [3, 95, 15000, 0.35], haze: [0, 30, 5000, 0.9],
  fog: [45, 100, 600, 0.5], rain: [61, 100, 6000, 0.3], snow: [71, 100, 2500, 0.2] };
const PIN = (() => { const v = Q.get('lwxcode'); if (v === null || v === '') return null;
  const p = PINS[v] || (isFinite(+v) ? [+v, +v === 3 ? 95 : +v >= 45 ? 100 : +v === 0 ? 5 : 50, +v >= 45 && +v <= 48 ? 600 : 20000, 0.3] : null); if (!p) return null;
  const n = (k, d) => (Q.get(k) !== null ? +Q.get(k) : d);
  return { live: { temperature_2m: 10, weather_code: p[0], cloud_cover: n('lwxcc', p[1]), visibility: n('lwxvis', p[2]), precipitation: [51, 53, 55, 61, 63, 65, 80, 81, 82, 95].includes(p[0]) ? 1.2 : 0, snowfall: p[0] >= 71 && p[0] <= 77 ? 0.5 : 0 },
    aq: { aerosol_optical_depth: n('lwxaod', p[3]) } }; })();
const AOD0 = 0.25;   // hero-day aerosol depth (lighting.js: aod null ≡ 0.25)
const cl = THREE.MathUtils.clamp;
// live reading → condition. Order matters: precipitation type first, then visibility, then cloud.
export function classify(L, aq) {
  const c = L?.weather_code ?? 0, cc = L?.cloud_cover ?? 20, vis = L?.visibility ?? null, pr = L?.precipitation ?? 0, aod = aq?.aerosol_optical_depth ?? null;
  if (c >= 71 && c <= 77 || c === 85 || c === 86 || (L?.snowfall ?? 0) > 0.05) return 'snow';
  if (c >= 51 && c <= 67 || c >= 80 && c <= 82 || c >= 95 || pr >= 0.2) return 'rain';
  if (c === 45 || c === 48 || (vis !== null && vis < 1000)) return 'fog';
  if ((vis !== null && vis < 8000) || (aod !== null && aod >= 0.6)) return 'haze';
  if (c === 3 || cc >= 80) return 'overcast';
  return 'clear';   // 晴 / 少云 (cloud 0–79 %)
}
const KIND_ZH = { clear: '晴', haze: '霾', overcast: '阴', rain: '雨', snow: '雪', fog: '雾' };
export class Weather {
  constructor(scene, low) {
    this.mode = 'auto'; this.live = null; this.liveAt = 0; this.bornAt = Date.now(); this.liveFailed = false; this.state = { overcast: 0, fogNear: 600, fogFar: 3200, vis: 15000 };
    this.useLive = !!PIN || (LWX && !FROZEN);   // live readings drive the auto mode
    this.cur = null; this.tgt = null;   // eased {oc, lv (log10 vis), aod, rain} while live
    const N = low ? 2500 : 7000; this.N = N;
    const g = new THREE.BufferGeometry(); this.p = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) this.p[i] = (Math.random() - 0.5) * 60;
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.mat = new THREE.PointsMaterial({ color: 0xdfe8f0, size: 0.08, transparent: true, opacity: 0.7, depthWrite: false });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.visible = false; scene.add(this.pts);
    this.rainMap = null; this.snowMap = null;
    if (!FROZEN && typeof document !== 'undefined' && Q.get('yctex') === '1') {   // stab-1: AI weather atlas opt-in with ?yctex=1 (was player-default)
      const tl = new THREE.TextureLoader();
      tl.load((import.meta.env?.BASE_URL || './') + 'tex/city/yuncheng_weather_vfx_alpha_1024_v1.png', (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const rainT = tex.clone(); rainT.repeat.set(0.5, 0.5); rainT.offset.set(0.5, 0.5); rainT.needsUpdate = true;
        const snowT = tex.clone(); snowT.repeat.set(0.5, 0.5); snowT.offset.set(0.5, 0.0); snowT.needsUpdate = true;
        this.rainMap = rainT; this.snowMap = snowT;
        this.apply();
      });
    }
    if (PIN) { this.live = PIN.live; this.aq = PIN.aq; this.liveAt = Date.now(); }
    else { this.fetchLive(); setInterval(() => this.fetchLive(), 15 * 60e3); }
    if (typeof window !== 'undefined') window.__yhWx = this;
  }
  async fetchLive() {
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,cloud_cover,visibility,precipitation,snowfall,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timezone=Asia%2FShanghai`;
      const j = await (await fetch(u, { signal: AbortSignal.timeout?.(4000) })).json();   // city-11: never hang on a dead network
      if (j && j.current && j.current.weather_code != null) {   // weather-fix-1: the assignment used to be inside the comment above
        this.live = j.current; this.liveAt = Date.now(); this.liveFailed = false; if (this.mode === 'auto') this.apply(); }
      setLiveWind(j.current?.wind_speed_10m, j.current?.wind_direction_10m);   // cloud-1 (m/s, FROM bearing; ignored for review cameras)
    } catch (e) { if (!this.live) this.liveFailed = true; if (Date.now() - this.liveAt > 3 * 3600e3) this.live = null; }   // keep the last good reading ≤ 3 h
    // r7: live aerosol optical depth (Open-Meteo air-quality API, CAMS, no key) → sky turbidity / milkiness in lighting.js.
    // Only in auto (real-time) mode; manual 晴 and the review shots keep the hero day (causeway target).
    try {
      const a = await (await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&current=aerosol_optical_depth,dust&timezone=Asia%2FShanghai`, { signal: AbortSignal.timeout?.(4000) })).json();
      this.aq = a.current || null; if (this.mode === 'auto') this.apply();
    } catch (e) { this.aq = null; }
  }
  setMode(m) { this.mode = m; this.apply(); }
  live2() { return this.useLive && (this.mode === 'auto' || PIN) && this.live ? this.live : null; }   // reading that drives the scene
  kind() {
    const L = this.live2(); if (L) return { clear: 'clear', haze: 'clear', overcast: 'clear', rain: 'rain', snow: 'snow', fog: 'fog' }[classify(L, this.aq)];
    if (this.mode !== 'auto') return this.mode;
    return 'clear';   // weather-fix-1: without the live path auto = the fixed day it always rendered (live was always null)
  }
  apply() {
    const L = this.live2(); if (L) return this.applyLive(L);
    this.cur = this.tgt = null; this.cond = null;
    // weather-fix-1: this path no longer reads the live reading (it never could: live was always null) → auto = cloud 20 %,
    // clear-day visibility, exactly the pre-fix look; the live aerosol depth only off review cameras
    const k = this.kind(), cc = (this.mode === 'auto' ? 20 : { clear: 10, rain: 95, snow: 90, fog: 70 }[k]) / 100;
    this.state.overcast = Math.max(cc * 0.8, k === 'clear' ? 0 : 0.7);
    const vis = null;
    this.state.fogNear = k === 'fog' ? 10 : k === 'snow' ? 60 : k === 'rain' ? 150 : 600;
    this.state.fogFar = k === 'fog' ? 220 : k === 'snow' ? 700 : k === 'rain' ? 1200 : (vis ? Math.max(1500, vis * 0.25) : 3200);
    // meteorological visibility (m) → Koschmieder fog in lighting.js. Clear-day default 15 km 【估】 (运城 haze).
    // r6: ?vis= (m) overrides the clear-day value; the salt-lake strip's summer hero day is clearer (the reference stills keep
    // 中条山 dark teal and contrasty at 10–12 km → visibility ≳ 30 km 【估】)
    const Qv = Q, CLR = +(Qv.get('vis') || (Qv.get('sl') === '1' ? 30000 : 15000));
    this.state.vis = k === 'fog' ? 300 : k === 'snow' ? 1500 : k === 'rain' ? 4000 : (vis || CLR);
    // r7: aerosol optical depth at 550 nm (null = hero day). ?aod= overrides in any mode (tests). ci-gate-1: an ?aod= ≥ 10 is a
    // legacy GTAO prepass distance in metres (now ?aodist=, merge.js), not an aerosol depth — ignored here.
    const qa = Qv.get('aod') !== null && +Qv.get('aod') < 10 ? Qv.get('aod') : null; this.state.aod = qa !== null ? +qa : (this.mode === 'auto' && !FROZEN && this.aq && this.aq.aerosol_optical_depth != null ? this.aq.aerosol_optical_depth : null);
    // r9: ?oc= overrides the overcast fraction in any mode (the ?wx=haze preset: diffuse grey day under manual 晴)
    const qoc = Qv.get('oc'); if (qoc !== null) this.state.overcast = +qoc;
    this.pts.visible = k === 'rain' || k === 'snow';
    const wantMap = !FROZEN ? (k === 'snow' ? this.snowMap : k === 'rain' ? this.rainMap : null) : null;
    if (this.mat.map !== wantMap) { this.mat.map = wantMap; this.mat.alphaTest = wantMap ? 0.05 : 0; this.mat.needsUpdate = true; }
    this.mat.size = k === 'snow' ? (wantMap ? 0.34 : 0.12) : (wantMap ? 0.24 : 0.05);
    this.mat.opacity = k === 'snow' ? 0.9 : (wantMap ? 0.75 : 0.55);
    this.fall = k === 'snow' ? 1.2 : 14; this.k = k;
  }
  // weather-fix-1: live reading → target {oc, lv, aod, rain}; values 【估】, tuned so 晴 ≈ the old auto day and 霾 ≈ ?wx=haze
  // (oc .35, aod .7, vis 14 km → here ≤ 8 km because it only triggers on a reported haze)
  applyLive(L) {
    const cond = classify(L, this.aq), cc = cl((L.cloud_cover ?? 20) / 100, 0, 1), v = L.visibility ?? null;
    const aodL = this.aq?.aerosol_optical_depth ?? null, CLR = +(Q.get('vis') || (Q.get('sl') === '1' ? 30000 : 15000));
    // research/nature-refs ENV.md: haze is driven by the aerosol optical depth — haze extinction ≈ AOD ÷ 1.2 km (scale height)
    // → Koschmieder visibility 3.912 · 1200 / AOD m (运城/汾渭 summer AOD ≈ .32 → 14.7 km; hazy .5–.8 → 9.4–5.9 km). Same fog
    // (state.vis → scene.fog density) and sky (state.aod → turbidity / milky veil) uniforms as before, no new haze layer.
    // Fallback without CAMS: the reported visibility, and for 霾 an AOD back-derived from it.
    const AODV = 3.912 * 1200, visA = aodL != null && aodL > 0.02 ? AODV / aodL : null;
    let oc, vis, aod = aodL, rain = 0;
    if (cond === 'clear') { oc = Math.min(cc * 0.8, 0.5); vis = cl(Math.min(v ?? CLR, visA ?? Infinity), 8000, CLR); }
    else if (cond === 'haze') { oc = cl(cc * 0.8, 0.35, 0.6); vis = cl(Math.min(v ?? Infinity, visA ?? Infinity), 2000, 8000); if (!isFinite(vis)) vis = 6000;
      if (aod == null) aod = cl(AODV / vis, 0.6, 2.5); }
    else if (cond === 'overcast') { oc = 0.75 + 0.15 * cl((cc - 0.8) / 0.2, 0, 1); vis = cl(v ?? 12000, 4000, Math.min(15000, CLR)); }
    else if (cond === 'rain') { oc = 0.9; vis = cl(v ?? 4000, 1500, 4000); rain = 1; }
    else if (cond === 'snow') { oc = 0.9; vis = cl(v ?? 1500, 800, 2500); rain = 2; }
    else { oc = 0.7; vis = cl(v ?? 400, 200, 1000); }   // fog
    const qa = Q.get('aod') !== null && +Q.get('aod') < 10 ? +Q.get('aod') : null; if (qa !== null) aod = qa;
    const qoc = Q.get('oc'); if (qoc !== null) oc = +qoc;
    this.cond = cond;
    this.tgt = { oc, lv: Math.log10(vis), aod: aod ?? AOD0, aodNull: aod == null, rain };
    // first reading (or a pinned one) snaps; later readings ease
    if (!this.cur || PIN) this.cur = { ...this.tgt, rp: rain ? 1 : 0, rk: rain };
    this.k = { clear: 'clear', haze: 'clear', overcast: 'clear', rain: 'rain', snow: 'snow', fog: 'fog' }[cond];
    this.writeState();
  }
  writeState() {
    const c = this.cur, s = this.state, vis = Math.pow(10, c.lv);
    s.overcast = c.oc; s.vis = vis; s.aod = (this.tgt.aodNull && Math.abs(c.aod - AOD0) < 0.01) ? null : c.aod;
    s.fogNear = vis < 1000 ? 10 : vis < 2500 ? 60 : vis < 5000 ? 150 : 600; s.fogFar = Math.max(220, vis * 0.25);
    // precipitation particles fade with c.rp (0–1); the kind (rain / snow) switches only while faded out
    const rk = c.rk || 0; this.pts.visible = c.rp > 0.01 && rk > 0;
    const wantMap = !FROZEN ? (rk === 2 ? this.snowMap : rk === 1 ? this.rainMap : null) : null;
    if (this.mat.map !== wantMap) { this.mat.map = wantMap; this.mat.alphaTest = wantMap ? 0.05 : 0; this.mat.needsUpdate = true; }
    this.mat.size = rk === 2 ? (wantMap ? 0.34 : 0.12) : (wantMap ? 0.24 : 0.05);
    this.mat.opacity = (rk === 2 ? 0.9 : (wantMap ? 0.75 : 0.55)) * c.rp;
    this.fall = rk === 2 ? 1.2 : 14;
  }
  stepEase(dt) {   // exponential approach, τ 8 s, every frame (a 4 Hz step moved shade luma up to 2.7 % per step); the sky
    // calibration key (oc to .01) still re-meters only every ~.01 of overcast, async + coalesced in lighting.js
    if (!this.cur || !this.tgt || this.mode !== 'auto' || PIN) return;
    const h = Math.min(dt, 0.5);
    const a = 1 - Math.exp(-h / 8), c = this.cur, t = this.tgt, mv = (x, y, e) => (Math.abs(y - x) < e ? y : x + (y - x) * a);
    c.oc = mv(c.oc, t.oc, 0.004); c.lv = mv(c.lv, t.lv, 0.003); c.aod = mv(c.aod, t.aod, 0.005);
    // particles: fade out when the kind changes or the rain stops, then fade in the new kind
    if (t.rain && c.rk === t.rain) c.rp = Math.min(1, c.rp + h / 6); else { c.rp = Math.max(0, c.rp - h / 4); if (c.rp === 0) c.rk = t.rain; }
    this.writeState();
  }
  label() {
    const L = this.live; const t = L ? Math.round(L.temperature_2m) + '°C ' : '';
    if (this.mode !== 'auto') return { clear: '晴', rain: '雨', snow: '雪', fog: '雾' }[this.mode] + '（手动）';
    if (L && this.cond && this.live2()) { const w = WMO(L.weather_code); return '运城 ' + t + (this.cond === 'haze' && !/雾/.test(w) ? w + ' · 霾' : w); }
    return L ? '运城 ' + t + WMO(L.weather_code) : ((this.liveFailed || Date.now() - this.bornAt > 4000) ? '运城 晴（默认）' : '运城天气读取中');
  }
  update(dt, cam, pos) {
    this.stepEase(dt);
    if (!this.pts.visible) return;
    const p = this.p, t = performance.now() / 1000, snow = this.live2() ? this.cur?.rk === 2 : this.k === 'snow';
    for (let i = 0; i < this.N; i++) {
      let y = p[i * 3 + 1] - this.fall * dt;
      if (snow) p[i * 3] += Math.sin(t + i) * 0.3 * dt;
      if (y < -10) y += 30; p[i * 3 + 1] = y;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.position.set(pos.x, pos.y + 10, pos.z);
  }
}
