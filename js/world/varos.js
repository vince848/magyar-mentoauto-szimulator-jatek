// Valódi városi tárgyak a térképadatokból: fák, lámpák, padok, kukák, megállók, tűzcsapok, kerítések, falak, villanyoszlopok…
import * as THREE from 'three';
import { TILE } from '../config.js';
import { WORLD } from './mapdata.js';
import { L } from './textures.js';
import { UT } from './boltok.js';
import { rgb } from './geobuilder.js';
import { Packs, reader, shorts, starts } from './darab.js';
import { deckOver, wallNear, freeRadius, CROWN } from './props.js';
import { SPECIES } from './treegen.js';
import { FURN, cell } from './utcakep.js';
import { SpatialHash, circleOBB, makeOBB, clamp, lerp, hash2 } from '../core/utils.js';
import * as LISTA from '../../data/var/lista.js';

/** Pontszerű tárgyak: a tools/budapest/targyak.py sorrendje. */
export const T = Object.fromEntries(['FA', 'FENYO', 'OSZLOPOS', 'NYIR', 'BOKOR', 'LAMPA', 'PARKLAMPA', 'FUGGO', 'PAD', 'KUKA', 'TUZCSAP', 'MEGALLO', 'VARO', 'IVOKUT', 'POLLER', 'KAPU', 'POSTALADA', 'BRINGA', 'OSZLOP', 'TAVVEZETEK', 'MUNKA', 'SZOBOR', 'SZOKOKUT', 'SZEKRENY', 'TOLTO', 'TABLA', 'AUTOMATA', 'JEGY', 'SZELEKTIV', 'SOROMPO', 'BUBI', 'TELEFON', 'ORA', 'ZASZLO', 'TORONY', 'KIALLO'].map((k, i) => [k, i]));
/** Vonalak: rács, drótháló, beton, deszka, fal, sövény, támfal, szalagkorlát, vezeték, nagyfeszültség, kötél. */
export const V = { RACS: 0, DROT: 1, BETON: 2, DESZKA: 3, FAL: 4, SOVENY: 5, TAMFAL: 6, KORLAT: 7, VEZETEK: 8, NAGYFESZ: 9, KOTEL: 10 };
const CELL = 16, N = TILE / CELL, WHITE = [1, 1, 1], C = rgb;

class Chunk {
  constructor({ P }) {
    this.P = P; const tc = P.tc, s = (this.t0 = new Uint32Array(tc.length + 1)); for (let i = 0; i < tc.length; i++) s[i + 1] = s[i] + tc[i]; this.tr = shorts(P.tr);
    this.p0 = starts(shorts(P.pn)); this.px = shorts(P.px); this.pz = shorts(P.pz); this.l0 = starts(shorts(P.ln)); const n = P.lk.length, v = (this.v0 = starts(P.lv)), X = (this.X = new Int16Array(v[n])), Z = (this.Z = new Int16Array(v[n])), lx = reader(P.lx), lz = reader(P.lz);
    for (let i = 0; i < n; i++) { let x = 0, z = 0; for (let k = v[i]; k < v[i + 1]; k++) { x += lx(); z += lz(); X[k] = x; Z[k] = z; } } P.lx = P.lz = P.tr = null;
  }
}

