// Budapest valódi épületei: a tényleges alaprajz, szintszám és tetőforma alapján felépített házak.
// Az adatokat a tools/budapest/hazak.py állítja elő (data/haz), 5 km-es darabokban, menet közben töltődnek be.
import * as THREE from 'three';
import { L, W } from './textures.js';
import { rgb } from './geobuilder.js';
import { TILE, walkOn } from '../config.js';
import { WORLD } from './mapdata.js';
import { rng, clamp, lerp, makeOBB, circlePoly } from '../core/utils.js';
import { Pen, dress } from './pen.js';
import { unpack } from './bpadat.js';
import { facadeRelief, shopFront } from './buildings.js';
import { planYard, emitYard } from './houses.js';
import { skeleton, roofOk, areaR } from './teto.js';
import { CHUNK, FILES, FALAK, TETOK } from '../../data/haz/lista.js';

const C = rgb, WHITE = C(0xffffff), ANTH = C(0x3d4247), BROWN = C(0x5d3a26);
/** Épületfajták, a hazak.py sorrendjében. */
const SHED = 0, HOUSE = 1, OLD = 2, PANEL = 3, FLATS = 4, OFFICE = 5, HALL = 6, SHOP = 7, CHURCH = 8, PUBLIC = 9, CANOPY = 10, TOWER = 11;
const FLAT = 1, HIP = 2, GABLE = 3, PYRAMID = 4, DOME = 5, MANSARD = 6, SKILLION = 7, ONION = 8;
const PARTY = 1, STREET = 2; // élek jelzése: tűzfal, utcafront

const OLDC = [0xd8c596, 0xcba870, 0xd9cfba, 0xc79f82, 0xb9b2a2, 0xaeb4a2, 0xcfb297, 0xb6a386, 0xc6b8af, 0xa5a9ac, 0xd3c088, 0x9b9486, 0xe2dbcb, 0xbf9a78, 0xcdbfa4];
const PLAINC = [0xf6ead0, 0xf3dfb2, 0xfaf6ec, 0xf2d6a8, 0xe9c9a0, 0xeadfd0, 0xe3e6da, 0xf4e3dc, 0xf6e4a8, 0xdfe5e8, 0xd9d2c4, 0xe8d8b8], HALLC = [0xd5dadd, 0xc7ced2, 0xe6dfcf, 0xb9c6cc, 0xd8d8d4, 0xa9b4ba, 0xcfc8b8];
const TILEC = [0xffffff, 0xf0d8c8, 0xe8b8a0, 0xc79a86, 0xa8705c, 0xf4dccc, 0xc7a698], PANELC = [0xffffff, 0xf6ecd6, 0xe4eaee, 0xf7dcc6, 0xf2e2b4, 0xe8efe0];

/** Egy betöltött adatdarab: a csúcsok tömören, házanként kibontva. */
class Chunk {
  constructor({ meta, P }) {
    this.P = P; this.i = meta.i; this.j = meta.j; const n = meta.n, T = new Uint16Array(P.t.slice().buffer), t = (this.first = new Uint32Array(T.length + 1)); for (let k = 0; k < T.length; k++) t[k + 1] = t[k] + T[k];
    const rd = (b) => { let i = 0; return () => { let v = 0, s = 0, c; do { c = b[i++]; v |= (c & 127) << s; s += 7; } while (c & 128); return v & 1 ? -((v + 1) >> 1) : v >> 1; }; }, px = rd(P.px), pz = rd(P.pz), dx = rd(P.dx), dz = rd(P.dz);
    this.nr = new Uint32Array(n + 1); const total = P.f.length * 4; this.X = new Int16Array(total); this.Z = new Int16Array(total); this.v0 = new Uint32Array(n + 1); let q = 0, v = 0;
    for (let b = 0; b < n; b++) { this.nr[b] = q; this.v0[b] = v; const h = P.n[q++]; let x = px(), z = pz(); for (let r = 0; r <= h; r++) { const m = P.n[q++]; for (let k = 0; k < m; k++) { if (r || k) { x += dx(); z += dz(); } this.X[v] = x; this.Z[v++] = z; } } } this.nr[n] = q; this.v0[n] = v;
  }
  /** A ház gyűrűi világkoordinátában: a falak kívülről nézve balról jobbra haladnak. */
  rings(b, ox, oz) {
    const R = [], F = [], f = this.P.f; let q = this.nr[b], v = this.v0[b]; const h = this.P.n[q++];
    for (let r = 0; r <= h; r++) { const m = this.P.n[q++], a = [], g = []; for (let k = 0; k < m; k++) { const i = v + m - 1 - k, e = v + ((2 * m - 2 - k) % m); a.push([ox + this.X[i] / 10, oz + this.Z[i] / 10]); g.push((f[e >> 2] >> ((e & 3) * 2)) & 3); } R.push(a); F.push(g); v += m; } return [R, F];
  }
}

export class RealHouses {
  /** reserved: a kórházak, benzinkutak, nevezetességek helye – oda nem kerül másik ház. */
  constructor(world, reserved) { this.world = world; this.chunks = new Map(); this.tiles = new Map(); this.reserved = reserved; this.busy = new Map(); }
  _load(i, j) {
    const k = `${i}_${j}`; if (!FILES.has(k)) return true; if (this.chunks.has(k)) return true;
    if (!this.busy.has(k)) this.busy.set(k, import(`../../data/haz/${k}.js`).then(unpack).then((d) => { this.chunks.set(k, new Chunk(d)); }).catch((e) => { console.warn('házadat', k, e); this.bad = (this.bad || 0) + 1; if (this.bad > 6) FILES.delete(k); else setTimeout(() => this.busy.delete(k), 3000); })); return false;
  }
  /** Megvan-e a csempe és a szomszédai adata (ha nincs, elindítja a letöltést). */
  ready(ix, iz) { let ok = true; for (const a of new Set([Math.floor((ix - 1) / CHUNK), Math.floor((ix + 1) / CHUNK)])) for (const b of new Set([Math.floor((iz - 1) / CHUNK), Math.floor((iz + 1) / CHUNK)])) if (!this._load(a, b)) ok = false; return ok; }
  /** Előre letölti a környék adatait. */
  prefetch(x, z, r) { const s = CHUNK * TILE, f = (v, o) => Math.floor((v - o) / s); for (let i = f(x - r, WORLD.minX); i <= f(x + r, WORLD.minX); i++) for (let j = f(z - r, WORLD.minZ); j <= f(z + r, WORLD.minZ); j++) this._load(i, j); }
  async preload(x, z, r) { this.prefetch(x, z, r); await Promise.all(this.busy.values()); }

