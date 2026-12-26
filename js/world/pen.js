// Épületrajzoló: a ház saját tengelyein dolgozik.
// u: az utcáról nézve jobbra, f: az utca felé, y: felfelé (a padlószinthez képest). Minden méret méterben.
import { L, W } from './textures.js';
import { rgb } from './geobuilder.js';

const WHITE = [1, 1, 1];
const cellUV = (k) => { const e = 0.004, c = (k % 4) / 4, r = 1 - (Math.floor(k / 4) + 1) / 4; return [c + e, r + e, c + 0.25 - e, r + 0.25 - e]; };
/** n nyílás egyenletesen elosztva a [c0, c1] szakaszon. */
export const row = (c0, c1, n, w, y, h, k, o = {}) => Array.from({ length: n }, (_, i) => ({ c: c0 + ((c1 - c0) * (i + 0.5)) / n, w, y, h, k, ...o }));

export class Pen {
  /** g: GeoB (null: nem rajzol); (x, z, y): az épület közepe és padlószintje; (fx, fz): az utca iránya. */
  constructor(g, x, z, y, fx, fz, seed = 0) { this.g = g; this.x = x; this.z = z; this.y = y; this.fx = fx; this.fz = fz; this.ux = fz; this.uz = -fx; this.seed = seed; }
  to(g) { return new Pen(g, this.x, this.z, this.y, this.fx, this.fz, this.seed); }
  P(u, f, y) { return [this.x + this.ux * u + this.fx * f, this.y + y, this.z + this.uz * u + this.fz * f]; }

  /** Tengelypárhuzamos doboz; a textúra méterarányos. o: { bottom, noTop, noBack, top, topCol, seed } */
  box(u0, u1, f0, f1, y0, y1, layer = L.PLASTER, col = WHITE, o = {}) {
    const g = this.g; if (!g) return; const P = (u, f, y) => this.P(u, f, y), w = u1 - u0, d = f1 - f0, h = y1 - y0, s = o.seed || 0, k = 0.25, v0 = y0 * k, v1 = y1 * k;
    void h; g.quad(P(u0, f1, y0), P(u1, f1, y0), P(u1, f1, y1), P(u0, f1, y1), layer, col, [u0 * k, v0, u1 * k, v1], s);
    if (!o.noBack) g.quad(P(u1, f0, y0), P(u0, f0, y0), P(u0, f0, y1), P(u1, f0, y1), layer, col, [0, v0, w * k, v1], s);
    g.quad(P(u1, f1, y0), P(u1, f0, y0), P(u1, f0, y1), P(u1, f1, y1), layer, col, [0, v0, d * k, v1], s); g.quad(P(u0, f0, y0), P(u0, f1, y0), P(u0, f1, y1), P(u0, f0, y1), layer, col, [0, v0, d * k, v1], s);
    if (!o.noTop) g.quad(P(u0, f1, y1), P(u1, f1, y1), P(u1, f0, y1), P(u0, f0, y1), o.top ?? layer, o.topCol || col, [0, 0, w * k, d * k], s);
    if (o.bottom) g.quad(P(u0, f0, y0), P(u1, f0, y0), P(u1, f1, y0), P(u0, f1, y0), layer, col, [0, 0, w * k, d * k], s);
  }
  cyl(u, f, y0, y1, r0, r1 = r0, seg = 10, layer = L.PLASTER, col = WHITE, o = {}) { if (this.g) { const p = this.P(u, f, 0); this.g.cyl(p[0], p[1] + y0, p[2], r0, r1, p[1] + y1, seg, layer, col, o); } }
  beam(a, b, r, col = WHITE, layer = L.PLAIN) { if (this.g) this.g.beam(this.P(...a), this.P(...b), r, col, layer); }

