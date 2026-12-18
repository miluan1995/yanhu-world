// S3-M1: Campus, community, and park realistic entity streamer (?s3=1, off on render-gate shots).
// Shares 1 procedural vertex-colour material across 6 Meshopt GLBs (schools, estates, walls, canopies, ebike sheds, park pavilions).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { sampleFootprintMinY } from './terrain_snap.js';

export const S3_MODEL_FILES = {
  estate_gate: 'models/s3/s3_estate_gate.glb',
  school_gate_court: 'models/s3/s3_school_gate_court.glb',
  unit_canopy: 'models/s3/s3_unit_canopy.glb',
  ebike_shed: 'models/s3/s3_ebike_shed.glb',
  park_pavilion_set: 'models/s3/s3_park_pavilion_set.glb',
  estate_wall_4m: 'models/s3/s3_estate_wall_4m.glb',
};

export const S3_MICROPROP_FILES = {
  ebike_corral: 'models/s3_microprops/fu_mp_ebike_corral.glb',
  parcel_locker: 'models/s3_microprops/fu_mp_parcel_locker.glb',
  notice_board: 'models/s3_microprops/fu_mp_notice_board.glb',
  fire_hydrant: 'models/s3_microprops/fu_mp_fire_hydrant.glb',
  box_substation: 'models/s3_microprops/fu_mp_box_substation.glb',
  stone_table_set: 'models/s3_microprops/fu_mp_stone_table_set.glb',
  umbrella_stall: 'models/s3_microprops/fu_mp_umbrella_stall.glb',
  etransit_restroom: 'models/s3_microprops/fu_mp_etransit_restroom.glb',
};

// Signboard slot coordinates measured in step 2 (facing +Z, mounted as FrontSide child plane).
export const S3_SIGN_SLOTS = {
  estate_gate: { x: -0.355, y: 3.94, z: 0.59, w: 3.70, h: 0.38, bg: '#1e2c3e', border: '#d8b46a', fg: '#f8e6b8' },
  school_gate_court: { x: -2.125, y: 3.86, z: 0.01, w: 3.30, h: 0.40, bg: '#741b1b', border: '#e3be6c', fg: '#fff1c7' },
};

const STREAM_IN_DIST = 320;
const STREAM_OUT_DIST = 390;

