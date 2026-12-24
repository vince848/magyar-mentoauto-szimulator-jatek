// A mentőautó karosszériája: egyetlen, körbefutó falfelület (far – oldal – orr) és a rá boruló tető–szélvédő–géptető.
// A fal pontjait a körvonal menti hossz (q, az oldalon azonos a z-vel) és a magasság (y) adja meg, így a matricázás torzítás nélkül ráhúzható.
// Helyi tengelyek: +Z előre, +X balra, +Y fel.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep } from '../core/utils.js';
import { Geo, K, curve, BLACK, PLAST, DARK, CHROME, LENS, HEAD, DRL, TAIL, STOP, INDL, INDR, PLATE, MIRROR } from './cars.js';

export const ARCH = 0.47, AXLES = [1.93, -1.88], WHEEL_Y = 0.36; // kerékjárat sugara, tengelyek
/** Az élek: a szélvédő síkja (közös a vezetőfülkével), a szélvédő és a géptető határa. */
export const WS = { y0: 1.33, z0: 2.265, y1: 2.4, z1: 1.515 };
const glassY = (z) => WS.y0 + ((WS.z0 - z) * (WS.y1 - WS.y0)) / (WS.z0 - WS.z1), COWL = 2.2, BROW = 1.62;

// ── alaprajz: fél körvonal a far közepétől az orr közepéig ──
const ZR = -2.99, RC = 0.13, ZN = 2.2, NA = 0.985, NB = 0.9, NE = 2.75;
const RING = (() => {
  const P = [], side = (z) => 1 - 0.015 * smoothstep(0.8, ZN, z);
  for (let i = 0; i <= 40; i++) { const x = ((1 - RC) * i) / 40; P.push([x, ZR + 0.02 * (x / (1 - RC)) ** 2]); }
  for (let i = 1; i <= 24; i++) { const a = (i / 24) * (Math.PI / 2); P.push([1 - RC + RC * Math.sin(a), ZR + 0.02 + RC * (1 - Math.cos(a))]); }
  for (let i = 1; i <= 60; i++) { const z = lerp(ZR + 0.02 + RC, ZN, i / 60); P.push([side(z), z]); }
  for (let i = 1; i <= 160; i++) { const a = (i / 160) * (Math.PI / 2); P.push([NA * Math.pow(Math.cos(a), 2 / NE), ZN + NB * Math.pow(Math.sin(a), 2 / NE)]); }
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const j = P.findIndex((p, i) => i > 64 && p[1] > 0), c = S[j] - P[j][1]; return { P, S: S.map((s) => s - c) };
})();
export const Q0 = RING.S[0], Q1 = RING.S[RING.S.length - 1]; // a far és az orr közepe
const ring = (q) => { const { P, S } = RING; q = clamp(q, Q0, Q1); let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= q) a = m; else b = m; } const t = (q - S[a]) / (S[b] - S[a]); return [lerp(P[a][0], P[b][0], t), lerp(P[a][1], P[b][1], t)]; };
/** A far és az orr felől mért vízszintes helyhez tartozó q. */
export const rearQ = (x) => Q0 + Math.abs(x);

