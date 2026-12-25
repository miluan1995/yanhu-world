// modules/wildlife.js — 运城写实生态动物（MIT animaJS v0.5.0，仅使用 4 个纯 MIT *-far.glb 关节骨骼包，严禁任何 AI sculpts）
// 1. 老城钟楼广场/鼓楼广场/公园：feral-pigeon（广场鸽）、magpie（喜鹊）、swift（楼燕）
// 2. 运城盐湖跨湖大道/观景平台水面与湿地：mute-swan（大天鹅）、mallard（绿头鸭）、great-egret（大白鹭）、grey-heron（苍鹭）、black-headed-gull（红嘴鸥）
// 3. 夏夜公园与绿篱：lesser-glow-worm（夜晚柔光飞行萤火虫，白天自动隐身）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { insectLibrary, disposeInsectLibrary } from '../third_party/animajs/catalog.js';
import { makeAnimalGroup } from '../third_party/animajs/batching.js';
import { makeInsectView, makeSurface, TAU } from '../third_party/animajs/frame.js';
import { makeBird } from '../third_party/animajs/birds.js';
import { makeTwilight } from '../third_party/animajs/twilight.js';
import { loadGLBCached } from '../core/json_cache.js';

const PACKS = [
  'animals-streets-far.glb',
  'animals-riverside-far.glb',
  'animals-waterbirds-far.glb',
  'animals-twilight-far.glb',
];

const SALTLAKE_WL = -44.25;

function makeGlowSprite() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0.0, 'rgba(255, 255, 220, 1.0)');
  g.addColorStop(0.24, 'rgba(220, 255, 125, 0.92)');
  g.addColorStop(0.62, 'rgba(140, 235, 70, 0.35)');
  g.addColorStop(1.0, 'rgba(80, 180, 40, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function safeY(groundAt, x, z, fallback = 0) {
  try {
    const y = groundAt ? groundAt(x, z) : fallback;
    return Number.isFinite(y) ? y : fallback;
  } catch {
    return fallback;
  }
}

