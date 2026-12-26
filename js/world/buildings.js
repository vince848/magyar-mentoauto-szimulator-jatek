// Lakó- és középületek elhelyezése az utcák mentén, valamint geometriájuk.
import { walkOn } from '../config.js';
import { L, shopLayer } from './textures.js';
import { SHOPS } from './boltok.js';
import { rgb } from './geobuilder.js';
import { rng, noise2, makeOBB, obbOverlap, SpatialHash } from '../core/utils.js';
import { polar } from './mapdata.js';
import { BP } from '../terkep.js';
import { Pen, railing } from './pen.js';
import { emitBlock } from './korhaz.js';
import { houseKind, houseLook, emitHouse } from './houses.js';

const WHITE = [1, 1, 1];
const PASTEL = [0xd8c596, 0xcba870, 0xd9cfba, 0xc79f82, 0xb9b2a2, 0xaeb4a2, 0xcfb297, 0xb6a386, 0xc6b8af, 0xa5a9ac, 0xd3c088, 0x9b9486, 0xe2dbcb, 0xbf9a78, 0xcdbfa4];
const ROOFC = [0xffffff, 0xe0c8b8, 0xf4dccc, 0xc7a698];
/** Parkok: [x, z, sugár] – ide nem kerül ház, viszont sűrűbb a növényzet. */
export const PARKS = BP ? [] : [
  [...polar(880, -20), 84], [...polar(1115, 37), 78], [-600, 246, 105], [-572, -150, 100], [-790, -470, 60], [...polar(330, -62), 34], [-1420, -250, 170],
];

function district(net, e, x, z) {
  if (e.town) {
    const t = e.town, d = Math.hypot(x - t.center.x, z - t.center.z);
    if (t.st === 'old') return d < 135 ? 'oldtown' : 'house';
    if (t.st === 'panel') return d < 150 ? 'panelmix' : 'house';
    return d < 75 ? 'oldtown' : 'house';
  }
  if (e.cls === 'country' || Math.hypot(x, z) > 1760) return 'village';
  if (x > -230) {
    const r = Math.hypot(x + 225, z);
    return r < 590 ? 'inner' : r < 1030 ? 'mid' : 'outer';
  }
  if (x < -745 && z < 640) return 'villa';
  if (z < -640 || z > 640) return 'panelmix';
  return 'inner';
}

/** Beépítés a valódi Budapesten: a tényleges épületek mérete és sűrűsége szerint. */
const REAL = { 1: 'inner', 2: 'mid', 3: 'house', 4: 'panelmix', 5: 'works', 6: 'villa' };

