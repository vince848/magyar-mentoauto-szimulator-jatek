// Fák felépítése: gyökérnyak, törzs, vaskos ágak és sűrű, sokágú lombcsomók.
// A korona több kisebb lombgömbből áll össze, ettől lesz tagolt, mélységes, mint az igazi fáké.
import * as THREE from 'three';
import { rng, clamp, lerp } from '../core/utils.js';

export const GRID = 4; // a mintaatlasz 4×4 mezős
/**
 * Fajok; a sorrend egyben a távoli képek mezőinek sorrendje.
 * size: a kép mérete (m), c/r: a korona közepe és sugarai (vízszintes, függőleges), tr: a törzs sugara, fork: az első elágazás,
 * lobes: lombgömbök száma, lr: a gömbök sugara, n: lapok gömbönként, card: egy lombcsomó mérete.
 */
export const SPECIES = [
  { n: 'gömbkoronájú fa', size: 10.6, leaf: 1, bark: 4, c: [0, 6.35, 0], r: [3.7, 3.3], tr: 0.36, fork: 2.5, lobes: 27, lr: 1.22, cards: 11, card: 1.9, limbs: 6, tint: [0.64, 0.72, 0.52], seed: 11 },
  { n: 'lucfenyő', size: 11.4, leaf: 3, bark: 5, conifer: true, h: 10.8, w: 2.75, rows: 17, tr: 0.2, tint: [0.5, 0.6, 0.53], seed: 5 },
  { n: 'jegenyenyár', size: 17.4, leaf: 2, bark: 4, c: [0, 8.6, 0], r: [1.6, 7.9], tr: 0.34, fork: 1.3, lobes: 38, lr: 0.95, cards: 9, card: 1.65, limbs: 7, upright: true, tint: [0.62, 0.7, 0.55], seed: 23 },
  { n: 'utcai kőris', size: 10.4, leaf: 1, bark: 4, c: [0, 6.2, 0], r: [2.75, 3.45], tr: 0.23, fork: 2.7, lobes: 23, lr: 1.12, cards: 10, card: 1.8, limbs: 5, tint: [0.68, 0.76, 0.56], seed: 37 },
  { n: 'nyír', size: 11, leaf: 2, bark: 6, c: [0, 6.3, 0], r: [2.05, 4.0], tr: 0.15, fork: 2.4, lobes: 23, lr: 0.92, cards: 9, card: 1.55, limbs: 5, droop: 0.5, tint: [0.76, 0.82, 0.58], seed: 41 },
  { n: 'bokor', size: 3.7, leaf: 1, bark: 4, c: [0, 0.82, 0], r: [1.3, 0.8], tr: 0, fork: 0, lobes: 11, lr: 0.5, cards: 8, card: 0.95, limbs: 0, tint: [0.56, 0.65, 0.47], seed: 53 },
  { n: 'terebélyes tölgy', size: 15, leaf: 0, bark: 4, c: [0, 6.9, 0], r: [6.3, 4.6], tr: 0.6, fork: 2.1, lobes: 44, lr: 1.6, cards: 10, card: 2.4, limbs: 8, tint: [0.6, 0.7, 0.5], seed: 77 },
  { n: 'tuja', size: 4.2, leaf: 3, bark: 5, conifer: true, thuja: true, h: 3.9, w: 0.62, rows: 11, tr: 0.05, tint: [0.42, 0.56, 0.42], seed: 91 },
];

