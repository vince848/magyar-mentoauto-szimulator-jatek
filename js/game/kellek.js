// Baleseti kellékek: összetört járművek, bicikli, roller, motor, létra, pad, törmelék, féknyom, füst, rendőrautó, tűzoltó-felszerelés.
import * as THREE from 'three';
import { Body, V } from './people.js';
import { Geo, K, wheelGeometry } from '../vehicles/cars.js';
import { M, U } from '../world/materials.js';
import { makeOBB, clamp, rng, smoothstep } from '../core/utils.js';

const REDC = 0xb0161a, STEEL = 0xaeb6bb, BLK = 0x17191b;
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// ───────── törésképek ─────────
/** Az orr, a far vagy az oldal benyomódása; mély: méterben. A roncs minden csúcsa folytonos mezőben mozdul, így nem nyílnak rések. */
function crush(pos, t, hits, r) {
  const L = t.l / 2, W = t.w / 2, p = pos.array, n = pos.count, s0 = r() * 10, wob = (x, y, z, f, s) => Math.sin(x * f + s) * Math.sin(y * f * 1.3 + s * 2.1) * Math.sin(z * f * 0.9 + s * 1.7), moved = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; const x0 = x, y0 = y, z0 = z;
    for (const h of hits) {
      if (h.k === 'orr' || h.k === 'far') { const s = h.k === 'orr' ? 1 : -1, zone = h.d * 2.1 + 0.35, q = (s * z0 - (L - zone)) / zone; if (q <= 0) continue; const side = 1 - (h.off || 0) * clamp((x0 / W) * (h.side || 1) * -0.5 + 0.5, 0, 1), k = q * q * (3 - 2 * q) * side * h.d, low = 1 - 0.25 * smoothstep(0.7, 1.2, y0); z -= s * k * low; y += Math.sin(q * 3.1) * h.d * 0.32 * smoothstep(0.62, 0.95, y0) * side; const w = h.d * 0.26 * Math.min(1, q * 2); x += wob(x0, y0, z0, 5.3, s0) * w; y += wob(y0, z0, x0, 6.1, s0 + 2) * w * 0.7; z += wob(z0, x0, y0, 7.7, s0 + 4) * w; } else if (h.k === 'oldal') { const s = h.side, dz = (z0 - (h.z || 0)) / (h.len || 1.1), q = Math.exp(-dz * dz) * smoothstep(-0.25, 1, (s * x0) / W), low = 1 - 0.55 * smoothstep(0.85, 1.45, y0); x -= s * q * h.d * low; const w = h.d * 0.22 * q; x += wob(x0, y0, z0, 6.3, s0) * w; y += wob(y0, z0, x0, 7.1, s0) * w; } else if (h.k === 'teto') { const q = smoothstep(t.h * 0.62, t.h, y0); y -= q * h.d * (0.7 + 0.3 * Math.sin(z0 * 3 + s0)); x += wob(x0, y0, z0, 5, s0) * 0.08 * q; }
    }
    if (Math.abs(x - x0) + Math.abs(y - y0) + Math.abs(z - z0) > 0.004) { moved[i] = 1; p[i * 3] = x; p[i * 3 + 1] = Math.max(0.06, y); p[i * 3 + 2] = z; }
  }
  return moved;
}
const attr = (a) => new THREE.InstancedBufferAttribute(new Float32Array(a), a.length);
const col = (h) => new THREE.Color(h);
/**
 * Törött jármű a forgalmi típusokból. at: {x, y, z (a jelenet nullpontjához képest), hd, pitch, roll}; hits: ütésnyomok; crack: betört szélvédő; flat: defektes kerék; lost: leszakadt kerék.
 * A visszaadott csoport statikus: rajta a karosszéria, a kerekek, alatta árnyék.
 */
