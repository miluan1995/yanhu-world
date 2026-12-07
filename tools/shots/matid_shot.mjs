#!/usr/bin/env node
// matid_shot.mjs — render a shot AND its material-id mask, for the palette attribution.
//
// The app exposes window.__yhMatIdCapture() when ?matid=1 is on (app/src/matid.js): it renders one
// extra pass into its own render target and returns a PNG whose R byte is the surface id, plus the
// legend {id -> surface}. The main framebuffer, the gate shots and the draw accounting are untouched.
//
// usage: (cd tools/shots) node matid_shot.mjs BASE_URL OUT_DIR [W H] [EXTRA_QUERY] [SHOT_ID]
//        node matid_shot.mjs http://127.0.0.1:4317/ out 640 360 "" causeway_noon
//
// Writes OUT_DIR/<shot>.png, OUT_DIR/<shot>_matid.png, OUT_DIR/<shot>_legend.json.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';

const [base, out, W = '1024', H = '576', extra = '', shotId = ''] = process.argv.slice(2);
if (!base || !out) { console.error('usage: node matid_shot.mjs BASE_URL OUT_DIR [W H] [EXTRA] [SHOT_ID]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const SHOTS = new URL('./shots.json', import.meta.url);
const list = fs.existsSync(SHOTS) ? JSON.parse(fs.readFileSync(SHOTS)) : [];
const shot = shotId ? list.find(s => s.name + '_' + s.t === shotId) : null;

const swArgs = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const GPU = process.env.SHOT_GPU === '1';
const gpuArgs = ['--no-sandbox', '--use-gl=angle', '--use-angle=' + (process.env.SHOT_GPU_ANGLE || 'd3d11'), '--enable-gpu',
  '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
const args = GPU ? gpuArgs : swArgs;
const SOFT = /swiftshader|llvmpipe|softpipe|software|microsoft basic render|warp/i;

const probe = async (b) => {
  const p = await b.newPage();
  try {
    return await p.evaluate(() => {
      const c = document.createElement('canvas');
      const g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return 'no-webgl';
      const e = g.getExtension('WEBGL_debug_renderer_info');
      return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) + ' | ' + g.getParameter(e.UNMASKED_VENDOR_WEBGL) : g.getParameter(g.RENDERER);
    });
  } finally { await p.close().catch(() => { }); }
};

const launch = async () => {
  const o = { protocolTimeout: 900000, args };
  if (!GPU) return { b: await puppeteer.launch({ ...o, headless: 'shell' }), renderer: await probe(await puppeteer.launch({ ...o, headless: 'shell' })).catch(() => '') };
  for (; ;) {
    const b = await puppeteer.launch({ ...o, headless: true });
    const renderer = await probe(b);
    if (!SOFT.test(renderer) && renderer !== 'no-webgl') return { b, renderer };
    await b.close().catch(() => { });
    throw Object.assign(new Error('GPU mode requested but WebGL renderer is software: ' + renderer), { soft: renderer });
  }
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const METEO = JSON.stringify({ current: { temperature_2m: 10, weather_code: 0, cloud_cover: 10, visibility: 20000, precipitation: 0, snowfall: 0 } });

const b = await puppeteer.launch({ protocolTimeout: 900000, args, headless: GPU ? true : 'shell' });
const rec = { ok: false, shot: shotId || null };
try {
  const renderer = await probe(b);
  rec.renderer = renderer;
  const p = await b.newPage();
  await p.setViewport({ width: +W, height: +H });
  const logs = [];
  p.on('console', m => logs.length < 40 && logs.push(m.type() + ': ' + m.text().slice(0, 200)));
  p.on('pageerror', e => logs.push('ERR ' + e.message));
  await p.setRequestInterception(true);
  p.on('request', (q) => {
    const u = q.url();
    if (!/open-meteo\.com/.test(u)) return q.continue();
    const body = /air-quality/.test(u) ? { current: { aerosol_optical_depth: null, dust: null } }
      : { current: { temperature_2m: 10, weather_code: 0, cloud_cover: 10, visibility: 20000, precipitation: 0, snowfall: 0 } };
    q.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });

  const cam = shot ? shot.cam : '';
  const t = shot ? shot.t : 'noon';
  // MATID_QUERY overrides the whole query (e.g. a city-view render without ?sl=1)
  const qs = process.env.MATID_QUERY || ('sl=1&t=' + t + '&gi=0&matid=1&calsync=1' + (cam ? '&cam=' + cam : '') + (shot && shot.x ? shot.x : '') + (extra ? '&' + extra.replace(/^[?&]/, '') : ''));
  const url = base + (base.includes('?') ? '&' : '?') + qs;
  rec.url = url;
  await p.goto(url, { waitUntil: 'load', timeout: 300000 });

  const waitF = async (n, max) => { const s0 = Date.now(); while (Date.now() - s0 < max) { if (await p.evaluate(() => window.__frames || 0) >= n) return true; await sleep(1000); } return false; };
  rec.frames2 = await waitF(2, 600000);
  const f0 = await p.evaluate(() => window.__frames || 0);
  await p.evaluate(() => { const c = document.querySelector('[data-w="clear"]'); if (c) c.click(); });
  rec.settled = await waitF(f0 + 3, 600000);
  { const s0 = Date.now(); while (Date.now() - s0 < 180000 && await p.evaluate(() => window.__yhCalBusy || 0)) await sleep(1000); }

  const name = shotId || 'shot';
  // canvas grab: ask the app for the finished frame inside its own render tick (main.js). Reliable even
  // when the compositor never goes idle; falls back to the normal screenshot below.
  try { await p.evaluate(() => { window.__yhGrabCanvas = true; }); } catch (e) { }
  { const s0 = Date.now(); while (Date.now() - s0 < 120000) { const d = await p.evaluate(() => window.__yhCanvasData || null); if (d) { break; } await sleep(2000); } }
  const grabbed = await p.evaluate(() => window.__yhCanvasData || null);
  if (grabbed) {
    fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(grabbed.split(',')[1], 'base64'));
    rec.png = path.join(out, name + '.png');
    rec.png_source = 'canvas-grab';
  }
  // the id mask first: it comes out of a render target, so it works even when the compositor is too
  // busy to produce a screenshot (heavy software-GL views)
  const cap = await p.evaluate(() => (window.__yhMatIdCapture ? window.__yhMatIdCapture() : null));
  if (!cap || !cap.png) { rec.error = 'no matid capture (' + (cap ? 'null png' : 'window.__yhMatIdCapture missing') + ')'; }
  else {
    fs.writeFileSync(path.join(out, name + '_matid.png'), Buffer.from(cap.png.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(out, name + '_legend.json'), JSON.stringify({ legend: cap.legend, size: cap.size, surfaces: cap.surfaces, transparent_surfaces: cap.transparent_surfaces || [], include_transparent: !!cap.include_transparent }, null, 1));
    rec.matid = path.join(out, name + '_matid.png');
    rec.legend = path.join(out, name + '_legend.json');
    rec.surfaces = cap.surfaces;
    rec.mask_size = cap.size;
    rec.ok = true;
  }
  if (!rec.png) try {
    await p.screenshot({ path: path.join(out, name + '.png'), timeout: 300000 });
    rec.png = path.join(out, name + '.png');
    rec.png_source = 'screenshot';
  } catch (e) { rec.png_error = String(e).slice(0, 200); }
  rec.draw = await p.evaluate(() => window.__yhDraw || null);
  rec.logs = logs.slice(-10);
} catch (e) {
  rec.error = String(e).slice(0, 500);
}
console.log(JSON.stringify(rec));
await b.close().catch(() => { });
process.exit(rec.ok ? 0 : 1);
