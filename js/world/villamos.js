// Villamosvágányok Budapesten: minden vágány a valódi helyén. Az úttesten csak sínszál, azon kívül saját pályatest; a járatok ezeken járnak.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { clamp, SpatialHash } from '../core/utils.js';
import { BpData, words } from './bpadat.js';

const BED = 0.2, HB = 1.55, RAILS = [-0.72, 0.72], CONC = rgb(0xb3aea4), SIDE = rgb(0x8f897e), GROOVE = rgb(0x2c2b2b), STEEL = rgb(0xc4c7cc), DARK = rgb(0x0c0d0e), UP = [0, 1, 0];

export class TramTracks {
  constructor(net) {
    this.net = net; const { meta, P } = BpData.tram, i32 = (b) => new Int32Array(b.buffer), N = words(P.n), x0 = i32(P.x0), z0 = i32(P.z0), y0 = i32(P.y0), dx = words(P.x), dz = words(P.z), dy = words(P.y); let q = 0, o = 0;
    this.hash = new SpatialHash(40); this.list = []; this.meta = meta;
    for (let k = 0; k < meta.db; k++) {
      const n = N[k], t = { id: k, n: n - 1, X: new Float32Array(n), Z: new Float32Array(n), Y: new Float32Array(n), TX: new Float32Array(n), TZ: new Float32Array(n), F: P.f.subarray(o, o + n) }; o += n; let x = x0[k], z = z0[k], y = y0[k], a = 0, b = 0; t.X[0] = x / 20; t.Z[0] = z / 20; t.Y[0] = y / 100;
      for (let i = 1; i < n; i++, q++) { a += dx[q]; b += dz[q]; x += a; z += b; y += dy[q]; t.X[i] = x / 20; t.Z[i] = z / 20; t.Y[i] = y / 100; }
      for (let i = 0; i < n; i++) { const c = Math.max(0, i - 1), d = Math.min(n - 1, i + 1), u = t.X[d] - t.X[c], v = t.Z[d] - t.Z[c], l = Math.hypot(u, v) || 1; t.TX[i] = u / l; t.TZ[i] = v / l; }
      for (let i = 0; i < n - 1; i++) this.hash.insert({ t, i }, Math.min(t.X[i], t.X[i + 1]) - 2, Math.min(t.Z[i], t.Z[i + 1]) - 2, Math.max(t.X[i], t.X[i + 1]) + 2, Math.max(t.Z[i], t.Z[i + 1]) + 2); this.list.push(t);
    }
  }
  /** A legközelebbi vágány a ponttól r távolságon belül: { d, y, t, i }. */
  nearest(x, z, r = 2, y = null) {
    let best = null, bd = r; this.hash.query(x - r, z - r, x + r, z + r, ({ t, i }) => { const ax = t.X[i], az = t.Z[i], u = t.X[i + 1] - ax, v = t.Z[i + 1] - az, k = clamp(((x - ax) * u + (z - az) * v) / (u * u + v * v || 1), 0, 1), d = Math.hypot(x - ax - u * k, z - az - v * k), h = t.Y[i] + (t.Y[i + 1] - t.Y[i]) * k; if (d < bd && (y === null || Math.abs(h - y) < 2.5)) { bd = d; best = { d, y: h, t, i, k }; } }); return best;
  }
  isClear(x, z, margin = 0) { return !this.nearest(x, z, HB + margin + 0.05); }
  /** A pályatest teteje a pontnál, vagy null (az úttesten az út felszíne számít). */
  top(x, z, y) { const q = this.nearest(x, z, HB, y); return q ? q.y + BED : null; }
  /** Terepsávok ott, ahol a pálya nem út mellett fut. */
  strips() { const S = []; for (const t of this.list) for (let i = 0; i < t.n; i++) if (!(t.F[i] & 12) && !(t.F[i + 1] & 12) && !(t.F[i] & 1 && t.F[i + 1] & 1)) S.push({ ax: t.X[i], az: t.Z[i], ay: t.Y[i] + 0.1, bx: t.X[i + 1], bz: t.Z[i + 1], by: t.Y[i + 1] + 0.1, flat: 4.5, core: 2.2 }); return S; }
  /** Egy vágánydarab kirajzolása. */
  emit(gb, t, i) {
    const cover = (t.F[i] & 8) + (t.F[i + 1] & 8); if (cover === 16) return; if (cover) this._portal(gb, t, i);
    const o0 = this._on(t.X[i], t.Z[i], t.Y[i]) !== null, o1 = this._on(t.X[i + 1], t.Z[i + 1], t.Y[i + 1]) !== null, M = o0 === o1 ? 2 : 6, P = []; // az úttest szélénél sűrűbb osztás
    for (let k = 0; k <= M; k++) { const f = k / M, x = t.X[i] + (t.X[i + 1] - t.X[i]) * f, z = t.Z[i] + (t.Z[i + 1] - t.Z[i]) * f, y = t.Y[i] + (t.Y[i + 1] - t.Y[i]) * f; let u = t.TX[i] + (t.TX[i + 1] - t.TX[i]) * f, v = t.TZ[i] + (t.TZ[i + 1] - t.TZ[i]) * f; const l = Math.hypot(u, v) || 1; u /= l; v /= l; const c = this._on(x, z, y); const side = (g) => { for (const w of [HB, 1.25]) if (this._on(x - v * w * g, z + u * w * g, y) === null) return w * g; return 0.95 * g; };
      P.push({ x, z, y: c === null ? y + BED : c, on: c !== null, u, v, a: c === null ? side(-1) : -HB, b: c === null ? side(1) : HB }); }
    const at = (p, l, h) => [p.x - p.v * l, p.y + h, p.z + p.u * l];
    for (let k = 0; k < M; k++) {
      const p = P[k], q = P[k + 1], bed = !(p.on && q.on), h = 0.022;
      if (bed) {
        const deck = (t.F[i] & 4) !== 0, lo = deck ? -1.2 : -0.75;
        gb.quad(at(p, p.a, 0), at(p, p.b, 0), at(q, q.b, 0), at(q, q.a, 0), L.PAVER, CONC, [0, 0, 1.5, 1.2], 0, UP);
        for (const s of [1, -1]) { const e = s > 0 ? 'b' : 'a', a = at(p, p[e], 0), b = at(p, p[e], lo), c = at(q, q[e], lo), d = at(q, q[e], 0); if (s > 0) gb.quad(a, b, c, d, L.CONCRETE, SIDE, [0, 0, 0.3, 0.8]); else gb.quad(b, a, d, c, L.CONCRETE, SIDE, [0, 0, 0.3, 0.8]); }
        if (deck) gb.quad(at(p, p.b, lo), at(p, p.a, lo), at(q, q.a, lo), at(q, q.b, lo), L.CONCRETE, SIDE, [0, 0, 1, 1]);
      }
      for (const o of RAILS) for (const [w, d, col] of [[0.1, h, GROOVE], [0.045, h + 0.01, STEEL]]) gb.quad(at(p, o - w, d), at(p, o + w, d), at(q, o + w, d), at(q, o - w, d), L.PLAIN, col, null, 0, UP);
    }
  }
  /** A felszín alatti vágány szája: homlokfal, mögötte sötét nyílás. */
  _portal(gb, t, i) {
    const j = t.F[i] & 8 ? i : i + 1, d = j === i ? 1 : -1, x = t.X[j], z = t.Z[j], y = t.Y[j], u = t.TX[j] * d, v = t.TZ[j] * d, g = 5.6, A = (l, h, f = 0) => [x - v * l + u * f, y + h, z + u * l + v * f], W = 2.05, face = (a, b, c, e, col, layer = L.CONCRETE) => gb.quad(A(...a), A(...b), A(...c), A(...e), layer, col, [0, 0, 1, 1]);
    // d irányban van a szabad ég: a homlokfal arra néz
    face([6, -1], [W, -1], [W, g], [6, g], CONC); face([-W, -1], [-6, -1], [-6, g], [-W, g], CONC); face([W, 3.9], [-W, 3.9], [-W, g], [W, g], CONC); face([W, -1, -0.6], [-W, -1, -0.6], [-W, 3.9, -0.6], [W, 3.9, -0.6], DARK, L.PLAIN);
    const c = A(0, g); gb.box(c[0], y + g, c[2], 0.35, 6.2, y + g + 0.9, u, v, L.CONCRETE, CONC, { bottom: true });
  }
  /** Úttest vagy csomóponti aszfalt magassága a pontnál. */
  _on(x, z, y) { const c = this.net.carriage(x, z, y, 0.1); if (c) return c.y; let r = null; this.net.hash.query(x - 1, z - 1, x + 1, z + 1, ({ e }) => { for (const n of [e.a, e.b]) if (Math.hypot(n.x - x, n.z - z) < n.maxHalf + 1.5 && Math.abs(n.y - y) < 1.6) { r = this.net.nodeHeight(n, x, z); return true; } }); return r; }

