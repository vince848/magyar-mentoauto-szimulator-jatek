// Az úthálózat 3D geometriája: pályatest, járdák, csomópontok, hidak pályalemeze, alagutak, szalagkorlátok.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { TRAM_LINES } from './mapdata.js';
import { clamp } from '../core/utils.js';

const WHITE = [1, 1, 1], CURB = rgb(0xc9c6bf), RAIL = rgb(0xb9bec4), SKIRT = rgb(0x8d8268);
export const WALK_H = 0.16;

/** Állomáspontok az él mentén: minden szakaszhoz megadja a burkolat rétegét is. */
export function stations(e) {
  const s0 = e.ta, s1 = e.len - e.tb, list = [];
  const marked = (n) => n.arms.length > 2;
  const zebra = e.spec.walk > 0;
  const a = [], b = [];
  if (marked(e.a) && s1 - s0 > 26) { if (zebra) a.push([s0, L.ASPHALT], [s0 + 0.6, L.ZEBRA], [s0 + 3.6, L.ASPHALT], [s0 + 4.5, L.STOP], [s0 + 5.0, -1]); else a.push([s0, L.ASPHALT], [s0 + 0.8, L.STOP], [s0 + 1.3, -1]); }
  else a.push([s0, -1]);
  if (marked(e.b) && s1 - s0 > 26) { if (zebra) b.push([s1 - 5.0, L.STOP], [s1 - 4.5, L.ASPHALT], [s1 - 3.6, L.ZEBRA], [s1 - 0.6, L.ASPHALT], [s1, -1]); else b.push([s1 - 1.3, L.STOP], [s1 - 0.8, L.ASPHALT], [s1, -1]); }
  else b.push([s1, -1]);
  list.push(...a);
  const lo = a[a.length - 1][0] + 0.7, hi = b[0][0] - 0.7;
  for (let i = 0; i <= e.n; i++) {
    const s = i * e.ds; if (s > lo && s < hi) list.push([s, -1]);
    if (i < e.n && e.TX[i] * e.TX[i + 1] + e.TZ[i] * e.TZ[i + 1] < 0.985 && s + e.ds / 2 > lo && s + e.ds / 2 < hi) list.push([s + e.ds / 2, -1]); // éles ívben sűrűbb
  }
  list.push(...b);
  return list;
}

/** Az autópálya szalagkorlátjának darabjai ütközéshez: [{x, z, y, hl, ux, uz}]. Ugyanott van, ahol az emitStrip rajzolja. */
export const RAIL_OFF = 0.35;
/** Másik út úttestére eső helyen nincs korlát (szétágazások). */
const railBlocked = (net, e, x, y, z) => { const o = net.nearest(x, z, 14, y, (q) => q !== e); return !!o && o.d < o.e.spec.half + 0.6; };
export function railPieces(net, e, gaps) {
  const out = []; if (e.cls !== 'highway' || e.spec.walk) return out; const st = stations(e), g = e.spec.half + RAIL_OFF + 0.03;
  for (let i = 0; i < st.length - 1; i++) {
    const sa = st[i][0], sb = st[i + 1][0], mid = (sa + sb) / 2; if (sb - sa < 0.02 || e.flag[clamp(Math.round(mid / e.ds), 0, e.n)]) continue;
    for (const sd of [1, -1]) {
      if (gaps && gaps.some((q) => q.side === sd && mid > q.s0 && mid < q.s1)) continue;
      const p = net.pose(e, 1, sa, g * sd), q = net.pose(e, 1, sb, g * sd), dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
      if (railBlocked(net, e, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2) || railBlocked(net, e, p.x, p.y, p.z) || railBlocked(net, e, q.x, q.y, q.z)) continue;
      out.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, y: (p.y + q.y) / 2, hl: l / 2, ux: dx / l, uz: dz / l });
    }
  }
  return out;
}

