// Utcakép: a járdára felállva parkoló autók, csatornafedelek, víznyelők, padok, kukák, hirdetőoszlopok, pollerek, növényládák.
import { walkOn } from '../config.js';
import { L } from './textures.js';
import { UT } from './boltok.js';
import { rgb } from './geobuilder.js';
import { WALK_H } from './roadmesh.js';
import { KIND } from './bpfold.js';
import { rng, hash2, circleOBB, makeOBB, clamp } from '../core/utils.js';

const WHITE = [1, 1, 1], STEEL = rgb(0x8d9498), DARK = rgb(0x24282b), GREEN = rgb(0x1f3d30), CAST = rgb(0x33373a);
export const cell = (k) => [(k % 4) / 4 + 0.003, 1 - ((k >> 2) + 1) / 4 + 0.003, (k % 4) / 4 + 0.247, 1 - (k >> 2) / 4 - 0.003];
export const KINDS = [['sedan', 22], ['hatch', 27], ['estate', 17], ['suv', 18], ['city', 14], ['van', 5], ['coupe', 2]];
export const COLORS = [[0xe9ebeb, 20], [0xcfd3d4, 6], [0xaeb4b8, 14, 1], [0x7b8186, 13, 1], [0x53595f, 13, 1], [0x1a1d21, 12, 1], [0x24477a, 8, 1], [0x4a7ba5, 4, 1], [0x8a1a20, 5, 1], [0xb3202a, 3], [0x4a5f50, 3, 1], [0x9c9280, 3, 1], [0x6a4932, 2, 1]];
export const pickW = (r, A) => { let q = r() * A.reduce((a, c) => a + c[1], 0); for (const c of A) if ((q -= c[1]) <= 0) return c; return A[0]; };
export const RIM = [0xb9bec2, 0xb9bec2, 0xa4aaae, 0x6a7075, 0x2a2d30];

/** Mekkora valószínűséggel áll autó egy parkolóhelyen, és mennyire sűrű az utcabútor. */
const LOAD = { [KIND.INNER]: [0.7, 1], [KIND.CITY]: [0.66, 0.8], [KIND.HOUSES]: [0.24, 0.15], [KIND.BLOCKS]: [0.55, 0.45], [KIND.WORKS]: [0.2, 0.15], [KIND.VILLA]: [0.26, 0.12] };