  /** Egy csempe házai; az első kéréskor bekerülnek az ütközők közé is. */
  tile(ix, iz) {
    const key = ix * 1000 + iz; let out = this.tiles.get(key); if (out) return out; out = []; const id = `${Math.floor(ix / CHUNK)}_${Math.floor(iz / CHUNK)}`, c = this.chunks.get(id); if (!c && FILES.has(id)) return out; this.tiles.set(key, out); if (!c) return out;
    const k = (iz - c.j) * CHUNK + ix - c.i, ox = WORLD.minX + ix * TILE, oz = WORLD.minZ + iz * TILE; for (let b = c.first[k]; b < c.first[k + 1]; b++) { const h = this._make(c, b, ox, oz); if (!h) continue; out.push(h); if (!h.off) this.world.solids.insert(h, h.x - h.r, h.z - h.r, h.x + h.r, h.z + h.r); } return out;
  }
  _make(c, i, ox, oz) {
    const [R, F] = c.rings(i, ox, oz), P = c.P, kind = P.k[i] & 15, o = R[0]; if (!P.m[i] && kind !== CANOPY) this._offRoad(R, F[0].includes(PARTY) ? 420 : 1600); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of o) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    const hit = (q) => { if (x1 < q.x - q.r || x0 > q.x + q.r || z1 < q.z - q.r || z0 > q.z + q.r) return false; const ins = (x, z) => { const dx = x - q.x, dz = z - q.z; return Math.abs(dx * q.ux + dz * q.uz) < q.hl - 0.5 && Math.abs(-dx * q.uz + dz * q.ux) < q.hw - 0.5; }; for (let a = 0; a < o.length; a++) { const p = o[a], w = o[(a + 1) % o.length], n = Math.ceil(Math.hypot(w[0] - p[0], w[1] - p[1]) / 3); for (let t = 0; t < n; t++) if (ins(lerp(p[0], w[0], t / n), lerp(p[1], w[1], t / n))) return true; } return !!circlePoly(q.x, q.z, 0.1, [o]); };
    if (this.reserved.some(hit)) return null;
    const tram = this.world.net.tram; if (tram && areaR(o) < 700) for (let a = 0; a < o.length; a++) { const p = o[a], w = o[(a + 1) % o.length], n = Math.ceil(Math.hypot(w[0] - p[0], w[1] - p[1]) / 2.5) || 1; for (let j = 0; j < n; j++) if (tram.nearest(lerp(p[0], w[0], j / n), lerp(p[1], w[1], j / n), 0.95)) return null; } // a sínen álló bódé, tető elmarad
    // befoglaló téglalap: azzal az éllel párhuzamosan, amelyik a legkisebbet adja
    let best = null; for (let a = 0; a < o.length; a++) { const p = o[a], q = o[(a + 1) % o.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1.5) continue; const ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const v of o) { const s = v[0] * ux + v[1] * uz, t = -v[0] * uz + v[1] * ux; a0 = Math.min(a0, s); a1 = Math.max(a1, s); b0 = Math.min(b0, t); b1 = Math.max(b1, t); } const A = (a1 - a0) * (b1 - b0); if (!best || A < best[0] - 0.01) best = [A, ux, uz, a0, a1, b0, b1]; }
    if (!best) return null; const [A, ux, uz, a0, a1, b0, b1] = best, s = (a0 + a1) / 2, t = (b0 + b1) / 2, area = areaR(o), m = P.m[i] / 2, h = makeOBB(s * ux - t * uz, s * uz + t * ux, (a1 - a0) / 2, (b1 - b0) / 2, ux, uz);
    if (area < A * 0.97 || R.length > 1) h.poly = R; const sd = Math.abs(Math.sin(o[0][0] * 12.9898 + o[0][1] * 78.233) * 43758.5453) % 1, f = P.l[i];
    Object.assign(h, { t: 'valos', R, F, kind, roof: P.k[i] >> 4, fl: f & 63, brick: !!(f & 64), part: !!(f & 128), H: P.h[i] / 2, m, rh: P.r[i] / 4, wc: P.w[i], tc: P.c[i], area, seed: sd * 50, sd }); if (m > 2.5 || kind === CANOPY) h.off = true; // áthajtható, alatta el lehet férni
    return h;
  }
  /** A kisebb ház, amelynek a sarka az úttestre lógna (többnyire zsákutca végén), arrébb kerül annyival, hogy a járda is elférjen. */
  _offRoad(R, max) {
    const o = R[0], hash = this.world.net.hash; if (Math.abs(areaR(o)) > max) return; let mx = 0, mz = 0;
    for (let round = 0; round < 3; round++) {
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, deep = 0.15, nx = 0, nz = 0; for (const p of o) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      const S = new Set(); hash.query(x0, z0, x1, z1, (q) => { const { e, i } = q; if (!e.flag[i] && !e.flag[i + 1] && !e.tunnel && !e.bridge && Math.max(e.X[i], e.X[i + 1]) + e.spec.half > x0 && Math.min(e.X[i], e.X[i + 1]) - e.spec.half < x1 && Math.max(e.Z[i], e.Z[i + 1]) + e.spec.half > z0 && Math.min(e.Z[i], e.Z[i + 1]) - e.spec.half < z1) S.add(q); }); if (!S.size) return;
      for (let a = 0; a < o.length; a++) { const p = o[a], w = o[(a + 1) % o.length], n = Math.max(1, Math.ceil(Math.hypot(w[0] - p[0], w[1] - p[1]) / 1.5)); for (let k = 0; k < n; k++) { const x = lerp(p[0], w[0], k / n), z = lerp(p[1], w[1], k / n); for (const { e, i } of S) { const ax = e.X[i], az = e.Z[i], dx = e.X[i + 1] - ax, dz = e.Z[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), qx = x - ax - dx * t, qz = z - az - dz * t, d = Math.hypot(qx, qz), g = e.spec.half - d; if (g > deep && d > 0.05) { deep = g; nx = qx / d; nz = qz / d; } } } }
      if (!nx && !nz) return; const m = deep + (round ? 0.1 : 1.3); mx += nx * m; mz += nz * m; if (Math.hypot(mx, mz) > 5.5) return; for (const r of R) for (const p of r) { p[0] += nx * m; p[1] += nz * m; }
    }
  }
  /** Padlószint és udvar: a terep elkészülte után, egyszer. */
  plan(b) {
    const { geo, net } = this.world; let lo = 1e9, hi = -1e9, front = null, fl = 0; b.R[0].forEach((p, i) => { const q = b.R[0][(i + 1) % b.R[0].length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 12)); for (let k = 0; k < n; k++) { const h = geo.groundAt(lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (b.F[0][i] === STREET && l > fl) { fl = l; front = i; } });
    if (b.area > 90 && geo.quay && geo.quay(b.x, b.z) && geo.shoreAt(b.x, b.z) < -4 && geo.groundAt(b.x, b.z) < -1) { b.ship = true; b.y = b.lo = 0; b.front = null; return; } // állóhajó a Dunán
    const small = b.kind === HOUSE || b.kind === SHED || (b.kind === FLATS && b.fl < 4); let at = -1e9; if (front !== null) { const p = b.R[0][front], q = b.R[0][(front + 1) % b.R[0].length]; for (const k of [0.1, 0.5, 0.9]) at = Math.max(at, geo.groundAt(lerp(p[0], q[0], k), lerp(p[1], q[1], k))); }
    b.lo = lo - 0.8; b.low = b.R.map((r) => r.map((p, i) => { const q = r[(i + 1) % r.length]; return Math.min(geo.groundAt(p[0], p[1]), geo.groundAt(q[0], q[1])); })); b.y = small ? Math.max(front !== null ? hi - 1.5 : hi - 0.9, at + 0.12, lo + (b.kind === SHED ? 0.08 : 0.3)) : front !== null ? clamp(at + 0.06, hi - 3.2, hi + 0.05) : Math.min(hi + 0.05, lo + 2.4); b.front = front; if (b.kind === SHED || b.kind === HALL || b.kind === CANOPY) b.y = Math.max(lo + 0.08, Math.min(b.y, hi + 0.05)); if (front === null || (b.kind !== HOUSE && !(b.kind === FLATS && b.fl < 4)) || b.area > 420) return;
    // udvar az utca felé: kerítés a telek széléig, járda, kocsibeálló
    const p = b.R[0][front], q = b.R[0][(front + 1) % b.R[0].length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l, fx = -dz, fz = dx, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, near = net.nearest(mx, mz, 40, null, (e) => e.cls !== 'highway' && e.cls !== 'half' && !e.tunnel); if (!near || l < 3) return;
    const e = near.e, side = Math.sign(near.lat) || 1, w = walkOn(e.spec, side), set = near.d - e.spec.half - w; if (set < 2.7 || set > 24 || e.bridge || near.s < e.ta + 3 || near.s > e.len - e.tb - 3) return; const o = net.pose(e, 1, near.s, 0), cosv = ((o.x - mx) * fx + (o.z - mz) * fz) / near.d; if (cosv < 0.9) return;
    let u0 = 1e9, u1 = -1e9, d0 = 1e9; for (const v of b.R[0]) { const u = (v[0] - mx) * dx + (v[1] - mz) * dz, d = (v[0] - mx) * fx + (v[1] - mz) * fz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); d0 = Math.min(d0, d); }
    // a szomszéd házakig tartó fél távolság a telekhatár
    const cu = (u0 + u1) / 2, hl = (u1 - u0) / 2, D = -d0 / 2, lim = [9, 9]; this.world.solids.query(b.x - 34, b.z - 34, b.x + 34, b.z + 34, (n) => { if (n === b || n.t !== 'valos' || n.area < 40 || n.kind === SHED) return; let a = 1e9, c = -1e9, f = -1e9; for (const v of n.R[0]) { const u = (v[0] - mx) * dx + (v[1] - mz) * dz, d = (v[0] - mx) * fx + (v[1] - mz) * fz; a = Math.min(a, u); c = Math.max(c, u); f = Math.max(f, d); } if (f < -16) return; if (a > cu) lim[1] = Math.min(lim[1], Math.max(0, (a - u1) / 2)); else if (c < cu) lim[0] = Math.min(lim[0], Math.max(0, (u0 - c) / 2)); });
    const R = rng(Math.floor(b.sd * 1e7) + 5), y = (b.yard = makeOBB(mx + dx * cu - fx * D, mz + dz * cu - fz * D, hl, D, dx, dz)); const free = lim[0] > 2.6 || lim[1] > 2.6, sideU = lim[1] > lim[0] ? hl + 1.6 : -hl - 1.6, door = -cu + (free ? 0 : l * 0.22);
    Object.assign(y, { y: b.y, y0: b.lo, fx, fz, e, s: near.s, side, set, gap: Math.min(lim[0], lim[1]) * 2, seed: b.seed, m: 1, q: [R(), R(), R(), R()], dark: b.sd < 0.3, col: wallHex(b), fence: R.pick(['pillar', 'pillar', 'slat', 'picket', 'hedge', 'iron', 'iron']), wl: hl + lim[0], wr: hl + lim[1], lay0: { door: [door, D], gar: null, w: 1.5, ...(free ? { park: sideU } : {}) } }); b.doorT = l / 2 + (free ? 0 : l * 0.22);
    planYard(this.world, y);
  }
}

