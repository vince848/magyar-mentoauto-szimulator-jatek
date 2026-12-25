// Domborzat: magasságrács, folyómedrek, hegyek és az utakhoz igazított ("bevágott") terep.
import { WORLD, BORDER, RIVERS, HILLS } from './mapdata.js';
import { clamp, lerp, smoothstep, fbm, noise2 } from '../core/utils.js';

const { minX, minZ, maxX, maxZ, cell } = WORLD;
const NX = Math.round((maxX - minX) / cell) + 1;
const NZ = Math.round((maxZ - minZ) / cell) + 1;

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t];
}

/** Catmull–Rom görbe mintavételezése egy töröttvonalhoz (folyók). */
function smoothLine(pts, hw, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), lerp(hw[i], hw[i + 1], t)]);
    }
  }
  const l = pts.length - 1;
  out.push([pts[l][0], pts[l][1], hw[l]]);
  return out;
}

export class Geography {
  constructor() {
    this.nx = NX; this.nz = NZ;
    this.natural = new Float32Array(NX * NZ);
    this.height = this.natural;
    /** előjeles távolság a vízparttól (negatív: víz) */
    this.shore = new Float32Array(NX * NZ).fill(400);
    this.forest = new Uint8Array(NX * NZ);
    this.rivers = RIVERS.map((r) => ({ ...r, line: smoothLine(r.pts, r.hw, 25) }));
    this._border();
    this._natural();
  }

