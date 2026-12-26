// Sávok és csomóponti átkötő ívek: ezeken haladnak a forgalom járművei.
import { ROAD } from '../config.js';
import { clamp, lerp, wrapAngle } from '../core/utils.js';

/** Bézier-ív az (a) pózból a (b) pózba; k: a fogantyúk aránya a húrhosszhoz. */
const ARC = 24;
export function bezier(a, b, k = 0.36) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), h = d * k;
  const c = { x0: a.x, z0: a.z, x1: a.x + a.tx * h, z1: a.z + a.tz * h, x2: b.x - b.tx * h, z2: b.z - b.tz * h, x3: b.x, z3: b.z, y0: a.y, y1: b.y };
  let L = 0, px = c.x0, pz = c.z0; const o = {};
  c.arc = [0];
  for (let i = 1; i <= ARC; i++) { bezAt(c, i / ARC, o); L += Math.hypot(o.x - px, o.z - pz); c.arc.push(L); px = o.x; pz = o.z; }
  c.len = Math.max(L, 0.5);
  return c;
}
/** Megadott pontokon átmenő átkötés (körforgalom): a pontok között egyenletes. */
export function polyPath(P) { const c = { P, arc: [0] }; for (let i = 1; i < P.length; i++) c.arc.push(c.arc[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z)); c.len = Math.max(0.5, c.arc[P.length - 1]); return c; }
function polyAt(c, s, o) {
  const { P, arc: A } = c, n = P.length - 1; s = clamp(s, 0, c.len); let i = Math.min(n - 1, Math.floor((s / c.len) * n)); while (i < n - 1 && A[i + 1] < s) i++; while (i > 0 && A[i] > s) i--;
  const t = clamp((s - A[i]) / (A[i + 1] - A[i] || 1), 0, 1), a = P[i], b = P[i + 1]; o.x = lerp(a.x, b.x, t); o.z = lerp(a.z, b.z, t); o.y = lerp(a.y, b.y, t); const tx = lerp(a.tx, b.tx, t), tz = lerp(a.tz, b.tz, t), l = Math.hypot(tx, tz) || 1; o.tx = tx / l; o.tz = tz / l; return o;
}
/** Körforgalom: ráfutás, balra (az óramutatóval ellentétesen) körbe a sugáron, kihajtás. */
export function ringPath(pa, pb, n, R) {
  const A = Math.atan2(pa.z - n.z, pa.x - n.x), B = Math.atan2(pb.z - n.z, pb.x - n.x); let a = A - 0.42, d = a - (B + 0.42); while (d < 0.05) d += Math.PI * 2; while (d > Math.PI * 2) d -= Math.PI * 2; if (d > 5.9 && Math.abs(wrapAngle(A - B)) > 0.3) d = 0.05; // képernyőn: x jobbra, z lefelé, ezért a körbejárás a szög csökkenése
  const on = (g) => ({ x: n.x + Math.cos(g) * R, z: n.z + Math.sin(g) * R, y: n.y, tx: Math.sin(g), tz: -Math.cos(g) }), L = [], add = (p, q, k) => { const c = bezier(p, q, k), m = Math.max(3, Math.ceil(c.len / 1.6)); for (let i = L.length ? 1 : 0; i <= m; i++) L.push({ ...bezS(c, (c.len * i) / m, {}) }); };
  add(pa, on(a), 0.4); const m = Math.max(1, Math.ceil((d * R) / 1.6)); for (let i = 1; i <= m; i++) L.push(on(a - (d * i) / m)); add(on(a - d), pb, 0.4); return polyPath(L);
}
export function bezAt(c, t, o) {
  if (c.P) return polyAt(c, t * c.len, o);
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  o.x = a * c.x0 + b * c.x1 + d * c.x2 + e * c.x3; o.z = a * c.z0 + b * c.z1 + d * c.z2 + e * c.z3;
  let tx = u * u * (c.x1 - c.x0) + 2 * u * t * (c.x2 - c.x1) + t * t * (c.x3 - c.x2), tz = u * u * (c.z1 - c.z0) + 2 * u * t * (c.z2 - c.z1) + t * t * (c.z3 - c.z2);
  const l = Math.hypot(tx, tz) || 1; o.tx = tx / l; o.tz = tz / l; o.y = lerp(c.y0, c.y1, t);
  return o;
}
/** Ívhossz → paraméter. A táblázat pontjai között simán vált, így a kocsi egyenletes sebességgel gurul végig az íven. */
export function bezS(c, s, o) {
  if (c.P) return polyAt(c, s, o);
  const A = c.arc; s = clamp(s, 0, c.len); let i = Math.min(ARC - 1, Math.floor((s / c.len) * ARC));
  while (i < ARC - 1 && A[i + 1] < s) i++; while (i > 0 && A[i] > s) i--;
  const h = Math.max(1e-6, A[i + 1] - A[i]), f = clamp((s - A[i]) / h, 0, 1), m0 = i ? (2 * h) / (A[i + 1] - A[i - 1]) : 1, m1 = i < ARC - 1 ? (2 * h) / (A[i + 2] - A[i]) : 1;
  return bezAt(c, (i + f * (1 - f) * (1 - f) * m0 - f * f * (1 - f) * m1 + f * f * (3 - 2 * f)) / ARC, o);
}

