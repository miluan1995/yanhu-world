#!/usr/bin/env node
/**
 * yanhu-world --stage release batch optimizer for all 12 Wave 1-3 AAA Hero GLBs.
 * Produces:
 *   - LOD0 (Meshopt + 1024px WebP, target 1-3 MB): replaces app/public/models/wave{1,2,3}/*_hero.glb
 *   - LOD1 (Simplify ~30% + Meshopt + 512px WebP, target <1 MB): app/public/models/wave{1,2,3}/*_lod1.glb
 * Backs up untouched 2K PNG Lookdev originals to intermediate/hero_lookdev_originals/ first.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const BASE_MODELS = '/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/yanhu-world/app/public/models';
const BACKUP_DIR = '/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/hero_lookdev_originals';
const WEBP_PY = '/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/gltf_tools/webp_encode.py';

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yanhu_opt_'));

function countTris(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      if (idx) tris += Math.floor(idx.getCount() / 3);
      else {
        const pos = prim.getAttribute('POSITION');
        if (pos) tris += Math.floor(pos.getCount() / 3);
      }
    }
  }
  return tris;
}

function getMinY(doc) {
  let minY = Infinity;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const mn = pos.getMin([0, 0, 0]);
      if (mn[1] < minY) minY = mn[1];
    }
  }
  return minY;
}

function encodeTexturesToWebP(doc, maxDim, colorQ, normalQ) {
  doc.createExtension(EXTTextureWebP).setRequired(true);
  // Detect which textures are used as normal maps so they get higher WebP quality
  const normalTexSet = new Set();
  for (const mat of doc.getRoot().listMaterials()) {
    const nt = mat.getNormalTexture();
    if (nt) normalTexSet.add(nt);
  }
  let idx = 0;
  for (const tex of doc.getRoot().listTextures()) {
    const img = tex.getImage();
    if (!img || img.byteLength === 0) continue;
    const isNormal = normalTexSet.has(tex);
    const q = isNormal ? normalQ : colorQ;
    const inFile = path.join(tmpDir, `in_${idx}.img`);
    const outFile = path.join(tmpDir, `out_${idx}.webp`);
    fs.writeFileSync(inFile, img);
    execFileSync('python3', [WEBP_PY, inFile, outFile, String(maxDim), String(q)]);
    const webpBytes = fs.readFileSync(outFile);
    tex.setImage(new Uint8Array(webpBytes));
    tex.setMimeType('image/webp');
    idx++;
  }
}

const waves = ['wave1', 'wave2', 'wave3'];
const report = [];

for (const w of waves) {
  const dir = path.join(BASE_MODELS, w);
  const bkpWave = path.join(BACKUP_DIR, w);
  fs.mkdirSync(bkpWave, { recursive: true });

  const files = fs.readdirSync(dir).filter(f => f.endsWith('_hero.glb')).sort();
  for (const file of files) {
    const srcLive = path.join(dir, file);
    const srcOrig = path.join(bkpWave, file);
    if (!fs.existsSync(srcOrig)) {
      fs.copyFileSync(srcLive, srcOrig);
    }
    const origSize = fs.statSync(srcOrig).size;

    // --- LOD0 (Meshopt + 1024px WebP) ---
    const doc0 = await io.read(srcOrig);
    const origTris = countTris(doc0);
    await doc0.transform(dedup(), prune());
    encodeTexturesToWebP(doc0, 1024, 82, 88);
    await doc0.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await io.write(srcLive, doc0);
    const lod0Size = fs.statSync(srcLive).size;
    const lod0Tris = countTris(doc0);
    const minY0 = getMinY(doc0);

    // --- LOD1 (Simplify ~30% + Meshopt + 512px WebP) ---
    const lod1File = file.replace('_hero.glb', '_lod1.glb');
    const lod1Path = path.join(dir, lod1File);
    const doc1 = await io.read(srcOrig);
    await doc1.transform(
      dedup(),
      prune(),
      weld({ tolerance: 0.0005 }),
      simplify({ simplifier: MeshoptSimplifier, ratio: 0.30, error: 0.025 })
    );
    encodeTexturesToWebP(doc1, 512, 76, 82);
    await doc1.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await io.write(lod1Path, doc1);
    const lod1Size = fs.statSync(lod1Path).size;
    const lod1Tris = countTris(doc1);

    const row = {
      wave: w,
      file,
      lod1File,
      origMB: +(origSize / 1048576).toFixed(2),
      lod0MB: +(lod0Size / 1048576).toFixed(2),
      lod1MB: +(lod1Size / 1048576).toFixed(2),
      savingPct: +((1 - lod0Size / origSize) * 100).toFixed(1),
      origTris,
      lod0Tris,
      lod1Tris,
      minY: +minY0.toFixed(4),
    };
    report.push(row);
    console.log(
      `[OK] ${w}/${file}: ${row.origMB} MB -> LOD0 ${row.lod0MB} MB (-${row.savingPct}%) | LOD1 ${row.lod1MB} MB (${row.origTris} -> ${row.lod1Tris} tris) | minY=${row.minY}`
    );
  }
}

const totOrig = report.reduce((a, r) => a + r.origMB, 0);
const totLod0 = report.reduce((a, r) => a + r.lod0MB, 0);
const totLod1 = report.reduce((a, r) => a + r.lod1MB, 0);
console.log(`\n=== TOTAL (12 Hero GLBs) ===`);
console.log(`Original Lookdev: ${totOrig.toFixed(2)} MB`);
console.log(`Release LOD0 (Meshopt + 1K WebP): ${totLod0.toFixed(2)} MB (-${((1 - totLod0 / totOrig) * 100).toFixed(1)}%)`);
console.log(`Release LOD1 (Meshopt + 512 WebP + 30%): ${totLod1.toFixed(2)} MB`);

fs.writeFileSync(
  '/working_dir/c_3404746444e6f863/artifacts/file_generation/ttl=63d/intermediate/release_opt_report.json',
  JSON.stringify({ totalOrigMB: +totOrig.toFixed(2), totalLod0MB: +totLod0.toFixed(2), totalLod1MB: +totLod1.toFixed(2), items: report }, null, 2)
);