const pick = (a, r) => a[Math.floor(r * a.length) % a.length];
function wallHex(b) { return b.wc ? FALAK[b.wc - 1] : b.kind === OLD || b.kind === PUBLIC || b.kind === CHURCH ? pick(OLDC, b.sd * 7.13) : b.kind === PANEL ? pick(PANELC, b.sd * 7.13) : b.kind === HALL || b.kind === SHOP || b.kind === OFFICE || b.kind === CANOPY || b.kind === TOWER ? pick(HALLC, b.sd * 7.13) : pick(PLAINC, b.sd * 7.13); }

/** A tetőszín és a hozzá való anyag. */
function roofLook(b) {
  if (b.tc) { const c = C(TETOK[b.tc - 1]); if (b.tc === 1) return { layer: L.TILE + (b.kind === OLD || b.kind === CHURCH || b.kind === PUBLIC || b.sd % 0.1 > 0.07 ? 0.2 : 0), col: C(pick(TILEC, b.sd * 3.7)) }; return { layer: L.TILEG, col: c.map((v) => Math.min(1, v * 1.5)) }; }
  const r = (b.sd * 91.7) % 1; if (b.kind === OLD || b.kind === CHURCH || b.kind === PUBLIC) return r < 0.62 ? { layer: L.TILE + 0.2, col: C(pick(TILEC, b.sd * 3.7)) } : { layer: L.SLATE, col: C(pick([0xffffff, 0xd8d8d8, 0xc7b8b0], r * 9)) };
  return r < 0.76 ? { layer: L.TILE, col: C(pick(TILEC, b.sd * 3.7)) } : { layer: L.TILEG, col: C(pick([0x62676d, 0x7a6156, 0x565b62], r * 13)) };
}