export class City {
  constructor(world) { this.world = world; this.packs = new Packs('var', LISTA, (d) => new Chunk(d)); this.fences = new SpatialHash(16); this.done = new Set(); this.pts = new Map(); }
  /** A csempe tárgyai fajtánként: Map(fajta → [{x, z, a, h}]). */
  points(ix, iz) {
    const key = ix * 1000 + iz; let M = this.pts.get(key); if (M) return M; const q = this.packs.at(ix, iz); if (!q) return new Map(); M = new Map(); this.pts.set(key, M); const [c, k] = q, P = c.P, ox = WORLD.minX + ix * TILE, oz = WORLD.minZ + iz * TILE;
    for (let i = c.p0[k]; i < c.p0[k + 1]; i++) { const t = P.pt[i]; if (!M.has(t)) M.set(t, []); M.get(t).push({ x: ox + c.px[i] / 10, z: oz + c.pz[i] / 10, a: (P.pa[i] / 256) * Math.PI * 2, h: P.ph[i] }); } return M;
  }
  /** A csempe és szomszédai egy fajtája. */
  around(ix, iz, ...K) { const out = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const M = this.points(ix + a, iz + b); for (const k of K) if (M.has(k)) out.push(...M.get(k)); } return out; }

  /** Vonalak: {k, h (m, 0: szokásos), p: [[x, z], …]}. Az útra lógó darabok a járda külső szélére húzódnak. */
  lines(ix, iz) {
    const q = this.packs.at(ix, iz), out = []; if (!q) return out; const [c, k] = q, ox = WORLD.minX + ix * TILE, oz = WORLD.minZ + iz * TILE;
    for (let i = c.l0[k]; i < c.l0[k + 1]; i++) { const t = c.P.lk[i], p = []; for (let v = c.v0[i]; v < c.v0[i + 1]; v++) p.push([ox + c.X[v] / 10, oz + c.Z[v] / 10]); if (t !== V.VEZETEK && t !== V.NAGYFESZ) for (const a of p) { const s = this.settle(a[0], a[1], (e, l) => e.spec.half + (l > 0 ? e.spec.walk : e.spec.wl || 0) + 0.12, 3.2); if (s) { a[0] = s.x; a[1] = s.z; } } out.push({ k: t, h: c.P.lh[i] / 10, p }); } return out;
  }

  /**
   * Az útpályára lógó pont a szélére kerül. reach(e, lat): mekkora sávot kell szabadon hagyni a tengelytől; max: a legnagyobb elmozdulás.
   * Vissza: {x, z, moved} vagy null, ha nem fér el.
   */
  settle(x, z, reach, max) {
    const net = this.world.net, x0 = x, z0 = z; for (let round = 0; round < 3; round++) {
      let deep = 0.02, nx = 0, nz = 0; net.hash.query(x - 1, z - 1, x + 1, z + 1, ({ e, i }) => { if (e.flag[i] || e.flag[i + 1]) return; const ax = e.X[i], az = e.Z[i], dx = e.X[i + 1] - ax, dz = e.Z[i + 1] - az, l2 = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), u = x - ax - dx * t, v = z - az - dz * t, d = Math.hypot(u, v), g = reach(e, v * dx - u * dz) - d; if (g > deep && d > 0.05) { deep = g; nx = u / d; nz = v / d; } });
      if (!nx && !nz) return { x, z, moved: round > 0 }; x += nx * (deep + 0.02); z += nz * (deep + 0.02); if (Math.hypot(x - x0, z - z0) > max) return null;
    }
    return { x, z, moved: true };
  }
  /** Tárgy helye és magassága: úttestre, sínre, falba nem kerülhet. */
  place(x, z, r, max = 2.6, walls = true) {
    const w = this.world, s = this.settle(x, z, (e) => e.spec.half + r, max); if (!s) return null; const o = w.ground(s.x, s.z, w.geo.groundAt(s.x, s.z), {}); if (o.type === 'road' || o.type === 'lot' || w.geo.shoreAt(s.x, s.z) < -1) return null;
    if ((w.net.tram && w.net.tram.nearest(s.x, s.z, 1.35 + r, o.y)) || (walls && wallNear(w, s.x, s.z, r)) || (w.rails && w.rails.near(s.x, s.z, 1.9 + r))) return null; return { x: s.x, z: s.z, y: o.y, type: o.type, near: o.near };
  }

  /** Fák egy csempén, lépésekben: a légi felmérésből való koronák és az egyenként felvett fák. */
  *trees(t, density) {
    const w = this.world, { geo, net } = w, q = this.packs.at(t.ix, t.iz), out = []; if (!q) return out; const [c, k] = q, base = k * N * N; let n = 0;
    const lots = w.lotAreas.filter((l) => Math.hypot(l.x - t.cx, l.z - t.cz) < l.r + TILE * 0.75), fence = (x, z) => w.barriers.query(x - 0.4, z - 0.4, x + 0.4, z + 0.4, (o) => (o.kind !== 'wall' && circleOBB(x, z, 0.35, o) ? true : undefined));
    const add = (x, z, h, kind, wide, u) => {
      if (kind !== 5 && geo.plaza && geo.plaza(x, z) > 0.4 && h < 4) return; const s = this.settle(x, z, (e) => e.spec.half + 0.55, 3.4); if (!s) return; ({ x, z } = s); if (geo.shoreAt(x, z) < 0.5 || lots.some((l) => circleOBB(x, z, 0.8, l)) || w.padHash.query(x - 1, z - 1, x + 1, z + 1, (o) => (circleOBB(x, z, 0.5, o) ? true : undefined)) || fence(x, z)) return;
      const g = w.ground(x, z, geo.groundAt(x, z), {}); if (g.type === 'road' || g.type === 'lot' || g.type === 'water' || (net.tram && net.tram.nearest(x, z, 1.7, g.y)) || (w.rails && w.rails.near(x, z, 2.6))) return; const y = g.y - 0.02, rot = u * 6.28, hk = 0.95 + ((u * 13) % 1) * 0.14;
      if (kind === 5) { if (!wallNear(w, x, z, 0.7)) out.push({ k: 5, x, y, z, s: clamp(h / 1.7, 0.6, 1.5), r: rot, hk }); return; }
      if (deckOver(net, x, z, y, 1.6)) return; h = Math.min(h, 25); let o = h / SPECIES[kind].size / hk, hk2 = hk; const R = freeRadius(w, x, z, CROWN[kind] * o * 0.85); if (R < 0.9) return; if (R < CROWN[kind] * o * 0.8 && kind !== 1 && kind !== 2) { kind = 3; o = clamp(R / (CROWN[3] * 0.8), 0.42, h / SPECIES[3].size); hk2 = clamp(h / SPECIES[3].size / o, 1, 1.75); }
      out.push({ k: kind, x, y, z, s: o, r: rot, hk: hk2, street: g.type === 'walk' });
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const id = base + j * N + i; for (let v = c.t0[id]; v < c.t0[id + 1]; v++) {
        const b = c.tr[v], x = t.x0 + i * CELL + ((b & 31) + 0.5) / 2, z = t.z0 + j * CELL + (((b >> 5) & 31) + 0.5) / 2, u = hash2(x * 2, z * 2); if (u > density) continue; const h = 3 + ((b >> 10) & 15) * 2 + ((u * 7) % 1) * 1.6 - 0.8, wide = (b >> 14) & 1, m = (u * 31) % 1;
        add(x, z, h, b >> 15 ? 1 : h < 3.6 && m < 0.5 ? 5 : wide ? (h > 11 && m < 0.4 ? 6 : 0) : m < 0.5 ? 3 : m < 0.68 ? 4 : 0, wide, u); if (++n % 24 === 0) yield;
      }
    }
    const M = this.points(t.ix, t.iz); for (const [kind, sp] of [[T.FA, -1], [T.FENYO, 1], [T.OSZLOPOS, 2], [T.NYIR, 4], [T.BOKOR, 5]]) for (const a of M.get(kind) || []) { const u = hash2(a.x * 3, a.z * 3), h = sp === 5 ? 1.5 : Math.max(2.5, a.h / 4); add(a.x, a.z, h, sp >= 0 ? sp : h > 13 && u < 0.35 ? 6 : u < 0.6 ? 0 : 3, 1, u); if (++n % 24 === 0) yield; }
    return out;
  }

  /** A felmért lámpák: {x, y, z, r (a kar iránya), gy, nx, nz (a fényfolt síkja), k: 0 út menti, 1 parki, 2 függő, 3 magas, s: magasság} */
  lamps(t) {
    const M = this.points(t.ix, t.iz), w = this.world, { net, geo } = w, out = [];
    for (const [kind, k] of [[T.LAMPA, 0], [T.PARKLAMPA, 1], [T.FUGGO, 2], [T.TORONY, 3]]) for (const a of M.get(kind) || []) {
      const h = a.h / 4 || [7.4, 4.2, 7, 18][k], tall = clamp(h / 7.4, 0.55, 1.6); let q = net.nearest(a.x, a.z, 14); if (q && q.flag === 2) q = null;
      if (k === 2) { if (q) out.push({ x: a.x, z: a.z, y: q.y, r: a.a, gy: q.y + 0.08, nx: 0, nz: 0, k, s: h }); continue; }
      if (q && q.flag === 1 && Math.abs(q.d - q.e.spec.half) < 3.5) { const l = Math.sign(q.lat) || 1, p = net.pose(q.e, 1, q.s, l * (q.e.spec.half + 0.4)); out.push({ x: p.x, y: p.y, z: p.z, r: Math.atan2(p.tz * l, -p.tx * l), gy: p.y + 0.08, nx: 0, nz: 0, k: 0, s: tall }); continue; } // hídon
      const p = this.place(a.x, a.z, 0.35, 3); if (!p || w.barriers.query(p.x - 0.2, p.z - 0.2, p.x + 0.2, p.z + 0.2, (o) => (o.kind !== 'wall' && circleOBB(p.x, p.z, 0.15, o) ? true : undefined)) || deckOver(net, p.x, p.z, p.y, 0.4)) continue;
      if (k === 0 && q && q.d < q.e.spec.half + 9) { const l = Math.sign(q.lat) || 1, pp = net.pose(q.e, 1, q.s, 0), y = (d) => net.pose(q.e, 1, clamp(q.s + d, 0, q.e.len), 0).y, sl = (y(8) - y(-8)) / 16, tx = pp.tx, tz = pp.tz, y0 = pp.y; let top = -1e9; for (const d of [-8, -4, 0, 4, 8]) top = Math.max(top, y(d) - sl * d); out.push({ ...p, r: Math.atan2(tz * l, -tx * l), gy: Math.max(top, y0) + (q.e.spec.walk ? 0.2 : 0.06), nx: -sl * tx, nz: -sl * tz, k: 0, s: tall }); } else {
        const g = (x, z) => geo.groundAt(p.x + x, p.z + z), sx = (g(5, 0) - g(-5, 0)) / 10, sz = (g(0, 5) - g(0, -5)) / 10; out.push({ ...p, r: a.a, gy: Math.max(p.y, g(0, 0), (g(5, 0) + g(-5, 0)) / 2, (g(0, 5) + g(0, -5)) / 2) + 0.12, nx: -sx, nz: -sz, k: k === 3 ? 3 : 1, s: k === 3 ? h : clamp(h, 3.2, 6.5) }); }
    } return out;
  }

  /** Van-e felmért kerítés vagy fal a pont közelében? */
  fenceNear(x, z, r) { return !!this.fences.query(x - r, z - r, x + r, z + r, (s) => { const dx = s.bx - s.ax, dz = s.bz - s.az, t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < r ? true : undefined; }); }

  /** Kerítések, falak, vezetékek előkészítése: ütközők, és mi hol épül. A csempe előkészítésekor egyszer fut. */
  *prepare(t) {
    const w = this.world, { net, geo } = w, key = t.ix * 1000 + t.iz; if (this.done.has(key)) return; this.done.add(key); t.nets = []; let n = 0;
    const cut = (x, z, y) => { const a = net.nearest(x, z, 13, y); return (a && !a.flag && a.d < a.e.spec.half + 0.4) || (a && !a.flag && (w._area(x, z, y, a.e, {}) || {}).type === 'road') || (net.tram && !!net.tram.nearest(x, z, 1.5, y)) || (w.rails && w.rails.near(x, z, 1.9)); };
    for (const l of this.lines(t.ix, t.iz)) {
      if (l.k === V.VEZETEK || l.k === V.NAGYFESZ) { this._wire(t, l); continue; } const H = l.h || [1.5, 1.7, 2, 1.7, 2, 1.25, 1.1, 0.75][l.k], solid = l.k === V.BETON || l.k === V.DESZKA || l.k === V.FAL || l.k === V.SOVENY || l.k === V.TAMFAL, P = [];
      for (let i = 0; i < l.p.length - 1; i++) { const [a, b] = l.p[i], [c, d] = l.p[i + 1], m = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 5)); for (let k = i ? 1 : 0; k <= m; k++) { const x = lerp(a, c, k / m), z = lerp(b, d, k / m); P.push([x, geo.groundAt(x, z), z]); } if (++n % 10 === 0) yield; }
      let run = []; const flush = () => { if (run.length > 1) { const R = run; if (solid) t.items.push((gb) => band(gb, R, l.k, H)); else t.nets.push({ k: l.k, h: H, P: R }); } run = []; };
      for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1], x = (A[0] + B[0]) / 2, z = (A[2] + B[2]) / 2, y = (A[1] + B[1]) / 2, L_ = Math.hypot(B[0] - A[0], B[2] - A[2]); if (L_ < 0.05) continue; if (cut(x, z, y) || cut(A[0], A[2], y) || cut(B[0], B[2], y) || geo.shoreAt(x, z) < -2) { flush(); continue; } if (!run.length) run.push(A); run.push(B); w.barrier(x, z, L_ / 2, solid ? 0.12 : 0.05, (B[0] - A[0]) / L_, (B[2] - A[2]) / L_, y, 'wall'); this.fences.insert({ ax: A[0], az: A[2], bx: B[0], bz: B[2] }, Math.min(A[0], B[0]), Math.min(A[2], B[2]), Math.max(A[0], B[0]), Math.max(A[2], B[2])); if (++n % 12 === 0) yield; }
      flush();
    }
    yield;
  }
  /** Szabadvezeték: az oszlopok között belógó sodronyok. */
  _wire(t, l) {
    const { geo } = this.world, big = l.k === V.NAGYFESZ, top = big ? 26 : 7.6, sag = big ? 4.5 : 0.7, off = big ? [-6, -3.4, 3.4, 6] : [-0.7, -0.25, 0.25, 0.7], col = C(0x2b2e31), P = l.p.map(([x, z]) => [x, geo.groundAt(x, z) + top, z]);
    for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1], d = Math.hypot(B[0] - A[0], B[2] - A[2]); if (d < 4) continue; const ux = -(B[2] - A[2]) / d, uz = (B[0] - A[0]) / d, n = big ? 8 : 4, emit = (gb) => { for (const o of off) { let p = null; for (let k = 0; k <= n; k++) { const f = k / n, q = [lerp(A[0], B[0], f) + ux * o, lerp(A[1], B[1], f) - sag * 4 * f * (1 - f) * Math.min(1, d / (big ? 250 : 40)) + (big && Math.abs(o) < 5 ? 4 : 0), lerp(A[2], B[2], f) + uz * o]; if (p) gb.beam(p, q, big ? 0.03 : 0.011, col); p = q; } } }; if (big) t.items.push(emit); else this.world._cell({ x: (A[0] + B[0]) / 2, z: (A[2] + B[2]) / 2, emit }, this.world.tileAt((A[0] + B[0]) / 2, (A[2] + B[2]) / 2) || t); }
  }
  /** Átlátszó kerítések (rács, drótháló, korlát) egy csempén, egyetlen rajzolásban. */
  netMesh(t) {
    if (!(t.nets && t.nets.length) && !t.glass) return null; const p = [], uv = [], c = [], ix = []; let n = 0; const TONE = [[0.05, 0.06, 0.06], [0.2, 0.22, 0.22]], TINT = [[0.05, 0.12, 0.07], [0.04, 0.05, 0.05], [0.09, 0.09, 0.08], [0.16, 0.16, 0.15]];
    for (const { k, h, P } of t.nets || []) {
      const v0 = k === V.DROT ? 0.505 : k === V.KORLAT ? 0.34 : 0.005, v1 = k === V.DROT ? 0.995 : k === V.KORLAT ? 0.495 : 0.33, col = k === V.RACS ? TINT[Math.floor(hash2(P[0][0], P[0][2]) * 4)] : k === V.KORLAT ? [0.5, 0.52, 0.53] : TONE[1]; let s = 0;
      for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1], l = Math.hypot(B[0] - A[0], B[2] - A[2]), u0 = s / 2.5, u1 = (s + l) / 2.5; s += l; for (const [q, y, u, v] of [[A, -0.1, u0, v0], [B, -0.1, u1, v0], [B, h, u1, v1], [A, h, u0, v1]]) { p.push(q[0] - t.cx, q[1] + y, q[2] - t.cz); uv.push(u, v); c.push(...col, 1); } ix.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
    }
    for (const q of t.glass || []) { for (const a of q) { p.push(a[0] - t.cx, a[1], a[2] - t.cz); uv.push(0.5, 0.45); c.push(0.3, 0.42, 0.45, 0.34); } ix.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(ix, 1) : new THREE.Uint16BufferAttribute(ix, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, (netMat ||= netMaterial())); m.renderOrder = 1; return m;
  }

  /** Utcabútorok, oszlopok, szobrok: a kicsik a közeli mezőkbe, a magasak a csempébe. Egyszer fut. */
  *furniture(t) {
    const w = this.world, M = this.points(t.ix, t.iz); let n = 0;
    for (const [k, F] of ITEMS) for (const a of M.get(k) || []) {
      if (++n % 12 === 0) yield; const p = this.place(a.x, a.z, F.r, F.max ?? 2.6, F.wall !== false); if (!p) continue; if (F.r > 0.2 && w.treeSolids.query(p.x - F.r, p.z - F.r, p.x + F.r, p.z + F.r, (o) => (circleOBB(p.x, p.z, F.r * 0.8, o) ? true : undefined))) continue;
      const f = [Math.sin(a.a), Math.cos(a.a)], r = [f[1], -f[0]], id = Math.floor(hash2(a.x * 7, a.z * 7) * 1e4), emit = (gb) => F.f(gb, p.x, p.y, p.z, f, r, a.h, id, w); if (F.body !== 0) { const [hl, hw] = F.box ? F.box(a.h) : [F.body || F.r, F.body || F.r]; w.barrier(p.x, p.z, hl, hw, r[0], r[1], p.y, 'pole'); }
      if (F.glass) { const g = F.glass(at(p.x, p.y, p.z, f, r), a.h, (P) => shelterFits(w, P, p.y)); if (g.length) (t.glass ||= []).push(...g); }
      if (F.far) t.items.push(emit); else w._cell({ x: p.x, z: p.z, emit }, t);
    }
  }
}

