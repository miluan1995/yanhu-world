// M1 road module (module kit, user 12-05 13:21): road-edge pieces shared by every street — kerb stone detail and its joint
// pattern, run along the kerb's own station coordinate (ribbon() writes uv.y = metres along the centre line), so joints stay
// square to the kerb on any curve instead of following world x+z. Own code, MIT like the repo.
// Lookdev: ?lookdev=road (fixed close-up camera, review shot lookdev_road_noon).
// Kerb defaults = 盐湖大道 granite kerb 【估 1 m stones】; road markings live in saltlake.js's analytic marking shader (detail-1)
// and move here when the city streets adopt them.
export const M1 = {
  kerb: { color: 0xc9c6bf, roughness: 0.8, joint: 1.0, jointDark: 0.35 },
};
// GLSL: joint mask (0..1) for a kerb at along-coordinate `a` (metres) with filter width `fw`; length L metres.
export function kerbJointGLSL(a = 'vWdA', L = M1.kerb.joint) {
  return `abs( fract( ${a} / ${L.toFixed(3)} ) - 0.5 )`;
}
