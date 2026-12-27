// Véletlen útesemények a játékos körül: sávlezárás útépítéssel, karambol rendőrrel, teljes útlezárás, lerobbant jármű.
import * as THREE from 'three';
import { Scene, PROPS, debris } from '../game/kellek.js';
import { Body, V, human } from '../game/people.js';
import { coneGeometry, barrierGeometry, boardGeometry, worksMaterial } from './works.js';

const pick = (a) => a[(Math.random() * a.length) | 0], COL = [0x8f959a, 0xb4babe, 0x234a80, 0x94161d, 0x1a1d21, 0xeff1f1, 0x3f5c49], ORANGE = { top: 0xf0640f, pants: 0xe85c0c, vest: true, cap: 0xf4c81c, shoe: 0x4a3a28 };
export const NAMES = { sav: 'Sávlezárás', baleset: 'Baleset', lezaras: 'Útlezárás', defekt: 'Lerobbant jármű' };
const LIFE = 1150, WANT = 4;

// ───────── kellékek ─────────
let SG = null;
function signs() {
  if (SG) return SG; const T = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, color: 0xa8a8a8, roughness: 0.6, alphaTest: 0.5 }); }, F = '700 60px "Barlow Condensed","Arial Narrow",Arial,sans-serif';
  const tri = (g, w, h) => { g.lineJoin = 'round'; g.beginPath(); g.moveTo(w / 2, 26); g.lineTo(w - 18, h - 34); g.lineTo(18, h - 34); g.closePath(); g.fillStyle = '#f7f7f4'; g.strokeStyle = '#d01c1f'; g.lineWidth = 30; g.stroke(); g.fill(); };
  SG = {
    munka: T(256, 256, (g, w, h) => { tri(g, w, h); g.fillStyle = '#111'; g.beginPath(); g.arc(112, 96, 11, 0, 7); g.fill(); g.lineCap = 'round'; g.strokeStyle = '#111'; g.lineWidth = 15; g.beginPath(); g.moveTo(108, 118); g.lineTo(96, 150); g.lineTo(112, 172); g.lineTo(104, 200); g.moveTo(96, 150); g.lineTo(82, 200); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(108, 122); g.lineTo(136, 146); g.moveTo(122, 122); g.lineTo(158, 190); g.stroke(); g.beginPath(); g.moveTo(140, 204); g.quadraticCurveTo(170, 162, 200, 204); g.fill(); }),
    tilos: T(256, 256, (g) => { g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fillStyle = '#d01c1f'; g.fill(); g.beginPath(); g.arc(128, 128, 86, 0, 7); g.fillStyle = '#f7f7f4'; g.fill(); }),
    nyil: T(256, 256, (g) => { g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(128, 128, 115, 0, 7); g.fillStyle = '#0b57a4'; g.fill(); g.fillStyle = '#fff'; g.save(); g.translate(128, 128); g.rotate(2.356); g.fillRect(-13, -30, 26, 95); g.beginPath(); g.moveTo(-50, -14); g.lineTo(0, -80); g.lineTo(50, -14); g.fill(); g.restore(); }),
    tabla: T(512, 256, (g, w, h) => { g.fillStyle = '#f5c518'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#111'; g.textAlign = 'center'; g.font = F.replace('60', '78'); g.fillText('ÚTLEZÁRÁS', w / 2, 118); g.font = F.replace('60', '58'); g.fillText('TERELŐÚT', w / 2, 200); }),
  }; return SG;
}
/** Hordozható tábla talpon. */
function sign(kind, size = 0.8, h = 1.25) {
  const g = new THREE.Group(), b = new Body(), w = kind === 'tabla' ? size * 1.7 : size, hh = kind === 'tabla' ? size * 0.85 : size; b.box(V(0, 0.05, 0), 0.62, 0.1, 0.42, 0x1b1c1e); b.tube([V(0, 0.1, 0), V(0, h + hh * 0.5, 0)], [0.025, 0.025], 0x9ea4a8, { n: 8 }); g.add(b.mesh());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), signs()[kind]), r = new THREE.Mesh(kind === 'tabla' ? new THREE.PlaneGeometry(w, hh) : kind === 'munka' ? new THREE.CircleGeometry(size * 0.48, 3, 0.524) : new THREE.CircleGeometry(size * 0.48, 24), (SG.hat ||= new THREE.MeshStandardMaterial({ color: 0x8c9296, roughness: 0.6 }))); m.position.set(0, h + hh * 0.5, 0.032); r.position.set(0, h + hh * (kind === 'munka' ? 0.42 : 0.5), 0.028); r.rotation.y = Math.PI; m.castShadow = true; g.add(m, r); return g;
}
/** Kis lánctalpas kotró. */
function digger() {
  const g = new Body(), Y = 0xeeb018, D = 0x24282b, S = 0x8f979c, rx = (a) => new THREE.Matrix4().makeRotationX(a); for (const s of [1, -1]) { g.tube([V(s * 0.62, 0.22, -0.75), V(s * 0.62, 0.22, 0.75)], [[0.15, 0.22], [0.15, 0.22]], 0x1a1b1c, { fw: V(0, 1, 0), n: 12 }); for (let i = -4; i <= 4; i++) g.box(V(s * 0.62, 0.435, i * 0.17), 0.3, 0.03, 0.09, 0x2c2e30); for (const z of [-0.72, 0, 0.72]) g.tube([V(s * 0.79, 0.22, z), V(s * 0.8, 0.22, z)], [0.14, 0.14], S, { fw: V(0, 1, 0), n: 14 }); }
  g.box(V(0, 0.42, 0), 0.9, 0.16, 0.9, D); g.box(V(0, 0.78, -0.35), 1.45, 0.55, 1.0, Y); g.ball(V(0, 0.8, -0.82), 0.72, 0.29, 0.24, Y); g.box(V(0.28, 0.72, 0.28), 0.82, 0.42, 0.5, Y); g.box(V(-0.5, 0.7, 0.3), 0.38, 0.3, 0.5, D);
  for (const x of [-0.1, 0.68]) for (const z of [-0.42, 0.52]) g.box(V(x, 1.55, z), 0.05, 1.25, 0.05, D); g.box(V(0.29, 2.2, 0.05), 0.92, 0.07, 1.12, Y); g.box(V(0.29, 1.6, -0.42), 0.72, 1.0, 0.02, 0x26343c); g.box(V(0.68, 1.62, 0.05), 0.02, 1.0, 0.86, 0x2c3c45); g.box(V(0.29, 1.15, -0.1), 0.42, 0.14, 0.4, 0x17191b); g.box(V(0.29, 1.4, -0.28), 0.42, 0.5, 0.1, 0x17191b);
  const p = [V(-0.42, 0.85, 0.5), V(-0.42, 2.1, 1.35), V(-0.42, 1.95, 2.2), V(-0.42, 0.75, 2.65)]; g.tube([p[0], p[1], p[2]], [[0.09, 0.16], [0.09, 0.17], [0.08, 0.1]], Y, { fw: V(1, 0, 0), n: 8 }); g.tube([p[2].clone().add(V(0, 0.25, -0.15)), p[3]], [[0.07, 0.13], [0.07, 0.08]], Y, { fw: V(1, 0, 0), n: 8 }); g.tube([V(-0.42, 0.9, 0.85), V(-0.42, 1.75, 1.35)], [0.05, 0.035], S, { fw: V(1, 0, 0), n: 8 }); g.tube([V(-0.42, 2.38, 1.5), V(-0.42, 2.12, 2.1)], [0.045, 0.03], S, { fw: V(1, 0, 0), n: 8 });
  g.box(V(-0.42, 0.5, 2.55), 0.62, 0.42, 0.06, D, rx(0.5)); g.box(V(-0.42, 0.33, 2.35), 0.62, 0.06, 0.42, D, rx(0.25)); for (const s of [1, -1]) g.box(V(-0.42 + s * 0.3, 0.45, 2.4), 0.03, 0.4, 0.4, D); for (let i = 0; i < 4; i++) g.box(V(-0.65 + i * 0.155, 0.3, 2.12), 0.05, 0.05, 0.14, S); return g;
}
const heap = (k, r, h) => { const g = new Body(); g.ball(V(0, 0, 0), r, h, r * 0.8, k, { n: 18, clip: (u) => u.y > -0.15 }); g.ball(V(r * 0.6, 0, r * 0.3), r * 0.5, h * 0.55, r * 0.5, k, { n: 14, clip: (u) => u.y > -0.15 }); return g; };
const pipe = () => { const g = new Body(); for (const [x, y] of [[-0.24, 0.14], [0.05, 0.14], [0.34, 0.14], [-0.1, 0.39], [0.2, 0.39]]) g.tube([V(x, y, -1.4), V(x, y, 1.4)], [0.135, 0.135], 0xd96a24, { n: 16 }); return g; };

