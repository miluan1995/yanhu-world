// gate_render.mjs - gate-v2 GPU side (ci-gate-v2.yml, job render on the self-hosted gpu3070 runner). Own code, MIT like the repo.
//
// usage: node gate_render.mjs prep|prefetch|render
//   prep      shot harness in a persistent folder on the runner; npm install only when package.json changed
//   prefetch  fill the runner's content-addressed cache (CAS) with what the shots will likely read: blobs already on the
//             runner (an earlier shots.yml dist in the workspace), then the hot list (paths the last runs requested) and
//             index.html + assets/ from the pack zip by HTTP Range. Hard time budget (PREFETCH_S, default 270 s) -
//             what is not fetched now is fetched lazily by the server in `render`.
//   render    serve base and candidate dist straight from the CAS (127.0.0.1:4341 / :4342; a blob missing from the CAS is
//             pulled from the pack zip on first request) and run tools/shots/shots.mjs three times on the same GPU:
//               base     (shots + flag shots, flags off)
//               cand     (same list, flags off)            -> layer a: FLIP vs base, errors, draw/tri/texture deltas
//               cand_on  (flag shots, with the flags)      -> layer b: off/on contact sheet (judged by eye, not here)
//             Output: OUT/{base,cand,cand_on}/<shot>.png + timing.json, OUT/config.json, OUT/render_meta.json.
//
// Why: the gpu3070 PC reads GitHub artifact storage at ~37 KB/s (2026-12-06: a 66 MB dist took 30 min). Base and candidate
// share ~99 % of their bytes and most of a dist is never read by the gate shots, so whole-dist downloads are never needed.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const H = path.resolve(HERE, '..');   // harness root: manifest.json, config.json, shots/, gate/
const CACHE = path.join(process.env.GATE_CACHE || process.env.RUNNER_TOOL_CACHE || os.tmpdir(), 'yw-gatev2');
const CAS = path.join(CACHE, 'cas');
const OUT = path.resolve(process.env.GATE_OUT || 'out');
const cfg = JSON.parse(fs.readFileSync(path.join(H, 'config.json'), 'utf8'));
const man = JSON.parse(fs.readFileSync(path.join(H, 'manifest.json'), 'utf8'));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const casPath = (sha) => path.join(CAS, sha.slice(0, 2), sha);
const have = (sha) => fs.existsSync(casPath(sha));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(CAS, { recursive: true });
const stats = { seeded: 0, seeded_bytes: 0, prefetched: 0, prefetched_bytes: 0, lazy: 0, lazy_bytes: 0, lazy_s: 0, ranges: 0, cache_hits: 0 };
const statsFile = path.join(CACHE, 'last_stats.json');

function putCas(sha, buf) {
  const h = crypto.createHash('sha256').update(buf).digest('hex');
  if (h !== sha) throw new Error(`sha mismatch for ${sha.slice(0, 12)} (got ${h.slice(0, 12)})`);
  const p = casPath(sha); fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = p + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, p);
}