class Plant {
  constructor(seed) { this.r = rng(seed); this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  vert(x, y, z, nx, ny, nz, cell, u, v, c) {
    const m = 0.012; u = clamp(u, m, 1 - m); v = clamp(v, m, 1 - m);
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(((cell % GRID) + u) / GRID, (Math.floor(cell / GRID) + 1 - v) / GRID); this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1;
  }
  /** Kérges ág a megadott pontok mentén; rib: a gyökérnyak bordázata pontonként. */
  tube(pts, rad, sides, cell, shade, rib = null) {
    let prev = null, l = 0;
    pts.forEach((q, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
      let ux = -dz, uz = dx; const ul = Math.hypot(ux, uz); if (ul < 0.05) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; } const wx = dy * uz, wy = dz * ux - dx * uz, wz = -dy * ux; if (k) l += Math.hypot(q[0] - pts[k - 1][0], q[1] - pts[k - 1][1], q[2] - pts[k - 1][2]);
      const t = l / 3.2, v = Math.abs(((t + 1) % 2) - 1), ring = [], rb = rib ? rib[k] : 0;
      for (let i = 0; i <= sides; i++) {
        const f = (i / sides) * 6.2832, C = Math.cos(f), S = Math.sin(f), nx = ux * C + wx * S, ny = wy * S, nz = uz * C + wz * S, w = rb ? Math.cos(f * 5) : 0, R = rad[k] * (1 + rb * w), g = shade * (0.84 + 0.16 * (rb ? w : i % 2));
        ring.push(this.vert(q[0] + nx * R, q[1] + ny * R, q[2] + nz * R, nx, ny, nz, cell, 1 - Math.abs((i / sides) * 2 - 1), v, [g, g, g]));
      }
      if (prev) for (let i = 0; i < sides; i++) this.i.push(prev[i], ring[i], ring[i + 1], prev[i], ring[i + 1], prev[i + 1]); prev = ring;
    });
  }
  /** Lombcsomó egy lapon: p a lap közepe, nr a lap normálisa, up a kép felső irányának sejtése. m, c: a lombgömb és a korona közepe a lágy árnyaláshoz. */
  leaf(p, nr, up, size, cell, tint, m, c, lit = 0.25) {
    let [nx, ny, nz] = nr; let l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const k = up[0] * nx + up[1] * ny + up[2] * nz; let ax = up[0] - nx * k, ay = up[1] - ny * k, az = up[2] - nz * k; l = Math.hypot(ax, ay, az); if (l < 1e-3) { ax = 1; ay = az = 0; l = 1; } ax /= l; ay /= l; az /= l;
    const sx = ay * nz - az * ny, sy = az * nx - ax * nz, sz = ax * ny - ay * nx, q = [];
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
      const x = p[0] + (sx * a + ax * b) * size, y = p[1] + (sy * a + ay * b) * size, z = p[2] + (sz * a + az * b) * size; let vx = (x - m[0]) * 0.55 + (x - c[0]) * 0.5, vy = (y - m[1]) * 0.55 + (y - c[1]) * 0.42 + lit, vz = (z - m[2]) * 0.55 + (z - c[2]) * 0.5; const vl = Math.hypot(vx, vy, vz) || 1;
      const g = 1 + 0.12 * b; q.push(this.vert(x, y, z, vx / vl, vy / vl, vz / vl, cell, a + 0.5, b + 0.5, [tint[0] * g, tint[1] * g, tint[2] * g]));
    }
    this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

function conifer(T, sp, R) {
  const { h, w, rows, tr, thuja } = sp; T.tube([[0, -0.6, 0], [0, 0.4, 0], [0.03, h * 0.35, 0.02], [0, h * 0.7, 0], [0, h - 0.4, 0]], [tr * 1.5, tr, tr * 0.8, tr * 0.42, 0.02], 7, sp.bark, 0.75);
  const y0 = thuja ? 0.32 : 1.0;
  for (let k = 0; k < rows; k++) {
    const t = k / (rows - 1), y = lerp(y0, h - (thuja ? 0.45 : 0.75), Math.pow(t, 0.94)), rad = thuja ? w * Math.pow(1 - t, 0.55) * 0.75 + 0.07 : lerp(w, 0.3, Math.pow(t, 0.8)), n = Math.round(thuja ? lerp(7, 3, t) : lerp(9, 4, t)), o = R(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = o + (i / n) * 6.2832 + R(-0.2, 0.2), l = rad * R(0.84, 1.1), C = Math.cos(a), S = Math.sin(a), g = lerp(0.62, 1.02, t) * R(0.85, 1.12), tint = sp.tint.map((q) => q * g);
      if (thuja) { const s = 1.0 * lerp(1.1, 0.75, t); for (const tw of [0.5, -0.5]) T.leaf([C * l * 0.62, y + R(-0.1, 0.1), S * l * 0.62], [C * Math.cos(tw) - S * Math.sin(tw), 0.15, S * Math.cos(tw) + C * Math.sin(tw)], [C * 0.12, 1, S * 0.12], s, sp.leaf, tint, [0, y - 0.3, 0], [0, y - 0.6, 0]); continue; }
      // emeletes ágak: a hegyük kissé lefelé hajlik, a csúcs felé felállnak
      const el = lerp(-0.2, 0.7, t * t) + R(-0.08, 0.08), s = Math.max(0.8, l * 1.14), d = [C, el, S]; for (const tw of [0.55, -0.55]) { const side = [-S, 0, C], nr = [side[0] * Math.sin(tw) - C * el * Math.cos(tw), Math.cos(tw), side[2] * Math.sin(tw) - S * el * Math.cos(tw)]; T.leaf([C * l * 0.54, y + el * l * 0.5 + R(-0.1, 0.1), S * l * 0.54], nr, d, s, sp.leaf, tint, [0, y - 0.8, 0], [0, y - 1.5, 0]); }
    }
  }
  for (const a of [0, 1.05, 2.1]) T.leaf([0, h - (thuja ? 0.38 : 0.55), 0], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], thuja ? 0.75 : 1.05, sp.leaf, sp.tint, [0, h - 1.6, 0], [0, h - 2.6, 0]);
}