/** Lapos tető: háromszögekre bontott alaprajz. */
function flatRoof(gb, rings, y, layer, col, k = 6) {
  const V = rings.map((r) => r.map((v) => new THREE.Vector2(v[0], v[1]))), all = rings.flat(); for (const t of THREE.ShapeUtils.triangulateShape(V[0], V.slice(1))) { const [a, c, d] = t.map((i) => all[i]), s = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]) > 0, T = s ? [a, d, c] : [a, c, d]; gb.tri([T[0][0], y, T[0][1]], [T[1][0], y, T[1][1]], [T[2][0], y, T[2][1]], layer, col, T.map((v) => [v[0] / k, v[1] / k]), 0, [0, 1, 0]); }
}
/** Mely élek legyenek oromfalak: a szárnyak rövid végei. */
function gables(R, F, maxW = 13) {
  return R.map((r, ri) => r.map((a, i) => {
    const n = r.length; if (F[ri][i] === PARTY) return true; if (ri) return false; const b = r[(i + 1) % n], p = r[(i + n - 1) % n], q = r[(i + 2) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, l0 = Math.hypot(a[0] - p[0], a[1] - p[1]), l1 = Math.hypot(q[0] - b[0], q[1] - b[1]);
    if (l > maxW || l < 2.2 || l > Math.max(l0, l1) * 1.02) return false; const c0 = (dx * (a[0] - p[0]) + dz * (a[1] - p[1])) / l0, c1 = (dx * (q[0] - b[0]) + dz * (q[1] - b[1])) / l1, k0 = (a[0] - p[0]) * dz - (a[1] - p[1]) * dx, k1 = dx * (q[1] - b[1]) - dz * (q[0] - b[0]); return Math.abs(c0) < 0.35 && Math.abs(c1) < 0.35 && k0 < 0 && k1 < 0;
  })).map((r) => { const n = r.length; for (let i = 0; i < n; i++) if (r[i] && r[(i + 1) % n] && n === 4 && !(F[0][i] === PARTY && F[0][(i + 1) % n] === PARTY)) { if (F[0][i] === PARTY) r[(i + 1) % n] = false; else r[i] = false; } return r; });
}
/**
 * Magastető: visszaadja a gerinc magasságát az eresz fölött, vagy null, ha az alaprajzra nem szerkeszthető.
 * o: { slope, over, max, look, wall, wallLay, fascia, prof: [[távolság, magasság], …] }
 */
function pitched(gb, b, y, o) {
  const { R, F } = b, G = o.gable ? gables(R, F, o.maxW) : null, sp = (r, i) => (F[r][i] === PARTY || (G && G[r][i]) ? 0 : 1); let free = 0; R.forEach((r, ri) => r.forEach((_, i) => { free += sp(ri, i); })); if (!free) return null;
  const prof = o.prof || [[0, 0], [99, 99 * o.slope]], h = (t) => { if (t <= 0) return (t * prof[1][1]) / prof[1][0]; for (let k = 1; k < prof.length; k++) if (t <= prof[k][0]) return lerp(prof[k - 1][1], prof[k][1], (t - prof[k - 1][0]) / (prof[k][0] - prof[k - 1][0])); return prof[prof.length - 1][1]; }, stops = prof.slice(1, -1).map((q) => q[0]);
  let over = o.over || 0, S = skeleton(R, sp, -over, o.max, stops); if (!roofOk(S)) { over = 0; S = skeleton(R, sp, 0, o.max, stops); if (!roofOk(S)) return null; }
  const { layer, col } = o.look, k = 0.25, ye = y + h(-over), fc = o.fascia, wc = o.wall, base = o.y0;
  const trim = (b.trim = { gut: [], cap: [], pipe: [], col: Math.floor(layer) === L.TILE ? [0.33, 0.135, 0.085].map((v, i) => v * (0.38 + 0.62 * col[i])) : col.map((v) => v * (layer === L.SLATE ? 0.24 : 0.42)) }); // közelről: ereszcsatorna, lefolyó, gerinc- és élcserép
  for (const f of S.faces) {
    const [p0, p1, p2, p3] = f.p, e = f.E, y0 = y + h(f.t0), y1 = y + h(f.t1), u = (p) => (p[0] * e.dx + p[1] * e.dz) * k, a = [p0[0], y0, p0[1]], c = [p1[0], y0, p1[1]], d = [p2[0], y1, p2[1]], g = [p3[0], y1, p3[1]], fold = Math.hypot(p2[0] - p3[0], p2[1] - p3[1]) < 0.03;
    if (!e.w) { const V = (p) => (p[1] - base) * k; if (fold) gb.tri(a, c, d, o.wallLay, wc, [[u(p0), V(a)], [u(p1), V(a)], [u(p2), V(d)]]); else gb.poly([a, c, d, g], [[u(p0), V(a)], [u(p1), V(a)], [u(p2), V(d)], [u(p3), V(d)]], o.wallLay, wc); continue; }
    const v0 = Math.hypot(f.t0, h(f.t0)) * Math.sign(f.t0) * k, v1 = Math.hypot(f.t1, h(f.t1)) * k; if (fold) gb.tri(a, c, d, layer, col, [[u(p0), v0], [u(p1), v0], [u(p2), v1]]); else gb.poly([a, c, d, g], [[u(p0), v0], [u(p1), v0], [u(p2), v1], [u(p3), v1]], layer, col);
    { const top = S.faces.some((q) => q.E === e && Math.abs(q.t0 - f.t1) < 1e-4 && Math.hypot(q.p[0][0] - p3[0], q.p[0][1] - p3[1]) < 0.05); if (!fold && !top && !S.caps.length) trim.cap.push([g, d]); const nx = S.faces.find((q) => q !== f && q.E !== e && q.t0 === f.t0 && q.t1 === f.t1 && Math.hypot(q.p[0][0] - p1[0], q.p[0][1] - p1[1]) < 0.02); if (nx && nx.E.w && e.nx * nx.E.nz - e.nz * nx.E.nx < -0.02) trim.cap.push([c, d]); }
    if (over && f.t0 < -over + 1e-4) { const gl = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ox = -e.nx * 0.07, oz = -e.nz * 0.07; if (gl > 1) { trim.gut.push([[p0[0] + ox, ye - 0.05, p0[1] + oz], [p1[0] + ox, ye - 0.05, p1[1] + oz]]); if (gl > 3.5 && trim.pipe.length < 6) { const r = R[f.ri], w0 = r[f.i], q = [w0[0] + e.dx * 0.25 + ox, w0[1] + e.dz * 0.25 + oz]; trim.pipe.push([p0[0] + e.dx * (over + 0.25) + ox, p0[1] + e.dz * (over + 0.25) + oz, q[0], q[1], ye]); } } const t = 0.16, T = (p, q) => [p[0], q, p[1]]; gb.quad(T(p0, ye - t), T(p1, ye - t), T(p1, ye), T(p0, ye), L.PLAIN, fc); const r = R[f.ri], w0 = r[f.i], w1 = r[(f.i + 1) % r.length]; gb.quad(T(w0, ye - t), T(w1, ye - t), T(p1, ye - t), T(p0, ye - t), L.WOOD, o.soffit || fc, [0, 0, Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) / 4, 0.15]); }
  }
  if (S.caps.length) { const out = S.caps.filter((r) => areaR(r) > 0), hol = S.caps.filter((r) => areaR(r) < 0); for (const r of out) flatRoof(gb, [r, ...hol.filter((q) => circlePoly(q[0][0], q[0][1], 0.01, [r]))], y + h(S.end), L.GRAVEL, C(0xb9b5ae)); }
  return { h: h(S.end), S, ht: h, G };
}
/** Félnyereg: az első utcai (vagy leghosszabb) fal a magasabb. */
function lean(gb, b, y, o) {
  const r = b.R[0], n = r.length; if (n > 6 || b.R.length > 1) return false; let k = 0, bl = 0; r.forEach((a, i) => { const c = r[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]) + (b.F[0][i] === PARTY ? 50 : 0); if (l > bl) { bl = l; k = i; } }); const a = r[k], c = r[(k + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = -(c[1] - a[1]) / l, nz = (c[0] - a[0]) / l, d = r.map((p) => (p[0] - a[0]) * nx + (p[1] - a[1]) * nz), m = Math.min(...d), H = d.map((q) => (q - m) * 0.2);
  const V = r.map((v) => new THREE.Vector2(v[0], v[1])), P = (i) => [r[i][0], y + H[i], r[i][1]], sl = 1 / Math.hypot(1, 0.2); for (const t of THREE.ShapeUtils.triangulateShape(V, [])) { const [p, q, s] = t.map((i) => r[i]), up = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]) > 0, T = up ? [t[0], t[2], t[1]] : t; gb.tri(P(T[0]), P(T[1]), P(T[2]), o.look.layer, o.look.col, T.map((i) => [((r[i][0] - a[0]) * nz - (r[i][1] - a[1]) * nx) / 4, d[i] / 4]), 0, [-nx * 0.2 * sl, sl, -nz * 0.2 * sl]); }
  r.forEach((p, i) => { const j = (i + 1) % n; if (H[i] > 0.02 || H[j] > 0.02) gb.poly([[p[0], y, p[1]], [r[j][0], y, r[j][1]], P(j), P(i)], [[0, 0], [1, 0], [1, H[j] / 4], [0, H[i] / 4]], o.wallLay, o.wall); }); return true;
}
/** Csúcs vagy kupola: az alaprajz kicsinyített másai egymás fölött. prof: [[arány, magasság], …] */
function scaled(gb, b, y, prof, layer, col) {
  const r = b.R[0], c = [b.x, b.z], P = (v, [k, h]) => [c[0] + (v[0] - c[0]) * k, y + h, c[1] + (v[1] - c[1]) * k]; for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < r.length; i++) { const a = r[i], d = r[(i + 1) % r.length], w = Math.hypot(d[0] - a[0], d[1] - a[1]) / 4, p = P(a, prof[j]), q = P(d, prof[j]), s = P(d, prof[j + 1]), t = P(a, prof[j + 1]), v = Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2]) / 4; if (prof[j + 1][0] < 0.01) gb.tri(p, q, s, layer, col, [[0, 0], [w, 0], [w / 2, v]]); else gb.quad(p, q, s, t, layer, col, [0, 0, w, v]); }
}
const DOMEP = (h, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = ((i / n) * Math.PI) / 2; return [i === n ? 0 : Math.cos(a), Math.sin(a) * h]; }), ONIONP = (h) => [[1, 0], [1.12, h * 0.12], [1.1, h * 0.25], [0.8, h * 0.42], [0.4, h * 0.56], [0.14, h * 0.72], [0, h]];

/** Kémény: a gerinc fölé érő téglatest. */
function stack(gb, x, z, y0, y1, ux, uz, w = 0.5, d = 0.35, lay = L.BRICKS, col = C(0xe8d2c4)) { gb.box(x, y0, z, w, d, y1, ux, uz, lay, col); gb.box(x, y1, z, w + 0.08, d + 0.08, y1 + 0.1, ux, uz, L.CONCRETE, WHITE); }

