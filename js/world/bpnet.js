// A valódi budapesti úthálózat: az adatfájlból épül, az élek és a térbeli kereső igény szerint töltődik fel (33 ezer útszakasz, 4900 km).
import { ROAD, TILE, laneOffsets } from '../config.js';
import { WORLD } from './mapdata.js';
import { RoadNet } from './roadnet.js';
import { BpData, BP_BRIDGES, words } from './bpadat.js';
import { SpatialHash, clamp, lerp, wrapAngle } from '../core/utils.js';

const CLS = ['street', 'avenue', 'tram', 'highway', 'one', 'one2', 'ramp', 'half', 'drive'], specs = new Map();
const LAYER = { one1: 38, one2: 39, one3: 51, one21: 38, one22: 39, one23: 51, half1: 40, half2: 41, half3: 52, ramp1: 40, ramp2: 53, avenue6: 54 };
/** Az úttípus a tényleges sebességkorláttal, szélességgel, sávszámmal és a két oldal járdájával. */
function specOf(cls, kmh, half, sav, walk, wl) {
  const base = ROAD[cls], v = kmh ? clamp(kmh / 3.6, cls === 'half' || cls === 'highway' ? 19 : 5.5, cls === 'one' || cls === 'street' ? 19.5 : 36) : base.speed, k = [cls, v, half, sav, walk, wl].join(':'); if (!specs.has(k)) specs.set(k, Object.assign(Object.create(base), base, { speed: v, half, walk, wl, lanes: cls === 'highway' || cls === 'drive' ? base.lanes : laneOffsets(cls, sav, half), layer: LAYER[cls + sav] ?? base.layer })); return specs.get(k);
}

class Edge {
  constructor(net, id) { this.net = net; this.id = id; }
  view(k) { const { o, n } = this; return (this['_' + k] = this.net.all[k].subarray(o, o + n + 1)); }
  get X() { return this._X || this.view('X'); }
  get Z() { return this._Z || this.view('Z'); }
  get Y() { return this._Y || this.view('Y'); }
  get TX() { return this._TX || this.view('TX'); }
  get TZ() { return this._TZ || this.view('TZ'); }
  get flag() { return this._F || (this._F = this.net.all.F.subarray(this.o, this.o + this.n + 1)); }
}

/** Térbeli kereső, amely 320 méteres mezőnként, az első kérdezéskor töltődik fel. */
class LazyHash extends SpatialHash {
  constructor(net) { super(40); this.net = net; this.full = new Uint8Array(net.gx * net.gz); }
  query(x0, z0, x1, z1, cb) {
    const { net, full } = this, a = clamp(Math.floor((x0 - WORLD.minX) / TILE), 0, net.gx - 1), b = clamp(Math.floor((x1 - WORLD.minX) / TILE), 0, net.gx - 1), c = clamp(Math.floor((z0 - WORLD.minZ) / TILE), 0, net.gz - 1), d = clamp(Math.floor((z1 - WORLD.minZ) / TILE), 0, net.gz - 1);
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (!full[j * net.gx + i]) this.fill(j * net.gx + i);
    return super.query(x0, z0, x1, z1, cb);
  }
  fill(k) {
    this.full[k] = 1; for (const e of this.net.grid[k] || []) {
      if (e.hashed) continue; e.hashed = true; const m = e.spec.half + Math.max(e.spec.walk, e.spec.wl) + 1, X = e.X, Z = e.Z;
      for (let i = 0; i < e.n; i++) this.insert({ e, i, st: 0 }, Math.min(X[i], X[i + 1]) - m, Math.min(Z[i], Z[i + 1]) - m, Math.max(X[i], X[i + 1]) + m, Math.max(Z[i], Z[i + 1]) + m);
    }
  }
}

