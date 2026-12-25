// A mentőállomás és a kórházak a valódi alaprajzuk szerint: homlokzatok, tetők, sürgősségi bejárat, behajtó.
import * as THREE from 'three';
import { L, W } from './textures.js';
import { rgb } from './geobuilder.js';
import { Pen, dress, railing } from './pen.js';
import { BpData } from './bpadat.js';
import { clamp, makeOBB } from '../core/utils.js';

/**
 * Homlokzatok a valódi épületekről készült fényképek alapján.
 * wall: [réteg, szín], g: [földszint magassága, réteg, szín], fh: emeletmagasság, win: [nyílászáró, szélesség, magasság, parapet, tengelytáv, hányas csoport],
 * arch: íves ablak, fr: ablakkeret, belt: övpárkány, corn: koronázópárkány, pil: falsáv, roof: [réteg, szín, meredekség], balk: erkélysáv, chim: kémény
 */
const T = {
  marko: { arch: 'round', wall: [L.PLASTER, 0xf4dca6], g: [5.2, L.STONE, 0xd9cbb0], fh: 4.6, win: [W.DOUBLE, 1.25, 2.45, 1.0, 3.1], fr: 0xf3ead6, belt: 0xf1e6cc, corn: 0xf1e6cc, pil: 0xeddcb6, roof: [L.TILE, 0xffffff, 0.62], chim: 1, garch: 1 },
  polgar: { wall: [L.PLASTER, 0xd9c7a4], g: [4.6, L.PLASTER, 0xc4b394], fh: 3.9, win: [W.DOUBLE, 1.2, 2.2, 0.95, 3.1], fr: 0xf0e8d8, belt: 0xeadfc8, corn: 0xeadfc8, roof: [L.TILE, 0xe8d0c4, 0.6], chim: 1 },
  honved: { wall: [L.BRICKS, 0xffe2d0], g: [4.4, L.BRICKS, 0xffd2bc], fh: 3.9, win: [W.PANO, 1.25, 1.7, 1.0, 2.6, 3], fr: 0x5f7f78, belt: 0x6e3a2e, corn: 0x4f6f68, gap: 0x4b4a48, tower: 0x7fa39a },
  kutvolgyi: { wall: [L.PLASTER, 0xf6e6be], g: [4.8, L.STONE, 0xf0d6a4], fh: 3.6, win: [W.SINGLE, 0.85, 2.0, 0.85, 1.45, 5], fr: 0x4f86ad, corn: 0xe6dabb, belt2: 0xc9b88f },
  modern: { wall: [L.PLASTER, 0xe9e7df], g: [4.0, L.PLASTER, 0xb9bfc2], fh: 3.6, win: [W.PANO, 2.0, 1.55, 0.95, 3.0], fr: 0x6b7479, corn: 0x9aa2a6 },
  imre: { wall: [L.PLASTER, 0xfaf3dc], g: [4.1, L.BRICKS, 0xffe0cc], fh: 3.6, win: [W.DOUBLE, 1.7, 1.5, 1.0, 3.2], fr: 0xcfd5d6, corn: 0x6f7c7e, roof: [L.PLAIN, 0x5f6b6d, 0.34], gable: 1 },
  baleseti: { wall: [L.PLASTER, 0xd6e4b6], g: [4.4, L.PLASTER, 0xb4bf9d], fh: 3.5, win: [W.PANO, 2.1, 1.75, 0.8, 3.0], fr: 0xe9eee0, corn: 0xe6ebdc, balk: 0xe9eee3 },
  istvan: { wall: [L.PLASTER, 0xe9c987], g: [5.0, L.BRICKS, 0xffe6c4], fh: 5.0, win: [W.TALL, 1.35, 2.85, 1.1, 3.1], arch: 'round', fr: 0xffe2c4, fl: L.BRICKS, belt: 0xffe2c4, bl: L.BRICKS, corn: 0xb98254, pil: 0xffe2c4, pl: L.BRICKS, roof: [L.TILE, 0xf0cabc, 0.55], chim: 2 },
  heim: { wall: [L.PLASTER, 0xf0d79c], g: [4.6, L.PLASTER, 0xd9b978], fh: 4.0, win: [W.DOUBLE, 1.5, 2.1, 0.95, 3.0], fr: 0xfaf3e2, belt: 0xfaf3e2, corn: 0xfaf3e2, roof: [L.TILE, 0xf4d2c4, 0.58], chim: 1 },
  bethesda: { wall: [L.PLASTER, 0xefdcae], g: [4.3, L.PLASTER, 0xdcc48f], fh: 3.9, win: [W.DOUBLE, 1.35, 2.0, 0.95, 2.9], fr: 0xf8f1e0, belt: 0xf8f1e0, corn: 0xf8f1e0, roof: [L.TILE, 0xffd8c8, 0.62], chim: 1 },
  madarasz: { wall: [L.PLASTER, 0xf1c77f], g: [4.3, L.PLASTER, 0xd8d2c4], fh: 3.7, win: [W.DOUBLE, 1.6, 1.9, 0.95, 3.1], fr: 0xfbf5e8, belt: 0xfbf5e8, corn: 0xfbf5e8, roof: [L.TILE, 0xf0c8b8, 0.45] },
  erzsebet: { wall: [L.PLASTER, 0xe6d3a8], g: [4.8, L.STONE, 0xcdbd9c], fh: 4.3, win: [W.DOUBLE, 1.35, 2.35, 1.0, 3.0], fr: 0xf4ecd8, belt: 0xf0e4c6, corn: 0xf0e4c6, pil: 0xefe0bd, roof: [L.TILE, 0xeccabc, 0.6], chim: 1, garch: 1 },
  uzsoki: { wall: [L.PLASTER, 0xe7e1cf], g: [4.2, L.PLASTER, 0xb8a68c], fh: 3.7, win: [W.DOUBLE, 1.7, 1.7, 0.95, 3.2], fr: 0xf6f3ea, corn: 0xd9d2bf, belt: 0xd9d2bf },
  bajcsy: { wall: [L.PLASTER, 0xe8cf9b], g: [4.4, L.PLASTER, 0xc9b184], fh: 4.0, win: [W.DOUBLE, 1.5, 2.1, 0.95, 3.1], fr: 0xf7f0df, belt: 0xf7f0df, corn: 0xf7f0df, roof: [L.TILE, 0xf0ccbc, 0.5], chim: 1 },
  jahn: { wall: [L.PLASTER, 0xeff1ec], g: [4.2, L.PLASTER, 0x9fb0b8], fh: 3.3, win: [W.PANO, 2.3, 1.6, 0.85, 3.0], fr: 0xd4dadd, corn: 0xb7c0c4, belt2: 0x9fb6c2 },
  narancs: { wall: [L.PLASTER, 0xe89a48], g: [4.0, L.PLASTER, 0xd98a3c], fh: 3.6, win: [W.PANO, 2.3, 1.6, 0.95, 3.1], fr: 0xf2f2ec, corn: 0xd4822f, rib: 0xf6f5ee },
  feher: { wall: [L.PLASTER, 0xf8f8f4], g: [4.3, L.BRICKS, 0xffd8c4], fh: 3.7, win: [W.PANO, 1.5, 1.7, 0.95, 2.7], fr: 0xb84a38, corn: 0xe9ebea, pil: 0xffd8c4, pl: L.BRICKS, pw: 4.2, roof: [L.PLAIN, 0x8fa9bd, 0.45] },
  margit: { wall: [L.PLASTER, 0xeadfc4], g: [4.2, L.STONE, 0xc9bb9d], fh: 3.7, win: [W.DOUBLE, 1.6, 1.8, 0.95, 3.1], fr: 0xf7f2e6, corn: 0xf1e9d4, belt: 0xf1e9d4, roof: [L.TILE, 0xeac6b8, 0.42] },
  karolyi: { wall: [L.PLASTER, 0xf0d69a], g: [4.4, L.PLASTER, 0xd6bf90], fh: 3.9, win: [W.DOUBLE, 1.4, 2.05, 0.95, 3.0], fr: 0xfaf4e4, belt: 0xfaf4e4, corn: 0xfaf4e4, roof: [L.TILE, 0xf6d4c6, 0.55], chim: 1 },
  flor: { wall: [L.PLASTER, 0xe9e5da], g: [4.1, L.BRICKS, 0xffdcc4], fh: 3.5, win: [W.PANO, 1.9, 1.6, 0.9, 3.1], fr: 0x8b9599, corn: 0xc2513f },
  koranyi: { wall: [L.PLASTER, 0xf1ead8], g: [4.4, L.STONE, 0xcfc2a6], fh: 3.9, win: [W.DOUBLE, 1.6, 2.0, 0.9, 3.0], fr: 0xfaf6ea, belt: 0xfaf6ea, corn: 0xfaf6ea, roof: [L.TILE, 0xeac4b4, 0.5], balk: 0xf2ecdc },
  pavilon: { wall: [L.PLASTER, 0xe6d6b4], g: [3.9, L.PLASTER, 0xcdbd9b], fh: 3.6, win: [W.DOUBLE, 1.4, 1.7, 0.95, 3.0], fr: 0xf4eedf, corn: 0xf0e8d4, roof: [L.TILE, 0xeecabc, 0.5] },
};
const WHITE = [1, 1, 1], RED = rgb(0xc4161f);

