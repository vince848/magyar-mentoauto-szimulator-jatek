// Háromszöggyűjtő és dobozos segédformák, valamint a sárga villamos geometriája.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const col = (h) => new THREE.Color(h);

/** Egyszerű háromszöggyűjtő csúcsszínekkel. */
export class Tri {
  constructor() { this.p = []; this.c = []; }
  t(a, b, c, k) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(k.r, k.g, k.b); }
  q(a, b, c, d, k) { this.t(a, b, c, k); this.t(a, c, d, k); }
  box(x0, y0, z0, x1, y1, z1, k) {
    const A = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    for (const [a, b, c, d] of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) this.q(A(a), A(b), A(c), A(d), k);
  }
  /** Kerék az X tengely körül. */
  wheel(x, y, z, r, w, side, seg = 12) {
    const tyre = col(0x17181a), hub = col(0x8d9296), x1 = x + side * w;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 6.2832, b = ((i + 1) / seg) * 6.2832;
      const P = (an, rr, xx) => [xx, y + Math.sin(an) * rr, z + Math.cos(an) * rr];
      const f = (p, q, s, u, k) => (side > 0 ? this.q(p, q, s, u, k) : this.q(u, s, q, p, k));
      f(P(a, r, x), P(a, r, x1), P(b, r, x1), P(b, r, x), tyre);
      f(P(a, r, x1), P(a, r * 0.62, x1 + side * 0.01), P(b, r * 0.62, x1 + side * 0.01), P(b, r, x1), tyre);
      f(P(a, r * 0.62, x1 + side * 0.01), P(a, 0.001, x1 + side * 0.03), P(b, 0.001, x1 + side * 0.03), P(b, r * 0.62, x1 + side * 0.01), i % 2 ? hub : col(0x6f7478));
    }
  }
  geo(crease = 0.6) {
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (crease) g = toCreasedNormals(g, crease); else g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

const GLASS = col(0x141c22), WHITE = col(0xffffff), BLACK = col(0x1c1e20), CHROME = col(0xb9bec2);

export function boxy(t, W, y0, y1, z0, z1, k, r = 0.12) {
  // lekerekített élű doboz (a hossztengely mentén)
  const P = [[W - 0.02, y0], [W, y0 + 0.15], [W, y1 - r], [W - r, y1], [0, y1 + 0.03]];
  for (let j = 0; j < P.length - 1; j++) for (const s of [1, -1]) {
    const a = [P[j][0] * s, P[j][1], z0], b = [P[j][0] * s, P[j][1], z1], c = [P[j + 1][0] * s, P[j + 1][1], z1], d = [P[j + 1][0] * s, P[j + 1][1], z0];
    if (s < 0) t.q(a, b, c, d, k); else t.q(d, c, b, a, k);
  }
  for (const [z, d] of [[z0, -1], [z1, 1]]) for (let j = 0; j < P.length - 1; j++) {
    const a = [P[j][0], P[j][1], z], b = [P[j + 1][0], P[j + 1][1], z], c = [-P[j + 1][0], P[j + 1][1], z], e = [-P[j][0], P[j][1], z];
    if (d > 0) t.q(a, b, c, e, k); else t.q(e, c, b, a, k);
  }
}

/** Lekerekített villamosorr: magasságonként egy-egy ív a két oldalfal között. Az üveg, a fekete sáv és a fényezés egy felületen fut végig. */
function tramNose(t, W, z0, L, Y, WH) {
  const R = [[0.3, W - 0.02, L + 0.32], [0.55, W, L + 0.42], [0.95, W, L + 0.44], [1.22, W, L + 0.4], [1.7, W, L + 0.28], [2.2, W, L + 0.1], [2.55, W, L - 0.07], [2.78, W, L - 0.22], [2.9, W, L - 0.34], [3.05, W - 0.1, L - 0.6], [3.15, W - 0.25, L - 0.95]];
  const N = 20, sg = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55), P = (j, i) => { const [y, w, z] = R[j], a = (i / N) * Math.PI; return [w * sg(Math.cos(a)), y, z0 + (z - z0) * sg(Math.sin(a))]; };
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) {
    const k = j === 0 ? DARKG : j >= 3 && j < 6 ? (i === 2 || i === N - 3 ? BLACK : GLASS) : j === 6 ? BLACK : j === 2 && i > 2 && i < N - 3 ? BLACK : Y;
    t.q(P(j, i + 1), P(j, i), P(j + 1, i), P(j + 1, i + 1), k);
  }
  const J = R.length - 1; for (let i = 0; i < N; i++) t.t(P(J, i + 1), P(J, i), [0, 3.18, z0], Y);
  for (const s of [1, -1]) { // fényszóró, nappali fény, irányjelző, tükörkamera
    t.box(s * 0.72 - 0.2, 0.72, L + 0.2, s * 0.72 + 0.2, 0.92, L + 0.4, BLACK); t.box(s * 0.72 - 0.16, 0.75, L + 0.3, s * 0.72 + 0.02, 0.89, L + 0.415, LAMP); t.box(s * 0.72 + 0.05, 0.77, L + 0.3, s * 0.72 + 0.16, 0.87, L + 0.41, col(0xd8780c)); t.box(s * 0.72 - 0.18, 0.915, L + 0.25, s * 0.72 + 0.18, 0.935, L + 0.42, LAMP);
    t.box(s * W, 2.5, L - 0.95, s * (W + 0.22), 2.56, L - 0.85, BLACK); t.box(s * (W + 0.12), 2.1, L - 0.96, s * (W + 0.24), 2.52, L - 0.84, BLACK);
  }
  t.box(-0.55, 2.585, L - 0.3, 0.55, 2.76, L - 0.045, BLACK); t.box(-0.5, 2.62, L - 0.2, -0.3, 2.73, L - 0.03, LEDC); t.box(-0.22, 2.66, L - 0.2, 0.46, 2.7, L - 0.03, LEDC);
  t.box(-0.02, 1.25, L + 0.3, 0.03, 2.0, L + 0.31, BLACK); t.box(-0.35, 0.28, L + 0.1, 0.35, 0.42, L + 0.47, DARKG);
}
const DARKG = col(0x33373a), LEDC = col(0xffa21a).multiplyScalar(2.2), LAMP = new THREE.Color(2.2, 2.15, 2);

