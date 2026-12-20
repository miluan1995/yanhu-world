import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, '..');

test('v10_estates_pack.json: valid sanitized 53-community schema and S4 deduplication IDs', () => {
  const packPath = path.join(APP, 'public/data/v10_estates_pack.json');
  const raw = fs.readFileSync(packPath, 'utf8');
  assert.doesNotMatch(raw, /[\u4e00-\u9fff]/, 'pack must not contain Chinese names/PII');
  assert.doesNotMatch(raw, /"(lat|lon|lng|latitude|longitude)"/i, 'pack must not contain lat/lon');
  const pack = JSON.parse(raw);
  assert.equal(pack.v, 1);
  assert.ok(Array.isArray(pack.communities), 'communities must be array');
  assert.equal(pack.communities.length, 53, `expected 53 communities, got ${pack.communities.length}`);
  const totalBldgs = pack.communities.reduce((s, c) => s + (c.buildings?.length || 0), 0);
  assert.equal(totalBldgs, 1589, `expected 1589 buildings, got ${totalBldgs}`);

  const allExcl = new Set();
  for (const c of pack.communities) {
    assert.match(c.kit, /^kit0[1-6]$/, `unexpected kit ${c.kit} on ${c.id}`);
    for (const s of c.excludeS4 || []) allExcl.add(s);
  }
  assert.equal(allExcl.size, 66, `expected 66 unique S4 deduplication ids, got ${allExcl.size}`);
  for (const sid of ['s4hr-040', 's4hr-041', 's4hr-042', 's4hr-044', 's4hr-064', 's4hr-080', 's4hr-046', 's4hr-000', 's4hr-005']) {
    assert.ok(allExcl.has(sid), `missing expected S4 deduplication id ${sid}`);
  }
  const c00 = pack.communities.find((c) => c.id === 'v10c00');
  assert.ok(c00 && c00.kit === 'kit02' && c00.buildings.length === 174);
  const c04 = pack.communities.find((c) => c.id === 'v10c04');
  assert.ok(c04 && c04.kit === 'kit03' && c04.buildings.length === 24);
  const c05 = pack.communities.find((c) => c.id === 'v10c05');
  assert.ok(c05 && c05.kit === 'kit01' && c05.buildings.length === 52);
  const c14 = pack.communities.find((c) => c.id === 'v10c14');
  assert.ok(c14 && c14.kit === 'kit02' && c14.buildings.length === 15);
});

import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

test('v10_estates all 106 quantized GLBs and 24 Kit01-06 PBR+Emissive WebPs exist within budgets and preserve full 4x4 atlas UVs', async () => {
  await MeshoptDecoder.ready;
  const pack = JSON.parse(fs.readFileSync(path.join(APP, 'public/data/v10_estates_pack.json'), 'utf8'));
  let totalGlbBytes = 0;
  for (const c of pack.communities) {
    for (const [rel, maxBytes] of [[c.lod0, 25_000_000], [c.lod1, 10_000_000]]) {
      const p = path.join(APP, 'public', rel);
      assert.ok(fs.existsSync(p), `missing GLB ${rel}`);
      const buf = fs.readFileSync(p);
      assert.equal(buf.toString('ascii', 0, 4), 'glTF', `${path.basename(p)} bad glTF magic`);
      assert.ok(buf.length > 1024 && buf.length <= maxBytes, `${path.basename(p)} size ${buf.length} exceeds ${maxBytes}`);
      totalGlbBytes += buf.length;

      // Guard against gltfpack -vt 12 shrinking TEXCOORD_0 into cell (0,0) when placeholder mat has no texture
      const jlen = buf.readUInt32LE(12);
      const j = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
      const bin = buf.subarray(20 + jlen + 8);
      const accU = j.accessors[j.meshes[0].primitives[0].attributes.TEXCOORD_0];
      assert.ok(accU, `${path.basename(p)} missing TEXCOORD_0`);
      assert.equal(accU.componentType, 5126, `${path.basename(p)} TEXCOORD_0 must be FLOAT32 (gltfpack -vtf)`);
      const bv = j.bufferViews[accU.bufferView];
      const ext = bv.extensions.EXT_meshopt_compression;
      const dst = new Uint8Array(ext.count * ext.byteStride);
      MeshoptDecoder.decodeGltfBuffer(
        dst,
        ext.count,
        ext.byteStride,
        new Uint8Array(bin.buffer, bin.byteOffset + (ext.byteOffset || 0), ext.byteLength),
        ext.mode,
        ext.filter || 'NONE'
      );
      const f = new Float32Array(dst.buffer);
      let maxU = 0;
      let maxV = 0;
      const cells = new Set();
      for (let i = 0; i < accU.count; i++) {
        const u = f[i * 2];
        const v = f[i * 2 + 1];
        if (u > maxU) maxU = u;
        if (v > maxV) maxV = v;
        cells.add(`${Math.floor(u * 4)},${Math.floor(v * 4)}`);
      }
      assert.ok(maxU >= 0.7 && maxV >= 0.5 && cells.size >= 4, `${path.basename(p)} collapsed UVs: max=(${maxU.toFixed(2)},${maxV.toFixed(2)}) cells=${cells.size}`);
    }
  }
  assert.ok(totalGlbBytes <= 320 * 1024 * 1024, `total V10 GLBs exceed 320 MB: ${totalGlbBytes}`);

  let texBytes = 0;
  for (let k = 1; k <= 6; k++) {
    for (const slot of ['c', 'n', 'mr', 'e']) {
      const name = `v10_kit0${k}_${slot}.webp`;
      const p = path.join(APP, 'public/tex', name);
      assert.ok(fs.existsSync(p), `missing texture ${name}`);
      texBytes += fs.statSync(p).size;
    }
  }
  assert.ok(texBytes <= 1.5 * 1024 * 1024, `Kit01-06 textures too large: ${texBytes}`);
});