/** Egy csempe utcaképe: { cars: parkoló autók, items: [{x, z, emit}] a közeli részletekhez }. */
export function planStreet(world, t, types) {
  const { net, geo } = world, cars = [], items = [], r = rng(t.ix * 7331 + t.iz * 1913 + 5), put = (x, z, emit) => items.push({ x, z, emit });
  const hit = (x, z, R) => { const f = (o) => (circleOBB(x, z, R, o) ? true : undefined), q = (g) => g.query(x - R, z - R, x + R, z + R, f); return q(world.solids) || q(world.treeSolids) || q(world.barriers); }, pad = (x, z, R) => world.padHash.query(x - R, z - R, x + R, z + R, (o) => (circleOBB(x, z, R, o) ? true : undefined));
  const lot = (x, z) => world.lots.some((l) => Math.hypot(l.x - x, l.z - z) < 14) || world.lots.some((l) => l.real && l.gate && Math.hypot(l.gate.x - x, l.gate.z - z) < 26);
  // más út burkolata fölé (szervizút, kereszteződés, párhuzamos pálya) semmi sem kerülhet
  const over = (x, z, y, e, m, s) => !!net.carriage(x, z, y, m, e, s);
  const last = new Map();
  for (const { e, i } of t.samples) {
    const sp = e.spec, s0 = i * e.ds; if (e.flag[i] || e.tunnel || e.bridge) continue; const c0 = { ...net.pose(e, 1, s0, 0) }, kd = geo.kindAt ? geo.kindAt(c0.x, c0.z) : world.isCity(c0.x, c0.z) ? KIND.CITY : 0, W = LOAD[kd] || [0.12, 0.05];
    // fedlapok és víznyelők az úttesten
    if (sp.walk > 1 && s0 > e.ta + 3 && s0 < e.len - e.tb - 3) {
      if (i % 3 === 1) for (const sd of e.dual ? [1] : [-1, 1]) { const s = s0, h = sp.half - 0.24; if (over(c0.x - c0.tz * h * sd, c0.z + c0.tx * h * sd, c0.y, e, 0.3, s0)) continue; put(c0.x, c0.z, (gb) => { const a = net.pose(e, 1, s - 0.3, 0), b = net.pose(e, 1, s + 0.3, 0), P = (o, l) => [o.x - o.tz * l * sd, o.y + 0.025, o.z + o.tx * l * sd]; const q = [P(a, h - 0.2), P(a, h + 0.2), P(b, h + 0.2), P(b, h - 0.2)]; if (sd < 0) q.reverse(); gb.quad(...q, L.UTCA, WHITE, cell(UT.DRAIN), 0, [0, 1, 0]); }); }
      if (hash2(e.id * 5 + i, 3) < 0.24) { const l = (hash2(e.id, i) - 0.5) * sp.half * 1.2, s = s0 + (hash2(i, e.id) - 0.5) * 4; if ((e.cls !== 'tram' || Math.abs(l) > 4.2) && !over(c0.x, c0.z, c0.y, e, 1, s0)) put(c0.x, c0.z, (gb) => { const p = net.pose(e, 1, s, l), C = cell(UT.MANHOLE), pts = [], uv = [], N = 14; for (let k = 0; k < N; k++) { const a = (-k / N) * 6.2832, x = Math.cos(a), z = Math.sin(a), d = 0.34 * (x * p.tx + z * p.tz), y = net.pose(e, 1, clamp(s + d, 0, e.len), 0).y; pts.push([p.x + x * 0.34, y + 0.025, p.z + z * 0.34]); uv.push([(C[0] + C[2]) / 2 + x * 0.115, (C[1] + C[3]) / 2 + z * 0.115]); } gb.poly(pts, uv, L.UTCA, WHITE); }); }
    }
    const fence = (x, z) => world.islands && world.barriers.query(x - 1.6, z - 1.6, x + 1.6, z + 1.6, (o) => (o.kind === 'rail' && segNear(o, x, z) < 1.25 ? true : undefined)); // bójasor vagy korlát mellé nem parkol senki
    if (!sp.walk || sp.walk < 2.5) continue;
    for (const sd of [-1, 1]) {
      const foot = walkOn(sp, sd); if (foot < 2.5) continue;
      // parkolóhelyek: a mintapontok közé eső rácson, hogy két csempe határán se kerüljön kettő egymásra
      const key = e.id * 2 + (sd > 0 ? 1 : 0), n0 = Math.ceil((s0 - e.ds / 2) / 5.7), n1 = Math.floor((s0 + e.ds / 2 - 0.001) / 5.7);
      if (!(sp.ow && sp.half < 4 && sd === (e.id % 2 ? 1 : -1))) for (let n = n0; n <= n1; n++) {
        const s = n * 5.7 + (hash2(key, n) - 0.5) * 0.5, block = hash2(key * 3 + 1, Math.floor(n / 7)), q = hash2(key + 11, n * 3); if (s < e.ta + 9.5 || s > e.len - e.tb - 9.5) continue; if (q > W[0] * (0.45 + block * 0.95) * (e.cls === 'tram' ? 0.5 : e.cls === 'avenue' ? 0.75 : 1)) continue;
        if ((e.cross || []).some((c) => !c.over && Math.abs(c.s - s) < 24) || world.inGap(e, s, sd, 6)) continue;
        const k = pickW(r, KINDS)[0], T = types[k], cc = pickW(r, COLORS), lat = sp.half + 0.3 + T.w / 2 + r() * 0.08, a = net.pose(e, 1, s, sd * lat), a0 = { x: a.x, y: a.y, z: a.z, tx: a.tx, tz: a.tz }, f = net.pose(e, 1, s + 1.35, sd * lat), fy = f.y, b = net.pose(e, 1, s - 1.35, sd * lat), by = b.y; if (e.flag[Math.round(clamp((s + 6) / e.ds, 0, e.n))] || e.flag[Math.round(clamp((s - 6) / e.ds, 0, e.n))]) continue;
        const dir = (hash2(n, key) < 0.86 ? sd : -sd), tx = a0.tx * dir, tz = a0.tz * dir; let bad = lot(a0.x, a0.z) || !!(world.rails && (world.rails.near(a0.x, a0.z, 3.4, a0.y) || world.rails.platAt(a0.x, a0.z, a0.y) !== null)); for (const m of [-0.4, 0, 0.4]) { const x = a0.x + tx * T.l * m, z = a0.z + tz * T.l * m; if (bad || over(x, z, a0.y, e, T.w / 2 + 0.25, s0) || fence(x, z) || hit(x, z, T.w / 2 + 0.05) || pad(x, z, T.w / 2)) { bad = true; break; } } if (bad) continue;
        const o = makeOBB(a0.x, a0.z, T.l / 2, T.w / 2, tx, tz); o.y = a0.y; o.kind = 'car'; o.off = false; world.barriers.insert(o, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r);
        cars.push({ type: k, x: a0.x, y: a0.y + WALK_H + 0.005, z: a0.z, hd: Math.atan2(tx, tz) + (r() - 0.5) * 0.03, pitch: Math.atan2((fy - by) * dir, 2.7), color: cc[0], look: r() * 0.9 + (cc[2] ? 1 : 0), rimc: k === 'van' || k === 'city' ? 0xa4aaae : r.pick(RIM), steer: r() < 0.3 ? (r() - 0.5) * 0.7 : 0, spin: r() * 6, obb: o });
      }
      // utcabútor a szegély melletti sávban
      if (world.city || s0 < e.ta + 5 || s0 > e.len - e.tb - 5 || world.inGap(e, s0, sd, 3)) continue; /* a valódi várost a felmért tárgyak rendezik be */ const h = hash2(e.id * 17 + i, sd * 7 + 9); if (h > W[1] * 0.42) continue; if (i - (last.get(key) ?? -9) < 2) continue;
      const wide = foot > 3.8, s = s0 + 1.1, l = sp.half + (wide ? 0.85 : 0.6), p = { ...net.pose(e, 1, s, sd * l) }, k = hash2(i * 3 + 1, e.id * 7 + sd), y = p.y + WALK_H, ax = p.tx, az = p.tz, ix = p.tz * sd, iz = -p.tx * sd; // (ix, iz): az úttest felé
      const kind = k < 0.2 ? 'kuka' : k < 0.36 && wide ? 'oszlop' : k < 0.52 && wide ? 'pad' : k < 0.66 ? 'lada' : k < 0.78 ? 'ora' : k < 0.9 ? 'bringa' : 'szekreny', R = { kuka: 0.3, oszlop: 0.75, pad: 0.95, lada: 0.85, ora: 0.25, bringa: 1.0, szekreny: 0.6 }[kind]; if (over(p.x, p.z, p.y, e, R + 0.2, s0) || hit(p.x, p.z, R) || world.treeSolids.query(p.x - 2, p.z - 2, p.x + 2, p.z + 2, (o) => (Math.hypot(o.x - p.x, o.z - p.z) < R + 0.85 ? true : undefined)) || pad(p.x, p.z, R) || lot(p.x, p.z)) continue; last.set(key, i);
      if (kind !== 'bringa') { const o = makeOBB(p.x, p.z, kind === 'pad' || kind === 'lada' ? 0.8 : kind === 'oszlop' ? 0.62 : kind === 'szekreny' ? 0.5 : 0.12, kind === 'oszlop' ? 0.62 : 0.25, ax, az); o.y = p.y; o.kind = 'pole'; world.barriers.insert(o, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r); }
      put(p.x, p.z, (gb) => FURN[kind](gb, p.x, y, p.z, ax, az, ix, iz, Math.floor(h * 1e4)));
    }
  }
  // facsemeték tányérja a járdán
  for (const a of t.list0 || []) if (a.street) put(a.x, a.z, (gb) => { const y = a.y - 0.1 + WALK_H, q = 0.62, n = net.nearest(a.x, a.z, 14, a.y); if (!n) return; const p = net.pose(n.e, 1, n.s, 0), P = (u, v, h) => [a.x + p.tx * u - p.tz * v, y + h, a.z + p.tz * u + p.tx * v]; gb.quad(P(-q, q, 0.03), P(q, q, 0.03), P(q, -q, 0.03), P(-q, -q, 0.03), L.GRAVEL, rgb(0x7d6a55), [0, 0, 0.4, 0.4], 0, [0, 1, 0]); for (const [u, v, l, w] of [[0, q, q, 0.05], [0, -q, q, 0.05], [q, 0, 0.05, q], [-q, 0, 0.05, q]]) { const c = P(u, v, 0); gb.box(c[0], y - 0.05, c[2], l, w, y + 0.07, p.tx, p.tz, L.CONCRETE, WHITE); } });
  return { cars, items };
}

