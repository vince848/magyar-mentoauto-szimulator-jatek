// Családi házak: tízféle, részletesen felépített háztípus udvarral, kocsibeállóval, kerítéssel, növényekkel.
// A ház helyi tengelyei: u az utcáról nézve jobbra, f az utca felé, y a padlószinttől felfelé (lásd pen.js).
import { walkOn } from '../config.js';
import { L, W } from './textures.js';
import { rgb } from './geobuilder.js';
import { rng, clamp, lerp, circleOBB } from '../core/utils.js';
import { Pen, row, dress, railing, roofTrim } from './pen.js';

const C = rgb, WHITE = C(0xffffff), GREY = C(0x8d9196), ANTH = C(0x3d4247), BROWN = C(0x5d3a26), STEEL = C(0xaab0b5), GLOW = C(0xffd9a0);
const WALLS = [0xf6ead0, 0xf3dfb2, 0xfaf6ec, 0xf2d6a8, 0xe9c9a0, 0xeadfd0, 0xe3e6da, 0xf4e3dc, 0xf6e4a8, 0xdfe5e8], ROOFS = [0xffffff, 0xf0d8c8, 0xe8b8a0, 0xc79a86, 0xa8705c];
/** Melyik környéken milyen házak állnak. */
const STYLES = {
  villa: ['vill', 'vill', 'kubus', 'kubus', 'oromfal', 'medit', 'fas', 'emeletes', 'tornac'],
  outer: ['kocka', 'kocka', 'emeletes', 'oromfal', 'barack', 'tornac', 'fas', 'emeletes', 'medit', 'vill', 'kubus'],
  village: ['paraszt', 'paraszt', 'kocka', 'barack', 'tornac', 'oromfal', 'kocka', 'medit'],
};
/** A háztípus kiválasztása és a telek mérete: { w, dep } */
export function houseKind(R, zone) {
  const st = R.pick(STYLES[zone]), big = zone === 'villa' ? 1.12 : 1, S = { vill: [14, 17, 10.5, 12], kubus: [13, 16, 10, 12], oromfal: [12.5, 15, 10, 11.5], medit: [13, 16, 10, 12], fas: [13, 16, 9.5, 11], emeletes: [10.5, 13, 9, 11], tornac: [12, 15, 9.5, 11], kocka: [10.2, 11.6, 9, 10], barack: [12.5, 15.5, 10, 11.5], paraszt: [9, 10.5, 13, 17] }[st];
  return { st, w: R.range(S[0], S[1]) * big, dep: R.range(S[2], S[3]) };
}
export const houseLook = (R, st) => ({ t: 'house', st, m: R.chance(0.5) ? 1 : -1, col: R.pick(WALLS), rcol: R.pick(ROOFS), dark: R.chance(0.3), q: [R(), R(), R(), R()], fence: R.pick(['pillar', 'pillar', 'slat', 'picket', 'hedge', 'iron']) });

/** Tükrözhető szakasz: m = −1 esetén a ház jobb és bal oldala felcserélődik. */
const span = (m) => (a, b) => (m > 0 ? [a, b] : [-b, -a]);

/** Hol a bejárat, a garázs és a terasz: { door:[u, f], gar:[u, f, w] | null, step: a küszöb szintje } */
function layout(b) {
  if (b.lay0) return b.lay0; // valódi alaprajzú ház
  const X = b.hl, D = b.hw, m = b.m; switch (b.st) {
    case 'kocka': return { door: [m * (X - 0.85), D - 3.3], gar: null, w: 1.3 };
    case 'oromfal': return { door: [m * -X * 0.02, D], gar: b.q[0] < 0.5 ? null : null, w: 2.2, park: m * (X - 1.7) };
    case 'barack': return { door: [m * -0.4, D - 1.2], gar: [m * (X - 2.3), D, 3.1], w: 1.6 };
    case 'tornac': return { door: [m * X * 0.26, D], gar: null, w: 2, park: m * -(X - 1.9) };
    case 'fas': return { door: [m * X * 0.5, D], gar: [m * -(X - 2.9), D - 1.2, 4.7], w: 1.7 };
    case 'vill': return { door: [m * 0.6, D - 0.6], gar: [m * -(X - 2.3), D - 1.4, 3.4], w: 2 };
    case 'kubus': return { door: [m * X * 0.1, D], gar: null, w: 2.4, park: m * -(X - 1.8), pool: true };
    case 'medit': return { door: [m * X * 0.12, D], gar: [m * -(X - 2.7), D - 1.0, 4.4], w: 2 };
    case 'emeletes': return { door: [m * X * 0.1, D - 0.9], gar: b.q[0] < 0.6 ? [m * -(X - 1.9), D - 0.5, 2.9] : null, w: 1.5 };
    default: return { door: [m * (X - 1.5), D - 3.2], gar: null, w: 1.3 }; // parasztház
  }
}

