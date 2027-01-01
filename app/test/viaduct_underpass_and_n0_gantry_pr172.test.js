import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeClearanceSignLayout } from '../src/modules/viaducts.js';
import {
  N0_GANTRY_PANEL_SPECS,
  resolveGantryFacePanels,
  OUTER_HANDOFF_SPECS,
} from '../src/modules/street_corridors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR #172: computeClearanceSignLayout seats highway plaques & clearance signs on solid barrier/fascia', () => {
  const my = 10.0;
  const deck = computeClearanceSignLayout(my, false);
  const soffitMin = my - 0.24;
  const barrierTop = my + 1.05;
  assert.ok(deck.plaqueY - deck.plaqueH * 0.5 >= soffitMin, 'plaque bottom must sit above girder outer fascia bottom');
  assert.ok(deck.plaqueY + deck.plaqueH * 0.5 <= barrierTop, 'plaque top must sit below F-barrier top');
  assert.ok(deck.clearanceY - deck.clearanceH * 0.5 >= soffitMin, 'clearance sign bottom must sit above fascia bottom');
  assert.ok(deck.clearanceY + deck.clearanceH * 0.5 <= barrierTop, 'clearance sign top must sit below F-barrier top');
  assert.ok(deck.bracketY - deck.bracketH * 0.5 >= soffitMin && deck.bracketY + deck.bracketH * 0.5 <= barrierTop);

  const foot = computeClearanceSignLayout(my, true);
  assert.equal(foot.plaqueW, 3.4);
  assert.equal(foot.plaqueH, 0.70);
  assert.equal(foot.clearanceY, undefined);
});

test('PR #172: viaducts.js merges brackets after bestPerIc, adds underpass lights, and keeps PR #147 pooledCells intact', () => {
  const vdSrc = read('app/src/modules/viaducts.js');
  const idxBestLoop = vdSrc.indexOf('for (const [ic, sp] of bestPerIc)');
  const idxEmitSteel = vdSrc.indexOf("emit(accSteel, mats.steel, 'viaduct-steel', false);");
  assert.ok(idxBestLoop > 0 && idxEmitSteel > idxBestLoop, 'accSteel must emit after bestPerIc adds brackets/backplates');

  assert.match(vdSrc, /const underPooledCells = new Map\(\);/);
  assert.match(vdSrc, /imUnder\.name = 'viaduct-underpass-lights';/);
  assert.match(vdSrc, /mats\.clearance\.emissiveIntensity = 0\.08 \+ nVal \* 0\.45;/);
  assert.match(vdSrc, /const u0 = sg \* tx \* \(cw \* 0\.5\), u1 = sg \* tz \* \(cw \* 0\.5\);/);

  // Preserve PR #147 deck lamp pool sync contract untouched
  assert.match(vdSrc, /const pooledCells = new Map\(\);/);
  assert.match(vdSrc, /updateLampPoolY\(prevPools\[i\],\s*lampPts\[i\]\[1\]\s*-\s*0\.86\)/);
});

test('PR #172: N0_GANTRY_PANEL_SPECS covers all 4 N0 gantries and resolves both travel directions accurately', () => {
  assert.ok(N0_GANTRY_PANEL_SPECS.S07_hedong_west);
  for (const gw of OUTER_HANDOFF_SPECS.gatewayTargets) {
    assert.ok(N0_GANTRY_PANEL_SPECS[gw.id], `missing gantry panel spec for ${gw.id}`);
  }

  // Eastbound along S07 Hedong West (u ≈ [+1, 0])
  const east = resolveGantryFacePanels(N0_GANTRY_PANEL_SPECS.S07_hedong_west, 0.97, -0.23);
  assert.match(east['-1']['-1'].title, /解放路/);
  assert.match(east['-1']['1'].title, /凤凰路/);
  assert.match(east['1']['1'].title, /圣惠南路/);
  assert.match(east['1']['-1'].title, /禹都西街/);

  // Reversed polyline tangent (u ≈ [-1, 0]) swaps plusU / minusU cleanly
  const west = resolveGantryFacePanels(N0_GANTRY_PANEL_SPECS.S07_hedong_west, -0.97, 0.23);
  assert.match(west['-1']['-1'].title, /圣惠南路/);
  assert.match(west['-1']['1'].title, /禹都西街/);
  assert.match(west['1']['1'].title, /解放路/);
  assert.match(west['1']['-1'].title, /凤凰路/);
});

test('PR #172: street_corridors.js replaces white placeholder bars with Chinese canvas gantry panels synced at night', () => {
  const scSrc = read('app/src/modules/street_corridors.js');
  assert.doesNotMatch(scSrc, /Simplified text & arrow bars/);
  assert.match(scSrc, /makeN0GantryPanelTex/);
  assert.match(scSrc, /pm\.name = 'n0_gantry_panel';/);
  assert.match(scSrc, /bx \+ ux \* face \* 0\.26/);
  assert.match(scSrc, /x: bx \+ ux \* face \* 0\.310/);
  assert.match(scSrc, /for \(const gm of n0GantryPanelMats\) gm\.emissiveIntensity = 0\.06 \+ 0\.44 \* n;/);
  assert.match(scSrc, /gantryPanels: gantryPanels\.length/);
});