/** Egy valódi ház. gb: mindig látható rész (a finom menetben elnyelő), fine: közeli részletek. */
export function emitReal(gb, fine, b) {
  const far = typeof gb.count === 'number', k = b.kind; if (b.ship) return far && ship(gb, b); if (b.yard) emitYard(gb, fine, b.yard); if (k === CANOPY) return far && canopy(gb, b); if (k === TOWER && b.m === 0 && b.area < 400) return far && tower(gb, b);
  const p = new Pen(gb, b.x, b.z, b.y, 0, 1, b.seed), q = new Pen(fine, b.x, b.z, b.y, 0, 1, b.seed), hex = wallHex(b), col = C(hex), one = (ri, i) => { const r = b.R[ri], a = r[i], c = r[(i + 1) % r.length]; return [[a[0] - b.x, a[1] - b.z], [c[0] - b.x, c[1] - b.z], Math.hypot(c[0] - a[0], c[1] - a[1])]; };
  // szerkezet: földszint (g), emeletmagasság (fh), homlokzat módja
  const flatR = b.roof === FLAT, small = k === HOUSE || k === SHED || (k === FLATS && b.fl < 4 && b.area < 900); let g, fh, up = b.fl - 1, lay, mode = 'kep'; const r1 = (b.sd * 13.7) % 1, r2 = (b.sd * 57.3) % 1;
  if (small) { mode = 'nyit'; g = k === SHED ? 2.5 : 2.95; fh = 2.9; lay = b.brick ? L.BRICKS : L.PLASTER; }
  else if (k === OLD) { g = 4.3; fh = 3.5; lay = pick([L.ECL_A, L.ECL_A, L.ECL_B, L.ECL_B, L.BRICK], r1); if (b.fl === 1) g = 4; }
  else if (k === PANEL) { g = 0; fh = 2.9; up = b.fl; lay = L.PANEL; }
  else if (k === FLATS) { g = 0; fh = 3.05; up = b.fl; lay = r1 < 0.5 ? L.MODERN : L.PANEL; }
  else if (k === OFFICE) { g = 0; fh = 3.4; up = b.fl; lay = r1 < 0.55 ? L.GLASS : L.MODERN; }
  else if (k === PUBLIC) { g = 0; fh = 3.6; up = b.fl; lay = b.part ? L.STONE : r1 < 0.45 ? L.BRICK : r1 < 0.75 ? L.ECL_A : L.MODERN; if (b.part) mode = 'sima'; }
  else if (k === CHURCH) { mode = 'templom'; g = b.H ? b.H * 0.62 : clamp(4 + Math.sqrt(b.area) * 0.28, 5, 14); up = 0; fh = 3; lay = L.PLASTER; }
  else if (k === TOWER) { mode = 'sima'; g = b.H || b.fl * 3; up = 0; fh = 3; lay = L.CONCRETE; }
  else { mode = 'csarnok'; g = k === SHOP ? 4.6 : clamp(3.6 + Math.sqrt(b.area) * 0.075, 4, 9.5); fh = 3.4; lay = L.PLASTER; }
  const pitch = !flatR && !(b.part && b.roof === 0); let top = g + up * fh; if (b.H && mode !== 'templom') { const rise = pitch ? Math.min(b.H * 0.4, b.rh || Math.min(b.hw * 0.7, 4.5)) : 0; top = Math.max(2.2, b.H - rise); if (up && mode !== 'nyit') { fh = clamp((top - g) / up, 2.6, 6); g = Math.max(0, top - up * fh); } else if (!up) g = top; else fh = (top - g) / up; if (mode === 'nyit' && up && fh < 2.4) { up = 0; g = top; } }
  const by = b.y + b.m, ym = b.m, stone = C(pick([0xb5aa98, 0x9a938a, 0xc4bbab, 0x8f8a82], r2)), fin = !!fine, comm = b.fl > 1 && (r2 < 0.55 || b.area > 700), partyC = col.map((v) => v * 0.72);
  const shopE = (F, len) => F === STREET && len > 5 && (k === OLD || (k === FLATS && b.fl > 3 && b.F[0].includes(PARTY)) || k === SHOP) && b.fl + (k === SHOP) > 1 && !b.m;
  let longest = 0; b.R[0].forEach((_, i) => { const l = one(0, i)[2] * (b.F[0][i] === STREET ? 3 : 1); if (l > longest) { longest = l; b.main = i; } });
  b.R.forEach((r, ri) => r.forEach((_, i) => {
    const [A, B, len] = one(ri, i), F = b.F[ri][i]; if (len < 0.05) return; if (far && !b.m && b.lo < b.y) plinth(b, p, A, B, len, F, b.low[ri][i] - b.y, stone, small ? lay : L.PLASTER, col); const nx = -(B[1] - A[1]) / len, nz = (B[0] - A[0]) / len, n0 = b.x + (A[0] + B[0]) / 2, n1 = b.z + (A[1] + B[1]) / 2, main = ri === 0 && i === b.main;
    if (F === PARTY || mode === 'sima' || len < 1.6) { if (far) p.wall(A, B, ym, ym + top, mode === 'sima' ? lay : L.PLASTER, F === PARTY ? partyC : col); return; }
    if (mode === 'nyit') { // káva, keret, ajtó: valódi nyílások
      const ops = openings(b, len, F, main, top, g, fh, up, k); if (far) p.wall(A, B, 0, top, lay, col, ops, { flat: F !== STREET && !main }); if (fin) { dress(q, A, B, ops, { frame: r1 < 0.45 ? WHITE : null, fw: 0.11, sill: C(0xe9e4d8), shutter: r1 > 0.8 ? C(pick([0x5a7a5c, 0x74503a, 0x8a5a3a], r2)) : null }); q.trim(A, B, 0, len, 0, 0.35, 0, 0.035, L.PLASTER, C(pick([0x8a7768, 0x9a958d, 0x7d6a5a, 0xb4836a], r2))); } return;
    }
    if (mode === 'templom') { const n = Math.max(len > 5 ? 1 : 0, Math.floor((len - 1.6) / 4.2)), ops = []; const st = len / Math.max(1, n); for (let j = 0; j < n; j++) ops.push({ t: (j + 0.5) * st, w: 1.25, y: g * 0.3, h: g * 0.48, k: W.CHURCH, arch: 'round', dep: 0.3 }); if (main) { const m = ops.findIndex((o) => Math.abs(o.t - len / 2) < 1.7); if (m >= 0) ops.splice(m, 1); if (len > 4) ops.push({ t: len / 2, w: 1.9, y: 0, h: Math.min(3, g * 0.6), k: W.GATE, door: true, dep: 0.35 }); } if (far) p.wall(A, B, 0, top, lay, col, ops); if (fin) { q.trim(A, B, 0, len, top - 0.45, top - 0.05, 0, 0.28, L.PLASTER, C(0xf4f0e6)); q.trim(A, B, 0, len, 0, 0.7, 0, 0.1, L.STONE, stone); } return; }
    if (mode === 'csarnok') { if (k === SHOP && shopE(F, len)) { const w = face(b, n0, n1, nx, nz, len, { t: 'flat', g: 4.3, fh, fl: 0, layer: L.MODERN, shop: 1, col: hex, y: by }); if (far) { shopFront(gb, w, by, 4.3, col); p.wall(A, B, 4.3, top, lay, col); } if (fin) facadeRelief(fine, w); return; } hallWall(b, p, q, A, B, len, F, main, top, col, far, r1); return; }
    const sh = shopE(F, len) && comm, w = face(b, n0, n1, nx, nz, len, { t: k === OLD ? 'ecl' : 'flat', g: sh || k === OLD ? 4.3 : g, fh, fl: up, layer: lay, shop: sh ? 1 : 0, res: r2 > 0.35 && b.area < 700, col: hex, y: by }); let y0 = ym;
    if (k === OLD || sh) { if (F === STREET && (k === OLD || sh)) { if (far) shopFront(gb, w, by, g || 4.3, col); } else if (far) { const n = Math.max(1, Math.round(len / 3.4)); gb.quad(w.P(-1, 0), w.P(1, 0), w.P(1, g || 4.3), w.P(-1, g || 4.3), lay, col, [0, 0.25, n / 4, 0.5], b.seed + i); } y0 = ym + (g || 4.3); }
    const bay = k === OLD ? 3.4 : lay === L.GLASS ? 3 : 3.3, n = Math.max(1, Math.round(len / bay)), H0 = y0 - ym, rows = Math.max(1, Math.round((top - H0) / fh)); if (far && top - H0 > 0.4) gb.quad(w.P(-1, H0), w.P(1, H0), w.P(1, top), w.P(-1, top), lay, col, [0, 0, n / 4, rows / 4], b.seed + i * 0.13 + ri);
    if (fin && len > 3 && (F === STREET || k !== OLD)) facadeRelief(fine, sh && !g ? { ...w, g: 4.3, fl: Math.max(0, up - 1) } : w); else if (fin && k === OLD) for (let j = 0; j <= up; j++) q.trim(A, B, 0, len, g + j * fh - 0.12, g + j * fh + 0.05, 0, 0.1, L.PLASTER, C(0xf4f0e6));
  }));
  if (fin && b.trim) roofLine(fine, b);
  if (!far) return; roofs(gb, b, p, by + top, { k, pitch, small, col, partyC, up, lay, r1, r2, top });
}
/** Ereszcsatorna, lefolyócső, gerinc- és élcserép. */
function roofLine(g, b) {
  const t = b.trim, m = pick([[0.13, 0.085, 0.06], [0.42, 0.43, 0.44], [0.09, 0.085, 0.085], [0.3, 0.14, 0.08]], b.sd * 17.3); for (const [p, q] of t.cap) g.beam([p[0], p[1] + 0.03, p[2]], [q[0], q[1] + 0.03, q[2]], 0.075, t.col, L.PLASTER);
  for (const [p, q] of t.gut) g.beam(p, q, 0.05, m); for (const [x, z, a, c, y] of t.pipe) { g.beam([x, y - 0.06, z], [a, y - 0.45, c], 0.04, m); g.beam([a, y - 0.43, c], [a, b.y + 0.05, c], 0.04, m); }
}
/** Lábazat; meredek telken a völgy felőli oldalon ablakos alsó szint. */
function plinth(b, p, A, B, len, F, low, stone, lay, col) {
  const y0 = b.lo - b.y; if (low > -2.3 || F === PARTY || len < 2.4) return p.wall(A, B, y0, 0.001, L.STONE, stone); const n = Math.floor((len - 0.5) / 3.3), fl = Math.floor((-low + 0.2) / 2.75), ops = []; for (let l = 1; l <= fl; l++) for (let j = 0; j < n; j++) ops.push({ t: (len * (j + 0.5)) / n, w: 1.3, y: -2.85 * l + 0.95, h: 1.35, k: W.DOUBLE }); p.wall(A, B, y0, 0.001, lay, col, ops, { flat: true });
}
/** Egy fal, mint önálló homlokzat (az üzletportál és a díszítés rajzolójának). */
function face(b, x, z, nx, nz, len, o) { const f = { x, z, fx: nx, fz: nz, hl: len / 2, hw: 0, seed: b.seed + ((len * 3.7) % 9), one: true, ...o }; f.P = (s, y) => [x + nz * (len / 2) * s, o.y + y, z - nx * (len / 2) * s]; return f; }