const segNear = (o, x, z) => { const dx = x - o.x, dz = z - o.z, t = clamp(dx * o.ux + dz * o.uz, -o.hl, o.hl); return Math.hypot(dx - o.ux * t, dz - o.uz * t); };
export const FURN = {
  kuka(g, x, y, z) { g.cyl(x, y, z, 0.05, 0.05, y + 0.22, 6, L.PLAIN, DARK); g.cyl(x, y + 0.2, z, 0.2, 0.24, y + 0.86, 12, L.PLAIN, GREEN); g.cyl(x, y + 0.86, z, 0.26, 0.26, y + 0.92, 12, L.PLAIN, STEEL, { cap: true }); g.cyl(x, y + 1.0, z, 0.25, 0.12, y + 1.1, 12, L.PLAIN, GREEN, { cap: true }); for (const s of [-1, 1]) g.beam([x + s * 0.2, y + 0.9, z], [x + s * 0.2, y + 1.02, z], 0.012, STEEL); },
  oszlop(g, x, y, z, ax, az, ix, iz, n) {
    g.cyl(x, y, z, 0.68, 0.66, y + 0.42, 20, L.STONE, rgb(0xb7afa2), { ur: 1 }); const C = [UT.POSTER1, UT.POSTER2, UT.POSTER3, UT.POSTER4], N = 16, R = 0.6; g.cyl(x, y + 0.42, z, 0.58, 0.58, y + 2.9, N, L.PLASTER, rgb(0xcfc9ba));
    for (let row = 0; row < 2; row++) for (let q = 0; q < 4; q++) { const c = cell(C[(q + row * 2 + n) % 4]); for (let k = 0; k < 4; k++) { const a = -((q * 4 + k) / N) * 6.2832, b = -((q * 4 + k + 1) / N) * 6.2832, y0 = y + 0.5 + row * 1.2, y1 = y0 + 1.14, u = (t) => c[0] + ((c[2] - c[0]) * t) / 4; g.quad([x + Math.cos(a) * R, y0, z + Math.sin(a) * R], [x + Math.cos(b) * R, y0, z + Math.sin(b) * R], [x + Math.cos(b) * R, y1, z + Math.sin(b) * R], [x + Math.cos(a) * R, y1, z + Math.sin(a) * R], L.UTCA, WHITE, [u(k), c[1], u(k + 1), c[3]]); } }
    g.cyl(x, y + 2.9, z, 0.66, 0.74, y + 3.06, 20, L.PLAIN, GREEN); g.cyl(x, y + 3.06, z, 0.74, 0.74, y + 3.12, 20, L.PLAIN, GREEN, { cap: true }); g.dome(x, y + 3.12, z, 0.62, 0.5, 16, L.PLAIN, GREEN, 4); g.cyl(x, y + 3.6, z, 0.05, 0.01, y + 3.95, 6, L.PLAIN, GREEN);
  },
  pad(g, x, y, z, ax, az, ix, iz) { // öntöttvas lábú pad, háttal az útnak
    const P = (u, v, h) => [x + ax * u - ix * v, y + h, z + az * u - iz * v], W = rgb(0x8a5d36); for (const s of [-0.68, 0.68]) { g.beam(P(s, -0.2, 0), P(s, -0.17, 0.44), 0.028, CAST); g.beam(P(s, 0.24, 0), P(s, 0.2, 0.42), 0.028, CAST); g.beam(P(s, -0.2, 0.42), P(s, 0.24, 0.42), 0.024, CAST); g.beam(P(s, -0.18, 0.42), P(s, -0.3, 0.88), 0.022, CAST); }
    for (const v of [-0.14, -0.03, 0.08, 0.19]) { const c = P(0, v, 0.44); g.box(c[0], c[1], c[2], 0.85, 0.045, c[1] + 0.035, ax, az, L.WOOD, W, { bottom: true }); } for (const [v, h] of [[-0.215, 0.56], [-0.245, 0.68], [-0.275, 0.8]]) { const c = P(0, v, h); g.box(c[0], c[1], c[2], 0.85, 0.016, c[1] + 0.085, ax, az, L.WOOD, W, { bottom: true }); }
  },
  lada(g, x, y, z, ax, az, ix, iz, n) {
    g.box(x, y, z, 0.72, 0.27, y + 0.46, ax, az, L.CONCRETE, rgb(n % 2 ? 0xc9c4ba : 0x7a5a3e), { noTop: true }); const P = (u, v, h) => [x + ax * u + ix * v, y + h, z + az * u + iz * v]; g.box(x, y + 0.36, z, 0.69, 0.24, y + 0.43, ax, az, L.UTCA, WHITE, { topCol: WHITE, uv: () => cell(UT.SOIL) });
    for (let k = 0; k < 9; k++) { const u = -0.56 + k * 0.14, v = ((k * 7) % 3 - 1) * 0.09, h = 0.24 + ((k * 5) % 4) * 0.05, c = P(u, v, 0.4); g.dome(c[0], c[1], c[2], 0.13, h, 6, L.HEDGE, rgb([0xbfd0a0, 0xa9c08d][k % 2]), 2); const f = P(u + 0.03, v + 0.05, 0.4 + h * 0.86); g.dome(f[0], f[1], f[2], 0.045, 0.05, 5, L.PLAIN, rgb([0xc83a4c, 0xe6dfe8, 0xd9a53a][(k + n) % 3]), 2); }
  },
  ora(g, x, y, z, ax, az, ix, iz) { g.box(x, y, z, 0.09, 0.09, y + 1.0, ax, az, L.PLAIN, rgb(0x5d666c)); const P = (u, v, h) => [x + ax * u - ix * v, y + h, z + az * u - iz * v]; g.box(x, y + 1.0, z, 0.17, 0.12, y + 1.7, ax, az, L.PLAIN, rgb(0x1d4f9a)); const s = ax * -iz - az * -ix > 0 ? 1 : -1; g.quad(P(-0.16 * s, 0.125, 1.02), P(0.16 * s, 0.125, 1.02), P(0.16 * s, 0.125, 1.68), P(-0.16 * s, 0.125, 1.68), L.UTCA, WHITE, cell(UT.PARKING)); },
  szekreny(g, x, y, z, ax, az, ix, iz) { g.box(x, y, z, 0.48, 0.17, y + 0.1, ax, az, L.CONCRETE, WHITE); g.box(x, y + 0.1, z, 0.46, 0.16, y + 1.2, ax, az, L.UTCA, WHITE, { uv: () => cell(UT.BOX), noTop: true }); g.box(x, y + 1.2, z, 0.49, 0.19, y + 1.25, ax, az, L.PLAIN, rgb(0x8b9188)); },
  bringa(g, x, y, z, ax, az, ix, iz, n) {
    const P = (u, v, h) => [x + ax * u + ix * v, y + h, z + az * u + iz * v]; for (const u of [-0.7, 0, 0.7]) { g.beam(P(u, -0.3, 0), P(u, -0.3, 0.75), 0.02, STEEL); g.beam(P(u, 0.3, 0), P(u, 0.3, 0.75), 0.02, STEEL); g.beam(P(u, -0.32, 0.75), P(u, 0.32, 0.75), 0.02, STEEL); }
    const C = [0x2c6e8f, 0xb0382e, 0x3a3d40, 0x4d7a4a]; for (let k = 0; k < 2; k++) if ((n >> k) & 1 || !k) { const u = -0.6 + k * 0.7, c = rgb(C[(n + k) % 4]), Q = (v, h, d = 0) => P(u + d, v, h), B = (a, b, w = 0.014, q = c) => g.beam(a, b, w, q); for (const w of [-0.5, 0.5]) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, b = ((i + 1) / 12) * 6.2832; B(Q(w + Math.cos(a) * 0.33, 0.34 + Math.sin(a) * 0.33), Q(w + Math.cos(b) * 0.33, 0.34 + Math.sin(b) * 0.33), 0.016, DARK); if (i % 2) B(Q(w, 0.34), Q(w + Math.cos(a) * 0.32, 0.34 + Math.sin(a) * 0.32), 0.0025, STEEL); }
      B(Q(-0.5, 0.34), Q(-0.05, 0.3)); B(Q(-0.05, 0.3), Q(-0.2, 0.8)); B(Q(-0.5, 0.34), Q(-0.18, 0.72), 0.009); B(Q(-0.05, 0.3), Q(0.38, 0.74), 0.018); B(Q(-0.18, 0.74), Q(0.36, 0.84), 0.015); B(Q(0.5, 0.34), Q(0.34, 0.98)); B(Q(0.3, 1.0, -0.27), Q(0.3, 1.0, 0.27), 0.012, STEEL); B(Q(-0.34, 0.92), Q(-0.1, 0.92), 0.045, DARK); }
  },
};

/** A parkoló autók kirajzolása a forgalom járműveivel együtt; a balesetek és lezárások helyén eltűnnek. */
export class Parked {
  constructor(world) { this.world = world; this.t = 0; this.near = []; }
  /** clear: [{x, z, r}] szabadon hagyandó körök. */
  update(dt, x, z, clear, range) { if ((this.t -= dt) > 0) return; this.t = 0.35; const N = (this.near = []); for (const t of this.world.tilesNear(x, z, range + 20)) for (const c of t.cars || []) { const d = Math.hypot(c.x - x, c.z - z); if (d > range + 20) continue; const off = clear.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < q.r); c.obb.off = off; if (!off) N.push(c); } }
  draw(F, cx, cz, fx, fz, all, range) { const st = (this._st ||= [-1, 0, 0, 0]); for (const c of this.near) { const dx = c.x - cx, dz = c.z - cz, d = Math.hypot(dx, dz); if (d > range || (!all && dx * fx + dz * fz < -14)) continue; F.add(c.type, c, c.color, st, d * 1.35); } }
}