/** A telek berendezése: kerítés, kapu, járda, kocsibeálló, medence, növények. A világ felépítésekor egyszer fut. */
export function planYard(world, b) {
  const { net, geo } = world, { e, s, side } = b, p = new Pen(null, b.x, b.z, b.y, b.fx, b.fz), R = rng(Math.floor(b.seed * 1e4) + 3), lay = layout(b), su = Math.sign(p.ux * b.ux + p.uz * b.uz) || 1; b.lay = lay; b.plants = []; b.fences = []; b.paths = [];
  const loc = (x, z) => { const dx = x - b.x, dz = z - b.z; return [dx * p.ux + dz * p.uz, dx * b.fx + dz * b.fz]; }, wide = b.hl + Math.max(0.6, Math.min(b.gap / 2 - 0.3, 4.5)), cx = lay.gar ? lay.gar[0] : lay.park ?? null, cw = lay.gar ? Math.min(3.6, lay.gar[2] + 0.2) : 3;
  const road = (u) => net.pose(e, 1, clamp(s + su * u, 0, e.len), side * (e.spec.half + walkOn(e.spec, side) + 0.42)), cuts = new Set([-(b.wl ?? wide), b.wr ?? wide]), gate = b.set > 2.6 && cx !== null ? [cx - cw / 2, cx + cw / 2] : null, dw = [lay.door[0] - 0.6, lay.door[0] + 0.6]; if (gate && dw[1] > gate[0] - 0.4 && dw[0] < gate[1] + 0.4) { const d = lay.door[0] < cx ? gate[0] - 1.7 : gate[1] + 0.5; dw[0] = d; dw[1] = d + 1.2; } b.dw = dw;
  for (const q of [...(gate || []), ...dw]) cuts.add(q); const list = [...cuts].sort((x, y) => x - y), pts = [list[0]]; for (let i = 1; i < list.length; i++) { const n = Math.max(1, Math.round((list[i] - list[i - 1]) / 2.5)); for (let k = 1; k <= n; k++) pts.push(lerp(list[i - 1], list[i], k / n)); }
  const free = (x, z) => net.isClear(x, z, 0.3) && !world.solids.query(x - 0.3, z - 0.3, x + 0.3, z + 0.3, (o) => (circleOBB(x, z, 0.3, o) ? true : undefined)), at = pts.map((u) => { const q = road(u), ss = s + su * u; return { u, x: q.x, z: q.z, y: geo.groundAt(q.x, q.z), ok: ss > e.ta + 2 && ss < e.len - e.tb - 2 && !world.inGap(e, ss, side, 1) && free(q.x, q.z) }; });
  if (b.set > 2.6) for (let i = 0; i < at.length - 1; i++) {
    const A = at[i], B = at[i + 1], mid = (A.u + B.u) / 2; if (!A.ok || !B.ok || ![0.25, 0.5, 0.75].every((t) => net.isClear(lerp(A.x, B.x, t), lerp(A.z, B.z, t), 0.2))) continue; const k = gate && mid > gate[0] && mid < gate[1] ? 'gate' : mid > dw[0] && mid < dw[1] ? 'door' : 'f';
    if (world.city && world.city.fenceNear((A.x + B.x) / 2, (A.z + B.z) / 2, 2.6)) continue; /* itt felmért kerítés áll */ const l = Math.hypot(B.x - A.x, B.z - A.z); b.fences.push({ a: [A.x, A.y, A.z], b: [B.x, B.y, B.z], k }); world.barrier((A.x + B.x) / 2, (A.z + B.z) / 2, l / 2, 0.1, (B.x - A.x) / l, (B.z - A.z) / l, (A.y + B.y) / 2, 'wall');
  }
  // út a küszöbtől a kapuig: a terepet követi, a végein a két szinthez simul
  const strip = (u0, u1, fTop, yTop, uo, kind) => { const q = road(uo), end = loc(q.x, q.z)[1] + 0.3, n = Math.max(1, Math.ceil((end - fTop) / 1.1)), uoff = uo - (u0 + u1) / 2, out = []; if (end - fTop < 0.8) return; const c0 = p.P((u0 + u1) / 2, fTop, 0), y1 = geo.groundAt(q.x, q.z) + 0.04; for (let i = 0; i <= n; i++) { const t = i / n, f = lerp(fTop, end, t), sh = uoff * clamp(t * 1.4 - 0.2, 0, 1), P = [], Y = lerp(yTop, y1, t); for (const u of [u0 + sh, u1 + sh]) { const w = p.P(u, f, 0), g = geo.groundAt(w[0], w[2]); P.push([w[0], Math.max(g + 0.05, kind === 'ramp' ? Y : -1e9), w[2], g]); } out.push(P); } b.paths.push({ kind, rows: out }); void c0; const mx = p.P((u0 + u1) / 2 + uoff / 2, (fTop + end) / 2, 0); world.pads.push([mx[0], mx[2], Math.hypot(u1 - u0 + Math.abs(uoff), 0) / 2 + 0.4, (end - fTop) / 2, p.ux, p.uz]); };
  const g0 = (u, f) => { const w = p.P(u, f, 0); return geo.groundAt(w[0], w[2]); }; b.gd = g0(lay.door[0], lay.door[1] + 1.2);
  if (gate) strip(cx - cw / 2, cx + cw / 2, lay.gar ? lay.gar[1] : b.hw - 3.4, lay.gar ? b.y - 0.02 : g0(cx, b.hw) + 0.05, cx, lay.gar ? 'ramp' : 'flat');
  const drop = b.y - b.gd, n = Math.max(0, Math.ceil(drop / 0.18) - 1) * 0.31; b.st0 = lay.door[1]; strip(lay.door[0] - 0.6, lay.door[0] + 0.6, lay.door[1] + n, b.y, (dw[0] + dw[1]) / 2, 'walk');
  // medence az előkertben, ha van rá hely
  if (lay.pool && !world.city && b.set > 6.4) { const u = b.m * b.hl * 0.55, f = b.hw + 3.1, y = Math.max(g0(u - 2.8, f - 1.4), g0(u + 2.8, f - 1.4), g0(u - 2.8, f + 1.4), g0(u + 2.8, f + 1.4)) + 0.12, lo = Math.min(g0(u - 2.8, f + 1.4), g0(u + 2.8, f + 1.4), g0(u - 2.8, f - 1.4), g0(u + 2.8, f - 1.4)); if (y - lo < 0.9) { b.pool = { u, f, y: y - b.y, lo: lo - b.y - 0.3 }; const w = p.P(u, f, 0); world.pads.push([w[0], w[2], 3.4, 2, p.ux, p.uz]); } }
  // tuják, bokrok a ház és a kerítés mentén
  const busy = (u, f) => (gate && u > gate[0] - 0.7 && u < gate[1] + 0.7) || (u > Math.min(dw[0], lay.door[0] - 0.6) - 0.6 && u < Math.max(dw[1], lay.door[0] + 0.6) + 0.6) || (b.pool && Math.abs(u - b.pool.u) < 3.9 && Math.abs(f - b.pool.f) < 2.5), plant = (u, f, k, sc) => { if (busy(u, f)) return; const w = p.P(u, f, 0); if (!net.isClear(w[0], w[2], 1.2)) return; b.plants.push({ k, x: w[0], y: geo.groundAt(w[0], w[2]) - 0.02, z: w[2], s: sc, r: R() * 6.28, hk: R.range(0.9, 1.15) }); };
  if (b.set > 2.6) { const thuja = b.q[1] < 0.5, n2 = Math.floor(b.hl * 2 / (thuja ? 1.7 : 2.6)); for (let i = 0; i < n2; i++) if (R.chance(thuja ? 0.8 : 0.65)) plant(-b.hl + (i + 0.5) * (b.hl * 2 / n2), b.hw + R.range(0.8, 1.2), thuja ? 7 : 5, thuja ? R.range(0.42, 0.62) : R.range(0.32, 0.5)); if (b.set > 5) for (let i = 0; i < 3; i++) plant(R.range(-b.hl, b.hl), b.hw + R.range(2.2, b.set - 1.6), R.chance(0.3) ? 7 : 5, R.range(0.4, 0.65)); }
  if (b.gap > 4 && R.chance(0.55)) { const w = p.P((R.chance(0.5) ? 1 : -1) * (b.hl + b.gap / 2), R.range(-b.hw, b.hw * 0.6), 0); if (net.isClear(w[0], w[2], 3) && !world.solids.query(w[0] - 2, w[2] - 2, w[0] + 2, w[2] + 2, (o) => (circleOBB(w[0], w[2], 1.7, o) ? true : undefined))) b.plants.push({ k: R.pick([0, 3, 4, 3, 1]), x: w[0], y: geo.groundAt(w[0], w[2]), z: w[2], s: R.range(0.5, 0.78), r: R() * 6.28, hk: R.range(0.95, 1.1) }); }
}

// ───────── közös elemek ─────────
/** Egy épülettömb négy fala; F, B, L, R: az utcai, hátsó, bal és jobb fal nyílásai (c: a nyílás közepének u vagy f koordinátája). */
function block(p, q, u0, u1, f0, f1, y0, y1, o = {}) {
  const lay = o.lay ?? L.PLASTER, col = o.col || WHITE, side = [['F', [u0, f1], [u1, f1], (c) => c - u0], ['R', [u1, f1], [u1, f0], (c) => f1 - c], ['B', [u1, f0], [u0, f0], (c) => u1 - c], ['L', [u0, f0], [u0, f1], (c) => c - f0]];
  for (const [k, A, B, t] of side) { if (o.skip && o.skip.includes(k)) continue; const ops = (o[k] || []).map((w) => ({ ...w, t: t(w.c) })); p.wall(A, B, y0, y1, (o.lays && o.lays[k]) ?? lay, (o.cols && o.cols[k]) || col, ops, { back: Math.min(0.45, (k === 'F' || k === 'B' ? f1 - f0 : u1 - u0) * 0.4) }); dress(q, A, B, ops, o.dress || {}); if (o.band && q.g) q.trim(A, B, -0.03, Math.hypot(B[0] - A[0], B[1] - A[1]) + 0.03, y0, y0 + o.band[0], 0, 0.035, L.PLASTER, o.band[1]); }
  if (o.top) p.box(u0, u1, f0, f1, y1 - 0.02, y1, L.GRAVEL, WHITE);
}
const win = (c, w, y, h, k, o) => ({ c, w, y, h, k, ...o }), door = (c, w, h, k, o) => ({ c, w, y: 0.02, h, k, door: true, ...o });
/** Kétoldali ablakok az oldalfalakra. */
const sides = (f0, f1, n, w, y, h, k) => row(f0 + 0.6, f1 - 0.6, n, w, y, h, k);
function chimney(p, q, u, f, y0, y1, lay = L.BRICKS, col = WHITE) { p.box(u - 0.33, u + 0.33, f - 0.33, f + 0.33, y0, y1, lay, col); q.box(u - 0.42, u + 0.42, f - 0.42, f + 0.42, y1, y1 + 0.1, L.CONCRETE, WHITE, { bottom: true }); q.box(u - 0.16, u + 0.16, f - 0.16, f + 0.16, y1 + 0.1, y1 + 0.42, L.BRICKS, C(0xd9b8a4)); }
/** Fali lámpa, éjjel világít. */
const lamp = (q, u, f, y) => { q.box(u - 0.06, u + 0.06, f, f + 0.13, y, y + 0.24, L.PLAIN, GLOW, { seed: 100.75, bottom: true }); q.box(u - 0.08, u + 0.08, f, f + 0.15, y + 0.24, y + 0.28, L.PLAIN, ANTH); };
function flowers(q, u0, u1, f, y) { if (!q.g) return; q.box(u0, u1, f, f + 0.24, y - 0.2, y, L.WOOD, BROWN, { bottom: true }); for (let u = u0 + 0.1; u < u1; u += 0.2) q.box(u - 0.09, u + 0.09, f + 0.02, f + 0.25, y, y + 0.2, L.HEDGE, C([0xff7a7a, 0xffffff, 0xff9ad0, 0xffc070][Math.floor(((u * 37) % 4 + 4) % 4)])); }

