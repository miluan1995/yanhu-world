// tiers-1 (2026-12-06) · one graphics-quality table instead of scattered ?xx= switches. Own code, MIT like the repo.
// Method idea only (no code) from the 4-preset table + GPU-name advisor seen in 网上南宁 (research/competitors/reverse/REVERSE.md §C1-1).
//
// Imported right after wxpreset.js in main.js (ES modules evaluate in import order), so the tier fills in DEFAULTS for the existing
// URL knobs before any other module reads location.search. Explicit query params always win → every knob can still be A/B'd alone.
//
// Pick order: ?q=<tier> (or a legacy ?q=high|low|off) > automation (review shots: ?cam= / ?shot= / ?lookdev= / navigator.webdriver →
// 精细 = exactly the pre-tiers desktop defaults, never auto-detected, never probed) > the user's choice in the 画质 menu
// (localStorage yh-quality) > auto: GPU string (WEBGL_debug_renderer_info) + deviceMemory + cores + mobile detect, minus any step-down
// a 2-second fps probe recorded on this GPU (localStorage yh-quality-probe).
//
// 精细 sets NO knob: its frame is the main frame byte for byte (same pixel ratio cap 2, CSM 2048, MSAA 4, GTAO, bloom, grade, cuq 2,
// mirror .75 + MSAA 4, grass 141², city LOD0 900 m). Lower tiers trade resolution / shadows / mirror / clouds / grass / distance.

export const TIERS = ['phone', 'smooth', 'balanced', 'fine', 'ultra'];
export const TIER_NAME = { phone: '手机', smooth: '流畅', balanced: '均衡', fine: '精细', ultra: '极致' };
const ALIAS = { 手机: 'phone', 流畅: 'smooth', 均衡: 'balanced', 精细: 'fine', 极致: 'ultra', mobile: 'phone', lowest: 'phone',
  medium: 'balanced', ultra: 'ultra', fine: 'fine', balanced: 'balanced', smooth: 'smooth', phone: 'phone' };

// The table. pr = [pixel-ratio cap, scale] → setPixelRatio(min(dpr, cap) × scale). mobile = the light render path (no shadow maps,
// no post chain, mobile props/clutter/decals). lq = Lighting quality ('high' = MSAA + GTAO, 'low' = no MSAA / GTAO, 1024 shadows).
// q = URL knob defaults (only applied where the URL does not set the knob):
//   shm shadow map px · csmc CSM cascades · msaa composer samples · aos GTAO samples · aodist GTAO prepass distance m
//   slr mirror RT scale · mirms mirror MSAA · cuq cloud quality 1–3 · gr2n/gr2s/gr2f0/gr2f1 near-grass grid / spacing / fade
//   (grass fade end gr2f1 must stay inside the ring n·s/2: 手机 6.6 m, 流畅 6.1, 均衡 6.7, 精细 7.8, 极致 10.0)
//   cull contribution-cull px (bigger = fewer small far meshes) · sldet strip detail distance m · shd small-caster shadow distance m
//   citylod0 city LOD0 (full building detail) distance m · gi probe-grid GI bake
export const TABLE = {
  phone:    { pr: [1.5, 1],    mobile: true,  lq: 'high', q: { cuq: '1', slr: '0.5', mirms: '0', gr2n: '101', gr2s: '0.13', gr2f0: '3.8', gr2f1: '6.4',
                                                               cull: '3', sldet: '800', citylod0: '600', gi: '0' } },
  smooth:   { pr: [1.25, 0.75], mobile: false, lq: 'low',  q: { csmc: '2', cuq: '1', slr: '0.5', mirms: '0', gr2n: '101', gr2s: '0.12', gr2f0: '3.8', gr2f1: '6.0',
                                                               cull: '2.5', sldet: '1000', shd: '100', citylod0: '700', gi: '0' } },
  balanced: { pr: [1.5, 0.85], mobile: false, lq: 'high', q: { csmc: '2', msaa: '2', aos: '8', aodist: '250', slr: '0.6', mirms: '2', gr2n: '121', gr2f0: '4', gr2f1: '6.4',
                                                               cull: '2', sldet: '1200', shd: '130', citylod0: '800' } },
  fine:     { pr: [2, 1],      mobile: false, lq: 'high', q: {} },
  ultra:    { pr: [2, 1],      mobile: false, lq: 'high', q: { shm: '4096', csmc: '3', aos: '16', aodist: '600', slr: '1', cuq: '3', gr2n: '181', gr2f0: '6', gr2f1: '9.4',
                                                               cull: '1', sldet: '2500', shd: '240', citylod0: '1200' } },
};

