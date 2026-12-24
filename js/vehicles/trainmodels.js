// Vasúti járművek: HÉV, FLIRT motorvonat, mozdony, InterCity-kocsi és tehervagon. Hossztengely: +Z.
import * as THREE from 'three';
import { Tri, boxy } from './models.js';

const col = (h) => new THREE.Color(h);
const GLASS = col(0x141c22), BLACK = col(0x1c1e20), DARK = col(0x2b2d2f), LAMP = col(0xfff3d6).multiplyScalar(1.8);
const HV = { body: 0x2f6b45, band: 0xe9e2c4, roof: 0x9aa09c }, FL = { body: 0xf3f4f3, band: 0xd62330, roof: 0xb9bec1 }, IC = { body: 0xf2f3f4, band: 0x1d4f9e, roof: 0xa7adb1 }, LO = { body: 0xc5202c, band: 0xf3f3f1, roof: 0x73787b };

function side(t, W, s, y0, y1, z0, z1, k, o = 0.008) { const x = s * (W + o); if (s > 0) t.q([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], k); else t.q([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], k); }
function under(t, L) {
  for (const z of [L * 0.7, -L * 0.7]) { t.box(-1.15, 0.28, z - 1.5, 1.15, 0.98, z + 1.5, BLACK); for (const s of [1, -1]) for (const a of [-0.95, 0.95]) t.wheel(s * 0.72, 0.46, z + a, 0.46, 0.14, s, 10); }
  t.box(-1.2, 0.42, -L * 0.42, 1.2, 0.98, L * 0.42, DARK);
}
/** Döntött homlokfal vezetőállással a +Z végen. */
function nose(t, L, W, y0, y1, d, k, k2) {
  const S = [[L - d, W, y1], [L - d * 0.42, W * 0.93, y1 - 0.06], [L - d * 0.1, W * 0.84, y0 + 1.35], [L, W * 0.78, y0 + 0.55], [L, W * 0.78, y0 - 0.35]];
  for (let i = 0; i < S.length - 1; i++) {
    const [za, wa, ya] = S[i], [zb, wb, yb] = S[i + 1], c = i === 1 ? GLASS : i === 2 ? k2 : k;
    t.q([wa * 0.86, ya, za], [-wa * 0.86, ya, za], [-wb * 0.95, yb, zb], [wb * 0.95, yb, zb], c);
    for (const s of [1, -1]) { const a = [wa * s, y0 - 0.35, za], b = [wb * s, y0 - 0.35, zb], e = [wb * s * 0.95, yb, zb], f = [wa * s * 0.86, ya, za]; if (s < 0) t.q(a, b, e, f, i === 1 ? k2 : k); else t.q(f, e, b, a, i === 1 ? k2 : k); }
  }
  for (const s of [1, -1]) t.box(s * 0.72 - 0.16, y0 + 0.28, L - 0.05, s * 0.72 + 0.16, y0 + 0.44, L + 0.03, LAMP);
  t.box(-0.2, y0 - 0.2, L - 0.05, 0.2, y0 + 0.05, L + 0.35, BLACK);
}
function coach(len, C, cab, n, doors) {
  const t = new Tri(), L = len / 2 - 0.22, W = 1.42, y0 = 0.95, y1 = 3.75, B = col(C.body), K = col(C.band), d = cab ? 2.2 : 0, e = L - d;
  boxy(t, W, y0, y1, -L, e, B, 0.42); if (cab) nose(t, L, W, y0, y1, d, B, K);
  for (const s of [1, -1]) {
    side(t, W, s, y0 + 0.02, y0 + 0.5, -L, e, K); side(t, W, s, 1.72, 2.72, -L + 0.5, e - 0.4, GLASS);
    const st = (e - 0.4 - (-L + 0.5)) / n; for (let i = 1; i < n; i++) side(t, W, s, 1.7, 2.74, -L + 0.5 + st * i - 0.07, -L + 0.5 + st * i + 0.07, B, 0.014);
    for (const z of doors) { side(t, W, s, 1.0, 3.1, z - 0.7, z + 0.7, K, 0.02); side(t, W, s, 1.8, 2.8, z - 0.5, z - 0.06, GLASS, 0.026); side(t, W, s, 1.8, 2.8, z + 0.06, z + 0.5, GLASS, 0.026); }
  }
  t.box(-1.0, 3.76, -L * 0.8, 1.0, 4.02, Math.min(e, L * 0.7), col(C.roof));
  t.box(-0.95, 1.0, -L - 0.24, 0.95, 3.3, -L, DARK); if (!cab) t.box(-0.95, 1.0, L, 0.95, 3.3, L + 0.24, DARK);
  under(t, L); return t;
}
function panto(t, z) { t.box(-0.5, 4.0, z - 0.5, 0.5, 4.1, z + 0.5, BLACK); t.box(-0.04, 4.1, z - 0.4, 0.04, 4.75, z - 0.3, BLACK); t.box(-0.04, 4.7, z - 0.4, 0.04, 5.42, z + 0.2, BLACK); t.box(-0.85, 5.4, z + 0.12, 0.85, 5.46, z + 0.24, BLACK); }

