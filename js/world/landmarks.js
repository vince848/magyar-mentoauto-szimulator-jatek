// Nevezetességek, hidak felszerkezete, alagútkapuk, városi templomok és útjelző táblák.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { polar, TOWNS, project, widen } from './mapdata.js';
import { makeOBB, obbOverlap, clamp } from '../core/utils.js';
import { emitChurch } from './churches.js';
import { BP_LANDMARKS } from './bpadat.js';

const W = [1, 1, 1], CREAM = rgb(0xeadfc6), STONE = rgb(0xd6cab2), GREEN = rgb(0x5d9480), GOLD = rgb(0xe0b040), DARK = rgb(0x4d5157);
const fac = (bay, fh) => (w, h) => [0, 0, Math.max(1, Math.round(w / bay)) / 4, Math.max(1, Math.round(h / fh)) / 4];

/** Helyi koordináta-rendszer: f(u,v) → világ; u: hossztengely, v: jobbra. */
function local(x, z, rot) {
  const ux = Math.cos(rot), uz = Math.sin(rot);
  return { ux, uz, at: (u, v) => [x + ux * u - uz * v, z + uz * u + ux * v] };
}
function spire(gb, x, y, z, r, h, col = DARK, body = CREAM, hb = h * 0.45) {
  gb.box(x, y, z, r, r, y + hb, 1, 0, L.PLAIN, body, { noTop: true });
  gb.cyl(x, y + hb, z, r * 1.25, 0.02, y + h, 6, L.PLAIN, col);
}

