// A valódi talajburkolat: parkok, gyalog- és szervizutak, terek, pályák, játszóterek, parkolók. Csempénként egy burkolattérkép
// készül a felmért alakzatokból; a terep anyaga ebből festi a felszínt, így minden pontosan a domborzatra simul.
import * as THREE from 'three';
import { TILE } from '../config.js';
import { WORLD } from './mapdata.js';
import { Packs, reader, shorts, starts } from './darab.js';
import * as LISTA from '../../data/talaj/lista.js';

export const ANYAG = { ASZFALT: 0, LAPKO: 1, MURVA: 2, GYEP: 3, GUMI: 4, HOMOK: 5, PALYA: 6, VIRAG: 7, VIZ: 8, LEPCSO: 15 };
export const RESZ = { FOCI: 0, KOSAR: 1, TENISZ: 2, ROPLABDA: 3, KEZI: 4, PINGPONG: 5, JATSZOTER: 6, HELY: 7, GORPARK: 8, FITNESZ: 9 };
// a négy csatorna: aszfalt, murva, gyep, lapkő; az együttállásuk a többi anyag
const RGB = ['#f00', '#000', '#0f0', '#00f', '#f00', '#0f0', '#f0f', '#0ff', '#fff'], ALFA = [0, 1, 0, 0, 1, 1, 0, 0, 0];

class Chunk {
  constructor({ P }) {
    this.P = P; this.g0 = starts(shorts(P.gn)); this.e0 = starts(shorts(P.en)); this.ex = shorts(P.ex); this.ez = shorts(P.ez); const n = P.gk.length, R = (this.r0 = starts(P.gr)), m = R[n], gv = reader(P.gv), V = (this.v0 = new Uint32Array(m + 1)); for (let i = 0; i < m; i++) V[i + 1] = V[i] + gv();
    const t = V[m], X = (this.X = new Int16Array(t)), Z = (this.Z = new Int16Array(t)), gx = reader(P.gx), gz = reader(P.gz); for (let i = 0; i < n; i++) { let x = 0, z = 0; for (let v = V[R[i]]; v < V[R[i + 1]]; v++) { x += gx(); z += gz(); X[v] = x; Z[v] = z; } } this.P.gv = this.P.gx = this.P.gz = null;
  }
}

export class Cover {
  constructor() { this.packs = new Packs('talaj', LISTA, (d) => new Chunk(d)); this.size = 512; this.blank = new Uint8Array(4); }
  /** Két közös rajzvászon: az egyiken az aszfalt–murva–gyep, a másikon a lapkő csatorna. */
  _pens(N) {
    if (this.N !== N) { this.N = N; this.pens = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = c.height = N; return c.getContext('2d', { willReadFrequently: true }); }); } return this.pens;
  }
  /** Egy csempe burkolattérképe lépésekben; a kész bájtok a t.cover mezőbe kerülnek. */
  *paint(t) {
    const q = this.packs.at(t.ix, t.iz); if (!q) return; const [c, k] = q, a = c.g0[k], b = c.g0[k + 1]; if (a === b) return; const N = this.size, G = this._pens(N), f = N / TILE / 5; for (const g of G) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.setTransform(f, 0, 0, f, 0, 0); g.lineCap = g.lineJoin = 'round'; }
    for (let i = a; i < b; i++) {
      const m = c.P.gk[i] === ANYAG.LEPCSO ? 1 : c.P.gk[i], w = c.P.gw[i]; if (c.P.gk[i] === ANYAG.LEPCSO) continue; const p = new Path2D(); for (let r = c.r0[i]; r < c.r0[i + 1]; r++) { const v0 = c.v0[r], v1 = c.v0[r + 1]; p.moveTo(c.X[v0], c.Z[v0]); for (let v = v0 + 1; v < v1; v++) p.lineTo(c.X[v], c.Z[v]); if (!w) p.closePath(); }
      const col = [RGB[m], ALFA[m] ? '#f00' : '#000']; G.forEach((g, n) => { if (w) { g.strokeStyle = col[n]; g.lineWidth = Math.max(w / 2, 1.7 / f); g.stroke(p); } else { g.fillStyle = col[n]; g.fill(p, 'evenodd'); } });
      if ((i - a) % 40 === 39) yield;
    }
    yield; const A = G[0].getImageData(0, 0, N, N).data; yield; const B = G[1].getImageData(0, 0, N, N).data; yield; for (let i = 0; i < A.length; i += 4) A[i + 3] = B[i]; t.cover = new Uint8Array(A.buffer); t.coverN = N;
  }
  texture(t) {
    if (!t.cover) return null; const x = new THREE.DataTexture(t.cover, t.coverN, t.coverN, THREE.RGBAFormat); x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = 4; x.needsUpdate = true; return x;
  }
  /** Melyik burkolat van a ponton (ANYAG), vagy -1; t: a pont betöltött csempéje. */
  at(t, x, z) {
    if (!t || !t.cover) return -1; const N = t.coverN, i = Math.floor(((x - t.x0) / TILE) * N), j = Math.floor(((z - t.z0) / TILE) * N); if (i < 0 || j < 0 || i >= N || j >= N) return -1; const k = (j * N + i) * 4, c = t.cover, r = c[k] > 127, g = c[k + 1] > 127, b = c[k + 2] > 127, a = c[k + 3] > 127;
    return r ? (g ? ANYAG.VIZ : b ? ANYAG.PALYA : a ? ANYAG.GUMI : ANYAG.ASZFALT) : g ? (b ? ANYAG.VIRAG : a ? ANYAG.HOMOK : ANYAG.MURVA) : b ? ANYAG.GYEP : a ? ANYAG.LAPKO : -1;
  }
  /** Pályák, játszóterek, parkolóhelyek: {k, x, z, tx, tz, hl, hw}. */
  parts(ix, iz) {
    const q = this.packs.at(ix, iz), out = []; if (!q) return out; const [c, k] = q, P = c.P, ox = WORLD.minX + ix * TILE, oz = WORLD.minZ + iz * TILE;
    for (let i = c.e0[k]; i < c.e0[k + 1]; i++) { const a = (P.ea[i] / 256) * Math.PI, d = P.ek[i] === RESZ.HELY ? 10 : 2; out.push({ k: P.ek[i], x: ox + c.ex[i] / 10, z: oz + c.ez[i] / 10, tx: Math.sin(a), tz: Math.cos(a), hl: P.el[i] / d, hw: P.ew[i] / d }); } return out;
  }
  /** Lépcsők: {w, p: [[x, z], …]}. */
  stairs(ix, iz) {
    const q = this.packs.at(ix, iz), out = []; if (!q) return out; const [c, k] = q, ox = WORLD.minX + ix * TILE, oz = WORLD.minZ + iz * TILE;
    for (let i = c.g0[k]; i < c.g0[k + 1]; i++) if (c.P.gk[i] === ANYAG.LEPCSO) { const p = []; for (let v = c.v0[c.r0[i]]; v < c.v0[c.r0[i] + 1]; v++) p.push([ox + c.X[v] / 5, oz + c.Z[v] / 5]); out.push({ w: c.P.gw[i] / 10, p }); } return out;
  }
}
