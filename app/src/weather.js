// 运城实时天气 (Open-Meteo, no key) + manual 晴/雨/雪/雾. Particles follow the camera.
import * as THREE from 'three';
import { setLiveWind } from './wind.js';   // cloud-1: live wind → clouds, cloud shadows, tree sway
const LAT = 35.0153, LON = 110.9910;
const WMO = (c) => c === 0 ? '晴' : c <= 2 ? '少云' : c === 3 ? '阴' : c <= 48 ? '雾' : c <= 57 ? '毛毛雨' : c <= 67 ? '雨' : c <= 77 ? '雪' : c <= 82 ? '阵雨' : c <= 86 ? '阵雪' : '雷雨';
export class Weather {
  constructor(scene, low) {
    this.mode = 'auto'; this.live = null; this.state = { overcast: 0, fogNear: 600, fogFar: 3200, vis: 15000 };
    const N = low ? 2500 : 7000; this.N = N;
    const g = new THREE.BufferGeometry(); this.p = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) this.p[i] = (Math.random() - 0.5) * 60;
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.mat = new THREE.PointsMaterial({ color: 0xdfe8f0, size: 0.08, transparent: true, opacity: 0.7, depthWrite: false });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.visible = false; scene.add(this.pts);
    this.fetchLive(); setInterval(() => this.fetchLive(), 15 * 60e3);
  }
  async fetchLive() {
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,cloud_cover,visibility,precipitation,snowfall,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timezone=Asia%2FShanghai`;
      const j = await (await fetch(u, { signal: AbortSignal.timeout?.(8000) })).json();   // city-11: never hang on a dead network this.live = j.current; if (this.mode === 'auto') this.apply();
      setLiveWind(j.current?.wind_speed_10m, j.current?.wind_direction_10m);   // cloud-1 (m/s, FROM bearing; ignored for review cameras)
    } catch (e) { this.live = null; }
    // r7: live aerosol optical depth (Open-Meteo air-quality API, CAMS, no key) → sky turbidity / milkiness in lighting.js.
    // Only in auto (real-time) mode; manual 晴 and the review shots keep the hero day (causeway target).
    try {
      const a = await (await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&current=aerosol_optical_depth,dust&timezone=Asia%2FShanghai`, { signal: AbortSignal.timeout?.(8000) })).json();
      this.aq = a.current || null; if (this.mode === 'auto') this.apply();
    } catch (e) { this.aq = null; }
  }
  setMode(m) { this.mode = m; this.apply(); }
  kind() {
    if (this.mode !== 'auto') return this.mode;
    const c = this.live?.weather_code ?? 0;
    if (c >= 71 && c <= 77 || c === 85 || c === 86) return 'snow';
    if (c >= 51 && c <= 67 || c >= 80) return 'rain';
    if (c === 45 || c === 48) return 'fog';
    return 'clear';
  }
  apply() {
    const k = this.kind(), cc = (this.mode === 'auto' ? (this.live?.cloud_cover ?? 20) : { clear: 10, rain: 95, snow: 90, fog: 70 }[k]) / 100;
    this.state.overcast = Math.max(cc * 0.8, k === 'clear' ? 0 : 0.7);
    const vis = this.mode === 'auto' && this.live?.visibility ? Math.min(this.live.visibility, 20000) : null;
    this.state.fogNear = k === 'fog' ? 10 : k === 'snow' ? 60 : k === 'rain' ? 150 : 600;
    this.state.fogFar = k === 'fog' ? 220 : k === 'snow' ? 700 : k === 'rain' ? 1200 : (vis ? Math.max(1500, vis * 0.25) : 3200);
    // meteorological visibility (m) → Koschmieder fog in lighting.js. Clear-day default 15 km 【估】 (运城 haze).
    // r6: ?vis= (m) overrides the clear-day value; the salt-lake strip's summer hero day is clearer (the reference stills keep
    // 中条山 dark teal and contrasty at 10–12 km → visibility ≳ 30 km 【估】)
    const Qv = new URLSearchParams(location.search), CLR = +(Qv.get('vis') || (Qv.get('sl') === '1' ? 30000 : 15000));
    this.state.vis = k === 'fog' ? 300 : k === 'snow' ? 1500 : k === 'rain' ? 4000 : (vis || CLR);
    // r7: aerosol optical depth at 550 nm (null = hero day). ?aod= overrides in any mode (tests). ci-gate-1: an ?aod= ≥ 10 is a
    // legacy GTAO prepass distance in metres (now ?aodist=, merge.js), not an aerosol depth — ignored here.
    const qa = Qv.get('aod') !== null && +Qv.get('aod') < 10 ? Qv.get('aod') : null; this.state.aod = qa !== null ? +qa : (this.mode === 'auto' && this.aq && this.aq.aerosol_optical_depth != null ? this.aq.aerosol_optical_depth : null);
    // r9: ?oc= overrides the overcast fraction in any mode (the ?wx=haze preset: diffuse grey day under manual 晴)
    const qoc = Qv.get('oc'); if (qoc !== null) this.state.overcast = +qoc;
    this.pts.visible = k === 'rain' || k === 'snow';
    this.mat.size = k === 'snow' ? 0.12 : 0.05; this.mat.opacity = k === 'snow' ? 0.9 : 0.55;
    this.fall = k === 'snow' ? 1.2 : 14; this.k = k;
  }
  label() {
    const L = this.live; const t = L ? Math.round(L.temperature_2m) + '°C ' : '';
    if (this.mode !== 'auto') return { clear: '晴', rain: '雨', snow: '雪', fog: '雾' }[this.mode] + '（手动）';
    return L ? '运城 ' + t + WMO(L.weather_code) : '运城天气读取中';
  }
  update(dt, cam, pos) {
    if (!this.pts.visible) return;
    const p = this.p, t = performance.now() / 1000;
    for (let i = 0; i < this.N; i++) {
      let y = p[i * 3 + 1] - this.fall * dt;
      if (this.k === 'snow') p[i * 3] += Math.sin(t + i) * 0.3 * dt;
      if (y < -10) y += 30; p[i * 3 + 1] = y;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.position.set(pos.x, pos.y + 10, pos.z);
  }
}