test('v10estates wiring in s4highrises.js, main.js, and city.js', () => {
  const s4 = fs.readFileSync(path.join(APP, 'src/modules/s4highrises.js'), 'utf8');
  assert.match(s4, /__v10ExcludeS4/, 's4highrises.js must honor window.__v10ExcludeS4');
  const main = fs.readFileSync(path.join(APP, 'src/main.js'), 'utf8');
  assert.match(main, /v10estates\.js/);
  assert.match(main, /V10EstatesRoot/);
  assert.match(main, /_QPLAY\.get\('v10'\)/);
  assert.match(main, /_v10N0Boxes/, 'main.js must suppress overlapping N0 buildings under V10 communities');
  assert.match(main, /_v10N0Hulls/, 'main.js must suppress stub buildings inside N0 V10 community convex hulls');
  assert.doesNotMatch(main, /_v10Skip\s*=\s*b0\.f\s*!==\s*'zl13'/, 'main.js must also suppress legacy zl13 Zhonglou boxes under v10c17');
  const city = fs.readFileSync(path.join(APP, 'src/city.js'), 'utf8');
  assert.match(city, /'v10_estates'/);
});

test('courtyard & city shard fixes: orphan W8 kit filter, Yuxi east shards, and 115m wholeBuilding clear', async () => {
  const { filterKitPlacements } = await import('../src/modules/wave1_hero_buildings.js');
  const sample = [
    { arch: 'W8_04', bldg_id: 'B04118' },
    { arch: 'W8_05', bldg_id: 'B04118' },
    { arch: 'W8_02', bldg_id: 'B04122' },
    { arch: 'W8_04', bldg_id: 'B09999' },
    { arch: 'W4_01', bldg_id: 'B04118' },
  ];
  const kept = filterKitPlacements(sample, { hiddenBldgIds: new Set(['B04118', 'B04122']) });
  assert.equal(kept.length, 2, 'only unhidden W8_04 and non-kit W4_01 should remain');
  assert.deepEqual(kept.map((x) => `${x.arch}:${x.bldg_id}`), ['W8_04:B09999', 'W4_01:B04118']);

  const { getAllClearZones, clearGenericBoxes } = await import('../src/core/spot_registry.js');
  const zones = getAllClearZones();
  assert.ok(zones.some((z) => z.id === 'yuxi_east_shard_1'), 'missing yuxi_east_shard_1');
  assert.ok(zones.some((z) => z.id === 'yuxi_east_shard_2'), 'missing yuxi_east_shard_2');

  // Verify a 115m-wide connected building slab is cleared wholly (no hollow frame left behind)
  const THREE = await import('three');
  const scene = new THREE.Scene();
  const geo = new THREE.BoxGeometry(115, 40, 20);
  geo.translate(1400, 20, -4190);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  mesh.name = 'city-l0';
  scene.add(mesh);
  const cleared = clearGenericBoxes(scene, [
    { id: 'test_115m_slab', kind: 'city', cx: 1400, cz: -4185, hx: 30, hz: 20, rot: 0, wholeBuilding: true },
  ], THREE.Matrix4);
  assert.equal(cleared, 12, `expected all 12 triangles of 115m slab cleared, got ${cleared}`);
});