export class Events {
  constructor(world, scene, traffic) { Object.assign(this, { world, scene, traffic }); this.list = []; this.t = 2; this.time = 0; this.n = 0; this.want = WANT; this.onShut = null; this.mat = worksMaterial(); }

  /** Alkalmas útszakasz a játékos körül (min..max m), elsősorban az útvonalán. */
  _find(pl, need, { route = 0.6, full = false, half = 0 } = {}) {
    const { net } = this.world, R = this.traffic.route, i0 = this.traffic.routeI || 0;
    for (let k = 0; k < 24; k++) {
      let e, s, dir, onR = false;
      if (R && Math.random() < route) { const c = R.pts[i0]; if (!c) continue; const dw = c.d + 330 + Math.random() * 1100; let j = i0; while (j < R.pts.length - 1 && R.pts[j].d < dw) j++; if (j >= R.pts.length - 12) continue; const st = R.steps[R.pts[j].step]; e = st.e; dir = st.dir; onR = true; const q = net.nearest(R.pts[j].x, R.pts[j].z, 15, R.pts[j].y); if (!q || q.e !== e) continue; s = dir === 1 ? q.s : e.len - q.s; }
      else { const a = Math.random() * 6.283, d = 330 + Math.random() * 620, q = net.nearest(pl.x + Math.cos(a) * d, pl.z + Math.sin(a) * d, 90, null, (e) => e.cls !== 'drive' && e.cls !== 'ramp'); if (!q) continue; e = q.e; dir = e.ow || Math.random() < 0.5 ? 1 : -1; s = dir === 1 ? q.s : e.len - q.s; }
      if (e.works || e.shut || e.event || e.bridge || e.tunnel || e.decked || e.cross?.length || e.cls === 'drive' || e.cls === 'ramp' || e.spec.fast || e.keep?.length || e.spec.half < half /* a mentőnek mindig maradjon mellette átjáró */ || !e.name || e.flag.some((f) => f)) continue; if (full && (e.cls === 'tram' || e.len > 420 || e.len < 60 || ![e.a, e.b].every((n) => n.arms.filter((a) => a.e.cls !== 'drive').length > 2 && !n.rnd))) continue;
      const ta = dir === 1 ? e.ta : e.tb, tb = dir === 1 ? e.tb : e.ta; if (!full) { if (e.len - ta - tb < need + 66) continue; s = Math.min(Math.max(s, ta + 34), e.len - tb - need - 30); }
      const p = net.pose(e, dir, full ? e.len / 2 : s + need / 2, 0), d = Math.hypot(p.x - pl.x, p.z - pl.z); if (d < 270 || d > 1050 || this.list.some((v) => Math.hypot(v.x - p.x, v.z - p.z) < 260)) continue; if (d < 420 && this.traffic._seen(p.x, p.z, pl, 420)) continue;
      const T = pl.target; if (T && (T.e === e || Math.hypot(T.x - p.x, T.z - p.z) < 170)) continue; if (this.world.lots.some((l) => l.e === e || Math.hypot(l.zx - p.x, l.zz - p.z) < 90)) continue; const j = this.avoid && this.avoid(); if (j && Math.hypot(j.x - p.x, j.z - p.z) < 200) continue;
      return { e, dir, s, d, x: p.x, z: p.z, y: p.y, onR };
    }
    return null;
  }

