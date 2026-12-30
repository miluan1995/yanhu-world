// CI review shots for the salt-lake strip (?sl=1). Own code, MIT like the repo.
// usage: node shots.mjs BASE_URL OUT_DIR [W H] [EXTRA_QUERY]
// Reads shots.json ({name, t, cam}); one page per shot, software GL (SwiftShader) — or the real GPU with SHOT_GPU=1 (ci-gpu-1). Clicks 晴 once the app has drawn
// two frames (fixed weather), waits for 3 more frames, screenshots, and logs timings to OUT_DIR/timing.json.
// No reference imagery here: comparison against target stills happens offline, outside the repo.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
const [base, out, W = '1024', H = '576', extra = ''] = process.argv.slice(2);
const list = JSON.parse(fs.readFileSync(new URL('./shots.json', import.meta.url)));
const only = (process.env.ONLY || '').split(',').filter(Boolean);
fs.mkdirSync(out, { recursive: true });
const swArgs = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
// ci-gpu-1: SHOT_GPU=1 (set by shots.yml on the self-hosted Windows runner wb-2060s) → real GPU through ANGLE/D3D11 in the
// installed Chrome (PUPPETEER_EXECUTABLE_PATH), new headless; SHOT_GPU_ANGLE overrides the backend (d3d11|gl|vulkan|metal).
// Unset → SwiftShader exactly as before (GitHub-hosted ubuntu fallback). Every shot logs its WebGL UNMASKED_RENDERER (r.renderer,
// timing.json + job log); GPU mode exits non-zero if the renderer is still a software one (SwiftShader / llvmpipe / WARP).
// If new headless gives software GL, the shot is retried once headed (the runner is a logon task with a desktop session).
const GPU = process.env.SHOT_GPU === '1';
const gpuArgs = ['--no-sandbox', '--use-gl=angle', `--use-angle=${process.env.SHOT_GPU_ANGLE || 'd3d11'}`, '--enable-gpu', '--ignore-gpu-blocklist',
  '--enable-gpu-rasterization'];
const args = GPU ? gpuArgs : swArgs;
const SOFT = /swiftshader|llvmpipe|softpipe|software|microsoft basic render|warp/i;
let headed = process.env.SHOT_GPU_HEADED === '1';   // sticky: once headed was needed, keep it for the rest of the list
const probe = async (b) => { const p = await b.newPage(); try { return await p.evaluate(() => { const c = document.createElement('canvas');
  const g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return 'no-webgl'; const e = g.getExtension('WEBGL_debug_renderer_info');
  return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) + ' | ' + g.getParameter(e.UNMASKED_VENDOR_WEBGL) : g.getParameter(g.RENDERER); }); } finally { await p.close().catch(() => {}); } };
const launch = async () => { const o = { protocolTimeout: 900000, args };
  if (!GPU) return { b: await puppeteer.launch({ ...o, headless: 'shell' }) };
  for (;;) { const b = await puppeteer.launch({ ...o, headless: headed ? false : true }); const renderer = await probe(b);
    if (!SOFT.test(renderer) && renderer !== 'no-webgl') return { b, renderer };
    await b.close().catch(() => {}); console.log(`GPU mode: ${headed ? 'headed' : 'headless'} Chrome gave renderer "${renderer}"`);
    if (headed) throw Object.assign(new Error(`GPU mode requested (SHOT_GPU=1) but WebGL renderer is software: ${renderer}`), { soft: renderer });
    headed = true; } };