const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
/** A külső körvonal kívülről nézve balról jobbra halad (a lyukaké fordítva). */
const ring = (c, hole) => { const r = []; for (let i = 0; i < c.length; i += 2) r.push([c[i], c[i + 1]]); if (area(r) > 0 !== !!hole) r.reverse(); return r; };

/** A telepek felsorolása: a valódi épületek és a betegleadó hely az úthálózathoz kötve. */
export function listCampuses(net) {
  const out = [];
  for (const k of BpData.korhaz) {
    const B = k.b.map((b, i) => {
      const R = b.p.map((c, j) => ring(c, j)), o = R[0]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of o) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return { t: 'korhaz', x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, R, fl: b.f, st: b.s, roofs: b.r || [], main: !!b.fo, name: b.n, seed: (k.b.length * 7 + i * 13) % 37, id: k.id };
    });
    const fo = B.find((b) => b.main) || B[0]; let e, s, zx, zz, hx, hz, gate = null;
    if (k.v) { const n = net.nodes.find((q) => q.arms.length === 1 && q.arms[0].e.cls === 'drive' && Math.hypot(q.x - k.v[0], q.z - k.v[1]) < 1.5); if (!n) { (net.lost ||= []).push(k.n); continue; } e = n.arms[0].e; s = e.len - 1.2; const p = net.pose(e, 1, s, 0); zx = p.x; zz = p.z; hx = p.tx; hz = p.tz; gate = e.a; } else { const q = net.nearest(k.u[0], k.u[1], 40); e = q.e; s = q.s; }
    // a bejárat: a fő épület legközelebbi elég hosszú fala
    const near = (x, z) => { let b = null; for (const r of fo.R) for (let i = 0; i < r.length; i++) { const A = r[i], C = r[(i + 1) % r.length], dx = C[0] - A[0], dz = C[1] - A[1], l = Math.hypot(dx, dz); if (l < 6.5) continue; const t = clamp(((x - A[0]) * dx + (z - A[1]) * dz) / l, 3.2, l - 3.2), px = A[0] + (dx * t) / l, pz = A[1] + (dz * t) / l, nx = -dz / l, nz = dx / l, d = Math.hypot(x - px, z - pz), f = (x - px) * nx + (z - pz) * nz; if (f < 0.5) continue; if (!b || d < b.d) b = { d, A, t, px, pz, nx, nz, f, tx: dx / l, tz: dz / l }; } return b; };
    if (!k.v) { const p = net.pose(e, 1, s, 0), w = near(p.x, p.z), side = w && (w.px - p.x) * -p.tz + (w.pz - p.z) * p.tx > 0 ? 1 : -1, q = net.pose(e, 1, s, side * 2.4); zx = q.x; zz = q.z; hx = p.tx; hz = p.tz; }
    const w = near(zx, zz) || { d: 6, A: fo.R[0][0], t: 3, px: zx + hx * 6, pz: zz + hz * 6, nx: -hx, nz: -hz, f: 6, tx: hz, tz: -hx };
    // a telek helyi rendszere: a fal síkjától kifelé (v), mentén (u); az előtér ebben egy téglalap
    const u = (zx - w.px) * w.tx + (zz - w.pz) * w.tz, l = { pads: [], type: k.t, name: k.n, id: k.id, child: !!k.child, big: !!k.big, real: true, e, s, side: 1, ux: w.tx, uz: w.tz, vx: w.nx, vz: w.nz, x0: w.px, z0: w.pz, w: k.v ? clamp(Math.abs(u) * 2 + 9, 13, 22) : 0, d: k.v ? w.f + 3.4 : 0, zone: { u, v: w.f }, wall: w, blocks: B, areas: k.s, zx, zz, out: Math.atan2(-hx, -hz), gate, street: !k.v };
    if (k.t === 'station') { const q = net.pose(e, 1, e.len / 2 + 6, 0); l.pads.push(makeOBB(q.x, q.z, e.len / 2 - 0.5, 10, hx, hz)); } fo.door = w; fo.station = k.t === 'station'; l.y = k.v ? e.b.y : net.pose(e, 1, s, 0).y + 0.16; for (const b of B) b.lot = l; l.obb = makeOBB(zx, zz, 12, 12, 1, 0); out.push(l);
  }
  return out;
}
/** Fák elől elzárt alapterületek, illetve a telepek területe, ahová nem kerül más ház. */
export const campusRoofs = (l) => l.blocks.flatMap((b) => (b.roofs.length ? b.roofs.map(([x, z, a, c, r]) => makeOBB(x, z, a, c, Math.cos(r), Math.sin(r))) : [makeOBB(b.x, b.z, b.r * 0.7, b.r * 0.7, 1, 0)]));
export const campusArea = (l) => [...l.areas.map(([x0, z0, x1, z1]) => makeOBB((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 1, 0)), ...campusRoofs(l)];
/** Ütközőtestek: minden külső fal egy vékony doboz. */
export function campusSolids(l) {
  const out = []; for (const b of l.blocks) for (const r of b.R) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], dx = q[0] - p[0], dz = q[1] - p[1], d = Math.hypot(dx, dz); if (d < 0.3) continue; const nx = -dz / d, nz = dx / d; out.push(makeOBB((p[0] + q[0]) / 2 - nx * 0.35, (p[1] + q[1]) / 2 - nz * 0.35, d / 2, 0.35, dx / d, dz / d)); } return out;
}
export const campusStrip = (l) => ({ ax: l.x0, az: l.z0, ay: l.y, bx: l.zx, bz: l.zz, by: l.y, flat: 11, core: 7 });