export function wreck(fleet, type, color, at, { hits = [], crack = true, flat = -1, lost = -1, seed = 1, hazard = true, look = 0.4, taxi = false } = {}) {
  const t = fleet.types[type], r = rng(seed), g0 = ((fleet.raw ||= {})[type] ||= fleet.arny(type, 0, t.make(0))), g = g0.clone(), moved = crush(g.attributes.position, t, hits, r), n0 = g.attributes.normal.array.slice(); g.computeVertexNormals(); const nn = g.attributes.normal.array; for (let i = 0; i < moved.length; i++) if (!moved[i]) { nn[i * 3] = n0[i * 3]; nn[i * 3 + 1] = n0[i * 3 + 1]; nn[i * 3 + 2] = n0[i * 3 + 2]; }
  const aM = g.attributes.aM, cl = g.attributes.color, P = g.attributes.position; // a sérült részen nem ég a lámpa, a festék lepattogzik; a betört üveg fehéren hálós
  for (let i = 0; i < aM.count; i += 3) { const lamp = Math.round(aM.getW(i)), hit = moved[i] || moved[i + 1] || moved[i + 2]; if (hit && lamp > 0 && lamp < 9) for (let k = 0; k < 3; k++) aM.setW(i + k, 0); if (hit && aM.getX(i) > 0.5 && r() < 0.055) for (let k = 0; k < 3; k++) { aM.setXYZW(i + k, 0, 0.6, 0.35, 0); cl.setXYZ(i + k, 0.19, 0.19, 0.2); } if (crack && aM.getY(i) < 0.06 && aM.getX(i) < 0.5 && lamp === 0 && (hit || P.getZ(i) > 0.35)) { const w = 0.1 + r() * 0.17; for (let k = 0; k < 3; k++) { aM.setXYZW(i + k, 0, 0.32, 0.05, 0); cl.setXYZ(i + k, w, w * 1.03, w * 1.04); } } }
  const root = new THREE.Group(), c = col(color), base = new THREE.Matrix4().compose(V(at.x, at.y, at.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-(at.pitch || 0), at.hd, at.roll || 0, 'YXZ')), V(1, 1, 1));
  const inst = (geo, mat, L, cc, st) => { const n = L.length, m = new THREE.InstancedMesh(geo, mat, n); L.forEach((x, i) => m.setMatrixAt(i, x)); const A = [], B = []; for (let i = 0; i < n; i++) { A.push(...cc); B.push(...st); } geo.setAttribute('iCol', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); geo.setAttribute('iSt', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); return m; };
  const body = inst(g, fleet.mat, [base], [c.r, c.g, c.b, look], [0, 0, 0, 0]); g.setAttribute('iCa', attr(t.cab)); g.setAttribute('iCb', attr(t.cab2)); body.hazard = hazard && !at.roll ? g.attributes.iSt : null;
  const L = [], rim = new THREE.Matrix4(), dent = (x, z) => { let d = 0; for (const h of hits) if ((h.k === 'orr' && z > 0) || (h.k === 'far' && z < 0)) d += h.d * 0.42; return d; }; let k = 0;
  for (const [x, z, rr, w, str] of t.wheels) for (const s of [1, -1]) { const i = k++; if (i === lost) continue; const fl = i === flat ? 0.055 : 0, bent = dent(x, z) > 0.12 ? (r() - 0.5) * 0.5 : 0, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, (s < 0 ? Math.PI : 0) + (str ? 0.12 + bent : 0), bent * 0.35 * s, 'YXZ')); rim.compose(V(s * x, rr - 0.012 - fl, z - Math.sign(z) * dent(x, z)), q, V(w, rr, rr)); L.push(base.clone().multiply(rim)); }
  if (lost >= 0) { const w = t.wheels[lost >> 1], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.7, 1.5708, 'YXZ')); L.push(new THREE.Matrix4().compose(V(at.x + 2.6, at.y + w[3] * 0.98, at.z + 1.4), q, V(w[3], w[2], w[2]))); }
  const rc = col(0xa4aaae); inst(wheelGeometry(t.rim), fleet.wmat, L, [rc.r, rc.g, rc.b, 0], [0, 0, 0, 0]);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(t.w * 1.3, t.l * 1.1), fleet.ao.material); sh.rotation.set(-Math.PI / 2, 0, at.hd, 'YXZ'); sh.rotation.set(-Math.PI / 2, 0, 0); const pv = new THREE.Group(); pv.add(sh); pv.position.set(at.x, at.y + 0.015, at.z); pv.rotation.y = at.hd; if (!at.roll) root.add(pv);
  void taxi; root.body = body; root.type = t; return root;
}

