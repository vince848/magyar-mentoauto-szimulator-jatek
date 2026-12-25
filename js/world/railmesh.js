// Vasúti pálya geometriája: zúzottkő, talpfák, sínek, felsővezeték, vasúti hidak, állomási csarnokok és az útátjárók álló részei.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { HALL, HW } from './railway.js';
import { makeOBB, lerp } from '../core/utils.js';

const BALLAST = rgb(0x8c857b), SLEEPER = rgb(0x6d675f), TOP = rgb(0xb4babd), SIDE = rgb(0x5f4a3b), PANEL = rgb(0x55585a), DECK = rgb(0x7d8582), POLE = rgb(0x7b8486), WIRE = rgb(0x2c3033);
const RED = rgb(0xc8202a), WHITE = rgb(0xf4f4f2), BLACK = rgb(0x1d1f21), GREY = rgb(0x9aa0a3), YELLOW = rgb(0xe6c26a);
const GAUGE = 0.75, SPAN = 6; // felsővezeték-oszlopok távolsága (minta)

export function emitRail(gb, net, rail, l, i) {
  const s0 = i * l.ds, s1 = s0 + l.ds, cuts = [s0], q = {};
  for (const c of l.cross) if (!c.over) for (const x of [c.rs - c.wide, c.rs + c.wide]) if (x > s0 + 0.05 && x < s1 - 0.05) cuts.push(x);
  cuts.push(s1); cuts.sort((a, b) => a - b);
  const at = (p, lat, h) => [p.x - p.tz * lat, p.y + h, p.z + p.tx * lat];
  for (let k = 0; k < cuts.length - 1; k++) {
    const a = cuts[k], b = cuts[k + 1], p = rail.pose(l, a, 0, {}), r = rail.pose(l, b, 0, {}), v0 = a / 4, v1 = b / 4;
    const flat = (lat0, lat1, h, layer, col, uv) => gb.quad(at(p, lat0, h), at(p, lat1, h), at(r, lat1, h), at(r, lat0, h), layer, col, uv, 0, [0, 1, 0]);
    if (rail.paved(l, (a + b) / 2)) {
      flat(-2.1, 2.1, 0.03, L.CONCRETE, PANEL, [0, v0, 1, v1]);
      for (const g of [-GAUGE, GAUGE]) { flat(g - 0.11, g + 0.11, 0.04, L.PLAIN, BLACK); flat(g - 0.045, g + 0.045, 0.052, L.PLAIN, TOP); }
      continue;
    }
    const deck = l.flag[i] || l.flag[i + 1];
    if (deck) {
      flat(-2.5, 2.5, -0.16, L.CONCRETE, DECK, [0, v0, 1, v1]);
      for (const sd of [1, -1]) { const A = at(p, 2.5 * sd, 0.9), B = at(r, 2.5 * sd, 0.9), C = at(r, 2.5 * sd, -1.7), D = at(p, 2.5 * sd, -1.7), w = [v0, 0, v1, 0.6]; gb.quad(A, B, C, D, L.CONCRETE, DECK, w); gb.quad(B, A, D, C, L.CONCRETE, DECK, w); }
      gb.quad(at(p, 2.5, -1.7), at(p, -2.5, -1.7), at(r, -2.5, -1.7), at(r, 2.5, -1.7), L.CONCRETE, DECK, [0, v0, 1, v1]);
      if (k === 0 && i % 4 === 0) gb.box(p.x, -8, p.z, 0.9, 2.2, p.y - 1.6, p.tx, p.tz, L.CONCRETE, rgb(0xaeb0ae));
    } else {
      flat(-1.75, 1.75, -0.15, L.GRAVEL, BALLAST, [0, v0, 0.9, v1]);
      for (const sd of [1, -1]) { const A = at(p, 1.75 * sd, -0.15), B = at(p, 3.1 * sd, -0.95), C = at(r, 3.1 * sd, -0.95), D = at(r, 1.75 * sd, -0.15); if (sd > 0) gb.quad(A, B, C, D, L.GRAVEL, BALLAST, [0, v0, 0.4, v1]); else gb.quad(B, A, D, C, L.GRAVEL, BALLAST, [0, v0, 0.4, v1]); }
    }
    for (let s = Math.ceil(a / 0.95) * 0.95; s < b - 0.1; s += 0.95) { rail.pose(l, s, 0, q); const w = 0.14, e = (lat, d) => [q.x - q.tz * lat + q.tx * d, q.y - 0.1, q.z + q.tx * lat + q.tz * d]; gb.quad(e(-1.3, -w), e(1.3, -w), e(1.3, w), e(-1.3, w), L.CONCRETE, SLEEPER, [0, 0, 0.6, 0.08], 0, [0, 1, 0]); }
    for (const g of [-GAUGE, GAUGE]) {
      flat(g - 0.045, g + 0.045, 0.052, L.PLAIN, TOP);
      for (const sd of [1, -1]) { const A = at(p, g + 0.045 * sd, 0.052), B = at(p, g + 0.045 * sd, -0.12), C = at(r, g + 0.045 * sd, -0.12), D = at(r, g + 0.045 * sd, 0.052); if (sd > 0) gb.quad(A, B, C, D, L.PLAIN, SIDE); else gb.quad(B, A, D, C, L.PLAIN, SIDE); }
    }
  }
  // felsővezeték
  if (i % SPAN) return;
  const p = rail.pose(l, s0, 0, {}), side = l.id % 2 ? 1 : -1, P = at(p, 3.3 * side, 0);
  if (net.roadClear(P[0], P[2], 0.6)) {
    const deck = l.flag[i], base = deck ? at(p, 2.7 * side, 0) : P;
    gb.cyl(base[0], p.y - 1.6, base[2], 0.13, 0.1, p.y + 6.7, 6, L.PLAIN, POLE);
    gb.beam([base[0], p.y + 6.3, base[2]], at(p, 0, 6.15), 0.045, POLE); gb.beam([base[0], p.y + 5.4, base[2]], at(p, 0, 5.5), 0.04, POLE);
  }
  if (i + SPAN > l.n) return;
  const r = rail.pose(l, s0 + SPAN * l.ds, 0, {}), mid = rail.pose(l, s0 + (SPAN / 2) * l.ds, 0, {});
  gb.beam(at(p, 0, 5.45), at(mid, 0, 5.45), 0.018, WIRE); gb.beam(at(mid, 0, 5.45), at(r, 0, 5.45), 0.018, WIRE);
  gb.beam(at(p, 0, 6.15), at(mid, 0, 5.65), 0.018, WIRE); gb.beam(at(mid, 0, 5.65), at(r, 0, 6.15), 0.018, WIRE);
}

