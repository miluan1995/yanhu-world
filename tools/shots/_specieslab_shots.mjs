import puppeteer from 'puppeteer'; import fs from 'node:fs';
const [out, list] = [process.argv[2], process.argv[3].split(',')]; fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ headless: true, executablePath: '/usr/bin/chromium', protocolTimeout: 900000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = {};
for (const id of list) { const [cam, ft] = id.split('_'); const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
  const logs = []; p.on('console', m => logs.push(m.text().slice(0, 300))); p.on('pageerror', e => logs.push('ERR ' + e.message));
  const t0 = Date.now(); await p.goto(`http://127.0.0.1:5173/specieslab.html?cam=${cam}&ft=${ft === 'new' ? 1 : 0}&sp=${process.env.SP || 'baila'}`, { timeout: 600000 });
  await p.waitForFunction('window.__done', { timeout: 600000, polling: 1000 }).catch(e => logs.push('TIMEOUT')); await p.screenshot({ path: `${out}/${id}.png` });
  res[id] = { ...(await p.evaluate(() => window.__stats)), s: (Date.now() - t0) / 1000, logs: logs.filter(l => !/vite/.test(l)).slice(0, 6) }; console.log(id, JSON.stringify(res[id])); await p.close(); }
fs.writeFileSync(`${out}/stats.json`, JSON.stringify(res, null, 1)); await b.close();