  /**
   * Fal A-ból B-be (kívülről nézve balról jobbra) nyílásokkal.
   * ops: [{ t: a nyílás közepe A-tól, w, y, h, k: nyílászáró, dep: bélés mélysége, arch: 'round' | 'gothic' | 'circle' }]
   */
  wall(A, B, y0, y1, layer, col, ops = [], o = {}) {
    const g = this.g; if (!g) return; const du = B[0] - A[0], df = B[1] - A[1], len = Math.hypot(du, df), du1 = du / len, df1 = df / len, nu = -df1, nf = du1, k = 0.25;
    const P = (t, y, d = 0) => this.P(A[0] + du1 * t - nu * d, A[1] + df1 * t - nf * d, y), Q = (t0, t1, a, b, d = 0) => { if (t1 - t0 > 0.004 && b - a > 0.004) g.quad(P(t0, a, d), P(t1, a, d), P(t1, b, d), P(t0, b, d), layer, col, [t0 * k, a * k, t1 * k, b * k]); };
    if (!ops.length) return Q(0, len, y0, y1); const back = o.back ?? 0.45; if (len > 1.2 && !o.flat) Q(0.4, len - 0.4, y0, y1, back); // a mögöttes lap eltakarja a hajszálréseket
    // az egymás fölötti nyílások egy oszlopba kerülnek (ajtó, felette ablak)
    const cols = []; for (const q of [...ops].sort((a, b) => a.t - b.t)) {
      const w = { q, t0: Math.max(0, q.t - q.w / 2), t1: Math.min(len, q.t + q.w / 2), a: Math.max(y0, q.y), b: Math.min(y1, q.y + q.h) }, last = cols[cols.length - 1]; if (w.t1 - w.t0 < 0.2 || w.b - w.a < 0.2) continue;
      if (last && w.t0 < last.t1 - 0.001) { if (last.w.some((v) => w.a < v.b && w.b > v.a)) continue; last.w.push(w); last.t0 = Math.min(last.t0, w.t0); last.t1 = Math.max(last.t1, w.t1); } else cols.push({ t0: w.t0, t1: w.t1, w: [w] });
    }
    let c = 0; for (const s of cols) {
      Q(c, s.t0, y0, y1); c = s.t1; let y = y0; for (const { q, t0, t1, a, b } of s.w.sort((m, n) => m.a - n.a)) { Q(s.t0, s.t1, y, a); Q(s.t0, t0, a, b); Q(t1, s.t1, a, b); y = b; this._opening(P, q, t0, t1, a, b, layer, col, A, o.flat); } Q(s.t0, s.t1, y, y1);
    }
    Q(c, len, y0, y1);
  }
  /** Egy nyílás: a mélyen ülő üveg vagy ajtó és a káva. */
  _opening(P, q, t0, t1, a, b, layer, col, A, flat) {
    const g = this.g, k = 0.25, dep = flat ? 0 : q.dep ?? 0.13, seed = q.seed ?? this.seed + q.t * 1.7 + q.y * 3.1 + A[0] * 0.37 + A[1]; g.quad(P(t0, a, dep), P(t1, a, dep), P(t1, b, dep), P(t0, b, dep), q.lay ?? L.WIN, q.col || WHITE, q.lay ? [t0 * k, a * k, t1 * k, b * k] : cellUV(q.k), (((seed % 40) + 40) % 40) + 1); if (flat) return;
    const rc = q.reveal || col, R = (p0, p1, p2, p3) => g.quad(p0, p1, p2, p3, L.PLASTER, rc, [0, 0, dep * k, 0.4]);
    R(P(t0, a, 0), P(t0, a, dep), P(t0, b, dep), P(t0, b, 0)); R(P(t1, a, dep), P(t1, a, 0), P(t1, b, 0), P(t1, b, dep)); R(P(t0, b, dep), P(t1, b, dep), P(t1, b, 0), P(t0, b, 0)); R(P(t0, a, 0), P(t1, a, 0), P(t1, a, dep), P(t0, a, dep));
    if (q.arch) this._arch(P, t0, t1, a, b, q.arch, layer, col);
  }
  /** Az íves nyílás sarkait kitöltő falrészek. */
  _arch(P, t0, t1, a, b, kind, layer, col) {
    const g = this.g, m = (t0 + t1) / 2, r = (t1 - t0) / 2, rise = kind === 'circle' ? (b - a) / 2 : kind === 'gothic' ? r * 1.55 : r, N = 7, k = 0.25, T = (p, q, s) => g.poly([p, q, s].map((v) => P(v[0], v[1], 0)), [p, q, s].map((v) => [v[0] * k, v[1] * k]), layer, col);
    const arc = (i) => { const f = i / N; if (kind === 'gothic') { const an = f * 1.0, R2 = r * 2; const x = R2 * (1 - Math.cos(an * 1.0472)), y = (Math.sin(an * 1.0472) / 0.866) * rise; return [Math.min(r, x), y]; } const an = (f * Math.PI) / 2; return [r * (1 - Math.cos(an)), rise * Math.sin(an)]; };
    for (let i = 0; i < N; i++) { const p = arc(i), q = arc(i + 1); T([t0, b], [t0 + p[0], b - rise + p[1]], [t0 + q[0], b - rise + q[1]]); T([t1, b], [t1 - q[0], b - rise + q[1]], [t1 - p[0], b - rise + p[1]]); if (kind === 'circle') { T([t0, a], [t0 + q[0], a + rise - q[1]], [t0 + p[0], a + rise - p[1]]); T([t1, a], [t1 - p[0], a + rise - p[1]], [t1 - q[0], a + rise - q[1]]); } }
    void m;
  }
  /** Falhoz tapadó léc, keret: t0..t1 a fal mentén, d0..d1 a falsíktól kifelé. */
  trim(A, B, t0, t1, y0, y1, d0, d1, layer = L.PLASTER, col = WHITE) {
    const g = this.g; if (!g) return; const du = B[0] - A[0], df = B[1] - A[1], len = Math.hypot(du, df), a = du / len, b = df / len, nu = -b, nf = a, k = 0.25, P = (t, y, d) => this.P(A[0] + a * t + nu * d, A[1] + b * t + nf * d, y), w = (t1 - t0) * k, v0 = y0 * k, v1 = y1 * k;
    g.quad(P(t0, y0, d1), P(t1, y0, d1), P(t1, y1, d1), P(t0, y1, d1), layer, col, [t0 * k, v0, t1 * k, v1]); g.quad(P(t1, y0, d1), P(t1, y0, d0), P(t1, y1, d0), P(t1, y1, d1), layer, col, [0, v0, 0.03, v1]); g.quad(P(t0, y0, d0), P(t0, y0, d1), P(t0, y1, d1), P(t0, y1, d0), layer, col, [0, v0, 0.03, v1]);
    g.quad(P(t0, y1, d1), P(t1, y1, d1), P(t1, y1, d0), P(t0, y1, d0), layer, col, [0, 0, w, 0.03]); g.quad(P(t0, y0, d0), P(t1, y0, d0), P(t1, y0, d1), P(t0, y0, d1), layer, col, [0, 0, w, 0.03]);
  }

