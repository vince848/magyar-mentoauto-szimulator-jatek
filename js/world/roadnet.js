// Úthálózat: gráfépítés a térképadatokból, magassági vonalvezetés, útvonalkeresés (A*).
import { ROAD } from '../config.js';
import { NODES, ROADS, TOWNS, townById } from './mapdata.js';
import { clamp, lerp, smoothstep, rng, SpatialHash, wrapAngle } from '../core/utils.js';
import { segDist } from './geography.js';

const STEP = 8;
const STREETS = ['Kossuth Lajos utca', 'Petőfi Sándor utca', 'Rákóczi út', 'Széchenyi utca', 'Ady Endre utca', 'Arany János utca',
  'Dózsa György út', 'Bem József utca', 'Bartók Béla út', 'Deák Ferenc utca', 'Jókai Mór utca', 'Mikszáth Kálmán utca'];

function spline(pts) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const n = Math.max(1, Math.ceil(len / STEP));
    // centripetális jellegű érintők, hogy ne legyen túllövés egyenlőtlen közöknél
    const la = Math.hypot(p1.x - p0.x, p1.z - p0.z) || len, lb = Math.hypot(p3.x - p2.x, p3.z - p2.z) || len;
    const m1 = [((p2.x - p1.x) / len) * 0.5 + ((p1.x - p0.x) / la) * 0.5, ((p2.z - p1.z) / len) * 0.5 + ((p1.z - p0.z) / la) * 0.5];
    const m2 = [((p2.x - p1.x) / len) * 0.5 + ((p3.x - p2.x) / lb) * 0.5, ((p2.z - p1.z) / len) * 0.5 + ((p3.z - p2.z) / lb) * 0.5];
    if (i === 0) { m1[0] = (p2.x - p1.x) / len; m1[1] = (p2.z - p1.z) / len; }
    if (i === pts.length - 2) { m2[0] = (p2.x - p1.x) / len; m2[1] = (p2.z - p1.z) / len; }
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
      out.push({ x: a * p1.x + b * len * m1[0] + c * p2.x + d * len * m2[0], z: a * p1.z + b * len * m1[1] + c * p2.z + d * len * m2[1], node: k === 0 ? p1.node : null });
    }
  }
  const l = pts[pts.length - 1];
  out.push({ x: l.x, z: l.z, node: l.node });
  return out;
}

export class RoadNet {
  constructor(geo) {
    this.geo = geo;
    this.nodes = [];
    this.byKey = {};
    this.raw = [];
    this._collect();
    this._intersect();
    this._finalize();
  }

  _node(key, x, z, extra) {
    if (key && this.byKey[key]) return this.byKey[key];
    const n = { id: this.nodes.length, key, x, z, y: 0, edges: [], ...extra };
    this.nodes.push(n);
    if (key) this.byKey[key] = n;
    return n;
  }

  _town(t, idx) {
    const r = rng(1000 + idx * 77), c = Math.cos(t.rot), s = Math.sin(t.rot);
    t.grid = [];
    for (let j = 0; j < t.nz; j++)
      for (let i = 0; i < t.nx; i++) {
        const u = (i - (t.nx - 1) / 2) * t.sp + r.range(-7, 7), v = (j - (t.nz - 1) / 2) * t.sp + r.range(-7, 7);
        const out = [i === 0 ? -1 : i === t.nx - 1 ? 1 : 0, j === 0 ? -1 : j === t.nz - 1 ? 1 : 0];
        const n = this._node(`${t.id}:${i}:${j}`, t.c[0] + u * c - v * s, t.c[1] + u * s + v * c, { town: t });
        n.out = [out[0] * c - out[1] * s, out[0] * s + out[1] * c];
        n.boundary = out[0] !== 0 || out[1] !== 0;
        t.grid.push(n);
      }
    const mi = Math.floor((t.nx - 1) / 2), mj = Math.floor((t.nz - 1) / 2);
    t.center = t.grid[mj * t.nx + mi];
    const add = (a, b, main, k) => this.raw.push({ a, b, c: main && t.nx * t.nz >= 9 ? 'avenue' : 'street', n: STREETS[(k * 5 + idx * 3) % STREETS.length], pts: spline([a, b]), town: t });
    for (let j = 0; j < t.nz; j++)
      for (let i = 0; i < t.nx; i++) {
        const n = t.grid[j * t.nx + i];
        if (i < t.nx - 1) add(n, t.grid[j * t.nx + i + 1], j === mj, j);
        if (j < t.nz - 1) add(n, t.grid[(j + 1) * t.nx + i], i === mi, 7 + i);
      }
    if (t.j) {
      const J = this._node(`~${t.id}`, t.c[0] + t.j[0], t.c[1] + t.j[1], { town: t, junction: true });
      const e = this._gate(t, J);
      this.raw.push({ a: J, b: e.n, c: 'avenue', n: `${t.name}, bekötőút`, pts: spline([{ x: J.x, z: J.z, node: J }, e.w, { x: e.n.x, z: e.n.z, node: e.n }]), town: t });
    }
  }
  /** A városi rács legalkalmasabb szélső csomópontja egy kívülről érkező út számára. */
  _gate(t, from) {
    let best = null, bs = Infinity;
    for (const n of t.grid) {
      if (!n.boundary) continue;
      const dx = from.x - n.x, dz = from.z - n.z, d = Math.hypot(dx, dz), ol = Math.hypot(n.out[0], n.out[1]);
      const cos = (dx * n.out[0] + dz * n.out[1]) / (d * ol);
      const s = d + (1 - cos) * 220 + (n.gated || 0) * 160;
      if (s < bs) { bs = s; best = n; }
    }
    best.gated = (best.gated || 0) + 1;
    const ol = Math.hypot(best.out[0], best.out[1]);
    return { n: best, w: { x: best.x + (best.out[0] / ol) * 55, z: best.z + (best.out[1] / ol) * 55, node: null } };
  }

