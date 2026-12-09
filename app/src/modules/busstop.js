// modules/busstop.js — 运城现代公交候车亭模块 (?busst=1 启用，默认关)
// 坐标系与 data/plan/rules.json 完全一致；所有构造尺寸及未实地测量点位均标注 【估】。
// 自研 MIT 代码，遵循 r183+ 现代 Three.js 模块规范。
import * as THREE from 'three';

const ORIGIN_LON = 110.99099;
const ORIGIN_LAT = 35.01529;
const MX = 91170.963117546;
const MY = 110942.74960622833;

const wgsToWorld = (lon, lat) => [
  (lon - ORIGIN_LON) * MX,
  -(lat - ORIGIN_LAT) * MY,
];

function remapUvBand(geo, u0, u1, v0, v1) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      u0 + uv.getX(i) * (u1 - u0),
      v0 + uv.getY(i) * (v1 - v0),
    );
  }
  uv.needsUpdate = true;
  return geo;
}

function makeLightboxTexture(name = '运城公交') {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const g = cv.getContext('2d');
  // 浅蓝灰磨砂灯箱底色
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#dbe5ee');
  grad.addColorStop(1, '#c5d3e0');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  // 顶部公交蓝标题栏
  g.fillStyle = '#1d4f8c';
  g.fillRect(0, 0, 512, 54);
  g.fillStyle = '#ffffff';
  g.font = 'bold 24px sans-serif';
  g.fillText(`运城公交 · ${name}`, 20, 36);
  // 线路示意图占位（非真实时刻表，仅示意版式）
  g.fillStyle = '#2d3748';
  g.font = '18px sans-serif';
  g.fillText('环盐湖公交专线  |  首末班 06:30 - 21:00', 22, 92);
  g.strokeStyle = '#2b6cb0';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(34, 152);
  g.lineTo(478, 152);
  g.stroke();
  for (let i = 0; i < 7; i++) {
    const sx = 52 + i * 68;
    g.fillStyle = i === 3 ? '#d97706' : '#ffffff';
    g.beginPath();
    g.arc(sx, 152, 8, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#334155';
    g.font = '13px sans-serif';
    g.fillText(`站点${i + 1}`, sx - 16, 184);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildShelter({ variant = 'shelter_6', totem = false, name = '', mats }) {
  const grp = new THREE.Group();
  const isLong = variant === 'shelter_12';
  // 候车亭主体尺寸 【估】
  const len = isLong ? 12.0 : 6.0;
  const depth = 1.8;
  const roofH = 2.65;
  const colW = 0.14;
  const halfL = len * 0.5;
  const backZ = -depth * 0.42;
  const frontZ = depth * 0.36;

  // 1. 拉丝不锈钢/深灰金属立柱与悬挑顶棚 【估】
  const colXs = isLong ? [-halfL + 0.3, -1.8, 1.8, halfL - 0.3] : [-halfL + 0.3, 0, halfL - 0.3];
  for (const cx of colXs) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(colW, roofH, colW), mats.metal);
    post.position.set(cx, roofH * 0.5, backZ);
    post.castShadow = true;
    post.receiveShadow = true;
    grp.add(post);

    // 悬挑斜撑梁
    const arm = new THREE.Mesh(new THREE.BoxGeometry(colW * 0.85, 0.11, depth + 0.2), mats.metal);
    arm.position.set(cx, roofH - 0.08, 0.04);
    arm.castShadow = true;
    grp.add(arm);
  }

  // 顶棚主体（贴合 trim sheet 顶部不锈钢檐口与深灰边框纹理）
  const roofGeo = remapUvBand(new THREE.BoxGeometry(len + 0.4, 0.12, depth + 0.35), 0.05, 0.95, 0.78, 0.96);
  const roof = new THREE.Mesh(roofGeo, mats.trimMetal);
  roof.position.set(0, roofH + 0.06, 0.08);
  roof.castShadow = true;
  roof.receiveShadow = true;
  grp.add(roof);

  // 2. 钢化玻璃后挡风板与檐口玻璃 【估】
  const glassW = isLong ? len - 2.9 : len - 2.3;
  const glassX = isLong ? -1.1 : -0.85;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(glassW, 1.92, 0.03), mats.glass);
  glass.position.set(glassX, 1.32, backZ + 0.06);
  grp.add(glass);

  // 3. 双面发光广告/线路灯箱 【估】
  const lbW = 1.65;
  const lbH = 2.08;
  const lbX = halfL - 1.15;
  const lbBox = new THREE.Mesh(new THREE.BoxGeometry(lbW + 0.14, lbH + 0.14, 0.22), mats.darkFrame);
  lbBox.position.set(lbX, 1.24, backZ + 0.08);
  lbBox.castShadow = true;
  lbBox.receiveShadow = true;
  grp.add(lbBox);

  const lbFaceMat = mats.makeLightboxFace(name);
  const faceGeoF = new THREE.PlaneGeometry(lbW, lbH);
  const faceF = new THREE.Mesh(faceGeoF, lbFaceMat);
  faceF.position.set(lbX, 1.24, backZ + 0.195);
  grp.add(faceF);
  const faceB = new THREE.Mesh(faceGeoF, lbFaceMat);
  faceB.position.set(lbX, 1.24, backZ - 0.035);
  faceB.rotation.y = Math.PI;
  grp.add(faceB);

  // 4. 候车条凳（防锈金属腿 + trim sheet 冲孔不锈钢座面） 【估】
  const benchW = isLong ? 4.4 : 2.6;
  const benchGeo = remapUvBand(new THREE.BoxGeometry(benchW, 0.06, 0.42), 0.08, 0.92, 0.13, 0.27);
  const bench = new THREE.Mesh(benchGeo, mats.trimMetal);
  bench.position.set(glassX, 0.46, backZ + 0.34);
  bench.castShadow = true;
  bench.receiveShadow = true;
  grp.add(bench);

  for (const lx of [-benchW * 0.4, 0, benchW * 0.4]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.34), mats.darkFrame);
    leg.position.set(glassX + lx, 0.22, backZ + 0.34);
    grp.add(leg);
  }

  // 5. 路缘底座混凝土踏步（trim sheet 底部混凝土条带） 【估】
  const kerbGeo = remapUvBand(new THREE.BoxGeometry(len + 0.3, 0.14, depth + 0.2), 0.05, 0.95, 0.02, 0.11);
  const kerb = new THREE.Mesh(kerbGeo, mats.trimStone);
  kerb.position.set(0, 0.07, 0.02);
  kerb.receiveShadow = true;
  grp.add(kerb);

  // 6. 可选独立站牌立柱 (totem) 【估】
  if (totem) {
    const tx = -halfL - 0.65;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.4, 10), mats.metal);
    pole.position.set(tx, 1.2, frontZ * 0.6);
    pole.castShadow = true;
    grp.add(pole);

    const board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.08), mats.darkFrame);
    board.position.set(tx, 1.85, frontZ * 0.6);
    board.castShadow = true;
    grp.add(board);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.22, 0.1), mats.totemHead);
    head.position.set(tx, 2.38, frontZ * 0.6);
    grp.add(head);
  }

  return grp;
}