export function trainTypes() {
  const T = {}, add = (k, len, t) => { T[k] = { len, geo: t.geo(0.5) }; };
  let t = coach(17.8, HV, true, 7, [-5.2, 0.4, 4.6]); add('hevCab', 17.8, t);
  t = coach(17.8, HV, false, 8, [-5.4, 0, 5.4]); panto(t, 0); add('hevMid', 17.8, t);
  t = coach(19.2, FL, true, 6, [-3.4, 3.2]); add('flirtCab', 19.2, t);
  t = coach(17.2, FL, false, 7, [-4.4, 4.4]); panto(t, 0); add('flirtMid', 17.2, t);
  t = coach(25.2, IC, false, 11, [-11.2, 11.2]); add('ic', 25.2, t);
  // mozdony: mindkét végén vezetőállás
  { t = new Tri(); const L = 9.4, W = 1.45, B = col(LO.body), K = col(LO.band); boxy(t, W, 1.0, 3.75, -L + 1.7, L - 1.7, B, 0.4); nose(t, L, W, 1.0, 3.75, 1.7, B, B);
    const n = t.p.length / 3, from = t.p.length; nose(t, L, W, 1.0, 3.75, 1.7, B, B); for (let i = from; i < t.p.length; i += 3) { t.p[i] *= -1; t.p[i + 2] *= -1; } void n;
    for (const s of [1, -1]) { side(t, W, s, 1.35, 1.75, -L + 1.8, L - 1.8, K); side(t, W, s, 2.2, 2.9, L - 2.9, L - 2.0, GLASS); side(t, W, s, 2.2, 2.9, -L + 2.0, -L + 2.9, GLASS); for (let i = 0; i < 5; i++) side(t, W, s, 2.35, 3.05, -4 + i * 1.7, -2.8 + i * 1.7, DARK); }
    t.box(-1.0, 3.76, -5, 1.0, 4.05, 5, col(LO.roof)); panto(t, 5.2); under(t, L); add('loco', 19.4, t); }
  // konténeres és zárt tehervagon
  for (const [id, a, b] of [['cargoA', 0x2d5f8e, 0xb5482f], ['cargoB', 0x6d4a35, 0x6d4a35]]) {
    t = new Tri(); const L = 7; t.box(-1.35, 0.85, -L, 1.35, 1.15, L, DARK); const A = col(a), B = col(b); t.box(-1.22, 1.15, -L + 0.2, 1.22, 3.7, -0.1, A); t.box(-1.22, 1.15, 0.1, 1.22, 3.7, L - 0.2, B);
    for (const s of [1, -1]) for (let i = 0; i < 12; i++) side(t, 1.22, s, 1.2, 3.65, -L + 0.45 + i * 1.12, -L + 0.6 + i * 1.12, col(i < 6 ? a : b).multiplyScalar(0.72), 0.01);
    for (const z of [L * 0.72, -L * 0.72]) { t.box(-1.1, 0.3, z - 1.1, 1.1, 0.85, z + 1.1, BLACK); for (const s of [1, -1]) for (const q of [-0.75, 0.75]) t.wheel(s * 0.72, 0.45, z + q, 0.45, 0.14, s, 10); }
    t.box(-0.15, 0.85, -L - 0.55, 0.15, 1.1, L + 0.55, BLACK); add(id, 15, t);
  }
  return T;
}
