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
    const f1AssetEvents = []; p.on('response', (res) => { if (/B03533_sample_v5\\.glb/.test(res.url())) f1AssetEvents.push({ url: res.url(), status: res.status() }); }); p.on('requestfailed', (req) => { if (/B03533_sample_v5\\.glb/.test(req.url())) f1AssetEvents.push({ url: req.url(), failed: req.failure()?.errorText || 'failed' }); });
    await p.goto(url, { waitUntil: GPU ? 'load' : 'networkidle0', timeout: 300000 }).catch((e) => { if (!/Navigation timeout/.test(String(e))) throw e; r.nav_timeout = true; }); r.load_s = T();
    if (GPU) { const s0 = Date.now(); let quiet = 0; while (Date.now() - s0 < 120000 && quiet < 2) { quiet = inflight.size ? 0 : quiet + 1; await sleep(1000); }
      r.net_wait_s = T(); if (inflight.size) r.net_pending = [...inflight].slice(0, 10).map(([q, t]) => `${((Date.now() - t) / 1000).toFixed(0)}s ${q.url().slice(0, 160)}`); }
    const waitF = async (n, max) => { const s0 = Date.now(); while (Date.now() - s0 < max) { if ((await p.evaluate(() => window.__frames || 0)) >= n) return true; await sleep(1000); } return false; };
    r.frame2 = await waitF(2, 600000); r.first_frames_s = T();
    // city-1 (?city=1): wait until the streamed tiles for this camera are resident (3 idle checks in a row, max 240 s)
    if (!/[?&]city=0/.test(url)) {   // city-2: on by default
      let idle = 0; const s0 = Date.now(); while (Date.now() - s0 < 240000 && idle < 3) { idle = (await p.evaluate(() => (window.__cityBusy ?? 0) + (window.__streetsBusy ?? 0))) ? 0 : idle + 1; await sleep(1000); } r.city_wait_s = T(); }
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
    r.f1Glb = await p.evaluate(() => window.__f1GlbReplacement || null); r.f1AssetEvents = f1AssetEvents; r.draw = await p.evaluate(() => window.__yhDraw || null); r.glErrors = logs.filter(l => /GL_INVALID|GL ERROR|WebGL: |CONTEXT_LOST/i.test(l)).length;   // r5: draw calls of the last frame (shadow+mirror+main+post)
    r.hist = await p.evaluate(() => window.__yhHist || null);
    r.city = await p.evaluate(() => window.__cityStats || null); r.streets = await p.evaluate(() => window.__streetsStats || null);   // street pipeline (?streets=1)
    r.diag = await p.evaluate(() => (window.__yhDiag ? window.__yhDiag() : null)).catch((e) => String(e).slice(0, 200));   // city-4: meshes in view / casters per root   // city-1: bytes streamed, tiles per LOD
    r.lm = await p.evaluate(() => (window.__yhLm || window.__yhLmZl) ? { sl: window.__yhLm || null, zl: window.__yhLmZl || null } : null);   // bake-2: ?bake=1 lightmaps
    r.shproxy = await p.evaluate(() => window.__shProxy || null); r.gi = await p.evaluate(() => window.__giState || null); r.interactive_s = await p.evaluate(() => window.__yhInteractiveAt || null);
    r.cubench = await p.evaluate(() => (window.__cubench ? window.__cubench() : null)).catch((e) => String(e).slice(0, 200));   // r10: ?cubench=1 cloud-pass timing
    r.grbench = await p.evaluate(() => (window.__grbench ? window.__grbench() : null)).catch((e) => String(e).slice(0, 200));   // grass-1: ?grbench=N grass layers GPU ms
    r.gr2 = await p.evaluate(() => ({ blades: window.__gr2 || null, saline: window.__gr2sal || null })).catch(() => null);
    r.logs = logs; r.ok = true;
  } catch (e) { r.error = String(e).slice(0, 500); }
  r.total_s = T(); await b.close().catch(() => {});
  console.log(JSON.stringify({ id, ok: r.ok, renderer: r.renderer, gl_mode: r.gl_mode, load_s: r.load_s, nav_timeout: r.nav_timeout, net_wait_s: r.net_wait_s, net_pending: r.net_pending, first_frames_s: r.first_frames_s, settled_s: r.settled_s, screenshot_s: r.screenshot_s, total_s: r.total_s, fps_est: r.fps_est, error: r.error }));
  res.push(r); fs.writeFileSync(`${out}/timing.json`, JSON.stringify(res, null, 1));
}
if (fatal) { console.error('::error::' + fatal); process.exit(3); }
