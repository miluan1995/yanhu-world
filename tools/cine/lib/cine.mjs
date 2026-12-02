// cine.mjs: shared helpers for tools/cine (render.mjs, qa/seek_check.mjs).
// Parts adapted from scenario-labs/skills (MIT, © 2026 Scenario Inc.): parseArgs, the H.264 level table and x264Args
// (scenario-kinetic-music-video/scripts/render_lib.mjs), and the capture traps from scenario-kinetic-film
// (scripts/browser.mjs, references/render.md): window-chrome offset, clip.scale = device scale, compositor flag.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const CINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = path.resolve(CINE, '..', '..');
export const SENSOR_H169 = 20.25; // mm, 36 mm wide full-frame sensor cropped to 16:9

// --key value, --key=value and bare --flag (true)   [render_lib.mjs, MIT]
export function parseArgs(argv) {
  return Object.fromEntries(argv.join(' ').split('--').filter(Boolean).map((s) => {
    const [k, ...v] = s.trim().split(' ');
    const eq = k.indexOf('=');
    return eq > 0 ? [k.slice(0, eq), k.slice(eq + 1) || true] : [k, v.join(' ') || true];
  }));
}

// ---------- shots ----------
export function loadShots(file = path.join(CINE, 'shots.json')) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
export function findShot(doc, id) {
  const s = doc.shots.find((x) => x.id === id);
  if (!s) throw new Error(`shot "${id}" not in shots.json (have: ${doc.shots.map((x) => x.id).join(', ')})`);
  return s;
}
export const vfovDeg = (f) => 2 * Math.atan(SENSOR_H169 / (2 * f)) * 180 / Math.PI;
const lerp = (a, b, u) => a + (b - a) * u;
const lerp3 = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
const cr = (p0, p1, p2, p3, u) => { const u2 = u * u, u3 = u2 * u;   // uniform Catmull-Rom
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3); };
const cr3 = (a, b, c, d, u) => b.map((_, i) => cr(a[i], b[i], c[i], d[i], u));

// Camera at sequence time t: a pure function of t (no state), so any frame can be rendered cold.
export function camAt(shot, t) {
  const c = shot.camera, P = shot.path;
  if (!P || !P.length) return { pos: c.pos, target: c.target, focal_mm: c.focal_mm };
  if (t <= P[0].t) return { pos: P[0].pos, target: P[0].target, focal_mm: P[0].focal_mm ?? c.focal_mm };
  const n = P.length - 1;
  if (t >= P[n].t) return { pos: P[n].pos, target: P[n].target, focal_mm: P[n].focal_mm ?? c.focal_mm };
  let i = 0; while (P[i + 1].t < t) i++;
  const a = P[i], b = P[i + 1], u = (t - a.t) / (b.t - a.t);
  const f = lerp(a.focal_mm ?? c.focal_mm, b.focal_mm ?? c.focal_mm, u);
  if (shot.interp === 'catmull') {
    const p0 = P[Math.max(0, i - 1)], p3 = P[Math.min(n, i + 2)];
    return { pos: cr3(p0.pos, a.pos, b.pos, p3.pos, u), target: cr3(p0.target, a.target, b.target, p3.target, u), focal_mm: f };
  }
  return { pos: lerp3(a.pos, b.pos, u), target: lerp3(a.target, b.target, u), focal_mm: f };
}
export function trackAt(doc, id, t) {
  const K = doc.tracks?.[id]?.keys; if (!K) return null;
  if (t <= K[0].t) return K[0]; if (t >= K.at(-1).t) return K.at(-1);
  let i = 0; while (K[i + 1].t < t) i++;
  const u = (t - K[i].t) / (K[i + 1].t - K[i].t);
  return { t, pos: lerp3(K[i].pos, K[i + 1].pos, u), heading_rad: lerp(K[i].heading_rad, K[i + 1].heading_rad, u) };
}

// Fallback for builds without renderAt: main.js reads ?cam=lx,ly,lz,tx,ty,tz,vfov in 钟楼-local metres
// (x ⟂ 盬街, z south along 盬街, y up). Inverse of main.js shotCam's w(): world → local.
let _zl = null;
export function zhonglou() {
  if (!_zl) _zl = JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'public', 'data', 'landmarks.json'), 'utf8')).find((l) => l.kind === 'zhonglou');
  return _zl;
}
export function worldToZl([X, Y, Z]) {
  const L = zhonglou(), c = Math.cos(L.rot), s = Math.sin(L.rot), dx = X - L.x, dz = Z - L.z;
  return [dx * c - dz * s, Y - L.y, dx * s + dz * c];
}
export function camParam(cam) {
  return [...worldToZl(cam.pos), ...worldToZl(cam.target)].map((v) => v.toFixed(2)).join(',') + ',' + vfovDeg(cam.focal_mm).toFixed(3);
}

