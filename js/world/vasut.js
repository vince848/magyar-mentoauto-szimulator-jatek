// MÁV- és HÉV-vágányok Budapesten a valódi helyükön: zúzottkő ágyazat, talpfák, sínek, hidak, szintbeli átjárók, peronok, felsővezeték.
import * as THREE from 'three';
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { clamp, lerp, SpatialHash } from '../core/utils.js';
import { BpData, words } from './bpadat.js';

const WHITE = [1, 1, 1], OLD = rgb(0xb9b49a), BALLAST = rgb(0x9b948a), TOP = rgb(0xb9bfc2), RUST = rgb(0x6a5242), DECK = rgb(0x8d8f8d), GIRDER = rgb(0x5d6b66), PIER = rgb(0xb3b0a8), PANEL = rgb(0x4a4c4e), GROOVE = rgb(0x191a1b), POLE = rgb(0x848c8d), WIRE = rgb(0x2c3033), SLAB = rgb(0xc3bfb6), YELLOW = rgb(0xe3b52e), UP = [0, 1, 0];
export const FAJ = { MAV: 0, HEV: 1, KIS: 2, METRO: 3, REGI: 4 };
const ON = 1, HID = 2, G = 0.7475, HALF = 1.75, SIDE = 2.95, LOW = -0.98; // Y: a sínkorona magassága

export class Rails {
  constructor(net) {
    this.net = net; const { meta, P } = BpData.rail, i32 = (b) => new Int32Array(b.buffer), N = words(P.n), x0 = i32(P.x0), z0 = i32(P.z0), y0 = i32(P.y0), dx = words(P.x), dz = words(P.z), dy = words(P.y); let q = 0, o = 0; this.hash = new SpatialHash(40); this.list = [];
    for (let k = 0; k < meta.db; k++) {
      const n = N[k], t = { id: k, n: n - 1, k: P.k[k] & 7, main: (P.k[k] & 8) !== 0, X: new Float32Array(n), Z: new Float32Array(n), Y: new Float32Array(n), TX: new Float32Array(n), TZ: new Float32Array(n), S: new Float32Array(n), F: P.f.subarray(o, o + n) }; o += n; let x = x0[k], z = z0[k], y = y0[k], a = 0, b = 0; t.X[0] = x / 20; t.Z[0] = z / 20; t.Y[0] = y / 100;
      for (let i = 1; i < n; i++, q++) { a += dx[q]; b += dz[q]; x += a; z += b; y += dy[q]; t.X[i] = x / 20; t.Z[i] = z / 20; t.Y[i] = y / 100; t.S[i] = t.S[i - 1] + Math.hypot(t.X[i] - t.X[i - 1], t.Z[i] - t.Z[i - 1]); }
      for (let i = 0; i < n; i++) { const c = Math.max(0, i - 1), d = Math.min(n - 1, i + 1), u = t.X[d] - t.X[c], v = t.Z[d] - t.Z[c], l = Math.hypot(u, v) || 1; t.TX[i] = u / l; t.TZ[i] = v / l; }
      for (let i = 0; i < n - 1; i++) this.hash.insert({ t, i }, Math.min(t.X[i], t.X[i + 1]) - 2, Math.min(t.Z[i], t.Z[i + 1]) - 2, Math.max(t.X[i], t.X[i + 1]) + 2, Math.max(t.Z[i], t.Z[i + 1]) + 2); this.list.push(t);
    }
    // peronok
    const pr = words(P.pr), px = i32(P.px), pz = i32(P.pz), py = words(P.py); this.plats = []; this.platHash = new SpatialHash(40); let r = 0, v = 0;
    for (let k = 0; k < meta.peron; k++) { const R = [], H = []; for (let j = 0; j < P.pn[k]; j++, r++) { const a = [], h = []; for (let i = 0; i < pr[r]; i++, v++) { a.push([px[v] / 20, pz[v] / 20]); h.push(py[v] / 100); } R.push(a); H.push(h); } const up = P.ph[k] ? 0.85 : 0.5, p = { R, H, up, x: R[0][0][0], z: R[0][0][1] }; let A = 1e9, B = 1e9, C = -1e9, D = -1e9; for (const [x, z] of R[0]) { A = Math.min(A, x); B = Math.min(B, z); C = Math.max(C, x); D = Math.max(D, z); } this.plats.push(p); this.platHash.insert(p, A, B, C, D); }
  }
  /** A legközelebbi vágány a ponttól r távolságon belül: { d, y, t, i, k }. */
  near(x, z, r = 2, y = null) {
    let best = null, bd = r; this.hash.query(x - r, z - r, x + r, z + r, ({ t, i }) => { const ax = t.X[i], az = t.Z[i], u = t.X[i + 1] - ax, v = t.Z[i + 1] - az, k = clamp(((x - ax) * u + (z - az) * v) / (u * u + v * v || 1), 0, 1), d = Math.hypot(x - ax - u * k, z - az - v * k); if (d >= bd) return; const h = t.Y[i] + (t.Y[i + 1] - t.Y[i]) * k; if (y !== null && Math.abs(h - y) > 3) return; bd = d; best = { d, y: h, t, i, k }; }); return best;
  }
  /** Az ágyazat, a hídpálya vagy a peron teteje a pontnál, vagy null. */
  top(x, z, y) {
    const p = this.platAt(x, z, y); if (p !== null) return p; const q = this.near(x, z, SIDE, y); if (!q) return null; if (q.d < HALF) return q.y - 0.13; return (q.t.F[q.i] & HID) ? null : q.y - 0.16 + ((LOW + 0.16) * (q.d - HALF)) / (SIDE - HALF);
  }
  platAt(x, z, y) { let r = null; this.platHash.query(x, z, x, z, (p) => { if (!inside(p.R, x, z)) return; let w = 0, s = 0; p.R[0].forEach((a, i) => { const k = 1 / ((a[0] - x) ** 2 + (a[1] - z) ** 2 + 0.5) ** 2; w += k; s += k * p.H[0][i]; }); const h = s / w + p.up; if (Math.abs(h - y) < 3) { r = h; return true; } }); return r; }
  /** Terepsávok: a pálya töltése és bevágása. A hídpálya nem emeli a terepet, csak nem engedi maga fölé nőni. */
  strips() { const S = []; for (const t of this.list) for (let i = 0; i < t.n; i++) S.push({ ax: t.X[i], az: t.Z[i], ay: t.Y[i] - 0.38, bx: t.X[i + 1], bz: t.Z[i + 1], by: t.Y[i + 1] - 0.38, flat: 3.6, core: 2.4, deck: !!((t.F[i] | t.F[i + 1]) & HID) }); return S; }