/** Az átjáró oszlopai: sorompóhajtómű, fénysorompó, András-kereszt. */
export function emitCrossing(gb, c) {
  for (const g of c.gates) {
    const at = (f, r) => [g.x + g.tx * f - g.tz * r, g.z + g.tz * f + g.tx * r], y = g.y;
    gb.box(g.x, y - 0.5, g.z, 0.24, 0.2, y + 1.25, g.tx, g.tz, L.PLAIN, GREY);
    const [mx, mz] = at(-0.9, 0.35), sx = -g.tz, sz = g.tx; // sx,sz: jobbra
    gb.cyl(mx, y - 0.5, mz, 0.07, 0.07, y + 3.3, 6, L.PLAIN, GREY);
    const fx = mx - g.tx * 0.1, fz = mz - g.tz * 0.1, P = (r, h) => [fx + sx * r, y + h, fz + sz * r];
    // fehér szegélyű fekete lámpatábla
    gb.box(fx + g.tx * 0.03, y + 1.86, fz + g.tz * 0.03, 0.02, 0.5, y + 2.74, g.tx, g.tz, L.PLAIN, WHITE);
    gb.box(fx - g.tx * 0.0, y + 1.92, fz - g.tz * 0.0, 0.03, 0.44, y + 2.68, g.tx, g.tz, L.PLAIN, BLACK);
    // András-kereszt: két ferde, piros végű lap
    for (const d of [1, -1]) {
      const u = 0.62, v = 0.3, A = P(-u, 3.25 - v * d), B = P(u, 3.25 + v * d), t = (k) => [lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)];
      gb.beam(t(0), t(0.22), 0.075, RED); gb.beam(t(0.22), t(0.78), 0.075, WHITE); gb.beam(t(0.78), t(1), 0.075, RED);
    }
  }
}
/** A lámpák helye: két piros felül, fehér alul (a színezést a trains.js végzi). */
export const gateLamps = (g) => { const mx = g.x - g.tx * 0.9 - g.tz * 0.35, mz = g.z - g.tz * 0.9 + g.tx * 0.35, fx = mx - g.tx * 0.145, fz = mz - g.tz * 0.145; g.rot = Math.atan2(-g.tx, -g.tz); return (g.lamps = [[-0.24, 2.44], [0.24, 2.44], [0, 2.1]].map(([r, h]) => ({ x: fx - g.tz * r, y: g.y + h, z: fz + g.tx * r }))); };

