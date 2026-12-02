// 地标占位：按官方尺寸的体块（城台 + 楼身 + 屋顶），不是最终模型。
import * as THREE from 'three';
export function buildLandmarks(scene, list) {
  const brick = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.95 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a2c22, roughness: 0.7 });
  const roofG = new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.5 });
  const roofD = new THREE.MeshStandardMaterial({ color: 0x45474a, roughness: 0.6 });
  const col = [];
  for (const L of list) {
    const g = new THREE.Group(); g.position.set(L.x, L.y, L.z);
    const roof = L.kind === 'zhonglou' ? roofG : roofD;
    // 城台 with 十字券洞 (two crossing tunnels)
    const s = L.base, h = L.baseH, arch = L.kind === 'zhonglou' ? 4.2 : 3.4, ah = L.kind === 'zhonglou' ? 5.0 : 3.6;
    const q = (s - arch) / 2;
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(q, h, q), brick); m.position.set(x * (arch + q) / 2, h / 2, z * (arch + q) / 2); g.add(m);
    }
    const lintel1 = new THREE.Mesh(new THREE.BoxGeometry(s, h - ah, arch), brick); lintel1.position.set(0, ah + (h - ah) / 2, 0); g.add(lintel1);
    const lintel2 = new THREE.Mesh(new THREE.BoxGeometry(arch, h - ah, s), brick); lintel2.position.set(0, ah + (h - ah) / 2, 0); g.add(lintel2);
    // 楼身 two storeys + three eaves
    const top = L.top, bodyW = s * 0.55;
    const st1 = new THREE.Mesh(new THREE.BoxGeometry(bodyW, 4.2, bodyW), wood); st1.position.y = h + 2.1; g.add(st1);
    const e1 = new THREE.Mesh(new THREE.ConeGeometry(bodyW * 0.95, 2.2, 4, 1), roof); e1.rotation.y = Math.PI / 4; e1.position.y = h + 4.6; g.add(e1);
    const st2 = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.8, 3.8, bodyW * 0.8), wood); st2.position.y = h + 6.6; g.add(st2);
    const e2 = new THREE.Mesh(new THREE.ConeGeometry(bodyW * 0.8, 2.0, 4, 1), roof); e2.rotation.y = Math.PI / 4; e2.position.y = h + 8.8; g.add(e2);
    const rh = Math.max(2, top - (h + 9.8));
    const e3 = new THREE.Mesh(new THREE.ConeGeometry(bodyW * 0.62, rh, 4, 1), roof); e3.rotation.y = Math.PI / 4; e3.position.y = h + 9.8 + rh / 2; g.add(e3);
    g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    scene.add(g);
    // collision: four piers only (tunnels walkable)
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const cx = L.x + x * (arch + q) / 2, cz = L.z + z * (arch + q) / 2, r = q / 2;
      const p = [[cx - r, cz - r], [cx + r, cz - r], [cx + r, cz + r], [cx - r, cz + r]];
      col.push({ p, top: L.y + h, minx: cx - r, maxx: cx + r, minz: cz - r, maxz: cz + r });
    }
  }
  return col;
}