// ───────── kétkerekűek ─────────
const X = V(1, 0, 0);
function spokeWheel(g, c, r, w, n = 18, bend = 0, rim = 0x24272a) {
  const P = (a, q, x = 0) => V(c.x + x + bend * Math.sin(a * 2) * q, c.y + Math.sin(a) * q, c.z + Math.cos(a) * q), N = 30; for (const [q, rr, k] of [[r, w, 0x141516], [r - w * 1.5, w * 0.62, rim]]) { const L = []; for (let i = 0; i <= N; i++) L.push(P((i / N) * 6.2832, q)); g.tube(L, L.map(() => rr), k, { fw: X, n: 7, caps: false }); }
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; g.tube([P(a + (i % 2 ? 0.25 : -0.25), 0.02, i % 2 ? 0.025 : -0.025), P(a, r - w * 1.8)], [0.0022, 0.0022], 0xc4cacd, { fw: X, n: 3, caps: false }); } g.tube([V(c.x - 0.035, c.y, c.z), V(c.x + 0.035, c.y, c.z)], [0.02, 0.02], STEEL, { fw: V(0, 1, 0), n: 8 });
}
/** Városi kerékpár; ha bend > 0, az első kereke nyolcas. */
export function bicycle(color = 0x1f6f8b, bend = 0.07, lady = false) {
  const g = new Body(), T = (a, b, r = 0.016, k = color) => g.tube([V(...a), V(...b)], [r, r], k, { fw: X, n: 8 }), R = 0.335, rear = V(0, R, -0.52), fr = V(0, R, 0.55);
  spokeWheel(g, rear, R, 0.018, 20); spokeWheel(g, fr, R, 0.018, 20, bend); const bb = [0, 0.29, -0.08], seat = [0, 0.76, -0.23], hd = [0, 0.83, 0.36], hb = [0, 0.7, 0.4];
  T(bb, [0, 0.74, -0.225]); T(bb, hb, 0.02); T([0, 0.7, -0.21], lady ? hb : hd, 0.017); T(hd, hb, 0.02); for (const s of [1, -1]) { T([s * 0.05, 0.29, -0.1], [s * 0.055, R, -0.52], 0.009); T([s * 0.02, 0.68, -0.2], [s * 0.055, R, -0.52], 0.008); g.tube([V(s * 0.035, 0.67, 0.41), V(s * 0.05, 0.5, 0.46), V(s * 0.05, R, 0.55)], [0.014, 0.012, 0.009], color, { fw: X, n: 7 }); }
  T([0, 0.74, -0.225], [0, 0.92, -0.28], 0.012, STEEL); g.ball(V(0, 0.95, -0.33), 0.08, 0.032, 0.09, BLK); g.ball(V(0, 0.945, -0.2), 0.032, 0.026, 0.12, BLK); T(hd, [0, 1.0, 0.31], 0.012, STEEL);
  g.tube([V(-0.3, 1.02, 0.2), V(-0.2, 1.03, 0.29), V(0, 1.0, 0.32), V(0.2, 1.03, 0.29), V(0.3, 1.02, 0.2)], [0.011, 0.011, 0.011, 0.011, 0.011], STEEL, { fw: V(0, 1, 0), n: 7 }); for (const s of [1, -1]) { T([s * 0.31, 1.02, 0.17], [s * 0.26, 1.025, 0.24], 0.017, BLK); T([s * 0.22, 1.01, 0.31], [s * 0.31, 0.99, 0.24], 0.005, STEEL); }
  g.tube([V(-0.012, 0.29, -0.08), V(0.045, 0.29, -0.08)], [0.09, 0.09], 0x3b4044, { fw: V(0, 1, 0), n: 20 }); for (const s of [1, -1]) { T([s * 0.06, 0.29, -0.08], [s * 0.07, 0.29 - s * 0.15, -0.08 + s * 0.06], 0.009, STEEL); g.box(V(s * 0.12, 0.29 - s * 0.155, -0.08 + s * 0.06), 0.09, 0.022, 0.08, BLK); } for (const y of [0.05, -0.05]) T([0.04, 0.29 + y * 1.5, -0.08], [0.04, R + y, -0.52], 0.004, 0x2a2a2a);
  for (const [z, a0, a1] of [[-0.52, 1.0, 3.3], [0.55, 0.9, 2.7]]) { const L = []; for (let i = 0; i <= 10; i++) { const a = a0 + ((a1 - a0) * i) / 10; L.push(V(0, R + Math.sin(a) * 0.37, z + Math.cos(a) * 0.37)); } g.tube(L, L.map(() => [0.028, 0.004]), BLK, { fw: X, n: 8 }); }
  g.box(V(0, 0.71, -0.55), 0.13, 0.012, 0.36, 0x2c3033); g.box(V(0, 0.68, -0.76), 0.05, 0.035, 0.02, 0xc01818); g.ball(V(0, 0.87, 0.43), 0.032, 0.032, 0.03, 0xe9edf0); g.box(V(0, 0.88, 0.5), 0.3, 0.012, 0.22, 0x5a4632); for (const s of [1, -1]) { g.box(V(s * 0.15, 0.96, 0.5), 0.012, 0.16, 0.22, 0x6b5238); g.box(V(0, 0.96, 0.5 + s * 0.11), 0.3, 0.16, 0.012, 0x6b5238); } return g;
}
/** Elektromos roller. */
export function escooter(color = 0x39c26a) {
  const g = new Body(), D = 0x1d2023; for (const z of [-0.45, 0.5]) { g.tube([V(-0.035, 0.115, z), V(0.035, 0.115, z)], [0.115, 0.115], 0x121314, { fw: V(0, 1, 0), n: 20 }); g.tube([V(-0.038, 0.115, z), V(0.038, 0.115, z)], [0.06, 0.06], 0x54595d, { fw: V(0, 1, 0), n: 14 }); }
  g.box(V(0, 0.155, -0.02), 0.17, 0.05, 0.66, D); g.box(V(0, 0.183, -0.02), 0.15, 0.008, 0.6, 0x35393c); g.tube([V(0, 0.16, 0.3), V(0, 0.32, 0.42), V(0, 0.4, 0.43)], [0.03, 0.03, 0.03], color, { fw: X, n: 10 }); g.tube([V(0, 0.115, 0.5), V(0, 0.4, 0.43), V(0, 1.12, 0.29)], [0.026, 0.027, 0.02], D, { fw: X, n: 10 }); g.tube([V(-0.24, 1.13, 0.27), V(0.24, 1.13, 0.27)], [0.014, 0.014], D, { fw: V(0, 1, 0), n: 8 });
  for (const s of [1, -1]) { g.tube([V(s * 0.15, 1.13, 0.27), V(s * 0.25, 1.13, 0.27)], [0.019, 0.019], 0x101112, { fw: V(0, 1, 0), n: 8 }); g.tube([V(s * 0.12, 1.12, 0.3), V(s * 0.2, 1.11, 0.33)], [0.005, 0.005], STEEL, { fw: V(0, 1, 0), n: 5 }); } g.box(V(0, 1.15, 0.28), 0.07, 0.03, 0.06, 0x0e1012); g.ball(V(0, 1.05, 0.33), 0.022, 0.022, 0.02, 0xeef2f4); g.box(V(0, 0.25, -0.55), 0.09, 0.015, 0.18, D); g.box(V(0, 0.22, -0.64), 0.05, 0.03, 0.012, REDC); return g;
}
/** Motorkerékpár. */
export function motorbike(color = 0xb3161c) {
  const g = new Body(), D = 0x1b1d1f, R = 0.31, W = (z, w) => { const c = V(0, R, z), L = [], N = 28; for (let i = 0; i <= N; i++) { const a = (i / N) * 6.2832; L.push(V(0, R + Math.sin(a) * (R - w * 0.7), z + Math.cos(a) * (R - w * 0.7))); } g.tube(L, L.map(() => [w, w * 0.75]), 0x131415, { fw: X, n: 10, caps: false }); const q = L.map((p) => p.clone().sub(c).multiplyScalar(0.74).add(c)); g.tube(q, q.map(() => [w * 0.8, 0.016]), 0x5b6064, { fw: X, n: 8, caps: false }); for (let i = 0; i < 6; i++) { const a = i * 1.047; g.tube([c, V(0, R + Math.sin(a) * R * 0.62, z + Math.cos(a) * R * 0.62)], [0.02, 0.014], 0x6a6f73, { fw: X, n: 6 }); } for (const s of [1, -1]) g.tube([V(s * 0.055, R, z), V(s * 0.06, R, z)], [0.14, 0.14], 0x8b9195, { fw: V(0, 1, 0), n: 20 }); };
  W(-0.68, 0.085); W(0.74, 0.06); for (const s of [1, -1]) { g.tube([V(s * 0.1, R, 0.74), V(s * 0.1, 0.98, 0.45)], [0.026, 0.024], 0xb9a05a, { fw: X, n: 9 }); g.tube([V(s * 0.09, 0.45, -0.1), V(s * 0.1, R, -0.68)], [[0.02, 0.035], [0.018, 0.028]], 0x33373a, { fw: V(0, 1, 0), n: 8 }); g.tube([V(s * 0.06, 0.95, 0.42), V(s * 0.24, 1.04, 0.34), V(s * 0.36, 1.02, 0.22)], [0.013, 0.013, 0.013], D, { fw: V(0, 1, 0), n: 7 }); g.tube([V(s * 0.27, 1.04, 0.3), V(s * 0.38, 1.02, 0.2)], [0.02, 0.02], 0x0e0f10, { fw: V(0, 1, 0), n: 8 }); g.tube([V(s * 0.24, 1.05, 0.36), V(s * 0.3, 1.2, 0.36)], [0.006, 0.006], D, { fw: X, n: 5 }); g.ball(V(s * 0.31, 1.24, 0.35), 0.055, 0.036, 0.018, D); g.box(V(s * 0.17, 0.36, -0.12), 0.12, 0.02, 0.05, D); }
  g.ball(V(0, 0.48, 0.05), 0.17, 0.2, 0.26, 0x3a3e41); g.ball(V(0, 0.36, -0.12), 0.15, 0.13, 0.2, 0x4b5054); for (let i = 0; i < 6; i++) g.box(V(0, 0.52 + i * 0.03, 0.18), 0.3, 0.01, 0.17, 0x6b7074); g.ball(V(0, 0.86, 0.14), 0.16, 0.15, 0.3, color, { n: 18 }); g.ball(V(0, 0.83, -0.32), 0.13, 0.07, 0.34, 0x141516); g.ball(V(0, 0.88, -0.72), 0.1, 0.08, 0.2, color); g.box(V(0, 0.84, -0.92), 0.12, 0.05, 0.02, REDC); g.ball(V(0, 0.95, 0.58), 0.13, 0.13, 0.13, color); g.ball(V(0, 0.95, 0.65), 0.1, 0.1, 0.09, 0xe6ecef); g.box(V(0, 1.09, 0.52), 0.2, 0.17, 0.012, 0x2b3a42, new THREE.Matrix4().makeRotationX(-0.6));
  g.tube([V(-0.13, 0.42, 0.2), V(-0.16, 0.25, 0.05), V(-0.17, 0.27, -0.35), V(-0.18, 0.42, -0.85)], [0.024, 0.026, 0.03, 0.05], 0xa9b0b4, { fw: X, n: 10 }); { const L = []; for (let i = 0; i <= 8; i++) { const a = 0.5 + i * 0.25; L.push(V(0, R + Math.sin(a) * 0.36, 0.74 + Math.cos(a) * 0.36)); } g.tube(L, L.map(() => [0.075, 0.008]), color, { fw: X, n: 8 }); } return g;
}

