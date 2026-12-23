// core/night_facade.js — Material-driven night illumination contract for landmark GLBs
// Replaces per-landmark hardcoded material patches with deterministic material classification.

export function classifyNightMaterial(name = '', props = {}) {
  // Respect materials that already carry their own emissive map or emissive factor
  if (props.hasEmissiveMap || props.hasBaseEmissive) return null;

  const n = String(name || '');
  if (/curtain|glass|window|glaz/i.test(n)) {
    return { color: 0xffd89e, maxI: 0.48, role: 'glass' };
  }
  if (/boldyellow|gold|amber|sign|accent/i.test(n)) {
    return { color: 0xffd070, maxI: 0.22, role: 'accent' };
  }
  if (/whitealum|alum|facade|panel|cladding|wall/i.test(n)) {
    return { color: 0xffe8c8, maxI: 0.08, role: 'facade' };
  }
  if (/charcoal|champagne|steel|metal|frame|mullion/i.test(n) || (props.metalness >= 0.7 && props.roughness <= 0.45)) {
    return { color: 0xd8c6a8, maxI: 0.08, role: 'metal' };
  }
  return null;
}

export function attachNightFacade(grp, { isShot = false, PointLightCtor = null, uplights = [] } = {}) {
  if (isShot || !grp) return null;
  const mats = [];
  const seen = new Set();
  grp.traverse((o) => {
    if (!o.isMesh) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      const hasBaseEmissive = !!(m.emissive && (m.emissive.r > 0.01 || m.emissive.g > 0.01 || m.emissive.b > 0.01) && (m.emissiveIntensity ?? 1) > 0.01);
      const spec = classifyNightMaterial(m.name || '', {
        hasEmissiveMap: !!m.emissiveMap,
        hasBaseEmissive,
        metalness: m.metalness ?? 0,
        roughness: m.roughness ?? 1,
      });
      if (spec) {
        const maxI = Number.isFinite(m.userData?.nightMaxI) ? m.userData.nightMaxI : spec.maxI;
        const color = Number.isFinite(m.userData?.nightColor) ? m.userData.nightColor : spec.color;
        mats.push({ mat: m, color, maxI, role: spec.role });
      }
    }
  });

  const lights = [];
  if (PointLightCtor && uplights.length) {
    for (const u of uplights) {
      const l = new PointLightCtor(u.color ?? 0xffe4b8, 0, u.distance ?? 85, u.decay ?? 1.4);
      l.position.set(u.x, u.y, u.z);
      grp.add(l);
      lights.push({ light: l, maxI: u.intensity ?? 65 });
    }
  }

  return (mats.length || lights.length) ? { lights, mats } : null;
}

export function syncNightFacade(handle, nightFactor = 0) {
  if (!handle) return;
  const n = Math.max(0, Math.min(1, Number.isFinite(nightFactor) ? nightFactor : 0));
  for (const entry of handle.lights) {
    entry.light.intensity = n * entry.maxI;
  }
  for (const entry of handle.mats) {
    if (entry.mat.emissive) entry.mat.emissive.setHex(entry.color);
    entry.mat.emissiveIntensity = n * entry.maxI;
  }
}