const plaqueTexCache = new Map();
function makeGatePlaqueTexture(name, slot) {
  const key = `${name}|${slot.bg}|${slot.border}`;
  if (plaqueTexCache.has(key)) return plaqueTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = slot.bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = slot.border;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = slot.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const len = (name || '').length;
  const px = len > 10 ? 34 : len > 7 ? 42 : 48;
  ctx.font = `bold ${px}px "Microsoft YaHei", "PingFang SC", sans-serif`;
  ctx.fillText(name || '运城社区', c.width * 0.5, c.height * 0.53, c.width - 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  plaqueTexCache.set(key, tex);
  return tex;
}

export function initS3Campus({ scene, pos, heightAt, groundAt, lighting = null, base = './' }) {
  const root = new THREE.Group();
  root.name = 'S3CampusRoot';
  scene.add(root);

  const assetBase = base.replace(/\/data\/?$/, '/').replace(/\/?$/, '/');
  const dataBase = assetBase + 'data/';
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Procedural 4x4 PBR campus atlas (campus_atlas_{c,n,mr}.webp, ?s3tex=0 falls back to vertex colours only).
  const useCampusTex = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('s3tex') === '0');
  const sharedMat = new THREE.MeshStandardMaterial({
    roughness: useCampusTex ? 1.0 : 0.85,
    metalness: useCampusTex ? 1.0 : 0.0,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  let atlasReady = !useCampusTex;
  if (useCampusTex) {
    const texLoader = new THREE.TextureLoader();
    const prepTex = (t, isSrgb) => {
      t.flipY = false;
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 4;
      if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const texBase = assetBase + 'tex/';
    let pending = 3;
    const onDone = () => {
      if (--pending <= 0) {
        atlasReady = true;
        sharedMat.needsUpdate = true;
        publishStats();
      }
    };
    sharedMat.map = texLoader.load(texBase + 'campus_atlas_c.webp', (t) => { prepTex(t, true); onDone(); }, undefined, onDone);
    prepTex(sharedMat.map, true);
    sharedMat.normalMap = texLoader.load(texBase + 'campus_atlas_n.webp', (t) => { prepTex(t, false); onDone(); }, undefined, onDone);
    prepTex(sharedMat.normalMap, false);
    sharedMat.normalScale = new THREE.Vector2(0.85, 0.85);
    const mrTex = texLoader.load(texBase + 'campus_atlas_mr.webp', (t) => { prepTex(t, false); onDone(); }, undefined, onDone);
    prepTex(mrTex, false);
    sharedMat.roughnessMap = mrTex;
    sharedMat.metalnessMap = mrTex;
  }
  if (lighting && typeof lighting.register === 'function') lighting.register(root);

  function sampleGround(x, z) {
    return typeof groundAt === 'function' ? groundAt(x, z) : heightAt(x, z);
  }

  const protoCache = new Map();
  const protoPending = new Map();
  function loadProto(kind) {
    const rel = S3_MODEL_FILES[kind];
    if (!rel) return Promise.resolve(null);
    if (protoCache.has(kind)) return Promise.resolve(protoCache.get(kind));
    if (protoPending.has(kind)) return protoPending.get(kind);
    const p = new Promise((resolve) => {
      loader.load(
        assetBase + rel,
        (gltf) => {
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse((o) => {
            if (!o.isMesh) return;
            const prev = o.material;
            o.material = sharedMat;
            o.castShadow = true;
            o.receiveShadow = true;
            if (prev && prev !== sharedMat && typeof prev.dispose === 'function') prev.dispose();
          });
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
          const entry = { scene: gltf.scene, minY };
          protoCache.set(kind, entry);
          protoPending.delete(kind);
          resolve(entry);
        },
        undefined,
        (err) => {
          console.warn('s3campus proto failed', kind, err);
          protoPending.delete(kind);
          resolve(null);
        }
      );
    });
    protoPending.set(kind, p);
    return p;
  }

  let pack = null;
  let disposed = false;
  let timer = 0.85;
  const active = new Map();
  const plaqueMatCache = new Map();

  // S3-10C 8-piece street micro-props sub-streamer (?s3mp=0 off, shares S3CampusRoot)
  const wantMicroprops = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('s3mp') === '0');
  const MP_IN_DIST = 220;
  const MP_OUT_DIST = 280;
  const mpProtoCache = new Map();
  const mpProtoPending = new Map();
  const mpActive = new Map();
  let mpPack = null;
  let mpAtlasReady = !wantMicroprops;
  const mpMat = new THREE.MeshStandardMaterial({
    roughness: 1.0,
    metalness: 1.0,
    vertexColors: false,
    side: THREE.FrontSide,
  });
  if (wantMicroprops) {
    const mpTexLoader = new THREE.TextureLoader();
    const prepMpTex = (t, isSrgb) => {
      t.flipY = false;
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 4;
      if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const mpTexBase = assetBase + 'tex/';
    let mpPend = 3;
    const onMpTex = () => {
      if (--mpPend <= 0) {
        mpAtlasReady = true;
        mpMat.needsUpdate = true;
        publishStats();
      }
    };
    mpMat.map = mpTexLoader.load(mpTexBase + 's3_microprops_c.webp', (t) => { prepMpTex(t, true); onMpTex(); }, undefined, onMpTex);
    prepMpTex(mpMat.map, true);
    mpMat.normalMap = mpTexLoader.load(mpTexBase + 's3_microprops_n.webp', (t) => { prepMpTex(t, false); onMpTex(); }, undefined, onMpTex);
    prepMpTex(mpMat.normalMap, false);
    mpMat.normalScale = new THREE.Vector2(0.85, 0.85);
    const mpMrTex = mpTexLoader.load(mpTexBase + 's3_microprops_mr.webp', (t) => { prepMpTex(t, false); onMpTex(); }, undefined, onMpTex);
    prepMpTex(mpMrTex, false);
    mpMat.roughnessMap = mpMrTex;
    mpMat.metalnessMap = mpMrTex;
  }

  function loadMpProto(kind) {
    const rel = S3_MICROPROP_FILES[kind];
    if (!rel) return Promise.resolve(null);
    if (mpProtoCache.has(kind)) return Promise.resolve(mpProtoCache.get(kind));
    if (mpProtoPending.has(kind)) return mpProtoPending.get(kind);
    const p = new Promise((resolve) => {
      loader.load(
        assetBase + rel,
        (gltf) => {
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse((o) => {
            if (!o.isMesh) return;
            const prev = o.material;
            o.material = mpMat;
            o.castShadow = true;
            o.receiveShadow = true;
            if (prev && prev !== mpMat && typeof prev.dispose === 'function') prev.dispose();
          });
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
          const entry = { scene: gltf.scene, minY };
          mpProtoCache.set(kind, entry);
          mpProtoPending.delete(kind);
          resolve(entry);
        },
        undefined,
        (err) => {
          console.warn('s3_microprops proto failed', kind, err);
          mpProtoPending.delete(kind);
          resolve(null);
        }
      );
    });
    mpProtoPending.set(kind, p);
    return p;
  }

  function spawnMicroprop(it) {
    if (mpActive.has(it.id)) return;
    mpActive.set(it.id, { pending: true, item: it });
    loadMpProto(it.kind).then((proto) => {
      if (disposed || !proto || !mpActive.has(it.id)) return;
      const half = (mpPack?.half && mpPack.half[it.kind]) || [1.2, 0.8];
      const footY = sampleFootprintMinY(sampleGround, it.x, it.z, it.yaw, half[0], half[1]);
      const yOff = -proto.minY;
      const wrap = new THREE.Group();
      wrap.name = it.id;
      wrap.userData.s3Microprop = it.kind;
      wrap.position.set(it.x, Number.isFinite(footY) ? footY : sampleGround(it.x, it.z), it.z);
      wrap.rotation.y = it.yaw;
      const meshRoot = proto.scene.clone(true);
      meshRoot.position.y = yOff;
      wrap.add(meshRoot);
      root.add(wrap);
      mpActive.set(it.id, { pending: false, group: wrap, x: it.x, z: it.z, kind: it.kind });
      publishStats();
    });
  }

  function getPlaqueMat(name, slot) {
    const k = `${name}|${slot.bg}`;
    if (plaqueMatCache.has(k)) return plaqueMatCache.get(k);
    const m = new THREE.MeshBasicMaterial({
      map: makeGatePlaqueTexture(name, slot),
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    plaqueMatCache.set(k, m);
    return m;
  }

  function spawnItem(it) {
    if (active.has(it.id)) return;
    active.set(it.id, { pending: true, item: it });
    loadProto(it.kind).then((proto) => {
      if (disposed || !proto || !active.has(it.id)) return;
      const half = (pack?.half && pack.half[it.kind]) || [2.5, 1.5];
      const footY = sampleFootprintMinY(sampleGround, it.x, it.z, it.yaw, half[0], half[1]);
      const yOff = -proto.minY;
      const wrap = new THREE.Group();
      wrap.name = it.id;
      wrap.userData.s3Kind = it.kind;
      wrap.userData.s3Name = it.name || '';
      wrap.position.set(it.x, Number.isFinite(footY) ? footY : sampleGround(it.x, it.z), it.z);
      wrap.rotation.y = it.yaw;

      const meshRoot = proto.scene.clone(true);
      meshRoot.position.y = yOff;
      wrap.add(meshRoot);

      const slot = S3_SIGN_SLOTS[it.kind];
      if (slot && it.name) {
        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(slot.w, slot.h),
          getPlaqueMat(it.name, slot)
        );
        plaque.name = `${it.id}-plaque`;
        plaque.position.set(slot.x, slot.y + yOff, slot.z);
        wrap.add(plaque);
      }

      root.add(wrap);
      active.set(it.id, { pending: false, group: wrap, x: it.x, z: it.z, kind: it.kind, name: it.name || '' });
      publishStats();
    });
  }

  function publishStats() {
    const byKind = {};
    let spawned = 0;
    for (const rec of active.values()) {
      if (rec.pending) continue;
      spawned++;
      byKind[rec.kind] = (byKind[rec.kind] || 0) + 1;
    }
    const mpByKind = {};
    let mpSpawned = 0;
    for (const rec of mpActive.values()) {
      if (rec.pending) continue;
      mpSpawned++;
      mpByKind[rec.kind] = (mpByKind[rec.kind] || 0) + 1;
    }
    window.__s3Stats = {
      loaded: !!pack,
      atlasReady,
      totalItems: pack?.items?.length || 0,
      active: spawned,
      byKind,
      microprops: {
        enabled: wantMicroprops,
        loaded: !!mpPack,
        atlasReady: mpAtlasReady,
        total: mpPack?.items?.length || 0,
        active: mpSpawned,
        byKind: mpByKind,
      },
    };
  }

  function refresh() {
    if (disposed) return;
    if (pack?.items) {
      const cands = [];
      for (const it of pack.items) {
        const d = Math.hypot(pos.x - it.x, pos.z - it.z);
        if (d <= STREAM_IN_DIST) cands.push({ it, d });
      }
      cands.sort((a, b) => a.d - b.d);
      for (const c of cands) spawnItem(c.it);

      for (const [id, rec] of active.entries()) {
        if (rec.pending) continue;
        if (Math.hypot(pos.x - rec.x, pos.z - rec.z) > STREAM_OUT_DIST) {
          if (rec.group) root.remove(rec.group);
          active.delete(id);
        }
      }
    }
    if (wantMicroprops && mpPack?.items) {
      const mpCands = [];
      for (const it of mpPack.items) {
        const d = Math.hypot(pos.x - it.x, pos.z - it.z);
        if (d <= MP_IN_DIST) mpCands.push({ it, d });
      }
      mpCands.sort((a, b) => a.d - b.d);
      for (const c of mpCands) spawnMicroprop(c.it);

      for (const [id, rec] of mpActive.entries()) {
        if (rec.pending) continue;
        if (Math.hypot(pos.x - rec.x, pos.z - rec.z) > MP_OUT_DIST) {
          if (rec.group) root.remove(rec.group);
          mpActive.delete(id);
        }
      }
    }
    publishStats();
  }

  fetch(dataBase + 's3_campus_pack.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!disposed && j && Array.isArray(j.items)) {
        pack = j;
        refresh();
      }
    })
    .catch((e) => console.warn('s3_campus_pack fetch', e));

  if (wantMicroprops) {
    fetch(dataBase + 's3_microprops_pack.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!disposed && j && Array.isArray(j.items)) {
          mpPack = j;
          refresh();
        }
      })
      .catch((e) => console.warn('s3_microprops_pack fetch', e));
  }

  function update(dt) {
    if (disposed || (!pack && !mpPack)) return;
    timer += dt;
    if (timer >= 0.85) {
      timer = 0;
      refresh();
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    active.clear();
    mpActive.clear();
    scene.remove(root);
    sharedMat.map?.dispose?.();
    sharedMat.normalMap?.dispose?.();
    sharedMat.roughnessMap?.dispose?.();
    sharedMat.metalnessMap?.dispose?.();
    sharedMat.dispose?.();
    mpMat.map?.dispose?.();
    mpMat.normalMap?.dispose?.();
    mpMat.roughnessMap?.dispose?.();
    mpMat.metalnessMap?.dispose?.();
    mpMat.dispose?.();
    for (const m of plaqueMatCache.values()) {
      m.map?.dispose?.();
      m.dispose?.();
    }
    plaqueMatCache.clear();
  }

  const api = { update, refresh, dispose, active, mpActive, root };
  window.__s3Campus = api;
  window.__s3Stats = {
    loaded: false,
    totalItems: 0,
    active: 0,
    byKind: {},
    microprops: { enabled: wantMicroprops, loaded: false, atlasReady: mpAtlasReady, total: 0, active: 0, byKind: {} },
  };
  return api;
}