  /** Egy vágányszakasz a távolról is látszó részletességgel. W: a világ (az utak felszínéhez). */
  emit(gb, t, i, W) {
    const { X, Y, Z, TX, TZ, S, F } = t, col = t.k === FAJ.REGI ? OLD : WHITE, at = (p, l, h) => [p.x - p.v * l, p.y + h, p.z + p.u * l], hid = !!((F[i] | F[i + 1]) & HID) || (Y[i] + Y[i + 1]) / 2 - W.geo.groundAt((X[i] + X[i + 1]) / 2, (Z[i] + Z[i + 1]) / 2) > 1.9, pt = (f) => { const u = lerp(TX[i], TX[i + 1], f), v = lerp(TZ[i], TZ[i + 1], f), l = Math.hypot(u, v) || 1; return { x: lerp(X[i], X[i + 1], f), y: lerp(Y[i], Y[i + 1], f), z: lerp(Z[i], Z[i + 1], f), u: u / l, v: v / l, s: lerp(S[i], S[i + 1], f) }; }, len = S[i + 1] - S[i];
    const P = this._cuts(t, i, pt, len, W); t.Q ||= []; t.Q[i] = P;
    for (let k = 0; k < P.length - 1; k++) {
      const p = P[k], q = P[k + 1], v0 = p.s / 3.6, v1 = q.s / 3.6, flat = (a, b, h, layer, c, uv) => gb.quad(at(p, a, h), at(p, b, h), at(q, b, h), at(q, a, h), layer, c, uv, 0, UP);
      if (p.on) { if (p.on !== 2) flat(-1.3, 1.3, 0.012, L.PLAIN, PANEL); for (const g of [-G, G]) { flat(g - 0.09, g + 0.09, 0.02, L.PLAIN, GROOVE); flat(g - 0.036, g + 0.036, 0.028, L.PLAIN, TOP); } continue; }
      if (hid) {
        const w = 2.45, lo = -1.25; flat(-HALF, HALF, -0.16, L.SIN, col, [0, v0, 1, v1]); for (const s of [1, -1]) { const A = at(p, HALF * s, -0.18), B = at(p, w * s, -0.18), C = at(q, w * s, -0.18), D = at(q, HALF * s, -0.18); if (s > 0) gb.quad(A, B, C, D, L.CONCRETE, DECK, null, 0, UP); else gb.quad(B, A, D, C, L.CONCRETE, DECK, null, 0, UP); const e = (o, l, h) => at(o, l * s, h), side = (l0, h0, l1, h1, c, layer) => { if (s > 0) gb.quad(e(p, l0, h0), e(p, l1, h1), e(q, l1, h1), e(q, l0, h0), layer, c, [0, 0, 0.4, 1]); else gb.quad(e(p, l1, h1), e(p, l0, h0), e(q, l0, h0), e(q, l1, h1), layer, c, [0, 0, 0.4, 1]); }; side(w, -0.16, w, lo, GIRDER, L.CONCRETE); gb.beam(e(p, w - 0.06, 0.9), e(q, w - 0.06, 0.9), 0.03, GIRDER); gb.beam(e(p, w - 0.06, 0.35), e(q, w - 0.06, 0.35), 0.022, GIRDER); gb.beam(e(p, w - 0.06, -0.2), e(p, w - 0.06, 0.92), 0.03, GIRDER); }
        gb.quad(at(p, w, lo), at(p, -w, lo), at(q, -w, lo), at(q, w, lo), L.CONCRETE, GIRDER, [0, v0, 1, v1]); continue;
      }
      flat(-HALF, HALF, -0.16, L.SIN, col, [0, v0, 1, v1]);
      for (const s of [1, -1]) { const A = at(p, HALF * s, -0.16), B = at(p, SIDE * s, LOW), C = at(q, SIDE * s, LOW), D = at(q, HALF * s, -0.16); if (s > 0) gb.quad(A, B, C, D, L.GRAVEL, BALLAST, [0, v0, 0.42, v1]); else gb.quad(B, A, D, C, L.GRAVEL, BALLAST, [0, v0, 0.42, v1]); }
    }
    if (hid) this._pier(gb, t, i, W);
  }
  /** A szakasz felosztása: hol fut az úttestben (átjáró) és hol a saját ágyazatán. */
  _cuts(t, i, pt, len, W) {
    const near = !((t.F[i] | t.F[i + 1]) & HID) && [0, 0.5, 1].some((f) => { const p = pt(f); return this.net.nearest(p.x, p.z, 18, p.y); }), n = near ? Math.max(2, Math.ceil(len / 0.9)) : 1, P = []; if (!near) return [{ ...pt(0), on: 0 }, pt(1)];
    const on = (p) => { const g = W.ground(p.x, p.z, p.y, {}); if (g.type !== 'road' && g.type !== 'walk') return null; return Math.abs(g.y - p.y) < 0.75 ? g : null; }; let last = null;
    for (let k = 0; k <= n; k++) { const p = pt(k / n), g = on(p); if (g) { p.y = g.y; p.on = g.type === 'walk' ? 2 : 1; for (const s of [-1.1, 1.1]) { const w = W.ground(p.x - p.v * s, p.z + p.u * s, p.y, {}); if ((w.type === 'road' || w.type === 'walk') && w.y > p.y && w.y - p.y < 0.2) p.y = w.y; } } else p.on = 0; if (k === n || !last || p.on || last.on) P.push(p); else if (k < n && on(pt((k + 1) / n))) P.push(p); last = p; }
    for (let k = 0; k < P.length - 1; k++) if (P[k].on && !P[k + 1].on) P[k + 1].y = lerp(P[k + 1].y, P[k].y, 0.8); else if (!P[k].on && P[k + 1].on) { P[k].y = lerp(P[k].y, P[k + 1].y, 0.8); } return P;
  }
  _pier(gb, t, i, W) {
    const x = t.X[i], z = t.Z[i], y = t.Y[i], u = t.TX[i], v = t.TZ[i], a = !(t.F[Math.max(0, i - 1)] & HID) || !(t.F[i] & HID), g = W.geo.groundAt(x, z); if (y - g < 1.4 && W.geo.shoreAt(x, z) > 0) return; if (!a && i % (W.geo.shoreAt(x, z) < 0 ? 5 : 2)) return; if (this.net.under({}, x, z, y, 2.6) || (this.net.tram && this.net.tram.nearest(x, z, 3))) return; const o = this.near2(t, x, z, y); if (o) return; gb.box(x, Math.min(g, -4 + g) - 1, z, 0.75, 2.2, y - 1.22, u, v, L.STONE, PIER);
  }
  /** Fut-e másik vágány a híd alatt? */
  near2(t, x, z, y) { return this.hash.query(x - 4, z - 4, x + 4, z + 4, ({ t: o, i }) => (o !== t && o.Y[i] < y - 3 && Math.hypot(o.X[i] - x, o.Z[i] - z) < 9 ? true : undefined)); }

