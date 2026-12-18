// veg-kit-4 groundlab shots: node _groundlab_shots.mjs OUT cam_t[,cam_t…]   (EXTRA='&gr5=1' env for the on set). SwiftShader.
import puppeteer from 'puppeteer'; import fs from 'node:fs';
const [out, list] = [process.argv[2], process.argv[3].split(',')]; fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ headless: true, executablePath: '/usr/bin/chromium', protocolTimeout: 900000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = fs.existsSync(`${out}/stats.json`) ? JSON.parse(fs.readFileSync(`${out}/stats.json`)) : {};
for (const id of list) { const [cam, t] = id.split('_'); const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
  const logs = []; p.on('console', m => logs.push(m.text().slice(0, 200))); p.on('pageerror', e => logs.push('ERR ' + e.message));
  const t0 = Date.now(); await p.goto(`http://127.0.0.1:5173/groundlab.html?cam=${cam}&t=${t}${process.env.EXTRA || ''}`, { timeout: 600000 });
  await p.waitForFunction('window.__done', { timeout: 600000, polling: 1000 }); await p.screenshot({ path: `${out}/${id}.png` });
  res[id] = { ...(await p.evaluate(() => window.__stats)), s: (Date.now() - t0) / 1000, glErrors: logs.filter(l => /GL_INVALID|GL ERROR|WebGL: |CONTEXT_LOST/i.test(l)).length, logs: logs.slice(0, 8) }; console.log(id, JSON.stringify(res[id])); await p.close(); }
fs.writeFileSync(`${out}/stats.json`, JSON.stringify(res, null, 1)); await b.close();