// ── magasság szerinti alak ──
const SX = curve([[0.26, 0.95], [0.34, 0.982], [0.5, 0.998], [0.9, 1.004], [1.22, 1.0], [1.36, 0.986], [1.8, 0.957], [2.25, 0.917], [2.325, 0.908], [2.35, 0.893], [2.45, 0.878], [2.64, 0.84]]);
const RB = curve([[0.26, 0.05], [0.32, 0.005], [0.54, 0], [0.585, 0.05], [1.0, 0.055], [1.6, 0.075], [2.3, 0.125], [2.36, 0.14], [2.5, 0.19], [2.64, 0.26]]);
const NF = curve([[0.26, 0.12], [0.33, 0.035], [0.45, 0], [0.62, 0.008], [0.71, 0.03], [0.76, 0.065], [1.0, 0.09], [1.08, 0.115], [1.16, 0.18], [1.4, 0.34]]);
/** A fal felső éle: tetősapka, A-oszlop, sárvédő, géptető pereme. */
const EDGE = curve([[Q0, 2.52], [-2.85, 2.53], [-2.6, 2.545], [0.5, 2.545], [0.9, 2.5], [1.2, 2.41], [1.48, 2.287], ...[1.66, 1.76, 1.86, 1.96, 2.06, 2.14].map((z) => [z, glassY(z) - 0.03]), [2.22, 1.402], [2.36, 1.345], [2.62, 1.265], [2.9, 1.18], [3.15, 1.125], [3.4, 1.1], [Q1, 1.095]]);
export const edgeAt = (q) => EDGE(q);
/** Falpont: s = 1 bal, -1 jobb oldal; off: kiemelés a felületből. */
export function wallAt(q, y, s = 1, off = 0) {
  const f = (a, b) => { const [x, z] = ring(a); return [x * SX(b), b, z + RB(b) * clamp((-2.4 - z) / 0.59, 0, 1) - NF(b) * clamp((z - ZN) / NB, 0, 1)]; }, p = f(q, y);
  if (off) { const e = 0.012, a = f(q + e, y), b = f(q - e, y), c = f(q, y + e), d = f(q, y - e), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = -Math.hypot(...n) || 1; n = n.map((k) => k / l); for (let i = 0; i < 3; i++) p[i] += n[i] * off; }
  p[0] *= s; return p;
}
// ── tető, szélvédő, géptető: középvonal és keresztmetszet ──
const zTop = (q) => wallAt(q, EDGE(q))[2], ZB = zTop(Q0 + 1 - RC), ZF = zTop(Q1);
const MID = curve([[ZB, 2.525], [ZB + 0.05, 2.585], [ZB + 0.16, 2.635], [ZB + 0.4, 2.67], [-1.2, 2.685], [0.2, 2.678], [0.6, 2.645], [0.95, 2.56], [1.25, 2.445], [1.45, 2.352], ...[BROW, 1.72, 1.82, 1.92, 2.02, 2.12, COWL].map((z) => [z, glassY(z) + 0.005]), [2.24, 1.412], [2.4, 1.388], [2.6, 1.335], [2.76, 1.268], [2.88, 1.195], [ZF - 0.02, 1.12], [ZF, 1.096]]);
const NEX = curve([[-3, 2.7], [0.6, 2.7], [1.5, 3.4], [2.2, 3.4], [2.4, 2.7], [3.2, 2.4]]);
/** k: -1..1 keresztben (szög szerint), q: a fal állomása, amelyről a szelvény indul. */
export function lidAt(q, k, off = 0) {
  const f = (a, b) => { const e = wallAt(a, EDGE(a)), h = Math.max(0.001, MID(e[2]) - e[1]), t = Math.abs(b) * (Math.PI / 2), n = 2 / NEX(e[2]); return [Math.sign(b) * e[0] * Math.pow(Math.sin(t), n), e[1] + h * Math.pow(Math.cos(t), n), e[2]]; }, p = f(q, k);
  if (off) { const e = 0.01, a = f(q + e, k), b = f(q - e, k), c = f(q, clamp(k + e, -1, 1)), d = f(q, clamp(k - e, -1, 1)), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (let i = 0; i < 3; i++) p[i] += (n[i] / l) * off; }
  return p;
}
/** A középvonal menti hossz a tetőn: a tető–géptető matrica vízszintes tengelye. */
const ARC = (() => { const T = [[ZB, 0]]; let l = 0; for (let i = 1; i <= 400; i++) { const a = lerp(ZB, ZF, (i - 1) / 400), b = lerp(ZB, ZF, i / 400); l += Math.hypot(b - a, MID(b) - MID(a)); T.push([b, l]); } return T; })();
export const LID = ARC[400][1];
export const lidA = (z) => { const t = clamp((z - ZB) / (ZF - ZB), 0, 1) * 400, i = Math.min(399, t | 0); return lerp(ARC[i][1], ARC[i + 1][1], t - i); };
/** A tető adott z-jéhez tartozó állomás. */
export const lidQ = (z) => { let a = Q0 + 1 - RC, b = Q1; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (zTop(m) < z) a = m; else b = m; } return (a + b) / 2; };

