// A duda hangja: két membrános, csigatölcséres kürt (mély és magas) együtt, ahogy a furgonok orrában szól.
// A membrán ütközése adja a dús felhangokat, a tölcsér a fémes, átütő középhangot, a házfalak a visszhangot.
import { hornTable } from './siren.js';

const TAU = Math.PI * 2;
const SNAIL = hornTable(300, [[520, 1.6, 0.8], [1180, 3.2, 1.5], [2150, 3.6, 2.3], [3050, 4.2, 1.9], [4300, 4, 0.8]], 6800);
export const HORN_START = 0.5, HORN_LOOP = 1; // a hang eleje, majd az egy másodperces, varratmentesen ismételhető szakasz
/** f: a kürtök hangja (egész Hz, ettől zár a hurok); warm: a mély test aránya; bright: a felhangok ereje. */
export const HORNS = {
  mento: { f: [396, 499], a: [1, 0.86], warm: 0.55, bright: 1 },
  auto: { f: [418, 512], a: [1, 0.8], warm: 0.25, bright: 0.95 },
  kicsi: { f: [446], a: [1], warm: 0.1, bright: 0.85 },
  nagy: { f: [292, 367], a: [1, 0.9], warm: 0.7, bright: 0.8 },
};

/** Két csatornányi minta: [bal, jobb]. */
export function renderHorn(sr, d) {
  const n = Math.round((HORN_START + HORN_LOOP) * sr), dt = 1 / sr, voice = d.f.map((f, vi) => {
    const o = new Float32Array(n), K = Math.min(22, Math.floor(9500 / f)), A = [], P = [];
    for (let k = 1; k <= K; k++) { const x = k * f * 0.1, j = x | 0, H = SNAIL[j] + (SNAIL[j + 1] - SNAIL[j]) * (x - j); A.push((H * (k === 1 ? 1 + d.warm : 1) * (k % 2 ? 1 : 0.88)) / Math.pow(k, 1.25 - 0.4 * d.bright)); P.push(k * k * 0.11 + vi); }
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i * dt, on = 1 - Math.exp(-Math.max(0, t - vi * 0.004) / 0.011), open = 1 - Math.exp(-t / 0.035); // a membrán felpörög, a felhangok kicsit később nyílnak ki
      ph += f * (1 - 0.035 * Math.exp(-t / 0.014)) * dt; let s = 0; for (let k = 0; k < K; k++) s += A[k] * (k < 2 ? 1 : 0.35 + 0.65 * open) * Math.sin(TAU * (k + 1) * ph + P[k]);
      o[i] = s * on * (1 + 0.025 * Math.sin(TAU * 7 * t + vi * 2) + 0.018 * Math.sin(TAU * 13 * t + vi)); // apró, élő remegés
    }
    return o;
  });
  let pk = 0; const dry = new Float32Array(n); for (let i = 0; i < n; i++) { voice.forEach((v, k) => (dry[i] += v[i] * d.a[k])); pk = Math.max(pk, Math.abs(dry[i])); }
  for (let i = 0; i < n; i++) { const v = (dry[i] / pk) * 1.9; dry[i] = Math.tanh(v + 0.09 * v * v); }
  const taps = [[[0.0007, 0.22, 1], [0.021, 0.14, 0.4], [0.057, 0.13, 0.3], [0.109, 0.1, 0.22], [0.187, 0.07, 0.16], [0.281, 0.045, 0.12]], [[0.0011, 0.22, 1], [0.027, 0.14, 0.4], [0.049, 0.13, 0.3], [0.127, 0.1, 0.22], [0.171, 0.07, 0.16], [0.307, 0.045, 0.12]]];
  const out = taps.map((T) => { const m = Float32Array.from(dry); for (const [tm, g, a] of T) { const o = Math.round(tm * sr); let lp = 0; for (let i = o; i < n; i++) { lp += (dry[i - o] - lp) * a; m[i] += lp * g; } } let hp = 0; for (let i = 0; i < n; i++) { hp += (m[i] - hp) * 0.012; m[i] -= hp; } return m; });
  let e = 0; const s0 = Math.round(HORN_START * sr); for (const m of out) for (let i = s0; i < n; i++) e += m[i] * m[i]; const k = 0.3 / Math.sqrt(e / (2 * (n - s0))); for (const m of out) for (let i = 0; i < n; i++) m[i] *= k;
  return out;
}
export function hornBuffer(ctx, id) { const sr = 44100, ch = renderHorn(sr, HORNS[id]), b = ctx.createBuffer(2, ch[0].length, sr); ch.forEach((c, i) => b.copyToChannel(c, i)); return b; }
