// Budapest valódi domborzata. A magasságrács csempénként, igény szerint készül el: akkor és ott, ahol a játékos jár.
import { TILE } from '../config.js';
import { WORLD } from './mapdata.js';
import { NX, NZ, segDist } from './geography.js';
import { BpData, BP_PLAZAS, words } from './bpadat.js';
import { SpatialHash, clamp, lerp, smoothstep, noise2 } from '../core/utils.js';

const { minX, minZ, maxX, maxZ, cell } = WORLD, TC = TILE / cell, BX = Math.ceil((NX - 1) / TC), BZ = Math.ceil((NZ - 1) / TC);
const REACH = 46; // eddig hat az út a terepre a vízszintes sávján túl (m)
export const KIND = { NONE: 0, INNER: 1, CITY: 2, HOUSES: 3, BLOCKS: 4, WORKS: 5, VILLA: 6 };

export class BpGeo {
  constructor() {
    const { meta, P } = BpData.land; this.nx = NX; this.nz = NZ; [this.th, this.tw] = meta.h; [this.sh, this.sw] = meta.shore; this.lw = meta.land[1]; this.lh = meta.land[0]; this.kw = meta.kind[1]; this.kh = meta.kind[0];
    const d = words(P.h), T = (this.T = new Float32Array(d.length)), w = this.tw, R = new Int32Array(w); for (let j = 0; j < this.th; j++) for (let i = 0, x = 0; i < w; i++) { R[i] += d[j * w + i]; x += R[i]; T[j * w + i] = x / 10; }
    this.S = new Int8Array(P.shore.buffer); this.land = P.land; this.kind = this._smooth(P.kind); this.fuel = meta.fuel;
    this.height = new Float32Array(NX * NZ); this.road = new Uint8Array(NX * NZ); this.ready = new Uint8Array(BX * BZ); this.extra = new SpatialHash(80); this.net = null; this.stamp = 0; this.bx = BX; this.water = -0.6;
    this._W = new Float32Array(TC * TC); this._Y = new Float32Array(TC * TC); this._E = new Float32Array(TC * TC); this._C = new Float32Array(TC * TC); this._D = new Float32Array(TC * TC);
  }
  /** A sűrű belváros szélén (rakpart, terek mellett) a kilógó mezők a szomszédos beépítést követik. */
  _smooth(K) {
    const w = this.kw, h = this.kh, O = K.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const q = j * w + i, k = K[q]; if (k !== KIND.HOUSES && k !== KIND.BLOCKS && k !== KIND.VILLA) continue; let a = 0, b = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const n = K[q + v * w + u]; if (n === KIND.INNER) a++; else if (n === KIND.CITY) b++; } if (a > 1 && a + b > 2) O[q] = KIND.INNER; else if (a + b > 3) O[q] = KIND.CITY; }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, x = minX + (i + 0.5) * 80, z = minZ + (j + 0.5) * 80; if (O[q] > KIND.CITY && x > -80 && Math.hypot(x - 700, z + 200) < 1900) O[q] = KIND.INNER; } // a pesti belvárosban nincs kertes ház
    return O;
  }
  _bil(A, w, h, c, x, z) { const fx = clamp((x - minX) / c, 0, w - 1.001), fz = clamp((z - minZ) / c, 0, h - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, q = j * w + i; return (A[q] * (1 - u) + A[q + 1] * u) * (1 - v) + (A[q + w] * (1 - u) + A[q + w + 1] * u) * v; }
  /** Előjeles távolság a vízparttól (legfeljebb 63 m-ig pontos). */
  shoreAt(x, z) { const s = this._bil(this.S, this.sw, this.sh, 20, x, z) / 2; return s > 58 ? 400 : s; }
  /** A természetes felszín: a vízpart mellett a mederbe hajlik. */
  naturalAt(x, z) { const h = Math.max(5.9, this._bil(this.T, this.tw, this.th, 40, x, z)), e = this.shoreAt(x, z); return e >= 15 ? h : this.quay(x, z) ? lerp(-7, h, smoothstep(1, 5, e)) : lerp(-7, h, smoothstep(-26, 15, e)); }
  /** Kiépített, köves rakpart van-e itt? A belső Duna-szakasz mindkét partja és a Margit-sziget ilyen. */
quay(x, z) { return z > -4700 && z < 4200 && x > -2000 && x < 2700 && !(x > 1500 && z < 1000); }
  /** Kövezett nagy tér (Hősök tere, Kossuth tér): 0..1. */
  plaza(x, z) { let m = 0; for (const [[a, b], r] of BP_PLAZAS) { const d = Math.hypot(x - a, z - b); if (d < r) m = Math.max(m, 1 - smoothstep(r - 10, r, d)); } return m; }
  /** A víztől a szárazföld felé mutató egységvektor. */
  shoreDir(x, z) { const a = this._bil(this.S, this.sw, this.sh, 20, x + 9, z) - this._bil(this.S, this.sw, this.sh, 20, x - 9, z), b = this._bil(this.S, this.sw, this.sh, 20, x, z + 9) - this._bil(this.S, this.sw, this.sh, 20, x, z - 9), l = Math.hypot(a, b); return l > 1 ? [a / l, b / l] : null; }
  /** A rakpart kövezett sávjának magassága a part menti pontnál, vagy null. */
  deckTop(x, z) { const e = this.shoreAt(x, z), g = this.shoreDir(x, z); if (!g || e > 30) return null; const d = Math.max(0, 13.5 - e); return this.heightAt(x + g[0] * d, z + g[1] * d); }
  landAt(x, z) { const i = clamp(Math.round((x - minX) / 40), 0, this.lw - 1), j = clamp(Math.round((z - minZ) / 40), 0, this.lh - 1); return this.land[j * this.lw + i]; }
  /** A területfajta aránya a pont körül (0..1), sima átmenettel. */
  share(k, x, z) { const fx = clamp((x - minX) / 40, 0, this.lw - 1.001), fz = clamp((z - minZ) / 40, 0, this.lh - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, q = j * this.lw + i, L = this.land, w = this.lw; return ((L[q] === k ? 1 - u : 0) + (L[q + 1] === k ? u : 0)) * (1 - v) + ((L[q + w] === k ? 1 - u : 0) + (L[q + w + 1] === k ? u : 0)) * v; }
  kindAt(x, z) { const i = clamp(Math.floor((x - minX) / 80), 0, this.kw - 1), j = clamp(Math.floor((z - minZ) / 80), 0, this.kh - 1); return this.kind[j * this.kw + i]; }
  forestAt(x, z) { return this.shoreAt(x, z) < 12 || this.plaza(x, z) ? 0 : 0.72 * this.share(2, x, z); }
  parkAt(x, z) { return this.plaza(x, z) ? 0 : this.landAt(x, z) === 3 ? 0.75 : 0; }
  borderDist(x, z) { return Math.min(x - minX, maxX - x, z - minZ, maxZ - z) - 90; }

  /** A pont körüli rácscella csúcsainak elkészítése. */
  need(i, j) { const a = (i / TC) | 0, b = (j / TC) | 0, c = Math.min(BX - 1, ((i + 1) / TC) | 0), d = Math.min(BZ - 1, ((j + 1) / TC) | 0), R = this.ready; if (!R[b * BX + a]) this._make(a, b); if (c !== a && !R[b * BX + c]) this._make(c, b); if (d !== b) { if (!R[d * BX + a]) this._make(a, d); if (c !== a && !R[d * BX + c]) this._make(c, d); } }
  missing(ix, iz) { const L = []; for (let b = Math.max(0, iz - 1); b <= Math.min(BZ - 1, iz + 1); b++) for (let a = Math.max(0, ix - 1); a <= Math.min(BX - 1, ix + 1); a++) if (!this.ready[b * BX + a]) L.push([a, b]); return L; }
  groundAt(x, z) {
    const u = clamp((x - minX) / cell, 0, NX - 1.001), v = clamp((z - minZ) / cell, 0, NZ - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * NX + i, H = this.height; this.need(i, j);
    const b = H[q + 1], c = H[q + NX]; if (f + g <= 1) return H[q] + f * (b - H[q]) + g * (c - H[q]); const d = H[q + NX + 1]; return d + (1 - f) * (c - d) + (1 - g) * (b - d);
  }
  heightAt(x, z) { return this.groundAt(x, z); }

  /** Egy csempe magasságai: a természetes felszín hozzáigazítása az utakhoz, csomópontokhoz és telkekhez. */
  _make(a, b) {
    this.ready[b * BX + a] = 1; const net = this.net, i0 = a * TC, j0 = b * TC, ni = a === BX - 1 ? NX - i0 : TC, nj = b === BZ - 1 ? NZ - j0 : TC, N = TC, { _W: W, _Y: Y, _E: E, _C: C, _D: O } = this; if (ni > N || nj > N) { this._edge(i0, j0, ni, nj); }
    W.fill(0); Y.fill(0); E.fill(1e9); C.fill(1e9); O.fill(1e9); const x0 = minX + i0 * cell, z0 = minZ + j0 * cell, x1 = x0 + (N - 1) * cell, z1 = z0 + (N - 1) * cell, s0 = ++this.stamp;
    const strip = (ax, az, ay, bx, bz, by, flat, core, deck = false) => { // deck: hídpálya; a terepet nem emeli meg, csak nem engedi a pálya fölé nőni
      const m = flat + REACH, p0 = Math.max(0, Math.ceil((Math.min(ax, bx) - m - x0) / cell)), p1 = Math.min(N - 1, Math.floor((Math.max(ax, bx) + m - x0) / cell)), q0 = Math.max(0, Math.ceil((Math.min(az, bz) - m - z0) / cell)), q1 = Math.min(N - 1, Math.floor((Math.max(az, bz) + m - z0) / cell)), dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      for (let j = q0; j <= q1; j++) for (let i = p0; i <= p1; i++) {
        const px = x0 + i * cell - ax, pz = z0 + j * cell - az; let t = (px * dx + pz * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px - dx * t, ez = pz - dz * t, d = Math.sqrt(ex * ex + ez * ez), e = d - flat; if (e > REACH) continue;
        const k = j * N + i, w0 = 1 / ((d + 1.5) * (d + 1.5)), w = w0 * w0, y = ay + (by - ay) * t; if (!deck) { W[k] += w; Y[k] += w * y; if (e < E[k]) E[k] = e; } const D = Math.max(0, d - core); if (!deck && D < O[k]) O[k] = D; if (D < 13.4) { const c = y - 0.57 + 0.25 / (1 - D / 14.2); if (c < C[k]) C[k] = c; }
      }
    };
    net.hash.query(x0 - 95, z0 - 95, x1 + 95, z1 + 95, (o) => {
      if (o.st === s0) return; o.st = s0; const { e, i } = o, sp = e.spec, F = e.f0 || e.flag; for (const n of [e.a, e.b]) if (n.st !== s0) { n.st = s0; if (n.arms.every((q) => (q.e.f0 || q.e.flag)[q.dir === 1 ? 0 : q.e.n] === 1)) continue; strip(n.x, n.z, n.y, n.x + 0.1, n.z, n.y, n.maxHalf + 14, n.maxHalf + (n.fast ? 0 : 3.2)); }
      if (F[i] === 2 || F[i + 1] === 2) return; const w = sp.half + Math.max(sp.walk, sp.wl); strip(e.X[i], e.Z[i], e.Y[i], e.X[i + 1], e.Z[i + 1], e.Y[i + 1], w + sp.carve, w, !!(F[i] || F[i + 1]));
    });
    this.extra.query(x0 - 95, z0 - 95, x1 + 95, z1 + 95, (o) => { if (o.st === s0) return; o.st = s0; strip(o.ax, o.az, o.ay, o.bx, o.bz, o.by, o.flat, o.core, !!o.deck); });
    for (let j = 0; j < Math.min(N, nj); j++) for (let i = 0; i < Math.min(N, ni); i++) {
      const k = j * N + i, q = (j0 + j) * NX + i0 + i, h = this.naturalAt(x0 + i * cell, z0 + j * cell), e = E[k]; this.road[q] = e > 250 ? 250 : Math.max(0, e); let y = h;
      if (e < REACH) { const g = Y[k] / W[k] - 0.32; y = e <= 0 ? g : lerp(g, h, smoothstep(0, clamp(Math.abs(h - g) * 1.9, 12, REACH), e)); } if (h < 5 && y > h && (O[k] > 3.5 || this.shoreAt(x0 + i * cell, z0 + j * cell) < 3.5) && this.quay(x0 + i * cell, z0 + j * cell)) y = h; if (C[k] < y) y = C[k]; this.height[q] = y; // a kiépített partnál az út nem tölti fel a medret
    }
  }
  /** A világ legszélső rácssora. */
  _edge(i0, j0, ni, nj) { for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) if (i >= TC || j >= TC) this.height[(j0 + j) * NX + i0 + i] = this.naturalAt(minX + (i0 + i) * cell, minZ + (j0 + j) * cell); }
  _quay(x, z) { for (const [a, b] of [[90, 0], [-90, 0], [0, 90], [0, -90]]) if (this.kindAt(x + a, z + b)) return true; return false; }
  carve() { /* csempénként, igény szerint */ }

  /** A talaj színe: out = [r, g, b, mező, homok]. */
  look(x, z, q, out) {
    const n = noise2(x / 60, z / 60), sh = this.shoreAt(x, z), fo = this.share(2, x, z), gr = this.share(3, x, z), cr = this.share(4, x, z), k = this.kindAt(x, z), T = (r, g, b, t) => { out[0] = lerp(out[0], r, t); out[1] = lerp(out[1], g, t); out[2] = lerp(out[2], b, t); };
    out[0] = 0.125 + n * 0.06; out[1] = 0.2 + n * 0.05; out[2] = 0.055;
    if (k === KIND.INNER || k === KIND.CITY || k === KIND.WORKS) T(0.25, 0.24, 0.205, k === KIND.CITY ? 0.55 : k === KIND.WORKS ? 0.4 : 0.85); out[5] = (k === KIND.INNER ? 1 : 0) * (1 - Math.min(1, gr * 1.6)) * (1 - Math.min(1, fo * 1.6)); // a belvárosi terek és udvarok kövezettek
    T(0.1, 0.215, 0.05, gr); T(0.085, 0.125, 0.04, smoothstep(0.3, 0.8, fo));
    out[3] = smoothstep(0.55, 0.95, cr) * smoothstep(20, 50, sh) * smoothstep(8, 22, q >= 0 ? this.road[q] : 250); out[4] = 1 - smoothstep(2, 16, sh); if (out[4] > 0 && (k || this._quay(x, z))) { if (!this.quay(x, z)) out[4] = 1 - smoothstep(-6, 0, sh); T(0.3, 0.285, 0.25, out[4]); if (this.quay(x, z)) out[5] = Math.max(out[5], out[4]); out[4] = 0; } // kőpartok a városban
    const pz = this.plaza(x, z); if (pz) { out[3] = 0; out[5] = Math.max(out[5], pz); }
  }
}
export { segDist };
