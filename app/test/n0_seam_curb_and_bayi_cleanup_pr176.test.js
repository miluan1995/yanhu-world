import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

function loadBuildIntersectionCorners() {
  const src = fs.readFileSync(path.join(APP_ROOT, 'src/roads.js'), 'utf8');
  const m = src.match(/export function buildIntersectionCorners[\s\S]*?\n\}/);
  assert.ok(m, 'buildIntersectionCorners must exist in roads.js');
  const fnBody = m[0].replace(/^export function buildIntersectionCorners/, 'function buildIntersectionCorners');
  return new Function('THREE', `${fnBody}; return buildIntersectionCorners;`)(THREE);
}

function loadShouldSkipLowShopFixture() {
  const src = fs.readFileSync(path.join(APP_ROOT, 'src/modules/cityassembler.js'), 'utf8');
  const m = src.match(/export function shouldSkipLowShopFixture[\s\S]*?\n\}/);
  assert.ok(m, 'shouldSkipLowShopFixture must exist in cityassembler.js');
  const fnBody = m[0].replace(/^export function shouldSkipLowShopFixture/, 'function shouldSkipLowShopFixture');
  return new Function(`${fnBody}; return shouldSkipLowShopFixture;`)();
}

test('buildIntersectionCorners skips ghost corner fans inside 解放路 × 滨湖大道 split diamond', () => {
  const buildIntersectionCorners = loadBuildIntersectionCorners();
  const hAt = () => 0;
  // Intersection inside (980..1100, 880..1020)
  const diamondRoads = [
    { id: 'way/a', n: '解放路', c: 'primary', w: 20, p: [[1035, 860], [1035, 1040]] },
    { id: 'way/b', n: '滨湖大道', c: 'secondary', w: 8, p: [[970, 950], [1110, 950]] },
  ];
  const skipped = buildIntersectionCorners(diamondRoads, hAt);
  assert.equal(skipped.cornerArcs, 0, 'split-diamond corner fans should be skipped');

  // Normal intersection outside the exclusion box must still generate corner fans
  const normalRoads = [
    { id: 'way/c', n: '测试路甲', c: 'primary', w: 16, p: [[200, -500], [200, -300]] },
    { id: 'way/d', n: '测试路乙', c: 'secondary', w: 12, p: [[100, -400], [300, -400]] },
  ];
  const kept = buildIntersectionCorners(normalRoads, hAt);
  assert.equal(kept.cornerArcs, 4, 'normal intersections outside exclusion box must keep 4 corners');
});

test('roads.js bridges narrowed Binhu split carriageways without cliff lift and lifts Hongqi east seam ways', () => {
  const roadsSrc = fs.readFileSync(path.join(APP_ROOT, 'src/roads.js'), 'utf8');
  const stmarkSrc = fs.readFileSync(path.join(APP_ROOT, 'src/stmark.js'), 'utf8');
  const expectedBinhuSplit = [
    'way/1159577961', 'way/1178733955', 'way/1178733956', 'way/1178733957',
  ];
  const expectedHongqiEast = ['way/1178733946', 'way/357208506'];

  for (const [name, src] of [['roads.js', roadsSrc], ['stmark.js', stmarkSrc]]) {
    assert.match(src, /const isBinhuWestCrest = r\.id === 'way\/483338291';/, `${name} must preserve isBinhuWestCrest verbatim`);
    for (const id of expectedHongqiEast) {
      assert.ok(src.includes(`'${id}'`), `${name} must include Hongqi east seam way ${id}`);
    }
    assert.match(src, /isHongqiEastSeam/, `${name} must handle isHongqiEastSeam`);
  }
  for (const id of expectedBinhuSplit) {
    assert.ok(roadsSrc.includes(`'${id}'`), `roads.js must include Binhu split seam way ${id}`);
  }
  assert.match(roadsSrc, /export const BINHU_SPLIT_SEAM_WAYS/);
  assert.match(roadsSrc, /export const HONGQI_EAST_SEAM_WAYS/);
  assert.match(roadsSrc, /const isClampedRoad = isCrestRoad \|\| isHongqiEastSeam;/, 'Binhu split ways must not enable clampCenter on steep cross-slope');
  assert.match(roadsSrc, /P\.sep \* 0\.5 \+ 0\.15/, 'Binhu split ways must bridge inner median gap');
  assert.ok(!stmarkSrc.includes('isBinhuSplitSeam'), 'stmark.js must not cliff-lift Binhu split ways');
});

test('street_corridors.js deepens zhongyinNorthExt curb plinth keeping top flush at +0.19', () => {
  const src = fs.readFileSync(path.join(APP_ROOT, 'src/modules/street_corridors.js'), 'utf8');
  assert.match(
    src,
    /curbW:\s*1\.15,\s*curbH:\s*1\.15,\s*hedgeW:\s*0\.92,\s*hedgeH:\s*0\.56,\s*topW:\s*0\.86,\s*topH:\s*0\.06,\s*curbOffY:\s*-0\.385,\s*hedgeOffY:\s*0\.38,\s*topOffY:\s*0\.68/,
    'zhongyinNorthExt hedge curb must sink to -0.96 bottom while keeping top at +0.19',
  );
  assert.ok(Math.abs((-0.385 + 1.15 / 2) - 0.19) < 1e-6);
});

test('shouldSkipLowShopFixture skips waist-high G01240 awnings while protecting street_noon and preserving srnd()', () => {
  const shouldSkipLowShopFixture = loadShouldSkipLowShopFixture();
  // 八一市场 G01240 real values: clr = 3.10 - 0.52 - 1.61 = 0.97 m < 1.65 m
  assert.equal(shouldSkipLowShopFixture(-280, -1019, 3.10, 1.61), true);
  // Normal street clearance: clr = 3.4 - 0.52 - 0.5 = 2.38 m
  assert.equal(shouldSkipLowShopFixture(0, 0, 3.4, 0.5), false);
  // street_noon Render Gate protection corridor
  assert.equal(shouldSkipLowShopFixture(654.4, -583.5, 9.52, 7.83), false);
  // Non-finite groundY fallback keeps fixture
  assert.equal(shouldSkipLowShopFixture(-280, -1019, 3.10, NaN), false);

  // Verify cityassembler.js consumes srnd() before skipping
  const src = fs.readFileSync(path.join(APP_ROOT, 'src/modules/cityassembler.js'), 'utf8');
  const srndIdx = src.indexOf('const signHex = SIGN_PAL[Math.floor(srnd() * SIGN_PAL.length)];');
  const awnIdx = src.indexOf('const wantAwn = srnd() < 0.35;');
  const skipIdx = src.indexOf('if (shouldSkipLowShopFixture(px, pz, sy, groundY)) continue;');
  assert.ok(srndIdx > 0 && awnIdx > srndIdx && skipIdx > awnIdx, 'srnd() must advance before skip continue');
});