// ---------- H.264   [render_lib.mjs, MIT] ----------
const mbs = (w, h) => Math.ceil(w / 16) * Math.ceil(h / 16);
const LEVELS = [['3', 40500, 1620, 8100, 10000], ['3.1', 108000, 3600, 18000, 14000], ['3.2', 216000, 5120, 20480, 20000],
  ['4', 245760, 8192, 32768, 20000], ['4.1', 245760, 8192, 32768, 50000], ['4.2', 522240, 8704, 34816, 50000],
  ['5', 589824, 22080, 110400, 135000], ['5.1', 983040, 36864, 184320, 240000], ['5.2', 2073600, 36864, 184320, 240000]];
const fits = ([, mbps, fs, dpb], w, h, fps) => { const n = mbs(w, h), side = Math.max(Math.ceil(w / 16), Math.ceil(h / 16));
  return n <= fs && side * side <= 8 * fs && n * fps <= mbps && 4 * n <= dpb; };
export const h264Level = (w, h, fps) => LEVELS.find((l) => fits(l, w, h, fps))?.[0] ?? null;
export const above1080p = (w, h) => mbs(w, h) > mbs(1920, 1080);
// Canvas JPEGs decode full range; scale=out_range=tv converts to the limited range players expect.
export function x264Args({ w, h, fps, crf = 18 }) {
  const head = ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf)];
  const tail = ['-vf', 'scale=out_range=tv', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', String(fps)];
  if (!above1080p(w, h)) return [...head, '-level', '4.2', ...tail];
  const lv = h264Level(w, h, fps); if (!lv) throw new Error(`${w}x${h}@${fps} exceeds H.264 level 5.2`);
  const br = LEVELS.find(([l]) => l === lv)[4];
  return [...head, '-level', lv, '-maxrate', `${br}k`, '-bufsize', `${br / 4}k`, '-threads', '4', ...tail];
}
export function ffmpegEncoder(file, { w, h, fps, crf, faststart = true }) {
  const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    ...x264Args({ w, h, fps, crf }), ...(faststart ? ['-movflags', '+faststart'] : []), file];
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((r) => ff.on('close', r));
  return {
    write: (buf) => new Promise((r) => (ff.stdin.write(buf) ? r() : ff.stdin.once('drain', r))),
    end: async () => { ff.stdin.end(); const code = await done; if (code !== 0) throw new Error(`ffmpeg exit ${code} for ${file}`); },
  };
}

// ---------- browser ----------
export function findPuppeteer() {
  // sandbox: the browsers live in /workspace/tools/headless/cache (shot.mjs's run.sh sets the same variable)
  if (!process.env.PUPPETEER_CACHE_DIR && fs.existsSync('/workspace/tools/headless/cache')) process.env.PUPPETEER_CACHE_DIR = '/workspace/tools/headless/cache';
  const bases = [process.env.PUPPETEER_DIR, CINE, '/workspace/tools/headless'].filter(Boolean);
  for (const b of bases) { try { return createRequire(path.join(b, 'package.json'))('puppeteer'); } catch {} }
  throw new Error('puppeteer not found: run `npm i` in tools/cine (or set PUPPETEER_DIR)');
}
// Linux sandbox (no GPU): SwiftShader through ANGLE. Windows RTX 2070S: ANGLE on D3D11 (article §9), new headless.
export function chromeArgs(angle) {
  const a = ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-gpu', '--use-gl=angle', `--use-angle=${angle}`,
    '--run-all-compositor-stages-before-draw', '--disable-checker-imaging', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--hide-scrollbars', '--mute-audio'];
  if (angle === 'swiftshader') a.push('--enable-unsafe-swiftshader');
  return a;
}
export async function launch({ angle, headless } = {}) {
  const pp = findPuppeteer();
  angle = angle || (process.platform === 'win32' ? 'd3d11' : process.platform === 'darwin' ? 'metal' : 'swiftshader');
  headless = headless || (process.platform === 'linux' ? 'shell' : 'new');
  const b = await pp.launch({ headless: headless === 'new' ? true : headless, protocolTimeout: 1800000, args: chromeArgs(angle),
    defaultViewport: null });
  return { browser: b, angle, headless };
}