  /** Közeli részletek: kiálló sínszálak, sínkapcsolatok, munkavezeték. */
  fine(gb, t, i) {
    const P = t.Q && t.Q[i]; if (!P) return; const at = (p, l, h) => [p.x - p.v * l, p.y + h, p.z + p.u * l], top = t.k === FAJ.REGI ? RUST : TOP;
    for (let k = 0; k < P.length - 1; k++) { const p = P[k], q = P[k + 1]; if (p.on) continue; for (const g of [-G, G]) { gb.quad(at(p, g - 0.036, 0), at(p, g + 0.036, 0), at(q, g + 0.036, 0), at(q, g - 0.036, 0), L.PLAIN, top, null, 0, UP); for (const s of [1, -1]) { const A = at(p, g + 0.036 * s, 0), B = at(p, g + 0.07 * s, -0.17), C = at(q, g + 0.07 * s, -0.17), D = at(q, g + 0.036 * s, 0); if (s > 0) gb.quad(A, B, C, D, L.PLAIN, RUST); else gb.quad(B, A, D, C, L.PLAIN, RUST); } } }
    if (!this.live(t)) return; const p = P[0], q = P[P.length - 1]; const h = [p, q].map((v) => { const T = Math.min(6.6, this.roof(v.x, v.z, v.y) - v.y - 2.05); return [Math.min(5.55, T - 0.1), T]; }); for (const j of [0, 1]) gb.beam(at(p, 0, h[0][j]), at(q, 0, h[1][j]), 0.014, WIRE); gb.beam(at(p, 0, h[0][0]), at(p, 0, h[0][1]), 0.008, WIRE);
  }
  /** A pont fölött átvezető legalacsonyabb út magassága (felüljáró alatt a vezeték lejjebb fut). */
  roof(x, z, y, m = 1.5) { let r = Infinity; this.net.hash.query(x - m, z - m, x + m, z + m, ({ e, i }) => { if (e.flag[i] === 2) return; const ax = e.X[i], az = e.Z[i], u = e.X[i + 1] - ax, v = e.Z[i + 1] - az, k = clamp(((x - ax) * u + (z - az) * v) / (u * u + v * v || 1), 0, 1), h = lerp(e.Y[i], e.Y[i + 1], k); if (h > y + 4 && h < r && Math.hypot(x - ax - u * k, z - az - v * k) < e.spec.half + Math.max(e.spec.walk, e.spec.wl) + m) r = h; }); return r; }
  /** Villamosított-e a vágány: a HÉV mindig, a MÁV a személyforgalmi vonalakon. */
  live(t) { return t.k === FAJ.HEV || (t.k === FAJ.MAV && t.main); }

