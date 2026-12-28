// Browser integration test: actual streets.js and real F1 GLBs, with injected
// three consecutive HTTP 503 failures for each LOD (one full retry batch).
// Run Vite dev and build F1 first (tools/streets/build.sh); install puppeteer
// as for tools/shots/shots.mjs, or provide PUPPETEER_MODULE and CHROMIUM_PATH.
import assert from 'node:assert/strict';
const { default: puppeteer } = await import(process.env.PUPPETEER_MODULE || 'puppeteer');
const browser = await puppeteer.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox'], headless: true,
});
try {
  const page = await browser.newPage();
  const requests = new Map(), injected = new Map(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (!path.includes('/data/streets/blocks/') || !path.endsWith('.glb')) return req.continue();
    requests.set(path, (requests.get(path)||0)+1);
    if ((injected.get(path)||0) < 3) {
      injected.set(path,(injected.get(path)||0)+1);
      return req.respond({status:503, body:'injected transient failure'});
    }
    return req.continue();
  });
  await page.goto((process.argv[2] || 'http://127.0.0.1:4173') + '/test/fixtures/stream-recovery.html?kit=0');
  await page.waitForFunction(() => window.fixture, {timeout:30000});
  const paths = await page.evaluate(() => fixture.files);
  await page.waitForFunction(() => fixture.status().tris > 0 && fixture.status().busy === 0, {timeout:30000});
  const far = await page.evaluate(() => fixture.status());
  assert.equal(far.lod0.length,0);
  assert.equal(requests.get('/data/streets/blocks/'+paths.lod1),4);
  await page.evaluate(() => fixture.near());
  await page.waitForFunction(() => fixture.status().lod0.length === 1 && fixture.status().busy === 0, {timeout:30000});
  const near = await page.evaluate(() => fixture.status());
  assert.ok(near.tris > far.tris);
  assert.equal(requests.get('/data/streets/blocks/'+paths.lod0),4);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ result:'PASS', segment:paths, far, near, requests:Object.fromEntries(requests), injected:Object.fromEntries(injected), errors },null,2));
} finally { await browser.close(); }