/** Megengedett oldalgyorsulás kanyarban (m/s²). */
const LAT = 2.7;
const RANK = { street: 0, country: 1, avenue: 2, tram: 2, highway: 3 };

export class LaneGraph {
  constructor(net) { this.net = net; this.edges = new Map(); this.conns = new Map(); this.confl = new Map(); }

  /** Egy sáv szakasza az útélen (a két csomópont levágása között). */
  lane(e, dir, i) {
    const k = e.id * 16 + (dir === 1 ? 0 : 8) + i;
    let s = this.edges.get(k);
    if (!s) {
      const t0 = dir === 1 ? e.ta : e.tb, t1 = dir === 1 ? e.tb : e.ta, node = dir === 1 ? e.b : e.a, from = dir === 1 ? e.a : e.b;
      const vl = this._limits(e, dir);
      s = { id: k, k: 0, vl, e, dir, lane: i, off: e.spec.lanes[i], t0, len: Math.max(1, e.len - t0 - t1), node, from, arm: node.arms.find((a) => a.e === e && a.dir === -dir), speed: e.spec.speed, rank: (e.rank ?? RANK[e.cls]) + (e.ring ? 9 : 0), exits: null, cars: [] };
      this.edges.set(k, s);
    }
    return s;
  }

  conn(a, b) {
    const k = a.id * 1048576 + b.id;
    let c = this.conns.get(k);
    if (!c) {
      const pa = this.net.pose(a.e, a.dir, a.t0 + a.len, a.off), pb = this.net.pose(b.e, b.dir, b.t0, b.off);
      const ang = a.e === b.e ? Math.PI : wrapAngle(Math.atan2(pb.tz, pb.tx) - Math.atan2(pa.tz, pa.tx)); // + = jobbra
      const bz = a.node.rnd && a.e !== b.e ? ringPath(pa, pb, a.node, a.node.rnd + 0.4) : bezier(pa, pb, a.e === b.e ? 1.6 : Math.abs(ang) > 2 ? 0.55 : 0.392);
      c = { id: k, k: 1, a, b, bz, len: bz.len, node: a.node, ang, off: 0, speed: clamp(Math.sqrt(LAT * this._radius(bz)), 3.2, Math.max(8, Math.min(a.speed, b.speed))) };
      this.conns.set(k, c);
    }
    return c;
  }