const LS = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const lsGet = (k) => { try { return LS?.getItem(k) ?? null; } catch (e) { return null; } };
const lsSet = (k, v) => { try { v === null ? LS?.removeItem(k) : LS?.setItem(k, v); } catch (e) { /* private mode */ } };

const url = new URLSearchParams(location.search);
// knobs a tier filled in on an earlier load are listed in ?qa= (the address bar keeps them after replaceState): drop them first, so a
// reload / a tier change never treats them as explicit overrides
const hadQA = url.get('qa') !== null;
if (hadQA) { for (const k of url.get('qa').split(',')) url.delete(k); url.delete('qa'); }
const UA = navigator.userAgent || '';
export const IS_MOBILE_DEVICE = matchMedia('(pointer:coarse)').matches || /Mobi|Android|iPhone|iPad/i.test(UA)
  || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);   // iPadOS reports a Mac UA
export const AUTOMATION = navigator.webdriver === true || ['cam', 'shot', 'lookdev'].some(k => url.get(k) !== null);

// ---------- WebGL2 probe (GPU string; also the clean failure path) ----------
function probeGL() {
  const r = { ok: false, gpu: '', vendor: '', maxTex: 0 };
  try {
    const c = document.createElement('canvas'); const gl = c.getContext('webgl2');
    if (!gl) return r;
    r.ok = true; r.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    r.gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    r.vendor = String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) { r.ok = false; }
  return r;
}
export const GL = probeGL();

// ---------- auto recommendation (no network, no fingerprint upload) ----------
// returns { tier, why }
export function recommend(gpu = GL.gpu, mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency, mobile = IS_MOBILE_DEVICE) {
  const g = gpu.toLowerCase(); let t = 'balanced', why = 'unknown GPU → 均衡';
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(g)) { t = 'phone'; why = 'software renderer'; }
  else if (mobile) { t = 'phone'; why = 'mobile device'; }
  else {
    let m;
    if ((m = g.match(/rtx\s*(\d{2})(\d{2})\s*(ti|super)?/))) {   // RTX 2060 … 5090
      const gen = +m[1], cls = +m[2], plus = !!m[3];
      // 极致: 2060 SUPER / 2070+ / 3070+ / 4070+ / 5070+ (user brief: 极致 for 2060S / 3070); 3060 Ti counts with the 3070 class
      if (cls >= 70 || (cls === 60 && plus && (gen === 20 || gen === 30))) { t = 'ultra'; why = 'RTX ' + m[1] + m[2] + (m[3] ? ' ' + m[3] : '') + ' → 极致'; }
      else { t = 'fine'; why = 'RTX ' + m[1] + m[2] + ' → 精细'; }
    } else if ((m = g.match(/rx\s*(\d)(\d)(\d)0\s*(xt)?/))) {     // Radeon RX 5000–9000
      const gen = +m[1], cls = +m[2];
      if (gen >= 6 && cls >= 7) { t = 'ultra'; why = 'Radeon RX ' + gen + cls + '00+ → 极致'; }
      else if (gen >= 5 && cls >= 6) { t = 'fine'; why = 'Radeon RX → 精细'; }
      else { t = 'balanced'; why = 'Radeon RX entry → 均衡'; }
    } else if (/arc\s*a7|arc\s*b5|arc\s*b7/.test(g)) { t = 'fine'; why = 'Intel Arc → 精细'; }
    else if (/gtx\s*16|gtx\s*10[78]0|arc\s*a/.test(g)) { t = 'balanced'; why = 'GTX 16/1070+ → 均衡'; }
    else if (/gtx|quadro|geforce|radeon\s*(pro|r9|rx)/.test(g)) { t = 'smooth'; why = 'older discrete GPU → 流畅'; }
    else if (/apple m\d+ (pro|max|ultra)/.test(g)) { t = 'fine'; why = 'Apple M Pro/Max → 精细'; }
    else if (/apple m\d/.test(g)) { t = 'balanced'; why = 'Apple M → 均衡'; }
    else if (/apple gpu|apple/.test(g)) { t = 'balanced'; why = 'Apple GPU (name masked) → 均衡'; }
    else if (/intel|uhd|iris|hd graphics|radeon\(tm\) graphics|radeon graphics|vega \d|mali|adreno|powervr/.test(g)) { t = 'smooth'; why = 'integrated GPU → 流畅'; }
  }
  // memory / cores caps (deviceMemory is rounded and capped at 8 by the browser; absent on Firefox / Safari)
  const cap = (c, w) => { if (TIERS.indexOf(t) > TIERS.indexOf(c)) { t = c; why += ' · ' + w; } };
  if (mem && mem <= 2) cap('phone', mem + ' GB RAM'); else if (mem && mem <= 4) cap('smooth', mem + ' GB RAM');
  if (cores && cores <= 2) cap('smooth', cores + ' cores'); else if (cores && cores <= 4) cap('balanced', cores + ' cores');
  return { tier: t, why };
}

