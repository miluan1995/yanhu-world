#!/usr/bin/env node
// render.mjs: frame-by-frame renderer for 网上运城. Opens the app with ?render=1&shot=<id>, waits for window.__ready,
// calls window.renderAt(t) for frames 0..N-1 (t = t_start + from + k/fps; the end frame is never rendered), captures the
// exact viewport and pipes JPEGs to ffmpeg (H.264 yuv420p limited range, faststart).
//
// Method and parts adapted from scenario-labs/skills (MIT, © 2026 Scenario Inc.):
//   scenario-kinetic-music-video/scripts/render.mjs (chunked workers, image2pipe → x264, concat), render_lib.mjs,
//   scenario-kinetic-film/scripts/render.mjs + browser.mjs (CDP capture with clip.scale, readiness/error reporting).
//
// usage:
//   node tools/cine/render.mjs --shot cg01_lowlead --out out/cg01.mp4 [--url http://127.0.0.1:4317/] [--fps 24]
//        [--size 1920x1080] [--dsf 1] [--from 0] [--dur 2] [--warmup 8] [--workers 1] [--crf 18]
//        [--mode auto|renderat|reload|vclock] [--real-clock] [--seed 1] [--angle swiftshader|d3d11|metal|vulkan] [--headless shell|new]
//        [--settle 3] [--timeout 900] [--keep frames_dir] [--shots tools/cine/shots.json] [--force]
// Windows RTX 2070S: node tools\cine\render.mjs --shot cg01_lowlead --angle d3d11 --headless new --size 1920x1080 --workers 2
//
// Modes:
//   renderat  the contract (INTEGRATION.md): page exposes window.renderAt(t) (may return a promise) and window.__ready.
//             Optional: window.__subjectRect() → {x,y,w,h} CSS px of the subject's projected bbox (for qa/subject_width.py).
//   reload    FALLBACK for builds without renderAt: one page load per frame with main.js's existing ?cam= (钟楼-local)
//             set from shots.json at that frame's t, plus a virtual clock injected before page scripts (seeconvm §9:
//             performance.now / Date.now / requestAnimationFrame overridden, Math.random seeded). The clock is held at 0
//             while the page loads and bakes GI, then set to t and `--warmup` frames are drawn: uTime-driven water and
//             clouds land at t in closed form. Limits: slow (a full load per frame), the subject (e-bike) is not drawn,
//             anything that integrates dt across frames (weather particles, the props light pool) does not advance.
//             --real-clock disables the injection (then every load restarts real time).
//   vclock    FALLBACK: one load, static ?cam= at the first frame, the virtual clock advances exactly 1/fps per frame.
//             Deterministic time, but the camera does not move.
//   auto      probe the page (real clock): renderat if it defines renderAt after ready, else reload.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { parseArgs, loadShots, findShot, camAt, camParam, trackAt, launch, openPage, fixViewport, capture, gpuInfo,
  ffmpegEncoder, waitFor, sleep, buildUrl, installVClock, pumpUntilReady, epochOf, CINE } from './lib/cine.mjs';

