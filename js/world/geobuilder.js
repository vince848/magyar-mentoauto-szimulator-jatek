// Összevont (merge-elt) geometria építése kézzel: négyszögek, dobozok, hengerek, tetők.
import * as THREE from 'three';
import { L } from './textures.js';

const WHITE = [1, 1, 1];
const cache = new Map();
/** 0xrrggbb → lineáris [r,g,b] */
export function rgb(hex) {
  let c = cache.get(hex);
  if (!c) { const k = new THREE.Color(hex); cache.set(hex, (c = [k.r, k.g, k.b])); }
  return c;
}

export class GeoB {
  constructor() { this.p = []; this.n = []; this.c = []; this.d = []; this.i = []; this.count = 0; }

  vert(x, y, z, nx, ny, nz, u, v, layer, seed, c) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.d.push(u, v, layer, seed); this.c.push(c[0], c[1], c[2]);
    return this.count++;
  }
  /** Négyszög az óramutató járásával ellentétes sorrendben (a normál a néző felé mutat). uv: [u0,v0,u1,v1] */
  quad(a, b, c, d, layer = L.PLAIN, col = WHITE, uv = null, seed = 0, nrm = null) {
    let nx, ny, nz;
    if (nrm) [nx, ny, nz] = nrm;
    else {
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
      nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    }
    const [u0, v0, u1, v1] = uv || [0, 0, 1, 1];
    const q = this.vert(a[0], a[1], a[2], nx, ny, nz, u0, v0, layer, seed, col);
    this.vert(b[0], b[1], b[2], nx, ny, nz, u1, v0, layer, seed, col);
    this.vert(c[0], c[1], c[2], nx, ny, nz, u1, v1, layer, seed, col);
    this.vert(d[0], d[1], d[2], nx, ny, nz, u0, v1, layer, seed, col);
    this.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
  }
  /** Sík sokszög (domború), csúcsonkénti textúrakoordinátával. */
  poly(pts, uvs, layer = L.PLAIN, col = WHITE, seed = 0) {
    let nx = 0, ny = 0, nz = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(nx, ny, nz) || 1, q = this.count; pts.forEach((p, i) => this.vert(p[0], p[1], p[2], nx / l, ny / l, nz / l, uvs[i][0], uvs[i][1], layer, seed, col)); for (let i = 1; i < pts.length - 1; i++) this.i.push(q, q + i, q + i + 1);
  }
  tri(a, b, c, layer = L.PLAIN, col = WHITE, uv = null, seed = 0, nrm = null) {
    let n = nrm;
    if (!n) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
    }
    const w = uv || [[0, 0], [1, 0], [0.5, 1]];
    const q = this.vert(a[0], a[1], a[2], n[0], n[1], n[2], w[0][0], w[0][1], layer, seed, col);
    this.vert(b[0], b[1], b[2], n[0], n[1], n[2], w[1][0], w[1][1], layer, seed, col);
    this.vert(c[0], c[1], c[2], n[0], n[1], n[2], w[2][0], w[2][1], layer, seed, col);
    this.i.push(q, q + 1, q + 2);
  }
  /**
   * Doboz helyi tengelyekkel. (x,z): közép, y0..y1, ux,uz: hosszirány egységvektora, hl/hw: fél méretek.
   * o: {side, top, uvs(w,h)→[u1,v1], bottom, topCol, noTop}
   */
  box(x, y0, z, hl, hw, y1, ux, uz, layer = L.PLAIN, col = WHITE, o = {}) {
    const vx = -uz, vz = ux; // jobbra
    const P = (a, b, y) => [x + ux * hl * a + vx * hw * b, y, z + uz * hl * a + vz * hw * b];
    const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    const h = y1 - y0, seed = o.seed || 0;
    for (let k = 0; k < 4; k++) {
      const a = c[k], b = c[(k + 1) % 4], w = k % 2 === 0 ? hl * 2 : hw * 2;
      const uv = o.uv ? o.uv(w, h) : [0, 0, w / 4, h / 4];
      this.quad(P(a[0], a[1], y0), P(b[0], b[1], y0), P(b[0], b[1], y1), P(a[0], a[1], y1), layer, col, uv, seed + k * 0.13);
    }
    if (!o.noTop) this.quad(P(-1, 1, y1), P(1, 1, y1), P(1, -1, y1), P(-1, -1, y1), o.top ?? layer, o.topCol || col, [0, 0, hl / 2, hw / 2]);
    if (o.bottom) this.quad(P(-1, -1, y0), P(1, -1, y0), P(1, 1, y0), P(-1, 1, y0), layer, col, [0, 0, hl / 2, hw / 2]);
  }
  /** Kontyolt / nyeregtető / manzárd. inset: gerinc rövidítése a végeknél. */
  roof(x, y, z, hl, hw, h, ux, uz, inset, layer, col, over = 0.4, gableCol = null) {
    hl += over; hw += over;
    const vx = -uz, vz = ux;
    const P = (a, b, yy) => [x + ux * a + vx * b, yy, z + uz * a + vz * b];
    const r = Math.max(0, hl - inset), sl = Math.hypot(hw, h) / 4;
    const A = P(-hl, hw, y), B = P(hl, hw, y), C = P(hl, -hw, y), D = P(-hl, -hw, y), R0 = P(-r, 0, y + h), R1 = P(r, 0, y + h);
    this.quad(A, B, R1, R0, layer, col, [0, 0, hl / 2, sl]);
    this.quad(C, D, R0, R1, layer, col, [0, 0, hl / 2, sl]);
    const gl = inset < 0.1 && gableCol ? L.PLAIN : layer, gc = inset < 0.1 && gableCol ? gableCol : col;
    this.tri(B, C, R1, gl, gc, [[0, 0], [hw / 2, 0], [hw / 4, sl]]);
    this.tri(D, A, R0, gl, gc, [[0, 0], [hw / 2, 0], [hw / 4, sl]]);
  }
  /** Henger / csonkakúp. */
  cyl(x, y0, z, r0, r1, y1, seg = 12, layer = L.PLAIN, col = WHITE, o = {}) {
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, b = ((k + 1) / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const u0 = (k / seg) * (o.ur || 1), u1 = ((k + 1) / seg) * (o.ur || 1), v1 = o.vr || (y1 - y0) / 4;
      const ny = (r0 - r1) / (y1 - y0 || 1), nl = Math.hypot(1, ny);
      const q = this.vert(x + cb * r0, y0, z + sb * r0, cb / nl, ny / nl, sb / nl, u0, 0, layer, 0, col);
      this.vert(x + ca * r0, y0, z + sa * r0, ca / nl, ny / nl, sa / nl, u1, 0, layer, 0, col);
      this.vert(x + ca * r1, y1, z + sa * r1, ca / nl, ny / nl, sa / nl, u1, v1, layer, 0, col);
      this.vert(x + cb * r1, y1, z + sb * r1, cb / nl, ny / nl, sb / nl, u0, v1, layer, 0, col);
      this.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
      if (o.cap && r1 > 0.01) this.tri([x + cb * r1, y1, z + sb * r1], [x + ca * r1, y1, z + sa * r1], [x, y1, z], layer, col);
    }
  }
  /** Kupola (félgömb, magassági nyújtással). */
  dome(x, y, z, r, h, seg = 16, layer = L.PLAIN, col = WHITE, rings = 6) {
    for (let j = 0; j < rings; j++) {
      const a0 = (j / rings) * Math.PI / 2, a1 = ((j + 1) / rings) * Math.PI / 2;
      this.cyl(x, y + Math.sin(a0) * h, z, Math.cos(a0) * r, Math.max(0.001, Math.cos(a1) * r), y + Math.sin(a1) * h, seg, layer, col);
    }
  }
  /** Vékony rúd két pont között (kábel, rácsos tartó). */
  beam(a, b, r, col = WHITE, layer = L.PLAIN) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
    if (l < 0.002 || (dx === 0 && dy === 0 && dz === 0)) return; const d = [dx / l, dy / l, dz / l];
    let s = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [-d[2], 0, d[0]];
    const sl = Math.hypot(...s); s = s.map((q) => (q / sl) * r);
    const t = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
    const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]], P = (o, k) => [o[0] + s[0] * k[0] + t[0] * k[1], o[1] + s[1] * k[0] + t[1] * k[1], o[2] + s[2] * k[0] + t[2] * k[1]];
    for (let k = 0; k < 4; k++) this.quad(P(a, C[k]), P(a, C[(k + 1) % 4]), P(b, C[(k + 1) % 4]), P(b, C[k]), layer, col, [0, 0, r, l / 4]);
  }

  /** Kész geometria; ox, oz: a helyi nullpont, amelyhez képest a csúcsok tárolódnak. */
  build(ox = 0, oz = 0) {
    if (!this.count) return null;
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(this.p.length); for (let i = 0; i < p.length; i += 3) { p[i] = this.p[i] - ox; p[i + 1] = this.p[i + 1]; p[i + 2] = this.p[i + 2] - oz; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const n = new Int8Array(this.n.length);
    for (let i = 0; i < n.length; i++) n[i] = Math.round(this.n[i] * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    g.setAttribute('aData', new THREE.Float32BufferAttribute(this.d, 4));
    const c = new Uint8Array(this.c.length);
    for (let i = 0; i < c.length; i++) c[i] = Math.min(255, Math.max(0, Math.round(this.c[i] * 255)));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}