export function placeBuildings(net, geo, reserved) { const p = buildingPlacer(net, geo, reserved); for (const e of net.edges) p.edge(e); return { list: p.list, hash: p.hash }; }
/** Házhely-kereső: edge(e) az adott utca két oldalát építi be, és visszaadja az új házakat. */
export function buildingPlacer(net, geo, reserved) {
  const hash = new SpatialHash(48), out = [];
  const add = (o) => hash.insert(o, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r);
  reserved.forEach(add);
  let R = rng(4242); const real = !!geo.kindAt;
  const pts = []; for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-1, 0, 1]) pts.push([a, b]);

  const tryPlace = (e, s, side, w, dep, setback, make, house = false) => {
    const p = net.pose(e, 1, s, 0), vx = -p.tz * side, vz = p.tx * side, off = e.spec.half + walkOn(e.spec, side) + setback + dep / 2;
    const x = p.x + vx * off, z = p.z + vz * off;
    for (const [px, pz, r] of PARKS) if ((x - px) ** 2 + (z - pz) ** 2 < (r + 6) ** 2) return false;
    let lo = Infinity, hi = -Infinity;
    for (const [a, b] of pts) {
      const qx = x + p.tx * a * (w / 2) + vx * b * (dep / 2), qz = z + p.tz * a * (w / 2) + vz * b * (dep / 2);
      if (!net.isClear(qx, qz, house ? 1.1 : 0.05)) return false;
      if (geo.shoreAt(qx, qz) < 5 || geo.borderDist(qx, qz) < 15) return false;
      if (net.nearest(qx, qz, 16, null, (q) => q.cls === 'highway' && q !== e)) return false;
      const h = geo.groundAt(qx, qz);
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    if (hi - lo > (house ? 4.6 : 7)) return false;
    const o = makeOBB(x, z, w / 2 - 0.15, dep / 2, p.tx, p.tz);
    if (hash.query(x - o.r, z - o.r, x + o.r, z + o.r, (q) => (obbOverlap(o, q) ? true : undefined))) return false;
    const b = { ...o, hl: w / 2, y0: lo - 1, y: hi + 0.05, side, seed: R() * 50, e, s, set: setback, ...make() };
    if (house) { let fr = -Infinity; for (const a of [-1, -0.5, 0, 0.5, 1]) fr = Math.max(fr, geo.groundAt(x + p.tx * a * (w / 2) - vx * (dep / 2 + 0.6), z + p.tz * a * (w / 2) - vz * (dep / 2 + 0.6))); b.y = Math.max(hi - 0.7, fr + 0.12, lo + 0.35); } // a hegy felőli oldal kissé a földbe süllyed
    if (house && Math.abs(b.y - p.y - 0.2) > 0.4 + setback * 0.26) return false; // ne legyen szakadékos a kocsibeálló
    // a homlokzat (utcafront) a b.side irányával ellentétes oldalon van
    b.fx = -vx; b.fz = -vz;
    add(b); out.push(b);
    return true;
  };

  const edge = (e) => {
    const n0 = out.length; if (real) R = rng(e.id * 7919 + 11);
    if (e.bridge || e.tunnel || e.spec.fast || e.cls === 'ramp' || e.cls === 'drive') return [];
    for (const side of [1, -1]) {
      if (real && walkOn(e.spec, side) < 1) continue; // elválasztó sáv, belső pályadarab: ott nincs ház
      let s = e.ta + 3;
      const end = e.len - e.tb - 3;
      while (s < end) {
        const p = net.pose(e, 1, s, 0), k = real ? REAL[geo.kindAt(p.x - p.tz * side * 22, p.z + p.tx * side * 22)] : district(net, e, p.x, p.z);
        if (!k || (real && e.flag[Math.min(e.n, Math.round((s + 7) / e.ds))])) { s += 12; continue; }
        let w, dep, gap = 0, set = 0.1, make, house = false;
        const roll = R();
        if (k === 'inner' || k === 'oldtown' || (k === 'mid' && roll < 0.62)) {
          w = R.range(15, 23); dep = R.range(12, 14.5);
          const fl = k === 'inner' ? R.int(3, 5) : k === 'mid' ? R.int(2, 4) : R.int(1, 2);
          gap = k === 'oldtown' && R.chance(0.2) ? 5 : 0;
          make = () => ({ t: 'ecl', fl, layer: R.pick([L.ECL_A, L.ECL_A, L.ECL_B, L.ECL_B, L.BRICK]), shop: 1, res: e.spec.minor && R.chance(0.68), col: R.pick(PASTEL), roof: R.pick([L.TILE, L.TILE, L.SLATE]), rcol: R.pick(ROOFC), rh: R.range(3, 4.6), tower: k === 'inner' && R.chance(0.13) });
        } else if (k === 'mid') {
          w = R.range(20, 32); dep = 15; gap = R.range(0, 5); set = R.range(0.5, 3);
          const g = R.chance(0.45);
          make = () => ({ t: 'flat', fl: g ? R.int(6, 11) : R.int(4, 7), layer: g ? L.GLASS : R.pick([L.MODERN, L.PANEL]), shop: R.chance(0.6) ? 1 : 0, col: g ? R.pick([0xffffff, 0xcfe2ea, 0xd8d3c6]) : R.pick([0xffffff, 0xf2e6cf, 0xe1e6e8]) });
        } else if ((k === 'outer' && roll < 0.3) || (k === 'panelmix' && roll < 0.6)) {
          w = R.range(34, 50); dep = 12.5; gap = R.range(8, 18); set = R.range(6, 12);
          make = () => ({ t: 'flat', fl: k === 'outer' ? R.pick([4, 9, 10]) : R.pick([4, 5, 9]), layer: L.PANEL, shop: 0, col: R.pick([0xffffff, 0xf6ecd6, 0xe4eaee, 0xf7dcc6]) });
        } else if (k === 'works') { // csarnokok, raktárak, irodák
          w = R.range(24, 46); dep = R.range(18, 26); gap = R.range(9, 22); set = R.range(6, 14); const off = R.chance(0.3); if (off) dep = 14;
          make = () => ({ t: 'flat', fl: off ? R.int(3, 6) : R.int(1, 2), layer: off ? L.MODERN : R.pick([L.PANEL, L.MODERN]), shop: 0, col: R.pick([0xffffff, 0xd5dadd, 0xc7ced2, 0xe6dfcf, 0xb9c6cc]) });
        } else if (k === 'village') {
          if (noise2(e.id * 7.3, s / 170) < 0.66) { s += 22; continue; }
          const h = houseKind(R, 'village'); w = h.w; dep = h.dep; gap = R.range(8, 16); set = R.range(5, 9); house = true;
          make = () => ({ ...houseLook(R, h.st), gap, fl: 2 });
        } else {
          const v = k === 'villa';
          const h = houseKind(R, v ? 'villa' : 'outer'); w = h.w; dep = h.dep; house = true;
          gap = v ? R.range(7, 16) : R.range(4.5, 8); set = v ? R.range(6, 9.5) : R.range(4.6, 7);
          make = () => ({ ...houseLook(R, h.st), gap, fl: v ? R.int(2, 3) : 2 });
        }
        // íves utcán a homlokzat közepe vagy sarka belelógna a járdába: kicsit hátrébb, ill. keskenyebben próbáljuk
        if (tryPlace(e, s + w / 2, side, w, dep, set, make, house) || tryPlace(e, s + w / 2, side, w, dep, set + 0.75, make, house)) s += w + gap;
        else if (w > 14 && !house && tryPlace(e, s + w * 0.35, side, w * 0.7, dep, set + 0.5, make)) s += w * 0.7 + gap;
        else s += 6;
      }
    }
    return out.slice(n0);
  };
  return { list: out, hash, edge };
}