// ───────── kerítések ─────────
let netMat = null;
function netMaterial() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.clearRect(0, 0, S, S); g.fillStyle = g.strokeStyle = '#fff'; const Y = (v) => S - v * S;
  // alsó harmad: pálcás rács; 0,34–0,5: szalagkorlát; felső fél: drótháló oszlopokkal (2,5 m széles minta)
  for (let i = 0; i < 20; i++) g.fillRect((i * S) / 20 + 9, Y(0.325), 5, S * 0.32); for (const v of [0.04, 0.3]) g.fillRect(0, Y(v + 0.012), S, 8); g.fillRect(0, Y(0.33), 14, S * 0.33);
  g.fillRect(0, Y(0.485), S, S * 0.075); g.fillRect(0, Y(0.485), 22, S * 0.145);
  g.lineWidth = 2; g.save(); g.beginPath(); g.rect(0, 0, S, S / 2 - 2); g.clip(); for (let i = -32; i < 64; i++) { g.beginPath(); g.moveTo(i * 16, S / 2); g.lineTo(i * 16 + S / 2, 0); g.moveTo(i * 16, 0); g.lineTo(i * 16 + S / 2, S / 2); g.globalAlpha = 0.75; g.stroke(); } g.globalAlpha = 1; g.fillRect(0, 0, 12, S / 2); g.fillRect(0, 3, S, 6); g.restore();
  const x = new THREE.CanvasTexture(c); x.wrapS = THREE.RepeatWrapping; x.anisotropy = 8; x.premultiplyAlpha = false; return new THREE.MeshLambertMaterial({ alphaMap: alphaOf(x), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}
/** Az alphaMap a zöld csatornát olvassa: fekete alapra rajzolt másolat kell. */
function alphaOf(t) { const s = t.image, c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(s, 0, 0); const x = new THREE.CanvasTexture(c); x.wrapS = THREE.RepeatWrapping; x.anisotropy = 8; return x; }

/** Tömör kerítés, fal, sövény a terep vonalán. */
function band(gb, P, k, H) {
  const id = hash2(P[0][0] * 3, P[0][2] * 3), hw = k === V.SOVENY ? 0.38 : k === V.FAL ? 0.14 : k === V.TAMFAL ? 0.2 : 0.06, [lay, col] = k === V.SOVENY ? [L.HEDGE, WHITE] : k === V.DESZKA ? [L.WOOD, C(0x9a7650)] : k === V.BETON ? [L.CONCRETE, C(0xbdb9b0)] : k === V.TAMFAL ? [L.STONE, C(0xc2b8a5)] : id < 0.35 ? [L.BRICKS, WHITE] : id < 0.6 ? [L.STONE, C(0xcabfa9)] : [L.PLASTER, C(0xd8cfbb)], cap = k === V.FAL ? 0.07 : 0; let s = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const A = P[i], B = P[i + 1], l = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, nx = -((B[2] - A[2]) / l), nz = (B[0] - A[0]) / l, q = (p, o, y) => [p[0] + nx * o, p[1] + y, p[2] + nz * o], u0 = s / 4, u1 = (s + l) / 4; s += l; const lo = k === V.TAMFAL ? -1.4 : -0.4;
    gb.quad(q(A, hw, lo), q(B, hw, lo), q(B, hw, H), q(A, hw, H), lay, col, [u0, 0, u1, (H - lo) / 4]); gb.quad(q(B, -hw, lo), q(A, -hw, lo), q(A, -hw, H), q(B, -hw, H), lay, col, [u1, 0, u0, (H - lo) / 4]); const c = hw + cap; gb.quad(q(A, c, H), q(B, c, H), q(B, -c, H), q(A, -c, H), k === V.FAL ? L.CONCRETE : lay, k === V.FAL ? C(0xb9b2a4) : col, [u0, 0, u1, 0.1]);
    if (cap) for (const d of [1, -1]) { const a = d > 0 ? A : B, b = d > 0 ? B : A; gb.quad(q(a, c * d, H - 0.07), q(b, c * d, H - 0.07), q(b, c * d, H), q(a, c * d, H), L.CONCRETE, C(0xa9a294)); }
    for (const [p, d] of [[A, -1], [B, 1]]) if (d < 0 ? i === 0 : i === P.length - 2) { const a = q(p, hw * -d, lo), b = q(p, hw * d, lo); gb.quad(d > 0 ? b : b, d > 0 ? a : a, q(p, hw * -d, H), q(p, hw * d, H), lay, col, [0, 0, hw / 2, (H - lo) / 4]); }
  }
}

