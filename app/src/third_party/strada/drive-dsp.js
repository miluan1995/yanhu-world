// Self-contained AudioWorklet bridge built from Strada MIT PowerUnit & RoadNoise.
// Builds a Blob worklet so bundled Vite paths and GitHub Pages subpaths never break.
import { powerBank, PowerUnit } from './sonic-power.js';
import { RoadNoise } from './sonic-road.js';

export function createDriveBank(sampleRate) {
  const sine = new Float32Array(4096);
  for (let i = 0; i < sine.length; i++) sine[i] = Math.sin((i * Math.PI) / 2048);
  const cars = powerBank(sampleRate);
  return { sine, cars };
}

export function buildDriveWorkletSource() {
  const powerSrc = PowerUnit.toString();
  const roadSrc = RoadNoise.toString();
  return `
const Power = ${powerSrc};
const Surface = ${roadSrc};
class YanhuDriveSynth {
  constructor(sampleRate, bank) {
    this.rate = sampleRate;
    this.r = 1 / sampleRate;
    this.cars = bank.cars;
    this.id = 0;
    this.evMix = 0;
    this.power = new Power(sampleRate, bank);
    this.surface = new Surface(sampleRate, bank);
    this.target = new Float32Array(112);
    this.target[0] = 860;
    this.target[10] = 1;
    this.target[19] = 0.85;
    this.val = this.target.slice();
    this.delta = new Float32Array(112);
    this.slew = new Float64Array(112);
    this.quantum = 0;
    this.envelope = 0;
    this.control = 0;
    this.evPhaseA = 0;
    this.evPhaseB = 0;
    this.lowL = 0;
    this.lowR = 0;
    this.glassL = 0;
    this.glassR = 0;
    const pole = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / sampleRate);
    this.pDC = pole(24);
    this.pBlend = pole(9.5);
    this.pGlass = pole(1050);
  }
  set(data) {
    if (typeof data === 'number') {
      this.control = data;
      return;
    }
    if (this.envelope < 0.0001) this.val.set(data);
    const id = data[29] | 0;
    if (id !== this.id && this.cars[id]) {
      this.id = id;
      this.power.select(id);
    }
    this.evMix = data[111] || 0;
    this.target.set(data);
  }
  quiet() {
    if (!this.envelope) return;
    this.envelope = 0;
    this.power.quiet();
    this.surface.quiet();
    this.lowL = this.lowR = this.glassL = this.glassR = 0;
  }
  process(L, R) {
    const n = L.length;
    const dt = this.r;
    const x = this.val;
    const t = this.target;
    const dx = this.delta;
    const gain = this.control;
    if (!gain && this.envelope < 0.0001) {
      this.quiet();
      L.fill(0);
      R.fill(0);
      return;
    }
    if (n !== this.quantum) {
      this.quantum = n;
      for (let k = 0; k < x.length; k++) {
        const hz = k === 0 ? 110 : k === 9 ? 150 : k === 5 || k === 14 ? 32 : 52;
        this.slew[k] = (1 - Math.exp(-n * dt * hz)) / n;
      }
    }
    for (let k = 0; k < x.length; k++) dx[k] = (t[k] - x[k]) * this.slew[k];
    this.power.process(L, R, x, dx);
    const iceScale = 1 - Math.min(1, Math.max(0, this.evMix));
    if (iceScale < 0.99) {
      for (let i = 0; i < n; i++) {
        L[i] *= iceScale;
        R[i] *= iceScale;
      }
    }
    this.surface.add(L, R, x, dx);
    const ev = Math.min(1, Math.max(0, this.evMix));
    const speedNorm = Math.max(0, x[3]);
    const gas = Math.max(0, x[1]);
    const cab = x[14];
    for (let i = 0; i < n; i++) {
      this.envelope += this.pBlend * (gain - this.envelope);
      let l = L[i];
      let r = R[i];
      if (ev > 0.01 && speedNorm > 0.002) {
        const baseHz = 115 + speedNorm * 820;
        this.evPhaseA = (this.evPhaseA + baseHz * dt) % 1;
        this.evPhaseB = (this.evPhaseB + baseHz * 2.51 * dt) % 1;
        const whine = (Math.sin(this.evPhaseA * 6.2831853) * 0.65 + Math.sin(this.evPhaseB * 6.2831853) * 0.35) *
          (0.012 + 0.024 * gas) * Math.min(1, speedNorm * 7) * ev;
        l += whine;
        r += whine * 0.96;
      }
      this.glassL += this.pGlass * (l - this.glassL);
      this.glassR += this.pGlass * (r - this.glassR);
      if (cab > 0.01) {
        l += cab * 0.72 * (this.glassL - l);
        r += cab * 0.72 * (this.glassR - r);
      }
      this.lowL += this.pDC * (l - this.lowL);
      this.lowR += this.pDC * (r - this.lowR);
      l -= this.lowL;
      r -= this.lowR;
      const env = this.envelope * 0.28;
      L[i] = Math.tanh(l * env);
      R[i] = Math.tanh(r * env);
    }
  }
}
class YanhuDriveProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const bank = options.processorOptions.bank;
    this.synth = new YanhuDriveSynth(sampleRate, bank);
    this.port.onmessage = (e) => this.synth.set(e.data);
  }
  process(inputs, outputs) {
    const out = outputs[0];
    if (!out || !out.length) return true;
    const L = out[0];
    const R = out[1] || out[0];
    this.synth.process(L, R);
    return true;
  }
}
registerProcessor('yanhu-drive-processor', YanhuDriveProcessor);
`;
}
