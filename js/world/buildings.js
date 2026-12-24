// Lakó- és középületek elhelyezése az utcák mentén, valamint geometriájuk.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { rng, noise2, makeOBB, obbOverlap, SpatialHash } from '../core/utils.js';
import { polar } from './mapdata.js';

const PASTEL = [0xf3dfb2, 0xe9c88e, 0xf2e6cf, 0xe6b99b, 0xd9d3c4, 0xcfd8c2, 0xf0d2ba, 0xd8c3a5, 0xe8d9d2, 0xc9cfd6, 0xf6e3a6];
const HOUSEC = [0xffffff, 0xfbe9b8, 0xf3cfa5, 0xe4edd2, 0xf6dada, 0xe6e6e6, 0xffd98a];
const ROOFC = [0xffffff, 0xe0c8b8, 0xf4dccc, 0xc7a698];
/** Parkok: [x, z, sugár] – ide nem kerül ház, viszont sűrűbb a növényzet. */
export const PARKS = [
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

export function placeBuildings(net, geo, reserved) {
  const hash = new SpatialHash(48), out = [];
  const add = (o) => hash.insert(o, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r);
  reserved.forEach(add);
  const R = rng(4242);
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [0, 0], [-0.5, -1], [0.5, -1]];

  const tryPlace = (e, s, side, w, dep, setback, make) => {
    const p = net.pose(e, 1, s, 0), vx = -p.tz * side, vz = p.tx * side, off = e.spec.half + e.spec.walk + setback + dep / 2;
    const x = p.x + vx * off, z = p.z + vz * off;
    for (const [px, pz, r] of PARKS) if ((x - px) ** 2 + (z - pz) ** 2 < (r + 6) ** 2) return false;
    let lo = Infinity, hi = -Infinity;
    for (const [a, b] of pts) {
      const qx = x + p.tx * a * (w / 2) + vx * b * (dep / 2), qz = z + p.tz * a * (w / 2) + vz * b * (dep / 2);
      if (!net.isClear(qx, qz, 0.05, e)) return false;
      if (geo.shoreAt(qx, qz) < 5 || geo.borderDist(qx, qz) < 15) return false;
      const h = geo.heightAt(qx, qz);
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    if (hi - lo > 7) return false;
    const o = makeOBB(x, z, w / 2 - 0.15, dep / 2, p.tx, p.tz);
    if (hash.query(x - o.r, z - o.r, x + o.r, z + o.r, (q) => (obbOverlap(o, q) ? true : undefined))) return false;
    const b = { ...o, hl: w / 2, y0: lo - 1, y: hi + 0.05, side, seed: R() * 50, ...make() };
    // a homlokzat (utcafront) a b.side irányával ellentétes oldalon van
    b.fx = -vx; b.fz = -vz;
    add(b); out.push(b);
    return true;
  };

  for (const e of net.edges) {
    if (e.bridge || e.tunnel || e.cls === 'highway') continue;
    for (const side of [1, -1]) {
      let s = e.ta + 3;
      const end = e.len - e.tb - 3;
      while (s < end) {
        const p = net.pose(e, 1, s, 0), k = district(net, e, p.x, p.z);
        let w, dep, gap = 0, set = 0.1, make;
        const roll = R();
        if (k === 'inner' || k === 'oldtown' || (k === 'mid' && roll < 0.62)) {
          w = R.range(15, 23); dep = R.range(12, 14.5);
          const fl = k === 'inner' ? R.int(3, 5) : k === 'mid' ? R.int(2, 4) : R.int(1, 2);
          gap = k === 'oldtown' && R.chance(0.2) ? 5 : 0;
          make = () => ({ t: 'ecl', fl, layer: R.pick([L.ECL_A, L.ECL_A, L.ECL_B, L.ECL_B, L.BRICK]), shop: R.pick([L.SHOP_A, L.SHOP_B]), col: R.pick(PASTEL), roof: R.pick([L.TILE, L.TILE, L.SLATE]), rcol: R.pick(ROOFC), rh: R.range(3, 4.6), tower: k === 'inner' && R.chance(0.13) });
        } else if (k === 'mid') {
          w = R.range(20, 32); dep = 15; gap = R.range(0, 5); set = R.range(0.5, 3);
          const g = R.chance(0.45);
          make = () => ({ t: 'flat', fl: g ? R.int(6, 11) : R.int(4, 7), layer: g ? L.GLASS : R.pick([L.MODERN, L.PANEL]), shop: R.chance(0.6) ? L.SHOP_B : 0, col: g ? R.pick([0xffffff, 0xcfe2ea, 0xd8d3c6]) : R.pick([0xffffff, 0xf2e6cf, 0xe1e6e8]) });
        } else if ((k === 'outer' && roll < 0.3) || (k === 'panelmix' && roll < 0.6)) {
          w = R.range(34, 50); dep = 12.5; gap = R.range(8, 18); set = R.range(6, 12);
          make = () => ({ t: 'flat', fl: k === 'outer' ? R.pick([4, 9, 10]) : R.pick([4, 5, 9]), layer: L.PANEL, shop: 0, col: R.pick([0xffffff, 0xf6ecd6, 0xe4eaee, 0xf7dcc6]) });
        } else if (k === 'village') {
          if (noise2(e.id * 7.3, s / 170) < 0.66) { s += 22; continue; }
          w = R.range(9, 12); dep = R.range(8, 10); gap = R.range(9, 18); set = R.range(7, 11);
          make = () => ({ t: 'house', fl: 1, col: R.pick(HOUSEC), rcol: R.pick(ROOFC), rh: R.range(3, 4) });
        } else {
          const v = k === 'villa';
          w = v ? R.range(12, 17) : R.range(9.5, 13); dep = v ? R.range(10, 13) : R.range(8.5, 10.5);
          gap = v ? R.range(8, 20) : R.range(5, 10); set = v ? R.range(4, 9) : R.range(3.5, 6);
          make = () => ({ t: 'house', fl: v ? R.int(1, 3) : R.int(1, 2), col: R.pick(HOUSEC), rcol: R.pick(ROOFC), rh: R.range(2.8, 4.2), fence: true });
        }
        // íves utcán a homlokzat közepe vagy sarka belelógna a járdába: kicsit hátrébb, ill. keskenyebben próbáljuk
        if (tryPlace(e, s + w / 2, side, w, dep, set, make) || tryPlace(e, s + w / 2, side, w, dep, set + 0.75, make)) s += w + gap;
        else if (w > 14 && tryPlace(e, s + w * 0.35, side, w * 0.7, dep, set + 0.5, make)) s += w * 0.7 + gap;
        else s += 6;
      }
    }
  }
  return { list: out, hash };
}

const facUV = (bay, fh) => (w, h) => [0, 0, Math.max(1, Math.round(w / bay)) / 4, Math.max(1, Math.round(h / fh)) / 4];

export function emitBuilding(gb, b) {
  const col = rgb(b.col), { x, z, hl, hw, ux, uz, y } = b;
  // lábazat
  if (y - b.y0 > 1.2) gb.box(x, b.y0, z, hl, hw, y, ux, uz, L.STONE, rgb(0xb5aa98), { noTop: true });
  const base = y - b.y0 > 1.2 ? y : b.y0 + 1 - 0.4;
  if (b.t === 'ecl') {
    const g = 4.3, top = y + g + b.fl * 3.5;
    gb.box(x, base, z, hl, hw, y + g, ux, uz, b.shop, col, { noTop: true, seed: b.seed, uv: (w) => [0, 0, Math.max(1, Math.round(w / 3.6)) / 4, 1] });
    gb.box(x, y + g, z, hl, hw, top, ux, uz, b.layer, col, { noTop: true, seed: b.seed, uv: facUV(3.4, 3.5) });
    gb.box(x, top - 0.25, z, hl + 0.02, hw + 0.45, top + 0.35, ux, uz, L.PLAIN, col, { topCol: rgb(0x9a938a) });
    gb.roof(x, top + 0.35, z, hl, hw, b.rh, ux, uz, 0.05, b.roof, rgb(b.rcol), 0.02, col);
    for (const k of [-0.5, 0.45]) gb.box(x + ux * hl * k - uz * hw * 0.35, top, z + uz * hl * k + ux * hw * 0.35, 0.8, 0.4, top + b.rh + 1.1, ux, uz, L.BRICK, rgb(0xc99a80), { uv: () => [0, 0, 0.1, 0.1] });
    if (b.tower) {
      const cx = x + ux * (hl - 2.6) + b.fx * (hw - 2), cz = z + uz * (hl - 2.6) + b.fz * (hw - 2);
      gb.cyl(cx, y + g, cz, 2.9, 2.9, top + 2.4, 10, L.PLAIN, col);
      gb.dome(cx, top + 2.4, cz, 3.1, 3.4, 10, L.PLAIN, rgb(0x5f8f7c), 4);
      gb.cyl(cx, top + 5.6, cz, 0.3, 0.02, top + 8.6, 5, L.PLAIN, rgb(0x5f8f7c));
    }
  } else if (b.t === 'flat') {
    const g = b.shop ? 4.3 : 0, fh = b.layer === L.PANEL ? 2.9 : 3.4, top = y + g + b.fl * fh;
    if (g) gb.box(x, base, z, hl, hw, y + g, ux, uz, b.shop, col, { noTop: true, seed: b.seed, uv: (w) => [0, 0, Math.max(1, Math.round(w / 3.8)) / 4, 1] });
    gb.box(x, g ? y + g : base, z, hl, hw, top, ux, uz, b.layer, col, { top: L.GRAVEL, topCol: rgb(0xdddddd), seed: b.seed, uv: facUV(b.layer === L.GLASS ? 3 : 3.3, fh) });
    gb.box(x, top - 0.1, z, hl + 0.12, hw + 0.12, top + 0.75, ux, uz, L.CONCRETE, col, { noTop: true });
    gb.box(x + ux * hl * 0.3, top, z + uz * hl * 0.3, 2.6, 2, top + 2.6, ux, uz, L.CONCRETE, rgb(0xc9c9c9));
    gb.box(x - ux * hl * 0.4, top, z - uz * hl * 0.4, 1.2, 1.2, top + 1.4, ux, uz, L.PLAIN, rgb(0x9fa6aa));
  } else {
    const top = y + b.fl * 3.1;
    gb.box(x, base, z, hl, hw, top, ux, uz, L.HOUSE, col, { noTop: true, seed: b.seed, uv: facUV(2.6, 3.1) });
    gb.roof(x, top - 0.1, z, hl, hw, b.rh, ux, uz, b.seed % 3 < 1 ? hw * 0.8 : 0.05, L.TILE, rgb(b.rcol), 0.55, col);
    gb.box(x + ux * hl * 0.35, top + 1, z + uz * hl * 0.35, 0.45, 0.45, top + b.rh + 0.9, ux, uz, L.BRICK, rgb(0xc99a80), { uv: () => [0, 0, 0.1, 0.1] });
    // bejárat
    gb.box(x + b.fx * (hw + 0.04) - ux * hl * 0.05, y - 0.2, z + b.fz * (hw + 0.04) - uz * hl * 0.05, 0.55, 0.08, y + 2.1, ux, uz, L.PLAIN, rgb(0x6b4327));
    if (b.fence) {
      const fx = x + b.fx * (hw + 3), fz = z + b.fz * (hw + 3);
      for (const [o, l] of [[-0.55, 0.42], [0.55, 0.42]]) gb.box(fx + ux * hl * 1.25 * o, y - 1.2, fz + uz * hl * 1.25 * o, hl * l, 0.07, y + 0.95, ux, uz, L.PLAIN, rgb(0xb79a72));
    }
  }
}
