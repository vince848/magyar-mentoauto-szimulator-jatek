// Vasútvonalak nyomvonala, magassági vonalvezetése és a szintbeni útátjárók.
import { RAILS } from './mapdata.js';
import { clamp, lerp, SpatialHash, makeOBB } from '../core/utils.js';
import { segDist } from './geography.js';

const STEP = 8;
export const HALL = 34, HW = 4.6; // a végállomás csarnokának hossza és fél szélessége
export const RAIL_HALF = 2.6;          // a zúzottkő ágyazat fél szélessége
export const BAR = 9.5;                // a sorompó távolsága a vágánytengelytől az út mentén

function smooth(pts) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(1, Math.ceil(len / 6)), la = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || len, lb = Math.hypot(p3[0] - p2[0], p3[1] - p2[1]) || len;
    const m = (a, b, l) => [(a[0] - b[0]) / l, (a[1] - b[1]) / l], d = m(p2, p1, len), e = i ? m(p1, p0, la) : d, f = i < pts.length - 2 ? m(p3, p2, lb) : d;
    const m1 = [(d[0] + e[0]) / 2, (d[1] + e[1]) / 2], m2 = [(d[0] + f[0]) / 2, (d[1] + f[1]) / 2];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, g = t3 - t2;
      out.push([a * p1[0] + b * len * m1[0] + c * p2[0] + g * len * m2[0], a * p1[1] + b * len * m1[1] + c * p2[1] + g * len * m2[1]]);
    }
  }
  out.push(pts[pts.length - 1]); return out;
}

/** A végállomás csarnoka nem érhet útra: a vonal addig rövidül, amíg a csarnok helye szabad. */
function trimEnds(q, net) {
  const free = (p, o) => { const l = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1, tx = (p[0] - o[0]) / l, tz = (p[1] - o[1]) / l; for (let f = 0; f <= HALL + 6; f += 4) for (const r of [-HW - 2, 0, HW + 2]) if (!net.roadClear(p[0] + tx * f - tz * r, p[1] + tz * f + tx * r, 1)) return false; return true; };
  for (const end of [0, 1]) { if (end) q.reverse(); let i = 0; while (i < q.length * 0.2 && i < 70 && !free(q[i], q[i + 2])) i++; if (free(q[i], q[i + 2])) q.splice(0, i); if (end) q.reverse(); }
  return q;
}

