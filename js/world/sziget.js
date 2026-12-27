// A villamospálya, az elválasztó sávok és a terelőszigetek kész felülete, szélükön bójasorral és szalagkorláttal. Az adat előre számolt (tools/budapest/szigetek.mjs).
import * as THREE from 'three';
import { ShapeUtils, Vector2 } from 'three';
import { K, Geo } from '../vehicles/cars.js';
import { TILE } from '../config.js';
import { WORLD } from './mapdata.js';
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { SpatialHash } from '../core/utils.js';
import { BpData, words } from './bpadat.js';

const PAVE = rgb(0xb3aea4), WHITE = [1, 1, 1], CURB = rgb(0xc9c6bf), SIDE = rgb(0x8f897e), GRASS = rgb(0xa4cf6e), BANK = rgb(0xcfcb9c), RAIL = rgb(0xb9bec4), POST = rgb(0x8c9094), UP = [0, 1, 0], STEP = 2; // STEP: a bóják távolsága
/** Rögzített, piros-fehér terelőbója kerek talppal. */
export function bollardGeometry() {
  const g = new Geo(), R = K(0xd2251c, 0, 0.45), W = K(0xf4f5f3, 0, 0.35), B = K(0x232427, 0, 0.85), n = 6, y = [0.05, 0.28, 0.42, 0.56, 0.7, 0.8], k = [R, W, R, W, R], r = [0.085, 0.08, 0.075, 0.072, 0.07, 0.05]; const P = (i, q, h) => { const t = (i / n) * 6.2832; return [Math.cos(t) * q, h, Math.sin(t) * q]; };
  for (let i = 0; i < n; i++) { g.q(P(i + 1, 0.15, -0.12), P(i, 0.15, -0.12), P(i, 0.13, 0.05), P(i + 1, 0.13, 0.05), B); g.q(P(i + 1, 0.13, 0.05), P(i, 0.13, 0.05), P(i, 0.03, 0.055), P(i + 1, 0.03, 0.055), B); for (let j = 0; j < 5; j++) g.q(P(i + 1, r[j], y[j]), P(i, r[j], y[j]), P(i, r[j + 1], y[j + 1]), P(i + 1, r[j + 1], y[j + 1]), k[j]); g.q(P(i + 1, 0.05, 0.8), P(i, 0.05, 0.8), P(i, 0.005, 0.82), P(i + 1, 0.005, 0.82), R); }
  return g.build(0.6);
}

