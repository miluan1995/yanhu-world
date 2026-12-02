#!/usr/bin/env node
// seek_check.mjs: frame k rendered cold must equal frame k rendered right after frame k-1 (seeconvm §10; scenario-labs
// kinetic engines and motion-loops do the same; MIT method). Also renders frame k twice on one page (repeatability).
//
// usage: node tools/cine/qa/seek_check.mjs --shot <id> --k 12 --out DIR [--url ...] [--fps 24] [--size 640x360]
//        [--warmup 8] [--mode auto|renderat|reload] [--angle ...] [--headless ...] [--max-mean 0.5] [--max-frac 0.001]
// Writes DIR/seek_<shot>_k<k>_{cold,after,again}.jpg + heat maps, prints the imgdiff JSON lines and PASS/FAIL.
//
// renderat: cold = fresh page, renderAt(t_k) warmup+1 times (what render.mjs does at a chunk start);
//           after = fresh page, warm-up at t_{k-1}, renderAt(t_{k-1}), renderAt(t_k);  again = cold page, renderAt(t_k) once more.
// reload (FALLBACK, no renderAt in the build): camera fixed at frame k with ?cam=, virtual clock injected (render.mjs).
//           cold = load, clock straight to t_k; after = a second load, clock t_{k-1} then t_k; again = t_k drawn again.
//           Tests whether pixels depend on clock history and differ load to load (Math.random seeded by the harness;
//           the app's own Math.random/real-clock use is listed in INTEGRATION.md). --real-clock: no injection.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, loadShots, findShot, camAt, camParam, launch, openPage, fixViewport, capture, waitFor, buildUrl, installVClock, pumpUntilReady, epochOf, CINE } from '../lib/cine.mjs';

const A = parseArgs(process.argv.slice(2));
if (!A.shot || A.k === undefined || !A.out) { console.error('usage: node seek_check.mjs --shot <id> --k <frame> --out <dir>'); process.exit(2); }
const doc = loadShots(A.shots || path.join(CINE, 'shots.json')), shot = findShot(doc, A.shot);
const fps = +(A.fps ?? doc.defaults?.fps ?? 24), k = +A.k, warmup = +(A.warmup ?? 8);
const [W, H] = String(A.size || '640x360').split('x').map(Number);
const base = A.url || 'http://127.0.0.1:4317/', q = shot.app_query || {}, timeoutMs = 1000 * +(A.timeout ?? 900);
const tOf = (j) => shot.t_start + +(A.from ?? 0) + j / fps;
fs.mkdirSync(A.out, { recursive: true });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const f = (n) => path.join(A.out, `seek_${shot.id}_k${k}_${n}.jpg`);
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function ready(pg, n = 3) {
  if (!(await waitFor(pg, (n) => !!(window.__ready || window.__error || (window.__yhReady === true && (window.__frames || 0) >= n)), n, timeoutMs))) throw new Error('ready timeout');
  if (q.w) await pg.evaluate((w) => { const b = document.querySelector(`[data-w="${w}"]`); b && b.click(); }, q.w);
}
async function settle(pg) { const f0 = await pg.evaluate(() => window.__frames || 0); await waitFor(pg, (n) => (window.__frames || 0) >= n, f0 + Math.max(1, warmup), timeoutMs, 200); }
const camUrl = (t) => buildUrl(base, { render: 1, shot: shot.id, ...q, cam: camParam(camAt(shot, t)) });