// ---------- pack zip over HTTP Range ----------
const Z = { url: null, size: 0, entries: null };
async function gh(p, opt = {}) {
  const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${p}`, { redirect: 'manual', ...opt,
    headers: { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' } });
  return r;
}
async function resolveUrl() {
  if (process.env.PACK_URL) { Z.url = process.env.PACK_URL; const h = await fetch(Z.url, { headers: { range: 'bytes=0-0' } }); Z.size = +(h.headers.get('content-range') || '/0').split('/')[1]; return; }   // local test
  const name = process.env.PACK_NAME;
  const r = await gh(`actions/runs/${process.env.GITHUB_RUN_ID}/artifacts?name=${encodeURIComponent(name)}&per_page=5`);
  const j = await r.json(); const a = (j.artifacts || [])[0]; if (!a) throw new Error(`artifact ${name} not found (${r.status})`);
  const z = await gh(`actions/artifacts/${a.id}/zip`); const loc = z.headers.get('location');
  if (!loc) throw new Error(`artifact ${a.id} zip: no redirect (${z.status})`);
  Z.url = loc; Z.size = a.size_in_bytes;
}
async function range(a, b, tries = 4) {
  for (let i = 0; ; i++) {
    const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 180000);
    try {
      if (!Z.url) await resolveUrl();
      const r = await fetch(Z.url, { headers: { range: `bytes=${a}-${b}` }, signal: ac.signal });
      if (r.status === 403 || r.status === 404) { Z.url = null; throw new Error('url expired ' + r.status); }
      if (r.status !== 206 && r.status !== 200) throw new Error('range status ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer()); stats.ranges++;
      if (r.status === 200) return buf.subarray(a, b + 1);
      const cr = r.headers.get('content-range') || ''; const tot = +cr.split('/')[1]; if (tot) Z.size = tot;
      return buf;
    } catch (e) { if (i + 1 >= tries) throw e; log('range retry', a, b, String(e).slice(0, 120)); await sleep(2000 * (i + 1)); }
    finally { clearTimeout(to); }
  }
}
async function openZip() {
  if (Z.entries) return;
  await resolveUrl();
  const tailN = Math.min(Z.size, 65536 + 22 + 4096); const tail = await range(Z.size - tailN, Z.size - 1);
  let e = -1; for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('zip: no end of central directory');
  let n = tail.readUInt16LE(e + 10), cdSize = tail.readUInt32LE(e + 12), cdOff = tail.readUInt32LE(e + 16);
  if (cdOff === 0xffffffff || n === 0xffff) {   // zip64
    const L = e - 20; if (tail.readUInt32LE(L) !== 0x07064b50) throw new Error('zip64 locator missing');
    const z64 = Number(tail.readBigUInt64LE(L + 8)); const zb = await range(z64, z64 + 55);
    n = Number(zb.readBigUInt64LE(32)); cdSize = Number(zb.readBigUInt64LE(40)); cdOff = Number(zb.readBigUInt64LE(48)); }
  const tailStart = Z.size - tailN;
  const cd = cdOff >= tailStart ? tail.subarray(cdOff - tailStart, cdOff - tailStart + cdSize) : await range(cdOff, cdOff + cdSize - 1);
  const ent = new Map(); let o = 0;
  for (let k = 0; k < n && o < cd.length; k++) {
    if (cd.readUInt32LE(o) !== 0x02014b50) throw new Error('zip: bad central entry at ' + o);
    const method = cd.readUInt16LE(o + 10); let csize = cd.readUInt32LE(o + 20), usize = cd.readUInt32LE(o + 24);
    const nl = cd.readUInt16LE(o + 28), xl = cd.readUInt16LE(o + 30), cl = cd.readUInt16LE(o + 32); let off = cd.readUInt32LE(o + 42);
    const name = cd.toString('utf8', o + 46, o + 46 + nl);
    let x = o + 46 + nl; const xe = x + xl;
    while (x + 4 <= xe) { const id = cd.readUInt16LE(x), sz = cd.readUInt16LE(x + 2); if (id === 1) { let q = x + 4;
      if (usize === 0xffffffff) { usize = Number(cd.readBigUInt64LE(q)); q += 8; } if (csize === 0xffffffff) { csize = Number(cd.readBigUInt64LE(q)); q += 8; }
      if (off === 0xffffffff) { off = Number(cd.readBigUInt64LE(q)); q += 8; } } x += 4 + sz; }
    ent.set(name, { method, csize, usize, off, nl, xl }); o = xe + cl;
  }
  Z.entries = ent; log(`pack zip: ${ent.size} entries, ${(Z.size / 1e6).toFixed(1)} MB`);
}
function inflate(e, buf, at) {   // buf holds the local header of e at offset `at`
  if (buf.readUInt32LE(at) !== 0x04034b50) throw new Error('zip: bad local header');
  const s = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28); if (s + e.csize > buf.length) return null;
  const d = buf.subarray(s, s + e.csize); return e.method === 0 ? Buffer.from(d) : zlib.inflateRawSync(d);
}
const inflight = new Map();
// fetch blobs (sha list) from the pack; neighbouring entries are merged into one Range request (gap <= 64 KB, <= 4 MB)
async function fetchBlobs(shas, deadline = Infinity, kind = 'prefetched') {
  await openZip();
  const list = [...new Set(shas)].filter((s) => !have(s)).map((s) => [s, Z.entries.get('b/' + s)]).filter(([, e]) => e).sort((a, b) => a[1].off - b[1].off);
  const runs = []; let cur = null;
  for (const [s, e] of list) { const end = e.off + 30 + e.nl + e.xl + 512 + e.csize;
    if (cur && e.off - cur.b <= 65536 && end - cur.a <= 4 << 20) { cur.b = Math.max(cur.b, end); cur.items.push([s, e]); }
    else runs.push(cur = { a: e.off, b: end, items: [[s, e]] }); }
  let got = 0;
  for (const r of runs) {
    if (Date.now() > deadline) break;
    const buf = await range(r.a, Math.min(r.b, Z.size - 1));
    for (const [s, e] of r.items) { let data = inflate(e, buf, e.off - r.a);
      if (!data) { const one = await range(e.off, Math.min(e.off + 30 + e.nl + 65535 + e.csize, Z.size - 1)); data = inflate(e, one, 0); }
      putCas(s, data); got++; stats[kind]++; stats[kind + '_bytes'] += data.length; }
  }
  return { want: list.length, got };
}
async function blob(sha) {   // lazy path for the server
  if (have(sha)) { stats.cache_hits++; return; }
  if (!inflight.has(sha)) inflight.set(sha, (async () => { const t0 = Date.now(); await fetchBlobs([sha], Infinity, 'lazy'); stats.lazy_s += (Date.now() - t0) / 1000; })().finally(() => inflight.delete(sha)));
  return inflight.get(sha);
}

// ---------- hot list (paths the gate shots requested in earlier runs) ----------
const hotFile = path.join(CACHE, 'hot.json');
const readHot = () => { try { return JSON.parse(fs.readFileSync(hotFile, 'utf8')); } catch { return []; } };
const requested = new Set();

// ---------- servers ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2' };
function serve(side, port) {
  const m = man[side];
  const srv = http.createServer(async (q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/+/, ''); if (p === '' || p.endsWith('/')) p += 'index.html';
    const e = m[p]; if (!e) { r.writeHead(404); return r.end(); }
    requested.add(p);
    try { await blob(e[0]); } catch (err) { log('lazy fetch failed', p, String(err).slice(0, 160)); r.writeHead(502); return r.end(); }
    r.writeHead(200, { 'content-type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'content-length': e[1] });
    fs.createReadStream(casPath(e[0])).pipe(r);
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok(srv)));
}

// ---------- shot harness dir (persistent, npm install once per package.json) ----------
const pkg = fs.readFileSync(path.join(H, 'shots', 'package.json'));
const SH = path.join(CACHE, 'shots-' + crypto.createHash('sha1').update(pkg).digest('hex').slice(0, 10));

async function prep() {
  fs.mkdirSync(SH, { recursive: true });
  for (const f of ['package.json', 'shots.mjs', 'shots.json']) fs.copyFileSync(path.join(H, 'shots', f), path.join(SH, f));
  if (fs.existsSync(path.join(SH, 'node_modules', 'puppeteer', 'package.json'))) { log('harness ready (cached node_modules)', SH); return; }
  log('npm install in', SH);
  execSync('npm install --no-audit --no-fund', { cwd: SH, stdio: 'inherit', env: { ...process.env, PUPPETEER_SKIP_DOWNLOAD: 'true' } });
}

async function prefetch() {
  const t0 = Date.now(), deadline = t0 + (+process.env.PREFETCH_S || 270) * 1000;
  const want = new Set([...Object.values(man.base), ...Object.values(man.cand)].map((v) => v[0]));
  // 1. blobs already on this machine: a dist left in the workspace by an earlier shots.yml / ci-gate job
  for (const d of [path.join(process.env.GITHUB_WORKSPACE || '.', 'dist')]) {
    if (!fs.existsSync(d)) continue; const walk = (x) => { for (const f of fs.readdirSync(x, { withFileTypes: true })) { const p = path.join(x, f.name);
      if (f.isDirectory()) walk(p); else { const buf = fs.readFileSync(p); const sha = crypto.createHash('sha256').update(buf).digest('hex');
        if (want.has(sha) && !have(sha)) { putCas(sha, buf); stats.seeded++; stats.seeded_bytes += buf.length; } } } };
    try { walk(d); } catch (e) { log('seed walk', String(e).slice(0, 120)); } }
  const missing = [...want].filter((s) => !have(s));
  log(`cache: ${want.size - missing.length}/${want.size} blobs present (seeded ${stats.seeded} from workspace dist), missing ${missing.length}`);
  // 2. hot list + entry files, both sides
  const hot = new Set([...readHot(), 'index.html']); const pri = [];
  for (const side of ['base', 'cand']) for (const [p, [sha]] of Object.entries(man[side])) if ((hot.has(p) || p.startsWith('assets/')) && !have(sha)) pri.push(sha);
  let res = { want: 0, got: 0 };
  if (pri.length) { try { res = await fetchBlobs(pri, deadline); } catch (e) { log('prefetch error (render fetches lazily):', String(e).slice(0, 200)); } }
  const left = [...want].filter((s) => !have(s)).length;
  log(`prefetch: ${res.got}/${res.want} priority blobs, ${(stats.prefetched_bytes / 1e6).toFixed(2)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s; ${left} blobs not cached (lazy)`);
  fs.writeFileSync(statsFile, JSON.stringify({ prefetch: { ...stats, s: (Date.now() - t0) / 1000, missing_after: left, hot: hot.size } }));
}

function runShots(set, port, ids, extra) {
  return new Promise((ok) => {
    const out = path.join(OUT, set); fs.mkdirSync(out, { recursive: true });
    log(`render ${set}: ${ids.length} shots, extra '${extra}'`);
    const c = spawn(process.execPath, ['shots.mjs', `http://127.0.0.1:${port}/`, out, '1024', '576', extra], { cwd: SH, stdio: 'inherit',
      env: { ...process.env, ONLY: ids.join(','), SHOT_GPU: process.env.SHOT_GPU ?? '1', SHOT_METRICS: '1' } });
    current = c; c.on('exit', (code) => { current = null; ok(code ?? 1); });
  });
}
let current = null;
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) process.on(sig, () => { log('got', sig, '- killing shots.mjs + browser');
  try { if (current) { if (os.platform() === 'win32') execSync(`taskkill /pid ${current.pid} /T /F`, { stdio: 'ignore' }); else current.kill('SIGKILL'); } } catch {}
  process.exit(130); });