/** Városi homlokzatok domborzata: párkányok, könyöklők, erkélyek, cégérek, napellenzők (csak közelről). A rajzolt ablakokhoz igazodik. */
function facadeRelief(fine, b) {
  const q = new Pen(fine, b.x, b.z, b.y, b.fx, b.fz, b.seed), X = b.hl, D = b.hw, col = rgb(b.col), WH = rgb(0xf4f0e6), IR = rgb(0x2c2f33), g = b.t === 'ecl' ? 4.3 : b.shop ? 4.3 : 0, fh = b.t === 'ecl' ? 3.5 : b.layer === L.PANEL ? 2.9 : 3.4, bay = b.t === 'ecl' ? 3.4 : b.layer === L.GLASS ? 3 : 3.3, n = Math.max(1, Math.round((X * 2) / bay)), cw = (X * 2) / n, top = g + b.fl * fh, sides = [[[-X, D], [X, D]], [[X, -D], [-X, -D]]], ph = Math.floor(b.seed * 7) % 5;
  if (b.shop) { // cégtáblák, napellenzők, kinyúló jelek, lábazat, portálkeret
    const B = bays(b), w = (X * 2) / B.length; q.box(-X, X, D, D + 0.16, 4.02, 4.3, L.PLASTER, WH, { bottom: true, noBack: true });
    B.forEach((k, i) => {
      const u = -X + (i + 0.5) * w, u0 = u - w / 2, u1 = u + w / 2; q.box(u1 - 0.13, u1 + 0.13, D, D + 0.07, 0, 4.02, L.PLASTER, col, { noBack: true });
      if (k < 0) { q.box(u0 + 0.13, u1 - 0.13, D, D + 0.05, 0, 0.72, L.STONE, rgb(0xc4bbab), { noBack: true }); return; }
      const S = SHOPS[k]; if (S.gate) { q.box(u0 + w * 0.17, u1 - w * 0.17, D, D + 0.32, 0, 0.1, L.STONE, WH); return; }
      const a = u0 + w * 0.039, c = u1 - w * 0.039, y0 = 3.04, y1 = 3.56, f = D + 0.13, v = 1 - ((k % 8) + 1) / 8, P = (x, z, y) => q.P(x, z, y), sg = rgb(parseInt(S.bg.slice(1), 16)), F = rgb(0x2a2c2e); q.box(a, c, D, f - 0.004, y0, y1, L.PLAIN, sg, { bottom: true, noBack: true });
      fine.quad(P(a, f, y0), P(c, f, y0), P(c, f, y1), P(a, f, y1), L.SIGN + (k >> 3), WHITE, [0, v + 0.004, 1, v + 0.121], 100.45); q.box(a, c, D, D + 0.19, y1, y1 + 0.05, L.PLAIN, F, { bottom: true, noBack: true });
      q.box(a, c, D, D + 0.05, 2.87, 2.97, L.PLAIN, F, { bottom: true, noBack: true }); const fl = k % 2 === 1, g0 = fl ? u1 - w * 0.64 : u0 + w * 0.05, g1 = fl ? u1 - w * 0.05 : u0 + w * 0.64; q.box(g0, g1, D, D + 0.1, 0.4, 0.47, L.CONCRETE, WH, { bottom: true, noBack: true }); for (const x of [g0, g1]) q.box(x - 0.035, x + 0.035, D, D + 0.05, 0.4, 2.9, L.PLAIN, F, { noBack: true });
      if (S.aw !== undefined && (i + ph) % 3) { const cc0 = rgb(S.aw), A0 = u - w * 0.46, A1 = u + w * 0.46, ya = 3.0, yb = 2.42, e = D + 1.15, st = (i + ph) % 2; for (let s = 0; s < (st ? 8 : 1); s++) { const N = st ? 8 : 1, t0 = A0 + ((A1 - A0) * s) / N, t1 = A0 + ((A1 - A0) * (s + 1)) / N, cc = s % 2 ? rgb(0xd9d3c4) : cc0; fine.quad(P(t0, e, yb), P(t1, e, yb), P(t1, D + 0.02, ya), P(t0, D + 0.02, ya), L.PLASTER, cc); fine.quad(P(t1, e, yb - 0.01), P(t0, e, yb - 0.01), P(t0, D + 0.02, ya - 0.01), P(t1, D + 0.02, ya - 0.01), L.PLASTER, cc); fine.quad(P(t0, e, yb - 0.2), P(t1, e, yb - 0.2), P(t1, e, yb), P(t0, e, yb), L.PLASTER, cc); } for (const x of [A0, A1]) q.beam([x, D, 2.5], [x, e, yb], 0.015, F); }
      if (S.sg) { const x = u1 - 0.1, h = 0.045, n = [0.25 * (S.sg % 4) + 0.004, 1 - 0.25 * (S.sg >> 2) - 0.246, 0.25 * (S.sg % 4) + 0.246, 1 - 0.25 * (S.sg >> 2) - 0.004], z0 = D + 0.2, z1 = D + 0.82, b0 = 2.92, b1 = 3.54; fine.quad(P(x + h, z1, b0), P(x + h, z0, b0), P(x + h, z0, b1), P(x + h, z1, b1), L.UTCA, WHITE, n, 100.8); fine.quad(P(x - h, z0, b0), P(x - h, z1, b0), P(x - h, z1, b1), P(x - h, z0, b1), L.UTCA, WHITE, n, 100.8); q.box(x - h + 0.002, x + h - 0.002, z0, z1, b0, b1, L.PLAIN, F, { bottom: true }); q.beam([x, D, 3.4], [x, z0, 3.4], 0.02, F); }
    });
  }
  if (b.t === 'flat' || b.seed % 1 < 0.4) for (let j = 1; j < b.fl; j++) for (let i = 0; i < n; i++) if ((i * 7 + j * 5 + ph * 3) % 11 === 0) { const c = (i + 0.02) * cw - X, y = g + j * fh; if (c > -X + 0.5) q.box(c - 0.4, c + 0.4, D + 0.12, D + 0.44, y + 0.5, y + 1.08, L.PLAIN, rgb(0xd8d9d6), { bottom: true, noBack: true }); } // klímák
  for (const [A, B] of sides) {
    const front = A[0] < 0, W0 = X * 2;
    if (b.t === 'ecl') {
      for (let j = 0; j <= b.fl; j++) q.trim(A, B, 0, W0, g + j * fh - 0.14 + (j === b.fl ? -0.3 : 0), g + j * fh + 0.06, 0, j === b.fl ? 0.34 : 0.13, L.PLASTER, WH);
      if (front) for (const t of [[0, 0.5], [W0 - 0.5, W0]]) q.trim(A, B, t[0], t[1], g, top - 0.4, 0, 0.1, L.PLASTER, WH);
      if (!front) continue; for (let j = 0; j < b.fl; j++) for (let i = 0; i < n; i++) {
        const c = (i + (b.layer === L.ECL_B ? 0.53 : 0.5)) * cw, hw = cw * (b.layer === L.BRICK ? 0.25 : 0.2), y = g + j * fh, y0 = y + fh * (b.layer === L.BRICK ? 0.2 : b.layer === L.ECL_B ? 0.14 : 0.156), y1 = y + fh * (b.layer === L.ECL_B ? 0.95 : 0.78); q.trim(A, B, c - hw - 0.1, c + hw + 0.1, y0 - 0.16, y0 - 0.03, 0, 0.17, L.CONCRETE, WH);
        if (b.layer !== L.ECL_B) q.trim(A, B, c - hw - 0.12, c + hw + 0.12, y1 + 0.06, y1 + 0.2, 0, 0.19, L.PLASTER, WH); if ((i * 3 + j * 2 + ph) % 5 === 0 && j > 0) { q.box(c - X - 1, c - X + 1, D, D + 0.85, y - 0.02, y + 0.12, L.CONCRETE, WH, { bottom: true }); const f = D + 0.8; railing(q, [c - X - 0.96, f, y + 0.12], [c - X + 0.96, f, y + 0.12], 0.98, IR); for (const s of [-0.96, 0.96]) railing(q, [c - X + s, D, y + 0.12], [c - X + s, f, y + 0.12], 0.98, IR); for (const s of [-0.7, 0.7]) q.box(c - X + s - 0.09, c - X + s + 0.09, D, D + 0.5, y - 0.35, y - 0.02, L.PLASTER, WH, { bottom: true }); }
      }
    } else if (b.layer === L.PANEL) {
      const P = [0x7d929d, 0xa9835a, 0x7d929d, 0xa9835a]; for (let j = 0; j < b.fl; j++) for (let i = 1; i < n; i += 2) { const c = (i + 0.5) * cw, y = g + j * fh, hw = cw * 0.44, k = P[3 - (j % 4)]; q.trim(A, B, c - hw, c + hw, y + fh * 0.09, y + fh * 0.44, 0, 0.42, L.PLASTER, rgb(k)); q.trim(A, B, c - hw - 0.02, c + hw + 0.02, y + fh * 0.44, y + fh * 0.46, 0, 0.46, L.PLAIN, WH); }
    } else for (let i = 0; i <= n; i++) if (b.layer === L.GLASS || i % 2 === 0) q.trim(A, B, Math.max(0, i * cw - 0.07), Math.min(W0, i * cw + 0.07), g, top, 0, 0.2, L.PLAIN, b.layer === L.GLASS ? rgb(0x7f8c94) : col);
    if (b.t === 'flat' && b.layer !== L.PANEL) for (let j = 1; j <= b.fl; j++) q.trim(A, B, 0, W0, g + j * fh - 0.13, g + j * fh, 0, 0.14, L.PLASTER, col);
  }
  if (b.t === 'ecl') q.beam([X - 0.12, D + 0.17, 0.1], [X - 0.12, D + 0.17, top], 0.045, rgb(0x8b867c));
}

