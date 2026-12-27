// Kereszteződések és egymásba érő utak felülete. Minden pont pontosan egy felületé: előbb az utcák úttestje, aztán a csomópont aszfaltja, végül a járda.
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { path, disc, union, minus, common, grow, fillet, clean, areaOf, inside, shapes, emitTop, rim, wallQuad } from './terulet.js';
import { walkOn } from '../config.js';
import { clamp } from '../core/utils.js';
import { stations } from './roadmesh.js';

const WHITE = [1, 1, 1], CURB = rgb(0xc9c6bf), SKIRT = rgb(0x8d8268), DECK = rgb(0xaeb0ae), BAND = 0.22, LEVEL = 1.3, CLEAR = 3.4; // LEVEL: egy szintben futó utak; CLEAR: ennél kisebb szintkülönbségnél a járda nem lóghat a másik út fölé
/** Az él teljes félszélessége balra és jobbra a (dir) menetirány szerint, járdával. */
const wideL = (e, dir = 1) => e.spec.half + walkOn(e.spec, -dir), wideR = (e, dir = 1) => e.spec.half + walkOn(e.spec, dir), wideM = (e) => Math.max(wideL(e), wideR(e));
const TUCK = 0.05, SINK = 0.022, SINK2 = 0.01; // az alárendelt felület széle ennyivel a másik alá nyúlik, és ennyivel mélyebb: se rés, se villódzás
export const WALK_H = 0.16;
const asphaltUv = (x, z) => [x / 12, z / 12], walkUv = (x, z) => [x / 4, z / 4];

/** Az él sávja s0 és s1 között, a (dir) menetirányhoz képest lat a és b között, darabonként. */
export function ribbon(net, e, dir, s0, s1, a, b, ox, oz, fine = true) {
  if (!fine) { // a kirajzolt darabok egész négyszögeivel számol, hogy a két szél pontosan összeérjen
    const st = marks(e), n = st.length - 1, end = 0.06; let u = dir === 1 ? s0 : e.len - s1, v = dir === 1 ? s1 : e.len - s0, i = 0, j = n; while (i < n - 1 && st[i + 1] <= u + 0.001) i++; while (j > 1 && st[j - 1] >= v - 0.001) j--; if (u > st[0] + end) u = Math.min(u, st[i]); if (v < st[n] - end) v = Math.max(v, st[j]);
    const S = [u]; for (let k = 0; k <= n; k++) if (st[k] > u + 0.05 && st[k] < v - 0.05) S.push(st[k]); S.push(v); return strip(net, e, dir, dir === 1 ? S : S.reverse().map((q) => e.len - q), a, b, ox, oz);
  }
  const S = [s0], k0 = Math.floor(s0 / e.ds) + 1; for (let k = k0; k * e.ds < s1 - 0.05; k++) { if (k * e.ds - S[S.length - 1] > 0.05) S.push(k * e.ds); } S.push(s1); const T = [s0]; for (let i = 1; i < S.length; i++) { if (S[i] - S[i - 1] > 3) T.push((S[i] + S[i - 1]) / 2); T.push(S[i]); } // ívben a szakasz közepe is pont
  return strip(net, e, dir, T, a, b, ox, oz);
}
/** Az él látható sávjának osztáspontjai: pontosan ott, ahol a kirajzolt darabok is végződnek. */
function marks(e) { return e._st || (e._st = stations(e).map((q) => q[0])); }
function strip(net, e, dir, S, a, b, ox, oz) {
  const out = [];
  const A = [], B = [], at = (s) => { const p = net.pose(e, dir, s, 0), w = (l) => [p.x - p.tz * l, p.z + p.tx * l]; return [w(a), w(b)]; };
  const put = (s) => { const q = at(s); A.push(q[0]); B.push(q[1]); };
  for (const q of S) put(q);
  let ok = true; for (let i = 1; i < A.length && ok; i++) { const tx = A[i][0] - A[i - 1][0] + B[i][0] - B[i - 1][0], tz = A[i][1] - A[i - 1][1] + B[i][1] - B[i - 1][1]; ok = (A[i][0] - A[i - 1][0]) * tx + (A[i][1] - A[i - 1][1]) * tz > 0 && (B[i][0] - B[i - 1][0]) * tx + (B[i][1] - B[i - 1][1]) * tz > 0; }
  if (ok) out.push(path(A.concat(B.reverse()), ox, oz)); else for (let i = 1; i < A.length; i++) out.push(path([A[i - 1], B[i - 1], B[i], A[i]], ox, oz)); // éles ívben a belső szél visszafordul: darabonként
  return out;
}
/** A környék más útszakaszai a megadott dobozban, azonos szinten: skip(e) kizárja az élt; f(e, i, s0, s1). */
function around(net, x0, z0, x1, z1, y, skip, f, lev = LEVEL) {
  net.hash.query(x0, z0, x1, z1, ({ e, i }) => {
    if (skip(e) || e.tunnel && (e.flag[i] === 2 || e.flag[i + 1] === 2)) return; const m = wideM(e); if (Math.min(e.X[i], e.X[i + 1]) - m > x1 || Math.max(e.X[i], e.X[i + 1]) + m < x0 || Math.min(e.Z[i], e.Z[i + 1]) - m > z1 || Math.max(e.Z[i], e.Z[i + 1]) + m < z0) return;
    if (Math.abs((e.Y[i] + e.Y[i + 1]) / 2 - y((e.X[i] + e.X[i + 1]) / 2, (e.Z[i] + e.Z[i + 1]) / 2)) < lev) f(e, i, i * e.ds, (i + 1) * e.ds);
  });
}
/** Egy élszakasz felosztása: az él saját, látható sávja és a két végén a csomóponthoz tartozó rész. */
function split(e, s0, s1, f) { const a = e.ta, b = e.len - e.tb; if (s0 < a) f(s0, Math.min(s1, a), e.a); if (s1 > a && s0 < b) f(Math.max(s0, a), Math.min(s1, b), null); if (s1 > b) f(Math.max(s0, b), s1, e.b); }

