// Emberalakok: ízületekből felépített test, arc, ruha, cipő; álló, ülő, térdelő és fekvő helyzetben. Hordágy.
import * as THREE from 'three';
import { M } from '../world/materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), COL = new Map();
const C = (h) => { let c = COL.get(h); if (!c) COL.set(h, (c = new THREE.Color(h))); return c; };
const dark = (h, k = 0.7) => '#' + C(h).clone().multiplyScalar(k).getHexString();

/** Hálóépítő: elliptikus csövek, gömbök, dobozok színes csúcsokkal. */
export class Body {
  constructor() { this.P = []; this.N = []; this.K = []; this.I = []; }
  _v(p, n, c) { this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.K.push(c.r, c.g, c.b); return this.P.length / 3 - 1; }
  /** Pontokon átfutó cső. pts: [Vector3], r: [[oldalra, előre]] vagy szám; fw: „előre” irány a keresztmetszethez; cols: szakaszonkénti szín. */
  tube(pts, r, col, { fw = V(0, 0, 1), n = 10, caps = true } = {}) {
    if (Body.q < 1) { const r0 = Array.isArray(r[0]) ? r[0][0] : r[0]; if (r0 < 0.012) return this; n = Math.max(5, Math.round(n * Body.q)); }
    const m = pts.length, rows = [], F = [];
    for (let i = 0; i < m; i++) { const t = pts[Math.min(m - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), s = new THREE.Vector3().crossVectors(fw, t); if (s.lengthSq() < 1e-4) s.crossVectors(V(1, 0, 0), t); s.normalize(); F.push([s, new THREE.Vector3().crossVectors(t, s).normalize(), t]); }
    const R = (i) => (Array.isArray(r[i]) ? r[i] : [r[i], r[i]]), cc = (i) => C(Array.isArray(col) ? col[Math.min(i, col.length - 1)] : col), split = Array.isArray(col);
    const ring = (i, c) => { const [s, f] = F[i], [a, b] = R(i), L = []; for (let k = 0; k <= n; k++) { const q = (k / n) * 6.2832, x = Math.cos(q), y = Math.sin(q), p = pts[i].clone().addScaledVector(s, x * a).addScaledVector(f, y * b), nn = s.clone().multiplyScalar(x / Math.max(a, 1e-3)).addScaledVector(f, y / Math.max(b, 1e-3)).normalize(); L.push(this._v(p, nn, c)); } return L; };
    for (let i = 0; i < m; i++) if (!split) rows.push(ring(i, cc(0)));
    for (let i = 0; i < m - 1; i++) { const A = split ? ring(i, cc(i)) : rows[i], B = split ? ring(i + 1, cc(i)) : rows[i + 1]; for (let k = 0; k < n; k++) this.I.push(A[k], A[k + 1], B[k], A[k + 1], B[k + 1], B[k]); }
    if (caps) for (const e of [0, m - 1]) { const [s, f, t] = F[e], [a, b] = R(e), sg = e ? 1 : -1, c = cc(e ? m - 2 : 0), h = Math.min(a, b) * 0.75; let prev = null; for (let j = 0; j <= 3; j++) { const u = (j / 3) * 1.5708, w = Math.cos(u), v = Math.sin(u), L = []; for (let k = 0; k <= n; k++) { const q = (k / n) * 6.2832, x = Math.cos(q), y = Math.sin(q), nn = s.clone().multiplyScalar(x * w).addScaledVector(f, y * w).addScaledVector(t, sg * v); L.push(this._v(pts[e].clone().addScaledVector(s, x * a * w).addScaledVector(f, y * b * w).addScaledVector(t, sg * v * h), nn.normalize(), c)); } if (prev) for (let k = 0; k < n; k++) { if (e) this.I.push(prev[k], prev[k + 1], L[k], prev[k + 1], L[k + 1], L[k]); else this.I.push(prev[k + 1], prev[k], L[k], prev[k + 1], L[k], L[k + 1]); } prev = L; } }
    return this;
  }
  /** Ellipszoid saját tengelyekkel; clip(u): csak a kijelölt rész marad (u: egységgömb pontja). */
  ball(c, rx, ry, rz, col, { m = null, n = 14, clip = null } = {}) {
    if (Body.q < 1) { if (Body.q < 0.6 && rx < 0.02) return this; n = Math.max(5, Math.round(n * Body.q)); }
    const k = C(col), h = Math.ceil(n * 0.7), g = []; for (let j = 0; j <= h; j++) for (let i = 0; i <= n; i++) { const a = (j / h) * 3.1416, b = (i / n) * 6.2832, u = V(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)), p = V(u.x * rx, u.y * ry, u.z * rz), nn = V(u.x / rx, u.y / ry, u.z / rz).normalize(); if (m) { p.applyMatrix4(m); nn.transformDirection(m); } g.push([this._v(p.add(c), nn, k), u]); }
    for (let j = 0; j < h; j++) for (let i = 0; i < n; i++) { const a = g[j * (n + 1) + i], b = g[j * (n + 1) + i + 1], d = g[(j + 1) * (n + 1) + i], e = g[(j + 1) * (n + 1) + i + 1]; if (clip && !(clip(a[1]) && clip(b[1]) && clip(d[1]) && clip(e[1]))) continue; this.I.push(a[0], b[0], d[0], b[0], e[0], d[0]); }
    return this;
  }
  box(c, w, h, d, col, m = null) { const g = new THREE.BoxGeometry(w, h, d); if (m) g.applyMatrix4(m); g.translate(c.x, c.y, c.z); return this.geo(g, col); }
  geo(g, col) { const p = g.attributes.position, n = g.attributes.normal, b = this.P.length / 3, k = C(col); for (let i = 0; i < p.count; i++) this._v(V(p.getX(i), p.getY(i), p.getZ(i)), V(n.getX(i), n.getY(i), n.getZ(i)), k); if (g.index) for (let i = 0; i < g.index.count; i++) this.I.push(g.index.getX(i) + b); else for (let i = 0; i < p.count; i++) this.I.push(i + b); return this; }
  build(mat4 = null) { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(this.K, 3)); o.setIndex(this.I); if (mat4) o.applyMatrix4(mat4); return o; }
  mesh(mat4 = null) { const m = new THREE.Mesh(this.build(mat4), M.prop); m.castShadow = m.receiveShadow = true; return m; }
}