/** Simán árnyalt rácsfelület a megadott anyaggal és textúrakoordinátával. */
class Skin {
  constructor() { this.list = []; }
  grid(nu, nv, f, uv, k, flip = false) {
    const w = nv + 1, P = [], U = [], C = [], A = [], I = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { P.push(...f(i, j)); U.push(...(uv ? uv(i, j) : [0, 0])); C.push(k[0], k[1], k[2]); A.push(k[3], k[4], k[5], k[6]); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, b = a + w; if (flip) I.push(a, a + 1, b, a + 1, b + 1, b); else I.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(A, 4));
    g.setIndex(I); g.computeVertexNormals(); this.list.push(g); return this;
  }
  /** Falra simuló folt: q0..q1 között lo(t)..hi(t) magasságban. */
  patch(s, q0, q1, lo, hi, k, off = 0.006, nq = 8, ny = 3) { const F = (v, t) => (typeof v === 'function' ? v(t) : v); return this.grid(nq, ny, (i, j) => { const t = i / nq; return wallAt(lerp(q0, q1, t), lerp(F(lo, t), F(hi, t), j / ny), s, off); }, null, k, s > 0); }
  /** Tetőre simuló folt: k0..k1 keresztben, z0(t)..z1(t) hosszában. */
  lidPatch(k0, k1, z0, z1, k, off, nk = 10, nz = 5) { return this.grid(nk, nz, (i, j) => { const t = i / nk, F = (v) => (typeof v === 'function' ? v(t) : v); return lidAt(lidQ(lerp(F(z0), F(z1), j / nz)), lerp(k0, k1, t), off); }, null, k, k0 < k1); }
  geo(g, crease = 0.5) { let b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.p.length / 3) * 2), 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); b.setAttribute('aM', new THREE.Float32BufferAttribute(g.m, 4)); b = toCreasedNormals(b, crease); this.list.push(b); return this; }
  build() { const G = mergeGeometries(this.list.map((g) => (g.index ? g.toNonIndexed() : g))); G.computeBoundingSphere(); return G; }
}

const LIV = K(0xffffff, 1, 0.2, 0), BLUEA = K(0x0c2390, 0, 0.09, 0.15, 20), BLUEB = K(0x0c2390, 0, 0.09, 0.15, 21), FRAME = K(0x1a1c1f, 0, 0.42), SLAT = K(0x4a4e52, 0, 0.3, 0.6), GREYP = K(0x2c2f33, 0, 0.62), REFL = K(0xc21a14, 0, 0.12), CLEAR = K(0xdfe6ea, 0, 0.08, 0.5);

