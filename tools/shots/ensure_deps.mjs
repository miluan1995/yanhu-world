// Ensure tools/shots dependencies are installed with a persistent tool-cache mirror
// and retries to prevent transient npm registry 404/network flakes on self-hosted runners.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function computeDepsHash(pkgText) {
  return crypto.createHash('sha256').update(pkgText, 'utf8').digest('hex').slice(0, 12);
}

function isLinkTo(linkPath, targetPath) {
  try {
    const st = fs.lstatSync(linkPath);
    if (!st.isSymbolicLink()) return false;
    return path.resolve(path.dirname(linkPath), fs.readlinkSync(linkPath)) === path.resolve(targetPath);
  } catch {
    return false;
  }
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function ensureShotsDeps(shotsDir = path.dirname(fileURLToPath(import.meta.url))) {
  const pkgPath = path.join(shotsDir, 'package.json');
  const pkgText = fs.readFileSync(pkgPath, 'utf8');
  const hash = computeDepsHash(pkgText);
  const cacheRoot = process.env.RUNNER_TOOL_CACHE || os.tmpdir();
  const cacheDir = path.join(cacheRoot, 'yw-shots-nm', hash);
  const cachedNm = path.join(cacheDir, 'node_modules');
  const marker = path.join(cachedNm, 'puppeteer', 'package.json');

  let cacheHit = fs.existsSync(marker);
  if (!cacheHit) {
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(path.join(cacheDir, 'package.json'), pkgText, 'utf8');
    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        execSync('npm install --prefer-offline --no-audit --no-fund', { cwd: cacheDir, stdio: 'inherit' });
        if (!fs.existsSync(marker)) throw new Error(`Missing marker after install: ${marker}`);
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`shots-deps: install attempt ${attempt}/3 failed (${err?.message || err})`);
        if (attempt < 3) sleepSync(5000);
      }
    }
    if (lastErr) throw lastErr;
  }

  const localNm = path.join(shotsDir, 'node_modules');
  if (!isLinkTo(localNm, cachedNm)) {
    fs.rmSync(localNm, { recursive: true, force: true });
    fs.symlinkSync(cachedNm, localNm, os.platform() === 'win32' ? 'junction' : 'dir');
  }

  console.log(`shots-deps: ${cacheHit ? 'cache hit' : 'installed'} ${hash} (${cacheDir})`);
  return { hash, cacheDir, cacheHit };
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  ensureShotsDeps();
}