// gate-v2: page-side texture byte estimate (see SHOT_METRICS above). Runs in the page via evaluateOnNewDocument.
function texHook() {
  const tex = new Map(); let uploads = 0;   // WebGLTexture -> { lv: Map(face*64+level -> bytes), mip }
  const C = { 0x1908: 4, 0x1907: 3, 0x1909: 1, 0x1906: 1, 0x190A: 2, 0x1903: 1, 0x8227: 2, 0x1902: 4, 0x84F9: 4 };   // unsized formats -> channels (RGBA RGB LUM ALPHA LA RED RG DEPTH DEPTH_STENCIL)
  const T = { 0x1401: 1, 0x1400: 1, 0x1403: 2, 0x1402: 2, 0x1405: 4, 0x1404: 4, 0x1406: 4, 0x140B: 2, 0x8D61: 2, 0x8033: 0.5, 0x8034: 0.5, 0x8363: 0.5, 0x84FA: 1, 0x8368: 1, 0x8C3B: 1, 0x8DAD: 2 };   // type -> bytes/channel (packed types as per-pixel/ch approx)
  const S = { 0x8058: 4, 0x8051: 4, 0x8C43: 4, 0x8C41: 4, 0x881A: 8, 0x8814: 16, 0x881B: 8, 0x8815: 12, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8230: 8,
    0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x8C3A: 4, 0x8C3D: 4, 0x8D62: 2, 0x8056: 2, 0x8057: 2, 0x8059: 4, 0x8D7C: 4, 0x8D76: 8, 0x8D70: 16, 0x8D8E: 4, 0x8D88: 8, 0x8D82: 16,
    0x8232: 1, 0x8231: 1, 0x8238: 2, 0x8237: 2, 0x823C: 8, 0x823B: 8, 0x8D7D: 3, 0x8D77: 6, 0x8D71: 12 };   // sized internal formats -> bytes/pixel
  const bpp = (ifmt, fmt, type) => S[ifmt] || ((C[fmt] || C[ifmt] || 4) * (T[type] || 1));
  const bound = new WeakMap();   // gl -> { unit, units: Map(unit -> Map(target -> tex)) }
  const st = (gl) => { let b = bound.get(gl); if (!b) { b = { unit: 0, units: new Map() }; bound.set(gl, b); } return b; };
  const base = (t) => (t >= 0x8515 && t <= 0x851A ? 0x8513 : t);   // cube faces -> TEXTURE_CUBE_MAP
  const cur = (gl, target) => { const b = st(gl), m = b.units.get(b.unit); return m ? m.get(base(target)) : null; };
  const put = (gl, target, level, bytes) => { const t = cur(gl, target); if (!t) return; let e = tex.get(t); if (!e) { e = { lv: new Map(), mip: false }; tex.set(t, e); }
    const face = target >= 0x8515 && target <= 0x851A ? target - 0x8515 : 0; e.lv.set(face * 64 + level, bytes); uploads++; };
  const wrap = (P, name, fn) => { const o = P[name]; if (typeof o !== 'function') return; P[name] = function (...a) { try { fn(this, a); } catch (e) {} return o.apply(this, a); }; };
  const dims = (o) => (o ? [o.videoWidth || o.naturalWidth || o.width || 0, o.videoHeight || o.naturalHeight || o.height || 0] : [0, 0]);
  for (const K of [self.WebGLRenderingContext, self.WebGL2RenderingContext]) { if (!K) continue; const P = K.prototype;
    wrap(P, 'activeTexture', (gl, a) => { st(gl).unit = a[0]; });
    wrap(P, 'bindTexture', (gl, a) => { const b = st(gl); let m = b.units.get(b.unit); if (!m) b.units.set(b.unit, m = new Map()); m.set(a[0], a[1]); });
    wrap(P, 'deleteTexture', (gl, a) => { tex.delete(a[0]); });
    wrap(P, 'generateMipmap', (gl, a) => { const t = cur(gl, a[0]), e = t && tex.get(t); if (e) e.mip = true; });
    wrap(P, 'texImage2D', (gl, a) => { if (a.length >= 8) put(gl, a[0], a[1], a[3] * a[4] * bpp(a[2], a[6], a[7]));   // (t, lv, ifmt, w, h, border, fmt, type, src...)
      else { const [w, h] = dims(a[5]); put(gl, a[0], a[1], w * h * bpp(a[2], a[3], a[4])); } });   // (t, lv, ifmt, fmt, type, source)
    wrap(P, 'texImage3D', (gl, a) => { put(gl, a[0], a[1], a[3] * a[4] * a[5] * bpp(a[2], a[7], a[8])); });
    wrap(P, 'texStorage2D', (gl, a) => { let w = a[3], h = a[4]; const faces = a[0] === 0x8513 ? 6 : 1; for (let l = 0; l < a[1]; l++) { for (let f = 0; f < faces; f++) put(gl, faces > 1 ? 0x8515 + f : a[0], l, w * h * bpp(a[2])); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } });
    wrap(P, 'texStorage3D', (gl, a) => { let w = a[3], h = a[4]; const d = a[5]; for (let l = 0; l < a[1]; l++) { put(gl, a[0], l, w * h * d * bpp(a[2])); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } });
    wrap(P, 'compressedTexImage2D', (gl, a) => { const d = a[6]; put(gl, a[0], a[1], typeof d === 'number' ? d : (d && d.byteLength) || 0); });
    wrap(P, 'compressedTexImage3D', (gl, a) => { const d = a[7]; put(gl, a[0], a[1], typeof d === 'number' ? d : (d && d.byteLength) || 0); }); }
  self.__gv2tex = () => { let bytes = 0, n = 0; for (const e of tex.values()) { let s = 0; for (const v of e.lv.values()) s += v; if (e.mip && e.lv.size === 1) s = Math.round(s * 4 / 3); bytes += s; n++; }
    return { bytes, textures: n, uploads }; };
}
let fatal = null;
const res = [];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
for (const s of list) {
  const id = `${s.name}_${s.t}`; if (only.length && !only.includes(id)) continue;
  const url = `${base}?sl=1&t=${s.t}${/[?&]gi=/.test(extra) ? '' : '&gi=0'}&cam=${s.cam}${s.x || ''}${extra}${/[?&]calsync=/.test(extra) ? '' : '&calsync=1'}`;   // city-10: synchronous sky calibration by default (deterministic exposure; EXTRA &calsync=0 → async)   // r9: per-shot extra (s.x, e.g. &wx=haze)   // r5: EXTRA may override gi
  const r = { id, url, ok: false }; const t0 = Date.now(), T = () => (Date.now() - t0) / 1000;
  let b; try { const L = await launch(); b = L.b; r.renderer = L.renderer || await probe(b); r.gl_mode = GPU ? (headed ? 'gpu-headed' : 'gpu-headless') : 'swiftshader';
    if (!GPU && !SOFT.test(r.renderer)) console.log('note: SwiftShader mode but renderer is', r.renderer);
  } catch (e) { r.error = String(e).slice(0, 500); r.total_s = T(); if (e.soft) { r.renderer = e.soft; fatal = r.error; }
    console.log(JSON.stringify({ id, ok: false, renderer: r.renderer, error: r.error })); res.push(r); fs.writeFileSync(`${out}/timing.json`, JSON.stringify(res, null, 1));
    if (fatal) break; continue; }
  try {
    const p = await b.newPage(); const vp = (s.vp || '').split('x').map(Number);   // det-veh-1: per-shot phone viewport (s.vp '390x844' → touch + iPhone UA)
    if (vp.length === 2) { await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'); await p.setViewport({ width: vp[0], height: vp[1], isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); }
    else await p.setViewport({ width: +W, height: +H });
    const logs = []; p.on('console', m => logs.length < 60 && logs.push(m.type() + ': ' + m.text().slice(0, 300))); p.on('pageerror', e => { const m = 'ERR ' + e.message; if (logs.length < 120 && !logs.includes(m)) logs.push(m); });
    // gate-v2: uncapped error capture (the logs list above is capped at 60 lines): HTTP >= 400 responses, uncaught JS errors,
    // WebGL errors, console.error lines and failed requests. Passive listeners only - nothing on the page changes.
    const E = { http: [], js: [], gl: 0, glSample: [], consoleErr: 0, consoleErrSample: [], reqFailed: [] }; r.errors = E;
    const GLRE = /GL_INVALID|GL ERROR|WebGL: |CONTEXT_LOST/i;
    p.on('response', (q) => { const st = q.status(); if (st >= 400 && E.http.length < 200) E.http.push(st + ' ' + q.url().replace(base, '/').slice(0, 200)); });
    p.on('requestfailed', (q) => { const f = (q.failure() || {}).errorText || ''; if (!/ERR_ABORTED/.test(f) && E.reqFailed.length < 50) E.reqFailed.push(f + ' ' + q.url().replace(base, '/').slice(0, 200)); });
    p.on('pageerror', (e) => { const m = String(e && e.message || e).slice(0, 300); if (E.js.length < 50 && !E.js.includes(m)) E.js.push(m); });
    p.on('console', (m) => { const t = m.text(); if (GLRE.test(t)) { E.gl++; if (E.glSample.length < 10) E.glSample.push(t.slice(0, 200)); }
      else if (m.type() === 'error' && !/^Failed to load resource/.test(t)) { E.consoleErr++; if (E.consoleErrSample.length < 10) E.consoleErrSample.push(t.slice(0, 200)); } });
    // gate-v2 (SHOT_METRICS=1): texture bytes resident on the GPU, estimated in the page by wrapping the WebGL texture calls
    // (texImage/texStorage/compressedTexImage per texture object and level, x4/3 after generateMipmap, minus deleteTexture).
    // Works on any branch without app code. Opt-in so the old gate's renders run exactly as before.
    if (process.env.SHOT_METRICS === '1') await p.evaluateOnNewDocument(texHook);
    // city-11: the runner's open-meteo weather/air-quality fetches sometimes hang (ERR_TIMED_OUT) and held networkidle0
    // past the 300 s navigation timeout. Shots click 晴 anyway → answer them locally with a fixed clear-sky reply
    // (EXTRA &wxnet=1 lets the real request through)
    if (!/[?&]wxnet=1/.test(url)) { await p.setRequestInterception(true); p.on('request', (q) => {
      const u = q.url(); if (!/open-meteo\.com/.test(u)) return q.continue();
      const body = /air-quality/.test(u) ? { current: { aerosol_optical_depth: null, dust: null } } : { current: { temperature_2m: 10, weather_code: 0, cloud_cover: 10, visibility: 20000, precipitation: 0, snowfall: 0 } };
      q.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }); }); }
    await p.evaluateOnNewDocument(() => { window.__dts = []; let l = 0; const f = (t) => { if (l) window.__dts.push(Math.round(t - l)); l = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    // city-11: a slow SwiftShader runner can keep the network busy past 300 s while the main thread builds geometry; the
    // frame / tile / calibration waits below cover readiness, so a navigation timeout is logged (r.nav_timeout) and the shot goes on
    // ci-gpu-1: in GPU mode (≈50 fps) networkidle0 never came within 300 s on wb-2060s (V1: app interactive at 71 s, nav timeout at
    // 300 s on every shot). GPU mode waits for 'load', then for the page's own requests to be quiet for 2 s (max 120 s; still-pending
    // URLs logged in r.net_pending); the frame / tile / calibration waits below then cover readiness as before. SwiftShader unchanged.
    const inflight = new Map(); if (GPU) { p.on('request', (q) => inflight.set(q, Date.now())); const done = (q) => inflight.delete(q); p.on('requestfinished', done); p.on('requestfailed', done); }
    await p.goto(url, { waitUntil: GPU ? 'load' : 'networkidle0', timeout: 300000 }).catch((e) => { if (!/Navigation timeout/.test(String(e))) throw e; r.nav_timeout = true; }); r.load_s = T();
    if (GPU) { const s0 = Date.now(); let quiet = 0; while (Date.now() - s0 < 120000 && quiet < 2) { quiet = inflight.size ? 0 : quiet + 1; await sleep(1000); }
      r.net_wait_s = T(); if (inflight.size) r.net_pending = [...inflight].slice(0, 10).map(([q, t]) => `${((Date.now() - t) / 1000).toFixed(0)}s ${q.url().slice(0, 160)}`); }
    const waitF = async (n, max) => { const s0 = Date.now(); while (Date.now() - s0 < max) { if ((await p.evaluate(() => window.__frames || 0)) >= n) return true; await sleep(1000); } return false; };
    r.frame2 = await waitF(2, 600000); r.first_frames_s = T();
    // city-1 (?city=1): wait until the streamed tiles for this camera are resident (3 idle checks in a row, max 240 s)
    if (!/[?&]city=0/.test(url)) {   // city-2: on by default
      let idle = 0; const s0 = Date.now(); while (Date.now() - s0 < 240000 && idle < 3) { idle = (await p.evaluate(() => (window.__cityBusy ?? 0) + (window.__streetsBusy ?? 0) + (window.__yhPending ?? 0))) ? 0 : idle + 1; await sleep(1000); } r.city_wait_s = T(); }
    // city-5 (&walktest=walk|car): player physics stepped 200 m along the shot heading on the city tiles (main.js __walkTest),
    // then the player stays at the end with the chase camera; wait for the tiles there before the screenshot
    const wt = (url.match(/[?&]walktest=(\w+)/) || [])[1];
    if (wt) { r.walk = await p.evaluate((k) => (window.__walkTest ? window.__walkTest(k, 200) : { err: 'no __walkTest' }), wt).catch(e => ({ err: String(e).slice(0, 300) }));
      await waitF((await p.evaluate(() => window.__frames)) + 2, 600000);
      let idle = 0; const s0 = Date.now(); while (Date.now() - s0 < 180000 && idle < 3) { idle = (await p.evaluate(() => window.__cityBusy ?? 0)) ? 0 : idle + 1; await sleep(1000); } r.walk_wait_s = T(); }
    const f0 = await p.evaluate(() => { const f = window.__frames; document.querySelector('[data-w="clear"]').click(); return f; });
    r.after_click = await waitF(f0 + 3, 600000); r.settled_s = T();
    // city-7i: the 晴 click changes the sky-calibration key → async PBO read-back (lighting.js). With a heavier GPU backlog
    // (e.g. the v0.20 band files) 3 frames were not enough and the shot kept the pre-click (live-weather) exposure/sky:
    // wait until no calibration is in flight, then 2 more frames
    { const s0 = Date.now(); while (Date.now() - s0 < 180000 && (await p.evaluate(() => window.__yhCalBusy || 0))) await sleep(1000);
      r.cal_wait_s = T(); await waitF((await p.evaluate(() => window.__frames)) + 2, 600000); }
    const ts = Date.now(); await p.screenshot({ path: `${out}/${id}.png` }); r.screenshot_s = (Date.now() - ts) / 1000;
    // det-veh-1 I1 (?veh=1): interaction gates after the screenshot — &vehkeys=1 F on/off cycles + key 2 ignored, &vehtouch=1 taps
    // on #act, &vehrefuse=1 hold W on the bike then F (must be refused above 1.1 m/s). Each step waits for the state (max 240 s, frame-rate independent).
    if (/[?&]veh=1/.test(url)) { const vs = () => p.evaluate(() => window.__veh ? window.__veh.state() : null); r.veh0 = await vs();
      // I1-rework: frame-rate independent — before each input wait (≤240 s) until the page is idle and shows the button, after it
      // wait until the state is reached AND one more frame has rendered (transitions run on the wall clock, ≥1 frame at 0.06 fps)
      const until = async (ok, ms = 240000) => { const s0 = Date.now(); let st = null; while (Date.now() - s0 < ms) { st = await vs(); if (st && ok(st)) return st; await sleep(200); } return st; };
      const cyc = async (fn, n) => { const o = []; for (let i = 0; i < n; i++) for (const want of [true, false]) {
        await until(st => !st.busy && st.act && (st.riding >= 0) === !want); await fn(); const f0 = (await vs()).frame;
        const st = await until(st => !st.busy && (st.riding >= 0) === want && st.frame > f0); o.push(st && !st.busy && (st.riding >= 0) === want ? 1 : 0); } return o; };
      try {
        if (/[?&]vehkeys=1/.test(url)) { await p.keyboard.press('Digit2'); await sleep(500); r.vehKey2 = (await vs()).mode; r.vehKeys = await cyc(() => p.keyboard.press('KeyF'), 5);
          r.vehKeysE = await cyc(() => p.keyboard.press('KeyE'), 2); }
        if (/[?&]vehtouch=1/.test(url)) { r.vehActRect = (await vs()).actRect; r.vehTaps = await cyc(() => p.tap('#act'), 5); }
        if (/[?&]vehrefuse=1/.test(url)) { await p.keyboard.down('KeyW'); const s0 = Date.now(); while (Date.now() - s0 < 30000 && (await vs()).speed < 3) await sleep(250);
          const a = await vs(); await p.keyboard.press('KeyF'); await sleep(300); const b2 = await vs(); await p.keyboard.up('KeyW');
          r.vehRefuse = { speed: a.speed, refused: b2.refused - a.refused, stillRiding: b2.riding >= 0, speedMaxOk: a.speed <= 6.95 };
          const s1 = Date.now(); while (Date.now() - s1 < 30000 && (await vs()).speed > 0.2) await sleep(250); await p.keyboard.press('KeyF');
          const c = await until(c => !c.busy && c.riding < 0); r.vehRefuse.offAfterStop = c.riding < 0; }
      } catch (e) { r.vehErr = String(e).slice(0, 300); }
      r.veh1 = await vs(); }
    const dts = await p.evaluate(() => window.__dts.slice(-30)); r.frame_ms = dts; r.median_frame_ms = [...dts].sort((a, b) => a - b)[dts.length >> 1];
    r.fps_est = r.median_frame_ms ? +(1000 / r.median_frame_ms).toFixed(2) : null;
    r.draw = await p.evaluate(() => window.__yhDraw || null); r.glErrors = logs.filter(l => /GL_INVALID|GL ERROR|WebGL: |CONTEXT_LOST/i.test(l)).length;   // r5: draw calls of the last frame (shadow+mirror+main+post)
    r.hist = await p.evaluate(() => window.__yhHist || null);
    r.city = await p.evaluate(() => window.__cityStats || null); r.streets = await p.evaluate(() => window.__streetsStats || null);   // street pipeline (?streets=1)
    r.diag = await p.evaluate(() => (window.__yhDiag ? window.__yhDiag() : null)).catch((e) => String(e).slice(0, 200));   // city-4: meshes in view / casters per root   // city-1: bytes streamed, tiles per LOD
    r.lm = await p.evaluate(() => (window.__yhLm || window.__yhLmZl) ? { sl: window.__yhLm || null, zl: window.__yhLmZl || null } : null);   // bake-2: ?bake=1 lightmaps
    r.shproxy = await p.evaluate(() => window.__shProxy || null); r.gi = await p.evaluate(() => window.__giState || null); r.interactive_s = await p.evaluate(() => window.__yhInteractiveAt || null);
    r.cubench = await p.evaluate(() => (window.__cubench ? window.__cubench() : null)).catch((e) => String(e).slice(0, 200));   // r10: ?cubench=1 cloud-pass timing
    r.grbench = await p.evaluate(() => (window.__grbench ? window.__grbench() : null)).catch((e) => String(e).slice(0, 200));   // grass-1: ?grbench=N grass layers GPU ms
    r.gr2 = await p.evaluate(() => ({ blades: window.__gr2 || null, saline: window.__gr2sal || null })).catch(() => null);
    if (process.env.SHOT_METRICS === '1') r.tex = await p.evaluate(() => (window.__gv2tex ? window.__gv2tex() : null)).catch((e) => String(e).slice(0, 200));
    r.logs = logs; r.ok = true;
  } catch (e) { r.error = String(e).slice(0, 500); }
  r.total_s = T(); await b.close().catch(() => {});
  console.log(JSON.stringify({ id, ok: r.ok, renderer: r.renderer, gl_mode: r.gl_mode, load_s: r.load_s, nav_timeout: r.nav_timeout, net_wait_s: r.net_wait_s, net_pending: r.net_pending, first_frames_s: r.first_frames_s, settled_s: r.settled_s, screenshot_s: r.screenshot_s, total_s: r.total_s, fps_est: r.fps_est, error: r.error }));
  res.push(r); fs.writeFileSync(`${out}/timing.json`, JSON.stringify(res, null, 1));
}
if (fatal) { console.error('::error::' + fatal); process.exit(3); }
