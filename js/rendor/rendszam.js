// Rendszámok: minden forgalmi autónak saját, magyar formátumú rendszáma van, és a közeli kocsikon ez olvasható is.
import * as THREE from 'three';
import { PLATE } from '../vehicles/cars.js';

const L = 'ABCDEFGHIJKLMNOPRSTUVWXYZ', r = (n) => (Math.random() * n) | 0, ch = () => L[r(L.length)];
/** Új (AA AA-123) és régi (ABC-123) formátum. */
export const newPlate = () => (Math.random() < 0.4 ? `A${L[r(9)]} ${ch()}${ch()}` : `${'KLMNPRST'[r(8)]}${ch()}${ch()}`) + '-' + String(r(999) + 1).padStart(3, '0');
export const plateOf = (c) => (c.plate ||= newPlate());

/** Egy kocsitípus első és hátsó rendszámtáblájának helye a modellből. */
function spots(type, cache) {
  if (cache[type.h + "-" + type.l]) return cache[type.h + "-" + type.l]; const g = type.make(0), p = g.attributes.position, c = g.attributes.color, B = [0, 1].map(() => [1e9, -1e9, 0, 0, -1e9, 1e9, -1e9]);
  for (let i = 0; i < p.count; i++) { if (Math.abs(c.getX(i) - PLATE[0]) + Math.abs(c.getY(i) - PLATE[1]) + Math.abs(c.getZ(i) - PLATE[2]) > 1e-3 || Math.abs(p.getX(i)) > 0.7) continue; const z = p.getZ(i), b = B[z > 0 ? 0 : 1], y = p.getY(i); b[0] = Math.min(b[0], y); b[1] = Math.max(b[1], y); b[4] = Math.max(b[4], Math.abs(z)); b[2]++; b[5] = Math.min(b[5], p.getX(i)); b[6] = Math.max(b[6], p.getX(i)); }
  g.dispose(); return (cache[type.h + "-" + type.l] = B.map((b) => (b[2] ? { x: (b[5] + b[6]) / 2, y: (b[0] + b[1]) / 2, z: b[4] } : null)));
}

export class Plates {
  constructor(scene, types, n = 10) {
    this.types = types; this.cache = Object.create(null); const geo = new THREE.PlaneGeometry(0.52, 0.11); this.slots = [];
    for (let i = 0; i < n; i++) { const c = document.createElement('canvas'); c.width = 256; c.height = 56; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), g = new THREE.Group(); g.rotation.order = 'YXZ'; const a = new THREE.Mesh(geo, m), b = new THREE.Mesh(geo, m); b.rotation.y = Math.PI; g.add(a, b); g.visible = false; scene.add(g); this.slots.push({ c, t, g, a, b, txt: '', o: null }); }
  }
  _draw(s, txt) { const g = s.c.getContext('2d'); g.fillStyle = '#f2f3f0'; g.fillRect(0, 0, 256, 56); g.fillStyle = '#17419b'; g.fillRect(0, 0, 22, 56); g.fillStyle = '#fff'; g.font = '700 15px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 11, 45); g.fillStyle = '#121417'; g.font = '700 46px "Arial Narrow", Arial'; g.fillText(txt, 139, 31, 222); s.t.needsUpdate = true; s.txt = txt; }
  /** list: a közeli kocsik, a legközelebbi elöl. */
  update(list) {
    const S = this.slots; for (const s of S) if (s.o && !list.includes(s.o)) { s.o = null; s.g.visible = false; }
    for (const o of list) { let s = S.find((q) => q.o === o); if (!s) { s = S.find((q) => !q.o); if (!s) break; s.o = o; const k = spots(this.types[o.type], this.cache); s.a.visible = !!k[0]; s.b.visible = !!k[1]; if (k[0]) s.a.position.set(k[0].x, k[0].y, k[0].z + 0.006); if (k[1]) s.b.position.set(k[1].x, k[1].y, -k[1].z - 0.006); } const t = plateOf(o); if (s.txt !== t) this._draw(s, t);
      s.g.visible = true; s.g.position.set(o.x, o.y + (o.heave || 0), o.z); s.g.rotation.set(-(o.pitch || 0) + (o.dive || 0), o.hd, o.roll || 0); }
  }
}
