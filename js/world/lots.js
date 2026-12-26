// Kórházi és mentőállomási telkek: elhelyezés az úthálózat mentén és épületgeometria.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { HOSPITALS, STATION_AT, townById, polar } from './mapdata.js';
import { clamp, makeOBB } from '../core/utils.js';
import { STATION_NAME, walkOn } from '../config.js';
import { BP } from '../terkep.js';
import { BpData } from './bpadat.js';
import { listCampuses } from './korhaz.js';
import { stations } from './roadmesh.js';

function frame(net, e, s, side) {
  const p = net.pose(e, 1, s, 0);
  const vx = -p.tz * side, vz = p.tx * side; // kifelé az úttól
  return { ux: p.tx, uz: p.tz, vx, vz, x0: p.x + vx * e.spec.half, z0: p.z + vz * e.spec.half };
}
export const lotPoint = (l, u, v) => [l.x0 + l.ux * u + l.vx * v, l.z0 + l.uz * u + l.vz * v];

/** Benzinkutak (mindegyik mellett kapus autómosó). Szám = közeli pont, szöveg = település. */
const SERVICE_AT = [
  polar(780, -61), polar(1250, -20), polar(1000, 35), polar(1250, 56), polar(1600, -40), polar(1600, 17), [-900, -400], [-690, 850], [-490, -1300], [-960, 520], [-225, 1420], [-1000, 985],
  'csepel', 'lorinc', 'rakoske', 'erd', 'budaors', 'solymar', 'pomaz', 'szentendre', 'dunakeszi', 'vac', 'godollo', 'vecses', 'szigetszm', 'esztergom', 'gyor', 'tatabanya', 'fehervar', 'veszprem', 'siofok', 'keszthely',
  'szombathely', 'zala', 'kanizsa', 'kaposvar', 'pecs', 'szekszard', 'dunaujvaros', 'baja', 'kecskemet', 'szeged', 'bekescsaba', 'szolnok', 'cegled', 'jasz', 'debrecen', 'nyiregyhaza', 'miskolc', 'eger', 'gyongyos', 'salgotarjan', 'sopron',
];
/** A töltő- és mosóhelyek a telken belül: u: az út mentén, v: az úttól befelé. */
export const SERVICE = { w: 66, d: 31, pump: { u: -16, v: 6.6, hu: 5.2, hv: 2.0 }, wash: { u: 13, v: 17.5, hu: 3.4, hv: 1.4 }, tunnel: { u: 13, v: 17.5, hl: 6.6, hw: 2.35, h: 3.9 } };

function place(net, geo, taken, at, w, d) {
  let best = null, bs = -Infinity;
  const FAR = BP ? 420 : 260;
  for (const e of net.edgesNear(at[0], at[1], FAR)) {
    if (e.spec.walk < 1 || e.bridge || e.tunnel) continue;
    const lo = e.ta + w / 2 + 6, hi = e.len - e.tb - w / 2 - 6;
    if (hi < lo) continue;
    // a keresett ponthoz legközelebbi hely az élen
    let s = lo, sd = Infinity;
    for (let i = 0; i <= e.n; i++) {
      const q = clamp(i * e.ds, lo, hi), p = net.pose(e, 1, q, 0), dd = Math.hypot(p.x - at[0], p.z - at[1]);
      if (dd < sd) { sd = dd; s = q; }
    }
    if (sd > FAR) continue;
    let steep = 0; if (BP) { let a = Infinity, b = -Infinity, up = 0; for (let i = Math.floor((s - w / 2 - 8) / e.ds); i <= Math.ceil((s + w / 2 + 8) / e.ds); i++) { const k = clamp(i, 0, e.n); a = Math.min(a, e.Y[k]); b = Math.max(b, e.Y[k]); up |= e.flag[k]; } if (up || b - a > 2.6) continue; const m = (a + b) / 2, la = s - w / 2 - 4 - e.ta, lb = e.len - e.tb - s - w / 2 - 4, Y = (q) => net.pose(e, 1, q, 0).y; steep = Math.max(0, Math.abs(Y(e.ta) - m) - 0.15 - 0.05 * la, Math.abs(Y(e.len - e.tb) - m) - 0.15 - 0.05 * lb); } // a vízszintes telek és a kereszteződés közt is elférjen a szintkülönbség
    for (const side of [1, -1]) {
      if (walkOn(e.spec, side) < 1) continue;
      const f = frame(net, e, s, side), l = { e, s, side, w, d, ...f };
      let free = 40, hs = [];
      for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const v of [0.35, 0.7, 1]) {
        const [x, z] = lotPoint(l, u * w, v * d);
        const nr = net.nearest(x, z, 60, null, (o) => o !== e);
        if (nr) free = Math.min(free, nr.d - nr.e.spec.half - nr.e.spec.walk);
        if (geo.shoreAt(x, z) < 8 || (net.rail && !net.rail.isClear(x, z, 3))) free = -99;
        hs.push(geo.naturalAt(x, z));
      }
      const c = lotPoint(l, 0, d / 2), obb = makeOBB(c[0], c[1], w / 2 + 2, d / 2 + 1, f.ux, f.uz);
      if (free < 2 || taken.some((t) => Math.hypot(t.x - obb.x, t.z - obb.z) < t.r + obb.r)) continue;
      const slope = Math.max(...hs) - Math.min(...hs);
      const score = -sd - steep * 2000 - slope * 6 + Math.min(free, 25);
      if (score > bs) { bs = score; best = { ...l, obb }; }
    }
  }
  if (!best) throw new Error('Nincs hely a teleknek');
  taken.push(best.obb);
  return best;
}