  _collect() {
    for (const [k, [x, z]] of Object.entries(NODES)) this._node(k, x, z, { city: true });
    TOWNS.forEach((t, i) => this._town(t, i));
    for (const rd of ROADS) for (const [k, [x, z]] of Object.entries(rd.at || {})) this._node('@' + k, x, z);
    for (const rd of ROADS) {
      const legs = [[]];
      const cur = () => legs[legs.length - 1];
      rd.p.forEach((p, i) => {
        if (Array.isArray(p)) return cur().push({ x: p[0], z: p[1], node: null });
        if (p[0] === '@') {
          const n = this.byKey[p];
          return cur().push({ x: n.x, z: n.z, node: n });
        }
        if (p[0] === '~') {
          const t = townById[p.slice(1)];
          if (rd.c === 'highway') { const n = this.byKey[p]; return cur().push({ x: n.x, z: n.z, node: n }); }
          const near = (q) => (Array.isArray(q) ? { x: q[0], z: q[1] } : q[0] === '~' ? { x: townById[q.slice(1)].c[0], z: townById[q.slice(1)].c[1] } : this.byKey[q]);
          if (i > 0) { const g = this._gate(t, near(rd.p[i - 1])); cur().push(g.w, { x: g.n.x, z: g.n.z, node: g.n }); }
          if (i < rd.p.length - 1) {
            const g = this._gate(t, near(rd.p[i + 1]));
            if (i > 0) legs.push([]);
            cur().push({ x: g.n.x, z: g.n.z, node: g.n }, g.w);
          }
          return;
        }
        const n = this.byKey[p[0] === '!' ? '~' + p.slice(1) : p]; // '!' = a város elkerülő csomópontja
        if (!n) throw new Error('Ismeretlen csomópont: ' + p);
        cur().push({ x: n.x, z: n.z, node: n });
      });
      for (const leg of legs) {
        const l = leg[leg.length - 1];
        if (!l.node) l.node = this._node(null, l.x, l.z, { border: rd.end });
        const pts = spline(leg);
        let start = 0;
        for (let i = 1; i < pts.length; i++)
          if (pts[i].node) {
            this.raw.push({ a: pts[start].node, b: pts[i].node, c: rd.c, n: rd.n, pts: pts.slice(start, i + 1), bridge: rd.bridge, tunnel: rd.tunnel });
            start = i;
          }
      }
    }
  }