// ───────── tárgyak ─────────
export const PROPS = {
  letra() { const g = new Body(), A = 0xc3c8cb; for (const s of [1, -1]) g.box(V(s * 0.2, 0.035, 0), 0.028, 0.065, 3.9, A); for (let i = 0; i < 13; i++) g.tube([V(-0.2, 0.035, -1.8 + i * 0.3), V(0.2, 0.035, -1.8 + i * 0.3)], [0.015, 0.015], A, { fw: V(0, 1, 0), n: 8 }); for (const s of [1, -1]) for (const z of [1.96, -1.96]) g.box(V(s * 0.2, 0.035, z), 0.036, 0.075, 0.05, 0xd05a18); return g; },
  vodor() { const g = new Body(); g.tube([V(0, 0.02, 0), V(0, 0.27, 0)], [0.11, 0.14], 0xeeeeea, { n: 18 }); g.tube([V(0, 0.25, 0), V(0, 0.262, 0)], [0.128, 0.13], 0x5fa8c9, { n: 18 }); return g; },
  szerszam() { const g = new Body(); g.box(V(0, 0.12, 0), 0.22, 0.2, 0.46, 0xc8261e); g.box(V(0, 0.235, 0), 0.2, 0.05, 0.42, 0x23272a); g.tube([V(0, 0.25, -0.12), V(0, 0.32, -0.08), V(0, 0.32, 0.08), V(0, 0.25, 0.12)], [0.012, 0.012, 0.012, 0.012], 0x15181a, { fw: X, n: 7 }); return g; },
  bot() { const g = new Body(); g.tube([V(0, 0.015, 0.45), V(0, 0.015, -0.36), V(0.05, 0.015, -0.42), V(0.1, 0.015, -0.38)], [0.011, 0.012, 0.012, 0.011], 0x6d4320, { fw: V(0, 1, 0), n: 8 }); g.tube([V(0, 0.015, 0.45), V(0, 0.015, 0.48)], [0.015, 0.015], 0x1a1a1a, { fw: V(0, 1, 0), n: 8 }); return g; },
  szatyor(k = 0xe7e3d6) { const g = new Body(); g.ball(V(0, 0.13, 0), 0.19, 0.14, 0.13, k); g.ball(V(0.12, 0.09, 0.06), 0.13, 0.09, 0.1, k); for (const [x, z, c] of [[0.35, 0.1, 0xe5801c], [0.47, -0.12, 0xe5801c], [0.3, -0.24, 0xb3261e], [0.62, 0.05, 0xb3261e]]) g.ball(V(x, 0.038, z), 0.04, 0.038, 0.04, c, { n: 10 }); g.box(V(-0.28, 0.05, 0.1), 0.09, 0.09, 0.2, 0xe9eef0); g.tube([V(-0.2, 0.05, -0.2), V(-0.35, 0.04, -0.42)], [0.035, 0.03], 0xc99a56, { fw: V(0, 1, 0), n: 9 }); return g; },
  taska(k = 0x7a4a2c) { const g = new Body(); g.ball(V(0, 0.12, 0), 0.17, 0.13, 0.075, k); g.box(V(0, 0.16, 0.06), 0.28, 0.09, 0.03, k); g.tube([V(-0.13, 0.2, 0), V(-0.2, 0.03, 0.2), V(0.05, 0.02, 0.34), V(0.13, 0.2, 0)], [0.009, 0.009, 0.009, 0.009], k, { fw: V(0, 1, 0), n: 6 }); return g; },
  cipo() { const g = new Body(); g.ball(V(0, 0.05, 0), 0.045, 0.045, 0.13, 0xe9e9e6); g.box(V(0, 0.012, 0), 0.085, 0.024, 0.26, 0x2b2b2b); return g; },
  sisak(k = 0xe7e9ea) { const g = new Body(); g.ball(V(0, 0.09, 0), 0.105, 0.1, 0.135, k, { n: 18, clip: (u) => u.y > -0.55 }); for (const x of [-0.05, 0, 0.05]) g.ball(V(x, 0.17 - Math.abs(x) * 0.4, 0), 0.009, 0.022, 0.09, BLK, { n: 8 }); return g; },
  pad() { const g = new Body(), F = 0x8a5a2e, I = 0x24282a; for (let i = 0; i < 4; i++) g.box(V(0, 0.44, -0.15 + i * 0.105), 1.7, 0.035, 0.085, F); for (let i = 0; i < 3; i++) g.box(V(0, 0.6 + i * 0.12, -0.24 - i * 0.03), 1.7, 0.09, 0.03, F); for (const s of [1, -1]) { g.box(V(s * 0.65, 0.21, 0.13), 0.05, 0.42, 0.05, I); g.box(V(s * 0.65, 0.42, -0.24), 0.05, 0.86, 0.05, I, null); g.box(V(s * 0.65, 0.41, -0.03), 0.05, 0.04, 0.42, I); g.box(V(s * 0.72, 0.64, 0.02), 0.05, 0.04, 0.4, I); g.box(V(s * 0.72, 0.53, 0.18), 0.04, 0.22, 0.04, I); } return g; },
  maszoka() { const g = new Body(), A = 0xd23a2a, B = 0x2a6fb8, Y = 0xe8b21c, P = (a, b, k, r = 0.024) => g.tube([V(...a), V(...b)], [r, r], k, { n: 8, fw: V(0.3, 0.2, 1) }); for (const x of [-0.9, 0.9]) for (const z of [-0.6, 0.6]) P([x, 0, z], [x * 0.92, 2.0, z * 0.7], B, 0.032); for (let i = 1; i <= 5; i++) for (const s of [1, -1]) { const y = i * 0.37, k = 1 - (y / 2) * 0.08, q = 1 - (y / 2) * 0.3; P([-0.9 * k, y, s * 0.6 * q], [0.9 * k, y, s * 0.6 * q], i % 2 ? A : Y); P([s * 0.9 * k, y, -0.6 * q], [s * 0.9 * k, y, 0.6 * q], i % 2 ? Y : A); } for (let i = 0; i < 4; i++) P([-0.6 + i * 0.4, 1.86, -0.42], [-0.6 + i * 0.4, 1.86, 0.42], A); g.box(V(0, 0.012, 0), 3.0, 0.024, 2.6, 0x8d4a35); return g; },
  haromszog() { const g = new Body(), a = V(-0.24, 0.05, 0), b = V(0.24, 0.05, 0), c = V(0, 0.47, -0.05); for (const [p, q] of [[a, b], [b, c], [c, a]]) g.tube([p, q], [[0.03, 0.008], [0.03, 0.008]], 0xe0261c, { n: 6 }); g.box(V(0, 0.02, 0), 0.42, 0.02, 0.06, 0x1e2022); return g; },
  oltoKeszulek() { const g = new Body(); g.tube([V(0, 0.02, 0), V(0, 0.42, 0)], [0.075, 0.075], 0xc51a1a, { n: 16 }); g.tube([V(0, 0.42, 0), V(0, 0.52, 0)], [0.025, 0.03], 0x1a1c1e, { n: 8 }); g.tube([V(0, 0.49, 0), V(0.12, 0.42, 0.02), V(0.11, 0.2, 0.03)], [0.012, 0.012, 0.018], 0x1a1c1e, { fw: V(0, 0, 1), n: 7 }); return g; },
  taskaOmsz() { const g = new Body(); g.box(V(0, 0.17, 0), 0.52, 0.34, 0.3, 0xd2321e); g.box(V(0, 0.19, 0.155), 0.4, 0.2, 0.02, 0xb92716); for (const y of [0.08, 0.3]) g.box(V(0, y, 0), 0.53, 0.025, 0.31, 0xdfe5e6); g.box(V(0, 0.2, 0.168), 0.12, 0.035, 0.004, 0xffffff); g.box(V(0, 0.2, 0.168), 0.035, 0.12, 0.005, 0xffffff); g.tube([V(-0.12, 0.34, 0), V(-0.08, 0.41, 0), V(0.08, 0.41, 0), V(0.12, 0.34, 0)], [0.012, 0.012, 0.012, 0.012], 0x1b1d1f, { n: 6 }); return g; },
};
/** Törmelék: üvegszilánkok, lökhárító-darabok, rendszám, díszléc. */
export function debris(seed, color, n = 90, R = 2.6) {
  const g = new Body(), r = rng(seed), m = new THREE.Matrix4(), e = new THREE.Euler(); for (let i = 0; i < n; i++) { const a = r() * 6.2832, d = Math.sqrt(r()) * R, s = 0.012 + r() * 0.026; m.makeRotationFromEuler(e.set(r() * 0.5, r() * 6, r() * 0.5)); g.box(V(Math.cos(a) * d, 0.008, Math.sin(a) * d), s, 0.006, s * (0.6 + r()), r() < 0.7 ? 0xbfd6d6 : r() < 0.5 ? 0x9a1512 : 0xd98a1e, m); }
  for (let i = 0; i < 9; i++) { const a = r() * 6.2832, d = 0.6 + Math.sqrt(r()) * R, l = 0.12 + r() * 0.5; m.makeRotationFromEuler(e.set((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.5)); g.box(V(Math.cos(a) * d, 0.035, Math.sin(a) * d), l, 0.03 + r() * 0.03, 0.08 + r() * 0.12, i % 3 ? 0x1c1e20 : color, m); } g.box(V(R * 0.5, 0.012, -R * 0.3), 0.52, 0.008, 0.11, 0xf0f1ee, m.makeRotationY(0.8)); return g;
}
// ───────── talajfoltok ─────────
let TX = null;
function decals() {
  if (TX) return TX; const mk = (map, o = 1, rough = 0.9) => new THREE.MeshStandardMaterial({ map, transparent: true, opacity: o, roughness: rough, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const blob = (c, seed, al) => canvas(256, 256, (x) => { const r = rng(seed), a = x.createImageData(256, 256), ph = [0, 1, 2, 3, 4].map(() => r() * 6.28); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const u = (i - 128) / 118, v = (j - 128) / 118, t = Math.atan2(v, u), e = 0.68 + 0.12 * Math.sin(t * 2 + ph[0]) + 0.09 * Math.sin(t * 3 + ph[1]) + 0.05 * Math.sin(t * 7 + ph[2]) + 0.03 * Math.sin(t * 13 + ph[3]), d = Math.hypot(u, v) / e, k = clamp((1.02 - d) / 0.07, 0, 1), o = (j * 256 + i) * 4; a.data[o] = c[0]; a.data[o + 1] = c[1]; a.data[o + 2] = c[2]; a.data[o + 3] = 255 * k * al * (0.86 + 0.14 * Math.min(1, d)); } x.putImageData(a, 0, 0); });
  const skid = canvas(64, 512, (x, w, h) => { const r = rng(5); for (let j = 0; j < h; j++) { const k = Math.min(1, j / 90) * Math.min(1, (h - j) / 20) * (0.62 + 0.2 * r()); x.fillStyle = `rgba(12,12,13,${k * 0.75})`; x.fillRect(12, j, 40, 1); x.fillStyle = `rgba(12,12,13,${k * 0.25})`; x.fillRect(9, j, 46, 1); } });
  TX = { ver: mk(blob([92, 10, 9], 3, 0.92), 0.92, 0.35), olaj: mk(blob([14, 13, 14], 8, 0.8), 0.85, 0.15), viz: mk(blob([24, 34, 30], 12, 0.5), 0.8, 0.1), fek: mk(skid, 0.9, 0.95) }; return TX;
}
/** kind: 'ver' | 'olaj' | 'viz' | 'fek' (féknyom) */
export function decal(kind, w, l, x, y, z, ry = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), decals()[kind]); m.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(m); g.position.set(x, y + 0.02, z); g.rotation.y = ry; m.receiveShadow = true; m.renderOrder = 1; return g; }