/** A padlószint és a legmélyebb talajpont; az épület első rajzolásakor számoljuk. */
function level(b, geo) {
  if (b.y !== undefined) return; let lo = 1e9, hi = -1e9; for (const p of b.R[0]) { const h = geo.groundAt(p[0], p[1]); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  b.lo = lo - 1.2; b.y = b.main ? b.lot.y + 0.04 : Math.min(hi + 0.12, lo + 1.7); if (b.main) b.lo = Math.min(b.lo, b.y - 1.2);
}
const near = (ops, t, w) => ops.filter((q) => Math.abs(q.t - t) > (q.w + w) / 2);

/** Egy kórházépület. fine: a csak közelről látszó részletek. */
export function emitBlock(gb, fine, b, geo) {
  level(b, geo); const S = T[b.st] || T.pavilon, p = new Pen(gb, b.x, b.z, b.y, 0, 1, b.seed), q = new Pen(fine, b.x, b.z, b.y, 0, 1, b.seed), small = b.fl < 2, gh = small ? 3.7 : S.g[0], H = gh + (b.fl - 1) * S.fh, gl = S.g[1], gc = rgb(S.g[2]), wl = S.wall[0], wc = rgb(S.wall[1]), [kind, ww, wh, sill, bay, grp] = S.win, pitched = S.roof && b.roofs.length > 0, top = pitched ? H : H + 0.75;
  let longest = 0, li = 0; b.R[0].forEach((a, i) => { const c = b.R[0][(i + 1) % b.R[0].length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > longest) { longest = l; li = i; } });
  b.R.forEach((r, ri) => r.forEach((a, i) => {
    const c = r[(i + 1) % r.length], A = [a[0] - b.x, a[1] - b.z], B = [c[0] - b.x, c[1] - b.z], len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (len < 0.25) return;
    p.wall(A, B, b.lo - b.y, 0, L.STONE, rgb(0xb7ad9b)); const n = len < 2 ? 0 : Math.floor((len - 0.9) / bay), G = [], U = [], band = [];
    const cols = []; for (let k = 0; k < n; k++) if (!grp || len < 9 || k % (grp + 1) !== grp) cols.push(len / 2 + (k - (n - 1) / 2) * bay);
    for (const t of cols) { G.push({ t, w: ww, y: Math.min(sill, gh - 2.2), h: Math.min(wh, gh - 1.5), k: kind, arch: S.garch ? 'round' : S.arch, dep: 0.2 }); for (let j = 1; j < b.fl; j++) U.push({ t, w: ww, y: gh + (j - 1) * S.fh + sill, h: wh, k: kind, arch: S.arch, dep: S.balk ? 0.16 : 0.2 }); }
    let g = G; const D = b.door && a === b.door.A ? b.door : null;
    if (D && b.station) { // garázskapuk az udvar felől
      g = near(near(G, D.t, 7.6), D.t, 7.6); for (const d of [-1.85, 1.85]) g.push({ t: D.t + d, w: 3.1, y: 0, h: 3.6, k: W.GARAGED, dep: 0.3, door: true });
    } else if (D) { g = near(G, D.t, 6.2); g.push({ t: D.t, w: 3.4, y: 0, h: 2.75, k: W.SLIDE, dep: 0.35, door: true }); for (const d of [-2.5, 2.5]) g.push({ t: D.t + d, w: 1.1, y: 0.1, h: 2.6, k: W.PANO, dep: 0.25, bare: true }); } else if (ri === 0 && i === li && len > 7) { const t = cols.length ? cols[cols.length >> 1] : len / 2; g = near(G, t, 1.7); g.push({ t, w: 1.7, y: 0, h: Math.min(2.9, gh - 0.7), k: W.DOORM, dep: 0.3, door: true }); }
    p.wall(A, B, 0, gh, gl, gc, g); if (H > gh) p.wall(A, B, gh, H, wl, wc, U); if (!pitched) { p.wall(A, B, H, top, wl, wc); const nx = -(B[1] - A[1]) / len, nz = (B[0] - A[0]) / len, I = (v) => [v[0] - nx * 0.28, v[1] - nz * 0.28]; p.wall(I(B), I(A), H, top, L.CONCRETE, rgb(0xb9b9b4)); }
    if (gb.count === undefined && !fine) return; const cc = S.corn && rgb(S.corn);
    if (cc) { if (pitched) { p.trim(A, B, -0.2, len + 0.2, H - 0.55, H - 0.28, 0, 0.2, L.PLASTER, cc); p.trim(A, B, -0.35, len + 0.35, H - 0.28, H, 0, 0.42, L.PLASTER, cc); } else { p.trim(A, B, -0.1, len + 0.1, top - 0.02, top + 0.1, -0.32, 0.12, L.PLAIN, cc); } }
    if (S.balk && b.fl > 3 && len > 24) for (let j = 1; j < b.fl; j++) { const y = gh + (j - 1) * S.fh, bc = rgb(S.balk), nx = -(B[1] - A[1]) / len, nz = (B[0] - A[0]) / len, P = (t, d) => [A[0] + ((B[0] - A[0]) * t) / len + nx * d, A[1] + ((B[1] - A[1]) * t) / len + nz * d]; p.trim(A, B, 0.6, len - 0.6, y - 0.16, y + 0.04, 0, 1.35, L.PLASTER, bc); const s0 = P(0.6, 1.3), s1 = P(len - 0.6, 1.3); p.trim(P(0, 1.27), P(len, 1.27), 0.6, len - 0.6, y + 0.35, y + 0.95, 0, 0.05, L.PLASTER, bc); railing(q, [s0[0], s0[1], y + 0.04], [s1[0], s1[1], y + 0.04], 1.1, rgb(0xd5dacb), 'rails'); }
    if (S.belt && b.fl > 1) { const bc = rgb(S.belt); p.trim(A, B, -0.1, len + 0.1, gh - 0.18, gh + 0.12, 0, 0.14, S.bl || L.PLASTER, bc); for (let j = 1; j < b.fl - 1; j++) q.trim(A, B, 0, len, gh + j * S.fh - 0.1, gh + j * S.fh + 0.08, 0, 0.09, S.bl || L.PLASTER, bc); }
    if (S.belt2) for (let j = 0; j < b.fl; j++) q.trim(A, B, 0, len, gh + j * S.fh - 0.16, gh + j * S.fh, 0, 0.05, L.PLASTER, rgb(S.belt2));
    if (S.gap && cols.length > 2) for (let j = 1; j < b.fl; j += 2) p.trim(A, B, Math.max(0.3, cols[0] - 1.1), Math.min(len - 0.3, cols[cols.length - 1] + 1.1), gh + (j - 1) * S.fh + sill + wh + 0.12, gh + (j - 1) * S.fh + sill + wh + 0.55, 0, 0.03, L.PLASTER, rgb(S.gap));
    if (S.pil && len > 5) for (const t of [[0, S.pw && len > 14 ? S.pw : 0.7], [len - (S.pw && len > 14 ? S.pw : 0.7), len]]) if (!S.pw) q.trim(A, B, t[0], t[1], gh + 0.12, H - 0.55, 0, 0.1, S.pl || L.PLASTER, rgb(S.pil)); else if (len > 14) for (let j = 1; j < b.fl; j++) for (const [y0, y1] of [[gh + (j - 1) * S.fh, gh + (j - 1) * S.fh + sill - 0.1], [gh + (j - 1) * S.fh + sill + wh + 0.1, gh + j * S.fh]]) p.trim(A, B, t[0], t[1], y0, y1, 0, 0.03, S.pl || L.PLASTER, rgb(S.pil));
    if (S.rib) for (let j = 0; j < b.fl; j++) for (let k = 0; k <= cols.length; k++) { const a0 = k ? cols[k - 1] + ww / 2 : 0.3, a1 = k < cols.length ? cols[k] - ww / 2 : len - 0.3, y = j ? gh + (j - 1) * S.fh + sill : sill; if (a1 - a0 > 0.1) p.trim(A, B, a0, a1, y, y + wh, 0, 0.04, L.PLASTER, rgb(S.rib)); }
    if (fine) { const o = { frame: rgb(S.fr), fw: S.arch ? 0.17 : 0.12, sill: rgb(0xe4dfd2) }; dress(q, A, B, g.filter((v) => !v.arch), o); dress(q, A, B, U.filter((v) => !v.arch), o); for (const v of [...g, ...U]) if (v.arch) { q.trim(A, B, v.t - v.w / 2 - 0.1, v.t + v.w / 2 + 0.1, v.y - 0.1, v.y, 0, 0.12, L.CONCRETE, rgb(0xd9d0bd)); for (const s of [-1, 1]) q.trim(A, B, v.t + s * (v.w / 2 + 0.09) - 0.09, v.t + s * (v.w / 2 + 0.09) + 0.09, v.y + v.h - v.w / 2 - 0.5, v.y + v.h - v.w / 2 + 0.1, 0, 0.06, S.fl || L.PLASTER, rgb(S.fr)); q.trim(A, B, v.t - 0.16, v.t + 0.16, v.y + v.h - 0.02, v.y + v.h + 0.32, 0, 0.09, S.fl || L.PLASTER, rgb(S.fr)); } if (len > 8) q.trim(A, B, 0.25, 0.36, 0.1, H - 0.5, 0, 0.11, L.PLAIN, rgb(0x8b867c)); }
  }));
  // lapos tető vagy a magastető alatti zárófödém
  const V = b.R.map((r) => r.map((v) => new THREE.Vector2(v[0], v[1]))), all = b.R.flat(), roofY = b.y + H; for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(V[0], V.slice(1))) { const a = all[i], c = all[j], d = all[k], s = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]) > 0, P = (v) => [v[0], roofY, v[1]], u = (v) => [v[0] / 6, v[1] / 6]; const L3 = s ? [a, d, c] : [a, c, d]; gb.tri(P(L3[0]), P(L3[1]), P(L3[2]), L.GRAVEL, rgb(0xc9c9c6), L3.map(u), 0, [0, 1, 0]); }
  if (pitched) for (const [x, z, hl, hw, r] of b.roofs) {
    const ux = Math.cos(r), uz = Math.sin(r), h = Math.min(8.5, hw * S.roof[2]), gab = S.gable && hl > hw * 1.6; gb.roof(x, roofY, z, hl, hw, h, ux, uz, gab ? 0.05 : hw, S.roof[0], rgb(S.roof[1]), 0.45, gab ? wc : null); gb.box(x, roofY - 0.1, z, hl + 0.45, hw + 0.45, roofY + 0.01, ux, uz, L.PLAIN, rgb(S.corn || 0x8b7a66), { bottom: true, noTop: true });
    if (S.chim && hw > 3.5) for (let k = 0; k < Math.min(5, Math.floor(hl / (S.chim > 1 ? 5 : 9)) + 1); k++) { const t = -hl * 0.72 + k * ((hl * 1.44) / Math.max(1, Math.min(4, Math.floor(hl / (S.chim > 1 ? 5 : 9))))), v = (k % 2 ? 1 : -1) * hw * 0.22, cx = x + ux * t - uz * v, cz = z + uz * t + ux * v; gb.box(cx, roofY + h * 0.45, cz, 0.5, 0.35, roofY + h + 0.9, ux, uz, L.BRICKS, rgb(0xe8cbb8)); if (fine) fine.box(cx, roofY + h + 0.9, cz, 0.58, 0.43, roofY + h + 1.02, ux, uz, L.CONCRETE, WHITE); }
  } else if (b.roofs.length && b.fl > 1) { // gépház, szellőzők a lapos tetőn
    const [x, z, hl, hw, r] = b.roofs[0], ux = Math.cos(r), uz = Math.sin(r), at = (u, v) => [x + ux * u - uz * v, z + uz * u + ux * v]; if (hw > 4) { const m = at(hl * 0.3, 0); gb.box(m[0], roofY, m[1], Math.min(5, hl * 0.3), Math.min(3.2, hw * 0.5), roofY + 2.9, ux, uz, wl, S.tower ? rgb(S.tower) : wc, { top: L.GRAVEL }); for (let k = 0; k < 5; k++) { const c = at(-hl * 0.75 + k * hl * 0.2, (k % 2 ? 1 : -1) * hw * 0.35); gb.box(c[0], roofY, c[1], 0.9, 0.7, roofY + 1.1, ux, uz, L.PLAIN, rgb(0xaab0b3)); if (fine) fine.cyl(c[0], roofY + 1.1, c[1], 0.4, 0.4, roofY + 1.25, 10, L.PLAIN, rgb(0x3a3f43), { cap: true }); } }
  }
}