export function emitStrip(gb, net, e, A, B, gaps) {
  const [sa, layA] = A, [sb] = B, half = e.spec.half, walk = e.spec.walk;
  if (sb - sa < 0.02) return;
  const p = net.pose(e, 1, sa, 0), q = net.pose(e, 1, sb, 0);
  const at = (o, lat, h) => [o.x - o.tz * lat, o.y + h, o.z + o.tx * lat];
  const v0 = sa / 12, v1 = sb / 12;
  const mid = (sa + sb) / 2, fl = e.flag[clamp(Math.round(mid / e.ds), 0, e.n)];
  let layer = layA < 0 ? e.spec.layer : layA, u0 = 0, u1 = 1;
  if (layer === L.ZEBRA) u1 = (half * 2) / 8;
  if (layer === L.STOP && mid < e.len / 2) { u0 = 1; u1 = 0; }
  gb.quad(at(p, -half, 0), at(p, half, 0), at(q, half, 0), at(q, -half, 0), layer, WHITE, [u0, v0, u1, v1], fl === 2 ? 90.2 : 0, [0, 1, 0]);

  const bridge = fl === 1, tunnel = fl === 2;
  for (const sd of [1, -1]) {
    const F = (o, lat, h) => at(o, lat * sd, h);
    const Q = (a, b, c, d, ...r) => (sd === 1 ? gb.quad(a, b, c, d, ...r) : gb.quad(b, a, d, c, ...r));
    const gap = gaps && gaps.some((g) => g.side === sd && mid > g.s0 && mid < g.s1);
    let edge = half, top = 0;
    if (walk && !gap) {
      Q(F(p, half, 0), F(p, half, WALK_H), F(q, half, WALK_H), F(q, half, 0), L.CONCRETE, CURB, [0, v0 * 3, 0.1, v1 * 3]);
      Q(F(p, half, WALK_H), F(p, half + 0.22, WALK_H), F(q, half + 0.22, WALK_H), F(q, half, WALK_H), L.CONCRETE, CURB, [0, v0 * 3, 0.1, v1 * 3], 0, [0, 1, 0]);
      Q(F(p, half + 0.22, WALK_H), F(p, half + walk, WALK_H), F(q, half + walk, WALK_H), F(q, half + 0.22, WALK_H), L.WALK, WHITE, [0, v0 * 3, walk / 4, v1 * 3], tunnel ? 90.22 : 0, [0, 1, 0]);
      edge = half + walk; top = WALK_H;
    } else if (walk) edge = half;
    if (tunnel) {
      const w = half + walk, H = 5.0, C = 6.6, col = rgb(0xb8b2a4), dark = rgb(0x77736a);
      Q(F(p, w, top), F(p, w, H), F(q, w, H), F(q, w, top), L.STONE, col, [0, v0 * 3, 1.2, v1 * 3], 90.42);
      Q(F(p, w, H), F(p, w * 0.62, C), F(q, w * 0.62, C), F(q, w, H), L.CONCRETE, dark, [0, v0 * 3, 1, v1 * 3], 90.4);
      Q(F(p, w * 0.62, C), F(p, 0, C + 0.5), F(q, 0, C + 0.5), F(q, w * 0.62, C), L.CONCRETE, dark, [0, v0 * 3, 1, v1 * 3], 90.4);
      if (Math.floor(mid / e.ds) % 2 === 0) Q(F(p, w * 0.7, C - 0.45), F(p, w * 0.55, C - 0.12), F(q, w * 0.55, C - 0.12), F(q, w * 0.7, C - 0.45), L.PLAIN, rgb(0xffe2ae), null, 93);
      continue;
    }
    if (bridge) {
      const col = e.bridge === 'szabadsag' ? rgb(0x3f7a58) : e.bridge === 'margit' ? rgb(0xc9b98a) : e.bridge ? rgb(0xb9bdbf) : rgb(0xaeb0ae);
      const w = edge + 0.35, H = top + 1.05;
      Q(F(p, edge, top), F(p, edge, H), F(q, edge, H), F(q, edge, top), L.CONCRETE, col, [0, v0 * 3, 0.3, v1 * 3]);
      Q(F(p, edge, H), F(p, w, H), F(q, w, H), F(q, edge, H), L.CONCRETE, col, [0, 0, 0.1, 1], 0, [0, 1, 0]);
      Q(F(p, w, H), F(p, w, -1.7), F(q, w, -1.7), F(q, w, H), L.CONCRETE, col, [0, v0 * 3, 0.8, v1 * 3]);
      Q(F(p, w, -1.7), F(p, 0, -1.9), F(q, 0, -1.9), F(q, w, -1.7), L.CONCRETE, rgb(0x8f9190), [0, 0, 3, 3]);
      continue;
    }
    if (gap) continue;
    // a rézsű mindig leér a terepig
    const down = (o, lat, h) => { const a = F(o, lat, 0); return Math.min(h, net.geo.groundAt(a[0], a[2]) - o.y - 0.4); };
    if (walk) Q(F(p, edge, top), F(p, edge + 0.15, down(p, edge + 0.15, -0.9)), F(q, edge + 0.15, down(q, edge + 0.15, -0.9)), F(q, edge, top), L.CONCRETE, CURB, [0, v0 * 3, 0.25, v1 * 3]);
    else {
      Q(F(p, half, 0), F(p, half + 1.8, -0.55), F(q, half + 1.8, -0.55), F(q, half, 0), L.GRAVEL, SKIRT, [0, v0 * 4, 0.5, v1 * 4]);
      Q(F(p, half + 1.8, -0.55), F(p, half + 3.6, -2.6), F(q, half + 3.6, -2.6), F(q, half + 1.8, -0.55), L.GRAVEL, SKIRT, [0, v0 * 4, 0.7, v1 * 4]);
      const hp = down(p, half + 3.6, -2.6), hq = down(q, half + 3.6, -2.6); if (Math.min(hp, hq) < -2.65) { const bp = 3.6 + (-2.6 - hp) * 0.5, bq = 3.6 + (-2.6 - hq) * 0.5; Q(F(p, half + 3.6, -2.6), F(p, half + bp, down(p, half + bp, hp)), F(q, half + bq, down(q, half + bq, hq)), F(q, half + 3.6, -2.6), L.GRAVEL, SKIRT, [0, v0 * 4, 1, v1 * 4]); }
      const ra = F(p, half + RAIL_OFF + 0.03, 0), rb = F(q, half + RAIL_OFF + 0.03, 0);
      if (e.cls === 'highway' && ![ra, rb, [(ra[0] + rb[0]) / 2, (ra[1] + rb[1]) / 2, (ra[2] + rb[2]) / 2]].some((c) => railBlocked(net, e, ...c))) {
        const g = half + RAIL_OFF;
        Q(F(p, g, 0.42), F(p, g, 0.78), F(q, g, 0.78), F(q, g, 0.42), L.PLAIN, RAIL, [0, 0, 0.2, 1]);
        Q(F(q, g + 0.05, 0.42), F(q, g + 0.05, 0.78), F(p, g + 0.05, 0.78), F(p, g + 0.05, 0.42), L.PLAIN, RAIL, [0, 0, 0.2, 1]);
        const c = F(p, g + 0.1, 0);
        gb.box(c[0], p.y - 0.5, c[2], 0.06, 0.06, p.y + 0.76, p.tx, p.tz, L.PLAIN, rgb(0x8c9094));
      }
    }
  }
}