  /** A járatok útja: pontok, jelzők és megállók. */
  lines(signals) {
    const stops = new SpatialHash(40); for (const p of this.meta.megallo) stops.insert(p, p[0], p[1], p[0], p[1]);
    return this.meta.jarat.map((l) => { const [there, back] = l.ut.map((u) => this._pts(u)); return { no: l.no, count: l.count, there: this._path(this._turn(there, back), stops), back: this._path(this._turn(back, there), stops) }; }).map((l) => { for (const p of [l.there, l.back]) this._gates(p, signals); return l; });
  }
  _pts(u) { const Q = []; for (const [k, s] of u) { const t = this.list[k]; for (let j = 0; j <= t.n; j++) { const i = s === 1 ? j : t.n - j, l = Q[Q.length - 1]; if (l && Math.hypot(l.x - t.X[i], l.z - t.Z[i]) < 0.4) continue; Q.push({ x: t.X[i], y: t.Y[i] + (t.F[i] & 1 ? 0 : BED), z: t.Z[i] }); } } return Q; }
  /** Végállomás: a kocsi a másik irány végvágányáról indul vissza, és váltón megy át a saját vágányára. */
  _turn(P, from) {
    const T = from.slice(-28).reverse(), H = []; let d = 0; for (let i = 0; i < T.length; i++) { if (i) d += Math.hypot(T[i].x - T[i - 1].x, T[i].z - T[i - 1].z); let b = null, bd = 9; for (let j = 0; j < Math.min(60, P.length); j++) { const q = Math.hypot(P[j].x - T[i].x, P[j].z - T[i].z); if (q < bd) { bd = q; b = j; } } if (b === null) { if (d > 60) break; H.push(T[i]); continue; } const k = clamp((d - 48) / 45, 0, 1), f = k * k * (3 - 2 * k); H.push({ x: T[i].x + (P[b].x - T[i].x) * f, y: T[i].y + (P[b].y - T[i].y) * f, z: T[i].z + (P[b].z - T[i].z) * f }); if (f >= 1) return H.concat(P.slice(b + 1)); } return P;
  }
  _path(P, stops) {
    let d = 0; const pts = [], gates = []; for (const p of P) { const l = pts[pts.length - 1]; if (l) { const q = Math.hypot(p.x - l.x, p.z - l.z); if (q < 0.4) continue; d += q; } pts.push({ ...p, d }); }
    let last = -200; for (const p of pts) if (p.d > last + 190 && p.d > 60 && p.d < d - 30) { let hit = false; stops.query(p.x - 6, p.z - 6, p.x + 6, p.z + 6, (s) => { if (Math.hypot(s[0] - p.x, s[1] - p.z) < 6) return (hit = true); }); if (hit) { gates.push({ d: Math.min(d - 2, p.d + 14), stop: true }); last = p.d; } }
    return { pts, len: d, gates };
  }
  /** Jelzők: ahol a vágány lámpás kereszteződésen megy át, a vele egy irányba haladó kar lámpája érvényes. */
  _gates(p, signals) {
    if (!this._sig) { this._sig = new SpatialHash(60); for (const n of signals.nodes) this._sig.insert(n, n.x, n.z, n.x, n.z); } const used = new Map(), P = p.pts;
    for (let i = 2; i < P.length - 1; i++) this._sig.query(P[i].x - 24, P[i].z - 24, P[i].x + 24, P[i].z + 24, (n) => {
      if (Math.hypot(n.x - P[i].x, n.z - P[i].z) > n.maxHalf + 9 || (used.get(n.signal) ?? -1e9) > P[i].d - 90) return; let l = P[i].x - P[i - 2].x, m = P[i].z - P[i - 2].z; const h = Math.hypot(l, m) || 1; l /= h; m /= h; let arm = null, b = 0.5; for (const q of signals.nodes) if (q.signal === n.signal) for (const a of q.arms) if (a.group >= 0) { const c = Math.abs(a.dx * l + a.dz * m); if (c > b) { b = c; arm = a; } }
      used.set(n.signal, P[i].d); if (arm) p.gates.push({ d: Math.max(1, P[i].d - 5), node: n, arm });
    });
    p.gates.sort((a, b) => a.d - b.d); return p;
  }
}