// ───────── háztípusok ─────────
const BUILD = {
  /** Kockaház sátortetővel, oldalbejárattal. */
  kocka(b, p, q, k) {
    const { X, D, m, wall, roof } = k, [u0, u1] = span(m)(-X, X - 1.75), rl = b.q[0] < 0.5, S = m > 0 ? 'R' : 'L', kd = b.q[1] < 0.35 ? W.BROWN : W.DOUBLE;
    block(p, q, u0, u1, -D, D, 0, 3, { col: wall, band: [0.4, k.band], F: row(u0 + 0.5, u1 - 0.5, 2, 1.7, 0.95, 1.45, kd), B: row(u0 + 0.5, u1 - 0.5, 2, 1.2, 1, 1.3, kd), [S]: [door(D - 3.3, 1.05, 2.15, W.DOOR), win(D - 6.4, 1.2, 1, 1.3, kd)], [m > 0 ? 'L' : 'R']: sides(-D, D, 2, 1.3, 1, 1.35, kd), dress: rl ? { box: WHITE, sill: k.sill } : { frame: k.trim, sill: k.sill } });
    const R = p.hip(u0, u1, -D, D, 3, 3.1, { ...roof, inset: 99 }); roofTrim(q, R, k.lo, k.gut, k.cap); chimney(p, q, u0 + (u1 - u0) * 0.68, -D * 0.25, 4, 6.7);
    const [a, c] = span(m)(X - 1.75, X); p.box(a, c, D - 4.1, D - 2.5, k.lo, 0, L.CONCRETE, WHITE); // előlépcső és kis előtető
    q.box(a, c + 0.05 * m, D - 4.2, D - 2.4, 2.45, 2.56, L.PLAIN, roof.fascia, { bottom: true }); q.beam([m * X, D - 4.0, 0], [m * X, D - 4.0, 2.45], 0.045, k.gut); q.beam([m * X, D - 2.55, 0], [m * X, D - 2.55, 2.45], 0.045, k.gut); railing(q, [m * (X - 0.05), D - 4.05, 0], [m * (X - 0.05), D - 2.55, 0], 0.95, k.gut); p.stairs(a + 0.15, c - 0.15, D - 2.5, 0, k.gd);
  },
  /** Kétszintes, utcára néző oromfalas középrész, alacsonyabb szárnyak, terasz. */
  oromfal(b, p, q, k) {
    const { X, D, m, wall, roof } = k, ff = D - 2.3, [c0, c1] = span(m)(-X * 0.52, X * 0.16), Y = 5.5, wd = k.fr;
    p.box(-X, X, ff - 0.7, D, k.lo, 0, L.PLASTER, C(0xd9bfa6), { top: L.PAVER, topCol: C(0xcdbfae) }); p.box(-X, X, -D, ff, k.lo, 0, L.PLASTER, k.band, { noTop: true }); p.stairs(k.door[0] - 1.1, k.door[0] + 1.1, D, 0, k.gd, L.BRICKS, C(0xe8c8b4));
    const lo = Math.min(-X, c0), dc = m * -X * 0.02; for (const [a, c] of [[-X, c0], [c1, X]]) if (c - a > 1.6) { const w = Math.min(2, c - a - 1); block(p, q, a, c, -D, ff - 0.7, 0, 2.9, { col: wall, band: [0.18, k.band], skip: a === -X ? 'R' : 'L', F: [win((a + c) / 2, w, 0.02, 2.2, W.FRENCH, { door: true })], B: [win((a + c) / 2, 1.4, 0.95, 1.3, W.DOUBLE)], [a === -X ? 'L' : 'R']: sides(-D, ff, 2, 1.1, 0.95, 1.35, W.DOUBLE), dress: { box: WHITE } }); lamp(q, a === -X ? c - 0.35 : a + 0.4, ff - 0.7, 1.9); } void lo;
    const R = p.hip(-X, X, -D, ff - 0.7, 2.9, 2.5, { ...roof, axis: 'u', over: 0.45 }); roofTrim(q, R, 0, k.gut, k.cap);
    const cu = (c0 + c1) / 2; block(p, q, c0, c1, -D + 1.2, ff, 0, Y, { col: wall, band: [0.18, k.band], F: [win(lerp(c0, c1, m > 0 ? 0.27 : 0.73), 1.35, 0.02, 2.25, W.FRENCH, { door: true }), door(dc, 1.1, 2.3, W.DOORM, { dep: 0.36 })], dress: { box: WHITE }, skip: 'B' });
    // felső erkélyajtó: a homlokzat síkja előtt, közelről látható kerettel
    const A = [c0, ff + 0.004], B = [c1, ff + 0.004], t = cu - c0; p.wall([cu - 0.7, ff + 0.05], [cu + 0.7, ff + 0.05], 3.1, 5.2, L.PLASTER, wall, [{ t: 0.7, w: 1.3, y: 3.15, h: 2.0, k: W.FRENCH, dep: 0.02 }], { back: 0.04 }); q.trim(A, B, t - 0.78, t + 0.78, 5.16, 5.4, 0, 0.1, L.PLASTER, WHITE); railing(q, [cu - 0.85, ff + 0.22, 3.1], [cu + 0.85, ff + 0.22, 3.1], 1, STEEL);
    p.gable(c0, c1, -D + 1.2, ff, Y, 2.1, { ...roof, axis: 'f', over: 0.95, rake: 1.05, wallCol: wall, soffit: wd }); const h = (c1 - c0) / 2; q.beam([c0 - 0.75, ff + 0.85, Y - 0.2], [c1 + 0.75, ff + 0.85, Y - 0.2], 0.1, wd, L.WOOD); q.beam([cu, ff + 0.85, Y - 0.2], [cu, ff + 0.85, Y + 1.7], 0.09, wd, L.WOOD); for (const s of [-1, 1]) q.beam([cu + s * (h + 0.1), ff, Y - 0.75], [cu + s * (h + 0.1), ff + 0.95, Y - 0.1], 0.09, wd, L.WOOD);
    chimney(p, q, m * X * 0.5, -D * 0.45, 3.6, 6.4);
  },
  /** Barackszínű, tagolt sátortetős ház kiugró szárnnyal és garázzsal. */
  barack(b, p, q, k) {
    const { X, D, m, wall, roof } = k, ff = D - 2.4, [w0, w1] = span(m)(X - 4.7, X), [r0, r1] = span(m)(-X, X - 4.7), kd = b.q[2] < 0.5 ? W.BROWN : W.DOUBLE, S = m > 0 ? 'L' : 'R';
    p.box(-X, X, -D, ff, k.lo, 0, L.ROCK, k.stone, { noTop: true }); p.box(w0, w1, -D + 1, D, k.lo, 0, L.ROCK, k.stone, { noTop: true });
    block(p, q, r0, r1, -D, ff, 0, 2.95, { col: wall, skip: m > 0 ? 'R' : 'L', band: [0.22, k.band], F: [...row(...span(m)(-X + 0.5, -1.7), 3, 0.95, 1.05, 1.25, kd), door(m * -0.4, 1.1, 2.2, W.DOOR), win(m * ((X - 4.7 + 0.5) / 2), 1.2, 0.9, 1.4, kd)], B: row(r0 + 0.5, r1 - 0.5, 3, 1.3, 1, 1.3, kd), [S]: sides(-D, ff, 2, 1.2, 1, 1.3, kd), dress: { frame: k.trim, sill: k.sill } });
    block(p, q, w0, w1, -D + 1, D, 0, 2.95, { col: wall, band: [0.22, k.band], skip: 'B', F: [win(m * (X - 2.3), 3.1, 0.02, 2.3, W.GARAGE, { door: true, dep: 0.25 })], [m > 0 ? 'R' : 'L']: sides(-D + 1, D, 2, 1.1, 1.1, 1.1, kd), dress: { frame: k.trim, sill: k.sill } });
    p.hip(-X, X, -D, ff, 2.95, 2.6, { ...roof, axis: 'u', over: 0.65 }); const R = p.hip(w0, w1, -D + 1, D, 2.95, 2.1, { ...roof, axis: 'f', over: 0.65 }); roofTrim(q, R, 0, k.gut, k.cap); roofTrim(q, R && { ...R, l: (a, c, y) => [a, -0 + c + (ff - D) / 2, y], a: X + 0.65, b: (ff + D) / 2 + 0.65, r: Math.max(0, X - (ff + D) / 2), H: 5.55, ye: 2.95 - 0.65 * (2.6 / ((ff + D) / 2)) }, 0, k.gut, k.cap);
    const [t0, t1] = span(m)(-2.1, X - 4.7); p.box(t0, t1, ff, D - 1.2, k.lo, 0, L.PAVER, C(0xe6b9a0)); p.stairs(k.door[0] - 0.9, k.door[0] + 0.9, D - 1.2, 0, k.gd, L.PAVER, C(0xe6b9a0)); for (const u of [m * -1.9, m * 1.1]) p.cyl(u, D - 1.45, 0, 2.7, 0.17, 0.15, 10, L.PLASTER, k.trim); p.box(t0 - 0.1, t1, ff, D - 1.1, 2.62, 2.95, L.PLASTER, wall, { bottom: true });
    lamp(q, m * -1.2, ff, 1.9); chimney(p, q, m * -X * 0.35, -D * 0.3, 3.8, 6.3, L.PLASTER, wall);
  },
  /** Fehér földszintes ház sötét tetővel, oszlopos, fedett terasszal. */
  tornac(b, p, q, k) {
    const { X, D, m, roof } = k, wall = b.q[3] < 0.6 ? WHITE : k.wall, [r0, r1] = span(m)(-X * 0.06, X), ff = D - 2.1, [a0, a1] = span(m)(-X, -X * 0.06), S = m > 0 ? 'R' : 'L', S2 = m > 0 ? 'L' : 'R', dk = { col: C(0xc9c9cb), layer: L.TILEG, ...(b.dark || b.q[3] < 0.6 ? { col: C(0x565b62), layer: L.TILEG, fascia: C(0xe8e8e6) } : roof) }, post = b.q[3] < 0.6 ? C(0x7d848c) : k.trim;
    p.box(-X, X, -D, D, k.lo, 0, L.CONCRETE, C(0xc4c2be), { top: L.PAVER, topCol: C(0xbdbbb7) });
    block(p, q, a0, a1, -D, D, 0, 2.95, { col: wall, band: [0.22, GREY], F: [win(m * -X * 0.62, 1.5, 0.85, 1.45, W.DOUBLE), win(m * -X * 0.27, 1.1, 0.85, 1.45, W.SINGLE)], B: row(a0 + 0.4, a1 - 0.4, 2, 1.2, 1, 1.3, W.DOUBLE), [S2]: sides(-D, D, 3, 1.1, 0.95, 1.35, W.DOUBLE), dress: { sill: GREY } });
    block(p, q, r0, r1, -D, ff, 0, 2.95, { col: wall, band: [0.22, GREY], skip: S2, F: [door(m * X * 0.1, 1.1, 2.25, W.DOORM), win(m * X * 0.42, 2, 0.02, 2.25, W.FRENCH, { door: true }), win(m * X * 0.8, 1.2, 0.02, 2.25, W.FRENCH, { door: true })], B: row(r0 + 0.4, r1 - 0.4, 2, 1.4, 1, 1.3, W.DOUBLE), [S]: sides(-D, ff, 2, 1.3, 0.95, 1.35, W.DOUBLE) });
    q.box(m * -X * 0.62 - 1.0, m * -X * 0.62 - 0.78, D, D + 0.03, 0.22, 2.95, L.PLASTER, ANTH); q.box(m * -X * 0.62 + 0.78, m * -X * 0.62 + 1.0, D, D + 0.03, 0.22, 2.95, L.PLASTER, ANTH); for (const t of [0.12, 0.56, 1]) { const u = m * X * t - m * (t === 1 ? 0.2 : 0); p.box(u - 0.17, u + 0.17, D - 0.4, D - 0.06, 0, 2.7, L.PLASTER, post); } p.box(r0, r1, D - 0.42, D - 0.04, 2.66, 2.95, L.PLASTER, wall, { bottom: true }); p.box(r0, r1, ff, D - 0.4, 2.9, 2.95, L.PLASTER, WHITE, { bottom: true, noTop: true });
    const R = p.hip(-X, X, -D, D, 2.95, 2.75, { ...dk, axis: 'u', over: 0.6 }); roofTrim(q, R, 0, ANTH, b.dark || b.q[3] < 0.6 ? dk.col : k.cap); p.stairs(k.door[0] - 1, k.door[0] + 1, D, 0, k.gd); chimney(p, q, m * -X * 0.3, -D * 0.3, 4, 6.2, L.PLASTER, WHITE); lamp(q, m * X * 0.24, ff, 1.9);
  },
  /** Faburkolatú ház napelemes tetővel, kétállásos garázzsal, kőpillérekkel. */
  fas(b, p, q, k) {
    const { X, D, m } = k, wd = C([0xd98a5a, 0xc9a070, 0x9b7a62][Math.floor(b.q[0] * 3)]), dk = { layer: L.TILEG, col: C(0x5c6167), fascia: ANTH, soffit: C(0x8a6248) }, [g0, g1] = span(m)(-X, -X + 5.8), [c0, c1] = span(m)(-X + 5.8, X * 0.3), [e0, e1] = span(m)(X * 0.3, X), S = m > 0 ? 'L' : 'R', S2 = m > 0 ? 'R' : 'L', gu = m * -(X - 2.9);
    p.box(-X, X, -D, D - 1.2, k.lo, 0, L.CONCRETE, WHITE, { noTop: true }); p.box(e0, e1, D - 1.3, D, k.lo, 0, L.CONCRETE, C(0xb9bab9));
    block(p, q, g0, g1, -D, D - 1.2, 0, 2.9, { lay: L.WOOD, col: wd, F: [win(gu - 1.25, 2.3, 0.02, 2.25, W.GARAGED, { door: true, dep: 0.22 }), win(gu + 1.25, 2.3, 0.02, 2.25, W.GARAGED, { door: true, dep: 0.22 })], [S]: sides(-D, D - 1.2, 2, 1.1, 1.1, 1.1, W.DARK), B: row(g0 + 0.4, g1 - 0.4, 2, 1.2, 1, 1.2, W.DARK), skip: S2 });
    block(p, q, c0, c1, -D, D - 2.2, 0, 5.4, { col: C(0xa9adb0), lays: { F: L.PLASTER }, F: [win((c0 + c1) / 2, Math.min(3.2, c1 - c0 - 0.6), 0.1, 2.4, W.PANO, { door: true }), win((c0 + c1) / 2, Math.min(3.2, c1 - c0 - 0.6), 3.2, 1.75, W.PANO)], B: [win((c0 + c1) / 2, 2.4, 0.9, 1.5, W.PANO), win((c0 + c1) / 2, 2.4, 3.3, 1.4, W.PANO)] });
    p.box(c0 - 0.6, c1 + 0.6, -D - 0.5, D - 1.4, 5.4, 5.62, L.PLAIN, ANTH, { bottom: true }); block(p, q, e0, e1, -D + 0.6, D - 1.3, 0, 2.9, { lay: L.WOOD, col: wd, F: [door(m * X * 0.5, 1.15, 2.3, W.DOORM), win(m * X * 0.82, Math.min(1.7, X * 0.28), 0.7, 1.75, W.DARK)], [S2]: sides(-D + 0.6, D - 1.3, 2, 1.6, 0.8, 1.6, W.DARK), B: [win((e0 + e1) / 2, 1.6, 0.9, 1.5, W.DARK)], skip: S });
    const R = p.gable(g0 - (m > 0 ? 0 : 0.2), g1 + (m > 0 ? 0.2 : 0), -D, D - 1.2, 2.9, 2.35, { ...dk, axis: 'u', over: 0.7, wall: L.WOOD, wallCol: wd }); roofTrim(q, R, 0, ANTH, dk.col, true); p.gable(e0, e1, -D + 0.6, D - 1.3, 2.9, 1.5, { ...dk, axis: 'f', over: 0.55, rake: 1.35, wall: L.WOOD, wallCol: wd });
    if (R && p.g) { const B2 = D - 0.6, s = 2.35 / B2, y = (f) => 2.9 + 2.35 - s * Math.abs(f + 0.6) + 0.09, f1 = D - 1.5, f2 = 0.1; p.g.poly([p.P(gu - 2.3, f1, y(f1)), p.P(gu + 2.3, f1, y(f1)), p.P(gu + 2.3, f2, y(f2)), p.P(gu - 2.3, f2, y(f2))], [[0, 0], [1.25, 0], [1.25, 1], [0, 1]], L.SOLAR, WHITE); }
    for (const u of [m * (X * 0.3 + 0.35), m * (X * 0.5 + 1.15)]) p.box(u - 0.27, u + 0.27, D - 0.75, D - 0.2, 0, 2.62, L.ROCK, C(0xf0ece2)); p.box(e0, e1, D - 0.8, D - 0.15, 2.6, 2.88, L.PLAIN, ANTH, { bottom: true }); p.stairs(k.door[0] - 1, k.door[0] + 1, D, 0, k.gd, L.CONCRETE, C(0xb9bab9), 0.36); lamp(q, gu - 2.6, D - 1.2, 1.8); lamp(q, gu + 2.6, D - 1.2, 1.8); lamp(q, m * (X * 0.5 - 0.85), D - 1.3, 1.8);
  },
  /** Modern, kétszintes villa: fehér födémkeretek, sötét kő, nagy üvegfelületek. */
  vill(b, p, q, k) {
    const { X, D, m } = k, st = C([0x6d6a68, 0x8b7f73, 0xb5a791][Math.floor(b.q[0] * 3)]), wh = b.q[1] < 0.75 ? WHITE : C(0xd9d2c6), I = span(m), [g0, g1] = I(-X, -X + 4.6), [a0, a1] = I(-X + 4.6, X), ff = D - 1.4, S = m > 0 ? 'L' : 'R', S2 = m > 0 ? 'R' : 'L', wood = C(0xa97850);
    p.box(-X, X, -D, D, k.lo, 0, L.CONCRETE, C(0xdddbd6), { top: L.PAVER, topCol: C(0xd3d1cd) });
    block(p, q, g0, g1, -D, ff, 0, 2.95, { lay: L.ROCK, col: st, F: [win(m * -(X - 2.3), 3.4, 0.02, 2.35, W.GARAGED, { door: true, dep: 0.2 })], [S]: sides(-D, ff, 2, 1.4, 1.2, 1, W.DARK), B: [win(m * -(X - 2.3), 2, 0.9, 1.5, W.SLIDE)], skip: S2 });
    block(p, q, a0, a1, -D + 0.3, D - 2.4, 0, 2.95, { col: wh, F: [door(m * 0.6, 1.2, 2.4, W.DOORM), win(m * (X * 0.36 + 0.7), Math.min(3.6, X * 0.42), 0.04, 2.6, W.PANO, { door: true }), win(m * (X - 1.35), 1.9, 0.04, 2.6, W.SLIDE, { door: true })], [S2]: [win(D - 4.3, 2.6, 0.04, 2.6, W.SLIDE, { door: true }), win(-D * 0.4, 1.8, 0.9, 1.5, W.SLIDE)], B: row(a0 + 0.5, a1 - 0.5, 2, 2.6, 0.04, 2.5, W.PANO, { door: true }), skip: S });
    q.box(...I(-0.75, -0.1), D - 2.4, D - 2.34, 0, 2.95, L.WOOD, wood);
    // közbenső födém: vastag, fehér, konzolos keret
    p.box(-X - 0.25, X + 0.25, -D - 0.2, D - 0.35, 2.95, 3.4, L.PLASTER, wh, { bottom: true, top: L.PAVER }); const [t0, t1] = I(-X + 0.7, X * 0.56), uf = D - 2.0, y0 = 3.4, y1 = 6.2;
    block(p, q, t0, t1, -D + 0.3, uf, y0, y1, { lay: L.PLASTER, col: wh, lays: { F: L.ROCK }, cols: { F: st }, F: [win(lerp(t0, t1, 0.17), 1.9, y0 + 0.06, 2.45, W.SLIDE, { door: true }), win(lerp(t0, t1, 0.55), 2.7, y0 + 0.06, 2.45, W.PANO, { door: true }), win(lerp(t0, t1, 0.88), 1.2, y0 + 0.06, 2.45, W.DARK, { door: true })], L: sides(-D, uf, 2, 1.5, y0 + 0.8, 1.5, W.SLIDE), R: sides(-D, uf, 2, 1.8, y0 + 0.06, 2.4, W.SLIDE), B: row(t0 + 0.4, t1 - 0.4, 3, 1.5, y0 + 0.8, 1.5, W.SLIDE) });
    const fr = m > 0 ? [t0 - 0.35, t0] : [t1, t1 + 0.35]; p.box(fr[0], fr[1], -D + 0.3, D - 0.6, y0, y1, L.PLASTER, wh); p.box(t0 - 0.35, t1 + 0.7, -D - 0.1, D - 0.55, y1, y1 + 0.38, L.PLASTER, wh, { bottom: true, top: L.GRAVEL }); p.box(...I(X * 0.05, X * 0.05 + 1.7), -D * 0.4, -D * 0.4 + 1.2, y1 + 0.38, y1 + 1.25, L.ROCK, st);
    const [r0, r1] = [t0, X * (m > 0 ? 1 : 1)]; void r0; void r1; railing(q, [...[m > 0 ? t0 : -X, D - 0.5], y0], [m > 0 ? X : t1, D - 0.5, y0], 1, STEEL, 'rails'); const eX = m * (X + 0.1); railing(q, [eX, D - 0.5, y0], [eX, -D + 0.1, y0], 1, STEEL, 'rails');
    for (const u of [m * (X - 0.25)]) p.box(u - 0.22, u + 0.22, D - 0.85, D - 0.4, 0, 2.95, L.PLASTER, wh); p.stairs(k.door[0] - 1.2, k.door[0] + 1.2, D, 0, k.gd, L.CONCRETE, C(0xdddbd6), 0.36); for (const u of [-X + 1, 0, X - 1]) q.box(u - 0.07, u + 0.07, D - 1.2, D - 1.06, 2.93, 2.952, L.PLAIN, GLOW, { seed: 100.95, bottom: true, noTop: true });
  },
  /** Szürke, lapostetős villa körbefutó erkéllyel, tetőterasszal, medencével. */
  kubus(b, p, q, k) {
    const { X, D, m } = k, gr = C([0xb3b0ab, 0xd6d3cc, 0x9d8f80][Math.floor(b.q[0] * 3)]), I = span(m), ff = D - 2.3, y0 = 3.35, y1 = 6.15, U = X - 0.9, ws = (n) => row(-U + 0.5, U - 0.5, n, 1.35, 0, 0, W.DARK);
    p.box(-X, X, -D, D, k.lo, 0, L.CONCRETE, C(0xcac7c2), { top: L.PAVER, topCol: C(0xcfccc6) });
    block(p, q, -U, U, -D + 0.6, ff - 0.5, 0, 2.95, { col: gr, F: [win(m * -U * 0.66, 2.2, 0.05, 2.5, W.SLIDE, { door: true }), door(m * X * 0.1, 1.2, 2.5, W.DOORM), win(m * U * 0.62, Math.min(4.2, U * 0.66), 0.05, 2.55, W.PANO, { door: true })], L: sides(-D, ff, 2, 1.8, 0.8, 1.6, W.SLIDE), R: sides(-D, ff, 2, 1.8, 0.8, 1.6, W.SLIDE), B: row(-U + 0.4, U - 0.4, 3, 2, 0.6, 1.9, W.SLIDE) });
    p.box(-X, X, -D, D - 0.5, 2.95, y0, L.CONCRETE, C(0xd8d5cf), { bottom: true, top: L.PAVER, topCol: C(0xcfccc6) }); block(p, q, -U, U, -D + 0.6, ff - 0.5, y0, y1, { col: gr, F: ws(5).map((w, i) => ({ ...w, w: i === 2 ? 1 : 1.5, y: y0 + 0.05, h: 2.35, door: true, k: i % 2 ? W.DARK : W.SLIDE })), L: sides(-D, ff, 2, 1.4, y0 + 0.8, 1.5, W.DARK), R: sides(-D, ff, 2, 1.4, y0 + 0.8, 1.5, W.DARK), B: row(-U + 0.4, U - 0.4, 4, 1.4, y0 + 0.8, 1.5, W.DARK) });
    p.box(-X, X, -D, D - 0.5, y1, y1 + 0.4, L.CONCRETE, C(0xd8d5cf), { bottom: true, top: L.PAVER, topCol: C(0xc9c6c0) }); const [h0, h1] = I(-X * 0.62, -X * 0.05); block(p, q, h0, h1, -D + 1.4, ff - 2, y1 + 0.4, y1 + 3, { col: gr, F: [win((h0 + h1) / 2, 2, y1 + 0.46, 2.2, W.SLIDE, { door: true })] }); p.box(h0 - 0.4, h1 + 0.4, -D + 1, ff - 1.5, y1 + 3, y1 + 3.2, L.CONCRETE, C(0xd8d5cf), { bottom: true });
    for (const y of [y0, y1 + 0.4]) { railing(q, [-X + 0.08, D - 0.6, y], [X - 0.08, D - 0.6, y], 1.02, STEEL, 'rails'); for (const u of [-X + 0.08, X - 0.08]) railing(q, [u, D - 0.6, y], [u, -D + 0.1, y], 1.02, STEEL, 'rails'); } for (const u of [-X + 0.35, X - 0.35]) p.box(u - 0.14, u + 0.14, D - 1.0, D - 0.72, 0, 2.95, L.CONCRETE, C(0xd8d5cf)); for (const u of [-U * 0.36, U * 0.24]) lamp(q, u, ff - 0.5, 2);
    p.stairs(k.door[0] - 1.3, k.door[0] + 1.3, D, 0, k.gd, L.CONCRETE, C(0xcac7c2), 0.36); const o = b.pool; if (o) { p.box(o.u - 3.2, o.u + 3.2, o.f - 1.8, o.f + 1.8, o.lo, o.y, L.PAVER, C(0xe2ded6)); p.box(o.u - 2.7, o.u + 2.7, o.f - 1.3, o.f + 1.3, o.y, o.y + 0.06, L.POOL, WHITE, { seed: 100.35 }); }
  },
  /** Mediterrán ház: oszlopos előtető oromzattal, alacsony cseréptető, kőfalú garázs. */
  medit(b, p, q, k) {
    const { X, D, m, wall, roof } = k, I = span(m), ff = D - 1.9, [g0, g1] = I(-X, -X + 5.4), [r0, r1] = I(X - 4.4, X), S = m > 0 ? 'L' : 'R', S2 = m > 0 ? 'R' : 'L', du = m * X * 0.12;
    p.box(-X, X, -D, ff, k.lo, 0, L.ROCK, k.stone, { noTop: true }); for (const [a, c, f] of [[g0, g1, D - 1], [r0, r1, D - 0.8]]) p.box(a, c, ff - 1, f, k.lo, 0, L.ROCK, k.stone, { noTop: true });
    block(p, q, g0, g1, -D + 0.4, D - 1, 0, 3.1, { col: wall, F: [win(m * -(X - 2.7), 4.4, 0.02, 2.3, W.GARAGE, { door: true, dep: 0.3 })], [S]: sides(-D, D - 1, 3, 1, 1, 1.4, W.DOUBLE), skip: ['B', S2], dress: { frame: k.trim } }); block(p, q, r0, r1, -D + 0.4, D - 0.8, 0, 3.1, { col: wall, F: row(r0 + 0.4, r1 - 0.4, 2, 1.1, 0.85, 1.5, W.DOUBLE), [S2]: sides(-D, D - 0.8, 3, 1, 0.9, 1.45, W.DOUBLE), skip: ['B', S], dress: { frame: k.trim, sill: k.sill } });
    const [c0, c1] = [Math.min(g1, r1), Math.max(g0, r0)], a = m > 0 ? g1 : r1, c = m > 0 ? r0 : g0; void c0; void c1; block(p, q, a, c, -D, ff, 0, 3.1, { col: wall, F: [door(du, 1.3, 2.35, W.DOOR), ...(c - a > 4.6 ? [win(m > 0 ? a + 0.8 : c - 0.8, 0.9, 0.9, 1.45, W.SINGLE)] : [])], skip: ['L', 'R'], B: row(a + 0.4, c - 0.4, 2, 1.4, 0.9, 1.4, W.DOUBLE), dress: { frame: k.trim } }); p.wall([X, -D + 0.4], [-X, -D + 0.4], 0, 3.1, L.PLASTER, wall);
    const R = p.hip(-X, X, -D, ff, 3.1, 2.5, { ...roof, axis: 'u', over: 0.6 }); roofTrim(q, R, 0, k.gut, k.cap); p.hip(g0, g1, -D + 0.6, D - 1, 3.1, 1.9, { ...roof, axis: 'f', over: 0.6 }); p.hip(r0, r1, -D + 0.6, D - 0.8, 3.1, 1.7, { ...roof, axis: 'f', over: 0.6 });
    p.box(a, c, ff, D, k.lo, 0, L.PAVER, C(0xd9a08c)); p.stairs(k.door[0] - 1, k.door[0] + 1, D, 0, k.gd, L.PAVER, C(0xd9a08c)); for (const s of [-1.15, 1.15]) { p.cyl(du + s, D - 0.35, 0.25, 2.75, 0.17, 0.14, 12, L.PLASTER, k.trim); q.box(du + s - 0.24, du + s + 0.24, D - 0.59, D - 0.11, 0, 0.26, L.PLASTER, k.trim); q.box(du + s - 0.24, du + s + 0.24, D - 0.59, D - 0.11, 2.7, 2.9, L.PLASTER, k.trim); }
    p.box(du - 1.55, du + 1.55, ff, D - 0.05, 2.88, 3.2, L.PLASTER, wall, { bottom: true }); p.gable(du - 1.5, du + 1.5, ff - 1.5, D - 0.05, 3.2, 0.95, { ...roof, axis: 'f', over: 0.3, rake: 0.25, wallCol: wall }); if (k.gdrop > 0.5) for (const [s, t] of [[a, du - 1.1], [du + 1.1, c]]) if (t - s > 0.4) railing(q, [s, D - 0.1, 0], [t, D - 0.1, 0], 0.95, ANTH);
    flowers(q, r0 + 0.8, r0 + 1.8, D - 0.74, 0.86); lamp(q, du + 0.95, ff, 1.9); chimney(p, q, m * -X * 0.2, -D * 0.4, 4.2, 6.5, L.PLASTER, wall);
  },
  /** Emeletes családi ház erkéllyel, oldalt garázzsal. */
  emeletes(b, p, q, k) {
    const { X, D, m, wall, roof } = k, I = span(m), gar = k.lay.gar, [h0, h1] = gar ? I(-X + 3.8, X) : [-X, X], ff = D - 0.9, n = b.fl >= 3 ? 3 : 2, H = 2.9, S = m > 0 ? 'R' : 'L', S2 = m > 0 ? 'L' : 'R', dk = b.q[2] < 0.5 ? { box: WHITE, sill: k.sill } : { frame: k.trim, sill: k.sill, shutter: b.q[2] > 0.72 ? C(0x7a5136) : null }, kd = b.q[1] < 0.3 ? W.BROWN : W.DOUBLE;
    p.box(-X, X, -D, ff, k.lo, 0, L.STONE, k.stone, { noTop: true }); p.box(k.door[0] - 1, k.door[0] + 1, ff, D - 0.02, k.lo, 0, L.CONCRETE, WHITE); p.stairs(k.door[0] - 0.8, k.door[0] + 0.8, D - 0.02, 0, k.gd);
    const cu = m * X * 0.1, wl = [(h0 + cu - 0.7) / 2, (h1 + cu + 0.7) / 2];
    for (let i = 0; i < n; i++) { const y = i * H + (i ? 0.1 : 0), f = i ? 1 : 0.98; block(p, q, h0, h1, -D, ff, i ? i * H : 0, (i + 1) * H, { col: wall, band: i ? null : [0.4, k.band], F: [...wl.map((c) => win(c, Math.min(1.7, (h1 - h0) * 0.2 + 0.2), y + 0.9 * f, 1.45, kd)), i ? win(cu, 1.3, y + 0.05, 2.3, W.FRENCH, { door: true }) : door(cu, 1.15, 2.2, W.DOOR)], B: row(h0 + 0.5, h1 - 0.5, 3, 1.2, y + 0.95, 1.35, kd), [S]: sides(-D, ff, 2, 1.2, y + 0.9, 1.4, kd), [S2]: gar && !i ? [] : sides(-D, ff, 2, 1.2, y + 0.9, 1.4, kd), dress: dk }); if (i) { q.box(cu - 1.5, cu + 1.5, ff, D + 0.1, i * H - 0.08, i * H + 0.08, L.CONCRETE, WHITE, { bottom: true }); railing(q, [cu - 1.45, D + 0.04, i * H + 0.08], [cu + 1.45, D + 0.04, i * H + 0.08], 1, k.rail); for (const s of [-1.45, 1.45]) railing(q, [cu + s, ff, i * H + 0.08], [cu + s, D + 0.04, i * H + 0.08], 1, k.rail); if (b.q[3] < 0.5) flowers(q, cu - 1.2, cu + 1.2, D + 0.09, i * H + 1); } }
    const y = n * H, gb = b.q[0] * 7 % 1 < 0.5, R = gb ? p.gable(h0, h1, -D, ff, y, 3, { ...roof, axis: 'u', over: 0.6, wallCol: wall }) : p.hip(h0, h1, -D, ff, y, 2.7, { ...roof, axis: 'u', over: 0.6 }); roofTrim(q, R, 0, k.gut, k.cap, gb); chimney(p, q, lerp(h0, h1, 0.7), -D * 0.35, y + 0.8, y + 3.6);
    if (gar) { const [a, c] = I(-X, -X + 3.8); block(p, q, a, c, -D + 2, D - 0.5, 0, 2.7, { col: wall, F: [win(gar[0], 2.9, 0.02, 2.2, W.GARAGE, { door: true, dep: 0.2 })], skip: S, band: [0.2, k.band] }); p.box(a, c, -D + 2, D - 0.5, 2.7, 2.95, L.PLASTER, k.trim, { top: L.PAVER, bottom: true }); railing(q, [a + 0.05, D - 0.6, 2.95], [c, D - 0.6, 2.95], 0.95, k.rail); railing(q, [m * (-X + 0.05), D - 0.6, 2.95], [m * (-X + 0.05), -D + 2.1, 2.95], 0.95, k.rail); }
    lamp(q, cu + 0.95, ff, 1.9); if (b.q[3] > 0.6) q.box(...I(X - 1.2, X - 0.4), ff, ff + 0.3, y - 1.1, y - 0.5, L.PLAIN, C(0xe9ecee), { bottom: true });
  },
  /** Parasztház: oromfalával az utcára néző hosszú ház, oldalt oszlopos tornác. */
  paraszt(b, p, q, k) {
    const { X, D, m, roof } = k, I = span(m), [h0, h1] = I(-X, X - 2.4), S = m > 0 ? 'R' : 'L', S2 = m > 0 ? 'L' : 'R', white = b.q[0] < 0.75 ? C(0xfffdf6) : k.wall, foot = C([0x4f78a8, 0x8a5a3c, 0x6d6a66, 0x7f9a6a][Math.floor(b.q[1] * 4)]), kd = W.TALL, cu = (h0 + h1) / 2, Hh = 2.75;
    p.box(-X, X - 0, -D, D, k.lo, 0, L.STONE, k.stone, { top: L.PAVER, topCol: C(0xd0c0aa) });
    block(p, q, h0, h1, -D, D, 0, Hh, { col: white, band: [0.55, foot], F: row(h0 + 0.4, h1 - 0.4, 2, 1.05, 0.85, 1.5, kd), B: [win(cu, 1, 0.9, 1.3, kd)], [S]: [win(D - 1.4, 0.95, 0.85, 1.4, kd), door(D - 3.2, 1.05, 2.1, W.DOOR), win(D - 5.6, 0.95, 0.85, 1.4, kd), door(D - 8, 1, 2.05, W.DOOR), win(D - 10.4, 0.95, 0.85, 1.4, kd)].filter((w) => w.c > -D + 0.8), [S2]: sides(-D, D, 2, 0.9, 1, 1.2, kd), dress: { frame: b.q[2] < 0.5 ? foot : k.trim, shutter: b.q[3] < 0.5 ? C(0x5c7f52) : null, fw: 0.1 } });
    const [e0, e1] = I(-X, X - 0.55), R = p.gable(e0, e1, -D, D, Hh, 3.5, { ...roof, axis: 'f', over: 0.45, rake: 0.35, wallCol: white }); roofTrim(q, R, 0, k.gut, k.cap, true); const n = Math.floor((D * 2) / 2.5); for (let i = 0; i <= n; i++) { const f = lerp(-D + 0.25, D - 0.25, i / n), u = m * (X - 0.72); p.box(u - 0.13, u + 0.13, f - 0.13, f + 0.13, 0, 2.5, L.PLASTER, white); q.box(u - 0.18, u + 0.18, f - 0.18, f + 0.18, 0, 0.5, L.PLASTER, foot); q.box(u - 0.19, u + 0.19, f - 0.19, f + 0.19, 2.28, 2.46, L.PLASTER, white); } p.box(...I(X - 0.88, X - 0.56), -D, D, 2.46, 2.76, L.PLASTER, white, { bottom: true });
    const A = [e0, D], B = [e1, D], t = (e1 - e0) / 2; q.trim(A, B, 0, 2 * t, Hh - 0.04, Hh + 0.12, 0, 0.1, L.PLASTER, foot); for (const s of [-0.62, 0.62]) p.wall([(e0 + e1) / 2 + s - 0.3, D + 0.04], [(e0 + e1) / 2 + s + 0.3, D + 0.04], Hh + 0.55, Hh + 1.35, L.PLASTER, white, [{ t: 0.3, w: 0.5, y: Hh + 0.6, h: 0.7, k: W.SINGLE, dep: 0.02 }], { back: 0.03 });
    chimney(p, q, cu, -D * 0.2, 5, 7.2, L.PLASTER, white); p.stairs(m * (X - 2.3), m * (X - 2.3) + 0.01, D, 0, 0); if (k.gdrop > 0.2) p.stairs(...I(X - 2.3, X - 0.9), D, 0, k.gs);
    q.beam([m * (X - 1.7), -D * 0.3, 0.45], [m * (X - 1.7), -D * 0.3 + 1.8, 0.45], 0.07, BROWN, L.WOOD); // pad a tornácon
  },
};

