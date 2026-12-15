// veg-trees6 lookdev shots (own code, MIT like the repo). SwiftShader, own user-data-dir so the process is identifiable.
// usage: node _trees6_shots.mjs OUT_DIR id[,id…]   id = sp_age_season_cam_t (e.g. yinxing_mature_autumn_n10_noon)   env PORT (default 5176)
import puppeteer from 'puppeteer'; import fs from 'node:fs';
const [out, list] = [process.argv[2], process.argv[3].split(',')]; fs.mkdirSync(out, { recursive: true });
const port = process.env.PORT || 5176, W = +(process.env.W || 1280), Hh = +(process.env.H || 720);
const b = await puppeteer.launch({ headless: true, executablePath: '/usr/bin/chromium', protocolTimeout: 900000, userDataDir: '/tmp/trees6-chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const sf = `${out}/stats.json`, res = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf)) : {};
for (const id of list) { const [sp, age, season, cam, t] = id.split('_'); const p = await b.newPage(); await p.setViewport({ width: W, height: Hh });
  const logs = []; p.on('console', m => logs.push(m.text().slice(0, 300))); p.on('pageerror', e => logs.push('ERR ' + e.message));
  const t0 = Date.now(); await p.goto(`http://127.0.0.1:${port}/trees6lab.html?sp=${sp}&age=${age}&season=${season}&cam=${cam}&t=${t || 'noon'}${process.env.EXTRA || ''}`, { timeout: 600000 });
  await p.waitForFunction('window.__done', { timeout: 600000, polling: 1000 }).catch(() => logs.push('TIMEOUT')); await p.screenshot({ path: `${out}/${id}.png` });
  res[id] = { ...(await p.evaluate(() => window.__stats)), s: (Date.now() - t0) / 1000, logs: logs.filter(l => !/vite/.test(l)).slice(0, 6) }; console.log(id, JSON.stringify(res[id])); await p.close();
  fs.writeFileSync(sf, JSON.stringify(res, null, 1)); }
await b.close();