  _base(kind, q) { const w = this.world, S = new Scene(this.scene, this.traffic.fleet, q.x, q.y, q.z, (x, z, y) => w.ground(x, z, y)), at = (s, lat) => { const p = w.net.pose(q.e, q.dir, Math.min(q.e.len - 0.5, Math.max(0.5, s)), lat); return [p.x, p.z, Math.atan2(p.tx, p.tz)]; }; q.e.event = true; return { id: kind + ++this.n, kind, name: NAMES[kind], ...q, S, at }; }
  /** Elkészült jelenet élesítése: ütközés, forgalom, takarítás. */
  _commit(v, L = v.S.obbs) { this.traffic.props.push(...v.S.obbs); if (L.length) v.block = this.traffic.block(v.e, L, v.id); this.traffic.clearProps(v.S.obbs, 1.4); v.S.g.visible = false; this.list.push(v); return v; }
  /** Azonos tárgyak egyetlen rajzolással. L: [s, lat, elfordulás] */
  _many(v, geo, L) { if (!L.length) return; const m = new THREE.InstancedMesh(geo.clone(), this.mat, L.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), one = V(1, 1, 1); L.forEach(([s, lat, r = 0], i) => { const [x, z, h] = v.at(s, lat); M.compose(V(x - v.S.x, v.S._y(x, z) + 0.01, z - v.S.z), q.setFromAxisAngle(up, h + r), one); m.setMatrixAt(i, M); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); v.S.g.add(m); }
  _wall(v, s0, l0, s1, l1) { const a = v.at(s0, l0), b = v.at(s1, l1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l > 0.3) v.S.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l / 2 + 0.1, 0.14, Math.atan2(dx, dz)); }
  _put(v, o, s, lat, r = 0, k = {}) { const [x, z, h] = v.at(s, lat); return v.S.put(o, x, z, h + r, k); }