/** Egyenesen továbbmenő út két karja közt: az úttest a két torkolatot köti össze (a két szélesség közt egyenletes átmenet). Más csomópontnál null. */
const mouthOf = (net, a, w, v = w) => { const p = net.pose(a.e, a.dir, a.trim, 0); return [[p.x + p.tz * w, p.z - p.tx * w], [p.x - p.tz * v, p.z + p.tx * v]]; }; // a kar torkolatának bal és jobb széle
function through(net, n) {
  if (n._egy !== undefined) return n._egy; n._egy = null; if (n.arms.length !== 2 || n.rnd) return null; const [a, b] = n.arms, p = net.pose(a.e, a.dir, a.trim, 0), q = net.pose(b.e, b.dir, b.trim, 0), px = p.tx, pz = p.tz;
  if (Math.acos(clamp(px * q.tx + pz * q.tz, -1, 1)) > 2.75) n._egy = [...mouthOf(net, a, a.e.spec.half), ...mouthOf(net, b, b.e.spec.half)]; return n._egy;
}
/** Egy út csomóponthoz tartozó végének úttestje. */
const nodeCar = (net, o, n, a, b, h, ox, oz) => { const T = through(net, n); return T ? [path(T, ox, oz)] : ribbon(net, o, 1, a, b, -h, h, ox, oz); };

// ───────── utcák egymásba érő darabjai ─────────
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** Elfér-e a járda a másik út fölött vagy alatt? Csak hídnál. dy: mennyivel van feljebb a járda útja. */
const passes = (dy, deck, otherDeck) => Math.abs(dy) > CLEAR && (dy > 0 ? deck : otherDeck);
/**
 * Az él egy darabját (p és q póz között) érintő más utak. null: nincs ilyen.
 * hi: az elsőbbséget élvező úttestek, car: minden más úttest, full: az elsőbbséget élvező utcák teljes szélessége
 */