const A = parseArgs(process.argv.slice(2));
if (!A.shot) { console.error('usage: node render.mjs --shot <id> --out <file.mp4> [options]  (see header)'); process.exit(2); }
const doc = loadShots(A.shots || path.join(CINE, 'shots.json'));
const shot = findShot(doc, A.shot);
const D = doc.defaults || {};
const fps = +(A.fps ?? D.fps ?? 24);
const [W, H] = String(A.size || (D.size || [1920, 1080]).join('x')).split('x').map(Number);
const dsf = +(A.dsf ?? 1);
const from = +(A.from ?? 0);
const span = shot.kind === 'still' ? 1 / fps : (shot.t_end - shot.t_start - from);
const dur = +(A.dur ?? span);
const N = Math.max(1, Math.round(dur * fps));          // frames 0..N-1
const warmup = +(A.warmup ?? D.warmup_frames ?? 8);
const workers = Math.max(1, +(A.workers ?? 1));
const out = A.out || path.join('out', `${shot.id}.mp4`);
const base = A.url || 'http://127.0.0.1:4317/';
const timeoutMs = 1000 * +(A.timeout ?? 900);
const settle = +(A.settle ?? 3);
if (fs.existsSync(out) && !A.force) { console.error(`${out} exists; pass --force`); process.exit(1); }
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
if (A.keep) fs.mkdirSync(A.keep, { recursive: true });
const tOf = (k) => shot.t_start + from + k / fps;
const q = shot.app_query || {};
const renderUrl = buildUrl(base, { render: 1, shot: shot.id, fps, ...q });
const camUrl = (t) => buildUrl(base, { render: 1, shot: shot.id, ...q, cam: camParam(camAt(shot, t)) });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function ready(pg, vclock) {
  // renderAt contract: __ready / __error. Current app: __yhReady (GI bake done) and __frames counting.
  const ok = vclock ? await pumpUntilReady(pg, { timeoutMs, minFrames: settle })
    : await waitFor(pg, (k) => !!(window.__ready || window.__error || (window.__yhReady === true && (window.__frames || 0) >= k)), settle, timeoutMs);
  if (!ok) throw new Error('timeout waiting for __ready/__yhReady');
  const err = await pg.evaluate(() => window.__error || null);
  if (err) throw new Error('page __error: ' + err);
  // current app has no ?w= param: weather is chosen by its panel buttons (shots.py/shots2.mjs click 晴 the same way)
  if (q.w) await pg.evaluate((w) => { const b = document.querySelector(`[data-w="${w}"]`); b && b.click(); }, q.w);
}

async function renderChunk(a, b, file, wi, meta) {
  const { browser, angle, headless } = await launch({ angle: A.angle, headless: A.headless });
  const frames = [];
  const useV = !A['real-clock'];
  try {
    let P = await openPage(browser, { w: W, h: H, dsf });
    let mode = A.mode || 'auto';
    const t0 = Date.now();
    if (mode === 'auto' || mode === 'renderat') {           // probe with the real clock
      await P.pg.goto(renderUrl, { waitUntil: 'load', timeout: timeoutMs }); await ready(P.pg, false);
      const hasRA = await P.pg.evaluate(() => typeof window.renderAt === 'function');
      if (mode === 'renderat' && !hasRA) throw new Error('--mode renderat but the page has no window.renderAt');
      mode = hasRA ? 'renderat' : 'reload';
      if (mode === 'reload') { log(`[w${wi}] no window.renderAt in this build → fallback mode reload`); await P.pg.close(); P = await openPage(browser, { w: W, h: H, dsf }); }
    }
    const { pg, cdp, errs } = P;
    const vclock = mode !== 'renderat' && useV;
    if (vclock) await installVClock(pg, { epochMs: epochOf(doc), seed: +(A.seed ?? 1) });
    if (mode !== 'renderat') { await pg.goto(camUrl(tOf(a)), { waitUntil: 'load', timeout: timeoutMs }); await ready(pg, vclock); }
    const vp = await fixViewport(pg, { w: W, h: H, dsf });
    if (wi === 0) {
      Object.assign(meta, { mode, vclock, angle, headless, gpu: await gpuInfo(pg), viewport: vp, first_load_s: (Date.now() - t0) / 1000 });
      log(`[w${wi}] mode=${mode} vclock=${vclock} gpu="${meta.gpu}" viewport=${JSON.stringify(vp)} first load ${meta.first_load_s}s`);
      if (vp.mismatch) log(`[w${wi}] WARNING viewport still ${vp.iw}x${vp.ih}, wanted ${W}x${H}`);
    }
    const enc = ffmpegEncoder(file, { w: W * dsf, h: H * dsf, fps, crf: A.crf ?? 18, faststart: workers === 1 });
    // warm-up: temporal effects (TAA/GI accumulation, auto exposure, mirror/CSM first frame) settle at the first frame's time; discarded
    if (mode === 'renderat') for (let i = 0; i < warmup; i++) await pg.evaluate((t) => window.renderAt(t), tOf(a));
    if (mode === 'vclock') await pg.evaluate((ms, n) => { window.__vset(ms); window.__vstep(n, 0); }, tOf(a) * 1000, Math.max(1, warmup));
    for (let k = a; k < b; k++) {
      const t = tOf(k), w0 = Date.now();
      if (mode === 'renderat') {
        await pg.evaluate((t) => window.renderAt(t), t);
      } else if (mode === 'reload') {
        if (k !== a) { await pg.goto(camUrl(t), { waitUntil: 'load', timeout: timeoutMs }); await ready(pg, vclock); }
        if (vclock) await pg.evaluate((ms, n) => { window.__vset(ms); window.__vstep(n, 0); }, t * 1000, Math.max(1, warmup));
        else { const f0 = await pg.evaluate(() => window.__frames || 0);
          await waitFor(pg, (n) => (window.__frames || 0) >= n, f0 + Math.max(1, warmup), timeoutMs, 200); }
      } else if (mode === 'vclock') {   // one load, static camera, clock advances exactly 1/fps per frame
        if (k !== a) await pg.evaluate((dt) => window.__vstep(1, dt), 1000 / fps);
      } else throw new Error('unknown --mode ' + mode);
      const jpg = await capture(cdp, { w: W, h: H, dsf });
      await enc.write(jpg);
      if (A.keep) fs.writeFileSync(path.join(A.keep, `f${String(k).padStart(5, '0')}.jpg`), jpg);
      const subj = await pg.evaluate(() => (typeof window.__subjectRect === 'function' ? window.__subjectRect() : null)).catch(() => null);
      const cam = mode === 'vclock' ? camAt(shot, tOf(a)) : camAt(shot, t), trk = shot.subject?.track ? trackAt(doc, shot.subject.track, t) : null;
      frames.push({ k, t: +t.toFixed(5), mode, ms: Date.now() - w0, cam, subject_track: trk?.pos ?? null, subject_heading: trk?.heading_rad ?? null,
        subject_rect_css: subj, app_frames: await pg.evaluate(() => window.__frames || 0), vclock_ms: vclock ? await pg.evaluate(() => window.__vclock.now) : null });
      if ((k - a) % 6 === 0 || k === b - 1) log(`[w${wi}] frame ${k}/${b - 1} t=${t.toFixed(3)} ${Date.now() - w0} ms`);
    }
    await enc.end();
    if (errs.length) { meta.page_errors = (meta.page_errors || []).concat(errs.slice(0, 10)); log(`[w${wi}] page errors:`, errs.slice(0, 5)); }
  } finally { await browser.close().catch(() => {}); }
  return frames;
}