const norm = (v) => { if (!v) return null; v = String(v).trim().toLowerCase(); return ALIAS[v] || ALIAS[String(v).trim()] || null; };
const PROBE_KEY = 'yh-quality-probe';   // { gpu, tier } — the lowest tier the fps probe reached on this GPU
const probeRec = (() => { try { const p = JSON.parse(lsGet(PROBE_KEY) || 'null'); return p && p.gpu === GL.gpu && TIERS.includes(p.tier) ? p : null; } catch (e) { return null; } })();

// ---------- pick ----------
const qRaw = url.get('q');
let tier, source, legacyLQ = null, why = '';
if (qRaw === 'high' || qRaw === 'low' || qRaw === 'off') {   // pre-tiers ?q= (lighting.js quality): exact old behaviour on the 精细 table
  tier = 'fine'; source = 'legacy-q'; legacyLQ = qRaw;
} else if (norm(qRaw)) { tier = norm(qRaw); source = 'url'; }
else if (AUTOMATION) { tier = 'fine'; source = 'automation'; }
else if (norm(lsGet('yh-quality'))) { tier = norm(lsGet('yh-quality')); source = 'saved'; }
else {
  const r = recommend(); tier = r.tier; why = r.why; source = 'auto';
  if (probeRec && TIERS.indexOf(probeRec.tier) < TIERS.indexOf(tier)) { tier = probeRec.tier; why += ' · fps probe → ' + TIER_NAME[tier]; }
}
const T = TABLE[tier];

// fill knob defaults (explicit URL params win), like wxpreset.js
{ const filled = []; for (const [k, v] of Object.entries(T.q)) if (url.get(k) === null) { url.set(k, v); filled.push(k); }
  if (filled.length) url.set('qa', filled.join(','));
  const s = url.toString();
  if (filled.length || hadQA) history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); }

export const QUALITY = {
  tier, name: TIER_NAME[tier], source, why, gpu: GL.gpu, webgl2: GL.ok,
  mobile: legacyLQ ? IS_MOBILE_DEVICE : T.mobile,   // legacy ?q=high|low|off kept the old rule: mobile devices always take the light path
  lq: legacyLQ || T.lq,
  pixelRatio: () => Math.min(devicePixelRatio || 1, T.pr[0]) * T.pr[1],
  auto: source === 'auto',
};
window.__yhQuality = QUALITY;
console.log('quality tier', tier, TIER_NAME[tier], source, why, GL.gpu);

// ---------- WebGL2 failure: clean message instead of a blank page ----------
export function webglFailMessage(detail = '') {
  const L = document.getElementById('loading'); if (!L) return;
  L.innerHTML = '<h1 style="font-weight:500;letter-spacing:.3em;margin:0 0 12px">网上盐湖</h1>'
    + '<div style="max-width:320px;text-align:center;line-height:1.7;font-size:14px">这台设备或浏览器无法创建 WebGL 2 画面。<br>'
    + '请在浏览器设置里开启「硬件加速 / 图形加速」，或换用最新版 Chrome、Edge、Safari 后再打开。</div>'
    + (detail ? '<div style="margin-top:12px;font-size:11px;opacity:.5;max-width:320px;word-break:break-all">' + String(detail).replace(/[<>&]/g, '') + '</div>' : '');
  L.style.opacity = '1';
}