const EMIT = {
  parliament(gb, o) {
    const { x, z, y, rot } = o, l = local(x, z, rot), { ux, uz, at } = l;
    const b = (u, v, hl, hw, y0, y1, lay, col, opt) => { const p = at(u, v); gb.box(p[0], y + y0, p[1], hl, hw, y + y1, ux, uz, lay, col, opt); };
    const roof = rgb(0x8c4a3c), uv = fac(3.2, 4.2);
    b(0, 0, 60, 15, -1, 13, L.ECL_B, CREAM, { noTop: true, uv });
    for (const s of [-1, 1]) {
      b(s * 25, 0, 13, 17, -1, 18, L.ECL_B, CREAM, { noTop: true, uv });
      let p = at(s * 25, 0); gb.roof(p[0], y + 18, p[1], 13, 17, 9, ux, uz, 5, L.SLATE, roof, 0.4);
      p = at(s * 48, 0); gb.roof(p[0], y + 13, p[1], 12, 15, 7, ux, uz, 5, L.SLATE, roof, 0.4);
      for (const [u, v] of [[12, 17], [38, 17], [12, -17], [38, -17]]) { p = at(s * u, v); spire(gb, p[0], y + 14, p[1], 1.5, 17); }
      for (const v of [-15, 15]) { p = at(s * 60, v); spire(gb, p[0], y + 8, p[1], 1.8, 17); }
    }
    b(0, 0, 13, 20, -1, 20, L.ECL_B, CREAM, { top: L.SLATE, topCol: roof, uv });
    for (const u of [-13, 13]) for (const v of [-20, 20]) { const p = at(u, v); spire(gb, p[0], y + 10, p[1], 1.9, 30); }
    const [cx, cz] = at(0, 0);
    gb.cyl(cx, y + 20, cz, 10.5, 10.5, y + 33, 16, L.ECL_B, CREAM, { ur: 4, vr: 0.75 });
    for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; spire(gb, cx + Math.cos(a) * 11, y + 24, cz + Math.sin(a) * 11, 0.5, 13, DARK); }
    gb.dome(cx, y + 33, cz, 10.2, 15, 16, L.SLATE, roof, 7);
    gb.cyl(cx, y + 47, cz, 2, 1.7, y + 53, 8, L.PLAIN, CREAM);
    gb.cyl(cx, y + 53, cz, 2.1, 0.02, y + 66, 8, L.PLAIN, DARK);
    // dunai homlokzat ívsora
    for (let i = -14; i <= 14; i++) { const p = at(i * 4, 15.4); gb.box(p[0], y, p[1], 0.35, 0.5, y + 13.8, ux, uz, L.PLAIN, CREAM); }
  },
  basilica(gb, o) {
    const { x, z, y, rot, col = STONE, dome = GREEN, s = 1 } = o, { ux, uz, at } = local(x, z, rot);
    const b = (u, v, hl, hw, y0, y1, lay = L.STONE, opt) => { const p = at(u * s, v * s); gb.box(p[0], y + y0, p[1], hl * s, hw * s, y + y1 * s, ux, uz, lay, col, opt); };
    b(0, 0, 22, 9, -1, 16, L.ECL_B, { noTop: true, uv: fac(5, 8) }); let p = at(0, 0); gb.roof(p[0], y + 16 * s, p[1], 22 * s, 9 * s, 5 * s, ux, uz, 0.05, L.PLAIN, dome, 0.4, col);
    b(0, 0, 9, 16, -1, 16, L.ECL_B, { top: L.PLAIN, uv: fac(5, 8) });
    gb.cyl(p[0], y + 16 * s, p[1], 8 * s, 8 * s, y + 25 * s, 18, L.ECL_A, col, { ur: 4, vr: 0.5 });
    gb.dome(p[0], y + 25 * s, p[1], 8.2 * s, 10 * s, 18, L.PLAIN, dome, 7);
    gb.cyl(p[0], y + 34.5 * s, p[1], 1.4 * s, 1.2 * s, y + 39 * s, 8, L.PLAIN, col); gb.cyl(p[0], y + 39 * s, p[1], 1.5 * s, 0.02, y + 44 * s, 8, L.PLAIN, GOLD);
    for (const v of [-10, 10]) {
      b(20, v, 3.6, 3.6, -1, 28, L.ECL_B, { noTop: true, uv: fac(3.6, 7) }); p = at(20 * s, v * s);
      gb.dome(p[0], y + 28 * s, p[1], 3.7 * s, 5 * s, 10, L.PLAIN, dome, 4); gb.cyl(p[0], y + 32.5 * s, p[1], 0.5, 0.02, y + 37 * s, 6, L.PLAIN, GOLD);
    }
    for (let i = -3; i <= 3; i++) { const q = at(24 * s, i * 2.2 * s); gb.cyl(q[0], y, q[1], 0.7 * s, 0.6 * s, y + 11 * s, 8, L.PLAIN, W); }
    b(24, 0, 1.6, 8.4, 11, 13, L.PLAIN); b(25, 0, 2.4, 9, -1, 0.7, L.STONE);
  },
  /** Városi templom (churches.js). */
  church: emitChurch,
  castle(gb, o) {
    const { x, z, y, rot } = o, { ux, uz, at } = local(x, z, rot), col = rgb(0xe8d9ae);
    const b = (u, v, hl, hw, y0, y1, lay = L.ECL_A, opt) => { const p = at(u, v); gb.box(p[0], y + y0, p[1], hl, hw, y + y1, ux, uz, lay, col, opt); };
    const wing = (u, v, hl, hw) => { b(u, v, hl, hw, 0, 14, L.ECL_A, { noTop: true, uv: fac(3.4, 4) }); const p = at(u, v); gb.roof(p[0], y + 14, p[1], hl, hw, 4.5, ux, uz, hw * 0.8, L.PLAIN, GREEN, 0.4); };
    b(0, 1, 46, 15, -26, 0, L.STONE, { top: L.COBBLE, uv: (w, h) => [0, 0, w / 8, h / 8] }); // bástyafal a hegyoldalban
    wing(-24, 0, 16, 8); wing(24, 0, 16, 8); wing(-41, 2, 5, 13); wing(41, 2, 5, 13);
    b(0, 0, 9, 10, 0, 18, L.ECL_B, { uv: fac(3.4, 5) });
    const [cx, cz] = at(0, 0);
    gb.cyl(cx, y + 18, cz, 7.2, 7.2, y + 27, 16, L.ECL_A, col, { ur: 4, vr: 0.5 });
    gb.dome(cx, y + 27, cz, 7.4, 9.5, 16, L.PLAIN, GREEN, 6); gb.cyl(cx, y + 36, cz, 1.3, 1.1, y + 39.5, 8, L.PLAIN, col); gb.cyl(cx, y + 39.5, cz, 1.4, 0.02, y + 43, 8, L.PLAIN, GREEN);
    b(0, 22, 46, 0.8, -26, 1, L.STONE, { uv: (w, h) => [0, 0, w / 8, h / 8] });
  },
  matyas(gb, o) {
    const { x, z, y, rot } = o, { ux, uz, at } = local(x, z, rot), col = rgb(0xf1ead8);
    let p = at(0, 0); gb.box(p[0], y - 18, p[1], 14, 6, y + 13, ux, uz, L.ECL_B, col, { noTop: true, uv: fac(4, 9) });
    gb.roof(p[0], y + 13, p[1], 14, 6, 9, ux, uz, 0.05, L.TILE, rgb(0xffc27a), 0.4, col);
    p = at(12, 5); gb.cyl(p[0], y - 18, p[1], 3, 2.8, y + 26, 8, L.ECL_A, col, { ur: 1.5, vr: 1.5 });
    for (let k = 0; k < 8; k++) { const a = k * 0.785; gb.cyl(p[0] + Math.cos(a) * 3, y + 25, p[1] + Math.sin(a) * 3, 0.45, 0.02, y + 31, 4, L.PLAIN, col); }
    gb.cyl(p[0], y + 26, p[1], 2.7, 0.02, y + 50, 8, L.PLAIN, rgb(0xcfc4ac));
    // Halászbástya: kúpos tornyok és mellvéd
    for (let i = -3; i <= 3; i++) { p = at(i * 9 + 2, 21); gb.cyl(p[0], y - 26, p[1], 2.6, 2.4, y + 6.5, 10, L.STONE, rgb(0xf3ecdc)); gb.cyl(p[0], y + 6.5, p[1], 2.9, 0.02, y + 14, 10, L.PLAIN, rgb(0xe8e0cf)); }
    p = at(2, 21); gb.box(p[0], y - 26, p[1], 28, 0.7, y + 2.6, ux, uz, L.STONE, rgb(0xf3ecdc));
  },
  citadella(gb, o) {
    const { x, z, y } = o, c = rgb(0xc8bda6);
    gb.box(x, y - 16, z, 26, 9, y + 9, 0.94, -0.341, L.STONE, c, { top: L.GRAVEL, uv: (w, h) => [0, 0, w / 8, h / 8] });
    const sx = x + 26, sz = z + 24;
    gb.box(sx, y - 30, sz, 4, 4, y + 3, 1, 0, L.STONE, W); gb.box(sx, y + 3, sz, 2.1, 2.1, y + 20, 1, 0, L.PLAIN, rgb(0xe9e4d8));
    gb.cyl(sx, y + 20, sz, 1.4, 0.8, y + 29, 8, L.PLAIN, GREEN); gb.dome(sx, y + 29, sz, 0.9, 1.5, 8, L.PLAIN, GREEN, 3);
    gb.beam([sx, y + 28, sz], [sx - 1.6, y + 33, sz], 0.3, GREEN); gb.beam([sx, y + 28, sz], [sx + 1.6, y + 33, sz], 0.3, GREEN); gb.beam([sx - 3, y + 33.2, sz], [sx + 3, y + 33.2, sz], 0.35, GREEN);
  },
  heroes(gb, o) {
    const { x, z, y, rot } = o, { ux, uz, at } = local(x, z, rot), c = rgb(0xe6dcc6);
    gb.box(x, y - 0.5, z, 20, 34, y + 0.12, ux, uz, L.COBBLE, W);
    gb.box(x, y, z, 3.4, 3.4, y + 5, ux, uz, L.STONE, c); gb.cyl(x, y + 5, z, 1.3, 1.1, y + 34, 14, L.PLAIN, c); gb.box(x, y + 34, z, 1.8, 1.8, y + 35.4, ux, uz, L.PLAIN, c);
    gb.cyl(x, y + 35.4, z, 0.9, 0.4, y + 40, 8, L.PLAIN, GREEN); for (const s of [-1, 1]) { const p = at(0, s * 2.4); gb.beam([x, y + 38, z], [p[0], y + 40.4, p[1]], 0.35, GREEN); }
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = 0.35 + i * 0.13, p = at(20 - Math.cos(a) * 28, s * Math.sin(a) * 32), q = at(20 - Math.cos(a + 0.13) * 28, s * Math.sin(a + 0.13) * 32);
      gb.cyl(p[0], y, p[1], 0.6, 0.55, y + 11, 8, L.PLAIN, c);
      if (i < 8) { gb.beam([p[0], y + 11.6, p[1]], [q[0], y + 11.6, q[1]], 0.9, c); gb.cyl((p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, 0.7, 0.4, y + 5, 6, L.PLAIN, GREEN); }
    }
  },
  vajda(gb, o) {
    const { x, z, y, rot } = o, { ux, uz, at } = local(x, z, rot), c = rgb(0xd9cfb8);
    gb.box(x, y - 1, z, 13, 6, y + 10, ux, uz, L.STONE, c, { noTop: true }); gb.roof(x, y + 10, z, 13, 6, 7, ux, uz, 3, L.TILE, rgb(0xd8a08a), 0.3);
    for (const [u, v, r, h] of [[-14, -5, 2.6, 24], [14, 5, 3.2, 30], [14, -7, 2.2, 18], [0, 8, 2.8, 21]]) { const p = at(u, v); gb.cyl(p[0], y - 1, p[1], r, r, y + h * 0.62, 10, L.STONE, c); gb.cyl(p[0], y + h * 0.62, p[1], r * 1.25, 0.02, y + h, 10, L.TILE, rgb(0xc98a74)); }
  },
  station(gb, o) {
    const { x, z, y, rot, col = rgb(0xe9d3a4) } = o, { ux, uz, at } = local(x, z, rot);
    const N = 9;
    for (let i = 0; i < N; i++) { // dongaboltozatú csarnok
      const a0 = (i / N) * Math.PI, a1 = ((i + 1) / N) * Math.PI, f = (a, u) => { const p = at(u, Math.cos(a) * 15); return [p[0], y + 5 + Math.sin(a) * 15, p[1]]; };
      gb.quad(f(a0, -26), f(a0, 24), f(a1, 24), f(a1, -26), L.GLASS, rgb(0xb8c4c8), [0, 0, 4, 0.6]);
      const c = at(-26, 0); gb.tri(f(a1, -26), [c[0], y + 5, c[1]], f(a0, -26), L.GLASS, rgb(0xdfe9ee), [[0, 0], [1, 1], [0, 1]]);
    }
    gb.box(x, y - 1, z, 25, 15, y + 5, ux, uz, L.STONE, col, { noTop: true });
    for (const s of [-1, 1]) {
      let p = at(-23, s * 21); gb.box(p[0], y - 1, p[1], 5, 6, y + 16, ux, uz, L.ECL_B, col, { top: L.GRAVEL, uv: fac(4, 5.5) }); gb.dome(p[0], y + 16, p[1], 4.4, 4, 4, L.SLATE, W, 4);
      p = at(2, s * 19); gb.box(p[0], y - 1, p[1], 20, 4, y + 10, ux, uz, L.ECL_B, col, { top: L.GRAVEL, uv: fac(4, 5.5) });
    }
  },
  arena(gb, o) {
    const { x, z, y, rot } = o, S = 40, rx = 60, rz = 46, { at } = local(x, z, rot);
    const p = (a, k, h) => { const q = at(Math.cos(a) * rx * k, Math.sin(a) * rz * k); return [q[0], y + h, q[1]]; };
    for (let i = 0; i < S; i++) {
      const a = (i / S) * 6.2832, b = ((i + 1) / S) * 6.2832, c = i % 2 ? rgb(0xd5d8da) : rgb(0xb9c0c4);
      gb.quad(p(b, 0.93, -1), p(a, 0.93, -1), p(a, 1, 22), p(b, 1, 22), L.CONCRETE, c, [0, 0, 1, 2]);
      gb.quad(p(b, 1, 22), p(a, 1, 22), p(a, 0.66, 27), p(b, 0.66, 27), L.PLAIN, rgb(0xe6e9ea));
      gb.quad(p(a, 0.66, 27), p(a, 0.66, 25.5), p(b, 0.66, 25.5), p(b, 0.66, 27), L.PLAIN, rgb(0x9aa0a4));
      gb.quad(p(a, 0.92, 19), p(a, 0.6, 1), p(b, 0.6, 1), p(b, 0.92, 19), L.PLAIN, i % 6 < 2 ? rgb(0xb3353a) : i % 6 < 4 ? rgb(0xe8e8e8) : rgb(0x3f7a52));
      gb.tri(p(b, 0.6, 0.4), p(a, 0.6, 0.4), [x, y + 0.4, z], L.PLAIN, rgb(0x4d8a3a));
    }
  },
  tower(gb, o) {
    const { x, z, y } = o, h = 118, c = rgb(0xdfe9ee);
    gb.box(x, y - 1, z, 30, 13, y + 16, 0, 1, L.GLASS, c, { top: L.GRAVEL, uv: fac(3, 3.5) });
    for (let i = 0; i < 6; i++) { const w = 13 - i * 0.7; gb.box(x, y + 16 + i * 17, z, w, w * 0.72, y + 33 + i * 17, 0, 1, L.GLASS, c, { top: L.GRAVEL, uv: fac(3, 3.5), seed: i }); }
    gb.box(x, y + h, z, 0.3, 0.3, y + h + 8, 1, 0, L.PLAIN, rgb(0xff3322), { seed: 101.5 });
  },
  lookout(gb, o) {
    const { x, z, y } = o, c = rgb(0xf2ecdc);
    for (let i = 0; i < 4; i++) { const r = 6.5 - i * 1.3; gb.cyl(x, y - 2 + i * 6.5, z, r, r, y + 4.5 + i * 6.5, 14, L.ECL_B, c, { ur: 2, vr: 0.25, cap: true }); gb.cyl(x, y + 4.2 + i * 6.5, z, r + 0.5, r + 0.5, y + 5.2 + i * 6.5, 14, L.PLAIN, W, { cap: true }); }
    gb.cyl(x, y + 24, z, 1.6, 0.02, y + 28, 8, L.PLAIN, DARK);
  },
  tv(gb, o) {
    const { x, z, y } = o;
    gb.cyl(x, y - 4, z, 5, 3, y + 40, 14, L.CONCRETE, W); gb.cyl(x, y + 40, z, 3.2, 8, y + 46, 16, L.CONCRETE, W); gb.cyl(x, y + 46, z, 8, 7.2, y + 53, 16, L.GLASS, W, { ur: 4, vr: 0.5, cap: true });
    gb.cyl(x, y + 53, z, 1.8, 1.2, y + 80, 8, L.PLAIN, W); for (let i = 0; i < 4; i++) gb.cyl(x, y + 80 + i * 7, z, 0.7, 0.6, y + 87 + i * 7, 6, L.PLAIN, i % 2 ? W : rgb(0xd23b30), { cap: true });
    gb.box(x, y + 108, z, 0.5, 0.5, y + 109, 1, 0, L.PLAIN, rgb(0xff3322), { seed: 92 });
  },
  /** Visegrádi Fellegvár: hegytetőn ülő, szabálytalan várfal tornyokkal és öregtoronnyal. */
  fort(gb, o) {
    const { x, z, y } = o, u = o.obb, at = (a, b) => [x + u.ux * a - u.uz * b, z + u.uz * a + u.ux * b], c = rgb(0xc9b691), r = rgb(0xd9b9a0), P = [[-24, -9], [-6, -15], [16, -13], [25, 2], [13, 14], [-12, 13]];
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], m = at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), tx = (u.ux * dx - u.uz * dz) / l, tz = (u.uz * dx + u.ux * dz) / l, w = at(...p);
      gb.box(m[0], y - 16, m[1], l / 2, 0.8, y + 7, tx, tz, L.STONE, c);
      for (let k = 0; k < l / 2.4; k++) { const f = (k + 0.5) / (l / 2.4) - 0.5; gb.box(m[0] + tx * l * f, y + 7, m[1] + tz * l * f, 0.6, 0.8, y + 8.1, tx, tz, L.STONE, c); }
      gb.cyl(w[0], y - 16, w[1], 3.2, 2.9, y + (i % 2 ? 9 : 12), 10, L.STONE, c, { cap: true });
      if (i % 2 === 0) gb.cyl(w[0], y + 12, w[1], 3.5, 0.05, y + 17, 10, L.TILE, r);
    });
    const k = at(4, -2), h = at(-9, 1); gb.box(k[0], y - 8, k[1], 5.4, 5, y + 17, u.ux, u.uz, L.STONE, c); gb.roof(k[0], y + 17, k[1], 5.4, 5, 5.5, u.ux, u.uz, 4.6, L.TILE, r, 0.5);
    gb.box(h[0], y - 8, h[1], 7, 4.4, y + 8, u.ux, u.uz, L.STONE, c); gb.roof(h[0], y + 8, h[1], 7, 4.4, 4.2, u.ux, u.uz, 0.05, L.TILE, r, 0.5, c);
  },
  minaret(gb, o) { const { x, z, y } = o; gb.cyl(x, y - 1, z, 2, 1.7, y + 26, 14, L.STONE, W); gb.cyl(x, y + 26, z, 2.6, 2.6, y + 27, 14, L.PLAIN, STONE, { cap: true }); gb.cyl(x, y + 27, z, 1.4, 1.4, y + 32, 14, L.STONE, W); gb.cyl(x, y + 32, z, 1.6, 0.02, y + 39, 14, L.PLAIN, DARK); },
};