export function initWildlife({ scene, groundAt, surfaceAt = null, waterY = SALTLAKE_WL, base = './data/', mobile = false } = {}) {
  const root = new THREE.Group();
  root.name = 'WildlifeRoot';
  scene.add(root);

  const publicRoot = base.replace(/data\/?$/, '');
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const view = makeInsectView({
    maxDistance: mobile ? 180 : 280,
    nearSpans: 32,
    closeSpans: 6,
  });

  const libraries = [];
  const models = new Map();
  const groups = new Map();      // speciesKey -> makeAnimalGroup
  const colonies = [];           // { key, anchor:[x,z], radius, actors:[{ sampler, frame, nightOnly, phase }] }
  let glowPoints = null;
  let glowPositions = null;
  let glowColors = null;
  let glowMap = null;
  let glowCount = 0;

  const stats = {
    loaded: false,
    ready: false,
    packs: 0,
    speciesCount: 0,
    activeCount: 0,
    firefliesVisible: 0,
  };
  if (typeof window !== 'undefined') window.__yhWildlife = stats;

  let disposed = false;
  let simSec = 0;

  function ensureGroup(key) {
    if (groups.has(key)) return groups.get(key);
    const model = models.get(key);
    if (!model) return null;
    const grp = makeAnimalGroup(root, model, 96, { batchFar: !mobile });
    groups.set(key, grp);
    return grp;
  }

  function addBirdColony({
    key,
    cx,
    cz,
    count,
    spread = 12,
    flight = false,
    alt = 0,
    orbitR = 0,
    waterLevel = null,
    scale = 1,
    speedMul = 1,
  }) {
    if (!models.has(key) || !ensureGroup(key)) return;
    const actors = [];
    const baseAlt = flight || waterLevel !== null
      ? safeY(groundAt, cx, cz, waterLevel ?? 0)
      : Math.max(safeY(groundAt, cx, cz, 0) + 0.11, safeY(surfaceAt, cx, cz, -1e9));
    const surf = flight
      ? makeSurface({ origin: new THREE.Vector3(cx, (waterLevel ?? baseAlt) + alt, cz) })
      : waterLevel !== null
        ? makeSurface({ origin: new THREE.Vector3(cx, waterLevel, cz) })
        : makeSurface({
            origin: new THREE.Vector3(cx, baseAlt, cz),
            height: (lx, lz) => Math.max(safeY(groundAt, cx + lx, cz + lz, baseAlt) + 0.11, baseAlt) - baseAlt,
          });

    for (let i = 0; i < count; i++) {
      const a0 = (i / Math.max(1, count)) * TAU + (i * 1.618 % 1) * 0.8;
      const rad = spread * (0.28 + 0.72 * (((i * 37) % 19) / 19));
      const ox = Math.cos(a0) * rad;
      const oz = Math.sin(a0) * rad;
      const phase = i * 1.37;
      const sp = speedMul * (0.78 + 0.44 * (((i * 13) % 11) / 11));
      const rx = (orbitR || (flight ? 14 : 2.8)) * (0.7 + 0.55 * (((i * 23) % 13) / 13));
      const rz = rx * (0.65 + 0.35 * ((i % 3) / 2));

      const path = flight
        ? (s, out) => {
            const ang = s * 0.38 * sp + phase;
            out.set(ox + Math.cos(ang) * rx, oz + Math.sin(ang) * rz);
          }
        : orbitR > 0
          ? (s, out) => {
              const ang = s * 0.16 * sp + phase;
              out.set(ox + Math.cos(ang) * rx, oz + Math.sin(ang) * rz);
            }
          : null;

      const walkerSurface = path
        ? surf
        : makeSurface({
            origin: new THREE.Vector3(cx + ox, waterLevel ?? baseAlt, cz + oz),
            height: waterLevel !== null
              ? () => alt
              : (lx, lz) => {
                  const wx = cx + ox + lx, wz = cz + oz + lz;
                  return Math.max(safeY(groundAt, wx, wz, baseAlt) + 0.11, baseAlt) - baseAlt + alt;
                },
          });

      try {
        const sampler = makeBird({
          model: models.get(key),
          ground: walkerSurface,
          water: walkerSurface,
          activity: flight ? 'flight' : undefined,
          phase,
          path: flight ? path : undefined,
        });
        actors.push({ sampler, frame: { seconds: 0 }, phase, nightOnly: false, scale });
      } catch (err) {
        console.warn('wildlife skip actor', key, err?.message || err);
      }
    }
    if (actors.length) colonies.push({ key, anchor: [cx, cz], cullDist: (mobile ? 185 : 290) + spread + orbitR, actors });
  }

  function addFireflyColony({ cx, cz, count, spread = 14 }) {
    const key = 'lesser-glow-worm';
    if (!models.has(key) || !ensureGroup(key)) return;
    const actors = [];
    const baseY = safeY(groundAt, cx, cz, 0);
    for (let i = 0; i < count; i++) {
      const a0 = (i / Math.max(1, count)) * TAU + i * 0.618;
      const rad = spread * (0.2 + 0.8 * Math.sqrt(((i * 29) % 23 + 1) / 24));
      const ox = Math.cos(a0) * rad;
      const oz = Math.sin(a0) * rad;
      const phase = i * 1.91;
      const hy = safeY(groundAt, cx + ox, cz + oz, baseY);
      const surf = makeSurface({
        origin: new THREE.Vector3(cx + ox, hy + 0.45 + 0.85 * ((i * 7) % 5) / 4, cz + oz),
        height: (lx, lz) => safeY(groundAt, cx + ox + lx, cz + oz + lz, hy) - hy,
      });
      const path = (t, out) => {
        const a = phase + t * (0.85 + 0.25 * (i % 3));
        out.set(1.15 * Math.sin(a), 0.95 * Math.cos(a * 0.83) + 0.28 * Math.sin(a * 2.1));
      };
      try {
        const sampler = makeTwilight({ model: models.get(key), ground: surf, phase, path });
        actors.push({ sampler, frame: { seconds: 0 }, phase, nightOnly: true, firefly: true });
      } catch (err) {
        console.warn('wildlife skip firefly', err?.message || err);
      }
    }
    if (actors.length) colonies.push({ key, anchor: [cx, cz], cullDist: mobile ? 150 : 230, actors });
  }

  function populateYunchengHabitats() {
    // 1. 钟楼广场与鼓楼广场（城市鸟类：广场鸽 + 喜鹊 + 楼燕）
    addBirdColony({ key: 'feral-pigeon', cx: 9.8, cz: 29.5, count: mobile ? 7 : 12, spread: 4.5, flight: false });
    addBirdColony({ key: 'feral-pigeon', cx: 9.8, cz: 30.5, count: mobile ? 4 : 6, spread: 5.5, flight: true, alt: 1.9, orbitR: 7 });
    addBirdColony({ key: 'magpie', cx: 11.5, cz: 32.0, count: mobile ? 3 : 5, spread: 6.5, flight: true, alt: 3.0, orbitR: 8 });
    addBirdColony({ key: 'magpie', cx: 54, cz: 74, count: mobile ? 3 : 5, spread: 12, flight: true, alt: 5.0, orbitR: 14 });
    addBirdColony({ key: 'swift', cx: 10, cz: 10, count: mobile ? 4 : 7, spread: 14, flight: true, alt: 16.0, orbitR: 22 });

    addBirdColony({ key: 'feral-pigeon', cx: 308, cz: -50, count: mobile ? 5 : 8, spread: 9, flight: false });
    addBirdColony({ key: 'swift', cx: 320, cz: -68, count: mobile ? 5 : 8, spread: 14, flight: true, alt: 14.5, orbitR: 22 });
    addBirdColony({ key: 'magpie', cx: 615, cz: -1550, count: mobile ? 4 : 6, spread: 24, flight: true, alt: 6.0, orbitR: 26 });

    // 2. 运城盐湖跨湖大道 & 观景平台外侧开阔水面（距观景台圆心 ≥ 90m，天鹅、绿头鸭游弋；大白鹭、苍鹭、红嘴鸥湿地与低空滑翔）
    addBirdColony({ key: 'mute-swan', cx: 1888, cz: 2524, count: mobile ? 6 : 10, spread: 14, flight: false, waterLevel: waterY });
    addBirdColony({ key: 'mallard', cx: 1894, cz: 2516, count: mobile ? 6 : 10, spread: 13, flight: false, waterLevel: waterY });
    addBirdColony({ key: 'mallard', cx: 2055, cz: 2545, count: mobile ? 4 : 6, spread: 18, flight: false, waterLevel: waterY });
    addBirdColony({ key: 'great-egret', cx: 1892, cz: 2522, count: mobile ? 5 : 9, spread: 18, flight: true, alt: 3.8, orbitR: 20, waterLevel: waterY });
    addBirdColony({ key: 'grey-heron', cx: 2065, cz: 2535, count: mobile ? 3 : 6, spread: 26, flight: true, alt: 6.8, orbitR: 28, waterLevel: waterY });
    addBirdColony({ key: 'black-headed-gull', cx: 1896, cz: 2524, count: mobile ? 7 : 12, spread: 20, flight: true, alt: 5.5, orbitR: 22, waterLevel: waterY });

    // 3. 夏夜公园与绿篱萤火虫（钟楼东南公园 + 南风绿地，夜晚激活）
    addFireflyColony({ cx: 52, cz: 73, count: mobile ? 16 : 28, spread: 12 });
    addFireflyColony({ cx: 14, cz: 36, count: mobile ? 10 : 16, spread: 11 });
    addFireflyColony({ cx: 620, cz: -1550, count: mobile ? 12 : 20, spread: 24 });

    // Firefly soft glow halo points
    const maxGlow = colonies.reduce((acc, c) => acc + c.actors.filter(a => a.firefly).length, 0);
    if (maxGlow > 0) {
      glowPositions = new Float32Array(maxGlow * 3);
      glowColors = new Float32Array(maxGlow * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(glowPositions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(glowColors, 3));
      glowMap = makeGlowSprite();
      const mat = new THREE.PointsMaterial({
        size: 0.52,
        map: glowMap || undefined,
        vertexColors: true,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      glowPoints = new THREE.Points(geo, mat);
      glowPoints.name = 'WildlifeFireflyGlow';
      glowPoints.frustumCulled = false;
      glowPoints.visible = false;
      glowPoints.renderOrder = 3;
      root.add(glowPoints);
      glowCount = maxGlow;
    }

    stats.speciesCount = groups.size;
    stats.loaded = true;
    stats.ready = true;
  }

  Promise.allSettled(
    PACKS.map((file) => loadGLBCached(loader, `${publicRoot}models/wildlife/${file}`, { cache: false, retries: 2 }))
  ).then((results) => {
    if (disposed) return;
    let okPacks = 0;
    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      try {
        const lib = insectLibrary(r.value, r.value);
        libraries.push(lib);
        for (const [k, m] of lib.entries()) models.set(k, m);
        okPacks++;
      } catch (e) {
        console.warn('wildlife pack parse failed:', e);
      }
    }
    stats.packs = okPacks;
    populateYunchengHabitats();
  });

  function update(dt, camera, opts = {}) {
    if (disposed || !stats.ready || !camera) return;
    const stepDt = Math.min(Math.max(dt || 0.016, 0.004), 0.08);
    simSec += stepDt;
    const night = opts.night ?? 0;
    const nightActive = night > 0.22;

    view.update(camera);
    const camPos = view.eye;
    for (const grp of groups.values()) grp.reset(view);

    let activeCount = 0;
    let glowIdx = 0;

    for (const col of colonies) {
      const dx = camPos.x - col.anchor[0];
      const dz = camPos.z - col.anchor[1];
      if (dx * dx + dz * dz > col.cullDist * col.cullDist) continue;
      const grp = groups.get(col.key);
      if (!grp) continue;

      for (const act of col.actors) {
        if (act.nightOnly && !nightActive) continue;
        act.frame.seconds = simSec;
        const pose = act.sampler(act.frame);
        if (!pose) continue;
        grp.place(pose);
        activeCount++;

        if (act.firefly && glowIdx < glowCount && glowPositions && glowColors) {
          const pulse = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(simSec * 2.4 + act.phase * 1.7)), 2);
          const fade = Math.min(1, Math.max(0, (night - 0.22) * 2.2)) * pulse;
          glowPositions[glowIdx * 3] = pose.position.x;
          glowPositions[glowIdx * 3 + 1] = pose.position.y;
          glowPositions[glowIdx * 3 + 2] = pose.position.z;
          glowColors[glowIdx * 3] = 0.95 * fade;
          glowColors[glowIdx * 3 + 1] = 1.0 * fade;
          glowColors[glowIdx * 3 + 2] = 0.42 * fade;
          glowIdx++;
        }
      }
    }

    for (const grp of groups.values()) grp.finish();

    if (glowPoints) {
      glowPoints.visible = glowIdx > 0;
      if (glowIdx > 0) {
        glowPoints.geometry.setDrawRange(0, glowIdx);
        glowPoints.geometry.attributes.position.needsUpdate = true;
        glowPoints.geometry.attributes.color.needsUpdate = true;
      }
    }
    stats.activeCount = activeCount;
    stats.firefliesVisible = glowIdx;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const grp of groups.values()) grp.dispose();
    groups.clear();
    for (const lib of libraries) disposeInsectLibrary(lib);
    libraries.length = 0;
    models.clear();
    if (glowPoints) {
      glowPoints.geometry.dispose();
      glowPoints.material.dispose();
      glowMap?.dispose();
    }
    root.removeFromParent();
  }

  return { root, update, stats, dispose };
}