/** Részletesség: 1 alatt kevesebb háromszögből áll a test (a távolabbi járókelőkhöz). */
Body.q = 1;

/** Testhelyzetek: ízületek a [bal, jobb] oldalra. A fekvő helyzet állva van megadva, a végén dől le. */
const STAND = { pel: [0, 0.95, 0], chest: [0, 1.27, 0], neck: [0, 1.47, -0.005], hip: 0.09, knee: [[0.1, 0.5, 0.02], [-0.1, 0.5, 0.02]], ank: [[0.105, 0.085, -0.02], [-0.105, 0.085, -0.02]], toe: [0.02, -0.02, 1], elb: [[0.265, 1.13, -0.03], [-0.265, 1.13, -0.03]], wr: [[0.28, 0.87, 0.05], [-0.28, 0.87, 0.05]], head: [0, 0, 0] };
const POSES = {
  all: STAND,
  telefon: { ...STAND, elb: [[0.265, 1.13, -0.03], [-0.3, 1.14, 0.12]], wr: [[0.27, 0.87, 0.06], [-0.13, 1.56, 0.07]], head: [0, 0, -0.12], phone: 1 },
  // hanyatt: egyik térd felhúzva, kar a hason / kitárva
  hanyatt: { ...STAND, knee: [[0.14, 0.53, 0.02], [-0.13, 0.62, 0.3]], ank: [[0.2, 0.11, -0.03], [-0.12, 0.28, -0.02]], elb: [[0.42, 1.2, -0.05], [-0.3, 1.12, 0.02]], wr: [[0.56, 1.0, -0.05], [-0.06, 1.08, 0.17]], head: [0, 0.35, 0.05], lie: 1 },
  labtoro: { ...STAND, knee: [[0.12, 0.52, 0.0], [-0.17, 0.52, 0.06]], ank: [[0.14, 0.1, -0.03], [-0.34, 0.16, 0.0]], elb: [[0.3, 1.14, -0.04], [-0.31, 1.14, -0.02]], wr: [[0.22, 0.9, 0.12], [-0.24, 0.88, 0.1]], head: [0.1, -0.25, 0], lie: 1 },
  // stabil oldalfekvés
  oldalt: { ...STAND, knee: [[0.09, 0.56, 0.22], [-0.09, 0.6, 0.34]], ank: [[0.09, 0.22, 0.02], [-0.09, 0.3, 0.06]], elb: [[0.2, 1.3, 0.27], [-0.21, 1.24, 0.26]], wr: [[0.14, 1.5, 0.3], [0.06, 1.42, 0.36]], head: [0.12, 0, 0.1], lie: 2 },
  hordagy: { ...STAND, elb: [[0.24, 1.14, 0.0], [-0.24, 1.14, 0.0]], wr: [[0.12, 0.98, 0.13], [-0.12, 0.98, 0.13]], lie: 1 },
  // földön ülve
  ul: { pel: [0, 0.13, -0.02], chest: [0, 0.44, -0.07], neck: [0, 0.65, -0.03], hip: 0.09, knee: [[0.15, 0.47, 0.36], [-0.14, 0.44, 0.38]], ank: [[0.12, 0.085, 0.62], [-0.13, 0.085, 0.66]], toe: [0.05, 0, 1], elb: [[0.28, 0.35, 0.08], [-0.28, 0.35, 0.08]], wr: [[0.06, 0.44, 0.17], [-0.03, 0.4, 0.18]], head: [0.32, 0.1, 0.05] },
  boka: { pel: [0, 0.13, -0.02], chest: [0, 0.42, 0.04], neck: [0, 0.6, 0.13], hip: 0.09, knee: [[0.12, 0.17, 0.45], [-0.16, 0.42, 0.36]], ank: [[0.12, 0.1, 0.87], [-0.13, 0.085, 0.56]], toe: [0.0, 0.7, 0.6], elb: [[0.26, 0.36, 0.3], [-0.24, 0.36, 0.3]], wr: [[0.16, 0.2, 0.6], [0.06, 0.2, 0.62]], head: [0.35, 0, 0] },
  // padon ülve (ülőmagasság 0,45)
  pad: { pel: [0, 0.57, 0], chest: [0, 0.88, 0.02], neck: [0, 1.08, 0.08], hip: 0.09, knee: [[0.12, 0.52, 0.44], [-0.12, 0.52, 0.44]], ank: [[0.12, 0.085, 0.42], [-0.12, 0.085, 0.46]], toe: [0.03, 0, 1], elb: [[0.28, 0.82, 0.12], [-0.28, 0.82, 0.12]], wr: [[0.05, 0.93, 0.21], [-0.05, 0.89, 0.22]], head: [0.35, 0, 0.05] },
  padhas: { pel: [0, 0.57, 0], chest: [0, 0.88, -0.05], neck: [0, 1.09, -0.05], hip: 0.09, knee: [[0.19, 0.52, 0.42], [-0.19, 0.52, 0.42]], ank: [[0.2, 0.085, 0.42], [-0.2, 0.085, 0.46]], toe: [0.1, 0, 1], elb: [[0.31, 0.8, 0.0], [-0.31, 0.8, 0.0]], wr: [[0.13, 0.72, 0.29], [-0.13, 0.68, 0.28]], head: [-0.15, 0.1, 0.1] },
  // térdelve a sérült mellett
  terdel: { pel: [0, 0.42, -0.08], chest: [0, 0.71, 0.05], neck: [0, 0.88, 0.16], hip: 0.09, knee: [[0.13, 0.08, 0.16], [-0.13, 0.08, 0.16]], ank: [[0.11, 0.09, -0.28], [-0.11, 0.09, -0.28]], toe: [0, -1, 0.1], elb: [[0.25, 0.55, 0.3], [-0.24, 0.55, 0.3]], wr: [[0.12, 0.35, 0.47], [-0.1, 0.34, 0.5]], head: [0.45, 0, 0] },
  guggol: { pel: [0, 0.4, -0.12], chest: [0, 0.68, 0.0], neck: [0, 0.86, 0.1], hip: 0.09, knee: [[0.15, 0.5, 0.28], [-0.13, 0.08, 0.2]], ank: [[0.14, 0.085, 0.14], [-0.12, 0.1, -0.22]], toe: [0, 0, 1], elb: [[0.25, 0.55, 0.26], [-0.24, 0.52, 0.26]], wr: [[0.1, 0.4, 0.46], [-0.1, 0.36, 0.48]], head: [0.4, 0, 0] },
};