const { browser } = await launch({ angle: A.angle, headless: A.headless });
let mode = A.mode || 'auto';
try {
  // probe the mode
  let P = await openPage(browser, { w: W, h: H });
  if (mode !== 'reload') {
    await P.pg.goto(buildUrl(base, { render: 1, shot: shot.id, fps, ...q }), { waitUntil: 'load', timeout: timeoutMs }); await ready(P.pg);
    const hasRA = await P.pg.evaluate(() => typeof window.renderAt === 'function');
    if (mode === 'auto') mode = hasRA ? 'renderat' : 'reload';
  }
  log(`mode ${mode}; t_k=${tOf(k).toFixed(4)} t_k-1=${tOf(k - 1).toFixed(4)}`);
  if (mode === 'renderat') {
    await fixViewport(P.pg, { w: W, h: H });
    for (let i = 0; i <= warmup; i++) await P.pg.evaluate((t) => window.renderAt(t), tOf(k));
    fs.writeFileSync(f('cold'), await capture(P.cdp, { w: W, h: H }));
    await P.pg.evaluate((t) => window.renderAt(t), tOf(k));
    fs.writeFileSync(f('again'), await capture(P.cdp, { w: W, h: H }));
    await P.pg.close();
    P = await openPage(browser, { w: W, h: H });
    await P.pg.goto(buildUrl(base, { render: 1, shot: shot.id, fps, ...q }), { waitUntil: 'load', timeout: timeoutMs }); await ready(P.pg); await fixViewport(P.pg, { w: W, h: H });
    for (let i = 0; i <= warmup; i++) await P.pg.evaluate((t) => window.renderAt(t), tOf(k - 1));
    await P.pg.evaluate((t) => window.renderAt(t), tOf(k));
    fs.writeFileSync(f('after'), await capture(P.cdp, { w: W, h: H }));
  } else {
    // fallback: camera at frame k via ?cam=, virtual clock (see render.mjs). cold = load, clock set straight to t_k;
    // after = second load, clock at t_{k-1} first, then t_k (history differs, camera identical); again = one more t_k draw.
    await P.pg.close(); P = await openPage(browser, { w: W, h: H });
    const vc = !A['real-clock'];
    if (vc) await installVClock(P.pg, { epochMs: epochOf(doc), seed: +(A.seed ?? 1) });
    const at = async (t) => { if (vc) await P.pg.evaluate((ms, n) => { window.__vset(ms); window.__vstep(n, 0); }, t * 1000, Math.max(1, warmup)); else await settle(P.pg); };
    const load = async () => { await P.pg.goto(camUrl(tOf(k)), { waitUntil: 'load', timeout: timeoutMs });
      if (vc) { if (!(await pumpUntilReady(P.pg, { timeoutMs }))) throw new Error('ready timeout'); if (q.w) await P.pg.evaluate((w) => { const b = document.querySelector(`[data-w="${w}"]`); b && b.click(); }, q.w); } else await ready(P.pg);
      await fixViewport(P.pg, { w: W, h: H }); };
    await load(); await at(tOf(k));
    fs.writeFileSync(f('cold'), await capture(P.cdp, { w: W, h: H }));
    await at(tOf(k));
    fs.writeFileSync(f('again'), await capture(P.cdp, { w: W, h: H }));
    await load(); await at(tOf(k - 1)); await at(tOf(k));
    fs.writeFileSync(f('after'), await capture(P.cdp, { w: W, h: H }));
    mode = vc ? 'reload+vclock' : 'reload';
  }
  if (P.errs.length) log('page errors:', P.errs.slice(0, 5));
} finally { await browser.close().catch(() => {}); }

const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
let ok = true; const lines = [];
for (const [b, lab] of [['after', 'seek (cold k vs k after k-1)'], ['again', 'repeat (k twice, same page)']]) {
  const r = spawnSync(py, [path.join(HERE, 'imgdiff.py'), f('cold'), f(b), '--heat', f(`heat_${b}`), '--label', lab,
    '--max-mean', String(A['max-mean'] ?? 0.5), '--max-frac', String(A['max-frac'] ?? 0.001)], { encoding: 'utf8' });
  process.stdout.write(r.stdout + (r.stderr || '')); lines.push(r.stdout.trim());
  if (r.status !== 0) ok = false;
}
fs.writeFileSync(path.join(A.out, `seek_${shot.id}_k${k}.json`), JSON.stringify({ mode, shot: shot.id, k, fps, size: [W, H], results: lines.map((l) => { try { return JSON.parse(l); } catch { return l; } }) }, null, 1));
console.log((ok ? 'PASS' : 'FAIL') + ` seek check (${mode})` + (mode.startsWith('reload') ? ' [fallback: camera fixed at frame k via ?cam=; tests clock-history dependence and load-to-load determinism]' : ''));
process.exit(ok ? 0 : 1);
