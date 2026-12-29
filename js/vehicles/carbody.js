// Személyautók karosszériája. Három, egymásba simuló felületből áll:
//  1. a fal: far – oldal – orr egyetlen körbefutó felület, vállvonallal, homorú ajtóval, kiugró sárvédőívekkel;
//  2. a fedél: géptető, csomagtérfedél és az ablakok alatti váll;
//  3. az üvegház: szélvédő, oldalablakok, hátsó ablak, oszlopok és a tető.
// A lámpák, rácsok, fúgák a fal íveire simuló foltok. Helyi tengelyek: +Z előre, +X balra, +Y fel.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/utils.js';
import { Geo, K, curve, wheel, PAINT, GLASS, MIRROR, BLACK, PLAST, DARK, CHROME, GAP, SILVER, LENS, DRL, TAIL, STOP, INDL, INDR, PLATE, EU, INK } from './cars.js';

const HP = Math.PI / 2, PIANO = K(0x0b0c0e, 0, 0.12, 0.2), CELL = K(0x050607, 0, 0.8), SLAT = K(0x2b2f33, 0, 0.35, 0.5), REFLECTOR = K(0x7d868d, 0, 0.14, 0.92), FARL = K(0xaab6bf, 0, 0.12, 0.4, 1), EYE = K(0x2c363e, 0, 0.03, 0.55, 1), EYE2 = K(0x8fa0ad, 0, 0.05, 0.6, 1), IL = K(0x868c90, 0, 0.16, 0.5, 4), IR = K(0x868c90, 0, 0.16, 0.5, 5), RL = K(0xa2500f, 0, 0.12, 0, 4), RR = K(0xa2500f, 0, 0.12, 0, 5), RED2 = K(0xd01512, 0, 0.1, 0, 2), REVERSE = K(0xdfe4e6, 0, 0.12, 0.2), REFL = K(0xb31512, 0, 0.14), RUBBER = K(0x0d0e0f, 0, 0.7);

/** A rendszám betűi egyenes szakaszokból: a felső, b/c jobb, d alsó, e/f bal, g középső. */
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', A: 'abcefg', B: 'abcdefg', C: 'adef', E: 'adefg', F: 'aefg', H: 'bcefg', L: 'def', P: 'abefg', S: 'afgcd', U: 'bcdef' };