function lineHit(px, pz, dx, dz, qx, qz, ex, ez) {
  const den = dx * ez - dz * ex;
  if (Math.abs(den) < 0.12) return null;
  const t = ((qx - px) * ez - (qz - pz) * ex) / den, u = ((qx - px) * dz - (qz - pz) * dx) / den;
  return t > 0 && u > 0 ? [px + dx * t, pz + dz * t] : null;
}

export function armPose(net, a) {
  const e = a.e, s = a.dir === 1 ? e.ta : e.len - e.tb, p = net.pose(e, 1, s, 0);
  return { x: p.x, z: p.z, y: p.y, dx: p.tx * a.dir, dz: p.tz * a.dir };
}

export function emitNode(gb, net, n) {
  const y = n.y, arms = n.arms, m = arms.length;
  const P = arms.map((a) => armPose(net, a));
  if (m === 1) {
    const p = P[0], h = arms[0].e.spec.half, N = 10;
    let prev = null;
    for (let i = 0; i <= N; i++) {
      const a = Math.PI / 2 + (Math.PI * i) / N, c = Math.cos(a) * h, s = Math.sin(a) * h;
      const q = [n.x + p.dx * c - p.dz * s, y, n.z + p.dz * c + p.dx * s];
      if (prev) gb.tri([n.x, y, n.z], q, prev, L.ASPHALT, WHITE, [[0, 0], [1, 0], [1, 1]], 0, [0, 1, 0]);
      prev = q;
    }
    return;
  }
  const uv = (q) => [q[0] / 12, q[2] / 12];
  const fan = (a, b) => gb.tri([n.x, y, n.z], b, a, L.ASPHALT, WHITE, [uv([n.x, 0, n.z]), uv(b), uv(a)], 0, [0, 1, 0]);
  for (let i = 0; i < m; i++) {
    const a = P[i], b = P[(i + 1) % m], sa = arms[i].e.spec, sb = arms[(i + 1) % m].e.spec;
    const bridge = arms[i].e.bridge || arms[(i + 1) % m].e.bridge;
    // a kar bal széle → jobb széle
    fan([a.x + a.dz * sa.half, y, a.z - a.dx * sa.half], [a.x - a.dz * sa.half, y, a.z + a.dx * sa.half]);
    const curve = (wa, wb) => {
      const p0 = [a.x - a.dz * wa, a.z + a.dx * wa], p2 = [b.x + b.dz * wb, b.z - b.dx * wb];
      const c = lineHit(p0[0], p0[1], -a.dx, -a.dz, p2[0], p2[1], -b.dx, -b.dz) || [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2];
      const out = [], N = 7;
      for (let k = 0; k <= N; k++) { const t = k / N, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0], y, u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1]]); }
      return out;
    };
    const inn = curve(sa.half, sb.half), up = (q, h) => [q[0], y + h, q[2]];
    for (let k = 0; k < inn.length - 1; k++) fan(inn[k], inn[k + 1]);
    if (sa.walk || sb.walk) {
      const out = curve(sa.half + sa.walk, sb.half + sb.walk);
      for (let k = 0; k < inn.length - 1; k++) {
        const p0 = inn[k], p1 = inn[k + 1], q0 = out[k], q1 = out[k + 1];
        gb.quad(up(p1, 0), up(p0, 0), up(p0, WALK_H), up(p1, WALK_H), L.CONCRETE, CURB, [0, 0, 1, 0.1]);
        const w = gb.count;
        gb.quad(up(p1, WALK_H), up(p0, WALK_H), up(q0, WALK_H), up(q1, WALK_H), L.WALK, WHITE, [0, 0, 1, 1], 0, [0, 1, 0]);
        [p1, p0, q0, q1].forEach((q, j) => { gb.d[(w + j) * 4] = q[0] / 4; gb.d[(w + j) * 4 + 1] = q[2] / 4; });
        gb.quad(up(q0, WALK_H), up(q0, -0.9), up(q1, -0.9), up(q1, WALK_H), L.CONCRETE, CURB, [0, 0, 1, 0.3]);
        gb.quad(up(q1, WALK_H), up(q1, -0.9), up(q0, -0.9), up(q0, WALK_H), L.CONCRETE, CURB, [0, 0, 1, 0.3]);
      }
    } else if (!bridge) {
      for (let k = 0; k < inn.length - 1; k++) {
        const ex = (q) => { const dx = q[0] - n.x, dz = q[2] - n.z, l = Math.hypot(dx, dz) || 1; return [q[0] + (dx / l) * 1.8, y - 0.55, q[2] + (dz / l) * 1.8]; };
        gb.quad(inn[k + 1], inn[k], ex(inn[k]), ex(inn[k + 1]), L.GRAVEL, SKIRT, [0, 0, 1, 0.5], 0, [0, 1, 0]);
      }
    }
  }
  // villamossínek átvezetése
  for (const [ea, eb] of n.trams || []) {
    const a = P[arms.findIndex((q) => q.e === ea)], b = P[arms.findIndex((q) => q.e === eb)];
    if (!a || !b) continue;
    for (const c of [-1.75, 1.75]) for (const o of [-0.72, 0.72]) {
      const off = c + o, N = 10;
      const A = [a.x + a.dz * off, a.z - a.dx * off], B = [b.x - b.dz * off, b.z + b.dx * off];
      const k = Math.hypot(B[0] - A[0], B[1] - A[1]) * 0.36;
      let prev = null;
      for (let i = 0; i <= N; i++) {
        const t = i / N, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        const x = w[0] * A[0] + w[1] * (A[0] - a.dx * k) + w[2] * (B[0] - b.dx * k) + w[3] * B[0];
        const z = w[0] * A[1] + w[1] * (A[1] - a.dz * k) + w[2] * (B[1] - b.dz * k) + w[3] * B[1];
        if (prev) {
          const dx = x - prev[0], dz = z - prev[1], l = Math.hypot(dx, dz) || 1, rx = (-dz / l), rz = dx / l;
          for (const [hw, h, col] of [[0.12, 0.02, rgb(0x2c2b2b)], [0.05, 0.03, rgb(0xc4c7cc)]])
            gb.quad([prev[0] - rx * hw, y + h, prev[1] - rz * hw], [prev[0] + rx * hw, y + h, prev[1] + rz * hw], [x + rx * hw, y + h, z + rz * hw], [x - rx * hw, y + h, z - rz * hw], L.PLAIN, col, null, 0, [0, 1, 0]);
        }
        prev = [x, z];
      }
    }
  }
}