/** Sárga villamos egy kocsiszekrénye. kind: 0 orr, 1 közép. Hossz: 9 m. */
export function tramSegment(kind) {
  const t = new Tri(), L = 4.35, W = 1.2, Y = col(0xf2b800), WH = col(0xf0eee6), end = kind ? L : L - 1.4, PANE = col(0x1b2a34), SEAT = col(0x3a4c63), RUB = col(0x26282a);
  boxy(t, W, 0.3, 3.15, -L, end, Y, 0.25); if (!kind) tramNose(t, W, end, L, Y, WH);
  for (const s of [1, -1]) {
    const f = (o, y0, y1, z0, z1, k) => { const x = s * (W + o); if (s > 0) t.q([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], k); else t.q([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], k); };
    f(0.005, 1.2, 2.6, -L + 0.06, end, BLACK); f(0.005, 2.68, 2.8, -L, end, WH); f(0.005, 0.3, 0.55, -L, end, DARKG); f(0.005, 1.08, 1.12, -L, end, RUB);
    for (let i = 0; i < 4; i++) {
      const c = -3.1 + i * 1.95, a = c - 0.88, b = Math.min(c + 0.88, end - 0.06); if (b - a < 0.4) continue;
      if (i === 1 || (i === 2 && kind)) { // kétszárnyú ajtó
        f(0.009, 0.36, 2.62, a + 0.04, b - 0.04, RUB); for (const k of [0, 1]) { const u = a + 0.1 + k * 0.8; f(0.013, 0.62, 2.52, u, u + 0.74, PANE); f(0.013, 0.4, 0.6, u, u + 0.74, Y); t.box(s * (W + 0.01), 1.0, u + (k ? 0.06 : 0.64), s * (W + 0.035), 1.75, u + (k ? 0.1 : 0.68), CHROME); }
        t.box(s * (W + 0.005), 1.28, a - 0.05, s * (W + 0.03), 1.4, a + 0.01, col(0x2f8f4a));
      } else { f(0.01, 1.27, 2.54, a, b, PANE); f(0.013, 2.2, 2.225, a, b, RUB); for (let z = a + 0.14; z < b - 0.4; z += 0.82) { f(0.014, 1.27, 1.72, z, z + 0.4, SEAT); f(0.014, 1.72, 1.9, z + 0.1, z + 0.3, BLACK); } }
    }
    for (const z of kind ? [-2.2, 2.2] : [-2.2, 1.9]) f(0.009, 0.3, 1.05, z, z + 0.014, RUB);
    for (const z of [-1.0, 1.0]) t.wheel(s * 0.72, 0.31, z, 0.31, 0.12, s, 12);
  }
  // forgóváz, tetőberendezések, harmonika
  t.box(-0.95, 0.16, -1.6, 0.95, 0.4, 1.6, BLACK);
  const G = col(0xaeb0ac), D = col(0x7d807e); t.box(-0.85, 3.12, -3.4, 0.85, 3.42, -1.3, G); t.box(-0.75, 3.12, -0.7, 0.75, 3.36, 1.1, G); for (let i = 0; i < 7; i++) t.box(-0.78, 3.42, -3.25 + i * 0.28, 0.78, 3.435, -3.13 + i * 0.28, D);
  const fold = (z) => { for (let i = 0; i < 4; i++) t.box(-1.02 + (i % 2) * 0.09, 0.42, z + i * 0.08, 1.02 - (i % 2) * 0.09, 2.98 - (i % 2) * 0.09, z + 0.08 + i * 0.08, RUB); };
  fold(-L - 0.32);
  if (kind) { // félkaros áramszedő
    fold(L); t.box(-0.5, 3.15, 1.6, 0.5, 3.3, 2.8, D);
    const arm = (y0, z0, y1, z1, w) => { for (const s of [1, -1]) t.q([s * w - 0.03, y0, z0], [s * w + 0.03, y0, z0], [s * w + 0.03, y1, z1], [s * w - 0.03, y1, z1], BLACK), t.q([s * w - 0.03, y1, z1], [s * w + 0.03, y1, z1], [s * w + 0.03, y0, z0], [s * w - 0.03, y0, z0], BLACK), t.box(s * w - 0.03, y1 - 0.03, z1 - 0.03, s * w + 0.03, y1 + 0.03, z1 + 0.03, BLACK); };
    arm(3.3, 1.8, 3.8, 3.0, 0.2); arm(3.8, 3.0, 4.32, 2.1, 0.12); for (const z of [2.0, 2.2]) t.box(-0.78, 4.31, z - 0.03, 0.78, 4.36, z + 0.03, BLACK);
  }
  return t.geo(0.5);
}