/** Kisebb házak nyílásai: ablakok szintenként, bejárat a főhomlokzaton, garázskapu a melléképületen. */
function openings(b, len, F, main, top, g, fh, up, k) {
  const ops = [], s = b.seed + len * 1.37, r = (n) => Math.abs(Math.sin(s * 12.9 + n * 7.7) * 43.7) % 1; if (len < 2) return ops;
  if (k === SHED) { if (!main) { if (len > 3.2 && r(1) < 0.4) ops.push({ t: len / 2, w: 0.8, y: 1.2, h: 0.7, k: W.SINGLE }); return ops; } const gar = b.area > 13 && b.area < 60 && len > 2.7, n = gar ? Math.max(1, Math.floor((len - 0.3) / 3.1)) : 0, h = Math.min(2.15, top - 0.2); for (let j = 0; j < n; j++) ops.push({ t: (len * (j + 0.5)) / n, w: 2.4, y: 0.02, h, k: r(2) < 0.6 ? W.GARAGE : W.GARAGED, door: true }); if (!n) ops.push({ t: len / 2, w: 0.9, y: 0.02, h: Math.min(2, h), k: W.DOOR, door: true }); return ops; }
  const big = k === FLATS, kd = [W.DOUBLE, W.DOUBLE, W.BROWN, W.SLIDE][Math.floor(b.sd * 31) % 4], pitchw = big ? 3 : 3.3, n = Math.max(len > 2.4 ? 1 : 0, Math.floor((len - 0.5) / pitchw)), w = Math.min(len - 0.9, F === STREET || r(3) < 0.5 ? 1.5 : 1.15), dt = main ? clamp(b.doorT ?? len * (n % 2 ? 0.5 : 0.36), 0.9, len - 0.9) : -9;
  for (let l = 0; l <= up; l++) { const y0 = l ? g + (l - 1) * fh : 0; for (let j = 0; j < n; j++) { const t = (len * (j + 0.5)) / n; if (!l && Math.abs(t - dt) < 0.6 + w / 2 + 0.15) continue; if (F !== STREET && !main && r(5 + j + l * 3) < 0.22) continue; const fr = l && big && j % 2 === 1; ops.push(fr ? { t, w: 1.5, y: y0 + 0.1, h: 2.2, k: W.FRENCH } : { t, w, y: y0 + 0.92, h: 1.4, k: kd }); } }
  if (main && len > 2) ops.push({ t: dt, w: 1.05, y: 0.02, h: 2.15, k: r(9) < 0.5 ? W.DOOR : W.DOORM, door: true }); return ops;
}
/** Csarnok fala: magasan futó ablaksáv, ipari kapuk. */
function hallWall(b, p, q, A, B, len, F, main, top, col, far, r1) {
  const ops = []; if (len > 5) { const n = Math.floor((len - 1.5) / 6), y = Math.max(1.4, top * 0.52), gates = main || (F === STREET && len > 14) ? Math.max(1, Math.floor(n / 4)) : 0; for (let j = 0; j < n; j++) { const t = (len * (j + 0.5)) / n; if (gates && j % 4 === (n > 2 ? 1 : 0)) ops.push({ t, w: 3.6, y: 0.02, h: Math.min(4, top * 0.7), k: W.GARAGED, door: true }); else ops.push({ t, w: 4, y, h: Math.min(1.5, top - y - 0.5), k: W.PANO }); } if (main) ops.push({ t: Math.min(1.3, len / 2), w: 1.1, y: 0.02, h: 2.1, k: W.DOORM, door: true }); }
  if (far) p.wall(A, B, 0, top, r1 < 0.3 ? L.CONCRETE : L.PLASTER, col, ops, { flat: F !== STREET }); q.trim(A, B, 0, len, 0, 0.5, 0, 0.05, L.CONCRETE, WHITE); q.trim(A, B, 0, len, top - 0.12, top + 0.1, 0, 0.12, L.PLAIN, ANTH);
}
/** Benzinkút-, megálló- és kocsibeálló-tető: lemez karcsú oszlopokon. */
function canopy(gb, b) {
  const h = b.H || clamp(2.6 + Math.sqrt(b.area) * 0.13, 2.7, 5.4), y = b.y + h, col = C(wallHex(b)); if (b.area < 6) return; b.R.forEach((r) => r.forEach((a, i) => { const c = r[(i + 1) % r.length]; gb.quad([a[0], y - 0.35, a[1]], [c[0], y - 0.35, c[1]], [c[0], y, c[1]], [a[0], y, a[1]], L.PLAIN, col); })); flatRoof(gb, b.R, y, L.GRAVEL, C(0xc9c9c6)); flatRoof({ tri: (a, c, d, l, k, u) => gb.tri(a, d, c, l, k, [u[0], u[2], u[1]], 0, [0, -1, 0]) }, b.R, y - 0.35, L.PLAIN, C(0xe4e4e0));
  const n = Math.max(1, Math.round(b.hl / 5)); for (let k = 0; k <= n; k++) for (const s of b.hw > 2.2 ? [-1, 1] : [0]) { const u = lerp(-b.hl + 0.5, b.hl - 0.5, k / n), v = s * (b.hw - 0.6), x = b.x + b.ux * u - b.uz * v, z = b.z + b.uz * u + b.ux * v; if (circlePoly(x, z, 0.01, b.R)) gb.box(x, b.lo, z, 0.1, 0.1, y - 0.3, b.ux, b.uz, L.PLAIN, C(0x9aa1a5)); }
}
/** Állóhajó (étterem-, szálló- és rendezvényhajó): sötét hajótest, fehér fedélzetek, végigfutó ablaksor, korlát. A kontúr a valódi alaprajz. */
function ship(gb, b) {
  const hull = C(pick([0x1f2f45, 0x23282d, 0x2f4a3c, 0x5a2326], b.sd * 7.7)), white = C(0xf3f1ea), n = clamp(Math.round((b.H || b.fl * 3) / 3), 1, 3);
  // a fedélzetek a hossztengely mentén és keresztben is beljebb húzódnak
  const at = (v, du, dv) => { const x = v[0] - b.x, z = v[1] - b.z, s = x * b.ux + z * b.uz, t = -x * b.uz + z * b.ux, S = s * Math.max(0.2, 1 - du / b.hl), T = t * Math.max(0.2, 1 - dv / b.hw); return [b.x + S * b.ux - T * b.uz, b.z + S * b.uz + T * b.ux]; }, ring = (du, dv) => b.R[0].map((v) => at(v, du, dv));
  const band = (r0, r1, y0, y1, lay, col, win) => r0.forEach((a, i) => { const j = (i + 1) % r0.length, c = r0[j], d = r1[j], e = r1[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 0.02) return; const m = win ? Math.max(1, Math.round(l / 3.2)) / 4 : l / 4; gb.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [d[0], y1, d[1]], [e[0], y1, e[1]], lay, col, [0, win ? 0.02 : 0, m, win ? 0.23 : (y1 - y0) / 4], win ? b.seed : 0); });
  const O = ring(0, 0), lap = (r, y, lay, col) => flatRoof(gb, [r], y, lay, col);
  band(ring(1.1, 0.5), O, -0.6, 1.25, L.PLAIN, hull); band(O, O, 1.25, 1.5, L.PLAIN, white); lap(O, 1.5, L.WOOD, C(0xb99a74));
  let y = 1.5; for (let k = 0; k < n; k++) { const du = 2.4 + k * 4.5, dv = 0.7 + k * 0.7, W = ring(du, dv), P = ring(du - 0.9, dv - 0.5); band(W, W, y, y + 0.55, L.PLAIN, white); band(W, W, y + 0.55, y + 2.15, L.GLASS, WHITE, true); band(W, W, y + 2.15, y + 2.6, L.PLAIN, white); band(P, P, y + 2.6, y + 2.78, L.PLAIN, white); lap(P, y + 2.78, L.PLAIN, C(0xdfe0dc)); y += 2.78; }
  const rail = (r, y0) => r.forEach((a, i) => { const c = r[(i + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), m = Math.max(1, Math.round(l / 2.2)); if (l < 0.3) return; for (const h of [0.55, 1.05]) gb.beam([a[0], y0 + h, a[1]], [c[0], y0 + h, c[1]], 0.025, white); for (let j = 0; j < m; j++) gb.beam([lerp(a[0], c[0], j / m), y0, lerp(a[1], c[1], j / m)], [lerp(a[0], c[0], j / m), y0 + 1.05, lerp(a[1], c[1], j / m)], 0.03, white); });
  rail(ring(0.25, 0.15), 1.5); rail(ring(2.4 + (n - 1) * 4.5 - 0.6, 0.7 + (n - 1) * 0.7 - 0.3), y);
  // kormányállás és árboc
  const w = b.hl * 0.45, x = b.x + b.ux * w, z = b.z + b.uz * w, hw = Math.min(1.9, b.hw * 0.4); gb.box(x, y, z, 1.7, hw, y + 0.9, b.ux, b.uz, L.PLAIN, white); gb.box(x, y + 0.9, z, 1.65, hw - 0.05, y + 1.85, b.ux, b.uz, L.PLAIN, C(0x1b2329)); gb.box(x, y + 1.85, z, 2, hw + 0.25, y + 2.05, b.ux, b.uz, L.PLAIN, white); gb.cyl(x, y + 2.05, z, 0.06, 0.04, y + 5.2, 6, L.PLAIN, white);
}
/** Víztorony, siló, kémény, torony. */
function tower(gb, b) {
  const h = b.H || clamp(b.fl * 3, 6, 40), y = b.y, col = C(wallHex(b)), slim = b.R[0].length > 6; if (slim) { const r = Math.sqrt(b.area / Math.PI); gb.cyl(b.x, b.lo, b.z, r, r * (h > 25 ? 0.8 : 1), y + h, 14, L.CONCRETE, col, { cap: true }); return; }
  b.R[0].forEach((a, i) => { const c = b.R[0][(i + 1) % b.R[0].length]; gb.quad([a[0], b.lo, a[1]], [c[0], b.lo, c[1]], [c[0], y + h, c[1]], [a[0], y + h, a[1]], L.CONCRETE, col, [0, 0, Math.hypot(c[0] - a[0], c[1] - a[1]) / 4, h / 4]); }); if (b.roof === PYRAMID || b.roof === ONION) scaled(gb, b, y + h, b.roof === ONION ? ONIONP(b.rh || b.hl * 2) : [[1, 0], [0, b.rh || b.hl * 2]], L.TILEG, C(0x5f8f7c)); else flatRoof(gb, b.R, y + h, L.GRAVEL, C(0xc9c9c6));
}

