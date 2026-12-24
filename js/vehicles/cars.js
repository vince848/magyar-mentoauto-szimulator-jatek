// Forgalmi járművek részletes geometriája: görbékkel leírt karosszéria kerékjáratokkal, üvegekkel, lámpákkal, fúgákkal.
// Minden típus három részletességben készül; a kerekek közelről külön forognak és kormányzódnak. Helyi tengelyek: +Z előre, +X balra, +Y fel.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep } from '../core/utils.js';

/** Anyagok: [szín, fényezés (1 = a kocsi színe), érdesség, fémesség, lámpa]. Lámpák: 1 első, 2 hátsó + fék, 3 csak fék, 4 bal index, 5 jobb index, 6 mindig világít, 7 éjszakai belső fény, 8 nappali fény. */
const K = (hex, paint = 0, rough = 0.5, metal = 0, lamp = 0) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b, paint, rough, metal, lamp]; };
const PAINT = K(0xffffff, 1, 0.2, 0.32), GLASS = K(0x0b1115, 0, 0.05, 0.1), BLACK = K(0x141618, 0, 0.55), PLAST = K(0x222528, 0, 0.8), DARK = K(0x090a0b, 0, 0.95), CHROME = K(0xd5d9dc, 0, 0.12, 0.95), GAP = K(0x0c0d0e, 0, 0.9), SILVER = K(0x9aa0a5, 0, 0.35, 0.7),
  LENS = K(0x2a3137, 0, 0.08, 0.3), MIRROR = K(0x2b343a, 0, 0.07, 0.85), HEAD = K(0xf2f6fa, 0, 0.1, 0.4, 1), DRL = K(0xffffff, 0, 0.2, 0, 8), TAIL = K(0x9a0f10, 0, 0.12, 0, 2), STOP = K(0x7a0c0c, 0, 0.2, 0, 3), INDL = K(0xd8780c, 0, 0.15, 0, 4), INDR = K(0xd8780c, 0, 0.15, 0, 5), PLATE = K(0xf2f3f1, 0, 0.5), EU = K(0x1a3f9c, 0, 0.5), INK = K(0x15171a, 0, 0.6),
  WHITE = K(0xeef0f0, 0, 0.45), LED = K(0xffa21a, 0, 0.6, 0, 6), CABIN = K(0x39434a, 0, 0.08, 0.1, 7), RED = K(0xb01a1c, 0, 0.4), YELLOW = K(0xf2c21a, 0, 0.4), STEEL = K(0x5b6064, 0, 0.55, 0.5);

class Geo {
  constructor() { this.p = []; this.c = []; this.m = []; }
  t(a, b, c, k) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { this.c.push(k[0], k[1], k[2]); this.m.push(k[3], k[4], k[5], k[6]); } }
  q(a, b, c, d, k) { this.t(a, b, c, k); this.t(a, c, d, k); }
  /** Tükrözött oldalak közös kezelése: s=-1 jobb, s=1 bal oldal. */
  sq(s, a, b, c, d, k) { if (s < 0) this.q(a, b, c, d, k); else this.q(d, c, b, a, k); }
  box(x0, y0, z0, x1, y1, z1, k) {
    if (x0 > x1) [x0, x1] = [x1, x0]; const A = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    for (const [a, b, c, d] of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) this.q(A(a), A(b), A(c), A(d), k);
  }
  /** Lap az orron (dir=1) vagy a faron (dir=-1). */
  face(x0, y0, x1, y1, z, dir, k) { if (dir > 0) this.q([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], k); else this.q([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], k); }
  /** Lap az oldalán (x állandó). */
  flank(s, x, y0, y1, z0, z1, k) { this.sq(s, [s * x, y0, z0], [s * x, y0, z1], [s * x, y1, z1], [s * x, y1, z0], k); }
  /** Lekerekített test két tengelyvég között (tükörház, kémény, tartály). */
  tube(x, y, z0, z1, r, k, n = 10, ry = r) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, P = (t, z, f = 1) => [x + Math.cos(t) * r * f, y + Math.sin(t) * ry * f, z]; this.q(P(a, z1), P(b, z1), P(b, z0), P(a, z0), k); this.t(P(a, z1), [x, y, z1], P(b, z1), k); this.t(P(b, z0), [x, y, z0], P(a, z0), k); } }
  build(crease = 0.55) {
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 4));
    g = toCreasedNormals(g, crease); g.computeBoundingSphere(); return g;
  }
}