/** A nevezetességek listája (terep ismerete nélkül is lefoglalható alapterülettel). */
export function listLandmarks(net, lots = []) {
  const q = Math.PI / 2, out = [
    { f: 'parliament', x: -190, z: -335, rot: q, hl: 64, hw: 22 },
    { f: 'basilica', p: polar(334, -39.5), rot: Math.PI - 0.69, hl: 28, hw: 17 },
    { f: 'castle', x: -574, z: -106, rot: q, hl: 47, hw: 16, hill: true },
    { f: 'matyas', x: -578, z: -205, rot: q, hl: 30, hw: 10, hill: true },
    { f: 'citadella', x: -602, z: 238, rot: -0.347, hl: 27, hw: 10, hill: true },
    { f: 'heroes', p: polar(842, -23.5), rot: -0.41, hl: 20, hw: 34 },
    { f: 'vajda', p: polar(925, -22.5), rot: 0.6, hl: 19, hw: 11 },
    { f: 'station', p: polar(835, 1), rot: 0.017, hl: 30, hw: 28 },
    { f: 'station', p: polar(612, -61), rot: -1.06, hl: 30, hw: 28, col: rgb(0xd8b89a) },
    { f: 'arena', p: polar(1122, 17), rot: 1.9, hl: 60, hw: 47 },
    { f: 'tower', x: -540, z: 870, rot: q, hl: 30, hw: 14 },
    { f: 'lookout', x: -1420, z: -250, rot: 0, hl: 7, hw: 7, hill: true },
    { f: 'tv', p: widen(...project(18.2, 46.21)), rot: 0, hl: 6, hw: 6, hill: true },
    { f: 'tv', near: widen(3290, -2215), rot: 0, hl: 6, hw: 6, hill: true }, // Kékestető
    { f: 'fort', near: widen(-1205, -3085), rot: 0.5, hl: 26, hw: 17, hill: true }, // visegrádi Fellegvár
    { f: 'lookout', near: widen(-1990, -2470), rot: 0, hl: 7, hw: 7, hill: true }, // Dobogókő
  ];
  const style = {
    debrecen: { st: 'barokk', col: rgb(0xf6d576), h: 40, tip: 'dome' }, szeged: { st: 'gotika', col: rgb(0xe8b294), h: 50, lay: L.BRICKS }, pecs: { st: 'gotika', col: rgb(0xf4ecd8), h: 40 },
    esztergom: { f: 'basilica', s: 1.25 }, eger: { f: 'basilica', s: 0.85, col: rgb(0xf0dda6) }, gyor: { st: 'barokk', col: rgb(0xf1e4c4), h: 38, tip: 'cone' }, sopron: { st: 'gotika', col: rgb(0xe9e0cc), h: 44 }, kecskemet: { st: 'barokk', col: rgb(0xf4cda4), h: 36, tip: 'dome' },
  };
  TOWNS.forEach((t, i) => {
    // a templom a főtér melletti tömb közepére kerül
    const g = t.grid, a = g[0], b = g[1], c = g[t.nx], d = g[t.nx + 1], mj = Math.floor((t.nx - 1) / 2);
    const s = style[t.id] || [{ st: 'falusi', col: rgb(0xf6dc82), h: 25 }, { st: 'barokk', col: rgb(0xefe4cd), h: 31, tip: 'cone' }, { st: 'gotika', col: rgb(0xf7f3ea), h: 36 }, { st: 'falusi', col: rgb(0xfaf4e4), h: 27, tip: 'cone' }][i % 4];
    // olyan tömb, ahol nincs kórház vagy benzinkút
    const free = (o) => { const p = [g[o], g[o + 1], g[o + t.nx], g[o + t.nx + 1]], ob = makeOBB(p.reduce((v, k) => v + k.x, 0) / 4, p.reduce((v, k) => v + k.z, 0) / 4, 17 * (s.s ? 1.7 : 1) + 1, 8 * (s.s ? 2 : 1) + 1, Math.cos(t.rot + q), Math.sin(t.rot + q)); return !lots.some((l) => obbOverlap(ob, l.obb)); };
    let o = mj; if (!free(o)) for (let i = 0; i + t.nx + 1 < g.length; i++) if (i % t.nx < t.nx - 1 && free(i)) { o = i; break; }
    const n0 = g[o], n1 = g[o + 1], n2 = g[o + t.nx], n3 = g[o + t.nx + 1];
    void a; void b; void c; void d;
    out.push({ f: s.f || 'church', x: (n0.x + n1.x + n2.x + n3.x) / 4, z: (n0.z + n1.z + n2.z + n3.z) / 4, rot: t.rot + q, hl: 17 * (s.s ? 1.7 : 1), hw: 8 * (s.s ? 2 : 1), ...s, town: t });
    if (t.id === 'eger') out.push({ f: 'minaret', x: n0.x + (n1.x - n0.x) * 0.5 + 130 * Math.cos(t.rot), z: (n0.z + n2.z) / 2 + 130 * Math.sin(t.rot), rot: 0, hl: 3, hw: 3 });
  });
  // a megadott pont körüli legközelebbi szabad hely
  for (const o of out) if (o.near) {
    const r = Math.hypot(o.hl, o.hw); [o.x, o.z] = o.near;
    for (let k = 0; k < 400; k++) { const a = k * 2.4, d = 3.2 * Math.sqrt(k), x = o.near[0] + Math.cos(a) * d, z = o.near[1] + Math.sin(a) * d; if (net.isClear(x, z, r + 1) && [0, 1, 2, 3, 4, 5].every((i) => net.isClear(x + Math.cos(i * 1.05) * r * 0.7, z + Math.sin(i * 1.05) * r * 0.7, 4))) { o.x = x; o.z = z; break; } }
  }
  for (const o of out) { if (o.p) [o.x, o.z] = o.p; o.obb = makeOBB(o.x, o.z, o.hl, o.hw, Math.cos(o.rot), Math.sin(o.rot)); }
  return out;
}
/** A valódi Budapest nevezetességei: a helyükhöz legközelebb, úttól szabad ponton, szükség esetén kicsinyítve. */
export function listRealLandmarks(net, geo, lots) {
  const out = [];
  for (const [f, [x0, z0], deg, k0, o = {}] of BP_LANDMARKS) {
    const base = SIZES[f], rot = (deg * Math.PI) / 180, ux = Math.cos(rot), uz = Math.sin(rot); let ok = null;
    for (let k = k0; !ok && k > 0.75; k *= 0.92) for (let i = 0; i < 260 && !ok; i++) {
      const a = i * 2.4, d = 2.6 * Math.sqrt(i), x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, hl = base[0] * k, hw = base[1] * k; let free = true;
      for (let u = -hl; free && u <= hl + 0.1; u += Math.min(8, hl / 2)) for (let w = -hw; w <= hw + 0.1; w += Math.min(8, hw / 2)) { const px = x + ux * u - uz * w, pz = z + uz * u + ux * w; if (!net.isClear(px, pz, 0.8) || geo.shoreAt(px, pz) < 3) { free = false; break; } }
      if (free) { const obb = makeOBB(x, z, hl, hw, ux, uz); if (!out.concat(lots).some((q) => Math.hypot(q.obb.x - x, q.obb.z - z) < q.obb.r + obb.r && obbOverlap(q.obb, obb))) ok = { f, x, z, rot, hl: base[0], hw: base[1], k, obb, ...o, col: o.col && rgb(o.col), off: Math.hypot(x - x0, z - z0) }; }
    }
    if (ok) out.push(ok); else (net.lost ||= []).push(f);
  }
  return out;
}
const SIZES = { parliament: [64, 22], basilica: [28, 17], castle: [47, 16], matyas: [30, 10], citadella: [27, 10], heroes: [20, 34], vajda: [19, 11], station: [30, 28], arena: [60, 47], tower: [30, 14], lookout: [7, 7], tv: [6, 6] };