function emitPaths(b, p, q) {
  const g = p.g; if (!g) return; for (const w of b.paths) {
    const R = w.rows, lay = w.kind === 'walk' ? L.CONCRETE : L.PAVER, col = w.kind === 'walk' ? C(0xd9d6cf) : C([0xe2dcd2, 0xd7a48e, 0xb9b8b6][Math.floor(b.q[2] * 3)]); let v = 0;
    for (let i = 0; i < R.length - 1; i++) {
      const [a, c] = R[i], [d, e] = R[i + 1], l = Math.hypot(d[0] - a[0], d[2] - a[2]), wd = Math.hypot(c[0] - a[0], c[2] - a[2]) / 4, up = [0, 1, 0]; if (w.kind === 'walk' && b.q[3] > 0.45) { const t = 0.8, k = (x, y) => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t + 0.02, x[2] + (y[2] - x[2]) * t]; g.quad(k(a, d), k(c, e), [c[0], c[1] + 0.02, c[2]], [a[0], a[1] + 0.02, a[2]], lay, col, [0, 0, wd, 0.2], 0, up); continue; } // lépőkövek
      g.quad(d, e, c, a, lay, col, [0, v + l / 4, wd, v], 0, up); v += l / 4; if (w.kind === 'ramp' && Math.max(a[1] - a[3], c[1] - c[3], d[1] - d[3], e[1] - e[3]) > 0.1) { const B = (x) => [x[0], x[3] - 0.3, x[2]]; g.quad(B(a), B(d), d, a, L.ROCK, WHITE, [0, 0, l / 4, 0.3]); g.quad(B(e), B(c), c, e, L.ROCK, WHITE, [0, 0, l / 4, 0.3]); }
    }
  } void q;
}

