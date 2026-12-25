// A forgalom járműtípusai: személyautók görbékkel megadva, haszonjárművek dobozos felépítéssel.
import { Geo, K, PAINT, GLASS, MIRROR, BLACK, PLAST, DARK, CHROME, GAP, SILVER, LENS, HEAD, DRL, TAIL, STOP, INDL, INDR, PLATE, EU, INK, WHITE, LED, CABIN, RED, YELLOW, STEEL, wheel, curve } from './cars.js';
import { CARS } from './carspecs.js';
import { carBody } from './carbody.js';
import { clamp, lerp } from '../core/utils.js';

// ───────── haszonjárművek ─────────
/** Hengeres élű doboz: a függőleges és a tetőélek is le vannak kerekítve. */
function hull(g, W, y0, y1, z0, z1, k, r = 0.14, n = 3) {
  const C = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; C.push([W - r + Math.cos(a) * r, z1 - r + Math.sin(a) * r]); } for (let i = 0; i <= n; i++) { const a = (1 + i / n) * Math.PI / 2; C.push([-W + r + Math.cos(a) * r, z1 - r + Math.sin(a) * r]); } for (let i = 0; i <= n; i++) { const a = (2 + i / n) * Math.PI / 2; C.push([-W + r + Math.cos(a) * r, z0 + r + Math.sin(a) * r]); } for (let i = 0; i <= n; i++) { const a = (3 + i / n) * Math.PI / 2; C.push([W - r + Math.cos(a) * r, z0 + r + Math.sin(a) * r]); }
  const cz = (z0 + z1) / 2, R = [[y0, 0], [y1 - r, 0]]; for (let i = 1; i <= n; i++) { const a = (i / n) * Math.PI / 2; R.push([y1 - r + Math.sin(a) * r, r * (1 - Math.cos(a))]); }
  const P = (c, [y, d]) => { const dx = c[0] - 0, dz = c[1] - cz, ex = W, ez = (z1 - z0) / 2; return [dx * (1 - d / ex), y, cz + dz * (1 - d / ez)]; };
  for (let i = 0; i < C.length; i++) { const a = C[i], b = C[(i + 1) % C.length]; for (let j = 0; j < R.length - 1; j++) g.q(P(b, R[j]), P(a, R[j]), P(a, R[j + 1]), P(b, R[j + 1]), k); g.t(P(b, R[R.length - 1]), P(a, R[R.length - 1]), [0, y1 + 0.02, cz], k); }
}
/** 5×7-es pontmátrix-számjegyek a buszok viszonylatjelzőjéhez. */
const DOT = { 0: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'], E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'] };
function digits(txt, d, put) { [...txt].forEach((ch, c) => DOT[ch].forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') put((c * 6 + x) * d, (6 - y) * d, d * 0.8); }))); }

/** Kék városi busz, 12 m. */
function bus(lod) {
  const g = new Geo(), L = 6, W = 1.275; hull(g, W, 0.3, 3.02, -L, L, PAINT, 0.2, lod ? 2 : 4); g.box(-W + 0.1, 0.2, -L + 0.3, W - 0.1, 0.4, L - 0.3, DARK);
  const x = W + 0.004;
  for (const s of [1, -1]) {
    g.flank(s, x, 1.2, 2.66, -L + 0.25, L - 0.24, BLACK); const N = 8, pw = (2 * L - 0.62) / N;
    for (let i = 0; i < N; i++) { const z = -L + 0.3 + i * pw; g.flank(s, x + 0.004, 1.27, 2.58, z, z + pw - 0.07, GLASS); if (!lod && i % 2) g.flank(s, x + 0.008, 2.2, 2.215, z, z + pw - 0.07, STEEL); if (!lod) g.flank(s, x + 0.007, 1.28, 2.0, z + 0.3, z + 0.42, K(0x1d4f8c, 0, 0.7)); }
    g.flank(s, x, 0.3, 0.44, -L + 0.2, L - 0.2, PLAST); if (!lod) { g.flank(s, x + 0.001, 1.02, 1.07, -L + 0.2, L - 0.2, WHITE); for (const z of [-4.6, -1.9, 1.2]) g.flank(s, x + 0.001, 0.46, 1.0, z, z + 0.012, GAP); }
    for (const z of [-3.1, 3.25]) { const R = 0.56; for (let i = 0, n = lod ? 5 : 12; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, y = 0.48; g.sq(s, [s * (x + 0.002), 0.28, z - Math.cos(a) * R], [s * (x + 0.002), 0.28, z - Math.cos(b) * R], [s * (x + 0.002), y + Math.sin(b) * R, z - Math.cos(b) * R], [s * (x + 0.002), y + Math.sin(a) * R, z - Math.cos(a) * R], DARK); } }
    if (s < 0) for (const z of [-3.95 + 0.05, -0.35, 4.32]) { // kétszárnyú ajtók
      g.flank(s, x + 0.012, 0.34, 2.6, z, z + 1.3, BLACK); for (const k of [0, 1]) { g.flank(s, x + 0.018, 0.5, 2.5, z + 0.07 + k * 0.62, z + 0.62 + k * 0.62, GLASS); if (!lod) g.box(-x - 0.05, 1.0, z + 0.58 + k * 0.1, -x - 0.02, 1.9, z + 0.61 + k * 0.1, YELLOW); }
    }
    // tükrök
    g.box(s * (W - 0.05), 2.62, L - 0.08, s * (W + 0.2), 2.68, L + 0.14, BLACK); g.box(s * (W + 0.06), 2.05, L + 0.02, s * (W + 0.28), 2.6, L + 0.16, BLACK); g.face(s > 0 ? W + 0.08 : -W - 0.26, 2.1, s > 0 ? W + 0.26 : -W - 0.08, 2.55, L + 0.018, -1, MIRROR);
    // lámpák
    const X = s * 0.98; g.box(X - 0.2, 0.62, L - 0.05, X + 0.2, 0.88, L + 0.012, LENS); g.face(X - 0.15, 0.67, X + 0.02, 0.83, L + 0.016, 1, HEAD); g.face(X + 0.04, 0.67, X + 0.17, 0.83, L + 0.016, 1, s > 0 ? INDL : INDR); g.face(X - 0.18, 0.86, X + 0.18, 0.885, L + 0.017, 1, DRL);
    g.box(s * 1.13 - 0.09, 0.85, -L - 0.012, s * 1.13 + 0.09, 1.2, -L + 0.05, TAIL); g.face(s * 1.13 - 0.09, 1.22, s * 1.13 + 0.09, 1.4, -L - 0.006, -1, s > 0 ? INDL : INDR);
  }
  { // a sarkokra is ráforduló, egybefüggő szélvédő és kijelzősáv
    const n = lod ? 2 : 5, r = 0.206, C = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; C.push([W - 0.2 + Math.cos(a) * r, L - 0.2 + Math.sin(a) * r]); } for (let i = n; i >= 0; i--) C.push([-C[i][0], C[i][1]]);
    for (let i = 0; i < C.length - 1; i++) { const [ax, az] = C[i], [bx, bz] = C[i + 1], mid = i === n; for (const [ya, yb, k] of [[1.02, 1.08, BLACK], [1.08, 2.5, mid || i === n - 1 || i === n + 1 ? GLASS : BLACK], [2.5, 2.83, BLACK]]) g.q([bx, ya, bz], [ax, ya, az], [ax, yb, az], [bx, yb, bz], k); }
  }
  g.box(-1.12, 1.3, -L - 0.006, 1.12, 2.5, -L + 0.08, GLASS); g.box(-1.16, 0.3, L - 0.05, 1.16, 0.56, L + 0.02, PLAST); g.box(-1.16, 0.3, -L - 0.02, 1.16, 0.6, -L + 0.05, PLAST);
  g.box(-0.95, 0.66, -L - 0.008, 0.95, 1.2, -L, K(0x0a5b98, 0, 0.5)); if (!lod) for (let i = 0; i < 7; i++) g.face(-0.8, 0.7 + i * 0.066, 0.8, 0.72 + i * 0.066, -L - 0.011, -1, DARK);
  g.box(-0.5, 2.62, -L - 0.01, 0.5, 2.86, -L, BLACK); g.box(-0.27, 0.62, L, 0.27, 0.73, L + 0.03, PLATE); g.box(-0.27, 0.62, -L - 0.03, 0.27, 0.73, -L, PLATE); g.box(-0.4, 2.92, -L - 0.01, 0.4, 2.96, -L + 0.02, STOP);
  if (lod < 2) { digits('105', 0.036, (a, b, d) => g.face(-0.96 + a, 2.58 + b, -0.96 + a + d, 2.58 + b + d, L + 0.014, 1, LED)); g.face(-0.12, 2.66, 0.95, 2.7, L + 0.014, 1, LED); g.face(-0.12, 2.76, 0.8, 2.79, L + 0.014, 1, LED); digits('105', 0.026, (a, b, d) => g.face(0.24 - a - d, 2.65 + b, 0.24 - a, 2.65 + b + d, -L - 0.014, -1, LED));
    g.q([0.12, 1.06, L + 0.02], [-0.5, 1.12, L + 0.02], [-0.5, 1.15, L + 0.02], [0.12, 1.09, L + 0.02], BLACK); }
  // tetőn: klíma, akkumulátor
  g.box(-0.85, 3.0, -4.4, 0.85, 3.24, -2.0, WHITE); g.box(-0.75, 3.0, 0.4, 0.75, 3.16, 1.9, WHITE); if (!lod) for (let i = 0; i < 9; i++) g.box(-0.8, 3.24, -4.3 + i * 0.25, 0.8, 3.25, -4.2 + i * 0.25, STEEL);
  if (lod > 1) for (const s of [1, -1]) for (const z of [-3.1, 3.25]) wheel(g, s * (W + 0.006), 0.48, z, 0.48, 0.3, s, lod === 1 ? 14 : 8, lod);
  return g.build(0.5);
}

/** Fülke (motor fölötti, európai): kamionhoz és dobozos teherautóhoz. z0–z1: a fülke hossza, H: tetőmagasság. */
function cab(g, lod, W, y0, H, z0, z1, big) {
  const F = [[z1 - 0.02, y0], [z1 + 0.02, y0 + 0.5], [z1, lerp(y0, H, 0.42)], [z1 - 0.12, lerp(y0, H, 0.5)], [z1 - 0.34, lerp(y0, H, 0.84)], [z1 - 0.62, H - 0.03], [z1 - 0.9, H]], w = (y) => (y > lerp(y0, H, 0.45) ? W * lerp(1, 0.93, (y - lerp(y0, H, 0.45)) / (H * 0.55)) : W);
  for (let i = 0; i < F.length - 1; i++) { // homlokfal: lent rács, fölötte szélvédő
    const [za, ya] = F[i], [zb, yb] = F[i + 1], a = w(ya), b = w(yb), r = 0.14, k = i === 3 ? GLASS : PAINT; g.q([-a + r, ya, za], [a - r, ya, za], [b - r, yb, zb], [-b + r, yb, zb], k);
    for (const s of [1, -1]) { g.sq(s, [s * a, ya, za - r], [s * (a - r), ya, za], [s * (b - r), yb, zb], [s * b, yb, zb - r], i === 3 ? BLACK : PAINT); g.sq(s, [s * a, ya, z0], [s * a, ya, za - r], [s * b, yb, zb - r], [s * b, yb, z0], PAINT); }
  }
  const b = w(H), zt = z1 - 0.9; g.q([-b, H, zt], [b, H, zt], [b, H, z0], [-b, H, z0], PAINT); g.q([W, y0, z0], [-W, y0, z0], [-b, H, z0], [b, H, z0], PAINT); g.box(-W + 0.05, y0 - 0.05, z0, W - 0.05, y0 + 0.02, z1 - 0.05, DARK);
  // oldalablak, ajtó, lépcső, kilincs
  const by = lerp(y0, H, 0.47), ty = lerp(y0, H, 0.8); for (const s of [1, -1]) {
    const x = (y) => s * (w(y) + 0.005), Q = (za, zb, zc, zd, ya, yb, k, o = 0) => g.sq(s, [x(ya) + s * o, ya, za], [x(ya) + s * o, ya, zb], [x(yb) + s * o, yb, zc], [x(yb) + s * o, yb, zd], k);
    Q(z1 - 1.22, z1 - 0.3, z1 - 0.52, z1 - 1.22, by, ty, GLASS); if (!lod) { Q(z1 - 1.31, z1 - 1.298, z1 - 1.298, z1 - 1.31, y0 + 0.3, ty + 0.06, GAP); Q(z1 - 0.2, z1 - 0.188, z1 - 0.188, z1 - 0.2, y0 + 0.3, by, GAP); g.box(s * W, by - 0.2, z1 - 1.2, s * (W + 0.03), by - 0.15, z1 - 0.98, BLACK); }
    g.box(s * (W - 0.1), y0 - 0.3, z1 - 1.25, s * (W + 0.012), y0 + 0.12, z1 - 0.42, PLAST); if (!lod) for (const y of [y0 - 0.22, y0 - 0.04]) g.box(s * (W - 0.02), y, z1 - 1.15, s * (W + 0.02), y + 0.03, z1 - 0.6, SILVER);
    // tükrök: nagy és széles látószögű
    g.box(s * W, ty - 0.02, z1 - 0.34, s * (W + 0.24), ty + 0.03, z1 - 0.26, BLACK); g.box(s * (W + 0.1), by + 0.02, z1 - 0.36, s * (W + 0.3), ty, z1 - 0.2, BLACK); g.face(s > 0 ? W + 0.12 : -W - 0.28, by + 0.05, s > 0 ? W + 0.28 : -W - 0.12, ty - 0.04, z1 - 0.365, -1, MIRROR);
    // lámpa a lökhárítóban
    const X = s * (W - 0.3); g.face(X - 0.22, y0 + 0.06, X + 0.22, y0 + 0.3, z1 + 0.024, 1, LENS); g.face(X - 0.16, y0 + 0.1, X + 0.03, y0 + 0.26, z1 + 0.03, 1, HEAD); g.face(X + 0.06 * s - 0.05, y0 + 0.1, X + 0.06 * s + 0.1, y0 + 0.26, z1 + 0.032, 1, s > 0 ? INDL : INDR); g.face(X - 0.2, y0 + 0.29, X + 0.2, y0 + 0.315, z1 + 0.03, 1, DRL);
  }
  const gy0 = y0 + 0.36, gy1 = lerp(y0, H, 0.4); g.face(-W * 0.72, gy0, W * 0.72, gy1, z1 + 0.025, 1, DARK); for (let i = 0, n = lod ? 3 : 7; i < n; i++) { const y = lerp(gy0, gy1, (i + 0.5) / n); g.box(-W * 0.7, y - 0.02, z1 + 0.02, W * 0.7, y + 0.02, z1 + 0.045, i % 2 ? SILVER : STEEL); }
  g.box(-W + 0.03, y0 - 0.22, z1 - 0.3, W - 0.03, y0 + 0.02, z1 + 0.06, PLAST); g.box(-0.27, y0 - 0.12, z1 + 0.06, 0.27, y0 - 0.01, z1 + 0.075, PLATE);
  if (big) { const y = lerp(y0, H, 0.86); g.box(-W * 0.86, y, z1 - 0.32, W * 0.86, y + 0.13, z1 - 0.1, BLACK); for (const x of [-0.6, 0, 0.6]) g.box(x - 0.06, H - 0.01, zt + 0.02, x + 0.06, H + 0.05, zt + 0.1, K(0xe8930c, 0, 0.3, 0, 6)); }
  if (!lod) for (const x of [0.5, -0.05, -0.6]) g.q([x + 0.34, lerp(y0, H, 0.5), z1 - 0.105], [x - 0.3, lerp(y0, H, 0.53), z1 - 0.14], [x - 0.3, lerp(y0, H, 0.545), z1 - 0.15], [x + 0.34, lerp(y0, H, 0.515), z1 - 0.115], BLACK);
}
/** Hátsó lámpasor, lökhárító, rendszám a vázon. */
function rear(g, W, y, z, lod) {
  g.box(-W + 0.05, y - 0.16, z, W - 0.05, y + 0.0, z + 0.1, STEEL); for (const s of [1, -1]) { const X = s * (W - 0.32); g.box(X - 0.26, y, z - 0.01, X + 0.26, y + 0.16, z + 0.08, TAIL); g.face(X + s * 0.1 - 0.07, y + 0.02, X + s * 0.1 + 0.07, y + 0.14, z - 0.014, -1, s > 0 ? INDL : INDR); if (!lod) for (let i = 0; i < 4; i++) g.face(s * (W - 0.1) - 0.05, y - 0.15 + i * 0.035, s * (W - 0.1) + 0.05, y - 0.13 + i * 0.035, z - 0.004, -1, i % 2 ? WHITE : RED); }
  g.box(-0.27, y + 0.02, z - 0.012, 0.27, y + 0.13, z + 0.02, PLATE); g.box(-0.2, y + 0.18, z - 0.01, 0.2, y + 0.21, z + 0.02, STOP);
}
/** Dobozos teherautó, 8,2 m. */
function truck(lod) {
  const g = new Geo(), W = 1.24, L = 4.1; cab(g, lod, 1.16, 0.62, 2.62, L - 1.75, L, false);
  g.box(-0.42, 0.62, -L + 0.1, 0.42, 0.86, L - 1.6, DARK); g.box(-W, 1.0, -L, W, 3.42, L - 1.95, WHITE);
  for (const s of [1, -1]) { // alumínium élek, csíkozás, oldalvédő
    g.box(s * (W - 0.05), 0.98, -L - 0.01, s * (W + 0.012), 1.08, L - 1.94, SILVER); g.box(s * (W - 0.05), 3.36, -L - 0.01, s * (W + 0.012), 3.44, L - 1.94, SILVER); for (const z of [-L + 0.03, L - 1.98]) g.box(s * (W - 0.05), 1.0, z - 0.04, s * (W + 0.014), 3.42, z + 0.04, SILVER);
    g.flank(s, W + 0.004, 1.5, 2.15, -L + 0.5, L - 2.5, PAINT); g.sq(s, [s * (W + 0.004), 1.5, L - 2.5], [s * (W + 0.004), 1.5, L - 2.1], [s * (W + 0.004), 2.15, L - 2.4], [s * (W + 0.004), 2.15, L - 2.5], PAINT); if (!lod) { g.flank(s, W + 0.005, 2.24, 2.3, -L + 0.5, L - 2.4, PAINT); for (let i = 0; i < 10; i++) g.flank(s, W + 0.006, 1.1, 1.15, -L + 0.2 + i * 0.6, -L + 0.5 + i * 0.6, i % 2 ? WHITE : RED); }
    g.box(s * (W - 0.12), 0.55, -1.35, s * (W - 0.08), 0.65, 1.1, SILVER); g.box(s * (W - 0.12), 0.78, -1.35, s * (W - 0.08), 0.88, 1.1, SILVER);
    for (const z of [-2.2]) g.box(s * (W - 0.4), 0.94, z - 0.62, s * W, 1.0, z + 0.62, PLAST);
  }
  g.box(-0.006, 1.08, -L - 0.012, 0.006, 3.36, -L, GAP); if (!lod) for (const x of [-0.72, -0.22, 0.22, 0.72]) g.tube(x, 1.2, -L - 0.03, -L - 0.01, 0.018, STEEL, 6, 0.16); rear(g, W, 0.72, -L + 0.02, lod); g.tube(0.75, 0.68, -0.4, 0.7, 0.26, SILVER, 12);
  if (lod > 1) for (const s of [1, -1]) for (const z of [-2.2, 2.85]) wheel(g, s * (W - 0.02), 0.45, z, 0.45, 0.3, s, lod === 1 ? 12 : 7, lod);
  return g.build(0.5);
}
/** Nyergesvontató, 5,9 m. */
function tractor(lod) {
  const g = new Geo(), W = 1.23, L = 2.95; cab(g, lod, W, 0.78, 3.72, L - 2.25, L, true); g.box(-0.42, 0.72, -L + 0.1, 0.42, 0.98, L - 2.0, DARK); g.box(-W + 0.02, 3.5, L - 2.25, W - 0.02, 3.86, L - 1.3, PAINT);
  for (const s of [1, -1]) { g.box(s * (W - 0.04), 1.0, L - 2.95, s * W, 3.4, L - 2.25, PAINT); g.box(s * (W - 0.55), 0.55, 0.0, s * (W - 0.02), 1.05, 1.2 - 0.35, SILVER); g.box(s * (W - 0.55), 1.02, -L + 0.5, s * W, 1.08, -L + 2.05, PLAST); g.sq(s, [s * W, 0.7, -L + 2.05], [s * W, 0.7, -L + 2.1], [s * W, 1.08, -L + 2.05], [s * W, 1.08, -L + 2.0], PLAST); }
  g.tube(0, 1.12, -1.75, -1.15, 0.45, STEEL, 12, 0.06); rear(g, 1.0, 0.72, -L + 0.05, lod); for (let i = 0; i < 3; i++) g.box(-0.3 + i * 0.25, 1.3, 0.62, -0.24 + i * 0.25, 1.9, 0.7, [RED, YELLOW, BLACK][i]);
  if (lod > 1) for (const s of [1, -1]) for (const z of [-1.45, 1.75]) wheel(g, s * (W - 0.01), 0.51, z, 0.51, z < 0 ? 0.55 : 0.32, s, lod === 1 ? 14 : 8, lod);
  return g.build(0.5);
}
/** Ponyvás félpótkocsi, 13,6 m. A nullpont a felépítmény közepe. */
function trailer(lod) {
  const g = new Geo(), W = 1.275, L = 6.8; g.box(-W, 1.18, -L, W, 4.0, L, K(0xffffff, 1, 0.55, 0));
  for (const s of [1, -1]) {
    g.box(s * (W - 0.06), 1.08, -L - 0.01, s * (W + 0.012), 1.26, L + 0.01, STEEL); g.box(s * (W - 0.06), 3.9, -L - 0.01, s * (W + 0.012), 4.02, L + 0.01, SILVER); for (const z of [-L + 0.04, L - 0.04]) g.box(s * (W - 0.06), 1.18, z - 0.05, s * (W + 0.014), 4.0, z + 0.05, SILVER);
    if (lod < 2) for (let i = 0; i < 20; i++) { const z = -L + 0.5 + i * 0.665; if (!lod) { g.flank(s, W + 0.006, 1.24, 1.5, z - 0.02, z + 0.02, BLACK); g.box(s * W, 1.2, z - 0.035, s * (W + 0.022), 1.28, z + 0.035, SILVER); } g.flank(s, W + 0.003, 1.3, 3.88, z + 0.3, z + 0.325, K(0xe4e6e8, 1, 0.6)); }
    g.flank(s, W + 0.005, 2.05, 3.05, -3.6, 3.2, WHITE); g.sq(s, [s * (W + 0.005), 2.05, 3.2], [s * (W + 0.005), 2.05, 4.1], [s * (W + 0.005), 3.05, 3.4], [s * (W + 0.005), 3.05, 3.2], WHITE); // cégfelirat helye
    if (lod < 2) for (let i = 0; i < 9; i++) if (i !== 4) { const z = 2.8 - i * 0.68; g.flank(s, W + 0.008, 2.32, 2.78, z - 0.46, z, K(0x16324f, 0, 0.6)); g.flank(s, W + 0.01, i % 2 ? 2.44 : 2.32, i % 2 ? 2.66 : 2.52, z - 0.34, z - 0.13, WHITE); }
    if (!lod) for (let i = 0; i < 22; i++) g.flank(s, W + 0.013, 1.12, 1.17, -L + 0.1 + i * 0.62, -L + 0.4 + i * 0.62, i % 2 ? WHITE : YELLOW);
    for (const y of [0.55, 0.82]) g.box(s * (W - 0.1), y, -1.6, s * (W - 0.06), y + 0.1, 3.4, SILVER); g.box(s * (W - 0.5), 0.45, 3.9, s * (W - 0.36), 1.1, 4.05, STEEL); g.box(s * (W - 0.42), 0.98, -4.9, s * W, 1.04, -1.75, PLAST);
  }
  for (const x of [-0.45, 0.45]) g.box(x - 0.06, 0.78, -L + 0.1, x + 0.06, 1.18, L - 1.2, DARK); g.box(-0.9, 0.5, 1.4, 0.9, 1.05, 2.6, DARK); g.box(-0.006, 1.24, -L - 0.012, 0.006, 3.9, -L, GAP);
  if (!lod) for (const x of [-0.8, -0.25, 0.25, 0.8]) { g.box(x - 0.014, 1.2, -L - 0.03, x + 0.014, 3.92, -L - 0.01, STEEL); g.box(x - 0.012, 1.75, -L - 0.05, x + 0.13, 1.8, -L - 0.02, STEEL); }
  rear(g, W, 0.86, -L + 0.02, lod); for (let i = 0; i < 2; i++) g.face(i ? 0.5 : -1.1, 1.32, i ? 1.1 : -0.5, 1.5, -L - 0.015, -1, i ? YELLOW : RED);
  if (lod > 1) for (const s of [1, -1]) for (const z of [-4.65, -3.32, -2.0]) wheel(g, s * (W - 0.03), 0.51, z, 0.51, 0.36, s, lod === 1 ? 12 : 6, lod);
  return g.build(0.5);
}

/** Kerék-elrendezés: [x, z, sugár, szélesség, kormányzott] a bal oldalra; a jobb tükrözve készül. */
const rims = { sedan: 'alloy', hatch: 'multi', city: 'cover', estate: 'alloy', suv: 'alloy', offroad: 'multi', coupe: 'multi', super: 'alloy', pickup: 'alloy', van: 'cover', taxi: 'multi' };
export function vehicleTypes() {
  const T = {};
  for (const [k, o] of Object.entries(CARS)) {
    const S = o.gh.side, B = S.find((q) => q[2] === 'B'), last = S.filter((q) => q[2] === 'B').pop() || B, G0 = S.find((q) => q[2] === 'G'), tw = o.tw ?? (k === 'offroad' ? 0.27 : 0.23), hw = curve(o.wid), roof = Math.max(...o.top.map((p) => p[1]));
    const seat = { super: -0.3, coupe: -0.38, van: 0.62, pickup: 0.12, city: -0.26 }[k] ?? last[0] - 0.02, back = { van: 0.3, super: -0.72 }[k] ?? o.gh.rear[0] + 0.2;
    T[k] = { cab: [seat, curve(o.edge)(0), roof, o.w / 2 - 0.09], cab2: [back, o.gh.front[0], G0[0], k === 'van' ? 1 : 0], l: o.l, w: o.w, h: roof, make: (lod) => carBody(o, lod), rim: rims[k], wheels: o.ax.map((z, i) => [hw(z) + (o.flare ?? 0.02) - 0.018, z, o.r, tw, i === 1]), lamp: [(o.head.lo[1][1] + o.head.hi[1][1]) / 2, 0.37] };
  }
  T.bus = { cab: [4.7, 1.2, 2.86, 1.2], cab2: [-5.9, 5.95, -6, 2], l: 12, w: 2.55, h: 3.1, make: bus, rim: 'truck', wheels: [[1.29, -3.1, 0.48, 0.3, false], [1.29, 3.25, 0.48, 0.3, true]], lamp: [0.75, 0.39], big: true };
  T.truck = { cab: [2.75, 1.52, 2.6, 1.1], cab2: [2.4, 4.05, 2.8, 1], l: 8.2, w: 2.5, h: 3.44, make: truck, rim: 'truck', wheels: [[1.2, -2.2, 0.45, 0.45, false], [1.13, 2.85, 0.45, 0.28, true]], lamp: [0.8, 0.36], big: true };
  T.semi = { cab: [1.35, 2.12, 3.45, 1.17], cab2: [0.72, 2.9, 1.6, 1], l: 5.9, w: 2.5, h: 3.86, make: tractor, rim: 'truck', wheels: [[1.215, -1.45, 0.51, 0.55, false], [1.215, 1.75, 0.51, 0.32, true]], lamp: [0.95, 0.37], big: true, trail: 'trailer' };
  T.trailer = { cab: [0, 1, 2, 1], cab2: [0, 1, 0, 1], l: 13.6, w: 2.55, h: 4.02, make: trailer, rim: 'truck', wheels: [-4.65, -3.32, -2.0].map((z) => [1.245, z, 0.51, 0.36, false]), lamp: [0.95, 0.4], big: true, only: true };
  for (const t of Object.values(T)) { const z = t.wheels.map((w) => w[1]); t.wf = Math.max(...z); t.wb = t.wf - Math.min(...z); }
  return T;
}