export function emitLandmark(gb, geo, o) {
  const v0 = gb.p.length, K = o.k || 1;
  if (o.y === undefined) {
    let s = 0, n = 0;
    for (const a of [-0.8, 0, 0.8]) for (const b of [-0.8, 0, 0.8]) { s += geo.heightAt(o.x + o.obb.ux * o.hl * K * a - o.obb.uz * o.hw * K * b, o.z + o.obb.uz * o.hl * K * a + o.obb.ux * o.hw * K * b); n++; }
    if (o.hill) { let m = -Infinity; for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-1, 0, 1]) m = Math.max(m, geo.groundAt(o.x + o.obb.ux * o.hl * K * a - o.obb.uz * o.hw * K * b, o.z + o.obb.uz * o.hl * K * a + o.obb.ux * o.hw * K * b)); o.y = Math.max(geo.groundAt(o.x, o.z), m - 0.6); } else o.y = s / n;
  }
  EMIT[o.f](gb, o); if (!o.k || o.k === 1) return; const p = gb.p; for (let i = v0; i < p.length; i += 3) { p[i] = o.x + (p[i] - o.x) * o.k; p[i + 1] = o.y + (p[i + 1] - o.y) * o.k; p[i + 2] = o.z + (p[i + 2] - o.z) * o.k; }
}