/** Végállomási csarnok a vonal végén: ebből indulnak és ide érkeznek a szerelvények. */
export function emitHall(gb, l, k) {
  const d = k ? 1 : -1, x = l.X[k], z = l.Z[k], y = l.Y[k], tx = l.TX[k] * d, tz = l.TZ[k] * d, at = (f, r) => [x + tx * f - tz * r, z + tz * f + tx * r], mid = at(2 + HALL / 2, 0), H = 8.2, dark = rgb(0x2a2b2d);
  for (const r of [HW, -HW]) { const p = at(2 + HALL / 2, r); gb.box(p[0], y - 2, p[1], HALL / 2, 0.35, y + H, tx, tz, L.MODERN, YELLOW, { noTop: true }); const q = at(2 + HALL / 2, r * 0.9); gb.box(q[0], y - 1, q[1], HALL / 2 - 0.3, 0.05, y + H - 0.5, tx, tz, L.PLAIN, dark, { noTop: true }); }
  const back = at(2 + HALL, 0); gb.box(back[0], y - 2, back[1], 0.35, HW + 0.35, y + H, tx, tz, L.MODERN, YELLOW, { noTop: true }); const b2 = at(1.4 + HALL, 0); gb.box(b2[0], y - 1, b2[1], 0.1, HW, y + H - 0.5, tx, tz, L.PLAIN, dark, { noTop: true });
  gb.quad([...[at(2, HW)].flatMap(([a, b]) => [a, y - 0.12, b])], [...[at(2, -HW)].flatMap(([a, b]) => [a, y - 0.12, b])], [...[at(2 + HALL, -HW)].flatMap(([a, b]) => [a, y - 0.12, b])], [...[at(2 + HALL, HW)].flatMap(([a, b]) => [a, y - 0.12, b])], L.CONCRETE, dark, [0, 0, 2, 8], 0, [0, 1, 0]);
  const f = at(2, 0); gb.box(f[0], y + 6.4, f[1], 0.4, HW + 0.35, y + H + 0.6, tx, tz, L.PLAIN, YELLOW, { bottom: true });
  gb.box(mid[0], y + H - 0.4, mid[1], HALL / 2, HW, y + H - 0.1, tx, tz, L.PLAIN, dark, { bottom: true });
  gb.roof(mid[0], y + H, mid[1], HALL / 2, HW, 2.6, tx, tz, 0.05, L.TILE, rgb(0xe0c8b8), 0.6, YELLOW);
}
export const hallAreas = (l) => [0, l.n].map((k) => { const d = k ? 1 : -1, tx = l.TX[k] * d, tz = l.TZ[k] * d; return makeOBB(l.X[k] + tx * (2 + HALL / 2), l.Z[k] + tz * (2 + HALL / 2), HALL / 2 + 1, HW + 1, tx, tz); });
export function hallWalls(l) {
  const out = [];
  for (const k of [0, l.n]) {
    const d = k ? 1 : -1, tx = l.TX[k] * d, tz = l.TZ[k] * d, at = (f, r) => [l.X[k] + tx * f - tz * r, l.Z[k] + tz * f + tx * r];
    for (const r of [HW, -HW]) { const p = at(2 + HALL / 2, r); out.push(makeOBB(p[0], p[1], HALL / 2, 0.4, tx, tz)); }
    const b = at(2 + HALL, 0); out.push(makeOBB(b[0], b[1], 0.4, HW, tx, tz));
  }
  return out;
}
