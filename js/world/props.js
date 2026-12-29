// Fák és közvilágítás: alapgeometriák és csempénkénti elhelyezés.
import { walkOn } from '../config.js';
import * as THREE from 'three';
import { rng, clamp, noise2, hash2, circleOBB } from '../core/utils.js';
import { PARKS } from './buildings.js';

function merge(parts) {
  const P = [], N = [], C = [];
  for (const { g, col, col2 } of parts) {
    const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal;
    q.computeBoundingBox();
    const { min, max } = q.boundingBox, a = new THREE.Color(col), b = new THREE.Color(col2 ?? col);
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i));
      const t = (p.getY(i) - min.y) / (max.y - min.y || 1), v = 0.92 + 0.16 * hash2(Math.round(p.getX(i) * 40), Math.round(p.getZ(i) * 40));
      C.push((a.r + (b.r - a.r) * t) * v, (a.g + (b.g - a.g) * t) * v, (a.b + (b.b - a.b) * t) * v);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return out;
}
export { merge as mergeColored };

export function lampGeometry() {
  const pole = new THREE.CylinderGeometry(0.07, 0.11, 7.4, 6, 1, true); pole.translate(0, 3.6, 0);
  const arm = new THREE.BoxGeometry(0.08, 0.08, 1.9); arm.translate(0, 7.25, 0.9);
  const head = new THREE.BoxGeometry(0.32, 0.12, 0.75); head.translate(0, 7.22, 1.85);
  return merge([{ g: pole, col: 0x5c6468 }, { g: arm, col: 0x5c6468 }, { g: head, col: 0x8c9498 }]);
}

/** Parki kandeláber: karcsú oszlop, tetején lámpatest. */
export function postGeometry() {
  const base = new THREE.CylinderGeometry(0.1, 0.15, 0.55, 8, 1, true); base.translate(0, 0.25, 0); const pole = new THREE.CylinderGeometry(0.045, 0.07, 3.3, 8, 1, true); pole.translate(0, 2.1, 0); const cap = new THREE.CylinderGeometry(0.06, 0.24, 0.16, 8); cap.translate(0, 4.16, 0); const cup = new THREE.CylinderGeometry(0.14, 0.06, 0.1, 8); cup.translate(0, 3.76, 0);
  return merge([base, pole, cap, cup].map((g) => ({ g, col: 0x2b3433 })));
}

/** Fák egy csempén. Visszaad: {trees:[{k,x,y,z,s,r}], solids:[OBB]} */
export const CROWN = [3.7, 2.75, 1.6, 2.75, 2.05, 1, 6.3, 1]; // a koronák sugara fajonként (treegen.js)
export const wallNear = (world, x, z, r) => world.solids.query(x - r, z - r, x + r, z + r, (o) => (!o.off && circleOBB(x, z, r, o) ? true : undefined));
/** Mekkora sugarú kör fér el a házak között (legfeljebb max). */
export function freeRadius(world, x, z, max) { if (!wallNear(world, x, z, max)) return max; let a = 0, b = max; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (wallNear(world, x, z, m)) b = m; else a = m; } return a; }
/** Van-e a pont fölött út (felüljáró, híd) m méteren belül. */
export function deckOver(net, x, z, y, m) {
  return net.hash.query(x - m, z - m, x + m, z + m, ({ e, i }) => { const Y = (e.Y[i] + e.Y[i + 1]) / 2; if (Y < y + 3 || Y > y + 12) return undefined; const ax = e.X[i], az = e.Z[i], dx = e.X[i + 1] - ax, dz = e.Z[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t) < e.spec.half + (e.spec.walk || 0) + m ? true : undefined; });
}