export async function init(scene, { heightAt, lighting, roads, base = '/data/', placement } = {}) {
  const Q = new URLSearchParams(location.search);
  const root = new THREE.Group();
  root.name = 'bus-stops';
  scene.add(root);

  const texUrl = `${import.meta.env.BASE_URL}tex/city/yuncheng_bus_shelter_trim_1024_ai.png`;
  const trimTex = new THREE.TextureLoader().load(texUrl, undefined, undefined, () => {
    console.warn('busstop: trim texture failed, fallback to base PBR colors');
  });
  trimTex.colorSpace = THREE.SRGBColorSpace;
  trimTex.wrapS = trimTex.wrapT = THREE.RepeatWrapping;
  trimTex.anisotropy = 4;

  const emissiveFaces = [];
  const mats = {
    metal: new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.38, metalness: 0.55 }),
    darkFrame: new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.45, metalness: 0.42 }),
    trimMetal: new THREE.MeshStandardMaterial({ map: trimTex, color: 0xd8dde2, roughness: 0.4, metalness: 0.48 }),
    trimStone: new THREE.MeshStandardMaterial({ map: trimTex, color: 0xc8c6c0, roughness: 0.9, metalness: 0.0 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xb6ccd6, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.32 }),
    totemHead: new THREE.MeshStandardMaterial({ color: 0x1d4f8c, roughness: 0.45, metalness: 0.15 }),
    makeLightboxFace(stopName) {
      const t = makeLightboxTexture(stopName);
      const m = new THREE.MeshStandardMaterial({
        map: t,
        emissiveMap: t,
        emissive: new THREE.Color(0xdbeafe),
        emissiveIntensity: 0.15,
        roughness: 0.3,
      });
      emissiveFaces.push(m);
      return m;
    },
  };

  let handStops = [];
  try {
    const resp = await fetch(`${base}bus_stops_hand.json`);
    if (resp.ok) {
      const json = await resp.json();
      handStops = json.stops || [];
    }
  } catch (e) {
    console.warn('busstop: bus_stops_hand.json load failed', e);
  }

  const placed = [];
  const addStop = (rec) => {
    let [x, z] = rec.lon !== undefined ? wgsToWorld(rec.lon, rec.lat) : [rec.x, rec.z];
    if (rec.kerb_offset_m && rec.kerb_bearing_deg !== undefined) {
      const br = (rec.kerb_bearing_deg * Math.PI) / 180;
      x += rec.kerb_offset_m * Math.sin(br);
      z -= rec.kerb_offset_m * Math.cos(br);
    }
    const y = typeof heightAt === 'function' ? heightAt(x, z) : 0;
    const g = buildShelter({
      variant: rec.variant || 'shelter_6',
      totem: !!rec.totem,
      name: rec.name || rec.id,
      mats,
    });
    g.position.set(x, y, z);
    // 局部 +z 为正面朝向；rotation.y = PI - bearing 将 +z 对准罗盘方位角 face_deg
    g.rotation.y = Math.PI - ((rec.face_deg || 0) * Math.PI) / 180;
    g.userData.busStopId = rec.id;
    root.add(g);
    placement?.reserve?.(x, z, 6.0, 'busstop', 'busstop.js');
    placed.push({ uid: rec.id, name: rec.name, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), face_deg: rec.face_deg || 0, variant: rec.variant || 'shelter_6' });
  };

  for (const s of handStops) addStop(s);

  // 可选：?busauto=1 按主干路每 450 m 自动补充候选公交站（跳过与实测站距 < 120 m 及交叉口 < 28 m 的点位）【估】
  if (Q.get('busauto') === '1' && Array.isArray(roads)) {
    let autoIdx = 0;
    const minDist2 = 120 * 120;
    const roadEnds = [];
    for (const r of roads) {
      if (!r.p || r.p.length < 2) continue;
      roadEnds.push(r.p[0], r.p[r.p.length - 1]);
    }
    const nearJunction = (qx, qz) => roadEnds.some(([ex, ez]) => (ex - qx) ** 2 + (ez - qz) ** 2 < 28 * 28);
    const tooClose = (ax, az) => placed.some((p) => (p.x - ax) ** 2 + (p.z - az) ** 2 < minDist2);
    for (const r of roads) {
      if (placed.length >= 85) break;
      const pts = r.p;
      if (!pts || pts.length < 2) continue;
      let totalL = 0;
      for (let i = 1; i < pts.length; i++) totalL += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if ((r.w || 0) < 10 && totalL < 350) continue;
      let acc = 0;
      let nextS = 225;
      for (let i = 1; i < pts.length && nextS < totalL - 80; i++) {
        const [ax, az] = pts[i - 1];
        const [bx, bz] = pts[i];
        const L = Math.hypot(bx - ax, bz - az) || 1;
        while (nextS <= acc + L && placed.length < 85) {
          const t = (nextS - acc) / L;
          const tx = (bx - ax) / L;
          const tz = (bz - az) / L;
          const rx = -tz;
          const rz = tx;
          const off = (r.w || 12) * 0.5 + 1.8;
          const sx = ax + tx * (nextS - acc) + rx * off;
          const sz = az + tz * (nextS - acc) + rz * off;
          if (!tooClose(sx, sz) && !nearJunction(sx, sz) && (!placement || placement.claim({ x: sx, z: sz, r: 4.5, tag: 'busstop', owner: 'busstop.js', allowCore: false, junctionClear: 28 }).ok)) {
            // 右侧路缘站台朝向道路（-rx, -rz）
            const faceDeg = ((Math.atan2(-rx, rz) * 180) / Math.PI + 360) % 360;
            addStop({
              id: `bs-auto-${++autoIdx}`,
              name: r.name || '干道沿线站',
              x: sx,
              z: sz,
              face_deg: faceDeg,
              variant: 'shelter_6',
              totem: autoIdx % 2 === 0,
            });
          }
          nextS += 450;
        }
        acc += L;
      }
    }
  }

  window.__busStops = placed;

  // 夜间灯箱自动点亮更新
  const updateNight = () => {
    let nightW = Math.max(0, Math.min(1, window.__yhNight || 0));
    const sp = lighting?.su?.sunPosition?.value;
    if (sp) {
      const len = Math.hypot(sp.x, sp.y, sp.z) || 1;
      const el = Math.asin(Math.max(-1, Math.min(1, sp.y / len)));
      nightW = Math.max(nightW, THREE.MathUtils.smoothstep(-el, -0.035, 0.07));
    }
    const em = 0.12 + 1.25 * nightW;
    for (const m of emissiveFaces) m.emissiveIntensity = em;
  };
  updateNight();
  if (typeof requestAnimationFrame === 'function') {
    const tick = () => {
      if (!root.parent) return;
      updateNight();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  return { root, count: placed.length };
}