export class BpNet extends RoadNet {
  _collect() { /* kész adatból épül */ }
  _intersect() { /* a csomópontok az adatban vannak */ }
  _finalize() {
    const { meta, P } = BpData.roads, i32 = (b) => new Int32Array(b.buffer), u16 = (b) => new Uint16Array(b.buffer), nx = i32(P.nx), nz = i32(P.nz), ny = i32(P.ny), u = u16(P.u), v = u16(P.v), nm = u16(P.nm), cn = u16(P.n), nh = u16(P.nh), dx = words(P.x), dz = words(P.z), dy = words(P.y);
    this.nodes = Array.from({ length: meta.nodes }, (_, id) => ({ id, x: nx[id] / 10, z: nz[id] / 10, y: ny[id] / 100, rnd: P.nr[id] / 5, hal: nh[id], lit: !!P.nl[id], edges: [], arms: null, st: 0 }));
    const M = meta.samples + meta.edges, A = (this.all = { X: new Float32Array(M), Z: new Float32Array(M), Y: new Float32Array(M), TX: new Float32Array(M), TZ: new Float32Array(M), F: P.fl }); this.gx = Math.ceil((WORLD.maxX - WORLD.minX) / TILE); this.gz = Math.ceil((WORLD.maxZ - WORLD.minZ) / TILE); this.grid = new Array(this.gx * this.gz); this.edges = new Array(meta.edges);
    let o = 0, p = 0, q = 0;
    for (let id = 0; id < meta.edges; id++) {
      const e = new Edge(this, id), n = cn[id], a = this.nodes[u[id]], b = this.nodes[v[id]], f = P.f[id]; let X = nx[a.id], Z = nz[a.id], Y = ny[a.id], sx = 0, sz = 0, len = 0, x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
      A.X[o] = a.x; A.Z[o] = a.z; A.Y[o] = a.y;
      for (let i = 1; i <= n; i++) {
        if (i < n) { sx += dx[p]; sz += dz[p]; p++; X += sx; Z += sz; } else { X = nx[b.id]; Z = nz[b.id]; } Y += dy[q++]; const x = X / 10, z = Z / 10; A.X[o + i] = x; A.Z[o + i] = z; A.Y[o + i] = Y / 100;
        len += Math.hypot(x - A.X[o + i - 1], z - A.Z[o + i - 1]); if (x < x0) x0 = x; else if (x > x1) x1 = x; if (z < z0) z0 = z; else if (z > z1) z1 = z;
      }
      for (let i = 0; i <= n; i++) { const c = o + Math.max(0, i - 1), d = o + Math.min(n, i + 1), ex = A.X[d] - A.X[c], ez = A.Z[d] - A.Z[c], l = Math.hypot(ex, ez) || 1; A.TX[o + i] = ex / l; A.TZ[o + i] = ez / l; }
      Object.assign(e, { a, b, o, n, len, ds: len / n, out: P.k[id] === 3, cls: P.k[id] === 3 ? 'half' : CLS[P.k[id]], // out: a térkép szélén kifutó autópálya-pálya (egyirányú, a végén nincs hova továbbmenni)
        c: P.c[id], name: meta.names[nm[id]], ow: !!(f & 1) || P.k[id] === 3, tunnel: f & 2 ? 'alagut' : undefined, decked: !!(f & 8), bridge: undefined, x0, x1, z0, z1, ta: 0, tb: 0, done: false, hashed: false });
      e.spec = specOf(e.cls, P.sp[id], P.h[id] / 20, P.sv[id], P.w[id] / 20, P.wl[id] / 20); e.ring = !!(f & 16); e.dual = e.ow && P.wl[id] < P.w[id]; e.sv = P.sv[id]; e.rank = e.spec.rank + (e.spec.minor && e.c >= 3 ? 0.5 : 0); this.edges[id] = e; a.edges.push(e); b.edges.push(e); o += n + 1;
      for (let j = Math.floor((z0 - 16 - WORLD.minZ) / TILE); j <= Math.floor((z1 + 16 - WORLD.minZ) / TILE); j++) for (let i = Math.floor((x0 - 16 - WORLD.minX) / TILE); i <= Math.floor((x1 + 16 - WORLD.minX) / TILE); i++) if (i >= 0 && j >= 0 && i < this.gx && j < this.gz) (this.grid[j * this.gx + i] ||= []).push(e);
    }
    const ze = u16(P.ze), zs = u16(P.zs); for (let i = 0; i < ze.length; i++) (this.edges[ze[i]].zeb ||= []).push({ s: zs[i] / 10, lit: !!P.zl[i] });
    this.patch = new SpatialHash(20); for (const [n, q] of meta.fill) { (this.nodes[n].fill ||= []).push(q); const X = q.map((p) => p[0]), Z = q.map((p) => p[1]); this.patch.insert({ q, n: this.nodes[n] }, Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)); }
    this._junctions();
    for (const n of this.nodes) { n.fast = n.arms.some((q) => q.e.spec.fast); n.mark = n.arms.filter((q) => q.e.cls !== 'drive').length > 2 && !n.rnd && n.arms.filter((q) => q.e.rank >= 2).length > 1; }
    if (!meta.sima) this._soften(); this.hash = new LazyHash(this); this._bridges();
  }
  /** A lejtők éles töréseinek lekerekítése, hogy a kocsi ne ugorjon meg rajtuk; a csomópontok és a hidak magassága nem változik. */
  _soften() {
    for (const e of this.edges) {
      if (e.tunnel || e.n < 4) continue; const Y = e.Y, a = Math.ceil(e.ta / e.ds) + 1, b = e.n - Math.ceil(e.tb / e.ds) - 1; let sharp = false; for (let i = a; i <= b; i++) if (Math.abs(Y[i - 1] - 2 * Y[i] + Y[i + 1]) > 0.05 * e.ds) sharp = true;
      if (sharp) for (let k = 0; k < 8; k++) { let p = Y[a - 1]; for (let i = a; i <= b; i++) { const y = Y[i]; if (!e.flag[i]) Y[i] = (p + 2 * y + Y[i + 1]) / 4; p = y; } }
    }
  }
  elevate(flats) { // a telkek előtt és a vasúti átjáróban az út vízszintes; a két végéig legfeljebb G lejtéssel simul vissza
    const G = 0.06; for (const { e, s0, s1 } of flats) {
      const n = e.n, a = clamp(Math.floor(s0 / e.ds), 1, n - 1), b = clamp(Math.ceil(s1 / e.ds), a, n - 1), Y = e.Y, la = a * e.ds * G, lb = (n - b) * e.ds * G; let s = 0; for (let i = a; i <= b; i++) s += Y[i]; s /= b - a + 1;
      const lo = Math.max(Y[0] - la, Y[n] - lb), hi = Math.min(Y[0] + la, Y[n] + lb); s = lo <= hi ? clamp(s, lo, hi) : (lo + hi) / 2;
      const da = s - Y[a], db = s - Y[b], need = (d) => Math.ceil(Math.abs(d) / (G * e.ds)) + 1, ka = Math.max(0, Math.min(Math.ceil((e.ta + 3) / e.ds), a - need(da))), kb = Math.min(n, Math.max(n - Math.ceil((e.tb + 3) / e.ds), b + need(db)));
      for (let i = a; i <= b; i++) Y[i] = s; for (let i = ka; i < a; i++) Y[i] += (da * (i - ka)) / (a - ka); for (let i = kb; i > b; i--) Y[i] += (db * (kb - i)) / (kb - b);
    }
  }
  strips() { return []; }
  /** A kereszteződések közepének aszfaltozott mezői a dobozban: ezeken nincs járda. */
  patches(x0, z0, x1, z1, y) { const S = new Set(); this.patch.query(x0, z0, x1, z1, (o) => { if (Math.abs(o.n.y - y) < 2) S.add(o.q); }); return [...S]; }
  /** Élek a pont r sugarú környezetéből. */
  edgesNear(x, z, r) {
    const S = new Set(), g = this.grid; for (let j = Math.max(0, Math.floor((z - r - WORLD.minZ) / TILE)); j <= Math.min(this.gz - 1, Math.floor((z + r - WORLD.minZ) / TILE)); j++) for (let i = Math.max(0, Math.floor((x - r - WORLD.minX) / TILE)); i <= Math.min(this.gx - 1, Math.floor((x + r - WORLD.minX) / TILE)); i++) for (const e of g[j * this.gx + i] || []) if (e.x0 < x + r && e.x1 > x - r && e.z0 < z + r && e.z1 > z - r) S.add(e); return S;
  }
  /** Van-e a pont alatt másik út? (hídpillérek helyéhez) */
  under(e, x, z, y, m = 2) { const v = this.rails && this.rails.near(x, z, m + 1.2); if (v && v.y < y - 3) return true; return !!this.hash.query(x - 1, z - 1, x + 1, z + 1, ({ e: q, i }) => { if (q === e || q.Y[i] > y - 3) return; const ax = q.X[i], az = q.Z[i], dx = q.X[i + 1] - ax, dz = q.Z[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t) < q.spec.half + m ? true : undefined; }); }

  /** A nagy Duna-hidak: az egymást követő élekből egy összefüggő, a híd szerkezetét hordozó vonal. */
  _bridges() {
    this.spans = [];
    for (const [re, type] of BP_BRIDGES) {
      const L = this.edges.filter((e) => re.test(e.name) && e.decked && !e.spec.fast && e.cls !== 'ramp'); let best = [], bl = 0;
      const walk = (e, dir, used, len) => { used.push([e, dir]); len += e.len; const n = dir === 1 ? e.b : e.a; let end = true; for (const f of n.edges) if (L.includes(f) && !used.some(([g]) => g === f)) { end = false; walk(f, f.a === n ? 1 : -1, used, len); } if (end && len > bl) { bl = len; best = used.slice(); } used.pop(); };
      for (const e of L) for (const d of [1, -1]) walk(e, d, [], 0); if (!best.length) continue;
      const X = [], Z = [], Y = [], F = []; for (const [e, d] of best) { e.bridge = type; for (let i = X.length ? 1 : 0; i <= e.n; i++) { const k = d === 1 ? i : e.n - i; X.push(e.X[k]); Z.push(e.Z[k]); Y.push(e.Y[k]); F.push(e.flag[k]); } }
      const cum = [0]; for (let i = 1; i < X.length; i++) cum.push(cum[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1])); const len = cum[cum.length - 1], n = Math.round(len / 8), s = { bridge: type, len, n, ds: len / n, ta: 0, tb: 0, flag: new Uint8Array(n + 1) }; for (const k of ['X', 'Z', 'Y', 'TX', 'TZ']) s[k] = new Float32Array(n + 1);
      for (let i = 0, k = 0; i <= n; i++) { const d = i * s.ds; while (k < cum.length - 2 && cum[k + 1] < d) k++; const t = clamp((d - cum[k]) / (cum[k + 1] - cum[k] || 1), 0, 1); s.X[i] = lerp(X[k], X[k + 1], t); s.Z[i] = lerp(Z[k], Z[k + 1], t); s.Y[i] = lerp(Y[k], Y[k + 1], t); s.flag[i] = this.geo.shoreAt(s.X[i], s.Z[i]) < 6 ? 1 : 0; }
      const turn = () => { for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), dx = s.X[b] - s.X[a], dz = s.Z[b] - s.Z[a], l = Math.hypot(dx, dz) || 1; s.TX[i] = dx / l; s.TZ[i] = dz / l; } }; turn();
      // a híd teljes szélessége: a párhuzamos pályák (és köztük a villamos) együtt; a szerkezet a közepén fut
      const lo = [], hi = []; for (let i = 0; i <= n; i++) if (s.flag[i]) { let a = 0, b = 0; for (const e of L) for (let k = 0; k <= e.n; k++) { const x = e.X[k] - s.X[i], z = e.Z[k] - s.Z[i], u = x * s.TX[i] + z * s.TZ[i]; if (Math.abs(u) > e.ds * 0.6 + 1) continue; const v = z * s.TX[i] - x * s.TZ[i]; if (Math.abs(v) > 45) continue; const q = e.TX[k] * s.TX[i] + e.TZ[k] * s.TZ[i] > 0, l = e.spec.half + (q ? e.spec.wl : e.spec.walk), r = e.spec.half + (q ? e.spec.walk : e.spec.wl); a = Math.min(a, v - l); b = Math.max(b, v + r); e.bridge = type; } lo.push(a); hi.push(b); }
      if (!lo.length) continue; const med = (q) => q.sort((x, y) => x - y)[q.length >> 1], a = med(lo), b = med(hi), c = (a + b) / 2; s.spec = { half: (b - a) / 2, walk: 0, wl: 0 }; for (let i = 0; i <= n; i++) { s.X[i] -= s.TZ[i] * c; s.Z[i] += s.TX[i] * c; } turn();
      const i0 = s.flag.indexOf(1), i1 = s.flag.lastIndexOf(1); if (i0 < 0) continue; for (let i = i0; i <= i1; i++) s.flag[i] = 1; this.spans.push(s);
    }
  }

  /** Tilos-e áthajtani az A élről (da irányban) a B élre (db irányban)? */
  banned(A, da, B, db) {
    if (B.ow && db !== 1) return true; if (A === B) return true; if (!A.spec.fast && !B.spec.fast) return false;
    const n = da === 1 ? A.b : A.a, p = n.arms.find((q) => q.e === A && q.dir === -da), r = n.arms.find((q) => q.e === B && q.dir === db); return Math.abs(wrapAngle(r.ang - (p.ang + Math.PI))) > 1.1; // autópályán nincs átvágás a túloldalra
  }

  /** Útvonal (A*) irányított éleken: figyelembe veszi az egyirányú utcákat és az autópálya-csomópontokat. */
  route(from, to, hx = 0, hz = 0) {
    const speed = (e) => e.spec.speed * (e.spec.fast ? 0.86 : e.c >= 4 ? 0.8 : e.c === 3 ? 0.74 : 0.6), okA = !to.e.ow, st = (e, dir, s0, s1) => ({ e, dir, s0, s1 }), at = (e, dir, s) => (dir === 1 ? s : e.len - s);
    const fp = this.pose(from.e, 1, from.s, 0), along = hx * fp.tx + hz * fp.tz, tp = this.pose(to.e, 1, to.s, 0), tx = tp.x, tz = tp.z;
    if (from.e === to.e && Math.abs(from.s - to.s) > 0.1) { const dir = to.s > from.s ? 1 : -1; if (!from.e.ow || dir === 1) return this._trace([st(from.e, dir, at(from.e, dir, from.s), at(from.e, dir, to.s))]); }
    const N = this.edges.length * 2; if (!this._G) { this._G = new Float32Array(N); this._P = new Int32Array(N); this._V = new Uint32Array(N); this._run = 0; } const G = this._G, P = this._P, V = this._V, run = (this._run += 2); // V: run = nyitott, run+1 = lezárt
    const hf = [], hk = [], push = (k, g) => { const e = this.edges[k >> 1], n = k & 1 ? e.b : e.a, f = g + Math.hypot(n.x - tx, n.z - tz) / 24; let i = hf.length; hf.push(f); hk.push(k); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hk[i] = hk[p]; i = p; } hf[i] = f; hk[i] = k; };
    const pop = () => { const top = hk[0], f = hf.pop(), k = hk.pop(), n = hf.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (f <= hf[c]) break; hf[i] = hf[c]; hk[i] = hk[c]; i = c; } hf[i] = f; hk[i] = k; } return top; };
    const relax = (k, g, p) => { if (V[k] === run + 1 || (V[k] === run && G[k] <= g)) return; V[k] = run; G[k] = g; P[k] = p; push(k, g); };
    // az állapot az él végére érést jelenti; páratlan: a→b irány
    relax(from.e.id * 2 + 1, (from.e.len - from.s) / speed(from.e) + (along < -0.2 ? 14 : 0), -1); if (!from.e.ow || from.e.out) relax(from.e.id * 2, from.s / speed(from.e) + (along > 0.2 ? 14 : 0) + (from.e.out ? 200 : 0), -1); // a térkép szélén kifutó pályáról vissza lehet jönni
    let best = Infinity, end = -1, ed = 1;
    while (hf.length) {
      const f = hf[0], k = pop(); if (f >= best + 40) break; if (V[k] === run + 1) continue; V[k] = run + 1; const e = this.edges[k >> 1], dir = k & 1 ? 1 : -1, n = dir === 1 ? e.b : e.a, g0 = G[k];
      for (const m of n.edges) {
        const d = m.a === n ? 1 : -1; let cost = 1.2 + (m.name !== e.name ? 1.5 : 0); if (m === e) { if (n.edges.length > 1 || (e.ow && !e.out)) continue; cost = 200; } else if (e.out && dir === -1 ? m.ow && d === -1 && !m.out : this.banned(e, dir, m, d)) continue; if (m.shut && m.known && m !== to.e) continue;
        if (m === to.e && (d === 1 || okA)) { const c = g0 + cost + at(m, d, to.s) / speed(m); if (c < best) { best = c; end = k; ed = d; } }
        relax(m.id * 2 + (d === 1 ? 1 : 0), g0 + cost + m.len / speed(m), k);
      }
    }
    if (end < 0) return null; const steps = [st(to.e, ed, 0, at(to.e, ed, to.s))];
    for (let k = end; k >= 0; k = P[k]) { const e = this.edges[k >> 1], d = k & 1 ? 1 : -1; steps.unshift(st(e, d, P[k] < 0 ? at(e, d, from.s) : 0, e.len)); } return this._trace(steps);
  }
  /** Mint az őse, de az osztott pályás kereszteződések és körforgalmak apró belső kanyarjai egyetlen utasítássá állnak össze, a kiágazásoknál pedig oldal szerinti jelzés jár. */
  _trace(steps) {
    const R = super._trace(steps), T = R.turns, inner = (e) => e.ring || (e.a.hal && e.a.hal === e.b.hal && e.len < 47), out = [], head = (st, end) => { const { e, dir } = st, p = this.pose(e, dir, end ? e.len - (dir === 1 ? e.tb : e.ta) : dir === 1 ? e.ta : e.tb, 0); return Math.atan2(p.tz, p.tx); };
    for (let i = 0; i < T.length; i++) {
      let j = i; while (j < T.length - 1 && inner(steps[j + 1].e)) j++; if (j === i) { const t = T[i], k = Math.abs(t.ang) < 0.42 ? this._fork(steps[i], steps[i + 1]) : 0; out.push(k ? { ...t, ang: k * 0.5 } : t); continue; }
      const L = T.slice(i, j + 1); if (L.some((t) => t.ang === Math.PI)) { out.push(...L); i = j; continue; }
      const ang = wrapAngle(head(steps[j + 1], false) - head(steps[i], true)), f = L.find((t) => Math.abs(t.ang) > 0.3) || L[0]; out.push({ ang, d: steps[i + 1].e.ring ? L[0].d : f.d, name: T[j].name, node: f.node, straightName: T[i].straightName }); i = j;
    }
    R.turns = out.filter((t, i) => { const p = out[i - 1]; return !(p && t.d - p.d < 90 && t.name === p.name && t.ang * p.ang > 0 && Math.abs(t.ang) < 0.8 && Math.abs(t.ang) > 0.42 && Math.abs(p.ang) < 0.8 && Math.abs(p.ang) > 0.42); }); return R;
  }
  /** Kiágazás: melyik oldalra kell tartani (1: jobbra, −1: balra, 0: nem kell szólni). */
  _fork(A, B) {
    if (A.e.name === B.e.name && !(B.e.cls === 'ramp' && A.e.cls !== 'ramp')) return 0; const n = A.dir === 1 ? A.e.b : A.e.a, me = n.arms.find((q) => q.e === B.e && q.dir === B.dir), from = n.arms.find((q) => q.e === A.e && q.dir === -A.dir); if (!me || !from) return 0;
    const rel = (q) => wrapAngle(q.ang - from.ang - Math.PI), alt = n.arms.filter((q) => q !== me && q !== from && q.e.cls !== 'drive' && !(q.e.ow && q.dir !== 1) && Math.abs(rel(q)) < 0.6).sort((p, q) => q.e.rank - p.e.rank)[0]; if (!alt || (alt.e.cls === 'ramp' && B.e.cls !== 'ramp')) return 0; return rel(me) > rel(alt) ? 1 : -1;
  }
}