export class Islands {
  constructor(tram = null, geo = null) {
    this.tram = tram; this.land = geo; const { meta, P } = BpData.islands, u16 = (b) => new Uint16Array(b.buffer, b.byteOffset, b.length >> 1); this.D = { k: P.k, nr: P.nr, n: u16(P.n), x: words(P.x), z: words(P.z), y: words(P.y), f: P.f, vk: P.vk, vn: u16(P.vn), vx: words(P.vx), vz: words(P.vz), vy: words(P.vy) };
    this.index = new Map(meta.t.map((t) => [t[0] * 1000 + t[1], t])); this.tiles = new Map(); this.hash = new SpatialHash(20);
  }
  /** Egy csempe felületei és korlátvonalai, kicsomagolva. */
  tile(ix, iz) {
    const key = ix * 1000 + iz; let T = this.tiles.get(key); if (T) return T; T = { polys: [], lines: [] }; this.tiles.set(key, T); const M = this.index.get(key); if (!M) return T; const D = this.D, cx = WORLD.minX + (ix + 0.5) * TILE, cz = WORLD.minZ + (iz + 0.5) * TILE; let [, , p, np, r, q, v, nv, w, y] = M, x = 0, z = 0;
    for (const e = p + np; p < e; p++) {
      const V = [], F = [], R = []; for (let j = 0; j < D.nr[p]; j++, r++) { const a = V.length; for (let i = 0; i < D.n[r]; i++, q++) { x += D.x[q]; z += D.z[q]; y += D.y[q]; V.push([cx + x / 50, y / 100, cz + z / 50]); F.push(D.f[q]); } R.push([a, V.length]); }
      const ring = ([a, b]) => V.slice(a, b).map((c) => new Vector2(c[0], c[2])), t = ShapeUtils.triangulateShape(ring(R[0]), R.slice(1).map(ring)), I = []; for (const [a, b, c] of t) { const s = (V[b][0] - V[a][0]) * (V[c][2] - V[a][2]) - (V[b][2] - V[a][2]) * (V[c][0] - V[a][0]); if (Math.abs(s) > 1e-5) I.push(a, s < 0 ? b : c, s < 0 ? c : b); }
      const o = { k: D.k[p], V, F, R, I }; if (!o.k && this.tram) { for (const c of V) this._snap(c); this._fine(o); } else if (o.k === 2 && this.land && this._sunk(o)) this._fine(o); T.polys.push(o); const Q = o.I; for (let i = 0; i < Q.length; i += 3) { const a = V[Q[i]], b = V[Q[i + 1]], c = V[Q[i + 2]]; this.hash.insert({ a, b, c, k: o.k }, Math.min(a[0], b[0], c[0]), Math.min(a[2], b[2], c[2]), Math.max(a[0], b[0], c[0]), Math.max(a[2], b[2], c[2])); }
    }
    for (const e = v + nv; v < e; v++) { const P = []; for (let i = 0; i < D.vn[v]; i++, w++) { x += D.vx[w]; z += D.vz[w]; y += D.vy[w]; P.push([cx + x / 50, y / 100, cz + z / 50]); } T.lines.push({ k: D.vk[v], P }); }
    return T;
  }
  /** Átbújik-e a terep a füves szigeten? */
  _sunk({ V, I }) { for (let i = 0; i < I.length; i += 3) for (const [u, v] of [[0.34, 0.33], [0.5, 0.5], [0, 0.5], [0.5, 0]]) { const [a, b, c] = [V[I[i]], V[I[i + 1]], V[I[i + 2]]], w = 1 - u - v, m = (k) => a[k] * u + b[k] * v + c[k] * w; if (this.land.groundAt(m(0), m(2)) > m(1) - 0.03) return true; } return false; }
  /** A földön futó vágány a pont közelében: [magasság, távolság]; előbb a felülettel egy szinten lévő, különben bármelyik. Az úttesten futó szakasz nem számít. */
  _track(x, z, r, y) { const T = this.tram, t = T.nearest(x, z, r, y, true) || T.nearest(x, z, r, null, true); return t && !(t.t.F[t.i] & 1 && t.t.F[t.i + 1] & 1) ? [t.y + T.lift(t.t, t.i) * (1 - t.k) + T.lift(t.t, t.i + 1) * t.k, t.d] : null; }
  /** A burkolat pontja a sín szintjén marad; oldalt annyival térhet el, amennyi enyhe lejtő. Magasabb vagy mélyebb szomszédnál a szélén támfal lesz (c[3]: az eredeti magasság). */
  _snap(c) { const q = this._track(c[0], c[2], 3.7, c[1]); if (q && Math.abs(q[0] - c[1]) > 0.1 + 0.35 * Math.max(0, q[1] - 1.5)) { c[3] = c[3] ?? c[1]; c[1] = q[0]; } return c; }
  /** A villamospálya burkolata sűrűbb háromszögekből áll, a belső pontok a sínek magasságát követik. */
  _fine(o) {
    const { V, R } = o, rim = new Set(), key = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a), T = this.tram; for (const [a, b] of R) for (let i = a; i < b; i++) rim.add(key(i, i + 1 < b ? i + 1 : a));
    const hAt = (x, z, y) => { const q = this._track(x, z, 1.85, y); return q && q[0]; }, dev = (p, r) => { const x = (p[0] + r[0]) / 2, z = (p[2] + r[2]) / 2, y = (p[1] + r[1]) / 2, h = hAt(x, z, y); return h !== null && Math.abs(h - y) > 0.12; }, need = (p, r, edge) => { for (const f of [0.25, 0.5, 0.75]) { const y = p[1] + (r[1] - p[1]) * f, h = hAt(p[0] + (r[0] - p[0]) * f, p[2] + (r[2] - p[2]) * f, y); if (h !== null && Math.abs(h - y) > (edge ? 0.12 : 0.018)) return true; } return false; }; // csak ott oszt tovább, ahol eltérne a sínek magasságától
    for (let k = 0; k < 6; k++) {
      const M = new Map(), I = o.I, J = []; let any = false; const mid = (a, b) => { const q = key(a, b); let m = M.get(q); if (m !== undefined) return m; const p = V[a], r = V[b], len = Math.hypot(p[0] - r[0], p[2] - r[2]); if (len < (o.k ? 2.5 : !rim.has(q) && len > 1 && dev(p, r) ? 1 : 5) || V.length > 60000 || (!o.k && len < 40 && !need(p, r, rim.has(q)))) m = -1; else { const x = (p[0] + r[0]) / 2, z = (p[2] + r[2]) / 2; let y = (p[1] + r[1]) / 2; m = V.length; if (rim.has(q)) { rim.add(key(a, m)); rim.add(key(m, b)); if (!o.k) y = this._snap([x, y, z])[1]; } else if (o.k) y = Math.max(y, this.land.groundAt(x, z) + 0.06); else y = hAt(x, z, y) ?? y; V.push([x, y, z]); any = true; } M.set(q, m); return m; };
      for (let i = 0; i < I.length; i += 3) { let t = [I[i], I[i + 1], I[i + 2]], m = [mid(t[0], t[1]), mid(t[1], t[2]), mid(t[2], t[0])]; const n = m.filter((q) => q >= 0).length; if (!n) { J.push(...t); continue; } if (n === 3) { J.push(t[0], m[0], m[2], m[0], t[1], m[1], m[2], m[1], t[2], m[0], m[1], m[2]); continue; } while (n === 1 ? m[0] < 0 : m[2] >= 0) { t = [t[1], t[2], t[0]]; m = [m[1], m[2], m[0]]; } if (n === 1) J.push(t[0], m[0], t[2], m[0], t[1], t[2]); else J.push(m[0], t[1], m[1], t[0], m[0], m[1], t[0], m[1], t[2]); }
      o.I = J; if (!any) break;
    }
  }
  /** Felület a pontnál: { y, k } vagy null. k: 0 villamospálya, 1 térkő, 2 fű. */
  at(x, z, y = null, m = 0) {
    const i = Math.floor((x - WORLD.minX) / TILE), j = Math.floor((z - WORLD.minZ) / TILE); this.tile(i, j); let r = null; const e = -1e-3 - m;
    this.hash.query(x - m, z - m, x + m, z + m, ({ a, b, c, k }) => { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]), u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v; if (m) { if (x < Math.min(a[0], b[0], c[0]) - m) return; } if (u < e || v < e || w < e) return; const h = u * a[1] + v * b[1] + w * c[1]; if (y !== null && Math.abs(h - y) > 2.5) return; r = { y: h, k }; return true; }); return r;
  }
  /** A legmagasabb szigetfelület a pontnál, legfeljebb 0,7 m-rel a megadott szint fölött: erre fekszik a sín. */
  high(x, z, y) {
    this.tile(Math.floor((x - WORLD.minX) / TILE), Math.floor((z - WORLD.minZ) / TILE)); let r = null;
    this.hash.query(x, z, x, z, ({ a, b, c, k }) => { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]), u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v; if (!(u > -0.02 && v > -0.02 && w > -0.02)) return; const h = u * a[1] + v * b[1] + w * c[1]; if (h > y + 0.7 || h < y - 2.5 || (r && r.y >= h)) return; r = { y: h, k }; }); return r;
  }
  emit(gb, o, ground, free = null) {
    const { k, V, F, R, I } = o, q0 = gb.count, u = k === 0 ? 0.42 : k === 1 ? 0.25 : 0.3; for (const [x, y, z] of V) gb.vert(x, y, z, 0, 1, 0, x * u, z * u, k === 0 ? L.PAVER : k === 1 ? L.WALK : L.GRAVEL, 0, k === 0 ? PAVE : k === 1 ? WHITE : GRASS); for (const i of I) gb.i.push(q0 + i);
    for (const [a, b] of R) {
      // a szabad terep felé rézsű: a szomszédos szakaszok közös, kifelé tolt ponton találkoznak
      const n = b - a, nrm = (i) => { const p = V[a + ((i + n) % n)], q = V[a + ((i + 1 + n) % n)], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; return [(q[2] - p[2]) / l, -(q[0] - p[0]) / l]; }, foot = (i) => { const s = F[a + ((i + n) % n)] === 2, r = F[a + ((i - 1 + n) % n)] === 2, u = nrm(i), v = nrm(i - 1); let x = (s ? u[0] : 0) + (r ? v[0] : 0), z = (s ? u[1] : 0) + (r ? v[1] : 0); const l = Math.hypot(x, z) || 1, p = V[a + ((i + n) % n)]; x /= l; z /= l; const h = p[1] - ground(p[0] + x * 0.6, p[2] + z * 0.6); if (h < 0.12 || h > 2.4) return null; const w = Math.min(3.4, h * 1.7), X = p[0] + x * w, Z = p[2] + z * w; return free(X, Z, p[1]) && free(p[0] + x * w * 0.5, p[2] + z * w * 0.5, p[1]) ? [X, ground(X, Z) - 0.05, Z] : null; };
      if (free) for (let i = 0; i < n; i++) if (F[a + i] === 2) { const p = V[a + i], q = V[a + ((i + 1) % n)]; if (Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.02) continue; const f = foot(i), g = foot(i + 1); if (f && g) gb.quad(q, g, f, p, L.GRAVEL, BANK, [q[0] * 0.3, q[2] * 0.3, p[0] * 0.3, p[2] * 0.3]); }
    }
    const cut = (p, q) => [[0, WORLD.minX], [2, WORLD.minZ]].some(([j, m]) => { const u = (p[j] - m) / 80; return Math.abs(p[j] - q[j]) < 0.03 && Math.abs(u - Math.round(u)) < 5e-4; }); // két mező közös határa: itt a burkolat folytatódik
    if (!k) for (const [a, b] of R) for (let i = a; i < b; i++) { // támfal ott, ahol a pálya eltér a mellette lévő úttól vagy járdától
      const p = V[i], q = V[i + 1 < b ? i + 1 : a]; if (F[i] === 2 || (p[3] === undefined && q[3] === undefined) || cut(p, q)) continue; const l = Math.hypot(q[0] - p[0], q[2] - p[2]); if (l < 0.02) continue; const e = (c) => c[3] ?? c[1], up = p[1] + q[1] > e(p) + e(q), A = (c) => [c[0], Math.max(c[1], e(c)), c[2]], B = (c) => [c[0], Math.min(c[1], e(c)) - 0.3, c[2]]; if (up) gb.quad(A(q), B(q), B(p), A(p), L.CONCRETE, SIDE, [0, 0, 0.25, l / 4]); else gb.quad(A(p), B(p), B(q), A(q), L.CONCRETE, SIDE, [0, 0, 0.25, l / 4]);
    }
    for (const [a, b] of R) for (let i = a; i < b; i++) {
      const f = F[i]; if (!f || (f === 1 && !k)) continue; const p = V[i], q = V[i + 1 < b ? i + 1 : a], l = Math.hypot(q[0] - p[0], q[2] - p[2]); if (l < 0.02) continue; const nx = (q[2] - p[2]) / l, nz = -(q[0] - p[0]) / l, lo = (c) => (f === 1 ? c[1] - 0.4 : Math.min(c[1] - 0.6, ground(c[0] + nx * 0.2, c[2] + nz * 0.2) - 0.4));
      gb.quad(q, [q[0], lo(q), q[2]], [p[0], lo(p), p[2]], p, L.CONCRETE, f === 1 ? CURB : SIDE, [0, 0, 0.25, l / 4]);
    }
  }
  /** Szalagkorlát egy vonal mentén, 2 méterenként oszloppal. */
  emitRail(gb, P) {
    let post = 0; for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l < 0.02) continue; const ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l, A = (p, s, h) => [p[0] - uz * s, p[1] + h, p[2] + ux * s];
      for (const s of [0.035, -0.035]) { const Q = (h0, h1, d0, d1) => (s > 0 ? gb.quad(A(a, s + d0, h0), A(b, s + d0, h0), A(b, s + d1, h1), A(a, s + d1, h1), L.PLAIN, RAIL) : gb.quad(A(b, s - d0, h0), A(a, s - d0, h0), A(a, s - d1, h1), A(b, s - d1, h1), L.PLAIN, RAIL)); Q(0.4, 0.5, 0, 0.05); Q(0.5, 0.58, 0.05, 0.01); Q(0.58, 0.66, 0.01, 0.05); Q(0.66, 0.76, 0.05, 0); } gb.quad(A(a, 0.035, 0.76), A(b, 0.035, 0.76), A(b, -0.035, 0.76), A(a, -0.035, 0.76), L.PLAIN, RAIL, null, 0, UP);
      while (post <= l) { const x = a[0] + ux * post, z = a[2] + uz * post, y = a[1] + ((b[1] - a[1]) * post) / l; gb.box(x, y - 0.15, z, 0.045, 0.03, y + 0.7, ux, uz, L.PLAIN, POST); post += STEP; } post -= l;
    }
  }
  /** A bóják helye a csempén: egyenletes távolságban, a sor mindkét végén is. */
  bollards(T) { const out = []; for (const { k, P } of T.lines) { if (k) continue; const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2])); const l = S[S.length - 1], n = Math.max(1, Math.round(l / STEP)); for (let j = 0, i = 0; j <= n; j++) { const s = (l * j) / n; while (i < P.length - 2 && S[i + 1] < s) i++; const t = (s - S[i]) / (S[i + 1] - S[i] || 1), a = P[i], b = P[i + 1]; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } } return out; }
  mesh(T, cx, cz, mat) {
    const B = this.bollards(T); if (!B.length) return null; const m = new THREE.InstancedMesh((this.geo ||= bollardGeometry()), mat, B.length), M = new THREE.Matrix4(); B.forEach((p, i) => { M.makeTranslation(p[0] - cx, p[1], p[2] - cz); m.setMatrixAt(i, M); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); return m;
  }
}