test('v10_courtyards_pack.json: sanitized 53-community schema, 7 tree species, zero building overlaps, and runtime hygiene', () => {
  const estates = JSON.parse(fs.readFileSync(path.join(APP, 'public/data/v10_estates_pack.json'), 'utf8'));
  const estateById = new Map(estates.communities.map((c) => [c.id, c]));

  const yardPath = path.join(APP, 'public/data/v10_courtyards_pack.json');
  assert.ok(fs.existsSync(yardPath), 'missing v10_courtyards_pack.json');
  const buf = fs.readFileSync(yardPath);
  assert.ok(buf.length <= 1024 * 1024, `courtyard pack too large: ${buf.length} bytes`);
  const raw = buf.toString('utf8');
  assert.doesNotMatch(raw, /[\u4e00-\u9fff]/, 'courtyard pack must not contain Chinese characters');
  assert.doesNotMatch(raw, /"(lat|lon|lng|latitude|longitude)"/i, 'courtyard pack must not contain lat/lon');

  const yard = JSON.parse(raw);
  assert.equal(yard.version, 1);
  assert.equal(yard.communities.length, 53, `expected all 53 communities, got ${yard.communities.length}`);

  const seenSpecies = new Set();
  const seenProps = new Set();
  let pavilionCount = 0;
  let totalHedges = 0;
  let totalLawns = 0;
  let totalProps = 0;
  for (const yc of yard.communities) {
    const ec = estateById.get(yc.id);
    assert.ok(ec, `unknown estate id ${yc.id}`);
    assert.ok(yc.plaza && yc.plaza.hx >= 4.5 && yc.plaza.hz >= 4.5, `${yc.id} invalid plaza`);
    assert.ok(Array.isArray(yc.paths) && yc.paths.length >= 1, `${yc.id} missing walkways`);
    assert.ok(Array.isArray(yc.trees) && yc.trees.length >= 10, `${yc.id} too few trees`);
    assert.ok(Array.isArray(yc.shrubs) && yc.shrubs.length >= 10, `${yc.id} too few shrubs`);
    assert.ok(Array.isArray(yc.lamps) && yc.lamps.length >= 4, `${yc.id} too few lamps`);
    assert.ok(Array.isArray(yc.props) && yc.props.length >= 1, `${yc.id} missing courtyard props`);
    totalHedges += (yc.hedges || []).length;
    totalLawns += (yc.lawns || []).length;
    totalProps += yc.props.length;
    if (yc.pavilion) pavilionCount++;

    // Zero plaza overlap with any building footprint
    for (const b of ec.buildings) {
      const hitPlaza = Math.abs(yc.plaza.cx - b.dx) < (yc.plaza.hx + b.hx) && Math.abs(yc.plaza.cz - b.dz) < (yc.plaza.hz + b.hz);
      assert.equal(hitPlaza, false, `${yc.id} plaza overlaps ${b.name}`);
    }
    // Zero prop overlap with any building footprint
    for (const [pk, px, pz] of yc.props) {
      assert.ok([0, 1, 2].includes(pk), `${yc.id} unexpected prop kind ${pk}`);
      seenProps.add(pk);
      for (const b of ec.buildings) {
        const hit = Math.abs(px - b.dx) < b.hx && Math.abs(pz - b.dz) < b.hz;
        assert.equal(hit, false, `${yc.id} prop kind=${pk} (${px},${pz}) overlaps ${b.name}`);
      }
    }
    // Zero tree overlap with any building footprint
    for (const [dx, dz, sp] of yc.trees) {
      assert.ok([0, 1, 2, 3, 4, 5, 6].includes(sp), `${yc.id} unexpected cityPool7 species index ${sp}`);
      seenSpecies.add(sp);
      for (const b of ec.buildings) {
        const hit = Math.abs(dx - b.dx) < b.hx && Math.abs(dz - b.dz) < b.hz;
        assert.equal(hit, false, `${yc.id} tree (${dx},${dz}) overlaps ${b.name}`);
      }
    }
  }
  for (let sp = 0; sp <= 6; sp++) {
    assert.ok(seenSpecies.has(sp), `expected all 7 cityPool7 species active across 53 estates, missing ${sp}`);
  }
  for (const pk of [0, 1, 2]) {
    assert.ok(seenProps.has(pk), `expected courtyard prop kind ${pk} active across 53 estates`);
  }
  assert.ok(totalHedges >= 450, `expected rich hedge network, got ${totalHedges}`);
  assert.ok(totalLawns >= 240, `expected courtyard lawns, got ${totalLawns}`);
  assert.ok(totalProps >= 100, `expected courtyard micro-props, got ${totalProps}`);
  assert.ok(pavilionCount >= 20, `expected courtyard pavilions on large plazas, got ${pavilionCount}`);

  for (const rel of ['src/modules/v10estates.js', 'src/modules/v10courtyard.js']) {
    const src = fs.readFileSync(path.join(APP, rel), 'utf8');
    assert.doesNotMatch(src, /three\/examples\/jsm\//, `${rel} must not import three/examples/jsm/`);
    assert.doesNotMatch(src, /\bTHREE\.Clock\b/, `${rel} must not use THREE.Clock`);
  }
});
