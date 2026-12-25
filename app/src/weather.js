// 运城实时天气 (Open-Meteo, no key) + manual 晴/雨/雷雨/雪/雾.
// Integrated MIT AllWeatherJS v0.2.1 (instanced slanting rain/splashes/snow with roof shelter,
// world-space branching lightning, and gesture-unlocked stereo weather sound; ?awx=0 falls back to legacy Points).
import * as THREE from 'three';
import { setLiveWind, FROZEN, WIND } from './wind.js';   // cloud-1: live wind → clouds, cloud shadows, tree sway, precip drift
import { createPrecipitation } from './third_party/allweatherjs/precipitation.js';
import { createLightning } from './third_party/allweatherjs/lightning.js';
import { strokeAt, leaderTime } from './third_party/allweatherjs/weather/lightning.js';
import { createWeatherSound } from './third_party/allweatherjs/sound.js';
import soundDspUrl from './third_party/allweatherjs/sound-dsp.js?url';
import { updateWetness } from './modules/wetness.js';

const LAT = 35.0153, LON = 110.9910;
const WMO = (c) => c === 0 ? '晴' : c <= 2 ? '少云' : c === 3 ? '阴' : c <= 48 ? '雾' : c <= 57 ? '毛毛雨' : c <= 67 ? '雨' : c <= 77 ? '雪' : c <= 82 ? '阵雨' : c <= 86 ? '阵雪' : '雷雨';
const Q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
export const LWX = Q.get('lwx') !== '0';   // weather-fix-1: live weather is the default off review cameras
export const AWX_ON = Q.get('awx') !== '0';
export const SOUND_ON = AWX_ON && Q.get('sound') !== '0';
const FORCE_STRIKE = Q.get('strike') === '1';

