// wp-1: night window lit-share curves (?wp=1) — pure module, no three import
import test from 'node:test';
import assert from 'node:assert/strict';
import { winLitShare, simHour, WIN_CURVES } from '../src/modules/winlight.js';
import { readFileSync } from 'node:fs';

test('residential curve: evening peak ~.6, small hours low, wraps at 24', () => {
  assert.ok(Math.abs(winLitShare(20.5) - 0.62) < 1e-9);
  assert.ok(winLitShare(21.5) > 0.5 && winLitShare(21.5) < 0.62);
  assert.ok(winLitShare(3) < 0.1);
  assert.equal(winLitShare(24), winLitShare(0));
  assert.equal(winLitShare(-1), winLitShare(23));
});
test('IDEAS table anchors: hospital .9, mall off after 22, civic fades by 22', () => {
  assert.equal(winLitShare(3, 'hospital'), 0.9);
  assert.equal(winLitShare(22.5, 'mall'), 0);
  assert.ok(winLitShare(18, 'civic') > winLitShare(22, 'civic'));
  for (const k of Object.values(WIN_CURVES)) for (const [, v] of k) assert.ok(v >= 0 && v <= 1);
});
test('simHour reads Beijing wall time from the UTC fields', () => {
  const d = new Date(Date.UTC(2026, 6, 15, 21, 30)); assert.equal(simHour(d), 21.5);
});
test('flag off keeps the old shader path (wp code only under YH_WP / WP)', () => {
  const s = readFileSync(new URL('../src/windows.js', import.meta.url), 'utf8');
  assert.match(s, /\(WP \? '#define YH_WP\\n' : ''\)/);
  assert.match(s, /#ifdef YH_WP[\s\S]*#else\n  float lit = step\(wH\(id, 21\.0\), uWinLit\);/);
  const c = readFileSync(new URL('../src/city.js', import.meta.url), 'utf8');
  assert.match(c, /if \(WP\) \{ wpCityWindows\(vcwMat/);
});