  /** Csomópont nélküli kereszteződések felbontása. */
  _intersect() {
    for (let iter = 0; iter < 60; iter++) {
      const hash = new SpatialHash(40), segs = [];
      this.raw.forEach((e, ei) => {
        for (let i = 0; i < e.pts.length - 1; i++) {
          const p = e.pts[i], q = e.pts[i + 1], s = { e, ei, i, p, q };
          segs.push(s);
          hash.insert(s, Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z));
        }
      });
      const cuts = new Map(), busy = new Set();
      for (const s of segs) {
        if (busy.has(s.e)) continue;
        hash.query(Math.min(s.p.x, s.q.x), Math.min(s.p.z, s.q.z), Math.max(s.p.x, s.q.x), Math.max(s.p.z, s.q.z), (o) => {
          if (o.ei <= s.ei || busy.has(o.e) || busy.has(s.e)) return;
          const d1x = s.q.x - s.p.x, d1z = s.q.z - s.p.z, d2x = o.q.x - o.p.x, d2z = o.q.z - o.p.z;
          const den = d1x * d2z - d1z * d2x;
          if (Math.abs(den) < 1e-9) return;
          const t = ((o.p.x - s.p.x) * d2z - (o.p.z - s.p.z) * d2x) / den, u = ((o.p.x - s.p.x) * d1z - (o.p.z - s.p.z) * d1x) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) return;
          const x = s.p.x + d1x * t, z = s.p.z + d1z * t;
          const shared = [s.e.a, s.e.b].find((n) => n === o.e.a || n === o.e.b);
          if (shared && Math.hypot(shared.x - x, shared.z - z) < 16) return;
          let node = [s.e.a, s.e.b, o.e.a, o.e.b].find((n) => Math.hypot(n.x - x, n.z - z) < 24);
          if (!node) node = this._node(null, x, z, { auto: true, city: Math.hypot(x, z) < 1700 });
          busy.add(s.e); busy.add(o.e);
          if (node !== s.e.a && node !== s.e.b) cuts.set(s.e, { i: s.i, node });
          if (node !== o.e.a && node !== o.e.b) cuts.set(o.e, { i: o.i, node });
        });
      }
      if (iter === 0) {
        // T-csatlakozások: szabad végű csomópont egy másik út mentén
        const deg = new Map();
        for (const e of this.raw) for (const n of [e.a, e.b]) deg.set(n, (deg.get(n) || 0) + 1);
        for (const [n, d] of deg) {
          if (d !== 1 || n.border) continue;
          let best = null, bd = 14;
          hash.query(n.x - 14, n.z - 14, n.x + 14, n.z + 14, (s) => {
            if (s.e.a === n || s.e.b === n || busy.has(s.e)) return;
            const [dist] = segDist(n.x, n.z, s.p.x, s.p.z, s.q.x, s.q.z);
            if (dist < bd) { bd = dist; best = s; }
          });
          if (best) { busy.add(best.e); cuts.set(best.e, { i: best.i, node: n }); }
        }
      }
      if (!cuts.size) break;
      const next = [];
      for (const e of this.raw) {
        const c = cuts.get(e);
        if (!c) { next.push(e); continue; }
        const mid = { x: c.node.x, z: c.node.z, node: c.node };
        const far = (p) => Math.hypot(p.x - mid.x, p.z - mid.z) > 3;
        next.push({ ...e, b: c.node, pts: [...e.pts.slice(0, c.i + 1).filter((p, k) => k === 0 || far(p)), mid] });
        next.push({ ...e, a: c.node, pts: [mid, ...e.pts.slice(c.i + 1).filter((p, k, arr) => k === arr.length - 1 || far(p))] });
      }
      this.raw = next;
    }
  }

  /** Éles törések kisimítása: 4 m-es pontsoron addig lazít, amíg a legkisebb ívsugár el nem éri a 14 métert. */
  _smooth(pts) { let more = true; for (let i = 0; i < 12 && more; i++) [pts, more] = this._relax(pts); return pts; }
  _relax(pts) {
    let bent = false; const P = [{ x: pts[0].x, z: pts[0].z }];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], m = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 4));
      if (i < pts.length - 1 && P.length > 1 && Math.hypot(b.x - P[P.length - 1].x, b.z - P[P.length - 1].z) < 2.5) continue; // összetorlódott pont
      for (let k = 1; k <= m; k++) P.push({ x: lerp(a.x, b.x, k / m), z: lerp(a.z, b.z, k / m) });
    }
    const n = P.length - 1;
    for (let it = 0; it < 60; it++) {
      const mv = new Uint8Array(n + 1); let any = false;
      for (let i = 1; i < n; i++) {
        const ax = P[i].x - P[i - 1].x, az = P[i].z - P[i - 1].z, bx = P[i + 1].x - P[i].x, bz = P[i + 1].z - P[i].z, k = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
        if (k > (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 28) { any = bent = true; for (let j = Math.max(1, i - 2); j <= Math.min(n - 1, i + 2); j++) mv[j] = 1; }
      }
      if (!any) break;
      const Q = P.map((p, i) => (mv[i] ? { x: p.x * 0.5 + (P[i - 1].x + P[i + 1].x) * 0.25, z: p.z * 0.5 + (P[i - 1].z + P[i + 1].z) * 0.25 } : p));
      for (let i = 1; i < n; i++) P[i] = Q[i];
    }
    return [P, bent];
  }
  _finalize() {
    this.edges = this.raw.map((e, id) => {
      if (e.c === 'country' || e.c === 'street' || e.c === 'avenue') e.pts = this._smooth(e.pts);
      const cum = [0];
      for (let i = 1; i < e.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(e.pts[i].x - e.pts[i - 1].x, e.pts[i].z - e.pts[i - 1].z));
      const len = cum[cum.length - 1], n = Math.max(2, Math.round(len / STEP));
      const X = new Float32Array(n + 1), Z = new Float32Array(n + 1);
      let k = 0;
      for (let i = 0; i <= n; i++) {
        const s = (len * i) / n;
        while (k < cum.length - 2 && cum[k + 1] < s) k++;
        const t = clamp((s - cum[k]) / (cum[k + 1] - cum[k] || 1), 0, 1);
        X[i] = lerp(e.pts[k].x, e.pts[k + 1].x, t); Z[i] = lerp(e.pts[k].z, e.pts[k + 1].z, t);
      }
      const edge = { id, a: e.a, b: e.b, cls: e.c, spec: ROAD[e.c], name: e.n, n, len, ds: len / n, X, Z, Y: new Float32Array(n + 1), flag: new Uint8Array(n + 1), bridge: e.bridge, tunnel: e.tunnel, town: e.town };
      // simított érintők
      edge.TX = new Float32Array(n + 1); edge.TZ = new Float32Array(n + 1);
      for (let i = 0; i <= n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
        edge.TX[i] = dx / l; edge.TZ[i] = dz / l;
      }
      return edge;
    });
    this.raw = null;
    for (const e of this.edges) { e.a.edges.push(e); e.b.edges.push(e); }
    this.nodes = this.nodes.filter((n) => n.edges.length);
    this.nodes.forEach((n, i) => (n.id = i));
    this._junctions();
    this.hash = new SpatialHash(40);
    for (const e of this.edges)
      for (let i = 0; i < e.n; i++) {
        const m = e.spec.half + e.spec.walk + 1;
        this.hash.insert({ e, i }, Math.min(e.X[i], e.X[i + 1]) - m, Math.min(e.Z[i], e.Z[i + 1]) - m, Math.max(e.X[i], e.X[i + 1]) + m, Math.max(e.Z[i], e.Z[i + 1]) + m);
      }
  }

  /** Csomópontok geometriája: az élek levágása úgy, hogy a széleik ne metsszék egymást. */
  _junctions() {
    for (const n of this.nodes) {
      n.arms = n.edges.map((e, k) => { // az önmagába visszatérő út két külön karral csatlakozik
        const dir = e.a === n && !(e.b === n && n.edges.indexOf(e) < k) ? 1 : -1, i = dir === 1 ? 0 : e.n, j = clamp(i + dir * 2, 0, e.n);
        const dx = e.X[j] - n.x, dz = e.Z[j] - n.z, l = Math.hypot(dx, dz) || 1;
        return { e, dir, dx: dx / l, dz: dz / l, ang: Math.atan2(dz, dx), trim: 0 };
      });
      n.arms.sort((p, q) => p.ang - q.ang);
      const m = n.arms.length;
      n.maxHalf = Math.max(n.rnd ? n.rnd + 4 : 0, ...n.arms.map((a) => a.e.spec.half));
      if (m === 1) { n.arms[0].trim = 0; continue; }
      for (let i = 0; i < m; i++) {
        const p = n.arms[i], q = n.arms[(i + 1) % m];
        let th = q.ang - p.ang;
        if (th <= 0) th += Math.PI * 2;
        const wp = p.e.spec.half, wq = q.e.spec.half;
        let tp = 2, tq = 2;
        if (th < 2.9) {
          const s = Math.max(Math.sin(th), 0.2), c = Math.cos(th);
          tp = (wq + wp * c) / s; tq = (wp + wq * c) / s;
        } else if (Math.abs(wp - wq) > 0.5) { tp = tq = 5; }
        const add = m > 2 ? 3.2 : 1.5;
        p.trim = Math.max(p.trim, tp + add); q.trim = Math.max(q.trim, tq + add);
      }
      for (const a of n.arms) a.trim = clamp(n.rnd ? Math.max(a.trim, n.rnd + 5.5) : a.trim, 2, Math.min(a.e.spec.fast || a.e.cls === 'country' ? 95 : 48, a.e.len * 0.42));
    }
    for (const e of this.edges) {
      e.ta = e.a.arms.find((r) => r.e === e && r.dir === 1).trim;
      e.tb = e.b.arms.find((r) => r.e === e && r.dir === -1).trim;
    }
  }

  /** Több csomópont közti kitöltő burkolat magassága: a körülötte futó utak szintjét követi, nem a (néha messze lévő) saját csomópontjáét. Azon kívül null. */
  _fillHeight(n, x, z) {
    const near = (q) => { let ok = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [ax, az] = q[i], [bx, bz] = q[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) ok = !ok; const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 0.3) return true; } return ok; };
    if (!n.fill.some(near)) return null; const B = new Map(); this.hash.query(x - 16, z - 16, x + 16, z + 16, ({ e, i }) => { if (e.flag[i] === 2) return; const ax = e.X[i], az = e.Z[i], dx = e.X[i + 1] - ax, dz = e.Z[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.max(0, Math.hypot(x - ax - dx * t, z - az - dz * t) - e.spec.half * 0.95), h = lerp(e.Y[i], e.Y[i + 1], t), b = B.get(e); if (Math.abs(h - n.y) < 2 && (!b || d < b[0])) B.set(e, [d, h]); });
    let W = 0, S = 0; for (const [d, h] of B.values()) { const w = 1 / (0.03 + d * d); W += w; S += w * h; } return W ? S / W : null;
  }
  /** A csomópont felszíne: sík, vagy a karok emelkedéséhez simuló felület. */
  nodeHeight(n, x, z) {
    if (n.fill) { const h = this._fillHeight(n, x, z); if (h !== null) return h; }
    if (n.flat === undefined) { n.flat = !n.fill; for (const a of n.arms) for (let i = 0; i <= a.e.n; i++) { const k = a.dir === 1 ? i : a.e.n - i; if (Math.abs(a.e.Y[k] - n.y) > 0.015) n.flat = false; if (i * a.e.ds >= a.trim) break; } }
    if (n.flat) return n.y; let W = 0, S = 0;
    for (const a of n.arms) {
      const { e, dir, trim } = a, h = e.spec.half; let bd = 1e9, by = n.y, bs = 0;
      for (let i = 0; i < e.n; i++) {
        if (i && i * e.ds >= trim) break; const k = dir === 1 ? i : e.n - i, j = k + dir, ax = e.X[k], az = e.Z[k], dx = e.X[j] - ax, dz = e.Z[j] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, Math.min(1, trim / e.ds - i)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < bd) { bd = d; by = lerp(e.Y[k], e.Y[j], t); bs = (i + t) * e.ds; }
      }
      const o = Math.max(0, bd - h * 0.95), u = trim > 0.1 ? bs / trim : 0, w = (1 + 60 * u * u * u * u) / (0.03 + o * o); W += w; S += w * by;
    }
    return S / W;
  }

  /** Magassági vonalvezetés. flats: {e, s0, s1} vízszintes szakaszok; overs: {e, s, y, half} felüljárók (vasút fölött). */
  elevate(flats = [], overs = []) {
    const g = this.geo;
    const nat = (x, z) => Math.max(6.4, g.naturalAt(x, z));
    for (const n of this.nodes) {
      let s = 0;
      for (const [dx, dz] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) s += nat(n.x + dx, n.z + dz);
      n.y = s / 5;
      if (g.shoreAt(n.x, n.z) < 10) n.y = Math.max(n.y, 9);
    }
    // a telkek (benzinkút, kórház) előtt az út vízszintes: a szintkülönbségre csak a maradék hossz jut
    const flatLen = new Map(); for (const f of flats) flatLen.set(f.e, (flatLen.get(f.e) || 0) + f.s1 - f.s0 + 2 * f.e.ds);
    const slopeOf = (e) => (e.cls === 'highway' ? 0.055 : e.cls === 'street' || e.cls === 'country' ? 0.095 : 0.07);
    for (let k = 0; k < 220; k++)
      for (const e of this.edges) {
        const lim = slopeOf(e) * 0.8 * Math.max(3, e.len - e.ta - e.tb - 8 - (flatLen.get(e) || 0)), d = e.b.y - e.a.y;
        if (Math.abs(d) > lim) { const c = (Math.abs(d) - lim) * 0.5 * Math.sign(d); e.a.y += c * 0.9; e.b.y -= c * 0.9; }
      }
    for (const e of this.edges) {
      const n = e.n, Y = e.Y, max = slopeOf(e) * 1.15 * e.ds;
      const fa = Math.min(n - 1, Math.ceil((e.ta + 3) / e.ds)), fb = Math.max(fa, n - Math.ceil((e.tb + 3) / e.ds));
      for (let i = 0; i <= n; i++) {
        const t = clamp((i - fa) / Math.max(1, fb - fa), 0, 1), base = lerp(e.a.y, e.b.y, t);
        if (e.tunnel) Y[i] = base;
        else if (e.bridge) Y[i] = base + 3.6 * Math.pow(Math.sin(Math.PI * t), 1.5);
        else {
          let s = 0, w = 0;
          for (let k = -4; k <= 4; k++) { const q = clamp(i + k, 0, n); s += nat(e.X[q], e.Z[q]); w++; }
          Y[i] = s / w;
          if (g.shoreAt(e.X[i], e.Z[i]) < 6) Y[i] = Math.max(Y[i], 10.5);
        }
      }
      const pin = () => {
        for (let i = 0; i <= fa; i++) Y[i] = e.a.y;
        for (let i = fb; i <= n; i++) Y[i] = e.b.y;
      };
      const fl = flats.filter((f) => f.e === e).map((f) => [Math.max(fa, Math.floor(f.s0 / e.ds)), Math.min(fb, Math.ceil(f.s1 / e.ds))]);
      const up = overs.filter((o) => o.e === e).map((o) => [clamp(Math.floor((o.s - o.half) / e.ds), 0, n), clamp(Math.ceil((o.s + o.half) / e.ds), 0, n), o.y]);
      if (!e.tunnel && !e.bridge) {
        pin();
        for (let it = 0; it < 14; it++) {
          for (let i = fa + 1; i < fb; i++) Y[i] = clamp(Y[i], Y[i - 1] - max, Y[i - 1] + max);
          for (let i = fb - 1; i > fa; i--) Y[i] = clamp(Y[i], Y[i + 1] - max, Y[i + 1] + max);
          for (let i = fa + 1; i < fb; i++) Y[i] = (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4;
          for (const [p, q] of fl) if (q > p) { let s = 0; for (let i = p; i <= q; i++) s += Y[i]; s /= q - p + 1; const a = Math.max(e.a.y - (p - fa) * max, e.b.y - (fb - q) * max), b = Math.min(e.a.y + (p - fa) * max, e.b.y + (fb - q) * max); s = a <= b ? clamp(s, a, b) : (a + b) / 2; for (let i = p; i <= q; i++) Y[i] = s; }
          for (const [p, q, y] of up) for (let i = p; i <= q; i++) Y[i] = Math.max(Y[i], y);
          pin();
        }
        // felhajtók: a felüljáróhoz elegendő hosszú, egyenletes emelkedő
        for (const [p, q, y] of up) { for (let i = p; i <= q; i++) Y[i] = Math.max(Y[i], y); for (let i = q + 1; i < fb; i++) Y[i] = Math.max(Y[i], y - (i - q) * max); for (let i = p - 1; i > fa; i--) Y[i] = Math.max(Y[i], y - (p - i) * max); }
      } else pin();
      for (let i = 0; i <= n; i++) {
        const h = g.naturalAt(e.X[i], e.Z[i]);
        if (h < Y[i] - 2.4 && g.shoreAt(e.X[i], e.Z[i]) < 14) e.flag[i] = 1;
        else if (e.tunnel && h > Y[i] + 8.5) e.flag[i] = 2;
      }
      for (const [p, q] of up) for (let i = p; i <= q; i++) e.flag[i] = 1;
    }
  }

  strips() {
    const out = [];
    for (const e of this.edges)
      for (let i = 0; i < e.n; i++) {
        if (e.flag[i] || e.flag[i + 1]) continue;
        out.push({ ax: e.X[i], az: e.Z[i], ay: e.Y[i], bx: e.X[i + 1], bz: e.Z[i + 1], by: e.Y[i + 1], flat: e.spec.half + e.spec.walk + e.spec.carve, core: e.spec.half + e.spec.walk });
      }
    for (const n of this.nodes) out.push({ ax: n.x, az: n.z, ay: n.y, bx: n.x + 0.1, bz: n.z, by: n.y, flat: n.maxHalf + 16, core: n.maxHalf });
    return out;
  }

  // ───────── lekérdezések ─────────
  /** Póz az él mentén. dir=1: a→b. off: oldaltávolság jobbra. */
  pose(e, dir, s, off, out = {}) {
    let f = clamp((dir === 1 ? s : e.len - s) / e.ds, 0, e.n - 1e-4);
    const i = Math.floor(f), t = f - i;
    let tx = lerp(e.TX[i], e.TX[i + 1], t), tz = lerp(e.TZ[i], e.TZ[i + 1], t);
    const l = Math.hypot(tx, tz) || 1;
    tx = (tx / l) * dir; tz = (tz / l) * dir;
    // görbült (Hermite) köztes pont, hogy a kanyar ne sokszög legyen
    const g = t * (1 - t) * e.ds, g0 = g * (1 - t), g1 = g * t, w = t * t * (3 - 2 * t);
    out.x = lerp(e.X[i], e.X[i + 1], w) + g0 * e.TX[i] - g1 * e.TX[i + 1] - tz * off;
    out.z = lerp(e.Z[i], e.Z[i + 1], w) + g0 * e.TZ[i] - g1 * e.TZ[i + 1] + tx * off;
    out.y = lerp(e.Y[i], e.Y[i + 1], t);
    out.tx = tx; out.tz = tz;
    out.pitch = ((e.Y[i + 1] - e.Y[i]) / e.ds) * dir;
    return out;
  }

  /** Legközelebbi útszakasz. y megadásakor az adott szinthez közelit részesíti előnyben. */
  nearest(x, z, max = 40, y = null, filter = null) {
    let best = null, bd = max;
    this.hash.query(x - max, z - max, x + max, z + max, ({ e, i }) => {
      if (filter && !filter(e)) return;
      const ax = e.X[i], az = e.Z[i], dx = e.X[i + 1] - ax, dz = e.Z[i + 1] - az, L2 = dx * dx + dz * dz;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1);
      const px = ax + dx * t, pz = az + dz * t;
      let d = Math.hypot(x - px, z - pz);
      if (y !== null) d += Math.max(0, Math.abs(lerp(e.Y[i], e.Y[i + 1], t) - y) - 2.5) * 3;
      if (d < bd) {
        bd = d;
        const L = Math.sqrt(L2);
        best = { e, i, t, s: (i + t) * e.ds, lat: ((x - px) * -dz + (z - pz) * dx) / L, d, y: lerp(e.Y[i], e.Y[i + 1], t), flag: t < 0.5 ? e.flag[i] : e.flag[i + 1] };
      }
    });
    return best;
  }

  /** Melyik út burkolatán van a pont (a megadott magasság közelében)? Több közül a legmagasabb rendűé: így rajzolódik ki is. */
  carriage(x, z, y, m = 0, skip = null, at = 0) { // skip: ennek az útnak az at hely körüli darabja nem számít
    let best = null, bh = 0; const r = m + 0.5; this.hash.query(x - r, z - r, x + r, z + r, ({ e, i }) => {
      if ((e === skip && Math.abs(i * e.ds - at) < 32) || e.flag[i] === 2 || (best && (best.rank > e.rank || (best.rank === e.rank && best.id > e.id)))) return; const ax = e.X[i], az = e.Z[i], dx = e.X[i + 1] - ax, dz = e.Z[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), h = lerp(e.Y[i], e.Y[i + 1], t), w = e.spec.half + m, u = x - ax - dx * t, v = z - az - dz * t;
      if (u * u + v * v < w * w && Math.abs(h - y) < 2.2) { best = e; bh = h; }
    }); return best && { e: best, y: bh };
  }
  /** Egymás fölött futó utak közül az, amelyiknek a pályája a pontnál van, és szintben a legközelebb esik y-hoz. */
  deckAt(x, z, y) {
    let best = null, bd = 1.6; this.hash.query(x, z, x, z, ({ e, i }) => {
      const ax = e.X[i], az = e.Z[i], dx = e.X[i + 1] - ax, dz = e.Z[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz), h = lerp(e.Y[i], e.Y[i + 1], t), k = Math.abs(h - y) + d * 0.01;
      if (d > e.spec.half + e.spec.walk + 0.1 || k > bd) return; bd = k; best = { e, i, t, s: (i + t) * e.ds, lat: ((x - px) * -dz + (z - pz) * dx) / (Math.hypot(dx, dz) || 1), d, y: h, flag: t < 0.5 ? e.flag[i] : e.flag[i + 1] };
    }); return best;
  }
  onRoad(x, z, y, m = 0) { return !!this.carriage(x, z, y, m); }

  /** Igaz, ha a pont egyetlen út burkolatára/járdájára sem esik rá. */
  isClear(x, z, margin = 0) {
    return !(this.rail && !this.rail.isClear(x, z, margin)) && !(this.tram && !this.tram.isClear(x, z, margin)) && this.roadClear(x, z, margin);
  }
  roadClear(x, z, margin = 0) {
    return !this.hash.query(x - 1, z - 1, x + 1, z + 1, ({ e, i }) => {
      const [d] = segDist(x, z, e.X[i], e.Z[i], e.X[i + 1], e.Z[i + 1]);
      return d < e.spec.half + Math.max(e.spec.walk, e.spec.wl || 0) + margin ? true : undefined;
    });
  }

  /** Az alagutak meghosszabbítása a kapuzatig (a terep bevágása után). */
  extendTunnels() {
    this.portals = [];
    for (const e of this.edges) {
      if (!e.tunnel) continue;
      let i0 = -1, i1 = -1;
      for (let i = 0; i <= e.n; i++) if (e.flag[i] === 2) { if (i0 < 0) i0 = i; i1 = i; }
      if (i0 < 0) continue;
      const k = Math.ceil(12 / e.ds);
      const a = Math.max(1, i0 - k), b = Math.min(e.n - 1, i1 + k);
      for (let i = a; i <= b; i++) e.flag[i] = 2;
      e.tun = { s0: a * e.ds, s1: b * e.ds };
      this.portals.push({ e, s: a * e.ds, dir: 1, in: (i0 - a) * e.ds }, { e, s: b * e.ds, dir: -1, in: (b - i1) * e.ds });
    }
  }

  /**
   * A* két útközeli pont között. from/to: {e, s}; hx,hz: a jármű iránya (a megfordulás büntetéséhez).
   * Eredmény: {steps:[{e,dir}], pts:[{x,y,z,step}], len, time}
   */
  route(from, to, hx = 0, hz = 0) {
    const E = this.edges, speed = (e) => e.spec.speed * (e.cls === 'highway' ? 0.85 : 0.75);
    if (from.e === to.e && Math.abs(from.s - to.s) > 0.1) {
      const dir = to.s > from.s ? 1 : -1;
      return this._trace([{ e: from.e, dir, s0: dir === 1 ? from.s : from.e.len - from.s, s1: dir === 1 ? to.s : to.e.len - to.s }]);
    }
    const N = this.nodes.length, G = new Float64Array(N).fill(Infinity), prev = new Array(N), done = new Uint8Array(N);
    const heap = [];
    const push = (n, g) => {
      const f = g + Math.hypot(n.x - tx, n.z - tz) / 31;
      let i = heap.length;
      heap.push([f, n.id]);
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[c], heap[i]] = [heap[i], heap[c]]; i = c;
        }
      }
      return top;
    };
    const tp = this.pose(to.e, 1, to.s, 0), tx = tp.x, tz = tp.z;
    const fp = this.pose(from.e, 1, from.s, 0), along = hx * fp.tx + hz * fp.tz;
    const ca = from.s / speed(from.e) + (along > 0.2 ? 9 : 0), cb = (from.e.len - from.s) / speed(from.e) + (along < -0.2 ? 9 : 0);
    G[from.e.a.id] = ca; prev[from.e.a.id] = { e: from.e, dir: -1, start: true }; push(from.e.a, ca);
    if (cb < G[from.e.b.id]) { G[from.e.b.id] = cb; prev[from.e.b.id] = { e: from.e, dir: 1, start: true }; push(from.e.b, cb); }
    let bestT = Infinity, endN = null;
    while (heap.length) {
      const [f, id] = pop();
      if (f >= bestT) break;
      if (done[id]) continue;
      done[id] = 1;
      const n = this.nodes[id];
      if (n === to.e.a) { const c = G[id] + to.s / speed(to.e); if (c < bestT) { bestT = c; endN = n; } }
      if (n === to.e.b) { const c = G[id] + (to.e.len - to.s) / speed(to.e); if (c < bestT) { bestT = c; endN = n; } }
      for (const e of n.edges) {
        if (e.shut && e.known && e !== to.e) continue;
        const m = e.a === n ? e.b : e.a;
        const pe = prev[id] && prev[id].e;
        const g = G[id] + e.len / speed(e) + 1.2 + (pe && pe.name !== e.name ? 1.5 : 0) + (pe === e ? 12 : 0);
        if (g < G[m.id]) { G[m.id] = g; prev[m.id] = { e, dir: e.a === n ? 1 : -1, from: n }; push(m, g); }
      }
    }
    if (!endN) return null;
    const steps = [];
    let n = endN;
    for (; ;) {
      const p = prev[n.id];
      if (p.start) { steps.unshift({ e: p.e, dir: p.dir, s0: p.dir === 1 ? from.s : from.e.len - from.s, s1: p.e.len }); break; }
      steps.unshift({ e: p.e, dir: p.dir, s0: 0, s1: p.e.len });
      n = p.from;
    }
    const dir = to.e.a === endN ? 1 : -1;
    steps.push({ e: to.e, dir, s0: 0, s1: dir === 1 ? to.s : to.e.len - to.s });
    return this._trace(steps);
  }

  _trace(steps) {
    const pts = [];
    let len = 0, time = 0;
    steps.forEach((st, si) => {
      const { e, dir } = st;
      const off = e.spec.lanes.length > 1 ? (e.spec.lanes[0] + e.spec.lanes[1]) / 2 : e.spec.lanes[0];
      const t0 = si === 0 ? 0 : dir === 1 ? e.ta : e.tb, t1 = si === steps.length - 1 ? 0 : dir === 1 ? e.tb : e.ta;
      let s = st.s0 + t0;
      const end = st.s1 - t1;
      st.i0 = pts.length;
      for (; s < end; s += 6) { const p = this.pose(e, dir, s, off); pts.push({ x: p.x, y: p.y, z: p.z, step: si }); }
      const p = this.pose(e, dir, Math.max(end, st.s0), off);
      pts.push({ x: p.x, y: p.y, z: p.z, step: si });
      st.i1 = pts.length - 1;
      time += Math.max(0, st.s1 - st.s0) / (e.spec.speed * 0.8) + 1.5;
    });
    // fordulások lekerekítése a csomópontokban
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[i + 1];
      p.i = out.length;
      out.push(p);
      if (q && q.step !== p.step) {
        const a = pts[i - 1] || p, b = pts[i + 2] || q, L = Math.hypot(q.x - p.x, q.z - p.z);
        if (L > 6) {
          const la = Math.hypot(p.x - a.x, p.z - a.z) || 1, lb = Math.hypot(b.x - q.x, b.z - q.z) || 1, k = L * 0.4;
          const c1x = p.x + ((p.x - a.x) / la) * k, c1z = p.z + ((p.z - a.z) / la) * k, c2x = q.x - ((b.x - q.x) / lb) * k, c2z = q.z - ((b.z - q.z) / lb) * k;
          const n = Math.ceil(L / 5);
          for (let j = 1; j < n; j++) {
            const t = j / n, u = 1 - t, w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
            out.push({ x: w0 * p.x + w1 * c1x + w2 * c2x + w3 * q.x, y: lerp(p.y, q.y, t), z: w0 * p.z + w1 * c1z + w2 * c2z + w3 * q.z, step: p.step });
          }
        }
      }
    }
    let acc = 0;
    out.forEach((p, i) => { if (i) acc += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z); p.d = acc; });
    len = acc;
    // kanyarutasítások
    const turns = [];
    for (let i = 0; i < steps.length - 1; i++) {
      const A = steps[i], B = steps[i + 1];
      const pa = this.pose(A.e, A.dir, A.e.len - (A.dir === 1 ? A.e.tb : A.e.ta), 0), pb = this.pose(B.e, B.dir, B.dir === 1 ? B.e.ta : B.e.tb, 0);
      const ang = wrapAngle(Math.atan2(pb.tz, pb.tx) - Math.atan2(pa.tz, pa.tx)); // + = jobbra
      const node = A.dir === 1 ? A.e.b : A.e.a;
      const at = out.findIndex((p) => p.step === i + 1);
      turns.push({ ang: A.e === B.e ? Math.PI : ang, d: out[Math.max(0, at)].d - 4, name: B.e.name, node, straightName: A.e.name });
    }
    return { steps, pts: out, len, time, turns };
  }

  /** Élek a pont környezetéből. */
  edgesNear() { return this.edges; }
  /** Az élen ebben az irányban szabad-e közlekedni? */
  canGo(e, dir) { return !e.ow || dir === 1; }

  /** Két csomópontot összekötő él. */
  between(a, b) {
    return a.edges.find((e) => (e.a === a && e.b === b) || (e.b === a && e.a === b));
  }
}
export { smoothstep };