/**
 * Ember. pose: testhelyzet neve; top, pants, skin, hair, shoe: színek; female, old, child, long (hosszú ujj), jacket (nyitott kabát színe), vest: egyenruha fényvisszaverő csíkkal,
 * helmet: sisak színe, belly: várandós, skirt: szoknya színe, wound: {fej, terd, konyok} kötés vagy horzsolás, blanket: takaró, arms: false → karok nélkül.
 */
export function human(o = {}) {
  const { pose = 'all', top = 0x3a6ea5, pants = 0x2d3440, skin = 0xd9a582, hair = 0x3b2a1e, shoe = 0x26262a, female = false, old = false, child = false, long = false, vest = false, jacket = null, helmet = null, belly = false, skirt = null, wound = null, blanket = null, arms = true, cap = null } = o;
  const Q = POSES[pose], g = new Body(), v = (a) => V(a[0], a[1], a[2]), pel = v(Q.pel), ch = v(Q.chest), nk = v(Q.neck), wd = female ? 0.9 : 1, hipw = female ? 1.06 : 1, up = nk.clone().sub(ch).normalize(), fat = o.fat || 0;
  // törzs: csípő, derék, mellkas, váll
  const sp = (t) => (t < 0.6 ? pel.clone().lerp(ch, t / 0.6) : ch.clone().lerp(nk, (t - 0.6) / 0.4)), fwd = V(0, -up.z, Math.max(0.05, up.y)).normalize(), tc = vest ? top : jacket ?? top;
  const T = [[-0.1, 0.13, 0.1], [0, 0.158 * hipw, 0.118], [0.16, 0.152 * hipw, 0.112], [0.34, 0.134 * wd + fat * 0.03, 0.1 + fat * 0.05], [0.55, 0.158 * wd, 0.113 + (female ? 0.012 : 0)], [0.72, 0.172 * wd, 0.118 + (female ? 0.02 : 0)], [0.86, 0.17 * wd, 0.1], [0.95, 0.125 * wd, 0.078], [1.01, 0.062, 0.058]];
  const body = T.map(([t, a, b]) => [sp(t), [a, b]]); if (T[0][0] < 0) body[0][0] = pel.clone().addScaledVector(ch.clone().sub(pel).normalize(), -0.05);
  g.tube(body.slice(0, 3).map((q) => q[0]), body.slice(0, 3).map((q) => q[1]), skirt ?? pants, { fw: fwd, n: 16 }); g.tube(body.slice(2).map((q) => q[0]), body.slice(2).map((q) => [q[1][0] + 0.006, q[1][1] + 0.006]), tc, { fw: fwd, n: 18, caps: false });
  g.tube([sp(0.155), sp(0.185)], [[0.166 * hipw, 0.126], [0.165 * hipw, 0.125]], vest ? dark(top, 0.5) : 0x1d1a18, { fw: fwd, n: 16, caps: false }); // öv
  if (jacket !== null && !female) { const f = fwd.clone(); g.tube([sp(0.2), sp(0.5), sp(0.82)].map((p, i) => p.addScaledVector(f, [0.099, 0.108, 0.096][i])), [[0.045, 0.034], [0.05, 0.036], [0.05, 0.03]], top, { fw: f, n: 8, caps: false }); }
  if (belly) g.ball(sp(0.33).addScaledVector(fwd, 0.1), 0.145, 0.165, 0.135, top);
  if (female && !vest) for (const s of [1, -1]) g.ball(sp(0.68).addScaledVector(fwd, 0.082).add(V(s * 0.068, 0, 0)), 0.066, 0.062, 0.05, jacket ?? top, { n: 10 });
  if (vest) { for (const t of [0.4, 0.68]) g.tube([sp(t - 0.05), sp(t + 0.05)], [[0.167, 0.127], [0.177, 0.134]], 0xdfe6e8, { fw: fwd, n: 18, caps: false }); g.box(sp(0.78).addScaledVector(fwd, 0.118).add(V(0.075, 0, 0)), 0.075, 0.03, 0.012, 0x14387a); g.box(sp(0.8).addScaledVector(fwd, -0.108), 0.2, 0.07, 0.01, 0x14387a); }
  // nyak, gallér, fej
  g.tube([sp(0.97), nk.clone().addScaledVector(up, 0.085)], [0.054, 0.05], skin, { fw: fwd, n: 12 }); g.tube([sp(0.975), sp(1.05)], [[0.07, 0.066], [0.061, 0.057]], vest || jacket !== null ? tc : dark(top, 0.85), { fw: fwd, n: 14, caps: false });
  const e = new THREE.Euler(Q.head[0] + Math.atan2(up.z, up.y) * 0.5, Q.head[1], Q.head[2], 'YXZ'), H = new THREE.Matrix4().makeRotationFromEuler(e), hc = nk.clone().addScaledVector(up, 0.06).add(V(0, 0.105, 0.012).applyMatrix4(H)), at = (x, y, z) => V(x, y, z).applyMatrix4(H).add(hc), ks = child ? 1.18 : 1, B = (x, y, z, a, b, c, col, opt = {}) => g.ball(at(x * ks, y * ks, z * ks), a * ks, b * ks, c * ks, col, { m: H, n: 10, ...opt });
  B(0, 0.022, -0.012, 0.079, 0.099, 0.095, skin, { n: 18 }); B(0, -0.035, 0.022, 0.063, 0.075, 0.066, skin, { n: 14 }); B(0, -0.083, 0.05, 0.034, 0.026, 0.026, skin); // koponya, arc, áll
  B(0, -0.004, 0.092, 0.012, 0.026, 0.015, skin); B(0, -0.022, 0.096, 0.017, 0.012, 0.014, skin); // orr
  for (const s of [1, -1]) { B(s * 0.079, -0.002, -0.006, 0.012, 0.03, 0.019, dark(skin, 0.92)); B(s * 0.03, 0.017, 0.0745, 0.0135, 0.0085, 0.009, 0xf3efe9); B(s * 0.03, 0.017, 0.0815, 0.0058, 0.0062, 0.004, o.eye || 0x3a2a1c, { n: 7 }); B(s * 0.031, 0.036, 0.0775, 0.0175, 0.0042, 0.0075, old ? 0xa9a59e : dark(hair, 0.8), { n: 8 }); }
  B(0, -0.054, 0.0805, 0.0215, 0.0052, 0.0065, female ? 0xb35a55 : dark(skin, 0.68), { n: 8 }); if (o.beard) B(0, -0.05, 0.03, 0.066, 0.066, 0.061, hair, { n: 14, clip: (u) => u.y < 0.12 && u.z > -0.3 });
  if (helmet) { B(0, 0.05, -0.012, 0.103, 0.098, 0.128, helmet, { n: 18, clip: (u) => u.y > -0.12 }); for (const x of [-0.05, 0, 0.05]) B(x, 0.128 - Math.abs(x) * 0.35, 0, 0.009, 0.02, 0.085, 0x16181a); B(0, 0.028, 0.0, 0.106, 0.02, 0.13, 0x1a1c1e, { n: 16 }); }
  else { const hl = (u) => u.y > 0.42 || (u.z < 0.42 && u.y > 0.02) || (u.z < 0.05 && u.y > -0.42) || (u.z < -0.35 && u.y > (female ? -0.75 : -0.5)); B(0, 0.036, -0.016, 0.0935, 0.101, 0.103, hair, { n: 20, clip: hl }); if (!old) B(0.02, 0.105, 0.035, 0.058, 0.028, 0.05, hair); if (female) { B(0, -0.045, -0.062, 0.08, 0.115, 0.045, hair, { n: 14 }); if (!o.bun) for (const s of [1, -1]) B(s * 0.075, -0.05, -0.012, 0.02, 0.1, 0.042, hair, { n: 12 }); if (o.bun) B(0, 0.055, -0.115, 0.036, 0.036, 0.034, hair); } }
  if (cap !== null) { B(0, 0.062, -0.012, 0.093, 0.075, 0.106, cap, { n: 16, clip: (u) => u.y > -0.05 }); B(0, 0.062, 0.115, 0.062, 0.007, 0.05, dark(cap, 0.7)); }
  // lábak: comb, térd, vádli, cipő
  const td = v(Q.toe).normalize();
  Q.ank.forEach((a0, i) => { const s = i ? -1 : 1, h = pel.clone().add(V(s * Q.hip * hipw, -0.015, 0)), k = v(Q.knee[i]), a = v(a0), kn = [0.066, 0.068], bare = skirt !== null || o.shorts, thigh = bare ? [skirt !== null ? skin : pants, skin] : pants;
    g.tube([h, h.clone().lerp(k, 0.55), k.clone().lerp(h, 0.12), k], [[0.092, 0.098], [0.078, 0.082], kn, [0.06, 0.063]], bare ? skin : pants, { n: 12 }); if (o.shorts) g.tube([h, h.clone().lerp(k, 0.75)], [[0.097, 0.104], [0.09, 0.092]], pants, { n: 12, caps: false }); void thigh;
    const cf = k.clone().lerp(a, 0.35), back = V(0, 0, -0.018); g.tube([k, cf.add(back), k.clone().lerp(a, 0.75), a], [[0.06, 0.063], [0.057, 0.063], [0.05, 0.053], bare ? [0.036, 0.04] : [0.052, 0.058]], bare ? skin : pants, { n: 12 });
    const dir = td.clone().add(V(s * 0.12, 0, 0)).normalize(), z = a.clone().addScaledVector(dir, 0.055), m = new THREE.Matrix4().lookAt(V(0, 0, 0), dir.clone().negate(), Math.abs(dir.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0)); const y1 = V(0, -0.045, 0).applyMatrix4(m), y2 = V(0, -0.068, 0).applyMatrix4(m);
    g.ball(z.clone().add(y1), 0.05, 0.043, 0.135, shoe, { m, n: 12 }); g.box(z.clone().add(y2), 0.088, 0.024, 0.255, o.sole ?? dark(shoe, 0.55), m); if (vest) g.tube([k.clone().lerp(a, 0.45), k.clone().lerp(a, 0.6)], [[0.061, 0.068], [0.059, 0.066]], 0xdfe6e8, { n: 12, caps: false });
    if (wound && wound.terd && i) g.tube([k.clone().lerp(h, 0.1), k.clone().lerp(a, 0.12)], [[0.072, 0.076], [0.07, 0.074]], 0xeceae4, { n: 12, caps: false });
  });
  if (skirt !== null) { const a = sp(0.13), kn = v(Q.knee[0]).add(v(Q.knee[1])).multiplyScalar(0.5); g.tube([a, a.clone().lerp(kn, 0.5), a.clone().lerp(kn, 0.92)], [[0.2, 0.135], [0.222, 0.155], [0.24, 0.17]], skirt, { fw: fwd, n: 18, caps: false }); }
  // karok
  const arm = (G, i, off = V(0, 0, 0)) => { const s = i ? -1 : 1, sh = sp(0.87).add(V(s * 0.166 * wd, -0.012, 0)).sub(off), el = v(Q.elb[i]).sub(off), w = v(Q.wr[i]).sub(off), hd = w.clone().sub(el).normalize(), sl = long || vest || jacket !== null;
    G.tube([sh, sh.clone().lerp(el, 0.45), el], [[0.054, 0.058], [0.049, 0.052], [0.043, 0.045]], tc, { n: 10 }); G.tube([el, el.clone().lerp(w, 0.35), w], sl ? [0.046, 0.045, 0.04] : [0.04, 0.041, 0.027], sl ? tc : skin, { n: 10 }); if (!sl) G.tube([el.clone().lerp(sh, 0.3), el.clone().lerp(sh, 0.05)], [0.056, 0.053], tc, { n: 10, caps: false });
    const pl = w.clone().addScaledVector(hd, 0.05), m = new THREE.Matrix4().lookAt(V(0, 0, 0), hd.clone().negate(), V(s, 0.2, 0)), hs = vest ? 0x3f6fae : skin; G.ball(pl, 0.024, 0.04, 0.052, hs, { m, n: 10 }); for (let k = 0; k < 4; k++) { const o2 = V(0, (k - 1.5) * 0.017, 0).applyMatrix4(m), a = pl.clone().add(o2).addScaledVector(hd, 0.03), b = a.clone().addScaledVector(hd, 0.045 - Math.abs(k - 1.4) * 0.006).add(V(-s * 0.012, 0, 0.004)); G.tube([a, b], [0.0095, 0.008], hs, { n: 6 }); } G.tube([pl.clone().add(V(0, 0.028, 0).applyMatrix4(m)), pl.clone().add(V(0, 0.05, 0).applyMatrix4(m)).addScaledVector(hd, 0.03)], [0.011, 0.009], hs, { n: 6 });
    if (wound && wound.konyok && i === 0) G.tube([el.clone().lerp(w, 0.15), el.clone().lerp(w, 0.6)], [0.049, 0.045], 0xeceae4, { n: 10, caps: false }); if (Q.phone && i) G.box(pl.clone().add(V(0.012, 0.02, 0.0)), 0.014, 0.14, 0.07, 0x101214); };
  const root = new THREE.Group(); let R = null; if (Q.lie) { R = new THREE.Matrix4().makeRotationX(-Math.PI / 2); const lift = new THREE.Matrix4().makeTranslation(0, Q.lie === 2 ? 0.2 : 0.125, 0.95); if (Q.lie === 2) R.multiply(new THREE.Matrix4().makeRotationY(-1.35)); R.premultiply(lift); }
  if (wound && wound.fej) { g.tube([at(0, 0.028, 0), at(0, 0.068, -0.004)], [[0.09 * ks, 0.108 * ks], [0.088 * ks, 0.106 * ks]], 0xefede7, { fw: V(0, 0, 1).applyMatrix4(H), n: 18, caps: false }); B(0.05, 0.05, 0.085, 0.017, 0.012, 0.006, 0x8e1a17, { n: 7 }); }
  if (blanket !== null) { const y = (t, a, b, z) => [V(0, t, z), [a, b]], q = [y(1.12, 0.25, 0.15, 0.03), y(0.95, 0.27, 0.16, 0.03), y(0.55, 0.25, 0.14, 0.03), y(0.12, 0.2, 0.15, 0.04), y(-0.02, 0.17, 0.15, 0.05)]; g.tube(q.map((p) => p[0]), q.map((p) => p[1]), blanket, { n: 18 }); }
  if (arms === 'free') { root.arms = [0, 1].map((i) => { const G = new Body(), p = sp(0.87).add(V((i ? -1 : 1) * 0.166 * wd, -0.012, 0)), a = new THREE.Group(); arm(G, i, p); a.position.copy(p); a.add(G.mesh()); root.add(a); return a; }); } else if (arms) { arm(g, 0); arm(g, 1); }
  root.add(g.mesh(R)); return root;
}