export function conflicts(net, e, sa, sb, p, q) {
  const h = e.spec.half, wl = wideL(e), wr = wideR(e), w = Math.max(wl, wr), P = [], y0 = (p.y + q.y) / 2; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) for (const l of w > h ? [-wl, -(h + wl) / 2, -h, 0, h, (h + wr) / 2, wr] : [-h - 5.5, -h - 3.4, -h - 1.9, -h - 0.8, -h, 0, h, h + 0.8, h + 1.9, h + 3.4, h + 5.5]) { const o = 1 - t, x = o * (p.x - p.tz * l) + t * (q.x - q.tz * l), z = o * (p.z + p.tx * l) + t * (q.z + q.tx * l); P.push([x, z, l]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const hit = [], bridge = e.flag[clamp(Math.round((sa + sb) / 2 / e.ds), 0, e.n)] === 1; let L = 0, R = 0, deep = 0;
  around(net, x0, z0, x1, z1, () => y0, () => false, (o, i, s0, s1) => {
    if (o === e && s1 > sa - 14 && s0 < sb + 14 && ((s1 > sa - 0.05 && s0 < sb + 0.05) || o.TX[i] * p.tx + o.TZ[i] * p.tz > 0.3)) return; /* hajtűkanyarban a saját másik ága is számít */ const dy = y0 - (o.Y[i] + o.Y[i + 1]) / 2; if (e.spec.walk && passes(dy, bridge, o.flag[i] === 1)) return;
    const X = o.X, Z = o.Z, oh = o.spec.half, ow = wideM(o); const low = !e.spec.walk && dy > 0.35; let near = false; for (const [x, z, l] of P) { const d = segDist(x, z, X[i], Z[i], X[i + 1], Z[i + 1]); if (d < ow + 0.05) { near = true; if (!(bridge && dy > LEVEL) /* a híd mellvédje és alja az alatta futó út fölött is megvan */ && d < oh + 0.3 && Math.abs(l) >= h && (Math.abs(l) < h + 1 || low)) { if (l > 0) R = 1; else L = 1; if (dy > deep) deep = dy; } } } if (near) hit.push([o, s0, s1, Math.abs(dy)]);
  }, 8);
  const ox = p.x, oz = p.z, tr = e.spec.walk && net.tram && !bridge ? net.tram.bands(x0, z0, x1, z1, y0, ox, oz) : []; if (e.spec.walk && net.patches && !bridge) for (const q of net.patches(x0, z0, x1, z1, y0)) tr.push(path(q, ox, oz)); if (!hit.length && !tr.length) return null; const r = { ox, oz, hi: [], car: [], full: [], L, R, deep, step: hit.some((q) => q[3] > 0.35) };
  for (const [o, s0, s1, dy] of hit) { const flat = dy < LEVEL, up = dy < CLEAR && (o === e ? s1 <= sa + 0.05 : o.rank > e.rank || (o.rank === e.rank && o.id > e.id)), oh = o.spec.half, ol = wideL(o), ow = wideR(o); split(o, Math.max(0, s0 - 0.02), Math.min(o.len, s1 + 0.02), (a, b, n) => { if (b - a < 0.02) return; const g = n ? nodeCar(net, o, n, a, b, oh, ox, oz) : ribbon(net, o, 1, a, b, -oh, oh, ox, oz, false); r.car.push(...g); if (n) return; if (up) { if (flat) r.hi.push(...ribbon(net, o, 1, a, b, TUCK - oh, oh - TUCK, ox, oz, false)); if (ow > oh || ol > oh) /* a járdának magasságkülönbségnél is csak egy gazdája van */ r.full.push(...ribbon(net, o, 1, a, b, TUCK - ol, ow - TUCK, ox, oz, false)); } }); }
  r.car.push(...tr); return r; // a járda a villamospálya előtt véget ér
}
/** Az úttest egy darabja a magasabb rendű utak nélkül. Igaz, ha megrajzolta (vagy nem maradt belőle semmi). */
export function clipRoad(gb, c, p, q, half, layer, seed, u0, v0, u1, v1) {
  if (!c.hi.length) return false; const base = [quad(p, q, -half, half, c.ox, c.oz)], rest = minus(base, union(c.hi)); if (areaOf(rest) > areaOf(base) - 0.03) return false;
  const f = frame(p, q); emitTop(gb, shapes(rest, c.ox, c.oz), (x, z) => f(x, z).y - SINK2, layer, WHITE, (x, z) => { const o = f(x, z); return [u0 + ((o.lat + half) / (2 * half)) * (u1 - u0), v0 + (v1 - v0) * o.t]; }); void seed; return true;
}
/** Az egyik oldali járda darabja a másik utak nélkül. Igaz, ha megrajzolta. */
export function clipWalk(gb, c, p, q, sd, half, walk, ground) {
  if (!c.car.length) return false; const wide = [quad(p, q, sd * half, sd * (half + walk), c.ox, c.oz)], cut = union(c.car, c.full), left = minus(wide, cut), rest = c.step ? clean(left) : left; /* azonos szinten a keskeny csík tölti ki a rést */ if (areaOf(rest) > areaOf(wide) - 0.03) return false;
  const f = frame(p, q), y = (x, z) => f(x, z).y + WALK_H - SINK2, band = [quad(p, q, sd * half, sd * (half + BAND), c.ox, c.oz)];
  emitWalk(gb, rest, common(rest, band), y, ground, c.ox, c.oz); return true;
}
const quad = (p, q, a, b, ox, oz) => path([[p.x - p.tz * a, p.z + p.tx * a], [p.x - p.tz * b, p.z + p.tx * b], [q.x - q.tz * b, q.z + q.tx * b], [q.x - q.tz * a, q.z + q.tx * a]], ox, oz);
/** Hely a darabon belül: t (0..1) hosszában, lat keresztben, y magasság. */
function frame(p, q) {
  return (x, z) => { const a = (x - p.x) * p.tx + (z - p.z) * p.tz, b = (q.x - x) * q.tx + (q.z - z) * q.tz, t = clamp(a / (a + b || 1), 0, 1), cx = p.x + (q.x - p.x) * t, cz = p.z + (q.z - p.z) * t, tx = p.tx + (q.tx - p.tx) * t, tz = p.tz + (q.tz - p.tz) * t, l = Math.hypot(tx, tz) || 1; return { t, lat: ((x - cx) * -tz + (z - cz) * tx) / l, y: p.y + (q.y - p.y) * t }; };
}
/** Járdafelület szegélykővel és a talajig érő oldalfallal. y: a járda teteje. */
function emitWalk(gb, W, band, y, ground, ox, oz, step = 0) {
  if (!W.length) return; emitTop(gb, shapes(band.length ? minus(W, band) : W, ox, oz), y, L.WALK, WHITE, walkUv, step); if (band.length) emitTop(gb, shapes(band, ox, oz, 0.004), y, L.CONCRETE, CURB, walkUv, step);
  skirt(gb, shapes(W, ox, oz), y, ground);
}
/** A járda oldalfala: az út felé szegély, kifelé a talajig ér. */
function skirt(gb, list, y, ground) {
  rim(list, (a, b, nx, nz, l) => { const lo = (p, h) => Math.min(h - 1.06, ground(p[0] + nx * 0.1, p[1] + nz * 0.1) - 0.4), ya = y(a[0], a[1]), yb = y(b[0], b[1]); wallQuad(gb, a, b, ya, yb, lo(a, ya), lo(b, yb), L.CONCRETE, CURB, l); });
}

/** Szegélykő az aszfalt pereme mentén, ott, ahol járda csatlakozik hozzá. */
function curb(gb, list, W, y, ox, oz) {
  for (const { outer, holes } of list) for (const r of [outer, ...holes]) {
    const n = r.length, N = [], on = []; for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; N.push([dz / l, -dx / l]); on.push(l > 0.004 && inside(W, (a[0] + b[0]) / 2 + (dz / l) * 0.06, (a[1] + b[1]) / 2 - (dx / l) * 0.06, ox, oz)); }
    const off = (i, j) => { const p = r[i % n], a = N[j], k = (i % n === j ? j + n - 1 : j + 1) % n; if (!on[k]) return [p[0] + a[0] * BAND, p[1] + a[1] * BAND]; const b = N[k], d = Math.max(0.4, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + ((a[0] + b[0]) / d) * BAND, p[1] + ((a[1] + b[1]) / d) * BAND]; };
    for (let i = 0; i < n; i++) if (on[i]) { const a = r[i], b = r[(i + 1) % n], P = (q) => [q[0], y(q[0], q[1]), q[1]]; let c = off(i + 1, i), d = off(i, i); if ((c[0] - d[0]) * (b[0] - a[0]) + (c[1] - d[1]) * (b[1] - a[1]) < 0) c = d = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2]; gb.quad(P(b), P(c), P(d), P(a), L.CONCRETE, CURB, [0, 0, 0.1, 0.3], 0, [0, 1, 0]); }
  }
}

