// Fák alakja: a Blenderben növesztett, valódi elágazású fák (tools/blender/fak.py) kicsomagolása.
import * as THREE from 'three';
import { FAK, ADAT } from '../../data/novenyek.js';

export const GRID = 4; // a mintaatlasz 4×4 mezős
/** Fajok; a sorrend egyben a távoli képek mezőinek sorrendje. size: a távoli kép mérete méterben, a fa magassága ennél kicsit kisebb. */
export const SPECIES = [{ n: 'hárs', size: 10.6 }, { n: 'lucfenyő', size: 11.4 }, { n: 'jegenyenyár', size: 17.4 }, { n: 'kőris', size: 10.4 }, { n: 'nyír', size: 11 }, { n: 'bokor', size: 3.7 }, { n: 'platán', size: 15 }, { n: 'tuja', size: 4.2 }];

let bytes = null;
/** A k. faj részletes geometriája; az uv a mintaatlasz egészére vonatkozik. */
export function growTree(k) {
  bytes ||= Uint8Array.from(atob(ADAT), (c) => c.charCodeAt(0));
  const [at, n, tris, step] = FAK[k], b = bytes.buffer, F = (len, f) => { const a = new Float32Array(len); for (let i = 0; i < len; i++) a[i] = f(i); return a; }; let o = at;
  const p = new Int16Array(b, o, n * 3); o += n * 6; const idx = new Uint16Array(b, o, tris * 3); o += tris * 6; const nr = new Int8Array(b, o, n * 3); o += n * 3; const uv = new Uint8Array(b, o, n * 2); o += n * 2; const cell = new Uint8Array(b, o, n); o += n; const col = new Uint8Array(b, o, n * 3);
  const in01 = (q) => 0.012 + (q / 255) * 0.976, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(F(n * 3, (i) => p[i] * step), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nr), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(F(n * 2, (i) => { const c = cell[i >> 1]; return (i & 1 ? Math.floor(c / GRID) + 1 - in01(uv[i]) : (c % GRID) + in01(uv[i])) / GRID; }), 2));
  g.setAttribute('color', new THREE.BufferAttribute(F(n * 3, (i) => (col[i] / 255) * 1.5), 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1)); g.computeBoundingSphere(); return g;
}