function roofs(gb, b, p, y, s) {
  const { k, small, col, partyC, up, r1, r2 } = s, look = roofLook(b), round = b.R.length === 1 && b.R[0].length < 40;
  if (k === CHURCH) return church(gb, b, y, look, col, s.top);
  if (round && b.roof === DOME) return scaled(gb, b, y, DOMEP(b.rh || b.hl), L.TILEG, C(b.tc ? TETOK[b.tc - 1] : 0x8fae9c)); if (round && b.roof === ONION) return scaled(gb, b, y, ONIONP(b.rh || b.hl * 2), L.TILEG, C(0x7fa892)); if (round && b.roof === PYRAMID) return scaled(gb, b, y, [[1, 0], [0, b.rh || Math.min(b.hw * 0.8, 6)]], look.layer, look.col);
  if (s.pitch) {
    const o = { look, wall: small ? col : partyC, wallLay: small && b.brick ? L.BRICKS : L.PLASTER, y0: b.y, fascia: small ? (r2 < 0.5 ? BROWN : C(0xf2f0ea)) : C(0xcfc8ba) };
    if (b.roof === SKILLION && lean(gb, b, y, o)) return;
    Object.assign(o, small ? { slope: k === SHED ? 0.42 : up ? 0.6 : 0.78, over: k === SHED ? 0.2 : 0.5, max: 7, gable: b.roof === GABLE } : { slope: k === HALL || k === SHOP ? 0.28 : 0.72, over: 0.4, max: k === HALL || k === SHOP ? 30 : 6.4, gable: b.roof === GABLE, maxW: 60 });
    if (b.rh) o.slope = clamp(b.rh / Math.max(1, Math.min(b.hw, o.max)), 0.12, 2.4); if (b.roof === MANSARD) { o.prof = [[0, 0], [1.3, 3], [8, 4.6]]; o.over = 0.2; o.max = 7; }
    const Q = pitched(gb, b, y, o);
    if (Q) { // kémények: a tűzfalak mentén, családi háznál a gerinc közelében
      const cs = []; if (small) { if (k !== SHED && b.area > 45) { const v = (r1 - 0.5) * b.hl * 0.8, w = b.hw * 0.22; cs.push([b.x + b.ux * v - b.uz * w, b.z + b.uz * v + b.ux * w]); } } else if (k !== HALL && k !== SHOP) b.R[0].forEach((a, i) => { const c = b.R[0][(i + 1) % b.R[0].length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 7 || cs.length > 7) return; const nx = -(c[1] - a[1]) / l, nz = (c[0] - a[0]) / l, d = b.F[0][i] === PARTY ? 0.5 : 4.4; for (const t of b.F[0][i] === PARTY ? [0.36, 0.64] : l > 18 ? [0.3, 0.7] : [0.5]) cs.push([lerp(a[0], c[0], t) - nx * d, lerp(a[1], c[1], t) - nz * d]); });
      for (const [x, z] of cs) if (circlePoly(x, z, 0.01, b.R)) stack(gb, x, z, y - 0.2, y + (small ? Math.min(Q.h, b.hw * o.slope) + 0.75 : Math.min(Q.h, 4.6) + 0.8), b.ux, b.uz, small ? 0.36 : 0.75, 0.36); return;
    }
  }
  // lapos tető: attikafal, gépház, szellőzők
  const par = small ? (k === SHED ? 0.12 : 0.35) : k === HALL || k === SHOP ? 0.5 : 0.75, pc = small ? col : s.lay === L.GLASS ? C(0x9aa4aa) : col;
  b.R.forEach((r) => r.forEach((a, i) => { const c = r[(i + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 0.05) return; const u = l / 4, T = (v, h) => [v[0], y + h, v[1]]; gb.quad(T(a, 0), T(c, 0), T(c, par), T(a, par), L.PLASTER, pc, [0, 0, u, par / 4]); if (b.area > 60 && !b.part) { const nx = (c[1] - a[1]) / l, nz = -(c[0] - a[0]) / l, I = (v) => [v[0] + nx * 0.25, v[1] + nz * 0.25]; gb.quad(T(I(c), 0), T(I(a), 0), T(I(a), par), T(I(c), par), L.CONCRETE, C(0xb9b9b4), [0, 0, u, par / 4]); gb.quad(T(a, par), T(c, par), T(I(c), par), T(I(a), par), L.CONCRETE, WHITE, [0, 0, u, 0.06]); } }));
  flatRoof(gb, b.R, y + (small ? par * 0.4 : 0.02), L.GRAVEL, C(k === HALL || k === SHOP ? 0xb4b4b0 : 0xc9c9c6)); if (small || b.part || b.area < 150) return;
  const at = (u, v) => [b.x + b.ux * u - b.uz * v, b.z + b.uz * u + b.ux * v], put = (u, v, hl, hw, h, lay, c) => { const m = at(u, v), I = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => { const e = at(u + hl * i, v + hw * j); return circlePoly(e[0], e[1], 0.001, b.R); }); if (I) gb.box(m[0], y, m[1], hl, hw, y + h, b.ux, b.uz, lay, c, { top: L.GRAVEL }); };
  if (k === PANEL || (up > 3 && k !== HALL)) { const n = Math.max(1, Math.round(b.hl / 11)); for (let j = 0; j < n; j++) put(-b.hl + ((j + 0.5) * b.hl * 2) / n, 0, 2.6, Math.min(2, b.hw * 0.4), 2.6, L.CONCRETE, C(0xc9c9c9)); }
  const m = Math.min(10, Math.floor(b.area / 260)); for (let j = 0; j < m; j++) put(-b.hl * 0.8 + ((j + 0.3) * b.hl * 1.6) / m, ((j * 0.37 + r1) % 1 - 0.5) * b.hw, k === HALL ? 1.6 : 0.8, 0.7, 1.1, L.PLAIN, C(0xaab0b3));
}