// ---------- tiny in-game 画质 menu (own design: a chip in the top-right panel, a 6-row popover) ----------
export function mountQualityUI() {
  const panel = document.getElementById('panel'); if (!panel || document.getElementById('qbtn')) return;
  const st = document.createElement('style');
  st.textContent = '#qbtn{min-width:76px}#qpop{position:fixed;right:10px;top:52px;z-index:8;background:#11161cf2;color:#eee;border:1px solid #fff2;border-radius:12px;padding:8px;font-size:13px;display:none;width:208px;box-shadow:0 6px 24px #0007}'
    + '#qpop.open{display:block}#qpop button{display:flex;width:100%;justify-content:space-between;align-items:center;background:none;border:0;color:inherit;padding:9px 10px;border-radius:8px;font-size:14px;cursor:pointer;min-height:40px}'
    + '#qpop button:hover{background:#ffffff14}#qpop button.on{background:#d8c39a;color:#222}#qpop small{opacity:.6;font-size:11px}#qpop .qn{padding:6px 10px 2px;opacity:.55;font-size:11px;line-height:1.5}'
    + 'body.shot #qpop{display:none!important}#qtoast{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9;background:#11161ce8;color:#eee;padding:8px 14px;border-radius:10px;font-size:13px;opacity:0;transition:opacity .4s;pointer-events:none}#qtoast.show{opacity:1}';
  document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'qbtn'; btn.setAttribute('aria-haspopup', 'true');
  btn.textContent = '画质 · ' + QUALITY.name; panel.appendChild(btn);
  const pop = document.createElement('div'); pop.id = 'qpop'; pop.setAttribute('role', 'menu');
  const saved = norm(lsGet('yh-quality'));
  const hint = { phone: '最省电', smooth: '集显/老显卡', balanced: '多数电脑', fine: '独显', ultra: '2060S / 3070 以上' };
  const rows = [['auto', '自动', QUALITY.auto ? '当前：' + QUALITY.name : '按显卡推荐'], ...[...TIERS].reverse().map(t => [t, TIER_NAME[t], hint[t]])];
  for (const [id, label, sub] of rows) {
    const b = document.createElement('button'); b.setAttribute('role', 'menuitemradio');
    const on = id === 'auto' ? !saved && QUALITY.source === 'auto' : (saved === id || ((QUALITY.source === 'url' || QUALITY.source === 'legacy-q') && QUALITY.tier === id));
    b.className = on ? 'on' : ''; b.innerHTML = '<span>' + label + '</span><small>' + sub + '</small>';
    b.onclick = (e) => { e.stopPropagation(); lsSet('yh-quality', id === 'auto' ? null : id); if (id === 'auto') lsSet(PROBE_KEY, null);
      const u = new URLSearchParams(location.search); if (u.get('qa') !== null) { for (const k of u.get('qa').split(',')) u.delete(k); u.delete('qa'); }   // drop this tier's filled defaults
      u.delete('q'); location.search = u.toString(); };
    pop.appendChild(b);
  }
  const note = document.createElement('div'); note.className = 'qn'; note.textContent = '切换后会重新加载。显卡：' + (GL.gpu || '未知').replace(/ANGLE \(|\)$/g, '').slice(0, 60); pop.appendChild(note);
  document.body.appendChild(pop);
  btn.onclick = (e) => { e.stopPropagation(); pop.classList.toggle('open'); };
  addEventListener('pointerdown', (e) => { if (!pop.contains(e.target) && e.target !== btn) pop.classList.remove('open'); });
}

export function toast(msg, ms = 4200) {
  let t = document.getElementById('qtoast'); if (!t) { t = document.createElement('div'); t.id = 'qtoast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- 2-second fps probe (auto tier only): < 45 fps → one tier down ----------
// Called every frame from the main loop with dt (s). Warm-up 1.5 s after the world is interactive, then a 2 s window; a step-down
// lowers the pixel ratio live (onStep) and records the tier for this GPU so the next load builds the lower tier fully
// (shadows / mirror / clouds / grass are build-time). At most two step-downs per session; never below 手机.
let pState = { phase: 'wait', t: 0, n: 0, steps: 0 };
export function fpsProbe(dt, ready, onStep) {
  if (!QUALITY.auto || AUTOMATION || pState.phase === 'done' || !ready) return;
  const now = performance.now() / 1000, d = pState.last ? now - pState.last : 0; pState.last = now;   // wall clock (the loop's dt is clamped at 50 ms)
  if (document.hidden || d > 1) { pState.t = 0; pState.n = 0; return; }
  pState.t += d;
  if (pState.phase === 'wait') { if (pState.t > 1.5) { pState = { ...pState, phase: 'measure', t: 0, n: 0 }; } return; }
  pState.n++;
  if (pState.t < 2) return;
  const fps = pState.n / pState.t; window.__yhProbe = (window.__yhProbe || []).concat([{ tier: QUALITY.tier, fps: Math.round(fps * 10) / 10 }]);
  const i = TIERS.indexOf(QUALITY.tier);
  if (fps < 45 && i > 0 && pState.steps < 2) {
    const nt = TIERS[i - 1]; QUALITY.tier = nt; QUALITY.name = TIER_NAME[nt];
    lsSet(PROBE_KEY, JSON.stringify({ gpu: GL.gpu, tier: nt }));
    const T2 = TABLE[nt]; onStep && onStep(Math.min(devicePixelRatio || 1, T2.pr[0]) * T2.pr[1], nt);
    const b = document.getElementById('qbtn'); if (b) b.textContent = '画质 · ' + TIER_NAME[nt];
    toast('帧率偏低（' + Math.round(fps) + ' fps），已切到「' + TIER_NAME[nt] + '」，下次打开完全生效');
    pState = { phase: 'wait', t: 0, n: 0, steps: pState.steps + 1, last: now };
  } else pState.phase = 'done';
}
