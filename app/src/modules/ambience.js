// modules/ambience.js — Pure Web Audio API procedural spatial environmental soundscape (MIT, self-authored).
// Zero external audio files, zero network bytes, zero errors in headless environments.
// Layers: wind breeze, Salt Lake shoreline surf, downtown traffic hum, daytime birdsong,
// rain/storm patter & thunder, plus bronze heritage bell chime on landmark arrival.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

export function computeAmbienceMix({
  x = 0,
  z = 0,
  y = 0,
  rain = 0,
  storm = false,
  night = 0,
  speed = 0,
} = {}) {
  const n = clamp01(night);
  const r = clamp01(rain);
  const lake = smoothstep(1150, 2200, z);
  const wind = clamp01(0.18 + clamp01(y / 120) * 0.35 + lake * 0.18 + clamp01(speed / 20) * 0.12);
  const distCenter = Math.hypot(x, z);
  const cityNear = 1 - smoothstep(1400, 2600, distCenter);
  const city = clamp01(cityNear * (0.42 * (1 - n) + 0.18 * n));

  const nearParkOrHeritage =
    Math.hypot(x, z) < 160 ||
    Math.hypot(x + 668.9, z + 292.0) < 180 ||
    Math.hypot(x + 13522.3, z - 11388.5) < 260 ||
    Math.hypot(x + 6791.3, z + 12058.0) < 260 ||
    lake > 0.25;
  const birdBase = nearParkOrHeritage ? 0.34 : 0.16;
  const birds = clamp01(birdBase * (1 - n) * (1 - clamp01(r * 2)));

  const rainMix = clamp01(r + (storm ? 0.35 : 0));
  const thunder = storm ? 0.55 : 0;

  return {
    wind: +wind.toFixed(3),
    lake: +lake.toFixed(3),
    city: +city.toFixed(3),
    birds: +birds.toFixed(3),
    rain: +rainMix.toFixed(3),
    thunder: +thunder.toFixed(3),
  };
}

function makeNoiseBuffer(ctx, kind = 'pink', seconds = 3) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      data[i] = (last + 0.02 * w) / 1.02;
      last = data[i];
      data[i] *= 3.2;
    }
  } else {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.045;
      b6 = w * 0.115926;
    }
  }
  return buf;
}