/** Templom: magas nyeregtető, a főhomlokzat fölött torony. */
function church(gb, b, y, look, col, top) {
  if (b.R[0].length < 40) pitched(gb, b, y, { look, wall: col, wallLay: L.PLASTER, y0: b.y, fascia: C(0xe6dfd0), slope: 1.05, over: 0.35, max: 9, gable: true, maxW: 40 }) || flatRoof(gb, b.R, y, L.SLATE, look.col); if (b.area < 110) return;
  const r = b.R[0], i = b.main, a = r[i], c = r[(i + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / l, uz = (c[1] - a[1]) / l, w = clamp(Math.sqrt(b.area) * 0.11, 1.5, 3.4); if (l < w * 2.2) return; // a torony a főhomlokzat vonalában áll
  const x = (a[0] + c[0]) / 2 + uz * (w + 0.05), z = (a[1] + c[1]) / 2 - ux * (w + 0.05), h = top * 1.55 + w * 2, y1 = b.y + h, cop = C(pick([0x6f9a88, 0x54605f, 0x7a4a3a], b.sd * 5)), P = (e, f, k, q) => [x + ux * w * e * k - uz * w * f * k, q, z + uz * w * e * k + ux * w * f * k];
  gb.box(x, y - 0.5, z, w, w, y1, ux, uz, L.PLASTER, col); const nx = -uz, nz = ux, win = (dx, dz, sx, sz) => { const o = [x + dx * (w + 0.03), z + dz * (w + 0.03)], T = (e, q) => [o[0] + sx * e, q, o[1] + sz * e]; gb.quad(T(-0.5, y1 - 3.4), T(0.5, y1 - 3.4), T(0.5, y1 - 1.2), T(-0.5, y1 - 1.2), L.WIN, WHITE, [0.25, 0.25, 0.5, 0.5], 3); }; win(nx, nz, ux, uz); win(-nx, -nz, -ux, -uz); win(ux, uz, -nx, -nz); win(-ux, -uz, nx, nz);
  gb.box(x, y1, z, w + 0.2, w + 0.2, y1 + 0.35, ux, uz, L.PLASTER, C(0xf4f0e6)); const cor = [[-1, 1], [1, 1], [1, -1], [-1, -1]], pr = b.sd < 0.5 ? [[1.05, 0.35], [0, w * 4.4]] : [[1.05, 0.35], [0.95, w * 0.7], [0.55, w * 1.25], [0.42, w * 1.9], [0.3, w * 2.1], [0, w * 3.6]];
  for (let j = 0; j < pr.length - 1; j++) for (let k = 0; k < 4; k++) { const [e, f] = cor[k], [g, m] = cor[(k + 1) % 4], q = pr[j], s = pr[j + 1]; if (s[0]) gb.quad(P(e, f, q[0], y1 + q[1]), P(g, m, q[0], y1 + q[1]), P(g, m, s[0], y1 + s[1]), P(e, f, s[0], y1 + s[1]), L.PLAIN, cop); else gb.tri(P(e, f, q[0], y1 + q[1]), P(g, m, q[0], y1 + q[1]), P(0, 0, 0, y1 + s[1]), L.PLAIN, cop); }
  const t = y1 + pr[pr.length - 1][1]; gb.box(x, t - 0.2, z, 0.05, 0.05, t + 1.5, ux, uz, L.PLAIN, C(0xc9a94a)); gb.box(x, t + 0.8, z, 0.4, 0.05, t + 0.92, ux, uz, L.PLAIN, C(0xc9a94a));
}