/** uv: {wall(q, y, s), lid(z, x)} a matrica tekercséhez. Visszaad: { body, housing } geometriák. */
export function vanGeometry(uv) {
  const S = new Skin(), G = new Geo();
  // ── fal ──
  const qs = new Set(), put = (q) => qs.add(+clamp(q, Q0, Q1).toFixed(4)); put(Q0); put(Q1); for (let x = 0.1; x < 1 - RC; x += 0.11) put(Q0 + x); for (let i = 0; i <= 8; i++) put(Q0 + 1 - RC + (i / 8) * RC * 1.5708);
  for (let z = -2.6; z < 1.0; z += 0.3) put(z); for (let z = 1.0; z < 2.5; z += 0.07) put(z); for (let q = 2.5; q < Q1; q += 0.06) put(q);
  const QS = [...qs].sort((a, b) => a - b).filter((q, i, a) => !i || q - a[i - 1] > 0.004), Y0 = [0.26, 0.29, 0.33, 0.4, 0.5, 0.54, 0.565, 0.59, 0.65, 0.71, 0.76, 0.85, 0.95, 1.04], Y1 = [1.08, 1.22, 1.36, 1.55, 1.75, 1.95, 2.12, 2.25, 2.315, 2.335, 2.355, 2.45, 2.545], ny = Y0.length + Y1.length - 1;
  const yAt = (q, j) => (j < Y0.length ? Y0[j] : lerp(1.045, EDGE(q), (Y1[j - Y0.length] - 1.045) / 1.5));
  for (const s of [1, -1]) S.grid(QS.length - 1, ny, (i, j) => wallAt(QS[i], yAt(QS[i], j), s), (i, j) => uv.wall(QS[i], yAt(QS[i], j), s), LIV, s > 0);
  // ── tető és szélvédő, majd a géptető külön: a tövénél éles az átmenet ──
  const nk = 28, cow = lidQ(COWL), from = Q0 + 1 - RC, lid = (list) => S.grid(list.length - 1, nk, (i, j) => lidAt(list[i], (j / nk) * 2 - 1), (i, j) => { const p = lidAt(list[i], (j / nk) * 2 - 1); return uv.lid(p[2], p[0]); }, LIV);
  const L1 = [from]; for (let i = 1; i <= 7; i++) L1.push(from + (i / 7) * 0.19); for (let q = -2.7; q < 0.5; q += 0.28) L1.push(q); for (let q = 0.5; q < cow - 0.03; q += 0.07) L1.push(q); L1.push(cow); lid(L1);
  const L2 = [cow]; for (let q = cow + 0.05; q < Q1 - 0.02; q += 0.06) L2.push(q); L2.push(Q1); lid(L2);

  for (const s of [1, -1]) {
    // ── kerékjárat: műanyag perem a lemez mentén, mögötte sötét dob ──
    for (const z of AXLES) {
      const N = 26, at = (i, r) => { const a = lerp(-0.09, Math.PI + 0.09, i / N); return [z + Math.cos(a) * r, 0.4 + Math.sin(a) * r]; };
      S.grid(N, 1, (i, j) => { const [q, y] = at(i, ARCH - 0.004 + j * 0.034); return wallAt(q, y, s, 0.012); }, null, GREYP, s < 0);
      S.grid(N, 1, (i, j) => { const [q, y] = at(i, ARCH - 0.004), p = wallAt(q, y, s, 0.012); if (j) p[0] = s * 0.56; return p; }, null, DARK, s > 0);
      S.grid(N, 1, (i, j) => { const [q, y] = at(i, j ? ARCH : 0.001); return [s * 0.56, y, q]; }, null, DARK, s < 0);
      G.box(s * 0.72, 0.17, z - 0.5, s * 0.97, 0.36, z - 0.487, BLACK); // sárfogó
    }
    // ── fényszóró: átlátszó búra, benne tükör, vetítő és nappali fény ──
    const h0 = 2.63, h1 = 3.33, hi = (t) => lerp(1.128, 1.035, t) - 0.014 * Math.sin(t * Math.PI), lo = (t) => lerp(1.06, 0.865, smoothstep(0, 0.75, t)), mix = (a) => (t) => lerp(lo(t), hi(t), a), sub = (a, b, v) => { const f = mix(v); return (t) => f(lerp(a, b, t)); };
    S.patch(s, h0, h1, lo, hi, LENS, 0.004, 16, 4); const Lp = (a, b, v0, v1, k, off, n = 6, m = 2) => S.patch(s, lerp(h0, h1, a), lerp(h0, h1, b), sub(a, b, v0), sub(a, b, v1), k, off, n, m);
    Lp(0.16, 0.94, 0.12, 0.9, K(0x7d868d, 0, 0.12, 0.9), 0.006, 10, 2); Lp(0.05, 0.42, 0.5, 0.86, s > 0 ? INDL : INDR, 0.008, 6, 1); Lp(0.3, 0.97, 0.02, 0.1, DRL, 0.009, 10, 1);
    for (const [t, r] of [[0.52, 0.052], [0.78, 0.06]]) { const q = lerp(h0, h1, t), y = lerp(lo(t), hi(t), 0.5); disc(S, s, q, y, r * 1.2, CHROME, 0.009); disc(S, s, q, y, r, HEAD, 0.013); disc(S, s, q, y, r * 0.35, CLEAR, 0.016); }
    // ── lökhárító: ködlámpa fészke, kiegészítő fényszóró, sarokvillogó ──
    const X = (x) => Q1 - x; S.patch(s, X(0.9), X(0.56), 0.5, (t) => lerp(0.6, 0.63, t), BLACK, 0.004, 6, 2); disc(S, s, X(0.7), 0.56, 0.05, CHROME, 0.01); disc(S, s, X(0.7), 0.56, 0.042, HEAD, 0.014);
    { const p = wallAt(X(0.44), 0.565, s, 0.05), n = 0.062; G.tube(p[0], p[1], p[2] - 0.03, p[2] + 0.045, n, CHROME, 16); G.tube(p[0], p[1], p[2] - 0.03, p[2] + 0.049, n * 0.86, CLEAR, 16); G.box(p[0] - 0.012, 0.47, p[2] - 0.03, p[0] + 0.012, 0.53, p[2] - 0.01, BLACK); }
    S.patch(s, 2.86, 2.95, 0.715, 0.745, s > 0 ? BLUEA : BLUEB, 0.012, 2, 1);
    // hűtőrács mögötti villogók
    { const y = 0.905, p = wallAt(X(0.27), y, s, 0.02); G.box(p[0] - 0.075, y - 0.036, p[2] - 0.03, p[0] + 0.075, y + 0.036, p[2] + 0.012, BLACK); G.face(p[0] - 0.062, y - 0.025, p[0] + 0.062, y + 0.025, p[2] + 0.015, 1, s > 0 ? BLUEB : BLUEA); }
    // ── tetőfények: elöl a homloklemezre futó, hátul a sarkot átfogó búra, fekete keretben ──
    const fr = (t) => EDGE(lerp(0.56, 1.36, t)); S.patch(s, 0.56, 1.36, (t) => fr(t) - 0.175 * (1 - t * 0.72), (t) => fr(t) + 0.001, FRAME, 0.007, 14, 3); S.patch(s, 0.6, 1.33, (t) => fr(lerp(0.05, 0.96, t)) - 0.156 * (1 - t * 0.74), (t) => fr(lerp(0.05, 0.96, t)) + 0.001, s > 0 ? BLUEA : BLUEB, 0.013, 14, 3);
    const zb = (t) => lerp(1.13, 0.57, Math.pow(t, 1.6)), zf = (t) => lerp(1.335, 1.345, t); S.lidPatch(0, s, zb, zf, FRAME, 0.007, 16, 6); S.lidPatch(s * 0.03, s, (t) => zb(lerp(0.03, 1, t)) + 0.028, (t) => zf(t) - 0.028, s > 0 ? BLUEA : BLUEB, 0.013, 16, 6);
    const r0 = Q0 + 0.44, r1 = -2.52, sl = (t, a) => 2.37 + a + 0.0 * t, tp = (a) => (t) => lerp(2.37 + a, 2.535 - a, Math.min(1, Math.min(t, 1 - t) * 7.5)); S.patch(s, r0, r1, (t) => sl(t, 0), tp(0), FRAME, 0.008, 26, 3); S.patch(s, r0 + 0.03, r1 - 0.03, (t) => sl(t, 0.016), tp(0.014), s > 0 ? BLUEB : BLUEA, 0.015, 26, 3);
    // ── hátsó lámpák a sarkon körbefutva ──
    const t0 = Q0 + 0.8, t1 = -2.8, tl = (y0, y1, k, off) => S.patch(s, t0, t1, y0, y1, k, off, 10, 2); tl(0.8, 1.5, FRAME, 0.006); const tq = (y0, y1, k) => S.patch(s, t0 + 0.012, t1 - 0.012, y0, y1, k, 0.012, 10, 2);
    tq(1.33, 1.488, TAIL); tq(1.17, 1.325, s > 0 ? K(0xdfe3e4, 0, 0.1, 0.1, 4) : K(0xdfe3e4, 0, 0.1, 0.1, 5)); tq(1.0, 1.165, TAIL); tq(0.962, 0.995, CLEAR); tq(0.9, 0.957, TAIL); tq(0.868, 0.895, CLEAR); tq(0.812, 0.863, TAIL);
    S.patch(s, rearQ(0.62), rearQ(0.86), 0.44, 0.5, REFL, 0.008, 3, 1);
    // zsanérok, kilincsek, oldalsó helyzetjelzők, csúszóajtó sínje
    for (const y of [1.82, 0.72]) S.patch(s, rearQ(0.76), rearQ(0.87), y - 0.03, y + 0.03, K(0xd9c81c, 0, 0.35), 0.016, 2, 1);
    for (const [a, b, y] of [[0.14, 0.38, 1.268], [0.66, 0.9, 1.248]]) { S.patch(s, a, b, y - 0.028, y + 0.026, DARK, 0.003, 6, 2); S.patch(s, a + 0.012, b - 0.012, y - 0.006, y + 0.024, BLACK, 0.034, 6, 2); S.patch(s, a + 0.012, b - 0.012, y - 0.012, y - 0.006, DARK, 0.031, 6, 1); }
    S.patch(s, -2.9, -1.12, 1.43, 1.452, DARK, 0.004, 20, 1); for (const q of [-2.62, -1.24, 0.5]) S.patch(s, q - 0.045, q + 0.045, 0.665, 0.695, K(0xe0661a, 0, 0.2, 0, 6), 0.012, 2, 1);
  }
  // ── hűtőrács: vastag keret, sötét mélyedés, vízszintes lamellák, kerek embléma ──
  const gw = (y) => lerp(0.43, 0.545, smoothstep(0.72, 1.02, y)), across = (y0, y1, m, k, off) => { for (const s of [1, -1]) S.grid(10, 3, (i, j) => { const y = lerp(y0, y1, j / 3); return wallAt(Q1 - ((gw(y) - m) * i) / 10, y, s, off); }, null, k, s < 0); };
  across(0.715, 1.066, 0, FRAME, 0.006); across(0.755, 1.03, 0.045, DARK, 0.008); for (const y of [0.79, 0.86, 0.93, 1.0]) across(y - 0.013, y + 0.013, 0.05, SLAT, 0.02);
  { const p = wallAt(Q1, 0.905, 1, 0.03); G.tube(0, 0.905, p[2] - 0.03, p[2] + 0.006, 0.092, CHROME, 28); G.tube(0, 0.905, p[2] - 0.03, p[2] + 0.009, 0.077, K(0x14171a, 0, 0.3, 0.4), 28); for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3, c = Math.cos(a), d = Math.sin(a), w = 0.013, l = 0.062; G.q([-d * l - c * w, 0.905 + c * l - d * w, p[2] + 0.013], [d * l - c * w, 0.905 - c * l - d * w, p[2] + 0.013], [d * l + c * w, 0.905 - c * l + d * w, p[2] + 0.013], [-d * l + c * w, 0.905 + c * l + d * w, p[2] + 0.013], CHROME); } }
  for (const s of [1, -1]) { S.grid(8, 2, (i, j) => wallAt(Q1 - 0.36 * (i / 8), lerp(0.545, 0.665, j / 2), s, 0.005), null, DARK, s < 0); for (const y of [0.58, 0.62]) S.grid(8, 1, (i, j) => wallAt(Q1 - 0.35 * (i / 8), y + j * 0.014, s, 0.01), null, GREYP, s < 0); }
  // rendszámok
  const plate = (x, y, z, d) => { G.box(x - 0.26, y - 0.055, z - 0.008, x + 0.26, y + 0.055, z + 0.004, PLATE); }; { const a = wallAt(Q1 - 0.2, 0.415, 1, 0.016); plate(0, 0.415, a[2], 1); const b = wallAt(Q0 + 0.42, 0.7, 1, 0.012); G.box(0.12, 0.64, b[2] - 0.004, 0.66, 0.76, b[2] + 0.012, PLATE); }
  // hátsó lépcső, pótféklámpa, kilincs, alváz, antenna, légbeömlő
  G.box(-0.78, 0.33, -3.1, 0.78, 0.38, -2.95, PLAST); { const b = wallAt(Q0, 2.262, 1, 0.012); G.box(-0.17, 2.243, b[2], 0.17, 2.28, b[2] + 0.03, STOP); G.tube(0, 2.292, b[2] - 0.03, b[2] + 0.03, 0.022, BLACK, 12); }
  { const b = wallAt(Q0, 1.035, 1, 0.02); G.box(-0.17, 1.02, b[2] - 0.012, -0.03, 1.05, b[2] + 0.02, BLACK); }
  G.box(-0.7, 0.27, -2.7, 0.7, 0.42, 2.7, DARK); G.tube(-0.42, 0.24, -3.02, -2.5, 0.032, SLAT, 10);
  { const a = lidAt(lidQ(1.44), 0.0), b = [a[0] - 0.02, a[1] + 0.42, a[2] - 0.2], w = 0.005; G.box(a[0] - 0.03, a[1] - 0.01, a[2] - 0.05, a[0] + 0.03, a[1] + 0.03, a[2] + 0.04, BLACK); G.q([a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], [b[0] + w * 0.5, b[1], b[2]], [b[0] - w * 0.5, b[1], b[2]], BLACK); G.q([a[0] + w, a[1], a[2]], [a[0] - w, a[1], a[2]], [b[0] - w * 0.5, b[1], b[2]], [b[0] + w * 0.5, b[1], b[2]], BLACK); G.q([a[0], a[1], a[2] - w], [a[0], a[1], a[2] + w], [b[0], b[1], b[2] + w * 0.5], [b[0], b[1], b[2] - w * 0.5], BLACK); G.q([a[0], a[1], a[2] + w], [a[0], a[1], a[2] - w], [b[0], b[1], b[2] - w * 0.5], [b[0], b[1], b[2] + w * 0.5], BLACK); }
  G.box(-0.46, 2.66, -1.95, 0.46, 2.72, -1.1, K(0xe4d41c, 0, 0.4)); // szellőző
  S.geo(G, 0.6);

  // ── tükörházak külön: a fülkéből nézve a fülke saját tükrei látszanak ──
  const H = new Skin(), hg = new Geo();
  for (const s of [1, -1]) {
    const cx = s * 1.13, cy = 1.63, cz = 1.93, sp = (v, n) => Math.sign(v) * Math.pow(Math.abs(v), n), ex = 0.42;
    H.grid(18, 24, (i, j) => { const a = (i / 18) * Math.PI - Math.PI / 2, b = (j / 24) * Math.PI * 2, c = sp(Math.cos(a), ex); return [cx + 0.125 * c * sp(Math.cos(b), ex), cy + 0.215 * sp(Math.sin(a), ex), cz + Math.max(-0.045, 0.075 * c * sp(Math.sin(b), 0.8)) * (1 + 0.0 * s)]; }, null, K(0x1d1f22, 0, 0.5), true);
    hg.face(cx - 0.105, cy - 0.06, cx + 0.105, cy + 0.19, cz - 0.047, -1, MIRROR); hg.face(cx - 0.105, cy - 0.19, cx + 0.105, cy - 0.075, cz - 0.047, -1, MIRROR);
    hg.box(s * 0.94, 1.42, 1.86, s * 1.08, 1.475, 1.95, BLACK); hg.box(s * 0.94, 1.36, 1.72, s * 0.985, 1.5, 1.99, BLACK);
  }
  H.geo(hg, 0.5); return { body: S.build(), housing: H.build() };
}
/** Falra simuló korong. */
function disc(S, s, q, y, r, k, off) { const n = 20; S.grid(n, 1, (i, j) => { const a = (i / n) * Math.PI * 2, e = j ? r : 0.0005; return wallAt(q + Math.cos(a) * e, y + Math.sin(a) * e, s, off); }, null, k, s < 0); }
