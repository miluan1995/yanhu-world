#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PUB_DATA = path.join(ROOT, 'app/public/data');
const BLDGS_PATH = path.join(PUB_DATA, 'buildings.json');
const FACADES_PATH = path.join(PUB_DATA, 'facades.json');

const SRC_10F = process.env.HIGHRISE_10F || 'C:/Users/admin/.gemini/antigravity/brain/bcf4a727-fe30-467c-9d8e-16ebc9622560/scratch/audit_drive/g_task10_qa/10F/highrise_floors_120_v2.json';

const bdata = JSON.parse(fs.readFileSync(BLDGS_PATH, 'utf8'));
const facades = JSON.parse(fs.readFileSync(FACADES_PATH, 'utf8'));
const hr = JSON.parse(fs.readFileSync(SRC_10F, 'utf8'));

if (bdata.b.length !== facades.city.n) {
  throw new Error(`Count mismatch before calibration: buildings=${bdata.b.length} vs facades=${facades.city.n}`);
}

const stats = bdata.b.map((b) => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let sx = 0, sz = 0;
  for (const [px, pz] of b.p) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
    sx += px;
    sz += pz;
  }
  const w = maxX - minX;
  const d = maxZ - minZ;
  return {
    cx: sx / b.p.length,
    cz: sz / b.p.length,
    w,
    d,
    minSide: Math.min(w, d),
    maxSide: Math.max(w, d),
    area: w * d,
  };
});

let calibratedN0 = 0;
const updatedIndices = new Set();

for (const h of hr.buildings || []) {
  const x = Number(h.world_x);
  const z = Number(h.world_z);
  const targetH = Math.max(18, Math.min(108, Number(h.game_render_height_m || 54)));
  if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
  if (Math.hypot(x, z) <= 350) continue; // strict Zhonglou core guard

  let bestIdx = -1;
  let bestArea = -1;
  let bestDist = 1e9;
  for (let i = 0; i < bdata.b.length; i++) {
    if (updatedIndices.has(i)) continue;
    const st = stats[i];
    if (st.minSide < 14.0 || st.maxSide < 20.0) continue;
    const d = Math.hypot(st.cx - x, st.cz - z);
    if (d > 65.0) continue;
    if (st.area > bestArea + 1e-3 || (Math.abs(st.area - bestArea) <= 1e-3 && d < bestDist)) {
      bestArea = st.area;
      bestDist = d;
      bestIdx = i;
    }
  }

  if (bestIdx < 0) continue;
  const b = bdata.b[bestIdx];
  const st = stats[bestIdx];
  const clampedH = Math.min(targetH, st.minSide * 4.2);
  if (clampedH > b.h + 4) {
    const oldH = b.h;
    b.h = +clampedH.toFixed(1);
    updatedIndices.add(bestIdx);
    calibratedN0++;
    console.log(
      `  cal idx=${bestIdx} (${st.cx.toFixed(1)},${st.cz.toFixed(1)}) bbox=${st.w.toFixed(1)}x${st.d.toFixed(1)}m dist=${bestDist.toFixed(1)}m h:${oldH}->${b.h} ratio=${(b.h / st.minSide).toFixed(2)}`,
    );
  }
}

fs.writeFileSync(BLDGS_PATH, JSON.stringify(bdata), 'utf8');
console.log(`10F real-footprint calibration complete: calibratedN0=${calibratedN0}, total=${bdata.b.length} (matches facades=${facades.city.n})`);