export function initAmbience({ buttonEl = null } = {}) {
  const enabled = typeof location === 'undefined' || new URLSearchParams(location.search).get('audio') !== '0';
  let muted = false;
  let unlocked = false;
  let ctx = null;
  let master = null;
  const gains = {};
  let lastMix = computeAmbienceMix();
  let updateAcc = 0;
  let birdTimer = 2.0;
  let thunderTimer = 6.0;

  const syncBtn = () => {
    if (!buttonEl) return;
    buttonEl.textContent = (!enabled || muted) ? '🔇' : '🔊';
    buttonEl.classList.toggle('on', enabled && !muted && unlocked);
  };

  const ensureAudio = () => {
    if (!enabled || unlocked) return false;
    const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
    if (!AC) return false;
    try {
      ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume?.().catch(() => {});
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.42;
      master.connect(ctx.destination);

      const pink = makeNoiseBuffer(ctx, 'pink', 4);
      const brown = makeNoiseBuffer(ctx, 'brown', 4);

      const makeLayer = (name, buf, filterType, freq, q = 0.7) => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const flt = ctx.createBiquadFilter();
        flt.type = filterType;
        flt.frequency.value = freq;
        flt.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(flt).connect(g).connect(master);
        src.start();
        gains[name] = g;
        return { src, flt, g };
      };

      const windL = makeLayer('wind', pink, 'bandpass', 420, 0.9);
      const wLfo = ctx.createOscillator();
      const wLfoG = ctx.createGain();
      wLfo.frequency.value = 0.11;
      wLfoG.gain.value = 180;
      wLfo.connect(wLfoG).connect(windL.flt.frequency);
      wLfo.start();

      const lakeL = makeLayer('lake', brown, 'lowpass', 520, 0.6);
      const lLfo = ctx.createOscillator();
      const lLfoG = ctx.createGain();
      lLfo.frequency.value = 0.14;
      lLfoG.gain.value = 260;
      lLfo.connect(lLfoG).connect(lakeL.flt.frequency);
      lLfo.start();

      makeLayer('city', brown, 'lowpass', 240, 0.5);
      makeLayer('rain', pink, 'highshelf', 1900, 0.6);

      unlocked = true;
      syncBtn();
      return true;
    } catch {
      return false;
    }
  };

  const chirpBird = (vol) => {
    if (!ctx || !master || muted || vol <= 0.02) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const f0 = 2600 + Math.random() * 1400;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * (1.28 + Math.random() * 0.2), now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, now + 0.19);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.032 * vol, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      osc.connect(g).connect(master);
      osc.start(now);
      osc.stop(now + 0.22);
    } catch {}
  };

  const rollThunder = (vol) => {
    if (!ctx || !master || muted || vol <= 0.05) return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = makeNoiseBuffer(ctx, 'brown', 3.5);
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 110;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.24 * vol, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
      src.connect(flt).connect(g).connect(master);
      src.start(now);
      src.stop(now + 3.3);
    } catch {}
  };

  const triggerBell = () => {
    if (!enabled || muted) return;
    if (!unlocked) return;
    if (!ctx || !master) return;
    try {
      const now = ctx.currentTime;
      const fBase = 196;
      for (const [mul, amp, dur] of [[1.0, 0.12, 3.6], [2.0, 0.06, 2.5], [2.76, 0.035, 1.9], [4.07, 0.018, 1.3]]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(fBase * mul, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g).connect(master);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      }
    } catch {}
  };

  const toggleMute = () => {
    if (!unlocked) {
      ensureAudio();
      muted = false;
    } else {
      muted = !muted;
    }
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.12);
    api.muted = muted;
    api.unlocked = unlocked;
    syncBtn();
    return muted;
  };

  if (typeof window !== 'undefined' && enabled) {
    const onFirst = () => {
      if (!unlocked) ensureAudio();
      api.unlocked = unlocked;
      window.removeEventListener('pointerdown', onFirst);
      window.removeEventListener('keydown', onFirst);
    };
    window.addEventListener('pointerdown', onFirst, { passive: true });
    window.addEventListener('keydown', onFirst, { passive: true });
  }
  if (buttonEl) buttonEl.addEventListener('click', toggleMute);
  syncBtn();

  const api = {
    enabled,
    muted,
    unlocked,
    mix: lastMix,
    toggleMute,
    triggerBell,
    update(dt, state = {}) {
      const stepDt = Math.min(dt || 0.016, 0.1);
      updateAcc += stepDt;
      if (updateAcc >= 0.2) {
        updateAcc = 0;
        lastMix = computeAmbienceMix(state);
        api.mix = lastMix;
        api.unlocked = unlocked;
        if (ctx && master && !muted) {
          const now = ctx.currentTime;
          gains.wind?.gain.setTargetAtTime(lastMix.wind * 0.22, now, 0.35);
          gains.lake?.gain.setTargetAtTime(lastMix.lake * 0.38, now, 0.45);
          gains.city?.gain.setTargetAtTime(lastMix.city * 0.26, now, 0.45);
          gains.rain?.gain.setTargetAtTime(lastMix.rain * 0.32, now, 0.25);
        }
      }
      if (unlocked && !muted && lastMix.birds > 0.04) {
        birdTimer -= stepDt;
        if (birdTimer <= 0) {
          chirpBird(lastMix.birds);
          birdTimer = 2.4 + Math.random() * 4.5;
        }
      }
      if (unlocked && !muted && lastMix.thunder > 0.05) {
        thunderTimer -= stepDt;
        if (thunderTimer <= 0) {
          rollThunder(lastMix.thunder);
          thunderTimer = 8.0 + Math.random() * 11.0;
        }
      }
    },
  };
  if (typeof window !== 'undefined') window.__yhAudio = api;
  return api;
}
