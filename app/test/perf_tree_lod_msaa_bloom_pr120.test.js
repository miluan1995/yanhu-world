import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { createClusteredTreeGroup } from '../src/modules/vegetation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');

test('PR #120: createClusteredTreeGroup chunks large tree sets (>250) into 600m 3-level LOD cells', () => {
  const smallPts = Array.from({ length: 12 }, (_, i) => [i * 15, 0, i * 10, 1.0]);
  const smallGrp = createClusteredTreeGroup(smallPts, { name: 'small-test-trees' });
  assert.equal(smallGrp.children.length, 2);
  assert.ok(smallGrp.children.every((c) => c.isInstancedMesh));

  const bigPts = Array.from({ length: 320 }, (_, i) => [(i % 20) * 120, 1.5, Math.floor(i / 20) * 120, 1.0]);
  const bigGrp = createClusteredTreeGroup(bigPts, { name: 'big-test-trees', chunkSize: 600 });
  assert.ok(bigGrp.children.length >= 4, `expected >= 4 LOD cells, got ${bigGrp.children.length}`);
  for (const lod of bigGrp.children) {
    assert.ok(lod instanceof THREE.LOD, 'expected THREE.LOD cell');
    assert.equal(lod.levels.length, 3, 'expected 3 LOD levels per cell');
    assert.equal(lod.levels[0].object.children.length, 2, 'level 0 has trunk + crown');
    assert.ok(lod.levels[1].object.isInstancedMesh, 'level 1 is crown-only InstancedMesh');
    assert.equal(lod.levels[2].object.children.length, 0, 'level 2 is empty cull node');
  }
});

test('PR #120: lighting.js defaults to 2x MSAA and skips Bloom in daytime downtown while preserving flags', () => {
  const src = fs.readFileSync(path.join(APP_DIR, 'src/lighting.js'), 'utf8');
  assert.match(src, /const msaaSamples = quality === 'low' \? 0 : Math\.max\(0, Math\.min\(4, \+\(QS\.get\('msaa'\) \?\? \(gtaoFix \? 2 : 4\)\)\)\);/);
  assert.match(src, /samples: msaaSamples/);
  assert.match(src, /this\.bloom\.enabled = nightK > 0\.05 \|\|/);
  assert.match(src, /aoscale/);
  assert.match(src, /gtaofix/);
  assert.match(src, /aerialNoAo/);
});
