// kit-2 (LOOP L20): the modular kit manifest (tools/kit/kit.json → public/data/kit.json) read by the app behind ?kitv=2.
// Own code, MIT like the repo. Default OFF: with no ?kitv (or ?kitv=0/1) nothing here is fetched or run, so the app behaves
// exactly as before (kit.json is not loaded, streetkit keeps the kit_props.glb meshes, furniture.js keeps its defaults).
// ?kitv=2 (first kit step): one canonical piece per duplicated item —
//   fu.bollard  石墩   furniture.js bollard (150 tris) replaces the 262-tri kit_props.glb 'bollard' in the ?streets=1 street kit
//   fu.rail_ped 人行护栏 furniture.js railBay with the kit dims (h 1.05 m = the glb panel height, 2.0 m panel, bars every
//                      0.16 m 【估】 → 180 tris) replaces both the 189-tri glb 'guardrail' and the 228-tri railBay default
// Both consumers (streetkit merged mesh, FurnKit instanced board) then build from the same generator. Draw calls do not change
// (streetkit props stay in its one merged mesh; FurnKit keeps its 'rail' / 'stone' / 'white' materials).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const KITV = (() => { try { return Number(new URLSearchParams(location.search).get('kitv') || 0) | 0; } catch { return 0; } })();
export const KIT2 = KITV >= 2;

// fallback dims = tools/kit/kit.json values at kit-2 (used if public/data/kit.json fails to load under ?kitv=2)
export const KIT_DIMS = { rail_ped: { h: 1.05, len: 2.0, bar: 0.16, post: 0.08, rail: 0.05 }, bollard: { h: 0.9, r: 0.1 } };
let manifest = null;
export async function loadKitManifest(base = './') {
  if (!KIT2) return null; if (manifest) return manifest;
  try { manifest = await (await fetch(base + 'data/kit.json')).json();
    const P = manifest.pieces || {}, r = P['fu.rail_ped']?.dims, b = P['fu.bollard']?.dims;
    if (r) Object.assign(KIT_DIMS.rail_ped, { len: r.panel ?? KIT_DIMS.rail_ped.len, h: r.h ?? KIT_DIMS.rail_ped.h, bar: r.bar ?? KIT_DIMS.rail_ped.bar });
    if (b) Object.assign(KIT_DIMS.bollard, { h: b.h ?? KIT_DIMS.bollard.h, r: b.r ?? KIT_DIMS.bollard.r });
  } catch (e) { console.warn('kitv: kit.json', e); manifest = { pieces: {} }; }
  return manifest;
}

// indexed copy (streetkit prop() walks .index); merged parts keep position + normal (uv dropped: streetkit world-projects tiles)
function indexed(parts) {
  const gs = parts.map(g => { const c = (g.index ? g.toNonIndexed() : g.clone()); for (const k of Object.keys(c.attributes)) if (k !== 'position' && k !== 'normal') c.deleteAttribute(k); return c; });
  let n = 0; for (const g of gs) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return mergeVertices(g);
}

// ?kitv=2: replace the duplicated streetkit templates by the canonical furniture.js pieces (ITEMS passed in to avoid a cycle).
// glb guardrail = 2 m panel along x, centred, y 0…1.05; railBay = unit length along +z from 0 (post at z = 0) → scale z by the
// panel length, centre, turn to x. glb bollard origin at its base, same as furniture.js bollard.
export function unifyStreetTemplates(tpl, ITEMS) {
  if (!KIT2 || !tpl) return tpl;
  const D = KIT_DIMS.rail_ped, rb = ITEMS.rail({ h: D.h, len: D.len, bar: D.bar, post: D.post, rail: D.rail });
  const rail = rb.hi.map(([g]) => g.clone()); for (const g of rail) { g.scale(1, 1, D.len); g.translate(0, 0, -D.len / 2); g.rotateY(Math.PI / 2); }
  const bo = ITEMS.bollard(KIT_DIMS.bollard).hi.map(([g]) => g.clone());
  const out = { ...tpl, guardrail: indexed(rail), bollard: indexed(bo) };
  if (typeof window !== 'undefined') window.__kitv = { v: KITV, tris: { guardrail: out.guardrail.index.count / 3, bollard: out.bollard.index.count / 3 },
    was: { guardrail: tpl.guardrail ? tpl.guardrail.index.count / 3 : null, bollard: tpl.bollard ? tpl.bollard.index.count / 3 : null } };
  return out;
}