function emitFence(b, p, q) {
  if (!b.fences.length) return; const F = b.fences, kind = b.fence, g = p.g, h = q.g, st = b.k.stone, wall = b.k.wall, M = { pillar: 1.75, slat: 1.6, picket: 1.15, hedge: 1.35, iron: 1.6 }[kind];
  const quadBox = (g2, a, c, w, y0, y1, lay, col, cap) => { if (!g2) return; const dx = c[0] - a[0], dz = c[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w, P = (e, s, y) => [e[0] + nx * s, e[1] + y, e[2] + nz * s], u = l / 4, v0 = y0 / 4, v1 = y1 / 4; g2.quad(P(a, 1, y0), P(c, 1, y0), P(c, 1, y1), P(a, 1, y1), lay, col, [0, v0, u, v1]); g2.quad(P(c, -1, y0), P(a, -1, y0), P(a, -1, y1), P(c, -1, y1), lay, col, [0, v0, u, v1]); g2.quad(P(a, 1, y1), P(c, 1, y1), P(c, -1, y1), P(a, -1, y1), lay, cap || col, [0, 0, u, w / 2]); for (const [e, s] of [[a, 1], [c, -1]]) g2.quad(P(e, -s, y0), P(e, s, y0), P(e, s, y1), P(e, -s, y1), lay, col, [0, v0, w / 2, v1]); };
  const post = (e, r, y1, lay, col, cap) => { if (!g) return; const x = p.ux, z = p.uz; g.box(e[0], e[1] - 0.5, e[2], r, r, e[1] + y1, x, z, lay, col); if (cap && h) h.box(e[0], e[1] + y1, e[2], r + 0.05, r + 0.05, e[1] + y1 + 0.07, x, z, L.CONCRETE, WHITE); };
  const bars = (a, c, y0, y1, col, step = 0.15, r = 0.011) => { if (!h) return; const l = Math.hypot(c[0] - a[0], c[2] - a[2]), at = (t, y) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + y, a[2] + (c[2] - a[2]) * t], n = Math.max(1, Math.round(l / step)); for (let i = 1; i < n; i++) h.beam(at(i / n, y0), at(i / n, y1 + 0.06 * Math.sin((i / n) * 3.14)), r, col); for (const y of [y0 + 0.06, y1 - 0.06]) h.beam(at(0, y), at(1, y), 0.018, col); };
  F.forEach((s, i) => {
    const { a, b: c } = s, first = i === 0 || F[i - 1].b !== a, near = i && F[i - 1].k !== s.k, pillar = kind === 'pillar' || kind === 'iron';
    if (s.k !== 'f') { // kapu, kiskapu
      for (const e of [a, c]) post(e, pillar ? 0.21 : 0.075, M + 0.12, pillar ? L.ROCK : L.PLAIN, pillar ? st : ANTH, pillar); const col = kind === 'picket' ? C(0x9a6a45) : ANTH; if (kind === 'iron' || kind === 'pillar') { bars(a, c, 0.08, M - 0.1, ANTH, 0.14); if (g) quadBox(g, a, c, 0.02, 0.1, 0.3, L.PLAIN, ANTH); } else if (h) for (let y = 0.1; y < M - 0.12; y += 0.17) quadBox(h, a, c, 0.018, y, y + 0.12, L.WOOD, col); if (s.k === 'door' && h) { h.box(a[0], a[1] + 1.0, a[2], 0.24, 0.16, a[1] + 1.3, p.ux, p.uz, L.PLAIN, ANTH); } return;
    }
    if (kind === 'pillar') { quadBox(g, a, c, 0.1, -0.5, b.q[1] < 0.5 ? M - 0.25 : 0.62, b.q[1] < 0.5 ? L.PLASTER : L.ROCK, b.q[1] < 0.5 ? wall : st, WHITE); if (b.q[1] >= 0.5) bars(a, c, 0.62, M - 0.15, ANTH); post(a, 0.2, M, L.ROCK, st, true); if (F[i + 1]?.a !== c) post(c, 0.2, M, L.ROCK, st, true); }
    else if (kind === 'iron') { quadBox(g, a, c, 0.11, -0.5, 0.5, L.STONE, st); bars(a, c, 0.5, M, ANTH); post(a, 0.05, M + 0.05, L.PLAIN, ANTH); }
    else if (kind === 'slat') { quadBox(g, a, c, 0.09, -0.5, 0.22, L.CONCRETE, WHITE); if (h) for (let y = 0.28; y < M; y += 0.19) quadBox(h, a, c, 0.016, y, y + 0.14, L.PLAIN, b.dark ? ANTH : C(0x8f6a4c)); post(a, 0.05, M + 0.04, L.PLAIN, ANTH); if (F[i + 1]?.a !== c) post(c, 0.05, M + 0.04, L.PLAIN, ANTH); }
    else if (kind === 'picket') { const w = b.q[2] < 0.5 ? C(0xf5f2ea) : C(0xa87a52); if (h) { const l = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.round(l / 0.17); for (let k = 0; k < n; k++) { const t0 = (k + 0.18) / n, t1 = (k + 0.78) / n, at = (t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]; quadBox(h, at(t0), at(t1), 0.012, 0.08, M - (k % 2) * 0.05, L.WOOD, w); } } if (g) for (const y of [0.3, 0.85]) quadBox(g, a, c, 0.025, y, y + 0.08, L.WOOD, w); post(a, 0.06, M, L.WOOD, w); if (F[i + 1]?.a !== c) post(c, 0.06, M, L.WOOD, w); }
    else { quadBox(g, a, c, 0.36, -0.4, M, L.HEDGE, C(0xf0f4e4)); } void first; void near;
  });
}