// ───────────────────────────── hidak ─────────────────────────────
export function emitBridge(gb, net, e, plain = false) {
  const w = e.spec.half + e.spec.walk + 0.35, white = rgb(0xf4f4f0);
  const P = (s, lat, h) => { const p = net.pose(e, 1, s, lat); return [p.x, p.y + h, p.z]; };
  let s0 = -1, s1 = -1;
  for (let i = 0; i <= e.n; i++) if (e.flag[i] === 1) { if (s0 < 0) s0 = i * e.ds; s1 = i * e.ds; }
  if (s0 < 0) return;
  const len = s1 - s0, S = (t) => s0 + len * t;
  const pier = (s, half, col, layer = L.STONE) => { const p = net.pose(e, 1, s, 0); if (net.under && (net.under(e, p.x, p.z, p.y) || (plain && e.bridge && net.geo.shoreAt(p.x, p.z) < 6))) return; gb.box(p.x, -9, p.z, 2.2, half, p.y - 1.7, p.tx, p.tz, layer, col); };
  const type = plain ? '' : e.bridge;
  if (!type) {
    // névtelen hidak: szakaszonként; vasút fölött a pillérek a vágány két oldalára kerülnek
    const col = rgb(0xb4b5b2);
    for (let i = 0; i <= e.n; i++) {
      if (e.flag[i] !== 1 || (i && e.flag[i - 1] === 1)) continue;
      let j = i; while (j < e.n && e.flag[j + 1] === 1) j++;
      const a = i * e.ds, b = j * e.ds, x = (e.cross || []).find((c) => c.over && c.s > a - 2 && c.s < b + 2);
      if (x) for (const d of [-1, 1]) { const s = x.s + (d * 8.5) / Math.max(0.5, x.sin); if (s > a && s < b) pier(s, w * 0.8, col, L.CONCRETE); }
      else for (let s = a + 18; s < b - 10; s += 36) pier(s, w * 0.8, col, L.CONCRETE);
    }
    return;
  }
  const chain = (t0, t1, h0, h1, sag, side, r, col, hang) => {
    const N = 16; let prev = null;
    for (let i = 0; i <= N; i++) {
      const t = i / N, h = h0 + (h1 - h0) * t - sag * 4 * t * (1 - t), q = P(S(t0 + (t1 - t0) * t), side * (w + 0.4), h);
      if (prev) gb.beam(prev, q, r, col);
      if (hang && i > 0 && i < N) gb.beam(q, P(S(t0 + (t1 - t0) * t), side * (w + 0.4), 0.8), 0.07, col);
      prev = q;
    }
  };
  if (type === 'lanchid') {
    const c = rgb(0xd9ccb0);
    for (const t of [0.26, 0.74]) {
      const s = S(t), p = net.pose(e, 1, s, 0);
      pier(s, w + 3, c);
      for (const d of [-1, 1]) { const a = P(s, d * (w - 0.6), 0); gb.box(a[0], p.y - 2, a[2], 2.4, 1.7, p.y + 17, p.tx, p.tz, L.STONE, c); }
      gb.box(p.x, p.y + 11.5, p.z, 2.5, w + 1.2, p.y + 18.5, p.tx, p.tz, L.STONE, c, { bottom: true });
      gb.box(p.x, p.y + 18.5, p.z, 3.1, w + 1.8, p.y + 19.6, p.tx, p.tz, L.PLAIN, c);
      for (const d of [-1, 1]) { const a = P(s, d * (w - 2.8), 0); gb.box(a[0], p.y + 9.6, a[2], 2.2, 0.7, p.y + 11.6, p.tx, p.tz, L.STONE, c, { bottom: true }); }
    }
    for (const d of [-1, 1]) { chain(-0.06, 0.26, 1.5, 16.5, 2, d, 0.22, DARK, true); chain(0.26, 0.74, 16.5, 16.5, 14, d, 0.22, DARK, true); chain(0.74, 1.06, 16.5, 1.5, 2, d, 0.22, DARK, true); }
    for (const s of [s0 - 9, s1 + 9]) for (const d of [-1, 1]) { // kőoroszlánok
      const a = P(s, d * (w + 0.9), 0); const p = net.pose(e, 1, s, 0); gb.box(a[0], p.y - 2, a[2], 2.4, 1, p.y + 2.6, p.tx, p.tz, L.STONE, c); gb.box(a[0], p.y + 2.6, a[2], 1.8, 0.6, p.y + 3.7, p.tx, p.tz, L.PLAIN, rgb(0xb9ad95));
      const k = s < s0 ? -1 : 1; gb.box(a[0] + p.tx * 1.5 * k, p.y + 3.2, a[2] + p.tz * 1.5 * k, 0.7, 0.7, p.y + 4.9, p.tx, p.tz, L.PLAIN, rgb(0xb9ad95));
    }
  } else if (type === 'erzsebet') {
    for (const t of [0.08, 0.92]) {
      const s = S(t), p = net.pose(e, 1, s, 0); pier(s, w + 1.5, rgb(0xc9c9c4), L.CONCRETE);
      for (const d of [-1, 1]) gb.beam(P(s, d * (w + 1.2), -6), P(s, d * (w - 0.6), 31), 1.0, white);
      gb.beam(P(s, -w, 24), P(s, w, 24), 0.8, white); gb.beam(P(s, -w, 30.5), P(s, w, 30.5), 1, white); void p;
    }
    for (const d of [-1, 1]) { chain(0.08, 0.92, 31, 31, 27, d, 0.3, white, true); }
    // a hátrakötő kábelek a hídfőnél, a járda mellett, lehorgonyzó tömbben végződnek, még a kereszteződés előtt
    for (const [s, t] of [[Math.max(e.ta + 9, s0 - 16), 0.08], [Math.min(e.len - e.tb - 9, s1 + 16), 0.92]]) for (const d of [-1, 1]) {
      const a = P(s, d * (w + 1), 0.9), p = net.pose(e, 1, s, 0); gb.beam(P(S(t), d * (w - 0.4), 31), a, 0.3, white); gb.box(a[0], p.y - 5, a[2], 1.7, 0.75, p.y + 1.5, p.tx, p.tz, L.CONCRETE, rgb(0xc9c9c4));
    }
  } else if (type === 'szabadsag') {
    const g = rgb(0x3f7a58), H = (t) => { const a = Math.abs(t - 0.5) * 2, k = 0.48; return a < k ? 4 + 13 * Math.pow(a / k, 2) : 17 - 13.5 * (a - k) / (1 - k); };
    for (const t of [0.26, 0.74]) pier(S(t), w + 2, STONE);
    for (const d of [-1, 1]) {
      const N = 24; let prev = null;
      for (let i = 0; i <= N; i++) {
        const t = i / N, top = P(S(t), d * (w + 0.5), H(t)), bot = P(S(t), d * (w + 0.5), 0.2);
        gb.beam(bot, top, 0.18, g);
        if (prev) { gb.beam(prev[1], top, 0.3, g); gb.beam(i % 2 ? prev[0] : prev[1], i % 2 ? top : bot, 0.14, g); }
        prev = [bot, top];
      }
    }
    for (const t of [0.26, 0.74]) {
      const s = S(t);
      gb.beam(P(s, -w - 0.5, 13), P(s, w + 0.5, 13), 0.6, g); gb.beam(P(s, -w - 0.5, 17), P(s, w + 0.5, 17), 0.5, g);
      for (const d of [-1, 1]) { gb.beam(P(s, d * (w + 0.5), 0), P(s, d * (w + 0.5), 21), 0.5, g); const a = P(s, d * (w + 0.5), 21); gb.dome(a[0], a[1], a[2], 0.9, 1.1, 8, L.PLAIN, GOLD, 3); gb.beam([a[0] - 1.4, a[1] + 1.8, a[2]], [a[0], a[1] + 1, a[2]], 0.18, GOLD); gb.beam([a[0] + 1.4, a[1] + 1.8, a[2]], [a[0], a[1] + 1, a[2]], 0.18, GOLD); }
    }
  } else {
    const c = { margit: rgb(0xd8c48c), petofi: rgb(0x7f9186), arpad: rgb(0xb7babb), rakoczi: rgb(0xb7babb) }[type], N = type === 'margit' ? 6 : 4;
    for (let i = 1; i < N; i++) pier(S(i / N), w + (type === 'margit' ? 2.4 : 0.5), type === 'margit' ? rgb(0xe2d6b4) : rgb(0xc4c2ba));
    if (type === 'margit' || type === 'petofi') for (let k = 0; k < N; k++) for (const d of [-1, 1]) { // ívek a pályalemez alatt
      let prev = null;
      for (let i = 0; i <= 8; i++) { const t = i / 8, s = S((k + t) / N), p = P(s, d * (w - 0.6), -2 - 4.2 * Math.pow(Math.abs(t - 0.5) * 2, 2)); if (prev) gb.beam(prev, p, 0.45, c); if (i % 2) gb.beam(p, P(s, d * (w - 0.6), -1.6), 0.2, c); prev = p; }
    }
    if (type === 'rakoczi') for (let i = 0; i <= 4; i++) for (const d of [-1, 1]) {
      const s = S(i / 4), red = rgb(0xc4392f), b = P(s, d * (w + 1.1), 0);
      gb.box(b[0], b[1] - 3, b[2], 0.6, 0.6, b[1] + 21, 1, 0, L.PLAIN, red); gb.beam([b[0], b[1] + 21, b[2]], P(s, d * (w - 3), 23), 0.35, red); const l = P(s, d * (w - 3), 22.4); gb.box(l[0], l[1], l[2], 1.2, 1.2, l[1] + 0.4, 1, 0, L.PLAIN, white, { seed: 102, bottom: true });
    }
    if (type === 'arpad') for (const d of [-1, 1]) gb.beam(P(s0, d * (w - 1), -2.4), P(s1, d * (w - 1), -2.4), 0.8, c);
  }
}