/** Indexelt rácsgyűjtő: minden rács simán árnyalt, a cellák anyaga külön megadható. */
class Mesh {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; }
  vert(p, n, k) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(k[0], k[1], k[2]); this.m.push(k[3], k[4], k[5], k[6]); return this.p.length / 3 - 1; }
  /** f(i, j) → [pont, normális]; k: anyag vagy (i, j) → anyag (null: kihagyva). */
  grid(nu, nv, f, k, flip = false) {
    const w = nv + 1, V = [], ids = new Map(), cell = typeof k === 'function';
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) V.push(f(i, j));
    const at = (q, mat) => { let t = ids.get(mat); if (!t) ids.set(mat, (t = new Int32Array(V.length).fill(-1))); if (t[q] < 0) t[q] = this.vert(V[q][0], V[q][1], mat); return t[q]; };
    const same = (a, b) => { const A = V[a][0], B = V[b][0]; return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]) < 1e-5; };
    const tri = (a, b, c, m) => { if (same(a, b) || same(b, c) || same(a, c)) return; if (flip) this.i.push(at(a, m), at(c, m), at(b, m)); else this.i.push(at(a, m), at(b, m), at(c, m)); };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const m = cell ? k(i, j) : k; if (!m) continue; const a = i * w + j, b = a + w; tri(a, b, a + 1, m); tri(a + 1, b, b + 1, m); }
  }
  /** Szögletes alkatrészek hozzáadása (éltöréses normálisokkal). */
  geo(g, crease = 0.6) { if (!g.p.length) return; const b = g.build(crease), P = b.attributes.position.array, N = b.attributes.normal.array, C = b.attributes.color.array, A = b.attributes.aM.array, o = this.p.length / 3; for (const v of P) this.p.push(v); for (const v of N) this.n.push(v); for (const v of C) this.c.push(v); for (const v of A) this.m.push(v); for (let i = 0; i < P.length / 3; i++) this.i.push(o + i); }
  build() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('color', new F(this.c, 3)); g.setAttribute('aM', new F(this.m, 4)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const unit = (n) => { const l = Math.hypot(n[0], n[1], n[2]); return l > 1e-9 ? [n[0] / l, n[1] / l, n[2] / l] : null; };
const val = (v, t) => (typeof v === 'function' ? v(t) : v);

/** A típus leírásából kiszámolt felületek: ezekre kerül minden részlet. */
export function surfaces(o) {
  const hl = o.l / 2, { r, ax } = o, R = r + (o.gap ?? 0.04), W = curve(o.wid), low = curve(o.low), edge = curve(o.edge), crease = curve(o.crease), noseY = curve(o.nose), tailY = curve(o.tail), crown = curve(o.crown), top = curve(o.top);
  const [zr, nr, zf, nf] = o.plan, NA = 140;
  // ── alaprajz: a két végén szuperellipszis ív ──
  const arc = (z0, len, w, n) => { const T = [[0, w, z0]]; let s = 0, px = w, pz = z0; for (let i = 1; i <= NA; i++) { const a = (i / NA) * HP, x = w * Math.pow(Math.max(0, Math.cos(a)), 2 / n), z = z0 + len * Math.pow(Math.sin(a), 2 / n); s += Math.hypot(x - px, z - pz); T.push([s, i === NA ? 0 : x, z]); px = x; pz = z; } return T; };
  const AF = arc(zf, hl - zf, W(zf), nf), AR = arc(zr, -hl - zr, W(zr), nr), Q1 = zf + AF[NA][0], Q0 = zr - AR[NA][0];
  const find = (T, s) => { let a = 0, b = NA; while (b - a > 1) { const m = (a + b) >> 1; if (T[m][0] <= s) a = m; else b = m; } const t = (s - T[a][0]) / (T[b][0] - T[a][0]); return [Math.max(0, lerp(T[a][1], T[b][1], t)), lerp(T[a][2], T[b][2], t)]; };
  const ring = (q) => (q > zf ? find(AF, Math.min(q, Q1) - zf) : q < zr ? find(AR, zr - Math.max(q, Q0)) : [W(q), q]);
  const byX = (T, x) => { let i = NA; while (i > 1 && T[i - 1][1] < x) i--; const a = T[i], b = T[i - 1]; return lerp(a[0], b[0], clamp((x - a[1]) / Math.max(1e-6, b[1] - a[1]), 0, 1)); };
  const fq = (x) => zf + byX(AF, x), rq = (x) => zr - byX(AR, x); // az orr / a far x távolságú pontjának helye a körvonalon

  // ── az oldal domborzata: küszöb, homorú ajtó, vállvonal, sárvédők ──
  const sill = o.sill ?? 0.33, sh = o.sh ?? 0.05, scoop = o.scoop ?? 0.016, tuck = o.tuck ?? 0.05, flare = o.flare ?? 0.02, lean = o.lean ?? 0.006;
  const inset = (z, y) => {
    const s = crease(z), e = edge(z), b = low(z), f = smoothstep(ax[0] - R - 0.25, ax[0] + R, z) * smoothstep(ax[1] + R + 0.25, ax[1] - R, z);
    if (y > s) { const t = (y - s) / Math.max(0.03, e - s); return sh * t * (0.72 + 0.28 * t); }
    if (y > sill) { const t = (s - y) / Math.max(0.05, s - sill); return scoop * f * Math.sin(Math.PI * Math.min(1, t * 1.02)) + lean * t; }
    const t = clamp((sill - y) / Math.max(0.03, sill - b), 0, 1.3); return lean + tuck * Math.pow(t, 1.5);
  };
  const bulge = (q, y) => { let e = 0; for (const a of ax) { const d = Math.hypot(q - a, y - r), k = d < R ? 1 : Math.exp(-(((d - R) / (o.flareW ?? 0.1)) ** 2)); e = Math.max(e, k); } return e * flare; };
  const wallP = (q, y) => {
    const [x0, z0] = ring(q), tf = z0 > zf ? (z0 - zf) / (hl - zf) : 0, tr = z0 < zr ? (zr - z0) / (hl + zr) : 0, w = x0 / W(z0);
    return [x0 * (1 - inset(z0, y) / W(z0)) + (tf || tr ? w * w : 1) * bulge(q, y), y, z0 - noseY(y) * tf + tailY(y) * tr];
  };
  const wallN = (q, y, lo = -9, hi = 9) => { const a = 0.012, u = sub(wallP(Math.min(q + a, Q1), y), wallP(Math.max(q - a, Q0), y)), v = sub(wallP(q, Math.min(y + 0.008, hi)), wallP(q, Math.max(y - 0.008, lo))), n = unit(cross(v, u)) || [1, 0, 0]; if (q > Q1 - 1e-4 || q < Q0 + 1e-4) { n[0] = 0; return unit(n) || [0, 0, q > 0 ? 1 : -1]; } return n; };
  const edgeQ = (q) => edge(ring(q)[1]);
  /** Falpont a felületből kiemelve; s = 1 bal, -1 jobb oldal. */
  const wall = (q, y, s = 1, off = 0) => { const p = wallP(q, y), n = wallN(q, y); return [[(p[0] + n[0] * off) * s, p[1] + n[1] * off, p[2] + n[2] * off], [n[0] * s, n[1], n[2]]]; };

  // ── fedél: a fal felső élei között feszülő, domború lemez ──
  const TB = []; for (let i = 0; i <= 260; i++) { const q = lerp(Q0, Q1, i / 260), p = wallP(q, edgeQ(q)); TB.push([p[2], p[0], p[1]]); }
  const rim = (z) => { let a = 0, b = 260; if (z <= TB[0][0]) return [TB[0][1], TB[0][2]]; if (z >= TB[260][0]) return [TB[260][1], TB[260][2]]; while (b - a > 1) { const m = (a + b) >> 1; if (TB[m][0] <= z) a = m; else b = m; } const t = (z - TB[a][0]) / Math.max(1e-6, TB[b][0] - TB[a][0]); return [lerp(TB[a][1], TB[b][1], t), lerp(TB[a][2], TB[b][2], t)]; };
  const nd = o.deckN ?? 2.6, ridge = o.ridge ?? 0.007;
  const hump = (x, z, ex, ey) => { const u = Math.min(1, Math.abs(x) / Math.max(1e-4, ex)), h = crown(z) * Math.min(1, Math.sqrt(Math.max(0, ex) / 0.5)); let y = ey + h * Math.pow(Math.max(0, 1 - Math.pow(u, nd)), 1 / nd); if (z > 0.8) y += ridge * smoothstep(0.42, 0.5, Math.abs(x) - 0.05 * (z - 1.2)) * smoothstep(0.95, 0.72, u) * smoothstep(hl - 0.2, hl - 0.6, z); return y; };
  const deckY = (x, z) => { const [ex, ey] = rim(z); return hump(x, z, ex, ey); };
  const deckN = (x, z) => unit([(deckY(x - 0.012, z) - deckY(x + 0.012, z)) / 0.024, 1, (deckY(x, z - 0.012) - deckY(x, z + 0.012)) / 0.024]);
  const deck = (x, z, off = 0) => { const y = deckY(Math.abs(x), z), n = deckN(Math.abs(x), z); return [[x + Math.sign(x) * n[0] * off, y + n[1] * off, z + n[2] * off], [Math.sign(x) * n[0], n[1], n[2]]]; };

  // ── üvegház: alsó gyűrű a vállon, felső gyűrű a tető szélén; U: 0–1 hátul, 1–2 oldalt, 2–3 elöl ──
  const g = o.gh, S = g.side, last = S.length - 1, shelf = g.shelf ?? 0.045, ng = g.n ?? 2.9, xr = g.xr, cr = g.crown ?? 0.045;
  const sideZ = (t, c) => { const f = clamp(t, 0, 1) * last, i = Math.min(last - 1, f | 0); return lerp(S[i][c], S[i + 1][c], f - i); };
  const zone = (z0, z1, xs, U, n) => { if (U < 1) { const a = (1 - U) * HP; return [xs * Math.pow(Math.max(0, Math.cos(a)), 2 / n), z0 - Math.pow(Math.sin(a), 2 / n)]; } const a = (U - 2) * HP; return [xs * Math.pow(Math.max(0, Math.cos(a)), 2 / n), Math.pow(Math.sin(a), 2 / n)]; };
  const baseXZ = (U) => { const zs = [S[0][0], S[last][0]], xb = (z) => rim(z)[0] - shelf; if (U >= 1 && U <= 2) { const z = sideZ(U - 1, 0); return [xb(z), z]; } const b = U < 1, a = (b ? 1 - U : U - 2) * HP, z0 = b ? zs[0] : zs[1], d = b ? g.rear[0] - zs[0] : g.front[0] - zs[1]; return [xb(z0) * Math.pow(Math.max(0, Math.cos(a)), 2 / ng), z0 + d * Math.pow(Math.sin(a), 2 / ng)]; };
  const roofXZ = (U, k) => { const zs = [S[0][1], S[last][1]], e = 0.05 * k, taper = (z) => xr + k * 0.045 - (g.taper ?? 0.04) * smoothstep(0.2, -1.4, z); if (U >= 1 && U <= 2) { const z = sideZ(U - 1, 1); return [taper(z), z]; } const b = U < 1, a = (b ? 1 - U : U - 2) * HP, z0 = b ? zs[0] : zs[1], d = b ? g.rear[1] - e - zs[0] : g.front[1] + e - zs[1]; return [taper(z0) * Math.pow(Math.max(0, Math.cos(a)), 2 / 3.2), z0 + d * Math.pow(Math.sin(a), 2 / 3.2)]; };
  const roofY = (x, z) => top(z) - cr * Math.pow(Math.abs(x) / xr, 2.3);
  const drop = (U) => lerp(g.dy ?? 0.055, U < 1 ? g.dr ?? 0.04 : g.df ?? 0.03, U < 1 ? smoothstep(0.1, 0.6, 1 - U) : smoothstep(0.1, 0.6, U - 2));
  const foot = (U) => { const [x, z] = baseXZ(U); return [x, deckY(x, z) - 0.012, z]; }, brow = (U) => { const [x, z] = roofXZ(U, 1), [xi, zi] = roofXZ(U, -1); return [x, roofY(xi, zi) - drop(U), z]; };
  const house = (U, v) => {
    if (v <= 1) { const a = foot(U), b = brow(U), k = 4 * v * (1 - v), f = U > 2 ? smoothstep(2.1, 2.6, U) : U < 1 ? smoothstep(0.9, 0.4, U) : 0, bx = (g.bulge ?? 0.022) * k * (1 - f), bz = (U > 2 ? g.bf ?? 0.035 : -(g.br ?? 0.03)) * k * f; return [lerp(a[0], b[0], v) + bx, lerp(a[1], b[1], v) + Math.abs(bz) * 0.7, lerp(a[2], b[2], v) + bz]; }
    const b = brow(U), [xi, zi] = roofXZ(U, -1), c = [xi, roofY(xi, zi), zi];
    if (v < 2) { const t = v - 1, a = house(U, 0.985), e = sub(b, a), l = Math.hypot(...e) || 1, m = Math.min(0.06, Math.abs(c[1] - b[1]) * 1.05), kx = [b[0] + (e[0] / l) * m, b[1] + (e[1] / l) * m, b[2] + (e[2] / l) * m]; return [0, 1, 2].map((i) => (1 - t) * (1 - t) * b[i] + 2 * t * (1 - t) * kx[i] + t * t * c[i]); }
    const w = v - 2, x = c[0] * (1 - w), z = lerp(c[2], clamp(c[2], S[0][1], S[last][1]), w); return [x, roofY(x, z), z];
  };
  const houseN = (U, v) => { const V = Math.min(v, 2.93), e = 0.012, u = sub(house(Math.min(3, U + e), V), house(Math.max(0, U - e), V)), w = sub(house(U, Math.min(2.95, V + e)), house(U, Math.max(0, V - e))), n = unit(cross(w, u)) || [0, 1, 0]; if (U < 1e-4 || U > 2.9999 || v > 2.995) { n[0] = 0; return unit(n) || [0, 1, 0]; } return n; };
  const houseAt = (U, v, s = 1, off = 0) => { const p = house(U, v), n = houseN(U, v); return [[(p[0] + n[0] * off) * s, p[1] + n[1] * off, p[2] + n[2] * off], [n[0] * s, n[1], n[2]]]; };
  return { hl, R, W, low, edge, crease, ring, Q0, Q1, fq, rq, sill, wallP, wallN, edgeQ, wall, rim, hump, deckY, deck, foot, brow, house, houseN, houseAt, roofY, top, zr, zf };
}

/** A teljes kocsi egy részletességben. lod: 0 közel, 1 közép, 2 távol. */
export function carBody(o, lod) {
  const F = surfaces(o), { hl, R, low, ring, Q0, Q1, sill, wallP, wallN, edgeQ, wall, rim, houseAt, deck, fq, rq } = F, M = new Mesh(), G = new Geo(), { r, ax } = o, near = lod === 0, far = lod === 2;
  const SIDES = [1, -1], mir = (p, s) => [[p[0][0] * s, p[0][1], p[0][2]], [p[1][0] * s, p[1][1], p[1][2]]];

  // ── oszlopok a körvonal mentén: [q, alsó él]; a kerékjáratnál a fal alja a kerék ívét követi ──
  const cols = [], push = (q, y) => cols.push([clamp(q, Q0, Q1), y]), skirt = (q) => low(ring(q)[1]);
  const span = (a, b, n) => { for (let i = 1; i < n; i++) push(lerp(a, b, i / n)); }, step = near ? 0.17 : 0.6, na = near ? 16 : 6;
  if (far) { for (const q of [Q0, rq(o.w * 0.2), rq(o.w * 0.4), 0, fq(o.w * 0.4), fq(o.w * 0.2), Q1]) push(q); for (const a of ax) for (const [e, y] of [[-1, 0], [-0.72, 0.69], [0, 1], [0.72, 0.69], [1, 0]]) push(a + e * (R - 0.03), y ? r + y * (R - 0.03) : 0); cols.sort((a, b) => a[0] - b[0]); }
  else {
    const a0 = ax[0] - R, a1 = ax[0] + R, b0 = ax[1] - R, b1 = ax[1] + R, arch = (a) => { push(a - R); push(a - R, r); for (let i = 1; i < na; i++) { const t = Math.PI * (1 - i / na); push(a + Math.cos(t) * R, r + Math.sin(t) * R); } push(a + R, r); push(a + R); };
    push(Q0); { const n = near ? 15 : 5; for (let i = 1; i < n; i++) push(lerp(Q0, a0, i / n)); } arch(ax[0]); const E = near ? [0.03, 0.065, 0.105, 0.155, 0.22] : [0.1]; for (const e of E) push(a1 + e); span(a1 + E[E.length - 1], b0 - E[E.length - 1], Math.max(2, Math.round((b0 - a1 - 0.4) / step))); for (const e of [...E].reverse()) push(b0 - e); arch(ax[1]); { const n = near ? 18 : 6; for (let i = 1; i < n; i++) push(lerp(b1, Q1, i / n)); } push(Q1);
  }
  for (const c of cols) c[1] = Math.max(c[1] ?? 0, skirt(c[0]));
  const nc = cols.length - 1, bands = [[(q) => skirt(q), () => sill, near ? 3 : 1, o.clad ? PLAST : o.skirt || PAINT], [() => sill, (q) => F.crease(ring(q)[1]), near ? 8 : far ? 1 : 3, PAINT], [(q) => F.crease(ring(q)[1]), (q) => edgeQ(q), near ? 4 : 1, PAINT]];
  for (const [b0, b1, ny, mat] of bands) for (const s of SIDES) M.grid(nc, ny, (i, j) => { const [q, y0] = cols[i], l = b0(q), h = b1(q), y = lerp(Math.max(l, y0), Math.max(h, y0), j / ny), p = wallP(q, y); return mir([p, wallN(q, clamp(y, l, h), l, h)], s); }, mat, s > 0);

  // ── fedél ──
  const nk = near ? 18 : far ? 4 : 8, S = o.gh.side, inside = (x, z) => z > S[0][0] - 0.02 && z < S[S.length - 1][0] + 0.02 && Math.abs(x) < rim(z)[0] - 0.12;
  const LR = cols.filter((c, i) => !i || c[0] - cols[i - 1][0] > 1e-5).map((c) => c[0]), LX = (i, j) => { const q = LR[i], e = wallP(q, edgeQ(q)), t = (j / nk) * 2 - 1; return [Math.sign(t) * e[0] * Math.pow(Math.sin(Math.abs(t) * HP), 2 / 2.4), e[2]]; };
  const DK = o.deckMat || PAINT; M.grid(LR.length - 1, nk, (i, j) => { const [x, z] = LX(i, j); const e = wallP(LR[i], edgeQ(LR[i])); const d = deck(x, z); d[0][1] = F.hump(x, z, e[0], e[1]); if (j === 0 || j === nk) { const n = wallN(LR[i], e[1], -9, e[1]); d[1] = unit([Math.sign(x) * (n[0] + 0.3 * Math.abs(d[1][0])), n[1] + d[1][1] * 0.6, n[2] + d[1][2]]) || d[1]; } if (Math.abs(x) < 1e-5) d[1][0] = 0; return d; }, (i, j) => { const a = LX(i, j), b = LX(i + 1, j + 1); return inside(a[0], a[1]) && inside(b[0], b[1]) ? null : DK; });

  // ── üvegház ──
  const g = o.gh, dloT = curve(g.dlo || [[-9, 0.9], [9, 0.9]]), vb = g.vb ?? 0.045, aw = g.aw ?? 0.15, ar = g.ar ?? 0.26;
  const U = [], add = (u, z) => U.push([u, z]); // [U, a következő cella övezete]
  { const A = near ? [1, 0.78, 0.6, 0.45, 0.34] : far ? [1] : [1, 0.6]; for (const a of A) add(1 - a, 'R'); add(1 - ar - 0.03, 'F'); add(1 - ar, 'P'); if (near) { add(1 - ar * 0.55, 'P'); add(1 - ar * 0.25, 'P'); add(1 - ar * 0.08, 'P'); }
    const last = S.length - 1; for (let i = 0; i < last; i++) { const n = near ? Math.max(1, Math.round((S[i + 1][0] - S[i][0]) / 0.22)) : 1; for (let k = 0; k < n; k++) add(1 + (i + k / n) / last, S[i][2]); }
    add(2, 'P'); if (near) { add(2 + aw * 0.08, 'P'); add(2 + aw * 0.25, 'P'); add(2 + aw * 0.55, 'P'); } add(2 + aw, 'F'); add(2 + aw + 0.03, 'W'); for (const a of near ? [0.34, 0.45, 0.6, 0.78] : far ? [] : [0.6]) if (a > aw + 0.05) add(2 + a, 'W'); add(3, ''); }
  const baseZ = (u) => { const last = S.length - 1, f = clamp(u - 1, 0, 1) * last, i = Math.min(last - 1, f | 0); return lerp(S[i][0], S[i + 1][0], f - i); };
  const vt = (u) => (u > 2 ? lerp(dloT(baseZ(2)), g.vf ?? 0.95, smoothstep(2, 2 + aw, u)) : u < 1 ? lerp(dloT(baseZ(1)), g.vr ?? 0.92, smoothstep(1, 1 - ar, u)) : dloT(baseZ(u)));
  const v0 = (u) => (u > 2 ? lerp(vb, g.v0f ?? 0.03, smoothstep(2, 2 + aw, u)) : u < 1 ? lerp(vb, g.v0r ?? 0.05, smoothstep(1, 1 - ar, u)) : vb);
  const nw = near ? 6 : far ? 1 : 2, nb = near ? 4 : far ? 1 : 2, nt = near ? 5 : far ? 1 : 2, rows = 2 + nw + nb + nt; // sorok: díszléc, üveg, keret, tetőél, tető
  const V = (u, j) => (j === 0 ? 0 : j <= nw + 1 ? lerp(v0(u), vt(u), (j - 1) / nw) : j === nw + 2 ? 1 : j <= nw + 2 + nb ? 1 + (j - nw - 2) / nb : 2 + (j - nw - 2 - nb) / nt);
  const ROOF = o.roofMat || PAINT, PIL = o.pillarMat || PAINT, TRIM = o.trim || BLACK, FR = o.frame || PAINT;
  const zoneMat = (i, j) => { const z = U[i][1]; if (j > nw + 1) return j > nw + 1 && ROOF; const mid = j > 0 && j <= nw; if (z === 'R' || z === 'W') return mid ? GLASS : j === 0 ? RUBBER : PIANO; if (z === 'F') return PIANO; if (z === 'G') return mid ? GLASS : j === 0 ? TRIM : FR; if (z === 'B') return mid ? PIANO : j === 0 ? TRIM : FR; if (z === 'D') return mid ? PIANO : FR; return PIL; };
  for (const s of SIDES) M.grid(U.length - 1, rows, (i, j) => houseAt(U[i][0], V(U[i][0], j), s), zoneMat, s > 0);

  // ── rátétek: a falra simuló folt (q0..q1, lo..hi) és vonal ──
  const lift = near ? 1 : lod === 1 ? 5 : 13;
  const patch = (q0, q1, lo, hi, k, off = 0.005, nq = 8, ny = 2, sides = SIDES) => { if (!near) { nq = Math.max(1, Math.ceil(nq / (far ? 2 : 2.5))); ny = 1; } for (const s of sides) M.grid(nq, ny, (i, j) => { const t = i / nq, q = lerp(q0, q1, t); return wall(q, lerp(val(lo, t), val(hi, t), j / ny), s, val(off, j / ny) * lift); }, val(k, s), (s > 0) === (q1 > q0)); };
  const across = (x0, x1, y0, y1, k, off = 0.005, n = 7, ny = 3, back = false) => { if (!near) { n = Math.min(n, far ? 3 : 5); ny = 1; } const Q = back ? rq : fq; for (const s of SIDES) M.grid(n, ny, (i, j) => { const y = lerp(val(y0, i / n), val(y1, i / n), j / ny), v = j / ny; return wall(Q(lerp(val(x0, v), val(x1, v), i / n)), y, s, off * lift); }, val(k, s), back ? s > 0 : s < 0); }; // x0..x1: távolság a középvonaltól
  const line = (P, w = 0.0085, k = GAP, off = 0.0032, sides = SIDES, at = wall) => { const n = P.length - 1; for (const s of sides) M.grid(n, 1, (i, j) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, e = (j - 0.5) * w; return at(P[i][0] - (d[1] / l) * e, P[i][1] + (d[0] / l) * e, s, off); }, k, s > 0); };
  const spline = (P, n) => { const X = curve(P.map((p, i) => [i, p[0]])), Y = curve(P.map((p, i) => [i, p[1]])), L = P.length - 1; return Array.from({ length: n + 1 }, (_, i) => [X((i / n) * L), Y((i / n) * L)]); };
  const disc = (q, y, rr, k, off, sides = SIDES, n = 20) => { for (const s of sides) M.grid(n, 1, (i, j) => { const a = (i / n) * Math.PI * 2, e = j ? rr : 0.0004; return wall(q + Math.cos(a) * e, y + Math.sin(a) * e, s, off); }, val(k, s), s < 0); };
  const IND = (s) => (s > 0 ? INDL : INDR);

  // ── kerékjáratok ──
  if (!far) for (const s of SIDES) for (const a of ax) {
    const n = near ? 22 : 8, xi = o.w / 2 - (o.tw ?? 0.225) - 0.1, P = (i, rr) => { const t = lerp(-0.42, Math.PI + 0.42, i / n), c = Math.cos(t), d = Math.sin(t); return d < 0 ? [a + Math.sign(c) * rr, Math.max(skirt(a + Math.sign(c) * rr), r + d * rr)] : [a + c * rr, r + d * rr]; };
    M.grid(n, 1, (i, j) => { const [q, y] = P(i, R), p = wall(q, y, s, 0.0005), t = lerp(-0.42, Math.PI + 0.42, i / n); if (j) p[0][0] = s * xi; p[1] = [0, -Math.sin(t), -Math.cos(t)]; return p; }, CELL, s > 0);
    M.grid(n, 1, (i, j) => { const [q, y] = P(i, j ? R : 0.001); return [[s * xi, y, q], [s, 0, 0]]; }, CELL, s < 0);
    const lw = o.clad ? 0.055 : 0.014, m = o.clad ? PLAST : PAINT; if (near) M.grid(n, 2, (i, j) => { const [q, y] = P(i, R - 0.002 + (j * lw) / 2); return wall(q, y, s, (o.clad ? 0.012 : 0.004) * (j === 1 ? 1 : j ? 0.15 : 0.9)); }, m, s < 0); else if (o.clad) M.grid(n, 1, (i, j) => { const [q, y] = P(i, R + j * lw); return wall(q, y, s, 0.014); }, m, s < 0);
  }
  // alváz
  { const x = o.w / 2 - 0.17, y = low(0), e = o.w / 2 - 0.5, B = (z0, z1, w, h) => G.box(-w, h - 0.012, z0, w, h + 0.05, z1, DARK); B(ax[0] - R + 0.1, ax[1] + R - 0.1, x, y); B(-hl + 0.3, ax[0] - R + 0.1, e, low(-hl + 0.3) + 0.012); B(ax[1] + R - 0.1, hl - 0.3, e, low(hl - 0.3) + 0.012); }

  detail({ o, F, M, G, lod, near, far, patch, across, line, spline, disc, IND, SIDES });
  if (o.extra) o.extra(G, lod, F, { patch, across, line });
  if (far) for (const s of SIDES) for (const z of ax) wheel(G, s * (o.w / 2 - 0.02), r, z, r, o.tw ?? 0.22, s, 8, lod);
  M.geo(G); return M.build();
}

