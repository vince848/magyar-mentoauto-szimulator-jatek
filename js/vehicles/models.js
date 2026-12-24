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

/** Sárga villamos egy kocsiszekrénye (Combino-jelleg). kind: 0 orr, 1 közép. Hossz: 9 m. */
export function tramSegment(kind) {
  const t = new Tri(), L = 4.35, W = 1.2, Y = col(0xf7c400), WH = col(0xf4f2ea);
  if (kind === 1) boxy(t, W, 0.3, 3.15, -L, L, Y, 0.25);
  else {
    boxy(t, W, 0.3, 3.15, -L, L - 1.4, Y, 0.25);
    const S = [[L - 1.4, 1.2, 3.15], [L - 0.5, 1.1, 3.1], [L + 0.15, 0.82, 2.4], [L + 0.4, 0.68, 1.25], [L + 0.42, 0.66, 0.35]];
    for (let i = 0; i < S.length - 1; i++) {
      const [za, wa, ya] = S[i], [zb, wb, yb] = S[i + 1], k = i === 1 || i === 2 ? GLASS : Y;
      t.q([wa * 0.85, ya, za], [-wa * 0.85, ya, za], [-wb * 0.95, yb, zb], [wb * 0.95, yb, zb], k);
      for (const s of [1, -1]) { const a = [wa * s, 0.3, za], b = [wb * s, 0.3, zb], c = [wb * s * 0.95, yb, zb], d = [wa * s * 0.85, ya, za]; if (s < 0) t.q(a, b, c, d, i < 2 ? (i === 1 ? GLASS : Y) : Y); else t.q(d, c, b, a, i === 1 ? GLASS : Y); }
    }
    for (const s of [1, -1]) t.box(s * 0.5 - 0.13, 0.85, L + 0.36, s * 0.5 + 0.13, 1.02, L + 0.45, CHROME);
    t.box(-0.62, 2.62, L - 0.12, 0.62, 2.86, L + 0.06, BLACK); t.box(-0.5, 2.68, L - 0.1, 0.0, 2.8, L + 0.08, col(0xffa21a));
  }
  for (const s of [1, -1]) {
    const x = s * (W + 0.006), q = (y0, y1, z0, z1, k) => (s > 0 ? t.q([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], k) : t.q([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], k));
    const end = kind ? L : L - 1.4;
    q(1.25, 2.55, -L + 0.2, end - 0.1, GLASS); q(2.62, 2.78, -L, end, WH);
    const D = (o, z0, z1, k) => { const X = x + s * o; if (s > 0) t.q([X, 0.42, z1], [X, 0.42, z0], [X, 2.5, z0], [X, 2.5, z1], k); else t.q([X, 0.42, z0], [X, 0.42, z1], [X, 2.5, z1], [X, 2.5, z0], k); }; D(0.008, -1.2, 0.3, col(0x2a3238)); D(0.014, -0.5, -0.44, Y);
    q(0.3, 0.5, -L, end, col(0x3b3f42));
  }
  t.box(-0.9, 3.16, -2.2, 0.9, 3.4, 1.4, col(0xb9b4a4));
  t.box(-0.95, 0.12, -1.6, 0.95, 0.42, 1.6, BLACK);
  t.box(-0.95, 0.4, -L - 0.32, 0.95, 2.95, -L, col(0x2b2d2f));
  if (kind === 1) { t.box(-0.95, 0.4, L, 0.95, 2.95, L + 0.32, col(0x2b2d2f)); t.box(-0.03, 3.4, -0.1, 0.03, 4.3, 0.1, BLACK); t.box(-0.75, 4.3, -0.05, 0.75, 4.36, 0.05, BLACK); }
  return t.geo(0.5);
}