  _border() {
    // durva előjeles távolságmező az országhatárhoz (pozitív: belül)
    const c = (this.bCell = 50);
    this.bnx = Math.ceil((maxX - minX) / c) + 1;
    this.bnz = Math.ceil((maxZ - minZ) / c) + 1;
    this.border = new Float32Array(this.bnx * this.bnz);
    for (let j = 0; j < this.bnz; j++)
      for (let i = 0; i < this.bnx; i++) {
        const x = minX + i * c, z = minZ + j * c;
        let d = 1e9;
        for (let k = 0, l = BORDER.length - 1; k < BORDER.length; l = k++) {
          d = Math.min(d, segDist(x, z, BORDER[l][0], BORDER[l][1], BORDER[k][0], BORDER[k][1])[0]);
        }
        this.border[j * this.bnx + i] = pointInPoly(x, z, BORDER) ? d : -d;
      }
  }
  /** Előjeles távolság az országhatártól: pozitív az országon belül. */
  borderDist(x, z) {
    const fx = clamp((x - minX) / this.bCell, 0, this.bnx - 1.001), fz = clamp((z - minZ) / this.bCell, 0, this.bnz - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, b = this.border, w = this.bnx;
    return lerp(lerp(b[j * w + i], b[j * w + i + 1], u), lerp(b[(j + 1) * w + i], b[(j + 1) * w + i + 1], u), v);
  }

  _box(x0, z0, x1, z1, cb) {
    const i0 = clamp(Math.floor((x0 - minX) / cell), 0, NX - 1), i1 = clamp(Math.ceil((x1 - minX) / cell), 0, NX - 1);
    const j0 = clamp(Math.floor((z0 - minZ) / cell), 0, NZ - 1), j1 = clamp(Math.ceil((z1 - minZ) / cell), 0, NZ - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cb(j * NX + i, minX + i * cell, minZ + j * cell);
  }

  _natural() {
    const H = this.natural, S = this.shore, F = this.forest;
    for (const r of this.rivers) {
      for (let k = 0; k < r.line.length - 1; k++) {
        const [ax, az, aw] = r.line[k], [bx, bz, bw] = r.line[k + 1], m = 330 + Math.max(aw, bw);
        this._box(Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m, (q, x, z) => {
          const [d, t] = segDist(x, z, ax, az, bx, bz);
          const e = d - lerp(aw, bw, t);
          if (e < S[q]) S[q] = e;
        });
      }
    }
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const q = j * NX + i, x = minX + i * cell, z = minZ + j * cell;
        // Pest sík, Buda és a környék már hullámos; a Dunántúl és az északi megyék dombosak, az Alföld csak enyhén
        const city = 1 - smoothstep(1500, 2150, Math.hypot((x + 100) * (x < 0 ? 1.3 : 1), z * (x < -420 ? 1.35 : 1)));
        const hilly = Math.max(smoothstep(-250, -1100, x) * (1 - 0.8 * smoothstep(-3600, -4100, x) * smoothstep(0, -500, z)), smoothstep(-900, -2100, z) * smoothstep(5300, 4700, x));
        const n = fbm(x / 420, z / 420, 3);
        let h = 7 + (1 - city) * Math.max(0, (n - 0.27) * lerp(17, 74, hilly));
        const bd = this.borderDist(x, z);
        if (bd < 0) h += smoothstep(0, -420, bd) * (30 + 110 * fbm(x / 260 + 40, z / 260, 3));
        H[q] = h;
        F[q] = clamp((fbm(x / 210 + 91, z / 210 + 13, 2) - 0.6) * 4.5, 0, 0.7) * 255 * (1 - city);
        if (bd < -40) F[q] = Math.max(F[q], 120);
      }
    for (const [hx, hz, rx, rz, h, rot, rough] of HILLS) {
      const c = Math.cos(rot), s = Math.sin(rot), m = Math.max(rx, rz) * 1.5;
      const plateau = rough <= 0.1;
      this._box(hx - m, hz - m, hx + m, hz + m, (q, x, z) => {
        const dx = x - hx, dz = z - hz;
        const d = Math.hypot((dx * c + dz * s) / rx, (-dx * s + dz * c) / rz);
        let v;
        if (plateau) v = 1 - smoothstep(0.5, 1.22, d);
        else {
          v = 1 - smoothstep(0, 1.35, d);
          if (v > 0) v *= 1 + rough * (fbm(x / 115, z / 115, 3) - 0.5) * 2.2;
        }
        if (v <= 0) return;
        H[q] += v * h * (plateau ? 1 : 0.68);
        const f = smoothstep(0.12, 0.35, v) * (plateau ? 0.55 : 0.95) * 255;
        if (f > F[q]) F[q] = f;
      });
    }
    // meder és part
    for (let q = 0; q < H.length; q++) {
      const e = S[q];
      if (e > 330) continue;
      let h = H[q];
      if (h > 7) h = 7 + (h - 7) * smoothstep(14, 230, e);
      H[q] = e >= 15 ? h : lerp(-7, Math.min(h, 7), smoothstep(-26, 15, e));
      if (e < 12) F[q] = 0;
    }
  }

  sample(arr, x, z) {
    const fx = clamp((x - minX) / cell, 0, NX - 1.001), fz = clamp((z - minZ) / cell, 0, NZ - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, q = j * NX + i;
    // ugyanaz a háromszög-felosztás, mint a kirajzolt hálóé
    const a = arr[q], b = arr[q + 1], c = arr[q + NX], d = arr[q + NX + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  naturalAt(x, z) { return this.sample(this.natural, x, z); }
  heightAt(x, z) { return this.sample(this.height, x, z); }
  /** A kirajzolt terep pontos magassága (a háromszöghálón): ami a földön áll vagy fekszik, ehhez igazodik. */
  groundAt(x, z) {
    const u = clamp((x - WORLD.minX) / WORLD.cell, 0, NX - 1.001), v = clamp((z - WORLD.minZ) / WORLD.cell, 0, NZ - 1.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, q = j * NX + i, H = this.height, b = H[q + 1], c = H[q + NX];
    if (f + g <= 1) return H[q] + f * (b - H[q]) + g * (c - H[q]); const d = H[q + NX + 1]; return d + (1 - f) * (c - d) + (1 - g) * (b - d);
  }
  shoreAt(x, z) { return this.sample(this.shore, x, z); }
  forestAt(x, z) { return this.sample(this.forest, x, z) / 255; }

  /**
   * A terep hozzáigazítása az utakhoz és telkekhez.
   * strips: {ax,az,ay,bx,bz,by,flat} – a "flat" sugáron belül a terep az út síkjába kerül.
   */
  carve(strips) {
    const n = NX * NZ, W = new Float32Array(n), Y = new Float32Array(n), E = new Float32Array(n).fill(1e9), cap = new Float32Array(n).fill(1e9);
    for (const s of strips) {
      const m = s.flat + 62;
      this._box(Math.min(s.ax, s.bx) - m, Math.min(s.az, s.bz) - m, Math.max(s.ax, s.bx) + m, Math.max(s.az, s.bz) + m, (q, x, z) => {
        const [d, t] = segDist(x, z, s.ax, s.az, s.bx, s.bz);
        const e = d - s.flat;
        if (e > 62) return;
        const w0 = 1 / ((d + 1.5) * (d + 1.5)), w = w0 * w0;
        W[q] += w; Y[q] += w * lerp(s.ay, s.by, t);
        if (e < E[q]) E[q] = e;
        // felső korlát: a rácsháromszögek sehol se bukkanjanak az úttest fölé (szerpentinek!)
        const D = Math.max(0, d - (s.core ?? 1e9)); if (s.core && D < 13.4) cap[q] = Math.min(cap[q], lerp(s.ay, s.by, t) - 0.57 + 0.25 / (1 - D / 14.2));
      });
    }
    const out = new Float32Array(this.natural);
    this.roadDist = E;
    for (let q = 0; q < n; q++) {
      if (E[q] > 61) continue;
      const y = Y[q] / W[q] - 0.32, h = this.natural[q];
      const blend = clamp(Math.abs(h - y) * 2.1, 14, 60);
      out[q] = E[q] <= 0 ? y : lerp(y, h, smoothstep(0, blend, E[q]));
      if (cap[q] < out[q]) out[q] = cap[q];
      if (E[q] < 4) this.forest[q] = 0;
    }
    this.height = out;
  }
}
export { NX, NZ, noise2 };