/** Betegleadó: burkolt előtér, konzolos előtető, felfestés, védőoszlopok; állomáson kocsiállások. */
export function emitEntrance(gb, l) {
  const y = l.y, P = (u, v, h) => [l.x0 + l.ux * u + l.vx * v, y + h, l.z0 + l.uz * u + l.vz * v], flat = (u0, v0, u1, v1, h, layer, col, uv) => gb.quad(P(u0, v1, h), P(u1, v1, h), P(u1, v0, h), P(u0, v0, h), layer, col, uv, 0, [0, 1, 0]);
  const box = (u, v, hl, hw, h0, h1, layer, col, o) => { const p = P(u, v, 0); gb.box(p[0], y + h0, p[2], hl, hw, y + h1, l.ux, l.uz, layer, col, o); }, W2 = l.w / 2, zu = l.zone.u, zv = l.zone.v;
  if (!l.street) { flat(-W2, 0, W2, l.d, 0.03, L.ASPHALT, WHITE, [0, 0, l.w / 12, l.d / 12]); flat(-W2, 0, W2, 1.5, 0.05, L.PAVER, rgb(0xcfcac0), [0, 0, l.w / 3, 0.5]); }
  for (const d of l.pads) { const Q = (a, c) => [d.x + d.ux * a - d.uz * c, y + 0.02, d.z + d.uz * a + d.ux * c]; gb.quad(Q(-d.hl, d.hw), Q(d.hl, d.hw), Q(d.hl, -d.hw), Q(-d.hl, -d.hw), L.COBBLE, rgb(0xd8d2c8), [0, 0, d.hl / 2, d.hw / 2], 0, [0, 1, 0]); }
  if (l.type === 'station') return;
  const dep = l.street ? Math.max(2.2, Math.min(zv - 5.2, 5)) : clamp(zv + 2.6, 5, 9), hw = 4.6, h = 4.35;
  box(0, dep / 2, hw, dep / 2, h, h + 0.55, L.PLAIN, rgb(0xeeeeea), { bottom: true, topCol: rgb(0xb9bdbf) }); box(0, dep / 2, hw + 0.05, dep / 2 + 0.05, h + 0.02, h + 0.53, L.PLAIN, RED, { noTop: true }); for (const u of [-2.6, 0, 2.6]) box(u, dep / 2, 0.8, 0.22, h - 0.04, h + 0.01, L.PLAIN, [1, 1, 0.95], { bottom: true, seed: 100.95 });
  for (const s of [-1, 1]) gb.beam(P(s * (hw - 0.5), dep - 0.4, h + 0.55), P(s * (hw - 0.5), 0.02, h + 2.3), 0.05, rgb(0x9aa1a5)); // függesztőrudak
  for (const u of [-3.4, 3.4]) box(u, 0.9, 0.09, 0.09, 0, 0.95, L.PLAIN, rgb(0xd9b21a)); // védőoszlopok az ajtó mellett
  if (!l.street) { const a = 2.1, c = 3.6, ln = (u0, v0, u1, v1) => flat(u0, v0, u1, v1, 0.055, L.PLAIN, RED, null), v0 = Math.max(1.8, zv - a), v1 = Math.min(l.d - 0.2, zv + a); ln(zu - c, v0, zu + c, v0 + 0.14); ln(zu - c, v1 - 0.14, zu + c, v1); ln(zu - c, v0, zu - c + 0.14, v1); ln(zu + c - 0.14, v0, zu + c, v1); }
}
/** A telep kapuja: két oszlop, felnyitott sorompó. */
export function emitGate(gb, l, net) {
  const e = l.gate && l.e; if (!e) return; const s = Math.min(e.ta + 5, e.len * 0.4), h = e.spec.half + 0.75, p = net.pose(e, 1, s, h), q = net.pose(e, 1, s, -h), st = l.id === 'honved' ? L.BRICKS : L.STONE, c = rgb(l.id === 'honved' ? 0xd9755a : 0xd0c5ae); l.gateAt = { x: p.x, z: p.z, y: p.y, ry: Math.atan2(-p.tx, -p.tz) };
  for (const o of [p, q]) { gb.box(o.x, o.y - 1, o.z, 0.32, 0.32, o.y + 2.2, o.tx, o.tz, st, c); gb.box(o.x, o.y + 2.2, o.z, 0.4, 0.4, o.y + 2.32, o.tx, o.tz, L.CONCRETE, WHITE); }
  gb.box(q.x + q.tx * 0.7, q.y - 0.5, q.z + q.tz * 0.7, 0.18, 0.18, q.y + 1.05, q.tx, q.tz, L.PLAIN, rgb(0xe8a31c)); for (let k = 0; k < 7; k++) gb.box(q.x + q.tx * 0.7, q.y + 1.0 + k * 0.75, q.z + q.tz * 0.7, 0.045, 0.045, q.y + 1.0 + (k + 1) * 0.75, q.tx, q.tz, L.PLAIN, k % 2 ? RED : WHITE);
}