/** A villamosvonalak élsorozatai, és a csomóponti sínpárok. */
export function resolveTrams(net) {
  const lines = TRAM_LINES.map((l) => {
    const nodes = l.p.map((k) => net.byKey[k]), edges = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      // a két névleges csomópont közé automatikus csomópontok is eshetnek
      let cur = nodes[i], prev = null, guard = 0;
      while (cur !== nodes[i + 1] && guard++ < 12) {
        const opts = cur.edges.filter((e) => e.cls === 'tram' && e !== prev);
        const tgt = nodes[i + 1];
        opts.sort((p, q) => { const f = (e) => { const o = e.a === cur ? e.b : e.a; return Math.hypot(o.x - tgt.x, o.z - tgt.z); }; return f(p) - f(q); });
        const e = opts[0];
        if (!e) throw new Error('Villamosvonal megszakad: ' + cur.key);
        edges.push({ e, dir: e.a === cur ? 1 : -1 });
        cur = e.a === cur ? e.b : e.a; prev = e;
      }
    }
    return { ...l, edges };
  });
  for (const l of lines)
    for (let i = 0; i < l.edges.length - 1; i++) {
      const A = l.edges[i], B = l.edges[i + 1], n = A.dir === 1 ? A.e.b : A.e.a;
      n.trams = n.trams || [];
      if (!n.trams.some(([p, q]) => (p === A.e && q === B.e) || (p === B.e && q === A.e))) n.trams.push([A.e, B.e]);
    }
  return lines;
}