/** Az utcafront földszinti mezői: üzlet sorszáma, vagy -1, ha ablakos lakás. */
function bays(b) {
  if (b.bay) return b.bay; const m = Math.max(1, Math.round((b.hl * 2) / 3.7)), g = Math.floor(b.seed * 3) % m, gate = [1, 7, 14][Math.floor(b.seed * 5) % 3], out = []; let last = -1;
  for (let i = 0; i < m; i++) { if (i === g && b.t === 'ecl') { out.push(gate); continue; } if (b.res && (i * 7 + Math.floor(b.seed * 11)) % 9 > 1) { out.push(-1); continue; } let k = Math.floor(b.seed * 13 + i * 5.7 + (b.seed * 97 * (i + 1)) % 16) % 16; while (SHOPS[k].gate || k === last) k = (k + 1) % 16; out.push(k); last = k; } return (b.bay = out);
}
function shopFront(gb, b, base, h, col) {
  const q = new Pen(gb, b.x, b.z, b.y, b.fx, b.fz, b.seed), B = bays(b), X = b.hl, D = b.hw, w = (X * 2) / B.length, y0 = base - b.y, fac = b.t === 'ecl' ? b.layer : L.ECL_A, P = (u, f, y) => q.P(u, f, y); if (y0 < -0.01) q.box(-X, X, -D, D, y0, 0, L.STONE, rgb(0xb5aa98), { noTop: true });
  B.forEach((k, i) => { const u = -X + i * w, r = k < 0 ? [(i % 2) / 4, 0.25, (i % 2) / 4 + 0.25, 0.5] : [(k % 2) / 2, 0, (k % 2) / 2 + 0.5, 1]; gb.quad(P(u, D, 0), P(u + w, D, 0), P(u + w, D, h), P(u, D, h), k < 0 ? fac : shopLayer(k), col, r, b.seed + i * 1.7); });
  for (const [a, c, n] of [[[X, D], [X, -D], Math.round(D / 1.7)], [[X, -D], [-X, -D], Math.round(X / 1.7)], [[-X, -D], [-X, D], Math.round(D / 1.7)]]) gb.quad(P(a[0], a[1], 0), P(c[0], c[1], 0), P(c[0], c[1], h), P(a[0], a[1], h), fac, col, [0, 0.25, n / 4, 0.5], b.seed + n);
}