  /** A tető helyi rendszere: a a gerinc mentén, b keresztben. */
  _roof(u0, u1, f0, f1, axis) { const cu = (u0 + u1) / 2, cf = (f0 + f1) / 2, al = axis === 'u'; return { A: (al ? u1 - u0 : f1 - f0) / 2, B: (al ? f1 - f0 : u1 - u0) / 2, m: (a, b, y) => (al ? this.P(cu + a, cf + b, y) : this.P(cu + b, cf - a, y)), l: (a, b, y) => (al ? [cu + a, cf + b, y] : [cu + b, cf - a, y]) }; }
  /** Kontytető ereszdeszkával. o: { axis, over, inset, layer, col, fascia } */
  hip(u0, u1, f0, f1, y, h, o = {}) {
    const g = this.g; if (!g) return null; const axis = o.axis || (u1 - u0 >= f1 - f0 ? 'u' : 'f'), { A, B, m, l } = this._roof(u0, u1, f0, f1, axis), ov = o.over ?? 0.55, sl = h / B, ye = y - ov * sl, a = A + ov, b = B + ov, r = Math.max(0, A - (o.inset ?? B)), H = y + h, lay = o.layer ?? L.TILE, col = o.col || WHITE, fc = o.fascia || rgb(0x5b3b28), S = Math.hypot(b, H - ye), S2 = Math.hypot(a - r, H - ye), k = 0.25;
    g.poly([m(-a, b, ye), m(a, b, ye), m(r, 0, H), m(-r, 0, H)], [[-a * k, 0], [a * k, 0], [r * k, S * k], [-r * k, S * k]], lay, col); g.poly([m(a, -b, ye), m(-a, -b, ye), m(-r, 0, H), m(r, 0, H)], [[-a * k, 0], [a * k, 0], [r * k, S * k], [-r * k, S * k]], lay, col);
    g.poly([m(a, b, ye), m(a, -b, ye), m(r, 0, H)], [[-b * k, 0], [b * k, 0], [0, S2 * k]], lay, col); g.poly([m(-a, -b, ye), m(-a, b, ye), m(-r, 0, H)], [[-b * k, 0], [b * k, 0], [0, S2 * k]], lay, col);
    const c = [[-a, b], [a, b], [a, -b], [-a, -b]], t = 0.17; for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; g.quad(m(p[0], p[1], ye - t), m(q[0], q[1], ye - t), m(q[0], q[1], ye), m(p[0], p[1], ye), L.PLAIN, fc); }
    g.quad(m(-a, -b, ye - t), m(a, -b, ye - t), m(a, b, ye - t), m(-a, b, ye - t), L.WOOD, o.soffit || fc, [0, 0, a / 2, b / 2]); return { l, a, b, r, ye, H };
  }
  /** Nyeregtető oromfallal. rake: az oromzaton túlnyúló tető. */
  gable(u0, u1, f0, f1, y, h, o = {}) {
    const g = this.g; if (!g) return null; const axis = o.axis || 'u', { A, B, m, l } = this._roof(u0, u1, f0, f1, axis), ov = o.over ?? 0.55, sl = h / B, ye = y - ov * sl, a = A + (o.rake ?? 0.45), b = B + ov, H = y + h, lay = o.layer ?? L.TILE, col = o.col || WHITE, fc = o.fascia || rgb(0x5b3b28), S = Math.hypot(b, H - ye), k = 0.25, t = 0.17;
    for (const s of [1, -1]) {
      g.poly([m(-a * s, b * s, ye), m(a * s, b * s, ye), m(a * s, 0, H), m(-a * s, 0, H)], [[-a * k, 0], [a * k, 0], [a * k, S * k], [-a * k, S * k]], lay, col); g.poly([m(a * s, b * s, ye - t), m(-a * s, b * s, ye - t), m(-a * s, 0, H - t), m(a * s, 0, H - t)], [[0, 0], [a / 2, 0], [a / 2, S * k], [0, S * k]], L.WOOD, o.soffit || fc);
      g.quad(m(-a * s, b * s, ye - t), m(a * s, b * s, ye - t), m(a * s, b * s, ye), m(-a * s, b * s, ye), L.PLAIN, fc);
      for (const q of [1, -1]) { const p = [m(a * s, b * q, ye - t), m(a * s, 0, H - t), m(a * s, 0, H), m(a * s, b * q, ye)]; if (q * s > 0) g.quad(p[0], p[1], p[2], p[3], L.PLAIN, fc); else g.quad(p[1], p[0], p[3], p[2], L.PLAIN, fc); }
      g.poly([m(A * s, B * s, y), m(A * s, -B * s, y), m(A * s, 0, H)], [[-B * k, y * k], [B * k, y * k], [0, H * k]], o.wall ?? L.PLASTER, o.wallCol || WHITE);
    }
    return { l, a, b, r: a, ye, H };
  }
  /** Lépcső: f0-tól az utca felé, a felső szinttől a talajig. */
  stairs(u0, u1, f0, top, bottom, layer = L.CONCRETE, col = WHITE, tread = 0.31) {
    const n = Math.min(16, Math.max(0, Math.ceil((top - bottom) / 0.18))); for (let i = 1; i < n; i++) { const y = top - ((top - bottom) * i) / n; this.box(u0, u1, f0 + (i - 1) * tread, f0 + i * tread, bottom - 0.5, y, layer, col, { noBack: true }); } return Math.max(0, n - 1) * tread;
  }
}