/** Alagútkapu a terep homlokfalával. */
export function emitPortal(gb, net, p) {
  const { e, s, dir } = p, q = net.pose(e, dir, dir === 1 ? s : e.len - s, 0), w = e.spec.half + e.spec.walk, c = rgb(0xd5c8ad);
  // helyi rendszer: t = befelé, r = jobbra
  const A = (lat, h, d = 0) => [q.x - q.tz * lat + q.tx * d, q.y + h, q.z + q.tx * lat + q.tz * d];
  const prof = [[-w, -1], [-w, 5], [-w * 0.62, 6.6], [0, 7.1], [w * 0.62, 6.6], [w, 5], [w, -1]], top = 13.5, W2 = w + 12;
  const face = (a, b, cc, dd) => gb.quad(a, b, cc, dd, L.STONE, c, [0, 0, Math.hypot(b[0] - a[0], b[2] - a[2]) / 8, Math.max(0.2, Math.abs(dd[1] - a[1]) / 8)], 0, [-q.tx, 0, -q.tz]);
  face(A(w, -3), A(W2, -3), A(W2, top), A(w, top)); face(A(-W2, -3), A(-w, -3), A(-w, top), A(-W2, top));
  for (let i = 1; i < prof.length - 2; i++) face(A(prof[i][0], prof[i][1]), A(prof[i + 1][0], prof[i + 1][1]), A(prof[i + 1][0], top), A(prof[i][0], top));
  for (const lat of [-w - 1.4, w + 1.4]) { const a = A(lat, 0, -0.5); gb.box(a[0], q.y - 2, a[2], 0.6, 1, q.y + top - 1.5, q.tx, q.tz, L.STONE, rgb(0xe6dcc4)); }
  const m = A(0, 0, 0.6); gb.box(m[0], q.y + top, m[2], 1.6, W2 + 0.6, q.y + top + 1.1, q.tx, q.tz, L.PLAIN, rgb(0xe6dcc4), { bottom: true });
  const l = A(0, 0, -0.2); gb.box(l[0], q.y + 8.6, l[2], 0.25, 5.2, q.y + 10.6, q.tx, q.tz, L.PLAIN, rgb(0xefe6d0));
  // födém a kapu és a hegyoldal között
  const D = p.in + 12, g = rgb(0x6f8a4c);
  gb.quad(A(W2, top, 1), A(W2, top + 1, D), A(-W2, top + 1, D), A(-W2, top, 1), L.GRAVEL, g, [0, 0, 4, 4], 0, [0, 1, 0]);
  for (const sd of [-1, 1]) for (const f of [0, 1]) { const a = A(sd * W2, -3), b = A(sd * W2, -3, D), t1 = A(sd * W2, top + 1, D), t0 = A(sd * W2, top); if (f) gb.quad(a, b, t1, t0, L.STONE, c, [0, 0, 3, 2]); else gb.quad(b, a, t0, t1, L.STONE, c, [0, 0, 3, 2]); }
}
export { clamp };