  /** Felsővezeték-oszlopok ott, ahol a felmérésben egy sincs a közelben. mast(x, z): van-e felmért oszlop. */
  masts(gb, t, i, W, mast) {
    if (!this.live(t) || Math.floor(t.S[i] / 55) === Math.floor((t.S[i] - (i ? t.S[i] - t.S[i - 1] : 99)) / 55)) return; const x = t.X[i], z = t.Z[i], y = t.Y[i], u = t.TX[i], v = t.TZ[i]; if (mast(x, z)) return;
    for (const s of [3.2, -3.2]) { const px = x - v * s, pz = z + u * s, o = this.near(px, pz, 2.3, y); if (o || this.roof(px, pz, y, 3) < y + 12) continue; const g = W.ground(px, pz, y, {}); if (g.type !== 'ground' || Math.abs(g.y - y) > 4 || this.net.onRoad(px, pz, g.y, 0.4) || this.platAt(px, pz, y) !== null) continue; const b = y - 1.4, H = y + 7.1, at = (l, h) => [x - v * l, y + h, z + u * l]; gb.beam([px, Math.min(b, g.y - 0.4), pz], [px, H, pz], 0.12, POLE); gb.beam([px, y + 6.75, pz], at(0, 6.6), 0.04, POLE); gb.beam([px, y + 5.65, pz], at(0, 5.62), 0.035, POLE); gb.beam([px, y + 5.65, pz], at(s * 0.25, 6.64), 0.025, POLE); W.barrier(px, pz, 0.13, 0.13, 1, 0, y - 0.6, 'pole'); return; }
  }