/** Álló alak; a karok külön csoportban, hogy integetni tudjon. */
export function person({ scale = 1, ...o } = {}) { const g = human({ ...o, arms: 'free' }); g.scale.setScalar(scale); return g; }
/** Fekvő beteg a hordágyon, takaróval; feje a -Z irányban. */
export function lying({ scale = 1, ...o } = {}) { const g = human({ pose: 'hordagy', ...o, blanket: o.blanket ? 0xe07a22 : null }); g.scale.setScalar(scale); return g; }

export function stretcher() {
  const g = new Body(), Y = 0xf2c21a, S = 0xaab2b7, D = 0x1d2226; g.box(V(0, 0.77, 0.05), 0.6, 0.1, 1.95, D); g.box(V(0, 0.835, 0.32), 0.54, 0.05, 1.35, 0x2b3137); g.box(V(0, 0.86, -0.72), 0.5, 0.07, 0.42, 0xe8eef0, new THREE.Matrix4().makeRotationX(0.14));
  for (const s of [1, -1]) {
    g.tube([V(s * 0.32, 0.79, -1.02), V(s * 0.32, 0.79, 1.14)], [0.018, 0.018], Y, { n: 8 }); g.tube([V(s * 0.33, 0.8, -0.35), V(s * 0.33, 0.98, -0.3), V(s * 0.33, 0.98, 0.3), V(s * 0.33, 0.8, 0.35)], [0.011, 0.011, 0.011, 0.011], S, { n: 7 });
    g.tube([V(s * 0.27, 0.75, -0.75), V(s * 0.25, 0.2, 0.55)], [0.017, 0.017], S, { n: 8 }); g.tube([V(s * 0.27, 0.75, 0.75), V(s * 0.25, 0.2, -0.55)], [0.017, 0.017], S, { n: 8 }); g.tube([V(s * 0.25, 0.2, -0.72), V(s * 0.25, 0.2, 0.72)], [0.016, 0.016], Y, { n: 8 });
    for (const z of [0.7, -0.7]) { g.tube([V(s * 0.25, 0.2, z), V(s * 0.25, 0.09, z)], [0.02, 0.02], S, { n: 8 }); g.tube([V(s * 0.25 - 0.022, 0.09, z), V(s * 0.25 + 0.022, 0.09, z)], [0.09, 0.09], 0x15181a, { fw: V(0, 1, 0), n: 16 }); g.tube([V(s * 0.25 - 0.026, 0.09, z), V(s * 0.25 + 0.026, 0.09, z)], [0.045, 0.045], 0x8d9498, { fw: V(0, 1, 0), n: 12 }); }
  }
  for (const z of [-0.25, 0.3, 0.75]) g.box(V(0, 0.842, z), 0.62, 0.022, 0.06, 0x14387a); g.tube([V(-0.32, 0.79, 1.14), V(0.32, 0.79, 1.14)], [0.018, 0.018], Y, { fw: V(0, 1, 0), n: 8 }); g.tube([V(-0.32, 0.79, -1.02), V(0.32, 0.79, -1.02)], [0.018, 0.018], Y, { fw: V(0, 1, 0), n: 8 });
  const r = new THREE.Group(); r.add(g.mesh()); return r;
}
export { V, C };