  /** Az átkötő ív legkisebb sugara: ettől függ a kanyarsebesség. */
  _radius(bz) {
    const a = {}, b = {}; let k = 1e-4; bezS(bz, 0, a);
    const n = Math.max(4, Math.ceil(bz.len / 2.5));
    for (let i = 1; i <= n; i++) { bezS(bz, (bz.len * i) / n, b); k = Math.max(k, Math.abs(wrapAngle(Math.atan2(b.tz, b.tx) - Math.atan2(a.tz, a.tx))) / (bz.len / n)); a.tx = b.tx; a.tz = b.tz; }
    return Math.max(4.5, 1 / k);
  }
  /** Kanyarokhoz igazított sebességhatár az él pontjaiban, előrelátó fékezéssel (menetirányonként). */
  _limits(e, dir) {
    const c = (e.lim ||= {}); if (c[dir]) return c[dir];
    const n = e.n, V = new Float32Array(n + 1), W = 2, off = Math.max(...e.spec.lanes);
    for (let i = 0; i <= n; i++) { const a = Math.max(0, i - W), b = Math.min(n, i + W), k = (wrapAngle(Math.atan2(e.TZ[b], e.TX[b]) - Math.atan2(e.TZ[a], e.TX[a])) * dir) / Math.max(1, (b - a) * e.ds), R = 1 / Math.max(Math.abs(k), 1e-4) - (k > 0 ? off : 0); V[i] = Math.min(e.spec.speed * 1.3, Math.sqrt(LAT * Math.max(4.5, R))); } // jobbkanyarban a külső sáv íve a szűkebb
    if (this.net.faults) for (const o of this.net.faults.list(e)) if (o.hump) for (const i of [Math.floor(o.s / e.ds), Math.ceil(o.s / e.ds)]) V[clamp(i, 0, n)] = Math.min(V[clamp(i, 0, n)], 4.6); // a fekvőrendőr előtt mindenki lelassít
    if (dir === 1) for (let i = n - 1; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 2 * 1.9 * e.ds)); else for (let i = 1; i <= n; i++) V[i] = Math.min(V[i], Math.sqrt(V[i - 1] ** 2 + 2 * 1.9 * e.ds));
    return (c[dir] = V);
  }
  limitAt(seg, s, hurry = 1) { if (seg.k) return seg.speed; const e = seg.e, f = clamp((seg.dir === 1 ? seg.t0 + s : e.len - seg.t0 - s) / e.ds, 0, e.n); return Math.min(seg.e.spec.speed * hurry, seg.vl[Math.round(f)] * Math.min(hurry, 1.05)); }

  /** Lehetséges továbbhaladások a sávból: [{conn, w}] */
  exits(a) { return a.exits || (a.exits = this.net.spans ? this._realExits(a) : this._exits(a)); }
  /** Valódi csomópont: minden ágra a hozzá legközelebbi sávból lehet kihajtani; a főirányba minden sávból. */
  _realExits(a) {
    const net = this.net, all = [], na = a.e.spec.lanes, pa = net.pose(a.e, a.dir, a.t0 + a.len, 0), pick = (L, v) => L.reduce((m, o, i) => (Math.abs(o - v) < Math.abs(L[m] - v) ? i : m), 0);
    for (const arm of a.node.arms) {
      if (arm.e === a.e || arm.e.cls === 'drive' || net.banned(a.e, a.dir, arm.e, arm.dir)) continue; const nb = arm.e.spec.lanes, pb = net.pose(arm.e, arm.dir, arm.trim, 0), ang = wrapAngle(Math.atan2(pb.tz, pb.tx) - Math.atan2(pa.tz, pa.tx)), t = ang > 0.6 ? 1 : ang < -0.6 ? -1 : 0;
      const side = (p, q, o) => (q.x - p.x) * -p.tz + (q.z - p.z) * p.tx + o; // oldaltávolság p irányához képest
      const from = t === 1 ? na.length - 1 : t === -1 ? 0 : pick(na, side(pa, pb, nb[nb.length >> 1])), me = net.pose(a.e, a.dir, a.t0 + a.len, a.off), to = t === 1 ? nb.length - 1 : t === -1 ? 0 : nb.length >= na.length && nb.length > 1 && Math.abs(side(pa, pb, 0)) < 1.2 ? Math.min(a.lane, nb.length - 1) : pick(nb, (me.x - pb.x) * -pb.tz + (me.z - pb.z) * pb.tx);
      all.push({ arm, ang, t, from, to, nb: nb.length, rank: arm.e.rank ?? 0 });
    }
    const S = all.filter((x) => x.t === 0), main = S.reduce((m, x) => (!m || x.rank + x.nb * 0.3 - Math.abs(x.ang) > m.rank + m.nb * 0.3 - Math.abs(m.ang) ? x : m), null), two = (x) => x.t && x.nb > 1 && na.length > 2; // széles útról két sávból is lehet kanyarodni
    let l = all.filter((x) => x === main || a.lane === x.from || (two(x) && Math.abs(a.lane - x.from) === 1)); if (!l.length) l = all;
    if (!l.length && a.e.ow) for (const arm of a.node.arms) if (arm.e !== a.e && net.canGo(arm.e, arm.dir)) l.push({ arm, to: 0, t: 0, ang: 0, rank: 0 });
    if (!l.length) return [{ conn: this.conn(a, this.lane(a.e, -a.dir, 0)), w: 1 }]; // zsákutca: megfordul
    return l.map((x) => ({ conn: this.conn(a, this.lane(x.arm.e, x.arm.dir, x.t && two(x) && a.lane !== x.from ? clamp(x.to - x.t, 0, x.nb - 1) : x.to)), w: (x.t === 0 ? 3 : 1) * (1 + x.rank * 0.8) * (Math.abs(x.ang) > 2.3 ? 0.08 : 1) }));
  }
  _exits(a) {
    const all = [], net = this.net;
    for (const arm of a.node.arms) {
      if (arm.e === a.e || arm.e.cls === 'drive' || (net.banned && net.banned(a.e, a.dir, arm.e, arm.dir))) continue;
      const nl = arm.e.spec.lanes.length, probe = this.conn(a, this.lane(arm.e, arm.dir, Math.min(a.lane, nl - 1)));
      const t = probe.ang > 0.6 ? 1 : probe.ang < -0.6 ? -1 : 0;
      const to = t === 1 ? nl - 1 : t === -1 ? 0 : Math.min(a.lane, nl - 1);
      const last = a.e.spec.lanes.length - 1;
      const ok = last === 0 || t === 0 || (t === 1 && a.lane === last) || (t === -1 && a.lane === 0);
      const w = (t === 0 ? 3 : 1) * (1 + (arm.e.rank ?? RANK[arm.e.cls]) * 0.8) * (Math.abs(probe.ang) > 2.3 ? 0.15 : 1);
      all.push({ conn: this.conn(a, this.lane(arm.e, arm.dir, to)), w, ok });
    }
    let l = all.filter((x) => x.ok);
    if (!l.length) l = all;
    if (!l.length && a.e.ow) for (const arm of a.node.arms) if (arm.e !== a.e && net.canGo(arm.e, arm.dir)) l.push({ conn: this.conn(a, this.lane(arm.e, arm.dir, 0)), w: 1 });
    if (!l.length) l = [{ conn: this.conn(a, this.lane(a.e, -a.dir, 0)), w: 1 }]; // zsákutca: megfordul
    return l;
  }

  at(seg, s, dev, o) {
    if (seg.k === 0) return this.net.pose(seg.e, seg.dir, seg.t0 + s, seg.off + dev, o);
    bezS(seg.bz, s, o);
    o.x -= o.tz * dev; o.z += o.tx * dev; o.pitch = 0;
    return o;
  }

  /** Keresztezi-e egymást két átkötő ív (járműszélességgel számolva)? */
  conflict(p, q) {
    if (p.a.e === q.a.e && p.a.dir === q.a.dir) return false;
    const k = p.id < q.id ? p.id + ':' + q.id : q.id + ':' + p.id;
    let v = this.confl.get(k);
    if (v === undefined) {
      v = false; const a = {}, b = {};
      for (let i = 0; i <= 10 && !v; i++) { bezAt(p.bz, i / 10, a); for (let j = 0; j <= 10; j++) { bezAt(q.bz, j / 10, b); if (Math.hypot(a.x - b.x, a.z - b.z) < 2.35) { v = true; break; } } }
      this.confl.set(k, v);
    }
    return v;
  }
}
export { ROAD };