/** Gőz a felnyílt motorháztető alól. */
let SM = null;
export class Smoke {
  constructor(x, y, z, dark = false) {
    SM ||= canvas(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    this.g = new THREE.Group(); this.g.position.set(x, y, z); this.L = []; for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SM, color: dark ? 0x55585c : 0xdfe3e6, transparent: true, depthWrite: false, opacity: 0 })); s.t = i / 9; s.a = i * 2.4; this.g.add(s); this.L.push(s); }
  }
  update(dt, night) { for (const s of this.L) { s.t += dt * 0.22; if (s.t > 1) { s.t -= 1; s.a += 1.3; } const t = s.t; s.position.set(Math.cos(s.a) * 0.25 + t * 0.9, t * 2.6, Math.sin(s.a) * 0.25 + t * 0.4); s.scale.setScalar(0.5 + t * 2.1); s.material.rotation = s.a + t; s.material.opacity = 0.42 * smoothstep(0, 0.12, t) * (1 - t) * (1 - night * 0.6); } }
}

// ───────── rendőrautó ─────────
let PT = null;
/** Álló járőrkocsi villogó kék fényhíddal; a visszaadott csoport .blink(t) hívásra villog. */
export function policeCar(fleet, at, seed = 1) {
  const g = wreck(fleet, 'estate', 0xf4f5f5, at, { crack: false, seed, look: 0.1, hazard: false }), t = g.type, q = new THREE.Group(); q.position.set(at.x, at.y, at.z); q.rotation.set(-(at.pitch || 0), at.hd, 0, 'YXZ'); g.add(q);
  const b = new Body(), h = t.h; b.box(V(0, h + 0.045, -0.12), 1.12, 0.04, 0.22, 0x17191b); for (const s of [1, -1]) b.box(V(s * 0.5, h + 0.02, -0.12), 0.06, 0.05, 0.14, 0x17191b); q.add(b.mesh());
  const lamp = [1, -1].map((s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.24), new THREE.MeshBasicMaterial({ color: 0x1240ff, toneMapped: false })); m.position.set(s * 0.29, h + 0.115, -0.12); q.add(m); return m; }), halo = [1, -1].map((s) => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: 0x2a5cff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); p.position.set(s * 0.29, h + 0.13, -0.12); q.add(p); return p; });
  PT ||= canvas(1024, 128, (c, w, hh) => { c.fillStyle = '#12479b'; c.fillRect(0, 26, w, 76); c.fillStyle = '#e8c61c'; c.fillRect(0, 14, w, 12); c.fillRect(0, 102, w, 12); c.fillStyle = '#ffffff'; c.font = '700 66px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('R E N D Ő R S É G', w / 2, 66); });
  const mt = new THREE.MeshStandardMaterial({ map: PT, roughness: 0.35, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.26), mt); m.position.set(s * (t.w / 2 + 0.006), 0.77, -0.02); m.rotation.y = (s * Math.PI) / 2; q.add(m); }
  g.blink = (time, night) => { const f = (time * 2.1) % 1, a = f < 0.09 || (f > 0.17 && f < 0.26), c = (f > 0.5 && f < 0.59) || (f > 0.67 && f < 0.76); [a, c].forEach((on, i) => { lamp[i].material.color.setHex(on ? 0x6f9dff : 0x0a1f7a); halo[i].scale.setScalar(on ? 1.5 + night * 2.2 : 0.01); }); }; return g;
}