/** Lámpák, rácsok, fúgák, tükrök, rendszám. */
function detail({ o, F, M, G, lod, near, far, patch, across, line, spline, disc, IND, SIDES }) {
  const { wall, houseAt, fq, rq, low, ring, hl, Q0, Q1, R, crease, edgeQ, deck, rim } = F, { r, ax } = o, h = o.head, t = o.rear, HQ0 = h.z, HQ1 = fq(h.x), hlo = curve(h.lo), hhi = curve(h.hi), TQ0 = t.z, TQ1 = rq(t.x), tlo = curve(t.lo), thi = curve(t.hi);
  // részsáv a lámpán belül: a..b hosszban, u..v magasságban (0..1)
  const lampBand = (q0, q1, lo, hi) => (a, b, u, v, k, off, n = 8, ny = 1) => { const L = (x) => (e) => { const e2 = lerp(a, b, e), w = val(x, e); return lerp(lo(e2), hi(e2), w); }; patch(lerp(q0, q1, a), lerp(q0, q1, b), L(u), L(v), k, off, n, ny); };
  const H = lampBand(HQ0, HQ1, hlo, hhi), T = lampBand(TQ0, TQ1, tlo, thi);
  if (far) { H(0, 1, 0, 1, FARL, 0.004); T(0, 1, 0, 1, TAIL, 0.004); }
  else if (!near) { H(0, 1, 0, 1, LENS, 0.004, 9); H(0.4, 0.9, 0.3, 0.7, EYE2, 0.008, 6); if (h.drl) for (const [a, b, u, v] of h.drl) H(a, b, u, v, DRL, 0.009, 9); T(0, 1, 0, 1, TAIL, 0.004, 9); H(0.05, 0.3, 0.55, 0.95, (s) => (s > 0 ? IL : IR), 0.009, 3); T(0.1, 0.45, 0.4, 0.62, (s) => (s > 0 ? RL : RR), 0.009, 3); }
  else {
    // első lámpa: fekete ház, benne tükör és vetítők, körben nappali fény
    H(0, 1, 0, 1, LENS, 0.004, 18, 4); H(0.1, 0.98, 0.14, 0.86, K(0x14171b, 0, 0.12, 0.6), 0.0055, 14, 2);
    for (const a of h.eyes || [0.55, 0.82]) { const y = lerp(hlo(a), hhi(a), h.ey ?? 0.5), q = lerp(HQ0, HQ1, a), rr = Math.min(h.er ?? 0.05, (hhi(a) - hlo(a)) * 0.4); disc(q, y, rr * 1.22, REFLECTOR, 0.0075); disc(q, y, rr, EYE, 0.0095); disc(q, y, rr * 0.4, EYE2, 0.0115, SIDES, 14); }
    for (const [a, b, u, v] of h.drl || []) H(a, b, u, v, DRL, 0.0085, 14); if (h.ind !== false) H(...(h.ind || [0.03, 0.3, 0.62, 0.9]), (s) => (s > 0 ? IL : IR), 0.0078, 6);
    // hátsó lámpa: mélyvörös búra, világítócsík, index, tolatófény
    T(0, 1, 0, 1, K(0x5e0708, 0, 0.07, 0.05, 2), 0.004, 18, 4); for (const [a, b, u, v, k] of t.parts) T(a, b, u, v, k === 'i' ? (s) => (s > 0 ? RL : RR) : k === 'w' ? REVERSE : k === 'b' ? PIANO : RED2, 0.008, 18, 2);
  }
  if (t.bar) across(0, t.x + 0.01, t.bar[0], t.bar[1], near ? TAIL : TAIL, 0.0045, 8, 1, true);

  // ── orr ──
  const gr = o.grille, gw = (v) => lerp(gr.w[0], gr.w[1], v);
  if (gr) {
    if (far) across(0, gw, gr.y[0], gr.y[1], CELL, 0.004); else {
      if (gr.frame) across(0, (v) => gw(v) + gr.fw, gr.y[0] - gr.fw * 0.8, gr.y[1] + gr.fw * 0.8, gr.frame, 0.005, 10, 3);
      across(0, gw, gr.y[0], gr.y[1], CELL, near ? 0.0068 : 0.0095, 10, 3);
      if (near) { const n = gr.n ?? 4, yy = (i) => lerp(gr.y[0], gr.y[1], (i + 0.5) / n), dy = ((gr.y[1] - gr.y[0]) / n) * (gr.d ?? 0.2); if (gr.k !== 'v') for (let i = 0; i < n; i++) { const e = (yy(i) - gr.y[0]) / (gr.y[1] - gr.y[0]); across(0, () => gw(e) - 0.012, yy(i) - dy, yy(i) + dy, gr.mat || SLAT, 0.014, 10, 1); }
        if (gr.k !== 'h') for (let i = 0, m = gr.m ?? 9; i < m; i++) { const x = (i + 0.5) / m; across((v) => gw(v) * x - 0.0045, (v) => gw(v) * x + 0.0045, gr.y[0] + 0.004, gr.y[1] - 0.004, gr.mat || SLAT, 0.0125, 1, 2); } }
    }
  }
  if (!far) {
    const it = o.intake; if (it) { across(0, (v) => lerp(it.w[0], it.w[1], v), it.y[0], it.y[1], CELL, 0.005, 10, 2); if (near) for (let i = 0, n = it.n ?? 3; i < n; i++) { const y = lerp(it.y[0], it.y[1], (i + 0.5) / n); across(0, it.w[0] - 0.02, y - 0.006, y + 0.006, SLAT, 0.012, 10, 1); } }
    if (near && o.vent) for (const [x0, x1, y0, y1, y2, y3, k] of [o.vent]) { const f = (a, b) => (e) => lerp(a, b, e); patch(fq(x1), fq(x0), f(y0, y1), f(y2, y3), CELL, 0.007, 16, 3); if (k) { disc(fq((x0 + x1) / 2), (y0 + y1 + y2 + y3) / 4, 0.036, REFLECTOR, 0.009); disc(fq((x0 + x1) / 2), (y0 + y1 + y2 + y3) / 4, 0.029, EYE2, 0.011); } else if (o.vent[7] !== 0) patch(fq(x1 - 0.02), fq(x0 + 0.02), f(y0 + 0.012, y1 + 0.012), f(y0 + 0.022, y1 + 0.022), o.clad ? SILVER : PIANO, 0.012, 8, 1); }
    // alsó lökhárítóélek: elöl légterelő, hátul diffúzor
    const lf = low(hl), lr = low(-hl); patch(ax[1] + R + 0.06, Q1, (e) => low(ring(lerp(ax[1] + R + 0.06, Q1, e))[1]) - 0.004, (e) => lerp(low(ax[1] + R), lf, e) + (o.lip ?? 0.035), o.clad ? PLAST : PIANO, 0.009, 14, 1); if (o.skid) across(0, 0.36, lf + 0.015, lf + 0.06, SILVER, 0.014, 6, 1);
    patch(ax[0] - R - 0.06, Q0, (e) => low(ring(lerp(ax[0] - R - 0.06, Q0, e))[1]) - 0.004, (e) => lerp(low(ax[0] - R) + 0.05, lr + (o.dif ?? 0.13), smoothstep(0, 0.7, e)), PLAST, 0.006, 16, 3); if (!o.clad) patch(ax[0] + R + 0.05, ax[1] - R - 0.05, (e) => low(lerp(ax[0] + R, ax[1] - R, e)) - 0.004, (e) => low(lerp(ax[0] + R, ax[1] - R, e)) + 0.045, PLAST, 0.007, 14, 1); if (o.skid) across(0, 0.4, lr + 0.02, lr + 0.065, SILVER, 0.012, 6, 1, true);
  }
  if (near) {
    // rendszámok
    const plate = (y, back) => { const p = wall(back ? Q0 : Q1, y, 1, 0.014)[0], d = back ? -1 : 1, z = p[2] + (back ? 0.012 : -0.012); G.box(-0.267, y - 0.06, z - 0.012, 0.267, y + 0.06, z + 0.012, BLACK); const a = z + d * 0.0125; G.box(-0.26, y - 0.055, a - 0.002, 0.26, y + 0.055, a + 0.002, PLATE); const zz = a + d * 0.0045; G.face(d > 0 ? -0.255 : 0.222, y - 0.05, d > 0 ? -0.222 : 0.255, y + 0.05, zz, d, EU); [...(o.num || 'ABF 274')].forEach((ch, i) => { const x = (-0.183 + i * 0.066) * d, w = 0.0175, hh = 0.034, e = 0.0085, B = (a, b, c, f) => { const X = [x + a * d, x + c * d]; G.face(Math.min(...X), y + b, Math.max(...X), y + f, zz, d, INK); }; for (const g of SEG[ch] || '') { if (g === 'a') B(-w, hh - e, w, hh); if (g === 'g') B(-w, -e / 2, w, e / 2); if (g === 'd') B(-w, -hh, w, -hh + e); if (g === 'f') B(-w, 0, -w + e, hh); if (g === 'e') B(-w, -hh, -w + e, 0); if (g === 'b') B(w - e, 0, w, hh); if (g === 'c') B(w - e, -hh, w, 0); } }); };
    if (t.niche) across(0, 0.31, o.plateR - 0.085, o.plateR + 0.085, o.clad || t.dark ? PIANO : CELL, 0.0042, 6, 1, true); plate(o.plateF, false); plate(o.plateR, true);
    if (o.strip) across(0, o.strip[0], o.strip[1] - 0.009, o.strip[1] + 0.009, o.strip[2] || CHROME, 0.012, 8, 1, true);
    // semleges, kerek embléma elöl-hátul
    for (const [y, b] of [[o.badgeF, false], [o.badgeR, true]]) if (y) { const q = b ? Q0 : Q1, e = b || y > gr.y[1] ? 0.006 : 0.016; disc(q, y, 0.044, CHROME, e, SIDES, 24); disc(q, y, 0.035, PIANO, e + 0.002, SIDES, 24); disc(q, y, 0.016, CHROME, e + 0.004, SIDES, 16); }
    // kipufogó, prizmák, ködlámpa hátul
    for (const x of o.pipes || []) { const y = low(-hl) + 0.055, z = wall(rq(Math.abs(x)), y, 1, 0)[0][2], a = o.pipe ?? 0.036; for (const s of SIDES) if (s === 1 || !o.onePipe) { G.tube(s * x, y, z - 0.03, z + 0.09, a, CHROME, 18, a * 0.8); G.tube(s * x, y, z - 0.0315, z - 0.029, a * 0.82, CELL, 18, a * 0.62); } }
    const ry = low(-hl) + (o.dif ?? 0.13) + 0.035; across(0.55, 0.74, ry, ry + 0.028, REFL, 0.007, 4, 1, true);
    // ── fúgák: ajtók, küszöb, sárvédő, csomagtér, lökhárító ──
    const yb = (z) => edgeQ(z) + 0.002, d = o.doors, yd = F.sill - 0.055, tilt = o.tilt ?? 0.03;
    d.forEach((z, i) => { const lastD = i === d.length - 1 && i > 0, y0 = yd + 0.03; if (lastD && z < ax[0] + R + 0.2) { const c = []; for (let k = 0; k <= 9; k++) { const a = lerp(0.12, 1.02, k / 9), rr = R + 0.075; c.push([ax[0] + Math.cos(a) * rr, r + Math.sin(a) * rr]); } const e = c.filter((p) => p[0] > z + 0.005); line([[e[0][0] + 0.004, yd], ...e, [z, Math.min(yb(z) - 0.1, e[e.length - 1][1] + 0.12)], [z - 0.01, yb(z)]]); } else line(spline([[z + (i ? 0.012 : 0.0), y0 - 0.03], [z + (i ? 0.0 : 0.02), 0.5], [z, 0.7], [z - tilt * (i ? 0.4 : 1), yb(z - tilt)]], 8)); });
    line([[d.length > 1 && o.wrap !== false ? ax[0] + R + 0.075 : d[d.length - 1], yd], [lerp(d[0], d[d.length - 1], 0.5), yd], [d[0], yd]].reverse());
    for (const z of o.handles) { // kilincs: domború fogantyú, mögötte árnyékos bemélyedés
      const y = crease(z) - (o.hy ?? 0.035), n = 8; for (const s of SIDES) { M.grid(n, 3, (i, j) => { const a = i / n, e = Math.sin(a * Math.PI) ** 0.35; return wall(z - 0.115 + a * 0.23, y - 0.005 + (j / 3 - 0.5) * 0.058 * e, s, 0.0022); }, CELL, s > 0); M.grid(n, 4, (i, j) => { const a = i / n, b = j / 4, e = Math.sin(clamp(a, 0.02, 0.98) * Math.PI) ** 0.3; return wall(z - 0.108 + a * 0.216, y + 0.004 + (b - 0.5) * 0.026 * (0.6 + 0.4 * e), s, 0.004 + 0.026 * e * Math.sin(clamp(b, 0.03, 0.97) * Math.PI) ** 0.5); }, o.handleMat || PAINT, s > 0); }
    }
    if (o.fuel) { const y = F.crease(o.fuel) - 0.075, c = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, e = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.55); c.push([o.fuel + e(Math.cos(a)) * 0.078, y + e(Math.sin(a)) * 0.075]); } line(c, 0.005, GAP, 0.002, [-1]); }
    // géptető: elöl a lámpák fölött, oldalt a sárvédő élén
    const hf = o.hoodF ?? hl - 0.2, hx = (z) => Math.min(rim(z)[0] * 0.9, lerp(o.hoodW ?? 0.72, (o.hoodW ?? 0.72) - 0.05, (z - 1) / (hl - 1))), D = (x, z, s, off) => deck(x * s, z, off), hood = []; for (let i = 0; i <= 10; i++) { const z = lerp(o.gh.side[o.gh.side.length - 1][0] + 0.14, hf - 0.16, i / 10); hood.push([hx(z), z]); } const x1 = hood[10][0]; for (let i = 1; i <= 10; i++) { const a = (i / 10) * HP; hood.push([x1 * Math.pow(Math.cos(a), 0.45), hf - 0.16 + 0.16 * Math.sin(a)]); }
    line(hood, 0.008, GAP, 0.006, [1], D); line([...hood].reverse(), 0.008, GAP, 0.006, [-1], D);
    // csomagtér: függőleges fúgák a lámpák belső élénél, alul a lökhárító vonala
    { const x = o.lidX ?? t.x + 0.04, y0 = o.lidY ?? 0.6, n = 8, bottom = []; for (let i = 0; i <= n; i++) bottom.push([rq((x + 0.03) * (i / n)), y0]); line(bottom); line(spline([[rq(x + 0.03), y0], [rq(x + 0.045), lerp(y0, tlo(1), 0.6)], [rq(x), Math.max(tlo(1), y0 + 0.02)]], 5)); if (o.lidUp) line([[rq(o.lidUp), thi(1)], [rq(o.lidUp), edgeQ(rq(o.lidUp))]]); }
    // lökhárítók illesztése a kerékjárattól a lámpáig
    { const a = ax[1] + R + 0.012, y = o.bumpF ?? hlo(0) - 0.02; line(spline([[a - 0.03, r + 0.2], [a + 0.06, r + 0.24], [lerp(a, HQ0, 0.7), y - 0.015], [HQ0 + 0.02, hlo(0.02)]], 6)); const b = ax[0] - R - 0.012, yr = o.bumpR ?? tlo(0) - 0.02; line(spline([[b + 0.03, r + 0.21], [b - 0.05, r + 0.25], [lerp(b, TQ0, 0.75), yr - 0.01], [TQ0 - 0.02, tlo(0.02)]], 6)); }
    // ablaktörlők, tetőárok, antenna
    for (const s of SIDES) if (o.ditch !== false) M.grid(18, 1, (i, j) => houseAt(lerp(1.04, 1.97, i / 18), 2.0 + 0.012 + j * 0.02, s, 0.0015), RUBBER, s > 0);
    for (const [x0, x1] of [[0.5, -0.08], [-0.14, -0.6]]) for (let i = 0; i < 5; i++) { const P = (e) => { const x = lerp(x0, x1, e), w = houseAt(3 - 0.62 * Math.pow(Math.abs(x) / 0.8, 1.15), 0.06 + e * 0.05, Math.sign(x) || 1, 0.012)[0]; return w; }, a = P(i / 5), b = P((i + 1) / 5); G.q([a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1] + 0.016, b[2] - 0.01], [a[0], a[1] + 0.016, a[2] - 0.01], BLACK); }
    if (o.fin !== false) { const z = o.gh.rear[1] + 0.2, y = F.roofY(0, z) - 0.006, n = 6; for (const s of SIDES) M.grid(n, 3, (i, j) => { const a = i / n, b = j / 3, w = 0.024 * Math.sin(Math.min(1, a * 1.15 + 0.08) * Math.PI) ** 0.6 * (1 - b) ** 0.7; const zz = z - 0.09 + a * 0.19; return [[s * w, y + b * 0.062 * Math.pow(1 - a, 0.6), zz - b * 0.02], unit([s, 0.35, 0.3])]; }, o.finMat || PAINT, s > 0); }
  }
  // harmadik féklámpa a hátsó ablak fölött
  if (!far) { const v = (o.gh.vr ?? 0.92) + 0.012; for (const s of SIDES) M.grid(3, 1, (i, j) => houseAt(0.14 * (i / 3), v - 0.05 + j * 0.03, s, 0.004), STOP, s > 0); }
  // ── tükrök: lekerekített ház karral, tükörlap, irányjelző ──
  if (far) return;
  const mz = o.mirror.z, my = edgeQ(mz) + (o.mirror.y ?? 0.095), mx = rim(mz)[0] + (o.mirror.x ?? 0.085), [ra, rb, rc] = o.mirror.r || [0.115, 0.078, 0.085], ex = 0.55, sp = (v, n) => Math.sign(v) * Math.pow(Math.abs(v), n), nu = near ? 10 : 4, nv = near ? 18 : 8;
  for (const s of SIDES) {
    const P = (a, b) => { const c = sp(Math.cos(a), ex), x = ra * c * sp(Math.cos(b), ex), z = rc * c * sp(Math.sin(b), 0.9); return [s * (mx + x), my + rb * sp(Math.sin(a), ex) + 0.012 * (x / ra), mz + Math.max(-0.028, z) - 0.16 * (x + ra)]; };
    M.grid(nu, nv, (i, j) => { const a = lerp(-HP, HP, i / nu), b = (j / nv) * Math.PI * 2, p = P(a, b), n = unit([s * Math.cos(a) * sp(Math.cos(b), 0.8), Math.sin(a), Math.cos(a) * Math.sin(b)]); return [p, n || [0, Math.sign(a), 0]]; }, (i) => (near && i < nu * 0.32 ? BLACK : o.mirror.mat || PAINT), s < 0);
    const x0 = mx - ra * 0.86, x1 = mx + ra * 0.9, zb = (x) => mz - 0.03 - 0.16 * (x - mx + ra), q = (x, y) => [s * x, my + y, zb(x)]; if (s > 0) G.q(q(x1, -rb * 0.78), q(x0, -rb * 0.78), q(x0, rb * 0.8), q(x1, rb * 0.86), MIRROR); else G.q(q(x0, -rb * 0.78), q(x1, -rb * 0.78), q(x1, rb * 0.86), q(x0, rb * 0.8), MIRROR);
    G.box(s * (rim(mz)[0] - 0.055), my - rb - 0.01, mz - 0.03, s * (mx - ra * 0.2), my - rb * 0.62, mz + 0.035, BLACK);
    if (near) M.grid(5, 1, (i, j) => { const b = lerp(0.35, 1.35, i / 5), a = -0.08 + j * 0.16, p = P(a, b); return [[p[0] + s * 0.004 * Math.cos(b), p[1], p[2] + 0.004 * Math.sin(b)], unit([s * Math.cos(b), 0, Math.sin(b)])]; }, IND(s), s < 0);
  }
}