export function placeLots(net, geo) {
  const taken = [], lots = [];
  if (BP) { const L = listCampuses(net); lots.push(...L); taken.push(...L.map((l) => ({ ...l.obb, r: 90 }))); } else {
  const st = place(net, geo, taken, STATION_AT, 48, 40);
  lots.push(Object.assign(st, { type: 'station', name: STATION_NAME, zone: { u: 5, v: 15 } }));
  for (const h of HOSPITALS) {
    const at = h.at || [townById[h.town].center.x, townById[h.town].center.z];
    let l; try { l = place(net, geo, taken, at, h.big ? 62 : 54, 48); } catch (x) { if (!BP) throw x; (net.lost ||= []).push(h.name); continue; }
    lots.push(Object.assign(l, { type: 'hospital', name: h.name, id: h.id, child: h.child, tint: h.color, big: h.big, zone: { u: -4, v: 15 } }));
  }
  }
  for (const a of BP ? BpData.land.meta.fuel : SERVICE_AT) {
    const at = typeof a === 'string' ? [townById[a].c[0], townById[a].c[1]] : a;
    try { lots.push(Object.assign(place(net, geo, taken, at, SERVICE.w, SERVICE.d), { type: 'service', name: 'Benzinkút és autómosó', zone: { u: SERVICE.pump.u, v: SERVICE.pump.v } })); } catch { /* itt nincs elég hely, a többi kút pótolja */ }
  }
  return lots;
}

export function finishLot(net, l) {
  l.y = net.pose(l.e, 1, l.s, 0).y;
  const [x, z] = lotPoint(l, l.zone.u, l.zone.v);
  l.zx = x; l.zz = z;
  // a behajtó addig tart, amíg az (esetleg ívben futó) út a telek előtt halad
  const at = (s, w = 0) => { const p = net.pose(l.e, 1, s, l.side * (l.e.spec.half + w)), dx = p.x - l.x0, dz = p.z - l.z0; return [dx * l.ux + dz * l.uz, dx * l.vx + dz * l.vz, p.y - l.y]; }, end = (dir) => { let s = l.s; for (; Math.abs(s - l.s) < l.w; s += dir * 0.25) { const [u, v] = at(s + dir * 0.25); if (Math.abs(u) > l.w / 2 || v < -walkOn(l.e.spec, l.side)) break; } return s; };
  l.gap = { side: l.side, s0: end(-1), s1: end(1) };
  l.front = () => { const st = stations(l.e).map((q) => q[0]).filter((s) => s >= l.gap.s0 - 0.03 && s <= l.gap.s1 + 0.03); return { edge: st.map((s) => at(s)), ends: [l.gap.s0, l.gap.s1].map((s) => at(s, walkOn(l.e.spec, l.side))) }; }; // az út szélének pontjai a telek felől: [u, v, magasság], és a két járdavég külső sarka
}
export function lotStrip(l) {
  const a = lotPoint(l, -l.w / 2 + 8, l.d / 2), b = lotPoint(l, l.w / 2 - 8, l.d / 2);
  return { ax: a[0], az: a[1], ay: l.y, bx: b[0], bz: b[1], by: l.y, flat: l.d / 2 + 8, core: l.d / 2 + 3 };
}