// Open a page whose CSS viewport is exactly w x h. Headless Chrome can keep ~90 px of window chrome (kinetic-film
// render.md); our app sizes its canvas from innerWidth/innerHeight, so we measure and grow the viewport by the gap
// instead of clipping a taller page (that would change the camera aspect).
export async function openPage(browser, { w, h, dsf = 1 }) {
  const pg = await browser.newPage();
  await pg.setViewport({ width: w, height: h, deviceScaleFactor: +dsf });
  const errs = [];
  pg.on('pageerror', (e) => errs.push('PAGE ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|non-indexed/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 300)); });
  pg.on('response', (r) => { if (r.status() >= 400 && !/favicon\.ico$/.test(r.url())) errs.push(`HTTP ${r.status()} ${r.url()}`); });
  const cdp = await pg.createCDPSession();
  return { pg, cdp, errs };
}
export async function fixViewport(pg, { w, h, dsf = 1 }) {
  for (let i = 0; i < 2; i++) {
    const m = await pg.evaluate(() => ({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio,
      cw: document.querySelector('canvas')?.width || 0, ch: document.querySelector('canvas')?.height || 0 }));
    if (m.iw === w && m.ih === h) return m;
    await pg.setViewport({ width: w + (w - m.iw), height: h + (h - m.ih), deviceScaleFactor: +dsf });
    await new Promise((r) => setTimeout(r, 500));
  }
  return pg.evaluate(() => ({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio, cw: document.querySelector('canvas')?.width || 0, ch: document.querySelector('canvas')?.height || 0, mismatch: true }));
}
// CSS-pixel clip; clip.scale must equal the device scale factor or a 4K capture comes back at 1080p.
export async function capture(cdp, { w, h, dsf = 1, quality = 94 }) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true,
    captureBeyondViewport: false, clip: { x: 0, y: 0, width: w, height: h, scale: +dsf } });
  return Buffer.from(data, 'base64');
}
export async function gpuInfo(pg) {
  return pg.evaluate(() => { try { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info');
    return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); } catch (e) { return 'n/a ' + e.message; } });
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function waitFor(pg, fn, arg, timeoutMs, stepMs = 1000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) { if (await pg.evaluate(fn, arg).catch(() => false)) return true; await sleep(stepMs); }
  return false;
}
export function buildUrl(base, params) {
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  return u.toString().replace(/%2C/g, ',');
}

// ---------- virtual clock (fallback for builds without renderAt) ----------
// seeconvm §9: "Got a page without renderAt? Inject a fake clock instead: override performance.now, Date.now and
// requestAnimationFrame so the page thinks exactly 1/60 s passes per frame." Installed before any page script runs.
// Math.random is replaced by a seeded mulberry32 (the article's "no Math.random" rule, applied from outside).
// The page then only advances when we call window.__vstep(n, dtMs): each step sets the clock and runs the queued
// rAF callbacks once (three.js setAnimationLoop, saltlake.js ticks), so frame content depends on the clock we set.
export function installVClock(pg, { epochMs, seed = 1 }) {
  return pg.evaluateOnNewDocument((epochMs, seed) => {
    let now = 0, q = [], id = 0, s = seed >>> 0;
    const realDateNow = Date.now.bind(Date);
    performance.now = () => now;
    Date.now = () => epochMs + now;
    Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.requestAnimationFrame = (cb) => { q.push(cb); return ++id; };
    window.cancelAnimationFrame = () => {};
    window.__vclock = { get now() { return now; }, realDateNow, steps: 0 };
    window.__vstep = (n = 1, dtMs = 0) => { for (let i = 0; i < n; i++) { now += dtMs; const run = q; q = []; for (const cb of run) { try { cb(now); } catch (e) { console.error('vclock cb', e); } } window.__vclock.steps++; } return now; };
    window.__vset = (ms) => { now = ms; return now; };
  }, epochMs, seed);
}
// Pump frames with the clock frozen until the app reports ready (GI bake waits for __frames > 2).
export async function pumpUntilReady(pg, { timeoutMs, minFrames = 3 }) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const st = await pg.evaluate((m) => { if (window.__vstep) window.__vstep(1, 0);
      return !!(window.__ready || window.__error || (window.__yhReady === true && (window.__frames || 0) >= m)); }, minFrames).catch(() => false);
    if (st) return true;
    await sleep(150);
  }
  return false;
}
export function epochOf(doc) {   // shots.json light: Beijing date + time → epoch ms
  const L = doc.light || {};
  return Date.parse(`${L.date_beijing || '2025-08-28'}T${L.time_beijing || '14:00'}:00+08:00`);
}