/** Monoton köbös görbe a megadott [z, érték] pontokon át: túllövés nélkül sima. */
function curve(P) {
  const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  m.push(d[0]); for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])); m.push(d[n - 2]);
  return (z) => { if (z <= P[0][0]) return P[0][1]; if (z >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (P[i + 1][0] < z) i++; const h = P[i + 1][0] - P[i][0], t = (z - P[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * P[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}



/** Egyszerű kerék a távolabbi változatokba. */
function wheel(g, x, y, z, r, w, s, n, lod) {
  const T = K(0x101112, 0, 0.9), H = K(0x85898d, 0, 0.35, 0.6), P = (a, rr, xx) => [xx, y + Math.sin(a) * rr, z + Math.cos(a) * rr], x0 = x - s * w;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, f = (p, q, u, v, k) => (s > 0 ? g.q(p, q, u, v, k) : g.q(v, u, q, p, k)); f(P(a, r, x0), P(a, r, x), P(b, r, x), P(b, r, x0), T);
    f(P(a, r, x), P(a, r * 0.66, x), P(b, r * 0.66, x), P(b, r, x), T); f(P(b, r, x0), P(b, 0.01, x0), P(a, 0.01, x0), P(a, r, x0), DARK); f(P(a, r * 0.66, x), P(a, 0.01, x - s * 0.02), P(b, 0.01, x - s * 0.02), P(b, r * 0.66, x), lod === 1 && i % 2 ? DARK : H);
  }
}

/**
 * Forgó kerék egységnyi sugárral (x: -1 befelé … 0 külső sík; +X a külső oldal). kind: 'alloy' dupla ötküllős | 'multi' sokküllős | 'cover' dísztárcsás | 'truck'.
 * A 9-es jelű részek (felni, tárcsafék) gyors forgáskor a képernyőn elmosódott tárcsává olvadnak össze.
 */
export function wheelGeometry(kind, far = false) {
  const g = new Geo(), truck = kind === 'truck', N = far ? 14 : 32, T = K(0x17181a, 0, 0.9), T2 = K(0x1f2022, 0, 0.82), TG = K(0x0c0d0e, 0, 0.95), RIM = K(0xffffff, 1, 0.28, 0.6, 9), BARREL = K(0x34373a, 0, 0.5, 0.4, 9), DISC = K(0x4a4d50, 0, 0.42, 0.6, 9), BACK = K(0x070809, 0, 0.95, 0, 9), BOLT = K(0x55595d, 0, 0.4, 0.6, 9);
  const P = (a, r, x) => [x, Math.sin(a) * r, Math.cos(a) * r], ring = (r0, x0, r1, x1, k, n = N) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; if (r1 < 0.001) g.t(P(a, r0, x0), P(0, 0, x1), P(b, r0, x0), k); else g.q(P(a, r0, x0), P(a, r1, x1), P(b, r1, x1), P(b, r0, x0), k); } };
  const rim = truck ? 0.57 : 0.7, Q = (a, r, w, x) => [x, Math.sin(a) * r + Math.cos(a) * w, Math.cos(a) * r - Math.sin(a) * w];
  const face = (a, b, c, d, k) => g.q(d, c, b, a, k);
  if (far) {
    ring(0.95, -0.97, 1, -0.85, T); ring(1, -0.85, 1, -0.1, T); ring(1, -0.1, 0.9, 0.01, T); ring(0.9, 0.01, rim, -0.03, T2); ring(rim, -0.03, rim - 0.06, -0.06, RIM); ring(0.02, -0.9, 0.94, -0.96, T);
    if (truck) { ring(rim - 0.06, -0.06, 0.3, -0.34, RIM); ring(0.3, -0.34, 0.2, -0.05, BOLT, 10); ring(0.2, -0.05, 0, -0.04, BOLT, 10); return g.build(0.5); }
    ring(rim - 0.06, -0.3, 0, -0.3, kind === 'cover' ? RIM : BACK, 10); const n = kind === 'multi' ? 10 : 5, w = kind === 'multi' ? 0.05 : 0.12;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; face(Q(a, 0.05, -w, -0.07), Q(a, rim - 0.05, -w * 0.9, -0.06), Q(a, rim - 0.05, w * 0.9, -0.06), Q(a, 0.05, w, -0.07), kind === 'cover' ? BACK : RIM); } return g.build(0.5);
  }
  // gumi: futófelület hosszanti barázdákkal, domború oldalfal
  ring(0.02, -0.9, 0.9, -0.98, T); ring(0.9, -0.98, 0.985, -0.9, T); const tr = [-0.9, -0.72, -0.69, -0.52, -0.49, -0.32, -0.29, -0.1]; for (let i = 0; i < tr.length - 1; i++) { const gr = i % 2; ring(i === 0 ? 0.985 : gr ? 0.985 : 1, tr[i], i === tr.length - 2 ? 0.99 : gr ? 0.985 : 1, tr[i + 1], gr ? TG : T); }
  ring(0.99, -0.1, 0.955, -0.015, T); ring(0.955, -0.015, 0.87, 0.025, T2); ring(0.87, 0.025, 0.78, 0.015, T); ring(0.78, 0.015, rim + 0.012, -0.025, T2);
  // felni pereme, belső hordó, tárcsafék nyereggel
  ring(rim + 0.012, -0.025, rim, -0.015, RIM); ring(rim, -0.015, rim - 0.035, -0.035, RIM); ring(rim - 0.035, -0.035, rim - 0.05, truck ? -0.12 : -0.6, truck ? RIM : BARREL);
  if (truck) { ring(rim - 0.05, -0.12, 0.44, -0.33, RIM); ring(0.44, -0.33, 0.25, -0.35, RIM); ring(0.25, -0.35, 0.22, -0.03, BOLT); ring(0.22, -0.03, 0.16, 0, BOLT, 20); ring(0.16, 0, 0, 0.005, BOLT, 20); for (let i = 0; i < 10; i++) { const a = i * 0.6283, y = Math.sin(a) * 0.335, z = Math.cos(a) * 0.335; g.box(-0.37, y - 0.024, z - 0.024, -0.25, y + 0.024, z + 0.024, BOLT); const c = 0.47, b = a + 0.314; g.box(-0.3, Math.sin(b) * c - 0.03, Math.cos(b) * c - 0.03, -0.27, Math.sin(b) * c + 0.03, Math.cos(b) * c + 0.03, BACK); } return g.build(0.5); }
  if (kind === 'acel') { // lemezfelni: ezüst gyűrű, lyuksor, sötét agy
    const GR = K(0x3d4145, 0, 0.45, 0.5, 9), LT = K(0xb4babd, 0, 0.32, 0.7, 9), HUB = K(0x1c1e20, 0, 0.5, 0.2, 9); ring(rim - 0.05, -0.6, rim - 0.06, -0.2, BARREL); ring(rim - 0.06, -0.2, 0.52, -0.1, GR); ring(0.52, -0.1, 0.45, -0.035, LT); ring(0.45, -0.035, 0.38, -0.03, LT); ring(0.38, -0.03, 0.31, -0.09, GR); ring(0.31, -0.09, 0.27, -0.09, GR); ring(0.27, -0.09, 0.24, 0.0, HUB, 20); ring(0.24, 0, 0.1, 0.02, HUB, 20); ring(0.1, 0.02, 0, 0.022, HUB, 14);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; face(Q(a, 0.545, -0.04, -0.118), Q(a, 0.6, -0.044, -0.146), Q(a, 0.6, 0.044, -0.146), Q(a, 0.545, 0.04, -0.118), BACK); } for (let i = 0; i < 6; i++) { const a = i * 1.0472; g.box(-0.1, Math.sin(a) * 0.29 - 0.02, Math.cos(a) * 0.29 - 0.02, -0.055, Math.sin(a) * 0.29 + 0.02, Math.cos(a) * 0.29 + 0.02, HUB); } return g.build(0.5);
  }
  ring(rim - 0.05, -0.6, 0, -0.62, BACK, 20); ring(0.53, -0.44, 0.2, -0.44, DISC, 24); ring(0.53, -0.56, 0.53, -0.44, DISC, 24); g.box(-0.6, 0.18, 0.28, -0.34, 0.5, 0.5, K(0x4a4d50, 0, 0.5, 0.4, 9));
  if (kind === 'cover') { // dísztárcsa kilenc nyílással
    ring(rim - 0.035, -0.035, 0.5, 0.0, RIM); ring(0.5, 0, 0.2, 0.012, RIM); ring(0.2, 0.012, 0, 0.018, RIM, 20); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; face(Q(a, 0.36, -0.045, 0.014), Q(a, 0.6, -0.085, -0.004), Q(a, 0.6, 0.085, -0.004), Q(a, 0.36, 0.045, 0.014), BACK); } return g.build(0.4);
  }
  ring(0.21, -0.14, 0.19, -0.05, RIM, 20); ring(0.19, -0.05, 0.085, -0.04, RIM, 20); ring(0.085, -0.04, 0.08, -0.02, BOLT, 14); ring(0.08, -0.02, 0, -0.018, BOLT, 14); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.628; g.box(-0.06, Math.sin(a) * 0.135 - 0.016, Math.cos(a) * 0.135 - 0.016, -0.035, Math.sin(a) * 0.135 + 0.016, Math.cos(a) * 0.135 + 0.016, BOLT); }
  const spoke = (a0, a1, w0, w1) => { // homorú küllő három szakaszból, oldalfallal
    const R0 = [0.17, 0.4, rim - 0.04], X = [-0.055, -0.1, -0.035], A = [a0, lerp(a0, a1, 0.55), a1], w = [w0, lerp(w0, w1, 0.5), w1], dp = [0.2, 0.17, 0.22];
    for (let i = 0; i < 2; i++) { const F = (j, s, x = 0) => Q(A[j], R0[j], s * w[j], X[j] - x); face(F(i, -1), F(i + 1, -1), F(i + 1, 1), F(i, 1), RIM); face(F(i, 1), F(i + 1, 1), F(i + 1, 1.15, dp[i + 1]), F(i, 1.15, dp[i]), BARREL); face(F(i + 1, -1), F(i, -1), F(i, -1.15, dp[i]), F(i + 1, -1.15, dp[i + 1]), BARREL); }
  };
  if (kind === 'multi') for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; spoke(a, a, 0.056, 0.05); } else for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.2832; spoke(a - 0.15, a - 0.21, 0.062, 0.068); spoke(a + 0.15, a + 0.21, 0.062, 0.068); }
  return g.build(0.5);
}
export { Geo, K, PAINT, GLASS, MIRROR, BLACK, PLAST, DARK, CHROME, GAP, SILVER, LENS, HEAD, DRL, TAIL, STOP, INDL, INDR, PLATE, EU, INK, WHITE, LED, CABIN, RED, YELLOW, STEEL, wheel, curve };