// ───────── csomópontok ─────────
/** Két szomszédos kar egymás felé eső széleinek metszése: a távolság mindkét karon, és a közbezárt szög. */
function corner(net, a, b) {
  const line = (r, sg) => { const P = [], n = Math.max(2, Math.ceil(r.trim / 2)); for (let k = 0; k <= n; k++) { const s = (r.trim * k) / n, p = net.pose(r.e, r.dir, s, sg * r.e.spec.half); P.push([p.x, p.z, s, p.tx, p.tz]); } return P; }, A = line(a, 1), B = line(b, -1); let best = null;
  for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) { const [x1, z1] = A[i], [x2, z2] = A[i + 1], [x3, z3] = B[j], [x4, z4] = B[j + 1], d = (x2 - x1) * (z4 - z3) - (z2 - z1) * (x4 - x3); if (Math.abs(d) < 1e-6) continue; const t = ((x3 - x1) * (z4 - z3) - (z3 - z1) * (x4 - x3)) / d, u = ((x3 - x1) * (z2 - z1) - (z3 - z1) * (x2 - x1)) / d; if (t < 0 || t > 1 || u < 0 || u > 1) continue; const sa = A[i][2] + (A[i + 1][2] - A[i][2]) * t, sb = B[j][2] + (B[j + 1][2] - B[j][2]) * u; if (!best || sa + sb > best.sa + best.sb) best = { sa, sb, cos: A[i][3] * B[j][3] + A[i][4] * B[j][4] }; }
  return best;
}
/** Az egymásba érő szomszédos csomópontok pár milliméterrel eltérő magasságban vannak, így az átfedésük nem villódzik. */
function liftOf(n) {
  if (n.lift !== undefined) return n.lift; const L = [], S = [n]; n.lift = -1; while (S.length) { const c = S.pop(); L.push(c); for (const { e } of c.arms) if (e.len < 45) for (const o of [e.a, e.b]) if (o.lift === undefined) { o.lift = -1; S.push(o); } }
  L.sort((a, b) => a.id - b.id); for (const c of L) { const U = new Set(); for (const { e } of c.arms) if (e.len < 45) { const o = e.a === c ? e.b : e.a; if (o !== c && o.lift >= 0) U.add(o.lift); } let k = 0; while (U.has(k) && k < 2) k++; c.lift = k; } return n.lift;
}
/** Lépésenként dolgozik, hogy a betöltés közben ne akadjon meg a kép. */
export function* emitJunction(gb, net, n) {
  const arms = n.arms, m = arms.length, ox = n.x, oz = n.z, car = [], wide = [], real = arms.map((a) => ({ a, h: a.e.spec.half, l: wideL(a.e, a.dir), r: wideR(a.e, a.dir), w: Math.min(wideL(a.e), wideR(a.e)) })), sorted = [...real].sort((p, q) => q.h - p.h), core = sorted[m > 1 ? 1 : 0].h, foot = arms.some((a) => wideM(a.e) > a.e.spec.half), all = real.every((r) => r.w > r.h), lift = liftOf(n) * 0.008 - SINK, y = (x, z) => net.nodeHeight(n, x, z) + lift;
  const R = n.rnd ? n.rnd + 4 : core; let A, W;
  if (through(net, n)) {
    A = [path(through(net, n), ox, oz)]; W = foot ? [path([...mouthOf(net, arms[0], real[0].l, real[0].r), ...mouthOf(net, arms[1], real[1].l, real[1].r)], ox, oz)] : [];
  } else {
    const c1 = [], w1 = []; for (const r of real) { const a = r.a.trim > 0.05 ? ribbon(net, r.a.e, r.a.dir, 0, r.a.trim, -r.h, r.h, ox, oz) : []; c1.push(a); w1.push(Math.max(r.l, r.r) > r.h && a.length ? ribbon(net, r.a.e, r.a.dir, 0, r.a.trim, -r.l, r.r, ox, oz) : a); }
    const side = Math.max(...real.map((r) => (r.h >= core - 0.01 ? r.w - r.h : 0))), dA = disc(n.x, n.z, R, ox, oz), dW = disc(n.x, n.z, R + (n.rnd ? 2.8 : side), ox, oz); car.push(dA, ...c1.flat()); wide.push(dW, ...w1.flat());
    if (n.rnd) { car.push(...fillet([dA, ...c1.flat()], 1.4)); } else if (m > 1) for (let i = 0; i < m; i++) { // sarkok íve: akkora sugár, amennyi a torkolatig elfér
      const j = (i + 1) % m; if (i === j) continue; const k = corner(net, arms[i], arms[j]); let r = 0.4, t = 0; if (k) { const ang = Math.acos(clamp(k.cos, -1, 1)); if (ang > 3) continue; t = Math.min(arms[i].trim - k.sa, arms[j].trim - k.sb) - 0.05; r = clamp(t * Math.tan(ang / 2), 0.3, 9); }
      car.push(...fillet([...c1[i], ...c1[j]], r)); const q = r - Math.max(real[i].r - real[i].h, real[j].l - real[j].h); if (foot && q > 0.4) wide.push(...fillet([...w1[i], ...w1[j]], q));
    }
    for (const q of n.fill || []) { const p = path(q, ox, oz); car.push(p); wide.push(p); }
    A = union(car); if (all && !n.rnd) wide.push(...grow(A, Math.min(...real.map((r) => r.w - r.h)))); W = foot || n.rnd ? union(wide) : []; // a járda körben kíséri az aszfaltot
  }
  yield; // más utak a környéken
  const flagAt = (e, d) => e.flag[clamp(Math.round(d / e.ds), 0, e.n)], deck = arms.every((a) => { const { e, dir, trim } = a, q = trim + 0.8; return e.flag[dir === 1 ? 0 : e.n] === 1 && flagAt(e, dir === 1 ? trim : e.len - trim) === 1 && flagAt(e, dir === 1 ? q : e.len - q) === 1; }), /* híd csak akkor, ha a karok is hídként folytatódnak: különben magányos mellvéd állna a sarkon */ own = new Map(); for (const a of arms) own.set(a.e, (own.get(a.e) || 0) | (a.dir === 1 ? 1 : 2)); let ext = R + 4; for (const r of real) ext = Math.max(ext, r.a.trim + Math.max(r.l, r.r)); for (const q of n.fill || []) for (const p of q) ext = Math.max(ext, Math.hypot(p[0] - ox, p[1] - oz) + 2); const strip = [], roads = [], full = [], other = []; let uneven = false;
  around(net, n.x - ext, n.z - ext, n.x + ext, n.z + ext, y, () => false, (e, i, s0, s1) => {
    const h = e.spec.half, wl = wideL(e), w = wideR(e), o = own.get(e) || 0, mx = (e.X[i] + e.X[i + 1]) / 2, mz = (e.Z[i] + e.Z[i + 1]) / 2; if (!o && passes(y(mx, mz) - (e.Y[i] + e.Y[i + 1]) / 2, deck, e.flag[i] === 1)) return; if (!o && deck && y(mx, mz) - (e.Y[i] + e.Y[i + 1]) / 2 > LEVEL) return; const dy = Math.abs((e.Y[i] + e.Y[i + 1]) / 2 - y(mx, mz)), level = o > 0 || dy < LEVEL; if (dy > 0.35) uneven = true; split(e, s0, s1, (a, b, q) => {
      if (q && ((a < e.ta && o & 1 && q === e.a) || (b > e.len - e.tb && o & 2 && q === e.b))) return; if (!q) { roads.push(...ribbon(net, e, 1, Math.max(0, a - 0.02), Math.min(e.len, b + 0.02), -h, h, ox, oz, false)); if (a <= e.ta + 1e-6) a += TUCK; if (b >= e.len - e.tb - 1e-6) b -= TUCK; } else roads.push(...nodeCar(net, e, q, a, b, h, ox, oz)); if (b - a < 0.02) return;
      if ((!o && dy > CLEAR) || (q && q.id < n.id)) return; const t = q ? 0 : TUCK, g = ribbon(net, e, 1, a, b, t - h, h - t, ox, oz, !!q); if (level) other.push(...g); if (level && !q) strip.push(...g); if (w > h || wl > h) full.push(...ribbon(net, e, 1, a, b, t - wl, w - t, ox, oz, !!q));
    });
  }, 8);
  const A0 = minus(A, union(other)), A1 = uneven || (n.fill || []).length ? clean(A0) : A0, /* a szomszéd utak szélénél maradó, centis szilánkok nélkül: más magasságban lépcsőként állnának ki */ W1 = W.length ? (uneven ? clean : (q) => q)(minus(W, union(A.concat(roads, full, net.tram && !deck ? net.tram.bands(n.x - ext, n.z - ext, n.x + ext, n.z + ext, n.y, ox, oz) : [], net.patches && !deck ? net.patches(n.x - ext, n.z - ext, n.x + ext, n.z + ext, n.y).map((q) => path(q, ox, oz)) : [])))) : [], flat = n.flat, step = flat ? 0 : 4.5, geo = net.geo, ground = deck ? () => 1e9 : (x, z) => geo.groundAt(x, z), list = shapes(A1, ox, oz);
  n.area = { A: A1, W: W1, r: ext, ox, oz, top: WALK_H }; // ugyanez a terület adja a kerekek alatti felszínt is
  yield; emitTop(gb, list, y, L.ASPHALT, WHITE, asphaltUv, step); const top = (x, z) => y(x, z) + WALK_H;
  if (W1.length) { const slab = minus(W1, grow(A1, BAND)); emitTop(gb, shapes(slab, ox, oz), top, L.WALK, WHITE, walkUv, step); yield; skirt(gb, shapes(W1, ox, oz), top, ground); curb(gb, list, W1, top, ox, oz); }
  yield; // szabad szélek: rézsű, hídon mellvéd
  const cover = [A1, W1, strip.length ? union(strip) : [], full.length ? union(full) : [], roads.length ? union(roads) : []], free = (a, b, nx, nz) => { const x = (a[0] + b[0]) / 2 + nx * 0.12, z = (a[1] + b[1]) / 2 + nz * 0.12; return !cover.some((c) => c.length && inside(c, x, z, ox, oz)); };
  const edge = (h0, drain) => (a, b, nx, nz, l) => {
    const ya = y(a[0], a[1]) + h0, yb = y(b[0], b[1]) + h0; if (!free(a, b, nx, nz)) { if (!flat && !h0) wallQuad(gb, a, b, ya, yb, ya - 1, yb - 1, L.GRAVEL, SKIRT, l); return; }
    if (deck) { const o = (p, d) => [p[0] + nx * d, p[1] + nz * d], H = 1.05, a1 = o(a, 0.35), b1 = o(b, 0.35); gb.quad([b[0], yb, b[1]], [b[0], yb + H, b[1]], [a[0], ya + H, a[1]], [a[0], ya, a[1]], L.CONCRETE, DECK, [0, 0, 0.3, l / 4]); gb.quad([b[0], yb + H, b[1]], [b1[0], yb + H, b1[1]], [a1[0], ya + H, a1[1]], [a[0], ya + H, a[1]], L.CONCRETE, DECK, [0, 0, 0.1, l / 4], 0, [0, 1, 0]); wallQuad(gb, a1, b1, ya + H, yb + H, ya - 1.7, yb - 1.7, L.CONCRETE, DECK, l); return; }
    if (drain) { const o = (p, h, d) => [p[0] + nx * d, h, p[1] + nz * d]; gb.quad(o(b, yb, 0), o(b, yb - 0.55, 1.8), o(a, ya - 0.55, 1.8), o(a, ya, 0), L.GRAVEL, SKIRT, [0, 0, 0.5, l / 3]); }
  };
  rim(list, edge(0, true)); if (deck && W1.length) rim(shapes(W1, ox, oz), edge(WALK_H, false));
}