  /** Sávlezárás: bójasor, terelőtáblák, felbontott burkolat, munkások, kotró. */
  sav(q, len) {
    const v = this._base('sav', q), h = q.e.spec.half, L = q.e.spec.lanes, multi = L.length > 1, wd = multi ? Math.min(3.5, h - (L[0] + L[1]) / 2) : Math.min(2.7, h * 0.58), l0 = h - wd, s0 = q.s, s1 = s0 + len, C = [], B = [];
    for (let i = 0; i <= 7; i++) C.push([s0 - 13 + i * 1.9, h - 0.25 - (wd - 0.25) * (i / 7)]); for (let s = s0 + 2.2; s < s1; s += 2.6) C.push([s, l0]); for (let i = 0; i <= 3; i++) C.push([s1 + i * 1.6, l0 + (wd - 0.25) * (i / 3)]);
    for (let i = 0; i < 2; i++) B.push([s0 + 1.4, l0 + 0.75 + i * 1.52, Math.PI / 2]); this._many(v, coneGeometry(), C.map(([a, b]) => [a, b, a * 2.4])); this._many(v, barrierGeometry(true), B); this._many(v, boardGeometry(), [[s0 - 14, h - 0.35], [s0 + 0.4, l0 + 0.1], [s0 + len / 2, l0 + 0.02]]);
    for (const [a, b, c, d] of [[s0 - 13, h - 0.2, s0 + 0.6, l0]]) this._wall(v, a, b, c, d); for (let s = s0 + 0.6; s < s1; s += 7) this._wall(v, s, l0, Math.min(s1, s + 7), l0); this._wall(v, s1, l0, s1 + 5, h - 0.2);
    this._put(v, sign('munka'), s0 - 34, h + 0.6, Math.PI); this._put(v, sign('nyil', 0.65, 0.6), s0 - 0.2, l0 + 0.55, Math.PI); if (!multi && !q.e.ow) this._put(v, sign('munka'), s1 + 32, -h - 0.6, 0);
    const mid = s0 + len * 0.55, c = h - wd / 2, hole = new Body(); hole.box(V(0, 0.012, 0), Math.min(1.7, wd - 0.9), 0.02, 7, 0x3a2e24); hole.box(V(0, 0.02, 0), Math.min(1.2, wd - 1.3), 0.02, 6.4, 0x241c16); this._put(v, hole, mid, c + 0.15); this._put(v, digger(), mid - 6.4, c + 0.1, 0.05); { const [x, z, hd] = v.at(mid - 6.2, c + 0.1); v.S.solid(x, z, 1.9, 0.85, hd); }
    this._put(v, heap(0x7a6248, 1.05, 0.72), mid + 5.6, c + 0.2, 0.4); this._put(v, heap(0x8d8a84, 0.85, 0.5), mid + 8.4, c + 0.2, 1.4); if (len > 34) this._put(v, pipe(), mid + 12, c + 0.1, 0.02);
    this._put(v, human({ ...ORANGE, pose: 'guggol' }), mid + 3.6, c - 0.1, Math.PI); this._put(v, human({ ...ORANGE, beard: true }), mid - 2.7, c + 0.7, -0.6); this._put(v, human({ ...ORANGE, pose: 'telefon' }), mid + 7, h + 0.7, -2); return this._commit(v);
  }
  /** Véletlen karambol rendőrautóval, elterelő bójákkal. */
  baleset(q) {
    const v = this._base('baleset', q), L = q.e.spec.lanes, lane = Math.max(L[L.length - 1], q.e.spec.half - 1.95), S = v.S, car = (t, k, s, lat, r, o) => { const [x, z, h] = v.at(s, lat); return S.car(t, k, x, z, h + r, o); }, c1 = pick(COL), c2 = pick(COL), s = q.s + 13;
    if (Math.random() < 0.55) { car(pick(['hatch', 'sedan', 'suv']), c1, s, lane - 0.15, 0.12, { hits: [{ k: 'orr', d: 0.6, off: 0.4, side: 1 }], seed: 5, flat: 2 }); car(pick(['estate', 'sedan', 'city']), c2, s + 5.2, lane + 0.1, -0.1, { hits: [{ k: 'far', d: 0.55, off: 0.3, side: 1 }], crack: false, seed: 9 }); } else { car(pick(['sedan', 'hatch']), c1, s, lane - 0.1, 0.55, { hits: [{ k: 'orr', d: 0.8, off: 0.5, side: 1 }], seed: 3, flat: 2 }); car(pick(['van', 'suv', 'hatch']), c2, s + 5.6, lane + 0.1, 2.8, { hits: [{ k: 'orr', d: 0.72, off: 0.5, side: 1 }], seed: 8 }); }
    { const m = v.at(s + 2.6, lane - 0.2); S.put(debris((Math.random() * 99) | 0, c1, 120, 3), m[0], m[1], 1); S.mark('olaj', 2, 2.6, m[0], m[1], 0.4); S.mark('viz', 2.6, 2.2, ...v.at(s + 1, lane + 0.3)); for (const w of [-0.7, 0.7]) { const p = v.at(s - 8, lane + w - 0.15); S.mark('fek', 0.23, 11, p[0], p[1], p[2] + Math.PI); } S.smoke(...v.at(s + 1.8, lane), 0.75, false); }
    const p = v.at(q.s + 2.5, lane + 0.1); S.police(p[0], p[1], p[2] + 0.25); const C = []; for (let i = 0; i < 6; i++) C.push([q.s - 12 + i * 2.1, q.e.spec.half - 0.3 - i * 0.42]); this._many(v, coneGeometry(), C); this._put(v, PROPS.haromszog(), q.s - 17, lane, Math.PI); { this._wall(v, q.s - 12, q.e.spec.half - 0.3, q.s - 1.5, q.e.spec.half - 2.4); }
    const COP = { top: 0x1c2b4a, pants: 0x18233c, cap: 0x14203a, vest: false, long: true }, sd = q.e.spec.half + (q.e.spec.walk ? 1.1 : 1.6); this._put(v, human({ ...COP }), q.s + 7.4, sd - 0.2, -1.2); this._put(v, human({ ...COP, pose: 'telefon' }), q.s + 3.6, sd, -2.4); this._put(v, human({ top: 0x7d8790, beard: true, pants: 0x2b2f36 }), q.s + 8.6, sd + 0.3, 1.9); this._put(v, human({ top: 0xa84a5f, female: true, pose: 'telefon', hair: 0x7b5630 }), q.s + 16, sd, -2.2); return this._commit(v);
  }
  /** Lerobbant autó vagy teherautó vészvillogóval. */
  defekt(q) {
    const v = this._base('defekt', q), L = q.e.spec.lanes, h = q.e.spec.half, big = L.length > 1 && Math.random() < 0.35, type = big ? 'truck' : pick(['city', 'hatch', 'van', 'estate']), W = big ? 1.25 : 0.95, [x, z, hd] = v.at(q.s + 8, Math.max(L[L.length - 1], h - W - 0.12)); v.S.car(type, big ? 0xf0f1ef : pick(COL), x, z, hd, { crack: false, flat: 2, seed: 2 });
    this._put(v, PROPS.haromszog(), q.s - 10, L[L.length - 1], Math.PI); const sd = h + (q.e.spec.walk ? 1 : 1.5); this._put(v, human({ top: 0xd8b02a, pants: 0x39424d, pose: 'telefon' }), q.s + 5, sd, -1.7); if (Math.random() < 0.5) this._put(v, human({ top: 0x3d6b8c, female: true, hair: 0x7b5630 }), q.s + 7.5, sd + 0.3, -1.4); return this._commit(v);
  }
  /** Teljes útlezárás: a szakasz mindkét végén terelőfal, tábla, rendőrautó; a forgalom és a navigáció is kikerüli. */
  lezaras(q) {
    const v = this._base('lezaras', q), e = q.e, h = e.spec.half, A = [], B = []; for (const f of [1, -1]) { const s = f === 1 ? (q.dir === 1 ? e.ta : e.tb) + 6 : e.len - (q.dir === 1 ? e.tb : e.ta) - 6, n = Math.max(4, Math.floor((2 * h - 0.2) / 1.52)); for (let i = 0; i < n; i++) (i % 2 ? A : B).push([s, (i - (n - 1) / 2) * 1.52, Math.PI / 2]); this._wall(v, s, -h + 0.1, s, h - 0.1); const o = s - f * 1.0, r = f === 1 ? Math.PI : 0; this._put(v, sign('tilos', 0.8), o, -h * 0.45, r); this._put(v, sign('tabla', 1.0, 0.9), o, h * 0.35, r); this._many(v, boardGeometry(), [[s - f * 0.5, h - 0.5], [s - f * 0.5, -h + 0.5]]); }
    this._many(v, barrierGeometry(true), A); this._many(v, barrierGeometry(false), B); const s0 = (q.dir === 1 ? e.ta : e.tb) + 13; { const p = v.at(s0, 0); v.S.police(p[0], p[1], p[2] + 1.25); } const COP = { top: 0x1c2b4a, pants: 0x18233c, cap: 0x14203a, long: true }; this._put(v, human(COP), s0 - 5, -h * 0.4, Math.PI + 0.3);
    const m = e.len / 2; if (Math.random() < 0.6) { this._put(v, digger(), m, h * 0.3, 0.4); const [x, z, hd] = v.at(m, h * 0.3); v.S.solid(x, z, 2, 0.9, hd); this._put(v, heap(0x7a6248, 1.4, 0.9), m + 5, 0); this._put(v, pipe(), m - 6, -h * 0.4); this._put(v, human({ ...ORANGE }), m + 2, -0.6, 1); this._put(v, human({ ...ORANGE, pose: 'guggol' }), m + 3.4, h * 0.2, 2); }
    this.traffic.props.push(...v.S.obbs); e.shut = v; e.known = false; this.traffic.cars = this.traffic.cars.filter((c) => { const on = c.seg.k === 0 && c.seg.e === e; if (on) this.traffic.bubbles.drop(c); return !on; }); v.S.g.visible = false; this.list.push(v); return v;
  }