export function scatterTrees(world, tile, density) {
  const { geo, net } = world, r = rng(tile.ix * 928371 + tile.iz * 12377 + 7), trees = [];
  const lots = world.lotAreas.filter((l) => Math.hypot(l.x - tile.cx, l.z - tile.cz) < l.r + tile.size * 0.75), fence = (x, z) => world.barriers.query(x - 0.4, z - 0.4, x + 0.4, z + 0.4, (o) => (circleOBB(x, z, 0.35, o) ? true : undefined));
  const { x0, z0, size } = tile, C = 9.5, n = Math.floor(size / C);
  const blocked = (x, z, rad) => { const hit = (o) => (circleOBB(x, z, rad, o) ? true : undefined); return world.solids.query(x - rad, z - rad, x + rad, z + rad, hit) || lots.some((l) => circleOBB(x, z, Math.min(rad, 1.5), l)) || world.padHash.query(x - 1, z - 1, x + 1, z + 1, (o) => (circleOBB(x, z, 0.9, o) ? true : undefined)); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + r()) * C, z = z0 + (j + r()) * C, roll = r();
    if (geo.plaza && geo.plaza(x, z) > 0.05) continue; // kövezett nagy tér
    let p = geo.forestAt(x, z) * density, kind = -1;
    const urban = world.isCity(x, z) || tile.town;
    let park = geo.parkAt ? geo.parkAt(x, z) : 0;
    for (const [px, pz, pr] of PARKS) { const d = Math.hypot(x - px, z - pz); if (d < pr) park = Math.max(park, 1 - d / pr * 0.5); }
    if (urban) p = Math.max(p, 0.13, park * 0.42); else p = Math.max(p, 0.011);
    const shrub = roll > p && roll < p + (urban ? 0.05 : 0.03 + 0.3 * p * (1 - p)); // aljnövényzet, erdőszéli bokrok
    if (roll > p && !shrub) continue;
    const h = geo.groundAt(x, z);
    if (h < 3 || geo.shoreAt(x, z) < 10 || !net.isClear(x, z, urban ? 2.2 : 4.5) || (world.islands && world.islands.at(x, z)) || blocked(x, z, 2.6)) continue;
    if (shrub) { trees.push({ k: 5, x, y: h, z, s: r.range(0.65, 1.35), r: r() * 6.28, hk: r.range(0.8, 1.15) }); continue; }
    const con = noise2(x / 300 + 5, z / 300) + (h - 60) / 220, q = r();
    // erdőben magasabb, karcsúbb fák; parkban, réten a terebélyes tölgy is elfér
    kind = !urban && r() < con * 0.9 - 0.12 ? 1 : !urban && r() < 0.06 ? 2 : q < 0.34 ? 0 : q < 0.66 ? 3 : q < 0.84 ? 4 : 0;
    if ((park || (!urban && geo.forestAt(x, z) < 0.25)) && r() < 0.45 && net.isClear(x, z, 8) && !blocked(x, z, 8.5) && !trees.some((t) => t.k !== 5 && Math.hypot(t.x - x, t.z - z) < 7)) kind = 6;
    if (urban && !park && kind === 0 && blocked(x, z, 4.2)) kind = 3;
    trees.push({ k: kind, x, y: h, z, s: kind === 6 ? r.range(0.8, 1.05) : kind === 2 ? r.range(0.85, 1.1) : r.range(0.72, 1.3) * (urban && !park ? 0.8 : 1.06), r: r() * 6.28, hk: r.range(0.94, 1.14) });
  }
  // utcai fasorok
  for (const { e, i } of tile.samples) {
    if (e.cross && e.cross.some((c) => !c.over && Math.abs(c.s - i * e.ds) < 34)) continue; // szabad rálátás az átjáróra
    if (e.flag[i] || !e.spec.walk) { if (e.cls === 'country' && !e.flag[i] && i % 2 === 0 && noise2(e.id * 3.1, i / 22) > 0.56) for (const sd of [-1, 1]) { const p = net.pose(e, 1, i * e.ds, sd * 9.5); if (geo.shoreAt(p.x, p.z) > 14 && net.isClear(p.x, p.z, 3) && !blocked(p.x, p.z, 1.5)) trees.push({ k: noise2(e.id * 7.7, 3) > 0.5 ? 2 : 3, x: p.x, y: geo.groundAt(p.x, p.z), z: p.z, s: r.range(0.8, 1.05), r: r() * 6, hk: r.range(0.95, 1.12) }); } continue; }
    if (i % 2 || (e.spec.minor && hash2(e.id, 5) < 0.55)) continue;
    const s = i * e.ds;
    if (s < e.ta + 16 || s > e.len - e.tb - 16) continue;
    for (const sd of [-1, 1]) {
      if (walkOn(e.spec, sd) < 2 || hash2(e.id * 31 + i, sd) < 0.25 || world.inGap(e, s, sd, 5)) continue;
      const p = net.pose(e, 1, s, sd * (e.spec.half + 0.95));
      trees.push({ k: hash2(e.id, 9) < 0.55 ? 3 : 0, x: p.x, y: p.y + 0.1, z: p.z, s: r.range(0.72, 0.92) * (hash2(e.id, 9) < 0.55 ? 1 : 0.86), r: r() * 6.28, hk: r.range(1.04, 1.2), street: true });
    }
  }
  const net_ = world.net; return trees.filter((t) => {
    if ((t.k !== 5 && fence(t.x, t.z)) || (net_.onRoad && net_.onRoad(t.x, t.z, t.y, 0.5))) return false; if (t.k === 5 || t.k === 7) return true;
    // a korona ne lógjon házfalba, felüljáróba, a villamos útjába; szűk helyen karcsúbb fa áll
    { const w = freeRadius(world, t.x, t.z, CROWN[t.k] * t.s * 0.85); if (w < 1.35) return false; if (w < CROWN[t.k] * t.s * 0.8) { t.k = 3; t.s = Math.max(0.52, Math.min(t.s, w / (CROWN[3] * 0.8))); } }
    const c = CROWN[t.k] * t.s; return !deckOver(net_, t.x, t.z, t.y, c * 0.8) && !(net_.tram && net_.tram.nearest(t.x, t.z, 1.5 + c * 0.8, t.y));
  });
}