// ───────── tárgyak ─────────
// f: amerre a tárgy néz, r: jobbra
const shelterFits = (w, P, y) => [-1.6, 0, 1.6].every((u) => { const q = P(u, -1.7, 0); return !wallNear(w, q[0], q[2], 0.75) && w.ground(q[0], q[2], y, {}).type !== 'road'; });
const STEEL = C(0x8d9498), DARK = C(0x24282b), RED = C(0xb3201f), CONC = C(0xa9a69e), GREEN = C(0x2b5a3a), BLUE = C(0x1f5fa8), BRONZE = C(0x4b4a3a), YEL = C(0xe7b32a);
const at = (x, y, z, f, r) => (u, v, h) => [x + r[0] * u + f[0] * v, y + h, z + r[1] * u + f[1] * v];
/** Tábla: két oldalról látszó lap a megadott mező képével vagy színnel. */
const panel = (g, P, u0, u1, h0, h1, v, lay, col, uv) => { g.quad(P(u1, v, h0), P(u0, v, h0), P(u0, v, h1), P(u1, v, h1), lay, col, uv); g.quad(P(u0, v - 0.03, h0), P(u1, v - 0.03, h0), P(u1, v - 0.03, h1), P(u0, v - 0.03, h1), lay, col, uv); };
const box = (g, P, f, r, u, v, h0, h1, hl, hw, lay, col, o) => { const c = P(u, v, h0); g.box(c[0], c[1], c[2], hl, hw, c[1] + h1 - h0, r[0], r[1], lay, col, o); };
const ITEMS = new Map([
  [T.PAD, { r: 0.55, body: 0.4, f(g, x, y, z, f, r) { FURN.pad(g, x, y, z, r[0], r[1], -f[0], -f[1]); } }],
  [T.KUKA, { r: 0.3, body: 0.2, f(g, x, y, z) { FURN.kuka(g, x, y, z); } }],
  [T.TUZCSAP, { r: 0.18, f(g, x, y, z, f, r, h, id) { const c = id % 3 ? RED : C(0x9c2a22); g.cyl(x, y - 0.1, z, 0.13, 0.13, y + 0.12, 10, L.PLAIN, DARK); g.cyl(x, y + 0.12, z, 0.085, 0.08, y + 0.86, 10, L.PLAIN, c); g.cyl(x, y + 0.78, z, 0.11, 0.11, y + 0.84, 10, L.PLAIN, STEEL, { cap: true }); g.dome(x, y + 0.86, z, 0.1, 0.1, 10, L.PLAIN, c, 3); const P = at(x, y, z, f, r); for (const s of [-1, 1]) g.beam(P(s * 0.05, 0, 0.6), P(s * 0.19, 0, 0.6), 0.05, STEEL); g.beam(P(0, 0.05, 0.45), P(0, 0.2, 0.45), 0.06, STEEL); } }],
  [T.IVOKUT, { r: 0.35, f(g, x, y, z, f, r) { const c = C(0x1f58a5), P = at(x, y, z, f, r); g.cyl(x, y, z, 0.17, 0.15, y + 0.3, 12, L.PLAIN, c); g.cyl(x, y + 0.3, z, 0.12, 0.11, y + 1.02, 12, L.PLAIN, c); g.cyl(x, y + 1.02, z, 0.15, 0.15, y + 1.08, 12, L.PLAIN, c, { cap: true }); g.dome(x, y + 1.08, z, 0.13, 0.14, 10, L.PLAIN, c, 3); g.beam(P(0, 0.1, 0.82), P(0, 0.27, 0.76), 0.025, c); g.beam(P(0.1, 0, 0.95), P(0.3, 0, 0.78), 0.018, c); box(g, P, f, r, 0, 0.42, -0.02, 0.05, 0.22, 0.22, L.CONCRETE, WHITE); } }],
  [T.POLLER, { r: 0.12, f(g, x, y, z) { g.cyl(x, y - 0.1, z, 0.06, 0.06, y + 0.85, 8, L.PLAIN, C(0x2e3336)); g.dome(x, y + 0.85, z, 0.075, 0.08, 8, L.PLAIN, C(0x2e3336), 3); g.cyl(x, y + 0.66, z, 0.064, 0.064, y + 0.74, 8, L.PLAIN, C(0xe5e5e0)); } }],
  [T.KAPU, { r: 0.1, body: 0, wall: false, max: 0.6, f(g, x, y, z, f, r) { const P = at(x, y, z, f, r); for (const s of [-1, 1]) box(g, P, f, r, s * 0.62, 0, -0.2, 1.85, 0.05, 0.05, L.PLAIN, DARK); for (const h of [0.12, 1.55]) g.beam(P(-0.58, 0, h), P(0.58, 0, h), 0.02, DARK); for (let i = -4; i <= 4; i++) g.beam(P(i * 0.13, 0, 0.12), P(i * 0.13, 0, 1.7), 0.009, DARK); } }],
  [T.POSTALADA, { r: 0.3, f(g, x, y, z, f, r) { const P = at(x, y, z, f, r); box(g, P, f, r, 0, 0, 0, 0.62, 0.05, 0.05, L.PLAIN, STEEL); box(g, P, f, r, 0, 0, 0.6, 1.36, 0.25, 0.17, L.PLAIN, C(0xc4202a)); panel(g, P, -0.16, 0.16, 1.16, 1.2, 0.18, L.PLAIN, DARK); panel(g, P, -0.17, 0.17, 0.78, 1.04, 0.178, L.PLAIN, C(0xf0e6d0)); } }],
  [T.BRINGA, { r: 0.7, box: (h) => [Math.min(6, h * 0.22), 0.5], f(g, x, y, z, f, r, h, id) { const n = Math.min(8, Math.max(1, Math.round(h / 4))); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 1.9; FURN.bringa(g, x + r[0] * u, y, z + r[1] * u, r[0], r[1], f[0], f[1], id + i * 3); } } }],
  [T.SZEKRENY, { r: 0.5, box: () => [0.48, 0.2], f(g, x, y, z, f, r) { FURN.szekreny(g, x, y, z, r[0], r[1], f[0], f[1]); } }],
  [T.JEGY, { r: 0.25, f(g, x, y, z, f, r) { FURN.ora(g, x, y, z, r[0], r[1], f[0], f[1]); } }],
  [T.MEGALLO, { r: 0.2, body: 0.08, glass: (P, h, fits) => (h & 1 && fits(P) ? [[-1.9, 1.9]].map(([a, b]) => [P(a, -2.35, 0.25), P(b, -2.35, 0.25), P(b, -2.35, 2.25), P(a, -2.35, 2.25)]) : []), f(g, x, y, z, f, r, h, id, w) {
    const P = at(x, y, z, f, r); g.cyl(x, y - 0.1, z, 0.04, 0.04, y + 2.95, 8, L.PLAIN, STEEL); panel(g, P, 0.05, 0.62, 2.35, 2.92, 0.02, L.PLAIN, BLUE); panel(g, P, 0.16, 0.51, 2.47, 2.8, 0.03, L.PLAIN, WHITE); panel(g, P, 0.2, 0.47, 2.55, 2.72, 0.04, L.PLAIN, BLUE); panel(g, P, 0.05, 0.62, 1.95, 2.31, 0.02, L.PLAIN, YEL); panel(g, P, -0.02, 0.4, 0.95, 1.55, 0.05, L.UTCA, WHITE, cell(UT.TIMES)); if (!(h & 1)) return;
    // váró: a járda külső széle felé, háttal a háznak
    if (!shelterFits(w, P, y)) return; const G = C(0x3b4348), S = (u, v, k) => P(u, v - 1.7, k); for (const u of [-1.9, 1.9]) for (const v of [-0.65, 0.55]) { const a = S(u, v, 0); g.cyl(a[0], y - 0.2, a[2], 0.04, 0.04, y + 2.4, 6, L.PLAIN, G); }
    { const c = S(0, 0, 2.4); g.box(c[0], c[1], c[2], 2.1, 0.85, c[1] + 0.09, r[0], r[1], L.PLAIN, G, { bottom: true }); } for (const u of [-0.65, 0.65]) g.beam(S(u, -0.65, 0.2), S(u, -0.65, 2.4), 0.02, G); for (const k of [0.25, 2.25]) g.beam(S(-1.9, -0.65, k), S(1.9, -0.65, k), 0.02, G);
    { const c = S(-0.2, -0.35, 0.46); g.box(c[0], c[1], c[2], 1.2, 0.18, c[1] + 0.05, r[0], r[1], L.WOOD, C(0x8a5d36), { bottom: true }); for (const u of [-1.2, 0.8]) g.beam(S(u, -0.35, 0), S(u, -0.35, 0.46), 0.03, G); } const e = S(1.9, -0.05, 0.4); g.box(e[0], e[1], e[2], 0.06, 0.55, e[1] + 1.75, r[0], r[1], L.PLAIN, G); for (const [d, s] of [[0.07, 1], [-0.07, -1]]) g.quad(S(1.9 + d, -0.55 * s, 0.5), S(1.9 + d, 0.45 * s, 0.5), S(1.9 + d, 0.45 * s, 2.05), S(1.9 + d, -0.55 * s, 2.05), L.UTCA, WHITE, cell([UT.POSTER1, UT.POSTER2, UT.POSTER3, UT.POSTER4][id % 4]));
  } }],
  [T.OSZLOP, { r: 0.2, body: 0.14, far: true, max: 3, f(g, x, y, z, f, r, h) { const H = clamp(h / 4 || 8, 6.5, 12); g.box(x, y - 0.6, z, 0.13, 0.1, y + H, r[0], r[1], L.CONCRETE, CONC); const P = at(x, y, z, f, r), k = Math.min(H, 8) - 0.42; g.beam(P(-0.85, 0, k), P(0.85, 0, k), 0.045, CONC); for (const u of [-0.7, -0.25, 0.25, 0.7]) g.beam(P(u, 0, k), P(u, 0, k + 0.17), 0.03, C(0x6e4a35)); } }],
  [T.TAVVEZETEK, { r: 0.9, body: 1.6, far: true, max: 6, f(g, x, y, z, f, r, h) {
    const H = clamp(h / 4 || 32, 22, 48), P = at(x, y, z, f, r), c = C(0x8b9296), W = (k) => lerp(2.6, 0.45, Math.min(1, k / 0.72)), lv = [0, 0.16, 0.32, 0.46, 0.58, 0.72, 0.86, 1]; for (let i = 0; i < lv.length - 1; i++) { const a = lv[i], b = lv[i + 1], w0 = W(a), w1 = W(b), h0 = a * H, h1 = b * H; for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.beam(P(u * w0, v * w0, h0), P(u * w1, v * w1, h1), 0.09, c); for (const [p, q] of [[[1, 1], [-1, 1]], [[-1, 1], [-1, -1]], [[-1, -1], [1, -1]], [[1, -1], [1, 1]]]) { g.beam(P(p[0] * w0, p[1] * w0, h0), P(q[0] * w1, q[1] * w1, h1), 0.045, c); g.beam(P(q[0] * w0, q[1] * w0, h0), P(p[0] * w1, p[1] * w1, h1), 0.045, c); } }
    for (const [k, l] of [[27.5, 6.4], [31.5, 4]]) if (k < H) for (const s of [-1, 1]) { g.beam(P(0, 0, k + 0.6), P(s * l, 0, k), 0.07, c); g.beam(P(0, 0, k - 0.8), P(s * l, 0, k), 0.07, c); for (const u of l > 5 ? [3.4, 6] : [3.4]) g.beam(P(s * u, 0, k), P(s * u, 0, k - 1.4), 0.06, C(0x5a3a2c)); }
  } }],
  [T.SZOBOR, { r: 0.7, body: 0.6, max: 3, f(g, x, y, z, f, r, h, id) {
    const P = at(x, y, z, f, r), s = C(0xb5ab99); if (h === 2) { box(g, P, f, r, 0, 0, -0.3, 1.5, 0.45, 0.16, L.STONE, s); return; } if (h === 3) { for (let i = 0; i < 3; i++) g.beam(P(-0.6 + i * 0.6, 0, 0), P(0.3 - i * 0.3, i * 0.2 - 0.2, 2.6 + i * 0.3), 0.09, C([0xa33a2c, 0x7e868a, 0x3f6a86][id % 3])); return; }
    const b = h === 1 ? 1.35 : 1.15; box(g, P, f, r, 0, 0, -0.4, 0.22, 0.75, 0.75, L.STONE, s); box(g, P, f, r, 0, 0, 0.2, b, 0.45, 0.45, L.STONE, s); box(g, P, f, r, 0, 0, b, b + 0.1, 0.55, 0.55, L.STONE, s); const B = b + 0.1, D = (u, v, k, a, e, q) => { const c = P(u, v, k); g.dome(c[0], c[1], c[2], a, e, 10, L.PLAIN, q || BRONZE, 5); }, cy = (u, v, k0, k1, a, e) => { const c = P(u, v, k0); g.cyl(c[0], c[1], c[2], a, e, c[1] + k1 - k0, 9, L.PLAIN, BRONZE); };
    if (h === 1) { cy(0, 0, B, B + 0.22, 0.24, 0.1); D(0, 0, B + 0.2, 0.13, 0.27); return; } for (const u of [-0.12, 0.12]) cy(u, u * 0.6, B, B + 0.86, 0.1, 0.12); cy(0, 0, B + 0.82, B + 1.42, 0.2, 0.25); D(0, 0, B + 1.42, 0.25, 0.12); cy(0, 0, B + 1.45, B + 1.62, 0.07, 0.07); D(0, 0, B + 1.58, 0.12, 0.25); g.beam(P(-0.24, 0, B + 1.42), P(-0.36, 0.12, B + 0.95), 0.06, BRONZE); g.beam(P(-0.36, 0.12, B + 0.95), P(-0.2, 0.3, B + 1.1), 0.05, BRONZE); g.beam(P(0.24, 0, B + 1.42), P(0.33, 0.02, B + 0.85), 0.06, BRONZE);
  } }],
  [T.SZOKOKUT, { r: 0.9, body: 0, max: 3, f(g, x, y, z, f, r, h, id, w) { const R = clamp(h / 4 || 1.6, 1, 14), n = R > 4 ? 32 : 20, s = C(0xbdb4a2); let b = y; for (let i = 0; i < 8; i++) b = Math.max(b, w.geo.groundAt(x + Math.cos(i * 0.785) * R, z + Math.sin(i * 0.785) * R)); w.barrier(x, z, R, R * 0.7, 1, 0, y, 'pole'); g.cyl(x, y - 0.8, z, R, R, b + 0.5, n, L.STONE, s, { ur: 3 }); g.cyl(x, b + 0.5, z, R + 0.06, R + 0.06, b + 0.56, n, L.STONE, s, { cap: true }); g.cyl(x, b + 0.56, z, R - 0.3, R - 0.3, b + 0.565, n, L.POOL, C(0x8fb4bb), { cap: true }); g.cyl(x, b + 0.5, z, R * 0.12 + 0.12, R * 0.08 + 0.1, b + 1.25, 12, L.STONE, s); g.cyl(x, b + 1.25, z, R * 0.1 + 0.1, R * 0.3 + 0.15, b + 1.4, 16, L.STONE, s, { cap: true }); for (let i = 0; i < 8; i++) { const a = i * 0.785, q = (k, v) => [x + Math.cos(a) * k, b + v, z + Math.sin(a) * k]; g.beam(q(0.05, 1.45), q(R * 0.2 + 0.1, 1.95), 0.018, C(0xdfeaf0)); g.beam(q(R * 0.2 + 0.1, 1.95), q(R * 0.55, 0.6), 0.015, C(0xdfeaf0)); } } }],
  [T.TOLTO, { r: 0.3, f(g, x, y, z, f, r) { const P = at(x, y, z, f, r); box(g, P, f, r, 0, 0, 0, 1.7, 0.2, 0.14, L.PLAIN, C(0xeef1f2)); panel(g, P, -0.12, 0.12, 1.25, 1.5, 0.15, L.PLAIN, DARK); panel(g, P, -0.19, 0.19, 1.55, 1.66, 0.15, L.PLAIN, C(0x3aa655)); g.beam(P(0.21, 0.02, 1.1), P(0.3, 0.12, 0.4), 0.02, DARK); g.beam(P(0.3, 0.12, 0.4), P(0.21, 0.06, 0.85), 0.02, DARK); } }],
  [T.TABLA, { r: 0.45, box: () => [0.6, 0.06], f(g, x, y, z, f, r, h) { const P = at(x, y, z, f, r), wd = C(0x7a5534); if (h) { g.cyl(x, y - 0.1, z, 0.05, 0.05, y + 2.5, 7, L.WOOD, wd); for (const [k, s, c] of [[2.2, 1, 0xf2d21b], [1.95, -1, 0xeceae2]]) panel(g, P, s > 0 ? 0 : -0.75, s > 0 ? 0.75 : 0, k, k + 0.18, 0.07, L.PLAIN, C(c)); return; } for (const u of [-0.62, 0.62]) { const c = P(u, 0, 0); g.box(c[0], y - 0.1, c[2], 0.045, 0.045, y + 1.95, r[0], r[1], L.WOOD, wd); } panel(g, P, -0.6, 0.6, 0.85, 1.75, 0.02, L.PLAIN, C(0xe9e6da)); panel(g, P, -0.54, -0.05, 0.92, 1.68, 0.03, L.PLAIN, C(0xa9c39a)); panel(g, P, 0.02, 0.54, 0.95, 1.5, 0.03, L.UTCA, WHITE, cell(UT.TIMES)); box(g, P, f, r, 0, 0, 1.82, 1.9, 0.75, 0.16, L.WOOD, wd); } }],
  [T.AUTOMATA, { r: 0.5, box: () => [0.45, 0.35], f(g, x, y, z, f, r, h, id) { const P = at(x, y, z, f, r), c = C([0x6b2c86, 0x8d2326, 0x23415f][id % 3]); box(g, P, f, r, 0, 0, 0, 1.85, 0.42, 0.34, L.PLAIN, c); panel(g, P, -0.34, 0.12, 0.6, 1.7, 0.345, L.PLAIN, C(0xbfd3da)); panel(g, P, 0.18, 0.36, 0.95, 1.5, 0.345, L.PLAIN, DARK); } }],
  [T.SZELEKTIV, { r: 1.0, box: () => [2.1, 0.6], f(g, x, y, z, f, r) { const P = at(x, y, z, f, r); [0x2a62ad, 0xd8b024, 0xe9ebe8, 0x3a7d44].forEach((c, i) => { const u = (i - 1.5) * 1.15, q = P(u, 0, 0); g.box(q[0], y, q[2], 0.5, 0.48, y + 1.2, r[0], r[1], L.PLAIN, C(c)); g.dome(q[0], y + 1.2, q[2], 0.56, 0.3, 10, L.PLAIN, C(c), 3); panel(g, P, u - 0.14, u + 0.14, 0.95, 1.1, 0.49, L.PLAIN, DARK); }); } }],
  [T.SOROMPO, { r: 0.2, body: 0.15, max: 6, f(g, x, y, z, f, r, h, id, w) { const n = w.net.nearest(x, z, 8, y), P = at(x, y, z, f, r); box(g, P, f, r, 0, 0, 0, 1.05, 0.15, 0.13, L.PLAIN, YEL); void n; for (let i = 0; i < 6; i++) g.beam(P(0, 0, 0.95 + i * 0.6), P(0, 0, 1.55 + i * 0.6), 0.04, i % 2 ? C(0xd1262b) : WHITE); } }],
  [T.BUBI, { r: 0.8, box: (h) => [Math.min(8, h * 0.4), 0.8], f(g, x, y, z, f, r, h, id) { const P = at(x, y, z, f, r), n = Math.min(14, Math.max(4, h)); box(g, P, f, r, -n * 0.4 - 0.7, 0, 0, 2.3, 0.28, 0.14, L.PLAIN, C(0x3fa34d)); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 0.78; box(g, P, f, r, u, 0.7, 0, 0.75, 0.07, 0.09, L.PLAIN, STEEL); if (hash2(id, i) < 0.62) bike(g, P, u, C(0x4fae3b)); } } }],
  [T.TELEFON, { r: 0.45, f(g, x, y, z, f, r) { const P = at(x, y, z, f, r); box(g, P, f, r, 0, -0.35, 0, 2.15, 0.42, 0.04, L.PLAIN, C(0xc5c9cb)); for (const s of [-1, 1]) box(g, P, f, r, s * 0.42, 0, 0.5, 2.15, 0.02, 0.36, L.PLAIN, C(0xc5c9cb)); box(g, P, f, r, 0, 0, 2.15, 2.25, 0.46, 0.42, L.PLAIN, C(0xd6217a)); box(g, P, f, r, 0, -0.25, 1.1, 1.65, 0.16, 0.07, L.PLAIN, DARK); } }],
  [T.ORA, { r: 0.2, body: 0.1, f(g, x, y, z, f, r) { const P = at(x, y, z, f, r); g.cyl(x, y - 0.1, z, 0.08, 0.06, y + 3.6, 8, L.PLAIN, C(0x2f3a3a)); box(g, P, f, r, 0, 0, 3.6, 4.3, 0.36, 0.13, L.PLAIN, C(0x2f3a3a)); for (const v of [0.14, -0.14]) panel(g, P, -0.29, 0.29, 3.66, 4.24, v, L.PLAIN, WHITE); } }],
  [T.ZASZLO, { r: 0.15, body: 0.08, f(g, x, y, z, f, r) { const P = at(x, y, z, f, r); g.cyl(x, y - 0.1, z, 0.07, 0.04, y + 8, 8, L.PLAIN, C(0xd9dcdc)); [0xce2939, 0xf4f4f4, 0x477050].forEach((c, i) => panel(g, P, 0.05, 1.7, 7.4 - i * 0.36, 7.76 - i * 0.36, 0, L.PLAIN, C(c))); } }],
  [T.KIALLO, { r: 0.4, box: () => [0.8, 0.05], f(g, x, y, z, f, r) { const P = at(x, y, z, f, r), c = C(0xc62f2f); for (const u of [-0.75, 0.75]) g.beam(P(u, 0, -0.1), P(u, 0, 1), 0.03, c); for (const h of [0.5, 1]) g.beam(P(-0.75, 0, h), P(0.75, 0, h), 0.03, h > 0.9 ? c : WHITE); } }],
]);
function bike(g, P, u, c) { const B = (a, b, w = 0.016, q = c) => g.beam(P(u, a[0], a[1]), P(u, b[0], b[1]), w, q); for (const w of [-0.52, 0.52]) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, b = ((i + 1) / 10) * 6.2832; B([w + Math.cos(a) * 0.32, 0.33 + Math.sin(a) * 0.32], [w + Math.cos(b) * 0.32, 0.33 + Math.sin(b) * 0.32], 0.016, DARK); } B([-0.52, 0.33], [-0.05, 0.32]); B([-0.05, 0.32], [-0.2, 0.85]); B([-0.05, 0.32], [0.38, 0.7], 0.03); B([0.52, 0.33], [0.36, 1.0]); B([-0.32, 0.9], [-0.08, 0.9], 0.05, DARK); g.beam(P(u - 0.25, 0.34, 1.02), P(u + 0.25, 0.34, 1.02), 0.013, DARK); }
