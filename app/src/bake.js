// Default on (?bake=0 off; b2 round, 2026-12-03): Blender-baked sun visibility + sky occlusion for the salt-lake strip (tools/bake/, run in Actions).
// Own code, MIT like the repo. Two top-down maps (data/saltlake/bake/): strip = terrain extent at 1 m/px, plain = the
// villages band at 5 m/px; R = sun visibility, G = sky occlusion, each caused only by the strip's objects (the DEM's own
// shading cancels out in the bake), so they multiply cleanly into what the app already computes:
//  - sun visibility scales the DIRECT light, only beyond the CSM range (realtime shadows there already → no double shadow);
//  - sky occlusion scales the INDIRECT light (like an aoMap), faded in with distance so it does not stack on GTAO up close;
//  - both only on up-facing receiver surfaces (terrain, causeway deck, dykes, roofs, far plain), never on the casters.
// Knobs: ?bks= sun strength (2; >1 = vis^k, ≤1 = blend), ?bka= occlusion strength (3; >1 = occ^k), ?bksf=a,b sun fade-in metres (330,420),
// ?bkaf=a,b occlusion fade-in metres (20,80), ?bktao=1 keeps the r8 canopy discs (hidden by default: the bake replaces them).
const RECV = /^(sl-terrain|sl-far|sl-far-mirror|sl-face|sl-cw|sl-dyke)$/;   // sl-far-mirror shares the far material
import { appendShaderKey } from './core/shader_key.js';

export async function applyBake(root, { THREE, base, Q }) {
  const meta = await fetch(base + 'bake/bake.json').then(r => r.json());
  const loader = new THREE.TextureLoader();
  const load = async (r) => { const t = await loader.loadAsync(base + 'bake/' + r.file); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  const S = meta.regions.strip, P = meta.regions.plain;
  const [tS, tP] = await Promise.all([load(S), load(P)]);
  const fade = (k, d) => { const v = (Q.get(k) || d).split(',').map(Number); return new THREE.Vector2(v[0], v[1]); };
  const U = {
    uBkS: { value: tS }, uBkSR: { value: new THREE.Vector4(S.x0, S.z0, 1 / (S.x1 - S.x0), 1 / (S.z1 - S.z0)) },
    uBkP: { value: tP }, uBkPR: { value: new THREE.Vector4(P.x0, P.z0, 1 / (P.x1 - P.x0), 1 / (P.z1 - P.z0)) },
    uBkK: { value: new THREE.Vector2(+(Q.get('bks') ?? 2), +(Q.get('bka') ?? 3)) },   // b2: vis², occ³
    uBkSF: { value: fade('bksf', '330,420') }, uBkAF: { value: fade('bkaf', '20,80') },
  };
  // casters must never sample the map (their footprint is dark in it) → skip any material a non-receiver also uses
  const recvM = new Set(), otherM = new Set();
  root.traverse(o => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material];
    const recv = RECV.test(o.name) || (!o.name && !o.isInstancedMesh); for (const m of ms) (recv ? recvM : otherM).add(m); });
  let n = 0;
  for (const m of recvM) {
    if (otherM.has(m) || !m || !m.isMeshStandardMaterial || (m.userData.hooks || []).includes('lm')) continue;   // bake-2: UV2 lightmap has it
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vBkW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 bw = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          bw = instanceMatrix * bw;
        #endif
          vBkW = ( modelMatrix * bw ).xyz; }`);
      sh.fragmentShader = `varying vec3 vBkW; uniform sampler2D uBkS, uBkP; uniform vec4 uBkSR, uBkPR; uniform vec2 uBkK, uBkSF, uBkAF;
        vec2 yhBake( vec3 w ) {
          vec2 us = ( w.xz - uBkSR.xy ) * uBkSR.zw, up = ( w.xz - uBkPR.xy ) * uBkPR.zw;
          if ( all( greaterThan( us, vec2( 0.0 ) ) ) && all( lessThan( us, vec2( 1.0 ) ) ) ) return texture2D( uBkS, vec2( us.x, 1.0 - us.y ) ).rg;
          if ( all( greaterThan( up, vec2( 0.0 ) ) ) && all( lessThan( up, vec2( 1.0 ) ) ) ) return texture2D( uBkP, vec2( up.x, 1.0 - up.y ) ).rg;
          return vec2( 1.0 ); }
        ` + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec2 bk = yhBake( vBkW );
          float ny = smoothstep( 0.35, 0.8, inverseTransformDirection( normal, viewMatrix ).y ), dz = vViewPosition.z;
          // strength k: k <= 1 blends toward 1 (as before), k > 1 deepens as bk^k (keeps 1 at 1 → open areas untouched)
          float ks = max( uBkK.x, 1.0 ), ka = max( uBkK.y, 1.0 );
          float sv = mix( 1.0, pow( bk.x, ks ), clamp( ny * smoothstep( uBkSF.x, uBkSF.y, dz ) * min( uBkK.x, 1.0 ), 0.0, 1.0 ) );
          float ao = mix( 1.0, pow( bk.y, ka ), clamp( ny * smoothstep( uBkAF.x, uBkAF.y, dz ) * min( uBkK.y, 1.0 ), 0.0, 1.0 ) );
          reflectedLight.directDiffuse *= sv; reflectedLight.directSpecular *= sv;
          reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; }`);
    };
    m.userData.hooks = [...(m.userData.hooks || []), 'bake'];
    appendShaderKey(m, 'bake', THREE.Material); m.needsUpdate = true; n++;
  }
  // detached, not hidden: the planar mirror re-shows the objects it hides after each reflection render
  if (Q.get('bktao') !== '1') { const tao = []; root.traverse(o => { if (o.name === 'sl-tao') tao.push(o); }); for (const o of tao) o.parent.remove(o); }
  window.__yhBake = { materials: n, strip: [S.w, S.h], plain: [P.w, P.h], bytes: meta.total_bytes };
  return n;
}