// pinned test readings (Open-Meteo "current" shape) 【估: typical 运城 values for each condition】
const PINS = {
  clear: [0, 5, 30000, 0.2],
  cloudy: [2, 50, 24000, 0.3],
  overcast: [3, 95, 15000, 0.35],
  haze: [0, 30, 5000, 0.9],
  fog: [45, 100, 600, 0.5],
  rain: [61, 100, 6000, 0.3],
  storm: [95, 100, 3200, 0.35],
  snow: [71, 100, 2500, 0.2],
};
const PIN = (() => {
  const v = Q.get('lwxcode'); if (v === null || v === '') return null;
  const p = PINS[v] || (isFinite(+v) ? [+v, +v === 3 ? 95 : +v >= 45 ? 100 : +v === 0 ? 5 : 50, +v >= 45 && +v <= 48 ? 600 : 20000, 0.3] : null);
  if (!p) return null;
  const n = (k, d) => (Q.get(k) !== null ? +Q.get(k) : d);
  return {
    live: {
      temperature_2m: 10,
      weather_code: p[0],
      cloud_cover: n('lwxcc', p[1]),
      visibility: n('lwxvis', p[2]),
      precipitation: [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(p[0]) ? 1.2 : 0,
      snowfall: p[0] >= 71 && p[0] <= 77 ? 0.5 : 0,
    },
    aq: { aerosol_optical_depth: n('lwxaod', p[3]) },
  };
})();
const AOD0 = 0.25;   // hero-day aerosol depth (lighting.js: aod null ≡ 0.25)
const cl = THREE.MathUtils.clamp;
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();

// live reading → condition. Order matters: precipitation type first, then visibility, then cloud.
export function classify(L, aq) {
  const c = L?.weather_code ?? 0, cc = L?.cloud_cover ?? 20, vis = L?.visibility ?? null, pr = L?.precipitation ?? 0, aod = aq?.aerosol_optical_depth ?? null;
  if (c >= 71 && c <= 77 || c === 85 || c === 86 || (L?.snowfall ?? 0) > 0.05) return 'snow';
  if (c >= 95) return 'storm';
  if (c >= 51 && c <= 67 || c >= 80 && c <= 82 || pr >= 0.2) return 'rain';
  if (c === 45 || c === 48 || (vis !== null && vis < 1000)) return 'fog';
  if ((vis !== null && vis < 8000) || (aod !== null && aod >= 0.6)) return 'haze';
  if (c === 3 || cc >= 80) return 'overcast';
  return 'clear';   // 晴 / 少云 (cloud 0–79 %)
}

const KIND_ZH = { clear: '晴', haze: '霾', overcast: '阴', rain: '雨', storm: '雷雨', snow: '雪', fog: '雾' };

export class Weather {
  constructor(scene, low, opts = {}) {
    this.mode = 'auto'; this.live = null; this.liveAt = 0; this.bornAt = Date.now(); this.liveFailed = false;
    this.state = { overcast: 0, fogNear: 600, fogFar: 3200, vis: 15000 };
    this.useLive = !!PIN || (LWX && !FROZEN);   // live readings drive the auto mode
    this.cur = null; this.tgt = null;   // eased {oc, lv (log10 vis), aod, rain} while live
    this._groundAt = typeof opts.groundAt === 'function' ? (x, z) => {
      const y = opts.groundAt(x, z); return Number.isFinite(y) ? y : 0;
    } : () => 0;
    this._roofAt = typeof opts.roofAt === 'function' ? (x, z) => {
      const y = opts.roofAt(x, z); return (y !== null && y !== undefined && Number.isFinite(y)) ? y : null;
    } : undefined;

    // Legacy particle buffer kept strictly for ?awx=0 fallback
    const N = low ? 2500 : 7000; this.N = N;
    const g = new THREE.BufferGeometry(); this.p = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) this.p[i] = (Math.random() - 0.5) * 60;
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.mat = new THREE.PointsMaterial({ color: 0xdfe8f0, size: 0.08, transparent: true, opacity: 0.7, depthWrite: false });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.visible = false; scene.add(this.pts);
    this.rainMap = null; this.snowMap = null;
    if (!AWX_ON && typeof document !== 'undefined' && Q.get('yctex') !== '0') {
      const tl = new THREE.TextureLoader();
      tl.load((import.meta.env?.BASE_URL || './') + 'tex/city/yuncheng_weather_vfx_alpha_1024_v1.webp', (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const rainT = tex.clone(); rainT.repeat.set(0.5, 0.5); rainT.offset.set(0.5, 0.5); rainT.needsUpdate = true;
        const snowT = tex.clone(); snowT.repeat.set(0.5, 0.5); snowT.offset.set(0.5, 0.0); snowT.needsUpdate = true;
        this.rainMap = rainT; this.snowMap = snowT;
        this.apply();
      });
    }

    // AllWeatherJS modular precipitation + lightning + sound
    this.awxPrecip = null;
    this.awxLightning = null;
    this._awxTime = 0;
    this._precipActive = false;
    this._forceStrike = false;
    this._lightningCount = 0;
    this._strike = null;
    this._nextStrikeAt = FORCE_STRIKE ? 0.0 : 1.4;
    this._strikeOut = { age: 2.4, leader: 0, returnStroke: 0, impact: 0, afterglow: 0, bolt: 0, charge: 0 };
    this._sound = null;
    this._soundCtx = null;
    this._soundReady = false;
    this._soundState = { rain: 0, wind: 0, storm: 0, snow: 0, shelter: 0, windPan: 0, gust: 0 };

    if (AWX_ON) {
      try {
        this.awxPrecip = createPrecipitation({
          scene,
          quality: low ? 'low' : 'medium',
          seed: 104,
          groundAt: this._groundAt,
          roofAt: this._roofAt,
          rainDensity: low ? 1.1 : 1.35,
          snowDensity: low ? 1.1 : 1.35,
        });
        this.awxLightning = createLightning({ scene, seed: 41, groundAt: this._groundAt });
      } catch (e) {
        console.warn('AllWeatherJS init failed, using legacy points:', e);
        this.awxPrecip = null;
        this.awxLightning = null;
      }
      if (SOUND_ON && typeof window !== 'undefined') this._armAudio();
    }

    if (PIN) { this.live = PIN.live; this.aq = PIN.aq; this.liveAt = Date.now(); }
    else { this.fetchLive(); setInterval(() => this.fetchLive(), 15 * 60e3); }
    if (typeof window !== 'undefined') {
      window.__yhWx = this;
      window.__yhAwx = {
        enabled: AWX_ON && !!this.awxPrecip,
        mode: this.mode,
        rain: 0,
        snow: 0,
        storm: false,
        precipStats: null,
        lightningVisible: false,
        lightningCount: 0,
        soundReady: false,
      };
    }
  }

  _armAudio() {
    const startAudio = async () => {
      if (this._soundCtx || this._sound) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || typeof AudioWorkletNode === 'undefined') return;
      try {
        const ctx = new AC();
        if (ctx.state === 'suspended') await ctx.resume();
        const snd = createWeatherSound(ctx, { seed: 7, volume: 0.42, workletURL: soundDspUrl });
        await snd.play({ ...this._soundState, season: this.k === 'snow' ? 'winter' : 'summer' });
        this._soundCtx = ctx;
        this._sound = snd;
        this._soundReady = true;
      } catch {
        // Headless or blocked autoplay — silently ignore
      }
    };
    window.addEventListener('pointerdown', startAudio, { once: true, passive: true });
    window.addEventListener('keydown', startAudio, { once: true, passive: true });
  }

  async fetchLive() {
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,cloud_cover,visibility,precipitation,snowfall,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timezone=Asia%2FShanghai`;
      const j = await (await fetch(u, { signal: AbortSignal.timeout?.(4000) })).json();
      if (j && j.current && j.current.weather_code != null) {
        this.live = j.current; this.liveAt = Date.now(); this.liveFailed = false; if (this.mode === 'auto') this.apply();
      }
      setLiveWind(j.current?.wind_speed_10m, j.current?.wind_direction_10m);
    } catch { if (!this.live) this.liveFailed = true; if (Date.now() - this.liveAt > 3 * 3600e3) this.live = null; }
    try {
      const a = await (await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&current=aerosol_optical_depth,dust&timezone=Asia%2FShanghai`, { signal: AbortSignal.timeout?.(4000) })).json();
      this.aq = a.current || null; if (this.mode === 'auto') this.apply();
    } catch { this.aq = null; }
  }

  setMode(m) {
    this.mode = m;
    this._nextStrikeAt = FORCE_STRIKE || this._forceStrike ? this._awxTime : this._awxTime + 0.6;
    if (m !== 'storm') this._strike = null;
    this.apply();
  }

  forceStrike(on) {
    this._forceStrike = !!on;
    if (on) {
      this._strike = null;
      this._nextStrikeAt = this._awxTime;
    }
  }

  live2() { return this.useLive && (this.mode === 'auto' || PIN) && this.live ? this.live : null; }

  kind() {
    const L = this.live2();
    if (L) return { clear: 'clear', haze: 'clear', overcast: 'clear', rain: 'rain', storm: 'storm', snow: 'snow', fog: 'fog' }[classify(L, this.aq)];
    if (this.mode !== 'auto') return this.mode;
    return 'clear';
  }

  apply() {
    const L = this.live2(); if (L) return this.applyLive(L);
    this.cur = this.tgt = null; this.cond = null;
    const k = this.kind();
    const cc = (this.mode === 'auto' ? 20 : { clear: 10, rain: 95, storm: 98, snow: 90, fog: 70 }[k]) / 100;
    this.state.overcast = Math.max(cc * 0.8, k === 'clear' ? 0 : (k === 'storm' ? 0.94 : 0.7));
    this.state.fogNear = k === 'fog' ? 10 : k === 'snow' ? 60 : k === 'storm' ? 120 : k === 'rain' ? 150 : 600;
    this.state.fogFar = k === 'fog' ? 220 : k === 'snow' ? 700 : k === 'storm' ? 920 : k === 'rain' ? 1200 : 3200;
    const Qv = Q, CLR = +(Qv.get('vis') || (Qv.get('sl') !== '0' ? 30000 : 15000));
    this.state.vis = k === 'fog' ? 300 : k === 'snow' ? 1500 : k === 'storm' ? 3200 : k === 'rain' ? 4000 : CLR;
    const qa = Qv.get('aod') !== null && +Qv.get('aod') < 10 ? Qv.get('aod') : null;
    this.state.aod = qa !== null ? +qa : (this.mode === 'auto' && !FROZEN && this.aq && this.aq.aerosol_optical_depth != null ? this.aq.aerosol_optical_depth : null);
    const qoc = Qv.get('oc'); if (qoc !== null) this.state.overcast = +qoc;
    this.k = k;

    if (this.awxPrecip) {
      this.pts.visible = false;
      return;
    }

    this.pts.visible = k === 'rain' || k === 'storm' || k === 'snow';
    const wantMap = k === 'snow' ? this.snowMap : (k === 'rain' || k === 'storm') ? this.rainMap : null;
    if (this.mat.map !== wantMap) { this.mat.map = wantMap; this.mat.alphaTest = wantMap ? 0.05 : 0; this.mat.needsUpdate = true; }
    this.mat.size = k === 'snow' ? (wantMap ? 0.34 : 0.12) : (wantMap ? 0.24 : 0.05);
    this.mat.opacity = k === 'snow' ? 0.9 : (wantMap ? 0.75 : 0.55);
    this.fall = k === 'snow' ? 1.2 : k === 'storm' ? 18 : 14;
  }

  applyLive(L) {
    const cond = classify(L, this.aq), cc = cl((L.cloud_cover ?? 20) / 100, 0, 1), v = L.visibility ?? null;
    const aodL = this.aq?.aerosol_optical_depth ?? null, CLR = +(Q.get('vis') || (Q.get('sl') !== '0' ? 30000 : 15000));
    const AODV = 3.912 * 1200, visA = aodL != null && aodL > 0.02 ? AODV / aodL : null;
    let oc, vis, aod = aodL, rain = 0;
    if (cond === 'clear') { oc = Math.min(cc * 0.8, 0.5); vis = cl(Math.min(v ?? CLR, visA ?? Infinity), 8000, CLR); }
    else if (cond === 'haze') {
      oc = cl(cc * 0.8, 0.35, 0.6); vis = cl(Math.min(v ?? Infinity, visA ?? Infinity), 2000, 8000);
      if (!isFinite(vis)) vis = 6000;
      if (aod == null) aod = cl(AODV / vis, 0.6, 2.5);
    } else if (cond === 'overcast') { oc = 0.75 + 0.15 * cl((cc - 0.8) / 0.2, 0, 1); vis = cl(v ?? 12000, 4000, Math.min(15000, CLR)); }
    else if (cond === 'storm') { oc = 0.94; vis = cl(v ?? 3200, 1200, 3500); rain = 1; }
    else if (cond === 'rain') { oc = 0.9; vis = cl(v ?? 4000, 1500, 4000); rain = 1; }
    else if (cond === 'snow') { oc = 0.9; vis = cl(v ?? 1500, 800, 2500); rain = 2; }
    else { oc = 0.7; vis = cl(v ?? 400, 200, 1000); }
    const qa = Q.get('aod') !== null && +Q.get('aod') < 10 ? +Q.get('aod') : null; if (qa !== null) aod = qa;
    const qoc = Q.get('oc'); if (qoc !== null) oc = +qoc;
    this.cond = cond;
    this.tgt = { oc, lv: Math.log10(vis), aod: aod ?? AOD0, aodNull: aod == null, rain };
    if (!this.cur || PIN) this.cur = { ...this.tgt, rp: rain ? 1 : 0, rk: rain };
    this.k = { clear: 'clear', haze: 'clear', overcast: 'clear', rain: 'rain', storm: 'storm', snow: 'snow', fog: 'fog' }[cond];
    this.writeState();
  }

  writeState() {
    const c = this.cur, s = this.state, vis = Math.pow(10, c.lv);
    s.overcast = c.oc; s.vis = vis; s.aod = (this.tgt.aodNull && Math.abs(c.aod - AOD0) < 0.01) ? null : c.aod;
    s.fogNear = vis < 1000 ? 10 : vis < 2500 ? 60 : vis < 5000 ? 150 : 600; s.fogFar = Math.max(220, vis * 0.25);
    if (this.awxPrecip) { this.pts.visible = false; return; }
    const rk = c.rk || 0; this.pts.visible = c.rp > 0.01 && rk > 0;
    const wantMap = rk === 2 ? this.snowMap : rk === 1 ? this.rainMap : null;
    if (this.mat.map !== wantMap) { this.mat.map = wantMap; this.mat.alphaTest = wantMap ? 0.05 : 0; this.mat.needsUpdate = true; }
    this.mat.size = rk === 2 ? (wantMap ? 0.34 : 0.12) : (wantMap ? 0.24 : 0.05);
    this.mat.opacity = (rk === 2 ? 0.9 : (wantMap ? 0.75 : 0.55)) * c.rp;
    this.fall = rk === 2 ? 1.2 : 14;
  }

  stepEase(dt) {
    if (!this.cur || !this.tgt || this.mode !== 'auto' || PIN) return;
    const h = Math.min(dt, 0.5);
    const a = 1 - Math.exp(-h / 8), c = this.cur, t = this.tgt, mv = (x, y, e) => (Math.abs(y - x) < e ? y : x + (y - x) * a);
    c.oc = mv(c.oc, t.oc, 0.004); c.lv = mv(c.lv, t.lv, 0.003); c.aod = mv(c.aod, t.aod, 0.005);
    if (t.rain && c.rk === t.rain) c.rp = Math.min(1, c.rp + h / 6); else { c.rp = Math.max(0, c.rp - h / 4); if (c.rp === 0) c.rk = t.rain; }
    this.writeState();
  }

  label() {
    const L = this.live; const t = L ? Math.round(L.temperature_2m) + '°C ' : '';
    if (this.mode !== 'auto') return (KIND_ZH[this.mode] || this.mode) + '（手动）';
    if (L && this.cond && this.live2()) { const w = WMO(L.weather_code); return '运城 ' + t + (this.cond === 'haze' && !/雾/.test(w) ? w + ' · 霾' : w); }
    return L ? '运城 ' + t + WMO(L.weather_code) : ((this.liveFailed || Date.now() - this.bornAt > 4000) ? '运城 晴（默认）' : '运城天气读取中');
  }

  _updateLightning(stepDt, cam, isStorm) {
    if (!this.awxLightning) return;
    if (!isStorm) {
      this._strike = null;
      this.awxLightning.update(cam, { strike: null });
      return;
    }
    const detStrike = FORCE_STRIKE || this._forceStrike;
    if (!this._strike && this._awxTime >= this._nextStrikeAt) {
      this._lightningCount++;
      const id = this._lightningCount;
      _camFwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
      _camFwd.y = 0;
      if (_camFwd.lengthSq() < 1e-4) _camFwd.set(0, 0, -1);
      _camFwd.normalize();
      _camRight.set(-_camFwd.z, 0, _camFwd.x);
      const dist = detStrike ? 210 : (190 + ((id * 73) % 140));
      const lat = detStrike ? (((id % 2) * 2 - 1) * 18) : (Math.sin(id * 2.17) * 85);
      const sx = cam.position.x + _camFwd.x * dist + _camRight.x * lat;
      const sz = cam.position.z + _camFwd.z * dist + _camRight.z * lat;
      const gy = this._groundAt(sx, sz);
      this._strike = {
        id,
        start: this._awxTime - (detStrike ? 0.025 : 0),
        duration: detStrike ? 0.72 : 1.35,
        source: { x: sx, y: gy + 340, z: sz },
        cloudX: sx + _camRight.x * 28,
        cloudZ: sz + _camRight.z * 28,
        strength: detStrike ? 1.0 : (0.75 + 0.25 * ((id * 37) % 10) / 10),
      };
      this._sound?.lightning(
        { x: sx, y: gy + 90, z: sz, strength: this._strike.strength },
        cam.position,
        _camRight
      );
      this._nextStrikeAt = this._awxTime + (detStrike ? 1.65 : (4.8 + ((id * 29) % 40) * 0.1));
    }

    if (this._strike) {
      const age = detStrike ? 0.024 : (this._awxTime - this._strike.start - leaderTime);
      strokeAt(age, this._strike.strength, this._strike.id, this._strikeOut);
      if (this._awxTime - this._strike.start > this._strike.duration || this._strikeOut.bolt <= 0.0001) {
        if (!detStrike) {
          this._strike = null;
          this.awxLightning.update(cam, { strike: null });
          return;
        }
        this._strike.start = this._awxTime - 0.025;
      }
      this.awxLightning.update(cam, {
        strike: {
          id: this._strike.id,
          source: this._strike.source,
          cloudX: this._strike.cloudX,
          cloudZ: this._strike.cloudZ,
          ...this._strikeOut,
        },
      });
    } else {
      this.awxLightning.update(cam, { strike: null });
    }
  }

  update(dt, cam, pos) {
    this.stepEase(dt);
    const L = this.live2();
    const rk = L ? (this.cur?.rk || 0) : 0;
    const isSnow = L ? rk === 2 : this.k === 'snow';
    const isRain = L ? rk === 1 : (this.k === 'rain' || this.k === 'storm');
    const isStorm = this.mode === 'storm' || Q.get('storm') === '1' || FORCE_STRIKE || !!(L && L.weather_code >= 95);

    if (this.awxPrecip) {
      const stepDt = cl(dt || 0.016, 0.004, 0.08);
      this._awxTime += stepDt;
      const u = WIND.uWind.value;
      const baseWind = isStorm ? Math.max(u.z, 7.5) : isRain ? Math.max(u.z, 4.5) : u.z;
      const wx = u.x * baseWind, wz = u.y * baseWind;
      const windNorm = cl(baseWind / 8, 0.12, 1.6);
      const rainAmt = isStorm ? 1.0 : isRain ? (L ? (this.cur?.rp ?? 1) * 0.85 : 0.82) : 0;
      const snowAmt = isSnow ? (L ? (this.cur?.rp ?? 1) * 0.9 : 0.88) : 0;
      const charge = this._strike ? (this._strikeOut.bolt * 0.65) : 0;
      const isZeroPrecip = rainAmt <= 0 && snowAmt <= 0;
      let precipStats = { rain: 0, snow: 0, splashes: 0, rings: 0, intercepted: 0 };
      if (!isZeroPrecip || this._precipActive) {
        precipStats = this.awxPrecip.update(cam, {
          time: this._awxTime,
          rain: rainAmt,
          snow: snowAmt,
          wetness: Math.max(rainAmt, this.k === 'fog' ? 0.25 : 0),
          windX: wx,
          windZ: wz,
          wind: windNorm,
          season: snowAmt > 0 ? 'winter' : 'summer',
          daylight: 1 - (typeof window !== 'undefined' ? (window.__yhNight || 0) : 0),
          charge,
        }, stepDt);
        this._precipActive = !isZeroPrecip;
      }

      this._updateLightning(stepDt, cam, isStorm);

      const roofY = this._roofAt ? this._roofAt(pos.x, pos.z) : null;
      const shelter = roofY !== null && roofY > pos.y + 1.5 ? 1 : 0;
      this._soundState = {
        rain: rainAmt,
        wind: (rainAmt || snowAmt || isStorm) ? cl(baseWind / 12, 0.1, 1) : 0,
        storm: isStorm ? 0.85 : 0,
        snow: snowAmt,
        shelter,
        windPan: cl(u.x, -1, 1),
        gust: isStorm ? 0.45 : 0.15,
      };
      if (this._sound) {
        this._sound.update({
          ...this._soundState,
          season: snowAmt > 0 ? 'winter' : 'summer',
        });
      }

      if (typeof window !== 'undefined') {
        window.__yhAwx = {
          enabled: true,
          mode: this.mode,
          rain: rainAmt,
          snow: snowAmt,
          storm: isStorm,
          precipStats: {
            rain: precipStats.rain,
            snow: precipStats.snow,
            splashes: precipStats.splashes,
            rings: precipStats.rings,
            intercepted: precipStats.intercepted,
          },
          lightningVisible: !!this.awxLightning?.visible,
          lightningCount: this._lightningCount,
          soundReady: this._soundReady,
        };
      }
      updateWetness(dt, { rain: rainAmt, storm: isStorm, fog: this.k === 'fog', snow: isSnow, frozen: FROZEN });
      return;
    }

    const legacyRain = isStorm ? 1.0 : isRain ? 0.82 : 0;
    updateWetness(dt, { rain: legacyRain, storm: isStorm, fog: this.k === 'fog', snow: isSnow, frozen: FROZEN });
    if (!this.pts.visible) return;
    const p = this.p, t = performance.now() / 1000;
    for (let i = 0; i < this.N; i++) {
      let y = p[i * 3 + 1] - this.fall * dt;
      if (isSnow) p[i * 3] += Math.sin(t + i) * 0.3 * dt;
      if (y < -10) y += 30; p[i * 3 + 1] = y;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.position.set(pos.x, pos.y + 10, pos.z);
  }
}