export class Railway {
  constructor(net, geo) {
    this.net = net; this.geo = geo; this.crossings = [];
    this.lines = RAILS.map((r, id) => {
      const q = trimEnds(smooth(r.p), net), cum = [0];
      for (let i = 1; i < q.length; i++) cum.push(cum[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
      const len = cum[cum.length - 1], n = Math.round(len / STEP), X = new Float32Array(n + 1), Z = new Float32Array(n + 1), TX = new Float32Array(n + 1), TZ = new Float32Array(n + 1);
      for (let i = 0, k = 0; i <= n; i++) { const s = (len * i) / n; while (k < cum.length - 2 && cum[k + 1] < s) k++; const t = clamp((s - cum[k]) / (cum[k + 1] - cum[k] || 1), 0, 1); X[i] = lerp(q[k][0], q[k + 1][0], t); Z[i] = lerp(q[k][1], q[k + 1][1], t); }
      for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1; TX[i] = dx / l; TZ[i] = dz / l; }
      return { id, name: r.n, kind: r.k, len, n, ds: len / n, X, Z, TX, TZ, Y: new Float32Array(n + 1), flag: new Uint8Array(n + 1), cross: [] };
    });
    this.hash = new SpatialHash(40);
    for (const l of this.lines) for (let i = 0; i < l.n; i++) this.hash.insert({ l, i }, Math.min(l.X[i], l.X[i + 1]) - 6, Math.min(l.Z[i], l.Z[i + 1]) - 6, Math.max(l.X[i], l.X[i + 1]) + 6, Math.max(l.Z[i], l.Z[i + 1]) + 6);
    this._cross();
  }

  /** Metszések az utakkal: szintbeni átjáró, autópályánál felüljáró. */
  _cross() {
    for (const e of this.net.edges) for (let i = 0; i < e.n; i++) {
      const ax = e.X[i], az = e.Z[i], d1x = e.X[i + 1] - ax, d1z = e.Z[i + 1] - az, seen = new Set();
      this.hash.query(Math.min(ax, e.X[i + 1]), Math.min(az, e.Z[i + 1]), Math.max(ax, e.X[i + 1]), Math.max(az, e.Z[i + 1]), ({ l, i: j }) => {
        const key = l.id * 1e5 + j; if (seen.has(key)) return; seen.add(key);
        const d2x = l.X[j + 1] - l.X[j], d2z = l.Z[j + 1] - l.Z[j], den = d1x * d2z - d1z * d2x; if (Math.abs(den) < 1e-6) return;
        const t = ((l.X[j] - ax) * d2z - (l.Z[j] - az) * d2x) / den, u = ((l.X[j] - ax) * d1z - (l.Z[j] - az) * d1x) / den;
        if (t < 0 || t >= 1 || u < 0 || u >= 1) return;
        const s = (i + t) * e.ds, rs = (j + u) * l.ds, sin = Math.abs(den) / (Math.hypot(d1x, d1z) * Math.hypot(d2x, d2z));
        const c = { id: this.crossings.length, e, s, l, rs, sin, x: ax + d1x * t, z: az + d1z * t, over: e.cls === 'highway', free: Math.min(s - e.ta, e.len - e.tb - s), state: 0, arm: 0, armV: 0, broken: [false, false], t: 0 };
        // a vágány ferdesége miatt a sorompó az út mentén távolabb kerül
        c.bar = BAR + (e.spec.half * Math.sqrt(1 - sin * sin)) / Math.max(0.5, sin) * 0.8;
        const w = e.spec.half + e.spec.walk + 0.6; c.wide = w / Math.max(0.5, sin); c.ext = Math.max(4.4, (w * Math.sqrt(1 - sin * sin)) / Math.max(0.5, sin) + 3);
        this.crossings.push(c); l.cross.push(c); (e.cross ||= []).push(c);
      });
    }
    for (const l of this.lines) l.cross.sort((a, b) => a.rs - b.rs);
    this.level = this.crossings.filter((c) => !c.over);
  }
  /** Az utak magassági vonalvezetéséhez: vízszintes szakasz az átjárónál. */
  flats() { return this.level.map((c) => ({ e: c.e, s0: c.s - 14, s1: c.s + 14 })); }
  /** Felüljárók: az út a vágány fölé emelkedik. */
  overs() { const g = this.geo; return this.crossings.filter((c) => c.over).map((c) => ({ e: c.e, s: c.s, y: Math.max(7, g.naturalAt(c.x, c.z)) + 7.4, half: Math.min(40, 9 / Math.max(0.3, c.sin) + 10.4 * Math.sqrt(1 - c.sin * c.sin) / Math.max(0.3, c.sin)) + 2 })); }

  /** Magasságok: a terepet követi kis eséssel, az átjárókban pontosan az út szintjén. */
  elevate() {
    const g = this.geo, max = 0.032;
    for (const l of this.lines) {
      const Y = l.Y, pin = new Map();
      for (let i = 0; i <= l.n; i++) { let s = 0, w = 0; for (let k = -10; k <= 10; k++) { const q = clamp(i + k, 0, l.n); s += Math.max(6.6, g.naturalAt(l.X[q], l.Z[q])); w++; } Y[i] = s / w; if (g.shoreAt(l.X[i], l.Z[i]) < 6) Y[i] = Math.max(Y[i], 9.5); }
      for (const c of l.cross) { const y = c.over ? Math.max(7, g.naturalAt(c.x, c.z)) : this.net.pose(c.e, 1, c.s, 0).y, i = Math.round(c.rs / l.ds), r = c.over ? 1 : Math.ceil((c.wide + 1) / l.ds); for (let k = -r; k <= r; k++) pin.set(clamp(i + k, 0, l.n), y); }
      // a rögzített pontokból induló, megengedett esésű burkológörbék; szűk helyen a szükséges legkisebb esés
      const ps = [...pin.entries()].sort((a, b) => a[0] - b[0]), lo = new Float32Array(l.n + 1).fill(-1e4), hi = new Float32Array(l.n + 1).fill(1e4);
      for (let i = 0; i <= l.n; i++) {
        let k = 0; while (k < ps.length && ps[k][0] < i) k++;
        const a = ps[k - 1], b = ps[k], q = a && b ? Math.max(max * l.ds, (Math.abs(b[1] - a[1]) / Math.max(1, b[0] - a[0])) * 1.02) : max * l.ds;
        for (const p of [a, b]) if (p) { const d = Math.abs(p[0] - i) * q; lo[i] = Math.max(lo[i], p[1] - d); hi[i] = Math.min(hi[i], p[1] + d); }
      }
      const lim = max * l.ds, hold = () => { for (let i = 0; i <= l.n; i++) Y[i] = clamp(Y[i], lo[i], Math.max(lo[i], hi[i])); };
      for (let it = 0; it < 40; it++) {
        hold();
        for (let i = 1; i <= l.n; i++) Y[i] = clamp(Y[i], Y[i - 1] - lim, Y[i - 1] + lim);
        for (let i = l.n - 1; i >= 0; i--) Y[i] = clamp(Y[i], Y[i + 1] - lim, Y[i + 1] + lim);
        for (let i = 1; i < l.n; i++) Y[i] = (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4;
      }
      hold();
      for (let i = 0; i <= l.n; i++) if (g.naturalAt(l.X[i], l.Z[i]) < Y[i] - 2.4 && g.shoreAt(l.X[i], l.Z[i]) < 12) l.flag[i] = 1;
    }
    for (const c of this.crossings) { c.y = this.net.pose(c.e, 1, c.s, 0).y; this._place(c); }
  }
  /** Sorompók helye: menetirány szerint mindig az út jobb oldalán, tehát a két fél átlósan szemben. */
  _place(c) {
    if (c.over) return;
    const h = c.e.spec.half; c.gates = [1, -1].map((dir) => {
      const s = (dir === 1 ? c.s : c.e.len - c.s) - c.bar, p = this.net.pose(c.e, dir, s, h + 0.55), arm = h + 0.55 - 0.35; // a tengelyig ér
      return { dir, s, x: p.x, y: p.y, z: p.z, tx: p.tx, tz: p.tz, arm, obb: makeOBB(p.x + p.tz * arm / 2, p.z - p.tx * arm / 2, arm / 2, 0.12, -p.tz, p.tx) };
    });
  }

  strips() {
    const out = [];
    for (const l of this.lines) for (let i = 0; i < l.n; i++) if (!l.flag[i] && !l.flag[i + 1]) out.push({ ax: l.X[i], az: l.Z[i], ay: l.Y[i] - 0.12, bx: l.X[i + 1], bz: l.Z[i + 1], by: l.Y[i + 1] - 0.12, flat: 6.5, core: 2.2 });
    // a végállomási csarnokok helye
    for (const l of this.lines) for (const [i, d] of [[0, -1], [l.n, 1]]) out.push({ ax: l.X[i], az: l.Z[i], ay: l.Y[i] - 0.12, bx: l.X[i] + l.TX[i] * d * 38, bz: l.Z[i] + l.TZ[i] * d * 38, by: l.Y[i] - 0.12, flat: 9 });
    return out;
  }
  /** Burkolt-e a vágány az adott helyen (szintbeni átjáró az úttesten és a járdán át)? */
  paved(l, s) { return l.cross.some((c) => !c.over && Math.abs(c.rs - s) < c.wide); }
  pose(l, s, off = 0, o = {}) {
    const f = clamp(s / l.ds, 0, l.n - 1e-4), i = f | 0, t = f - i; let tx = lerp(l.TX[i], l.TX[i + 1], t), tz = lerp(l.TZ[i], l.TZ[i + 1], t); const q = Math.hypot(tx, tz) || 1; tx /= q; tz /= q;
    o.x = lerp(l.X[i], l.X[i + 1], t) - tz * off; o.z = lerp(l.Z[i], l.Z[i + 1], t) + tx * off; o.y = lerp(l.Y[i], l.Y[i + 1], t); o.tx = tx; o.tz = tz; o.pitch = (l.Y[i + 1] - l.Y[i]) / l.ds; return o;
  }
  isClear(x, z, margin = 0) {
    for (const l of this.lines) for (const [i, d] of [[0, -1], [l.n, 1]]) { const dx = x - l.X[i], dz = z - l.Z[i], u = (dx * l.TX[i] + dz * l.TZ[i]) * d, w = Math.abs(-dx * l.TZ[i] + dz * l.TX[i]); if (u > -2 && u < 38 + margin && w < 7.5 + margin) return false; }
    return !this.hash.query(x - margin, z - margin, x + margin, z + margin, ({ l, i }) => (segDist(x, z, l.X[i], l.Z[i], l.X[i + 1], l.Z[i + 1])[0] < RAIL_HALF + 1.4 + margin ? true : undefined));
  }
  nearest(x, z, max = 30) {
    let best = null, bd = max;
    this.hash.query(x - max, z - max, x + max, z + max, ({ l, i }) => { const [d, t] = segDist(x, z, l.X[i], l.Z[i], l.X[i + 1], l.Z[i + 1]); if (d < bd) { bd = d; best = { l, s: (i + t) * l.ds, d, i, y: lerp(l.Y[i], l.Y[i + 1], t) }; } });
    return best;
  }
}