async function render() {
  await prep();
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'config.json'), JSON.stringify(cfg, null, 1));
  const shots = cfg.shots, fshots = cfg.flags ? cfg.flag_shots : [];
  const ab = [...new Set([...shots, ...fshots])];
  const s1 = await serve('base', 4341), s2 = await serve('cand', 4342);
  const t0 = Date.now(), codes = {};
  codes.base = await runShots('base', 4341, ab, '');
  codes.cand = await runShots('cand', 4342, ab, '');
  if (fshots.length) codes.cand_on = await runShots('cand_on', 4342, fshots, cfg.flags);
  s1.close(); s2.close();
  let pre = {}; try { pre = JSON.parse(fs.readFileSync(statsFile, 'utf8')).prefetch || {}; } catch {}
  const hot = [...new Set([...requested, ...readHot()])].slice(0, 5000); fs.writeFileSync(hotFile, JSON.stringify(hot));
  const meta = { runner: os.hostname(), platform: os.platform(), cache: CACHE, render_s: (Date.now() - t0) / 1000, exit: codes, prefetch: pre,
    lazy: { blobs: stats.lazy, mb: +(stats.lazy_bytes / 1e6).toFixed(2), s: +stats.lazy_s.toFixed(1), ranges: stats.ranges, cache_hits: stats.cache_hits }, requested_paths: requested.size };
  fs.writeFileSync(path.join(OUT, 'render_meta.json'), JSON.stringify(meta, null, 1));
  log('render done', JSON.stringify(meta));
  process.exit(Object.values(codes).some((c) => c === 3) ? 3 : 0);   // 3 = shots.mjs found software GL (wrong renderer) - fatal; other failures show as missing shots in compare
}

async function serveOnly() { await serve('base', 4341); await serve('cand', 4342); log('serving base :4341, cand :4342 (debug)'); }
const cmd = process.argv[2];
({ prep, prefetch, render, serve: serveOnly })[cmd]?.().catch((e) => { console.error('::error::' + String(e && e.stack || e).slice(0, 800)); process.exit(1); })
  ?? (console.error('usage: gate_render.mjs prep|prefetch|render'), process.exit(2));