/** Csak az udvar: járda, kocsibeálló, kerítés (valódi alaprajzú házhoz). */
export function emitYard(gb, fine, b) { const p = new Pen(gb, b.x, b.z, b.y, b.fx, b.fz, b.seed), q = p.to(fine); b.k = { wall: C(b.col), stone: C([0xffffff, 0xeadcc4, 0xd8d8d6][Math.floor(b.q[3] * 3)]) }; emitPaths(b, p, q); emitFence(b, p, q); }
/** Ház és udvar: gb a mindig látható, fine a csak közelről kirajzolt részletek gyűjtője. */
export function emitHouse(gb, fine, b) {
  const p = new Pen(gb, b.x, b.z, b.y, b.fx, b.fz, b.seed), q = p.to(fine), wall = C(b.col), dark = b.dark, roof = { layer: dark ? L.TILEG : L.TILE, col: dark ? C([0x62676d, 0x7a6156][Math.floor(b.q[1] * 2)]) : C(b.rcol), fascia: dark ? ANTH : BROWN, over: 0.6 };
  const k = (b.k = { X: b.hl, D: b.hw, m: b.m, lay: b.lay, door: b.lay.door, wall, roof, lo: b.y0 - b.y, gd: b.gd - b.y, gdrop: b.y - b.gd, gs: b.gd - b.y, band: C([0x8a7768, 0x9a958d, 0x7d6a5a, 0xb4836a][Math.floor(b.q[0] * 4)]), trim: C([0xffffff, 0xfff6e2, 0xf2ece0][Math.floor(b.q[2] * 3)]), sill: C(0xe9e4d8), stone: C([0xffffff, 0xeadcc4, 0xd8d8d6][Math.floor(b.q[3] * 3)]), gut: dark ? ANTH : C(0x6a4632), cap: dark ? C(0x54585e) : C([0xb8674a, 0xa85c42][Math.floor(b.q[1] * 2)]), fr: C(0x7d5a44), rail: b.q[1] < 0.5 ? ANTH : C(0xf2f2ee) });
  if (!['oromfal', 'barack', 'tornac', 'fas', 'vill', 'kubus', 'medit', 'emeletes', 'paraszt'].includes(b.st)) p.box(...span(b.m)(-b.hl - 0.03, b.hl - 1.72), -b.hw - 0.03, b.hw + 0.03, k.lo, 0, L.STONE, k.stone, { noTop: true });
  BUILD[b.st](b, p, q, k); emitPaths(b, p, q); emitFence(b, p, q);
}