const meta = { shot: shot.id, url: renderUrl, fps, size: [W * dsf, H * dsf], dsf, frames: N, t0: tOf(0), from, dur: N / fps, warmup, workers,
  started: new Date().toISOString() };
log(`render ${shot.id}: ${N} frames @ ${fps} fps, ${W}x${H} dsf ${dsf}, t ${tOf(0).toFixed(3)}..${tOf(N - 1).toFixed(3)} → ${out}`);
const per = Math.ceil(N / workers), parts = [], all = [];
const stem = out.slice(0, out.length - path.extname(out).length);
await Promise.all(Array.from({ length: workers }, async (_, i) => {
  const a = i * per, b = Math.min(N, a + per); if (a >= b) return;
  const file = workers === 1 ? out : `${stem}.part${i}.mp4`; parts.push([i, file]);
  all.push(...(await renderChunk(a, b, file, i, meta)));
}));
if (workers > 1) {
  parts.sort((x, y) => x[0] - y[0]);
  const list = out + '.txt';
  fs.writeFileSync(list, parts.map(([, f]) => `file '${path.resolve(f)}'`).join('\n'));
  const code = await new Promise((r) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out], { stdio: 'inherit' }).on('close', r));
  if (code !== 0) { console.error('concat failed; parts kept'); process.exit(1); }
  parts.forEach(([, f]) => fs.unlinkSync(f)); fs.unlinkSync(list);
}
all.sort((x, y) => x.k - y.k);
meta.finished = new Date().toISOString();
meta.wall_s = (Date.parse(meta.finished) - Date.parse(meta.started)) / 1000;
meta.cuts_s = (Object.values(doc.sequences || {}).find((s) => s.shots.includes(shot.id))?.cuts_s) || [];
fs.writeFileSync(`${stem}.frames.jsonl`, all.map((f) => JSON.stringify(f)).join('\n') + '\n');
fs.writeFileSync(`${stem}.meta.json`, JSON.stringify(meta, null, 1));
log(`wrote ${out} (${N} frames, ${meta.wall_s}s wall) + ${stem}.frames.jsonl + ${stem}.meta.json`);