/** Nyílások díszei: keret, párkány, zsalu, redőnytok (csak közelről látszanak). */
export function dress(p, A, B, ops, o = {}) {
  if (!p.g) return; for (const q of ops) {
    const t0 = q.t - q.w / 2, t1 = q.t + q.w / 2, a = q.y, b = q.y + q.h, door = q.door || a < 0.12; if (q.bare) continue;
    if (o.frame) { const c = o.frame, w = o.fw ?? 0.13, d = 0.045; p.trim(A, B, t0 - w, t0, a - (door ? 0 : w), b + w, 0, d, L.PLASTER, c); p.trim(A, B, t1, t1 + w, a - (door ? 0 : w), b + w, 0, d, L.PLASTER, c); p.trim(A, B, t0 - w, t1 + w, b, b + w, 0, d + 0.012, L.PLASTER, c); }
    if (!door) p.trim(A, B, t0 - 0.09, t1 + 0.09, a - 0.07, a, 0, 0.11, L.CONCRETE, o.sill || rgb(0xe9e6df));
    if (o.box) p.trim(A, B, t0 - 0.05, t1 + 0.05, b - 0.02, b + 0.24, 0, 0.07, L.PLASTER, o.box);
    if (o.shutter && !door && q.w < 2.1) { const w = Math.min(0.62, q.w * 0.5); p.trim(A, B, t0 - w - 0.05, t0 - 0.05, a, b, 0, 0.055, L.LOUVER, o.shutter); p.trim(A, B, t1 + 0.05, t1 + w + 0.05, a, b, 0, 0.055, L.LOUVER, o.shutter); }
  }
}
/** Korlát két pont között. kind: 'bars' függőleges pálcák, 'rails' vízszintes acélsodronyok. */
export function railing(p, a, b, h, col, kind = 'bars') {
  if (!p.g) return; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t, y) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + y]; p.beam(at(0, h), at(1, h), 0.028, col);
  const n = Math.max(1, Math.round(l / 1.5)); for (let i = 0; i <= n; i++) p.beam(at(i / n, 0), at(i / n, h), 0.022, col); if (kind === 'rails') { for (let i = 1; i < 5; i++) p.beam(at(0, (h * i) / 5), at(1, (h * i) / 5), 0.009, col); return; }
  p.beam(at(0, 0.1), at(1, 0.1), 0.016, col); const m = Math.max(1, Math.round(l / 0.15)); for (let i = 1; i < m; i++) p.beam(at(i / m, 0.1), at(i / m, h), 0.009, col);
}
/** Ereszcsatorna, lefolyók, gerinccserepek a hip/gable visszaadott adatai alapján. */
export function roofTrim(p, R, base, gut, cap, gable = false) {
  if (!p.g || !R) return; const { l, a, b, r, ye, H } = R, w = 0.06; for (const s of [1, -1]) p.beam(l(-a, s * (b + w), ye - 0.03), l(a, s * (b + w), ye - 0.03), w, gut); if (!gable) for (const s of [1, -1]) p.beam(l(s * (a + w), -b, ye - 0.03), l(s * (a + w), b, ye - 0.03), w, gut);
  p.beam(l(-r, 0, H + 0.02), l(r, 0, H + 0.02), 0.085, cap); if (!gable) for (const s of [1, -1]) for (const q of [1, -1]) p.beam(l(s * r, 0, H + 0.02), l(s * a, q * b, ye + 0.05), 0.075, cap);
  for (const [s, q] of [[1, 1], [-1, 1]]) { const c = l(s * (a - 0.3), q * (b + w), ye), d = l(s * (a - (gable ? 0.5 : 0.62)), q * (b - 0.5), ye - 0.5); p.beam([c[0], c[1], ye - 0.05], [d[0], d[1], ye - 0.45], 0.045, gut); p.beam([d[0], d[1], ye - 0.42], [d[0], d[1], base], 0.045, gut); }
}
export { cellUV, W };
