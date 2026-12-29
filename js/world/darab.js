// Térképadatok 5120 m-es darabokban: igény szerinti letöltés és kicsomagolás.
import { TILE } from '../config.js';
import { WORLD } from './mapdata.js';
import { unpack } from './bpadat.js';

const LOADERS = { var: (k) => import(`../../data/var/${k}.js`), talaj: (k) => import(`../../data/talaj/${k}.js`) };
/** Előjeles, változó hosszú egészek olvasója. */
export const reader = (b) => { let i = 0; return () => { let v = 0, s = 0, c; do { c = b[i++]; v |= (c & 127) << s; s += 7; } while (c & 128); return v & 1 ? -((v + 1) >> 1) : v >> 1; }; };
/** Külön tárolt alsó és felső bájtokból előjel nélküli 16 bites számok. */
export function shorts(b) { const n = b.length >> 1, o = new Uint16Array(n); for (let i = 0; i < n; i++) o[i] = b[i] | (b[n + i] << 8); return o; }
/** Darabszámokból kezdőindexek. */
export function starts(c) { const o = new Uint32Array(c.length + 1); for (let i = 0; i < c.length; i++) o[i + 1] = o[i] + c[i]; return o; }

export class Packs {
  /** make: a kicsomagolt adatból használható darabot készít. */
  constructor(dir, { FILES, CHUNK }, make) { this.dir = dir; this.files = FILES; this.n = CHUNK; this.make = make; this.map = new Map(); this.busy = new Map(); this.bad = 0; }
  load(i, j) {
    const k = `${i}_${j}`; if (this.map.has(k) || !this.files.has(k)) return true;
    if (!this.busy.has(k)) this.busy.set(k, LOADERS[this.dir](k).then(unpack).then((d) => { this.map.set(k, this.make(d)); }).catch((e) => { console.warn('térképadat', this.dir, k, e); if (++this.bad > 6) this.files.delete(k); else setTimeout(() => this.busy.delete(k), 3000); }));
    return false;
  }
  /** Megvan-e a csempe és a szomszédai adata (ha nincs, elindítja a letöltést). */
  ready(ix, iz) { let ok = true; const n = this.n; for (const a of new Set([Math.floor((ix - 1) / n), Math.floor((ix + 1) / n)])) for (const b of new Set([Math.floor((iz - 1) / n), Math.floor((iz + 1) / n)])) if (!this.load(a, b)) ok = false; return ok; }
  prefetch(x, z, r) { const s = this.n * TILE, f = (v, o) => Math.floor((v - o) / s); for (let i = f(x - r, WORLD.minX); i <= f(x + r, WORLD.minX); i++) for (let j = f(z - r, WORLD.minZ); j <= f(z + r, WORLD.minZ); j++) this.load(i, j); }
  async preload(x, z, r) { this.prefetch(x, z, r); await Promise.all(this.busy.values()); }
  /** A csempe darabja és sorszáma benne: [darab, sorszám] vagy null. */
  at(ix, iz) { const n = this.n, a = Math.floor(ix / n), b = Math.floor(iz / n), c = this.map.get(`${a}_${b}`); return c ? [c, (iz - b * n) * n + ix - a * n] : null; }
}