/** Lámpaoszlopok egy csempén. */
export function scatterLamps(world, tile) {
  const { net } = world, out = [], tmp = {};
  for (const { e, i } of tile.samples) {
    if (e.flag[i] === 2 || (!e.spec.walk && !(e.spec.fast && world.isCity(e.X[i], e.Z[i], 1650)))) continue;
    if (i % 4 !== 1) continue;
    const s = i * e.ds, wide = e.spec.half > 6;
    if (s < e.ta + 8 || s > e.len - e.tb - 8) continue;
    const sides = e.dual ? [1] : wide ? [-1, 1] : [((i - 1) / 4) % 2 ? 1 : -1];
    for (const sd of sides) {
      if (world.inGap(e, s, sd, 1)) continue;
      const lat = walkOn(e.spec, sd) > 1 ? e.spec.half + 0.6 : e.spec.half + (e.spec.fast ? 1 : 0.35), p = net.pose(e, 1, s, sd * lat);
      // a fényfolt az út lejtésére fekszik, különben belevágna az aszfaltba, és a vágás menet közben ugrálna
      if (world.barriers.query(p.x - 0.3, p.z - 0.3, p.x + 0.3, p.z + 0.3, (o) => (circleOBB(p.x, p.z, 0.2, o) ? true : undefined))) continue;
      const y = (d) => net.pose(e, 1, clamp(s + d, 0, e.len), 0, tmp).y, sl = (y(8) - y(-8)) / 16; let top = -1e9; for (const d of [-8, -4, 0, 4, 8]) top = Math.max(top, y(d) - sl * d);
      out.push({ x: p.x, y: p.y, z: p.z, r: Math.atan2(-(-p.tz * sd), -(p.tx * sd)), gy: top + (e.spec.walk ? 0.2 : 0.06), nx: -sl * p.tx, nz: -sl * p.tz });
    }
  }
  return out.filter((l) => !(net.onRoad && net.onRoad(l.x, l.z, l.y, 0.3)) && !wallNear(world, l.x, l.z, 0.2) && !deckOver(net, l.x, l.z, l.y, 0.4) && !(net.tram && net.tram.nearest(l.x, l.z, 1.6, l.y)));
}