const facUV = (bay, fh) => (w, h) => [0, 0, Math.max(1, Math.round(w / bay)) / 4, Math.max(1, Math.round(h / fh)) / 4];

export function emitBuilding(gb, b, fine = null) {
  if (b.t === 'house') return emitHouse(gb, fine, b);
  if (b.t === 'korhaz') return emitBlock(gb, fine, b, b.geo);
  if (fine) facadeRelief(fine, b);
  const col = rgb(b.col), { x, z, hl, hw, ux, uz, y } = b;
  // lábazat
  if (y - b.y0 > 1.2) gb.box(x, b.y0, z, hl, hw, y, ux, uz, L.STONE, rgb(0xb5aa98), { noTop: true });
  const base = y - b.y0 > 1.2 ? y : b.y0 + 1 - 0.4;
  if (b.t === 'ecl') {
    const g = 4.3, top = y + g + b.fl * 3.5;
    shopFront(gb, b, base, g, col);
    gb.box(x, y + g, z, hl, hw, top, ux, uz, b.layer, col, { noTop: true, seed: b.seed, uv: facUV(3.4, 3.5) });
    gb.box(x, top - 0.25, z, hl + 0.02, hw + 0.45, top + 0.35, ux, uz, L.PLAIN, col, { topCol: rgb(0x9a938a) });
    gb.roof(x, top + 0.35, z, hl, hw, b.rh, ux, uz, 0.05, b.roof, rgb(b.rcol), 0.02, col);
    for (const k of [-0.5, 0.45]) gb.box(x + ux * hl * k - uz * hw * 0.35, top, z + uz * hl * k + ux * hw * 0.35, 0.8, 0.4, top + b.rh + 1.1, ux, uz, L.BRICKS, rgb(0xe8d2c4));
    if (b.tower) {
      const cx = x + ux * (hl - 2.6) + b.fx * (hw - 2), cz = z + uz * (hl - 2.6) + b.fz * (hw - 2);
      gb.cyl(cx, y + g, cz, 2.9, 2.9, top + 2.4, 10, L.PLAIN, col);
      gb.dome(cx, top + 2.4, cz, 3.1, 3.4, 10, L.PLAIN, rgb(0x5f8f7c), 4);
      gb.cyl(cx, top + 5.6, cz, 0.3, 0.02, top + 8.6, 5, L.PLAIN, rgb(0x5f8f7c));
    }
  } else if (b.t === 'flat') {
    const g = b.shop ? 4.3 : 0, fh = b.layer === L.PANEL ? 2.9 : 3.4, top = y + g + b.fl * fh;
    if (g) shopFront(gb, b, base, g, col);
    gb.box(x, g ? y + g : base, z, hl, hw, top, ux, uz, b.layer, col, { top: L.GRAVEL, topCol: rgb(0xdddddd), seed: b.seed, uv: facUV(b.layer === L.GLASS ? 3 : 3.3, fh) });
    gb.box(x, top - 0.1, z, hl + 0.12, hw + 0.12, top + 0.75, ux, uz, L.CONCRETE, col, { noTop: true });
    gb.box(x + ux * hl * 0.3, top, z + uz * hl * 0.3, 2.6, 2, top + 2.6, ux, uz, L.CONCRETE, rgb(0xc9c9c9));
    gb.box(x - ux * hl * 0.4, top, z - uz * hl * 0.4, 1.2, 1.2, top + 1.4, ux, uz, L.PLAIN, rgb(0x9fa6aa));
  }
}
