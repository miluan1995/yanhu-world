// det-veh-1 I1-rework: seated rider fit (bike-local m). node tools/veh/test_rider.mjs (needs app/node_modules for three)
import { riderPose } from '../../app/src/veh/interact.js';
import { BIKE, RIDER as R } from '../../app/src/veh/presets.js';
const j = riderPose(); let ok = 0, n = 0; const f = (v) => v.toArray().map(x => x.toFixed(3)).join(',');
const t = (name, c, info) => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + ' · ' + info); };
const d = (a, b) => a.distanceTo(b);
t('hips on saddle', Math.abs(j.hip.y - 0.08 - BIKE.seatH) < 0.02 && j.hip.z > -0.39 && j.hip.z < 0.03, f(j.hip));
for (const k of ['L', 'R']) {
  t('feet on footboard ' + k, Math.abs(j['ank' + k].y - 0.47) < 0.01 && j['ank' + k].z > -0.44 && j['ank' + k].z < 0.34 && Math.abs(j['ank' + k].x) < 0.15, f(j['ank' + k]));
  t('thigh/shin lengths ' + k, Math.abs(d(j['hip' + k], j['knee' + k]) - R.thigh) < 0.005 && Math.abs(d(j['knee' + k], j['ank' + k]) - R.shin) < 0.005, f(j['knee' + k]));
  t('knee above hip-ankle line, ahead of hip ' + k, j['knee' + k].z > j['hip' + k].z && j['knee' + k].y > j['ank' + k].y, f(j['knee' + k]));
  t('hands reach grips ' + k, d(j['sh' + k], j['grip' + k]) <= R.upperArm + R.foreArm && Math.abs(d(j['elb' + k], j['grip' + k]) - R.foreArm) < 0.005, 'reach ' + d(j['sh' + k], j['grip' + k]).toFixed(3) + ' / ' + (R.upperArm + R.foreArm));
  t('elbow below shoulder ' + k, j['elb' + k].y < j['sh' + k].y, f(j['elb' + k])); }
t('head height 1.45–1.75', j.head.y > 1.45 && j.head.y < 1.75, f(j.head));
console.log(`${ok}/${n}`); process.exit(ok === n ? 0 : 1);
