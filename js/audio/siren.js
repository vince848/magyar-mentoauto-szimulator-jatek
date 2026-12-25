// Szirénahangok előállítása: a tölcséres hangszóró (illetve a légkürt) hangképének szintézise hurkolható mintákba.
// Felharmonikusokból épül fel, a tölcsér rezonanciáival, torzítással, két hangszóró fáziskülönbségével és a házfalak visszaverődésével.
const TAU = Math.PI * 2;

/** A tölcsér átvitele: mélyvágás, rezonanciacsúcsok, magasvágás. 10 Hz-es táblázat. */
export function hornTable(hp, peaks, lp) {
  const T = new Float32Array(1200);
  for (let i = 1; i < T.length; i++) {
    const f = i * 10, r = (f / hp) ** 2; let a = r / Math.sqrt((1 - r) ** 2 + 1.7 * r);
    for (const [pf, q, g] of peaks) { const x = q * (f / pf - pf / f); a *= 1 + g / Math.sqrt(1 + x * x); }
    T[i] = a / (1 + (f / lp) ** 2.6);
  }
  return T;
}
const ELECTRONIC = hornTable(560, [[830, 3.2, 1.1], [1420, 4.5, 1.5], [2380, 4, 2.4], [3450, 4.5, 2.2]], 6200);
const AIR = hornTable(330, [[700, 2.4, 0.9], [1150, 3.4, 1.8], [1950, 3.6, 1.6], [2900, 4.5, 1.0]], 3900);

const expo = (u, k) => (1 - Math.exp(-u * k)) / (1 - Math.exp(-k));
/** Hangkép: dur (s), freq(t) → [Hz, hangerő, belengés 0..1] */
const DEF = {
  // magyar „né-nó”: két állandó hang váltakozása, kvart távolságra
  neno: { dur: 4.8, table: ELECTRONIC, even: 0.42, drive: 1.9, freq(t) { const u = (t % 1.2) / 0.6, hi = u >= 1, v = (u % 1) * 0.6; const to = hi ? 588 : 441, from = hi ? 441 : 588; return [to + (from - to) * Math.exp(-v / 0.007), 0.3 + 0.7 * Math.min(1, v / 0.018), v]; } },
  // vijjogó (wail): kondenzátoros kisülésű, lassú fel-le futás
  vijjogo: { dur: 9.6, table: ELECTRONIC, even: 0.3, drive: 2.1, freq(t) { const u = t % 4.8; const k = u < 1.9 ? expo(u / 1.9, 2.3) : 1 - expo((u - 1.9) / 2.9, 1.9); return [590 + 900 * k, 0.82 + 0.18 * k, 1]; } },
  // gyors (yelp)
  gyors: { dur: 3.2, table: ELECTRONIC, even: 0.3, drive: 2.1, freq(t) { const u = (t % 0.32) / 0.32; const k = u < 0.42 ? expo(u / 0.42, 2) : 1 - expo((u - 0.42) / 0.58, 1.7); return [640 + 860 * k, 0.85 + 0.15 * k, 1]; } },
  // sűrített levegős kürt: két-két, kissé elhangolt tölcsér, lélegző indulással
  legkurt: { dur: 6.0, table: AIR, even: 0.95, drive: 1.5, air: true, detune: 1.006, freq(t) { const v = t % 0.75, hi = Math.floor(t / 0.75) % 2 === 1, a = Math.min(1, v / 0.055), z = Math.min(1, (0.75 - v) / 0.03); return [(hi ? 582 : 436) * (1 - 0.045 * Math.exp(-v / 0.03)), a * a * (3 - 2 * a) * z, v]; } },
};

function render(sr, d, seed) {
  const n = Math.round(d.dur * sr), out = new Float32Array(n), dt = 1 / sr;
  const voices = d.detune ? [1, d.detune] : [1];
  let rs = seed; const rnd = () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  // teljes fázis → hurokzáráshoz egész számú periódus
  let tot = 0; for (let i = 0; i < n; i++) tot += d.freq(i * dt)[0] * dt;
  voices.forEach((mul, vi) => {
    const fix = Math.round(tot * mul) / tot, det = vi * 1.7; let ph = det, wob = 0, wobT = 0;
    for (let i = 0; i < n; i++) {
      const [f0, g] = d.freq(i * dt), f = f0 * fix;
      if (i % 900 === 0) wobT = rnd() * 0.055; wob += (wobT - wob) * 0.0016; // apró hangerő-lebegés
      ph += f * dt; if (ph > 1e4) ph -= 1e4;
      const x = ph * TAU, c2 = 2 * Math.cos(x), kmax = Math.min(18, Math.floor(8200 / f)); let s0 = 0, s1 = Math.sin(x), s = 0;
      for (let k = 1; k <= kmax; k++) {
        const kf = k * f * 0.1, j = kf | 0, H = d.table[j] + (d.table[j + 1] - d.table[j]) * (kf - j);
        s += s1 * H * (k & 1 ? 1 : d.even) / k; const s2 = c2 * s1 - s0; s0 = s1; s1 = s2;
      }
      out[i] += s * g * (1 + wob);
    }
  });
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[i]));
  // légkürt: szelepsziszegés; mindkettő: erősítő/membrán torzítása
  const q = 1 / pk; let lpN = 0;
  for (let i = 0; i < n; i++) { let v = out[i] * q; if (d.air) { const w = rnd(); lpN += (w - lpN) * 0.35; v += (w - lpN) * 0.05 * d.freq(i * dt)[1]; } v += 0.1 * v * v; out[i] = Math.tanh(v * d.drive) / Math.tanh(d.drive); }
  // második hangszóró (1,1 ms) + homlokzatok visszhangja, körkörösen, hogy a hurok varratmentes legyen
  const mix = new Float32Array(n), taps = [[0.0011, 0.3, 1], [0.047, 0.13, 0.3], [0.083, 0.15, 0.24], [0.131, 0.1, 0.18], [0.197, 0.08, 0.14], [0.29, 0.05, 0.1]];
  for (let i = 0; i < n; i++) mix[i] = out[i];
  for (const [tm, g, a] of taps) { const o = Math.round(tm * sr); let lp = 0; for (let i = -2000; i < n; i++) { const v = out[(i - o + n * 2) % n]; lp += (v - lp) * a; if (i >= 0) mix[i] += lp * g; } }
  let hp = 0, e = 0; for (let i = 0; i < n; i++) { hp += (mix[i] - hp) * 0.02; mix[i] -= hp; e += mix[i] * mix[i]; }
  const k = 0.3 / Math.sqrt(e / n); for (let i = 0; i < n; i++) mix[i] *= k;
  return mix;
}
/** AudioBuffer (hurkolható) az adott hangképből. */
export function sirenBuffer(ctx, id) {
  const sr = Math.min(ctx.sampleRate, 44100), data = render(sr, DEF[id], 97 + id.length * 13), b = ctx.createBuffer(1, data.length, sr);
  b.copyToChannel(data, 0); return b;
}
export { render as renderSiren, DEF as SIRENS };
