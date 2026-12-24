// Egyszerű emberalakok: sérült, bajtársak, segélykérő járókelők, hordágy.
import * as THREE from 'three';
import { M } from '../world/materials.js';

const C = (h) => new THREE.Color(h);
function merge(parts) {
  const P = [], N = [], K = [], I = []; let b = 0;
  for (const { g, c } of parts) {
    const p = g.attributes.position, n = g.attributes.normal, col = C(c);
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); K.push(col.r, col.g, col.b); }
    for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + b);
    b += p.count;
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); o.setIndex(I);
  return o;
}
const limb = (r0, r1, l, x, y, z, rx = 0, rz = 0) => { const g = new THREE.CapsuleGeometry((r0 + r1) / 2, Math.max(0.01, l - r0 - r1), 3, 8); g.translate(0, -l / 2, 0); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return g; };
const ball = (r, x, y, z, sy = 1) => { const g = new THREE.SphereGeometry(r, 12, 9); g.scale(1, sy, 1); g.translate(x, y, z); return g; };
const box = (w, h, d, x, y, z, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); return g; };
const mesh = (parts) => { const m = new THREE.Mesh(merge(parts), M.prop); m.castShadow = true; return m; };

/** Álló alak; a karok külön csoportban, hogy integetni tudjon. */
export function person({ top = 0x3a6ea5, pants = 0x2d3440, skin = 0xd9a582, hair = 0x3b2a1e, vest = false, scale = 1 } = {}) {
  const g = new THREE.Group();
  const body = [
    { g: limb(0.075, 0.09, 0.86, 0.1, 0.9, 0), c: pants }, { g: limb(0.075, 0.09, 0.86, -0.1, 0.9, 0), c: pants },
    { g: box(0.12, 0.09, 0.27, 0.1, 0.045, 0.04), c: 0x1c1c1c }, { g: box(0.12, 0.09, 0.27, -0.1, 0.045, 0.04), c: 0x1c1c1c },
    { g: (() => { const t = new THREE.CapsuleGeometry(0.175, 0.32, 4, 10); t.scale(1.12, 1, 0.72); t.translate(0, 1.18, 0); return t; })(), c: top },
    { g: ball(0.115, 0, 1.62, 0, 1.18), c: skin }, { g: ball(0.122, 0, 1.665, -0.022, 1.0), c: hair },
    { g: limb(0.05, 0.05, 0.16, 0, 1.55, 0), c: skin },
  ];
  if (vest) body.push({ g: box(0.42, 0.055, 0.29, 0, 1.12, 0), c: 0xe6ecef }, { g: box(0.42, 0.055, 0.29, 0, 1.28, 0), c: 0xe6ecef });
  g.add(mesh(body));
  g.arms = [1, -1].map((s) => {
    const a = new THREE.Group(); a.position.set(s * 0.225, 1.4, 0);
    a.add(mesh([{ g: limb(0.052, 0.058, 0.36, 0, 0.02, 0), c: top }, { g: limb(0.043, 0.047, 0.34, 0, -0.28, 0.0), c: vest ? top : skin }, { g: ball(0.055, 0, -0.62, 0), c: skin }]));
    a.rotation.z = s * 0.1; g.add(a); return a;
  });
  g.scale.setScalar(scale);
  return g;
}

/** Fekvő sérült (a hátán), feje a -Z irányban. */
export function lying({ top = 0x9c3b34, pants = 0x39424d, skin = 0xd9a582, hair = 0x4a3524, scale = 1, blanket = false } = {}) {
  const g = new THREE.Group();
  const p = [{ g: ball(0.12, 0, 0.14, -0.78, 1), c: skin }, { g: ball(0.126, 0, 0.13, -0.81, 0.95), c: hair }];
  const cap = (r, l, x, y, z, ry = 0) => { const q = new THREE.CapsuleGeometry(r, l, 3, 8); q.rotateX(Math.PI / 2); q.rotateY(ry); q.translate(x, y, z); return q; };
  const t = cap(0.17, 0.36, 0, 0.15, -0.36); t.scale(1.1, 0.85, 1); p.push({ g: t, c: blanket ? 0xc9d6dc : top });
  p.push({ g: cap(0.082, 0.7, 0.1, 0.1, 0.36, 0.05), c: blanket ? 0xc9d6dc : pants }, { g: cap(0.082, 0.7, -0.1, 0.1, 0.36, blanket ? 0 : -0.16), c: blanket ? 0xc9d6dc : pants });
  p.push({ g: cap(0.05, 0.5, 0.27, 0.08, -0.3, 0.25), c: top }, { g: cap(0.05, 0.5, -0.27, 0.08, -0.3, blanket ? -0.1 : -0.5), c: top });
  if (blanket) p.push({ g: box(0.56, 0.09, 1.15, 0, 0.2, 0.22), c: 0xd96f1e });
  g.add(mesh(p)); g.scale.setScalar(scale);
  return g;
}

export function stretcher() {
  const g = new THREE.Group(), p = [{ g: box(0.62, 0.09, 1.95, 0, 0.78, 0), c: 0x20262b }, { g: box(0.56, 0.05, 0.5, 0, 0.85, -0.72, 0.12), c: 0xe8eef0 }];
  for (const s of [1, -1]) {
    p.push({ g: box(0.035, 0.035, 2.15, s * 0.32, 0.8, 0), c: 0xf2c21a });
    for (const z of [0.7, -0.7]) { p.push({ g: box(0.03, 0.72, 0.03, s * 0.27, 0.42, z), c: 0xaab2b7 }); const w = new THREE.CylinderGeometry(0.09, 0.09, 0.045, 12); w.rotateZ(Math.PI / 2); w.translate(s * 0.27, 0.09, z); p.push({ g: w, c: 0x15181a }); }
  }
  g.add(mesh(p));
  return g;
}