  remove(v) { const i = this.list.indexOf(v); if (i >= 0) this.list.splice(i, 1); const P = this.traffic.props; for (const o of v.S.obbs) { const k = P.indexOf(o); if (k >= 0) P.splice(k, 1); } if (v.block) this.traffic.unblock(v.block); if (v.e.shut === v) { v.e.shut = null; v.e.known = false; } v.e.event = false; v.S.dispose(); }

  spawn(pl) {
    const r = Math.random(), has = (k) => this.list.filter((v) => v.kind === k).length; let k = r < 0.36 ? 'sav' : r < 0.62 ? 'baleset' : r < 0.82 ? 'lezaras' : 'defekt'; if (has(k) > 1) k = 'defekt';
    if (k === 'lezaras') { const q = this._find(pl, 0, { full: true, route: 0.65 }); if (!q) return null; if (q.onR && pl.target) { const T = pl.target, R = this.traffic.route; q.e.shut = q; q.e.known = true; const alt = this.nav && this.nav.plan(pl, { e: T.e, s: T.s }, pl.h); q.e.shut = null; q.e.known = false; const left = R.len - (R.pts[this.traffic.routeI || 0] || R.pts[0]).d; if (!alt || alt.len > left + 700) return null; } return this.lezaras(q); }
    const len = k === 'sav' ? 28 + Math.random() * 22 : k === 'baleset' ? 24 : 12, q = this._find(pl, len, { half: k === 'defekt' ? 3 : 3.6 }); return q && this[k](q, len);
  }
  update(dt, pl) {
    this.time += dt; for (let i = this.list.length - 1; i >= 0; i--) { const v = this.list[i], d = Math.hypot(v.x - pl.x, v.z - pl.z); v.d = d; if (d > LIFE) { this.remove(v); continue; } v.S.g.visible = d < 620; if (d < 320) v.S.update(dt, this.time); }
    if ((this.t -= dt) <= 0) { this.t = 1.6; if (this.list.length < this.want) this.spawn(pl); }
    // a sofőr meglátja a táblát: onnantól a navigáció is tud a lezárásról
    const R = this.traffic.route; for (const v of this.list) if (v.kind === 'lezaras' && !v.e.known && v.d < v.e.len / 2 + 330) { let on = false; if (R) { const p = R.pts[this.traffic.routeI || 0]; for (let k = p ? p.step : 0; k < R.steps.length; k++) if (R.steps[k].e === v.e) { on = true; break; } } v.e.known = true; if (this.onShut) this.onShut(v, on); }
  }
  clear() { while (this.list.length) this.remove(this.list[0]); }
}