/** Telek geometriája; obstacles: ütközőtestek listája. */
export function emitLot(gb, l, net) {
  const y = l.y, P = (u, v, h = 0) => { const p = lotPoint(l, u, v); return [p[0], y + h, p[1]]; };
  const flip = l.side === -1;
  const flat = (u0, v0, u1, v1, h, layer, col, uv) => {
    const a = P(u0, v0, h), b = P(u1, v0, h), c = P(u1, v1, h), d = P(u0, v1, h);
    if (flip) gb.quad(a, b, c, d, layer, col, uv, 0, [0, 1, 0]); else gb.quad(b, a, d, c, layer, col, uv, 0, [0, 1, 0]);
  };
  const box = (u, v, hl, hw, h0, h1, layer, col, o) => { const p = lotPoint(l, u, v); gb.box(p[0], y + h0, p[1], hl, hw, y + h1, l.ux, l.uz, layer, col, o); };
  const W = l.w / 2, white = [1, 1, 1];
  const { edge: F, ends: [K0, K1] } = l.front(), c0 = Math.max(0, F[0][1]), c1 = Math.max(0, F[F.length - 1][1]), V = Math.max(0, ...F.map((q) => q[1])) + 1.5, E = F[F.length - 1], at0 = [Math.max(-W - 2, Math.min(F[0][0], K0[0])), clamp(K0[1], c0 - 0.4, V - 0.1), 0.02], at1 = [Math.min(W + 2, Math.max(E[0], K1[0])), clamp(K1[1], c1 - 0.4, V - 0.1), 0.02], line = [...(at0[0] > -W ? [[-W, c0, 0.02]] : []), at0, ...F, at1, ...(at1[0] < W ? [[W, c1, 0.02]] : [])];
  flat(-W, V, W, l.d, 0.02, L.ASPHALT, white, [0, V / 12, l.w / 12, l.d / 12]);
  for (let i = 0; i < line.length - 1; i++) { // a telek eleje pontosan az úttest széléhez illeszkedik, ívben is
    const p = line[i], q = line[i + 1]; if (Math.abs(q[0] - p[0]) < 0.01) continue; const a = P(...p), b = P(...q), c = P(clamp(q[0], -W, W), V, 0.02), d = P(clamp(p[0], -W, W), V, 0.02), uv = [(p[0] + W) / 12, p[1] / 12, (q[0] + W) / 12, V / 12];
    if (flip) gb.quad(a, b, c, d, L.ASPHALT, white, uv, 0, [0, 1, 0]); else gb.quad(b, a, d, c, L.ASPHALT, white, uv, 0, [0, 1, 0]);
  }
  // támfal a telek szélén, ha a környező terep mélyebben van
  const g = net.geo, wall = (u0, v0, u1, v1) => { const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 6); for (let i = 0; i < n; i++) { const a = P(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n), b = P(u0 + ((u1 - u0) * (i + 1)) / n, v0 + ((v1 - v0) * (i + 1)) / n), lo = (p) => [p[0], Math.min(p[1] - 0.6, g.groundAt(p[0], p[2]) - 0.6), p[2]], up = (p) => [p[0], p[1] + 0.02, p[2]], q = [lo(a), lo(b), up(b), up(a)], d = (y - Math.min(q[0][1], q[1][1])) / 4; if (flip) q.reverse(); gb.quad(...q, L.STONE, [0.9, 0.88, 0.84], flip ? [0, d, 1.5, 0] : [0, 0, 1.5, d]); } };
  wall(-W, c0, -W, l.d); wall(-W, l.d, W, l.d); wall(W, l.d, W, c1); if (F[0][0] > -W + 0.05) wall(F[0][0], c0, -W, c0); if (F[F.length - 1][0] < W - 0.05) wall(W, c1, F[F.length - 1][0], c1);
  const bay = (u, v, hu, hv, col) => { for (const [a, b, c, d] of [[-hu, -hv, hu, -hv + 0.15], [-hu, hv - 0.15, hu, hv], [-hu, -hv, -hu + 0.15, hv], [hu - 0.15, -hv, hu, hv]]) flat(u + a, v + b, u + c, v + d, 0.04, L.PLAIN, col, null); };
  if (l.type === 'service') { emitService(gb, l, { P, flat, box, bay, y }); return; }
  if (l.type === 'station') {
    // garázsépület négy kapuval, kétszintes irodai szárnnyal
    const fl = (w, h) => [0, 0, Math.max(1, Math.round(w / 6)), 1];
    box(-5, 31, 17, 7, 0, 5.4, L.GARAGE, rgb(0xfff4d8), { top: L.GRAVEL, uv: fl });
    box(18, 31, 6, 7, 0, 10.2, L.MODERN, rgb(0xf6e7b0), { top: L.GRAVEL, uv: (w, h) => [0, 0, Math.round(w / 3.2) / 4, Math.round(h / 3.4) / 4], seed: 3 });
    box(-5, 23.9, 17, 0.25, 4.5, 5.9, L.PLAIN, rgb(0xffd21a));
    box(-5, 23.6, 17, 0.1, 4.85, 5.15, L.PLAIN, rgb(0x0f7a3e));
    for (let i = 0; i < 4; i++) bay(-17 + i * 8 + (i > 1 ? 0 : 0), 15, 2.4, 4.6, rgb(0xffd21a));
    bay(l.zone.u + 0, 15, 2.4, 4.6, rgb(0xffffff));
    box(21.5, 12, 0.12, 0.12, 0, 11, L.PLAIN, rgb(0xdddddd)); // zászlórúd
    box(20.7, 12, 0.75, 0.03, 9.9, 10.4, L.PLAIN, rgb(0xce2939)); box(20.7, 12, 0.75, 0.03, 9.4, 9.9, L.PLAIN, white); box(20.7, 12, 0.75, 0.03, 8.9, 9.4, L.PLAIN, rgb(0x477050));
  } else {
    const tint = rgb(l.tint), uv = (w, h) => [0, 0, Math.round(w / 3.4) / 4, Math.round(h / 3.5) / 4];
    const fl = l.big ? 8 : l.child ? 4 : 5, H = fl * 3.5, hl = W - 3;
    box(0, 38, hl, 7.5, 0, H, L.HOSPITAL, tint, { top: L.GRAVEL, uv, seed: 5 });
    if (l.big) { box(0, 40, 13, 5, H, H + 10.5, L.HOSPITAL, tint, { top: L.GRAVEL, uv, seed: 8 }); }
    else if (l.id === 'janos' || l.id === 'bethesda') { const p = lotPoint(l, 0, 38); gb.roof(p[0], y + H, p[1], hl, 7.5, 5, l.ux, l.uz, 6, L.TILE, rgb(0xd8a08a)); }
    box(0, 38, hl + 0.3, 7.8, H - 0.4, H + 0.5, L.CONCRETE, white, { noTop: true });
    box(hl - 6, 27, 6, 4.5, 0, 7, L.HOSPITAL, tint, { top: L.GRAVEL, uv, seed: 2 });
    // sürgősségi előtető
    box(-4, 25, 9, 5.6, 4.5, 5.2, L.PLAIN, rgb(0xd3222a), { bottom: true, topCol: rgb(0xdddddd) });
    for (const u of [-12.4, 4.4]) for (const v of [20, 29.5]) box(u, v, 0.2, 0.2, 0, 4.5, L.PLAIN, rgb(0xe8e8e8));
    box(-4, 30.3, 4, 0.2, 0, 3.4, L.SHOP_A, rgb(0xcfe5ee), { uv: () => [0.035, 0.11, 0.31, 0.66] });
    bay(l.zone.u, 15, 6, 3.4, rgb(0xd3222a));
    for (const u of [-W + 6, W - 8]) for (const k of [0, 1]) bay(u + k * 3.2, 12, 1.5, 2.7, white);
    // kereszt az oromzaton
    box(-hl + 5, 30.35, 0.6, 0.12, H - 5.5, H - 1, L.PLAIN, rgb(0xd3222a), { seed: 101.2 });
    box(-hl + 5, 30.3, 2.2, 0.12, H - 3.9, H - 2.6, L.PLAIN, rgb(0xd3222a), { seed: 101.2 });
  }
}
/** Benzinkút tetővel, kútoszlopokkal, üzlettel, árjelző oszloppal és átjárós autómosóval. */
function emitService(gb, l, { flat, box, bay, y }) {
  const white = rgb(0xf2f4f3), teal = rgb(0x0b6f7a), org = rgb(0xf08a1d), grey = rgb(0x5d666b), dark = rgb(0x23282c), steel = rgb(0xaab2b6), T = SERVICE.tunnel, S = SERVICE.pump;
  // kúttető: vékony lap színes szegéllyel, alul világító lámpákkal
  box(S.u, 11.4, 9.4, 7.4, 5.0, 5.85, L.PLAIN, white, { bottom: true, top: L.GRAVEL });
  box(S.u, 11.4, 9.46, 7.46, 5.12, 5.62, L.PLAIN, teal, { noTop: true, seed: 100.5 }); box(S.u, 11.4, 9.5, 7.5, 5.12, 5.22, L.PLAIN, org, { noTop: true, seed: 100.7 });
  for (const du of [-6, -2, 2, 6]) for (const dv of [-4.6, 4.6]) box(S.u + du, 11.4 + dv, 0.55, 0.3, 4.95, 5.0, L.PLAIN, white, { bottom: true, noTop: true, seed: 100.95 });
  for (const du of [-6.6, 6.6]) box(S.u + du, 11.4, 0.22, 0.22, 0, 5.0, L.PLAIN, white);
  // sziget a kútoszlopokkal
  box(S.u, 11.4, 5.6, 0.62, 0, 0.17, L.CONCRETE, rgb(0xd6d6d0));
  for (const du of [-3, 0, 3]) {
    box(S.u + du, 11.4, 0.42, 0.27, 0.17, 1.95, L.PLAIN, white); box(S.u + du, 11.4, 0.44, 0.29, 0.17, 0.5, L.PLAIN, dark); box(S.u + du, 11.4, 0.36, 0.285, 1.28, 1.7, L.PLAIN, rgb(0x0f1a20), { seed: 100.12 }); box(S.u + du, 11.4, 0.43, 0.28, 1.95, 2.12, L.PLAIN, org, { seed: 100.4 });
    for (const sv of [-1, 1]) for (let k = 0; k < 3; k++) box(S.u + du - 0.24 + k * 0.24, 11.4 + sv * 0.3, 0.05, 0.05, 0.72, 1.12, L.PLAIN, [dark, rgb(0x1a7a3c), rgb(0xb3231c)][k]);
  }
  for (const e of [-5.9, 5.9]) box(S.u + e, 11.4, 0.09, 0.4, 0, 0.75, L.PLAIN, org);
  bay(S.u, S.v, S.hu, S.hv, rgb(0xffffff)); bay(S.u, 16.2, S.hu, S.hv, rgb(0xffffff));
  // üzlet
  box(S.u, 25.6, 10.5, 4.2, 0, 4.1, L.PLAIN, white, { top: L.GRAVEL }); box(S.u, 21.3, 10.55, 0.12, 3.15, 4.0, L.PLAIN, teal, { seed: 100.35 });
  box(S.u, 21.36, 8.8, 0.06, 0.25, 2.95, L.SHOP_A, rgb(0xcfe5ee), { uv: () => [0.035, 0.11, 0.31, 0.66], noTop: true }); for (let k = -4; k <= 4; k++) box(S.u + k * 2.2, 21.27, 0.05, 0.05, 0.1, 3.0, L.PLAIN, steel);
  box(S.u + 9.6, 22.4, 0.5, 0.5, 0, 1.0, L.PLAIN, rgb(0x1a7a3c));
  // árjelző oszlop az út mellett
  box(-31.2, 1.7, 0.16, 0.85, 0, 1.0, L.PLAIN, grey); box(-31.2, 1.7, 0.2, 1.0, 1.0, 6.4, L.PLAIN, teal, { seed: 100.15 }); box(-31.2, 1.7, 0.21, 1.01, 6.4, 6.6, L.PLAIN, org, { seed: 100.4 });
  // autómosó: két oldalfal ablakcsíkkal, tető, kapukeretek, jelzőlámpa
  for (const s of [-1, 1]) { const v = T.v + s * (T.hw + 0.14); box(T.u, v, T.hl, 0.14, 0, 1.0, L.PLAIN, teal); box(T.u, v, T.hl, 0.1, 1.0, 2.7, L.GLASS, rgb(0xcfe0e4), { uv: (w) => [0, 0, Math.max(1, Math.round(w / 3.3)) / 4, 0.25] }); box(T.u, v, T.hl, 0.14, 2.7, T.h, L.PLAIN, white); }
  box(T.u, T.v, T.hl, T.hw + 0.28, T.h, T.h + 0.35, L.PLAIN, white, { bottom: true, top: L.GRAVEL });
  for (const e of [-1, 1]) { const u = T.u + e * T.hl; box(u, T.v, 0.16, T.hw + 0.34, T.h - 0.35, T.h + 0.8, L.PLAIN, teal, { bottom: true, seed: 100.35 }); for (const s of [-1, 1]) box(u, T.v + s * (T.hw + 0.14), 0.18, 0.2, 0, T.h, L.PLAIN, org); }
  flat(T.u - T.hl, T.v - T.hw, T.u + T.hl, T.v + T.hw, 0.035, L.CONCRETE, rgb(0x9fa6a6), [0, 0, 3, 1]); flat(T.u - T.hl, T.v - 0.18, T.u + T.hl, T.v + 0.18, 0.05, L.PLAIN, dark, null);
  for (const s of [-1.55, 1.55]) for (const k of [-1, 1]) flat(T.u + k * (T.hl + 4) - 3.4, T.v + s - 0.06, T.u + k * (T.hl + 4) + 3.4, T.v + s + 0.06, 0.04, L.PLAIN, rgb(0xf2c21a), null);
  // porszívós állás és szegély hátul
  box(28, 27.4, 0.3, 0.3, 0, 1.9, L.PLAIN, org); bay(25, 25, 2.2, 2.4, rgb(0xffffff)); box(0, 30.6, 32.4, 0.14, 0, 0.35, L.CONCRETE, rgb(0xc9c6bf)); void y;
}
export function lotObstacles(l) {
  const o = (u, v, hl, hw) => { const p = lotPoint(l, u, v); return makeOBB(p[0], p[1], hl, hw, l.ux, l.uz); };
  if (l.type === 'service') { const T = SERVICE.tunnel, S = SERVICE.pump; return [o(S.u, 11.4, 6.0, 0.62), o(S.u - 6.6, 11.4, 0.25, 0.25), o(S.u + 6.6, 11.4, 0.25, 0.25), o(S.u, 25.6, 10.5, 4.3), o(-31.2, 1.7, 0.2, 1.0), o(T.u, T.v - T.hw - 0.14, T.hl, 0.16), o(T.u, T.v + T.hw + 0.14, T.hl, 0.16), o(28, 27.4, 0.3, 0.3)]; }
  if (l.type === 'station') return [o(-5, 31, 17, 7), o(18, 31, 6, 7), o(21.5, 12, 0.2, 0.2)];
  const W = l.w / 2 - 3;
  return [o(0, 38, W, 7.5), o(W - 6, 27, 6, 4.5), o(-12.4, 20, 0.25, 0.25), o(4.4, 20, 0.25, 0.25)];
}
