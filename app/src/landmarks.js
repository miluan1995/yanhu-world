// 地标：钟楼 = 程序化精模（官方尺寸 + 照片比例）；鼓楼 = 同构造缩放占位（城台尺寸【待确认】，灰瓦暗红木作）。
import { buildTower } from './tower.js';
export function buildLandmarks(scene, list) {
  const col = [];
  for (const L of list) {
    const opts = L.kind === 'gulou'
      ? { scale: [L.base / 20.8, L.top / 28.82], roofColor: 0x55585b, ridgeColor: 0x45474a, woodColor: 0x7d241a }
      : {};
    const t = buildTower(L, undefined, opts); scene.add(t.group);
    const sx = opts.scale ? opts.scale[0] : 1, sy = opts.scale ? opts.scale[1] : 1;
    const c = Math.cos(L.rot || 0), s = Math.sin(L.rot || 0);
    for (const p of t.piers) {
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
        const lx = (p.cx + u * p.r) * sx, lz = (p.cz + v * p.r) * sx;
        return [L.x + lx * c + lz * s, L.z - lx * s + lz * c];
      });
      const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]);
      col.push({ p: pts, top: L.y + t.baseH * sy, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) });
    }
  }
  return col;
}