/** Egy faj részletes geometriája. */
export function growTree(sp) {
  const T = new Plant(sp.seed), r = T.r, R = (a, b) => a + (b - a) * r(); if (sp.conifer) { conifer(T, sp, R); return T.build(); }
  const [cx, cy, cz] = sp.c, [rh, rv] = sp.r, G = 2.39996, bend = R(-0.12, 0.12) * (sp.upright ? 0.4 : 1), topY = cy + rv * (sp.upright ? 0.8 : 0.35), axis = (y) => { const t = clamp(y / topY, 0, 1); return [bend * Math.sin(t * 3.1) + cx * t, y, -bend * t]; }, tr = sp.tr;
  if (tr) { // törzs: kiszélesedő, bordás gyökérnyak
    const ys = [-0.7, 0, 0.25, 0.7, sp.fork * 0.75, sp.fork, lerp(sp.fork, topY, 0.35), lerp(sp.fork, topY, 0.7), topY], rs = [1.95, 1.62, 1.32, 1.08, 0.95, 0.98, sp.upright ? 0.72 : 0.55, sp.upright ? 0.4 : 0.3, 0.07];
    T.tube(ys.map(axis), rs.map((q) => q * tr), 10, sp.bark, 0.95, [0.16, 0.15, 0.12, 0.08, 0.05, 0.03, 0, 0, 0]);
  }
  // lombgömbök a korona felszíne alatt, és néhány a belsejében
  const L = []; for (let k = 0; k < sp.lobes; k++) {
    const f = (k + 0.5) / sp.lobes, ny = 1 - 2 * f, h = Math.sqrt(1 - ny * ny), a = k * G + R(-0.3, 0.3), q = k % 6 === 5 ? R(0.25, 0.42) : R(0.66, 0.9), taper = sp.upright ? (ny > 0 ? 1 - 0.55 * ny * ny : 1 - 0.35 * ny * ny) : ny < 0 ? 1.04 : 1;
    L.push({ m: [cx + Math.cos(a) * h * rh * q * taper, cy + ny * rv * (sp.upright ? 0.9 : q + 0.06), cz + Math.sin(a) * h * rh * q * taper], r: sp.lr * R(0.78, 1.2), a, g: R(0.86, 1.14) });
  }
  if (tr) { // vastag ágak: mindegyik több lombgömböt tart
    const limbs = []; for (let i = 0; i < sp.limbs; i++) {
      const a = (i / sp.limbs) * 6.2832 + R(-0.25, 0.25), t = i / sp.limbs, y0 = lerp(sp.fork * 0.92, lerp(sp.fork, topY, 0.45), t * 0.8), b = axis(y0), reach = rh * (sp.upright ? 0.34 : R(0.5, 0.62)), rise = sp.upright ? rv * 0.62 : R(0.9, 1.7) + reach * 0.35, w = tr * lerp(0.58, 0.36, t), P = [b, [b[0] + Math.cos(a) * reach * 0.32, y0 + rise * 0.3, b[2] + Math.sin(a) * reach * 0.32], [b[0] + Math.cos(a + 0.12) * reach * 0.7, y0 + rise * (sp.upright ? 0.62 : 0.56), b[2] + Math.sin(a + 0.12) * reach * 0.7], [b[0] + Math.cos(a) * reach, y0 + rise, b[2] + Math.sin(a) * reach]];
      T.tube(P, [w, w * 0.8, w * 0.58, w * 0.3], 6, sp.bark, 0.85); limbs.push(...P.slice(1).map((p, j) => ({ p, w: w * [0.5, 0.42, 0.3][j] })));
    }
    for (const o of L) { let best = null, bd = 1e9; for (const q of limbs) { const d = Math.hypot(q.p[0] - o.m[0], (q.p[1] - o.m[1]) * (q.p[1] > o.m[1] + 0.3 ? 1.8 : 1), q.p[2] - o.m[2]); if (d < bd) { bd = d; best = q; } } const { p, w } = best, m = o.m; T.tube([p, [lerp(p[0], m[0], 0.5), lerp(p[1], m[1], 0.42), lerp(p[2], m[2], 0.5)], m], [w, w * 0.6, w * 0.2], 4, sp.bark, 0.68); }
  }
  for (const o of L) {
    const { m, r: lr } = o, od = [(m[0] - cx) / rh, (m[1] - cy) / rv, (m[2] - cz) / rh], ol = Math.hypot(...od) || 1;
    for (let i = 0; i < sp.cards; i++) {
      // a lapok a lombgömb héján ülnek; egy részük kifelé néz (zárt felület), a többi keresztben áll (tagolt szél)
      const u = 1 - (2 * (i + 0.5)) / sp.cards, w = Math.sqrt(1 - u * u), b = i * G + o.a, v = [w * Math.cos(b) * 0.8 + (od[0] / ol) * 0.5, u * 0.8 + (od[1] / ol) * 0.4 + 0.1, w * Math.sin(b) * 0.8 + (od[2] / ol) * 0.5], size = sp.card * (lr / sp.lr) * R(0.8, 1.15), p = [m[0] + v[0] * lr * 0.62, m[1] + v[1] * lr * 0.62 - (sp.droop || 0) * 0.35, m[2] + v[2] * lr * 0.62];
      const nr = i % 5 < 3 ? [v[0] + R(-0.45, 0.45), v[1] + R(-0.45, 0.45) + 0.12, v[2] + R(-0.45, 0.45)] : [R(-1, 1), R(-0.45, 0.45), R(-1, 1)], up = [v[0] * 0.5 + R(-0.5, 0.5), (sp.droop ? -0.5 : 0.75) + R(-0.3, 0.3), v[2] * 0.5 + R(-0.5, 0.5)];
      const ex = [(p[0] - cx) / rh, (p[1] - cy) / rv, (p[2] - cz) / rh], out = clamp(Math.hypot(...ex), 0, 1.15), ao = clamp(0.56 + 0.34 * out * out + 0.16 * v[1] + 0.16 * ex[1] + (i % 5 < 3 ? 0 : -0.07), 0.2, 1.3) * o.g * R(0.9, 1.1), warm = 1 + 0.16 * clamp(v[1] + ex[1] * 0.4, -0.5, 1);
      T.leaf(p, nr, up, size, sp.leaf, [sp.tint[0] * ao * warm * R(0.96, 1.06), sp.tint[1] * ao, sp.tint[2] * ao * R(0.9, 1.02) / warm], m, [cx, cy, cz]);
    }
  }
  return T.build();
}