  /** Peron: emelt, térköves sáv sárga biztonsági vonallal. */
  plat(gb, p) {
    const V = p.R.map((r) => r.map((a) => new THREE.Vector2(a[0], a[1]))), A = p.R.flat(), H = p.H.flat(), y = (i) => H[i] + p.up; for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V[0], V.slice(1))) { const q = [a, b, c].map((i) => [A[i][0], y(i), A[i][1]]), up = (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) > 0, T = up ? q : [q[0], q[2], q[1]]; const n = gb.count; for (const v of T) gb.vert(v[0], v[1], v[2], 0, 1, 0, v[0] * 0.25, v[2] * 0.25, L.PAVER, 0, SLAB); gb.i.push(n, n + 1, n + 2); }
    p.R.forEach((r, j) => { const ar = area(r) * (j ? -1 : 1); r.forEach((a, i) => { const k = (i + 1) % r.length, b = r[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) return; const ha = p.H[j][i] + p.up, hb = p.H[j][k] + p.up, f = ar > 0 ? 1 : -1, nx = (-(b[1] - a[1]) / l) * f, nz = ((b[0] - a[0]) / l) * f, Q = [[a[0], ha - 1.9, a[1]], [b[0], hb - 1.9, b[1]], [b[0], hb, b[1]], [a[0], ha, a[1]]]; if (f > 0) gb.quad(Q[1], Q[0], Q[3], Q[2], L.CONCRETE, SLAB, [0, 0, l / 3, 0.6]); else gb.quad(...Q, L.CONCRETE, SLAB, [0, 0, l / 3, 0.6]); if (l < 6) return; const s = (q, h, d) => [q[0] + nx * d, h + 0.012, q[1] + nz * d]; const e = [s(a, ha, 0.75), s(b, hb, 0.75), s(b, hb, 0.88), s(a, ha, 0.88)]; gb.quad(...e, L.PLAIN, YELLOW, null, 0, UP); gb.quad(e[1], e[0], e[3], e[2], L.PLAIN, YELLOW, null, 0, UP); }); });
  }
}
const area = (r) => { let s = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; }); return s / 2; };
const inside = (R, x, z) => { let c = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