/** Egy jelenet: tárgyak, roncsok, ütközőtestek egy csoportban; y a talajból. */
export class Scene {
  constructor(parent, fleet, x, y, z, ground) { this.g = new THREE.Group(); this.g.position.set(x, 0, z); parent.add(this.g); this.x = x; this.z = z; this.y = y; this.fleet = fleet; this.ground = ground; this.obbs = []; this.tick = []; this.haz = []; }
  _y(x, z) { return this.ground(x, z, this.y).y; }
  put(o, x, z, ry = 0, { rx = 0, rz = 0, dy = 0, s = 1 } = {}) { const m = o instanceof Body ? o.mesh() : o; m.position.set(x - this.x, this._y(x, z) + dy, z - this.z); m.rotation.set(rx, ry, rz, 'YXZ'); m.scale.setScalar(s); this.g.add(m); return m; }
  mark(kind, w, l, x, z, ry = 0) { const d = decal(kind, w, l, x - this.x, this._y(x, z), z - this.z, ry); this.g.add(d); return d; }
  /** Az út lejtéséhez igazított helyzet a két tengely alól. */
  pose(x, z, hd, l = 2.6) { const s = Math.sin(hd) * l * 0.5, c = Math.cos(hd) * l * 0.5, a = this._y(x + s, z + c), b = this._y(x - s, z - c); return { x: x - this.x, y: (a + b) / 2, z: z - this.z, hd, pitch: Math.atan2(a - b, l) }; }
  solid(x, z, hl, hw, hd, y = this.y) { const o = makeOBB(x, z, hl, hw, Math.sin(hd), Math.cos(hd)); o.vx = o.vz = 0; o.y = y; this.obbs.push(o); return o; }
  car(type, color, x, z, hd, o = {}) { const at = this.pose(x, z, hd); if (o.roll) { const t = this.fleet.types[type]; at.roll = o.roll; const up = Math.abs(o.roll) > 2.4; at.y += up ? t.h - 0.12 : t.w / 2; } const w = wreck(this.fleet, type, color, at, o), t = w.type; this.g.add(w); if (w.body.hazard) this.haz.push(w.body.hazard); this.solid(x, z, t.l / 2 - 0.1, (o.roll && Math.abs(o.roll) < 2.4 ? t.h : t.w) / 2, hd); return w; }
  police(x, z, hd) { const p = policeCar(this.fleet, this.pose(x, z, hd)); this.g.add(p); this.tick.push(p); this.solid(x, z, p.type.l / 2, p.type.w / 2, hd); return p; }
  smoke(x, z, h, dark) { const s = new Smoke(x - this.x, this._y(x, z) + h, z - this.z, dark); this.g.add(s.g); (this.sm ||= []).push(s); }
  update(dt, time) { const on = (time * 1.6) % 1 < 0.5 ? 1 : 0; for (const h of this.haz) if (h.on !== on) { h.on = on; h.setZ(0, on); h.setW(0, on); h.needsUpdate = true; } for (const p of this.tick) p.blink(time, U.uNight.value); for (const s of this.sm || []) s.update(dt, U.uNight.value); }
  dispose() { this.g.parent && this.g.parent.remove(this.g); this.g.traverse((m) => { if (m.isMesh && m.geometry) m.geometry.dispose(); if (m.isSprite) m.material.dispose(); }); this.obbs.length = 0; }
}
