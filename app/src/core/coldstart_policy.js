// core/coldstart_policy.js — Pure startup deferral policy (zero DOM/Vite dependencies).

export const SALTLAKE_LAZY_Z = 400;
export const SALTLAKE_LAZY_Y = 60;

export function shouldDeferSaltlake({
  initSpotKey = null,
  initSpotObj = null,
  initZ = null,
  coldOpt = true,
  slLazy = true,
} = {}) {
  if (!coldOpt || !slLazy) return false;
  if (initSpotObj?.needSl) return false;
  if (initSpotKey === 'temple') return false;
  if (Number.isFinite(initZ) && initZ >= SALTLAKE_LAZY_Z) return false;
  return true;
}

export function shouldLoadSaltlakeForPos(camPos, playerPos = null) {
  if (camPos && (camPos.z >= SALTLAKE_LAZY_Z || camPos.y >= SALTLAKE_LAZY_Y)) return true;
  if (playerPos && playerPos.z >= SALTLAKE_LAZY_Z) return true;
  return false;
}
