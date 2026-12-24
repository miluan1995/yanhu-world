// core/shader_key.js — Safe customProgramCacheKey chaining without leaking
// THREE.Material.prototype.customProgramCacheKey (which stringifies onBeforeCompile).

export function prevShaderKey(mat, MaterialCtor) {
  if (!mat || typeof mat.customProgramCacheKey !== 'function') return '';
  if (MaterialCtor?.prototype && mat.customProgramCacheKey === MaterialCtor.prototype.customProgramCacheKey) {
    return '';
  }
  return String(mat.customProgramCacheKey() || '');
}

export function appendShaderKey(mat, suffix, MaterialCtor) {
  if (!mat) return mat;
  const prev = prevShaderKey(mat, MaterialCtor);
  mat.customProgramCacheKey = () => (prev ? prev + '|' : '') + suffix;
  return mat;
}
