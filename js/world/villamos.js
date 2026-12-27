// Villamosvágányok Budapesten: minden vágány a valódi helyén. Az úttesten csak sínszál, azon kívül saját pályatest; a járatok ezeken járnak.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { clamp, SpatialHash } from '../core/utils.js';
import { BpData, words } from './bpadat.js';
import { path } from './terulet.js';

const BED = 0.2, HB = 1.55, RAILS = [-0.72, 0.72], CONC = rgb(0xb3aea4), SIDE = rgb(0x8f897e), GROOVE = rgb(0x2c2b2b), STEEL = rgb(0xc4c7cc), DARK = rgb(0x0c0d0e), UP = [0, 1, 0];

/** A már kirajzolt útfelületek magassága a vágányok mentén: a sín pontosan az aszfalton fekszik. */
export class Drape {
  constructor(list) { this.cells = new Map(); for (const [t, i] of list) for (let k = 0, n = Math.ceil(Math.hypot(t.X[i + 1] - t.X[i], t.Z[i + 1] - t.Z[i])); k <= n; k++) { const x = Math.floor(t.X[i] + ((t.X[i + 1] - t.X[i]) * k) / n), z = Math.floor(t.Z[i] + ((t.Z[i + 1] - t.Z[i]) * k) / n); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = (x + a) * 65536 + z + b; if (!this.cells.has(q)) this.cells.set(q, null); } } this.x0 = this.z0 = 1e9; this.x1 = this.z1 = -1e9; for (const q of this.cells.keys()) { const z = ((q + 32768) & 65535) - 32768, x = Math.round((q - z) / 65536); if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (z < this.z0) this.z0 = z; if (z > this.z1) this.z1 = z; } }
  add(gb) {
    const P = gb.p, I = gb.i, C = this.cells; for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if (gb.n[a + 1] < 0.7) continue; const x0 = Math.floor(Math.min(P[a], P[b], P[c])), x1 = Math.floor(Math.max(P[a], P[b], P[c])), z0 = Math.floor(Math.min(P[a + 2], P[b + 2], P[c + 2])), z1 = Math.floor(Math.max(P[a + 2], P[b + 2], P[c + 2])); if (x1 < this.x0 || x0 > this.x1 || z1 < this.z0 || z0 > this.z1) continue;
      const den = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(den) < 1e-6) continue; let T = null; for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const q = x * 65536 + z, l = C.get(q); if (l === undefined) continue; T ||= [P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2], den]; l ? l.push(T) : C.set(q, [T]); }
    }
  }
  /** A legfelső útfelület a pontnál, a megadott magasság közelében. */
  at(x, z, y) { const l = this.cells.get(Math.floor(x) * 65536 + Math.floor(z)); let r = null; if (l) for (const T of l) { const u = ((T[5] - T[8]) * (x - T[6]) + (T[6] - T[3]) * (z - T[8])) / T[9], v = ((T[8] - T[2]) * (x - T[6]) + (T[0] - T[6]) * (z - T[8])) / T[9]; if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue; const h = u * T[1] + v * T[4] + (1 - u - v) * T[7]; if (h > y - 0.7 && h < y + 0.7 && (r === null || h > r)) r = h; } return r; }
}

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
  /** Földön futó vágánydarab, vagy a hídnak a töltéshez csatlakozó első szakasza: ennek a magasságát követi a pálya burkolata. */
  onLand(t, i) {
    if (!this.G) { this.G = this.list.map((q) => q.F.map((f) => (f & 12 ? 0 : 1))); for (const q of this.list) for (const j of [0, q.n]) if (this.G[q.id][j]) this.hash.query(q.X[j] - 1, q.Z[j] - 1, q.X[j] + 1, q.Z[j] + 1, ({ t: o, i: k }) => { for (const m of [k, k + 1]) if (Math.hypot(o.X[m] - q.X[j], o.Z[m] - q.Z[j]) < 1 && Math.abs(o.Y[m] - q.Y[j]) < 0.5 && !(o.F[m] & 8)) this.G[o.id][m] = 1; }); }
    return !!(this.G[t.id][i] || this.G[t.id][i + 1]);
  }
  /** A legközelebbi vágány a ponttól r távolságon belül: { d, y, t, i }. */
  nearest(x, z, r = 2, y = null, land = false) {
    let best = null, bd = r; this.hash.query(x - r, z - r, x + r, z + r, ({ t, i }) => { if (land && !this.onLand(t, i)) return; const ax = t.X[i], az = t.Z[i], u = t.X[i + 1] - ax, v = t.Z[i + 1] - az, k = clamp(((x - ax) * u + (z - az) * v) / (u * u + v * v || 1), 0, 1), d = Math.hypot(x - ax - u * k, z - az - v * k), h = t.Y[i] + (t.Y[i + 1] - t.Y[i]) * k; if (d < bd && (y === null || Math.abs(h - y) < 2.5)) { bd = d; best = { d, y: h, t, i, k }; } }); return best;
  }
  /** Vágánysávok a dobozban, a környező szinten: ennyi helyet hagy ki a járda. w: a sáv fél szélessége. */
  bands(x0, z0, x1, z1, y, ox, oz, w = 1.4) {
    const S = new Set(), out = []; this.hash.query(x0, z0, x1, z1, (q) => { S.add(q); }); for (const { t, i } of S) { if ((t.F[i] | t.F[i + 1]) & 12 || Math.abs(t.Y[i] - y) > 2 || Math.min(t.X[i], t.X[i + 1]) - w > x1 || Math.max(t.X[i], t.X[i + 1]) + w < x0 || Math.min(t.Z[i], t.Z[i + 1]) - w > z1 || Math.max(t.Z[i], t.Z[i + 1]) + w < z0) continue; const at = (k, l) => [t.X[k] - t.TZ[k] * l, t.Z[k] + t.TX[k] * l]; out.push(path([at(i, -w), at(i, w), at(i + 1, w), at(i + 1, -w)], ox, oz)); } return out;
  }
  /** Mennyivel van a sínek alja az adat szerinti magasság fölött: utak között az úttesttel egy szintben, szabad pályán kissé kiemelve. */
  lift(t, i) { return t.F[i] & 17 ? 0.03 : BED; }
  isClear(x, z, margin = 0) { return !this.nearest(x, z, HB + margin + 0.05); }
  /** A pályatest teteje a pontnál, vagy null (az úttesten az út felszíne számít). */
  top(x, z, y) { const q = this.nearest(x, z, HB, y); return q ? q.y + this.lift(q.t, q.i) : null; }
  /** Terepsávok ott, ahol a pálya nem út mellett fut. */
  strips() { const S = []; for (const t of this.list) for (let i = 0; i < t.n; i++) if (!(t.F[i] & 12) && !(t.F[i + 1] & 12) && !(t.F[i] & 1 && t.F[i + 1] & 1)) S.push({ ax: t.X[i], az: t.Z[i], ay: t.Y[i] + (t.F[i] & 16 ? -0.1 : 0.1), bx: t.X[i + 1], bz: t.Z[i + 1], by: t.Y[i + 1] + (t.F[i + 1] & 16 ? -0.1 : 0.1), flat: 4.5, core: 2.2 }); return S; }
  /** Egy vágánydarab kirajzolása. top: a kirajzolt úttest magassága a pontnál. */
  emit(gb, t, i, top = null) {
    const cover = (t.F[i] & 8) + (t.F[i + 1] & 8); if (cover === 16) return; if (cover) this._portal(gb, t, i);
    const o0 = this._on(t.X[i], t.Z[i], t.Y[i]) !== null, o1 = this._on(t.X[i + 1], t.Z[i + 1], t.Y[i + 1]) !== null, own = this.top3, M = o0 === o1 ? (own && !o0 ? 3 : 2) : 6, P = []; // az úttest szélénél sűrűbb osztás
    for (let k = 0; k <= M; k++) { const f = k / M, x = t.X[i] + (t.X[i + 1] - t.X[i]) * f, z = t.Z[i] + (t.Z[i + 1] - t.Z[i]) * f, y = t.Y[i] + (t.Y[i + 1] - t.Y[i]) * f; let u = t.TX[i] + (t.TX[i + 1] - t.TX[i]) * f, v = t.TZ[i] + (t.TZ[i + 1] - t.TZ[i]) * f; const l = Math.hypot(u, v) || 1; u /= l; v /= l; const s0 = own && own(x, z, y), c = s0 && Math.abs(s0.y - y) < 0.25 ? null /* saját pályatesten, egy lejjebb futó út mellett */ : this._on(x, z, y), folt = c !== null && this._folt, up = this.lift(t, i) * (1 - f) + this.lift(t, i + 1) * f; const side = (g) => { for (const w of [HB, 1.25]) if (this._on(x - v * w * g, z + u * w * g, y) === null) return w * g; return 0.95 * g; };
      P.push({ x, z, y: c === null ? y + up : c, on: c !== null, folt, u, v, a: c === null ? side(-1) : -HB, b: c === null ? side(1) : HB }); }
    const bare = (p, q) => { if (!own || (p.on && q.on)) return false; return [0.08, 0.5, 0.92].some((f) => { const x = p.x + (q.x - p.x) * f, z = p.z + (q.z - p.z) * f, y = p.y + (q.y - p.y) * f; return RAILS.some((o) => { const px = x - p.v * o, pz = z + p.u * o; if (this.net.carriage(px, pz, y, 0)) return false; const s = own(px, pz, y), r = top ? top(px, pz, y) : null; return Math.max(s ? s.y : -1e9, r === null ? -1e9 : r) < y - 0.7; }); }); }; // se út, se sziget (vagy csak jóval mélyebben): itt a pályatest hiányozna a sín alól
    const at = (p, l, h) => [p.x - p.v * l, p.y + h, p.z + p.u * l];
    for (let k = 0; k < M; k++) {
      const p = P[k], q = P[k + 1], bed = (p.low = bare(p, q)) || (!(p.on && q.on) && (!this.flush || (t.F[i] | t.F[i + 1]) & 4)) /* máshol a szigetek felülete adja */;
      if (bed) {
        const deck = (t.F[i] & 4) !== 0, lo = -0.75;
        gb.quad(at(p, p.a, 0), at(p, p.b, 0), at(q, q.b, 0), at(q, q.a, 0), L.PAVER, CONC, [0, 0, 1.5, 1.2], 0, UP);
        for (const s of [1, -1]) { const e = s > 0 ? 'b' : 'a', a = at(p, p[e], 0), b = at(p, p[e], lo), c = at(q, q[e], lo), d = at(q, q[e], 0); if (s > 0) gb.quad(a, b, c, d, L.CONCRETE, SIDE, [0, 0, 0.3, 0.8]); else gb.quad(b, a, d, c, L.CONCRETE, SIDE, [0, 0, 0.3, 0.8]); }
        if (deck) gb.quad(at(p, p.b, lo), at(p, p.a, lo), at(q, q.a, lo), at(q, q.b, lo), L.CONCRETE, SIDE, [0, 0, 1, 1]);
      }
    }
    this._rails(gb, t, i, P, top);
  }
  /** A két sínszál a ténylegesen kirajzolt felületre fektetve: top(x, z, y) az úttest, own a szigetek burkolata. */
  _rails(gb, t, i, P, top) {
    const own = this.top3, len = Math.hypot(t.X[i + 1] - t.X[i], t.Z[i + 1] - t.Z[i]), road = P.some((p) => p.on), N = Math.max(2, Math.ceil(len / (road ? 0.4 : own ? 0.55 : 1.7))), M = P.length - 1, H = 0.022;
    for (const o of RAILS) {
      const Q = []; for (let k = 0; k <= N; k++) {
        const f = (k / N) * M, j = Math.min(M - 1, Math.floor(f)), g = f - j, a = P[j], b = P[j + 1], x = a.x + (b.x - a.x) * g, z = a.z + (b.z - a.z) * g, y = a.y + (b.y - a.y) * g; let u = a.u + (b.u - a.u) * g, v = a.v + (b.v - a.v) * g; const l = Math.hypot(u, v) || 1; u /= l; v /= l;
        let h = -1e9; for (const w of road ? [-0.1, 0, 0.1] : own ? [-0.08, 0.08] : [0]) { const px = x - v * (o + w), pz = z + u * (o + w), r = top ? top(px, pz, y) : null, q = own && own(px, pz, y); if (r !== null && r > h) h = r; if (q && q.y > h && q.y < y + 0.7) h = q.y; } Q.push({ x, z, u, v, y: a.low || (g < 1e-6 && j && P[j - 1].low) ? Math.max(h, y) : h < y - (a.folt && b.folt ? 0.1 : 0.7) ? y : h, t: y });
      }
      if (road) { // két burkolat közti keskeny résben a sín nem süllyed le: a rés két széle között egyenesen megy tovább
        const W = 5, G = Q.map((q) => q.y); for (let k = 0; k <= N; k++) { let l = -1, r = -1; for (let j = 1; j <= W && (l < 0 || r < 0); j++) { if (l < 0 && k >= j && G[k - j] - Q[k - j].t > G[k] - Q[k].t + 0.06) l = k - j; if (r < 0 && k + j <= N && G[k + j] - Q[k + j].t > G[k] - Q[k].t + 0.06) r = k + j; }
          if (l >= 0 && r >= 0 && r - l <= W + 1) Q[k].y = Math.max(G[k], G[l] + ((G[r] - G[l]) * (k - l)) / (r - l)); else if ((l < 0 && r >= 0 && k < r && r <= W) || (r < 0 && l >= 0 && N - l <= W)) { const c = this._on(Q[k].x - Q[k].v * o, Q[k].z + Q[k].u * o, Q[k].t), e = l >= 0 ? l : r; if (c !== null && c > G[k] + 0.06 && Math.abs(c - G[e]) < 0.12) Q[k].y = c; } }
      }
      // apró lépcsőnél (két burkolat találkozása) a sín már előtte felemelkedik, így nem tűnik el benne
      const R = Q.map((q) => q.y - q.t); for (let k = 0; k <= N; k++) for (const j of [k - 1, k + 1]) if (j >= 0 && j <= N) { const d = R[j] - R[k]; if (d > 0.008 && d < 0.11) Q[k].y = Math.max(Q[k].y, Q[k].t + R[j]); }
      const at = (p, l, h) => [p.x - p.v * l, p.y + h, p.z + p.u * l];
      for (let a = 0; a < N;) { // az egyenesbe eső pontok kihagyva
        let b = a + 1; while (b < N) { const c = b + 1; let ok = true; for (let k = a + 1; k < c && ok; k++) { const d = Q[k].y - (Q[a].y + ((Q[c].y - Q[a].y) * (k - a)) / (c - a)); if (d > 0.005 || d < -0.02) ok = false; } if (!ok) break; b = c; }
        const p = Q[a], q = Q[b]; for (const [w, d, col] of [[0.1, H, GROOVE], [0.045, H + 0.01, STEEL]]) gb.quad(at(p, o - w, d), at(p, o + w, d), at(q, o + w, d), at(q, o - w, d), L.PLAIN, col, null, 0, UP); a = b;
      }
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
  _on(x, z, y) { this._folt = false; const c = this.net.carriage(x, z, y, 0.1); if (c) return c.y; let r = null; if (this.net.patch) this.net.patch.query(x, z, x, z, ({ n }) => { const h = n.fill && this.net._fillHeight(n, x, z); if (typeof h === 'number' && Math.abs(h - y) < 1.6) { r = h; return (this._folt = true); } }); if (r !== null) return r; this.net.hash.query(x - 1, z - 1, x + 1, z + 1, ({ e }) => { for (const n of [e.a, e.b]) if (Math.hypot(n.x - x, n.z - z) < n.maxHalf + 1.5 && Math.abs(n.y - y) < 1.6) { r = this.net.nodeHeight(n, x, z); return true; } }); return r; }

  /** A járatok útja: pontok, jelzők és megállók. */
  lines(signals) {
    const stops = new SpatialHash(40); for (const p of this.meta.megallo) stops.insert(p, p[0], p[1], p[0], p[1]);
    return this.meta.jarat.map((l) => { const [there, back] = l.ut.map((u) => this._pts(u)); return { no: l.no, count: l.count, there: this._path(this._turn(there, back), stops), back: this._path(this._turn(back, there), stops) }; }).map((l) => { for (const p of [l.there, l.back]) this._gates(p, signals); return l; });
  }
  _pts(u) { const Q = []; for (const [k, s] of u) { const t = this.list[k]; for (let j = 0; j <= t.n; j++) { const i = s === 1 ? j : t.n - j, l = Q[Q.length - 1]; if (l && Math.hypot(l.x - t.X[i], l.z - t.Z[i]) < 0.4) continue; Q.push({ x: t.X[i], y: t.Y[i] + (t.F[i] & 1 ? 0 : this.lift(t, i)), z: t.Z[i] }); } } return Q; }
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
