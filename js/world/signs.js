// Valódi közlekedési táblák: oszlopra szerelt, alakhelyes lemezek közös mintaatlaszból, valamint úti cél szerinti útbaigazító táblák.
import * as THREE from 'three';
import { U } from './materials.js';
import { clamp, hash2, circleOBB, SpatialHash } from '../core/utils.js';
import { BpData } from './bpadat.js';

const N = 8, CELL = 128, FONT = (n, w = 700) => `${w} ${n}px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif`;
const FACE = ['stop', 'yield', 'main', 'zebra', 'v30', 'v50', 'v60', 'v70', 'v90', 'v110', 'v130', 'rail', 'c3', 'c2', 'c1', 'hosp', 'fuel', 'works', 'keepR', 'nostop', 'curveL', 'curveR', 'chevR', 'chevL', 'end60', 'park', 'stopTram', 'wait', 'grey', 'white', 'narrow', 'kids', 'noentry', 'ring', 'v80', 'oneway', 'hump'];
/** alak, méret (m), magasság (a tábla közepe, m) */
const SHAPE = { stop: ['oct', 0.8], yield: ['down', 0.92], main: ['dia', 0.6], zebra: ['sq', 0.62], rail: ['tri', 0.95], works: ['tri', 0.95], curveL: ['tri', 0.95], curveR: ['tri', 0.95], narrow: ['tri', 0.95], kids: ['tri', 0.95], hump: ['tri', 0.95], hosp: ['sq', 0.62], fuel: ['tall', 0.62], park: ['sq', 0.6], oneway: ['sq', 0.6], stopTram: ['sq', 0.55], c3: ['strip', 0.34], c2: ['strip', 0.34], c1: ['strip', 0.34], chevR: ['sq', 0.72], chevL: ['sq', 0.72] };

const BLUE = '#0b57a4', RED = '#c8141e', WHITE = '#f5f6f3', BLACK = '#121314';
function man(g, x, y, k, flip = 1) { // gyalogos alak
  g.save(); g.translate(x, y); g.scale(k * flip, k); g.fillStyle = g.strokeStyle = BLACK; g.lineCap = 'round'; g.beginPath(); g.arc(2, -27, 5.5, 0, 7); g.fill(); g.lineWidth = 8; const L = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  L(9, 0, -17, -1, -2); L(6, -1, -2, 9, 9, 8, 24); L(6, -1, -2, -7, 10, -16, 22); L(5, 0, -16, 11, -8, 17, -2); L(5, 0, -16, -10, -6, -13, 3); g.restore();
}
function drawFace(k, g) {
  const c = CELL / 2, C = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); }, T = (t, n, y = c, f = BLACK) => { g.fillStyle = f; g.font = FONT(n); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, c, y); }, R = (f, a = 0) => { g.fillStyle = f; g.fillRect(a, a, CELL - 2 * a, CELL - 2 * a); };
  const poly = (p, f) => { g.fillStyle = f; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }, tri = (up) => { const y = (q) => (up ? q : CELL - q); R(RED); poly([[64, y(25)], [110, y(105)], [18, y(105)]], WHITE); };
  if (k === 'stop') { R(WHITE); const o = (r) => Array.from({ length: 8 }, (_, i) => [c + r * Math.cos((i + 0.5) * Math.PI / 4), c + r * Math.sin((i + 0.5) * Math.PI / 4)]); poly(o(63), RED); T('STOP', 47, c + 3, WHITE); }
  else if (k === 'yield') tri(false);
  else if (k === 'main') { R(WHITE); poly([[64, 20], [108, 64], [64, 108], [20, 64]], '#f4c20d'); g.strokeStyle = BLACK; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 3); g.lineTo(125, 64); g.lineTo(64, 125); g.lineTo(3, 64); g.closePath(); g.stroke(); }
  else if (k === 'zebra') { R(BLUE); g.strokeStyle = WHITE; g.lineWidth = 4; g.strokeRect(5, 5, 118, 118); poly([[64, 16], [114, 106], [14, 106]], WHITE); man(g, 65, 78, 0.98); for (let i = 0; i < 5; i++) { g.fillStyle = BLACK; g.fillRect(26 + i * 16, 100, 9, 4); } }
  else if (/^v\d/.test(k)) { C(64, RED); C(48, WHITE); const n = k.slice(1); T(n, n.length > 2 ? 52 : 66, c + 4); }
  else if (k === 'end60') { C(64, BLACK); C(61, WHITE); T('60', 60, c + 4, '#8d9092'); g.strokeStyle = BLACK; g.lineWidth = 5; for (const d of [-14, 0, 14]) { g.beginPath(); g.moveTo(24 + d, 104); g.lineTo(104 + d, 24); g.stroke(); } }
  else if (k === 'rail') { tri(true); g.fillStyle = BLACK; g.fillRect(40, 84, 48, 6); for (const x of [44, 56, 68, 80]) g.fillRect(x, 66, 5, 32); g.fillRect(40, 72, 48, 6); }
  else if (/^c\d/.test(k)) { R(WHITE); const n = +k[1]; g.strokeStyle = RED; g.lineWidth = 15; for (let i = 0; i < n; i++) { const y = 40 + i * 30; g.beginPath(); g.moveTo(-4, y + 22); g.lineTo(132, y - 22); g.stroke(); } }
  else if (k === 'hosp') { R(BLUE); g.strokeStyle = WHITE; g.lineWidth = 4; g.strokeRect(5, 5, 118, 118); T('H', 104, c + 7, WHITE); }
  else if (k === 'park') { R(BLUE); g.strokeStyle = WHITE; g.lineWidth = 4; g.strokeRect(5, 5, 118, 118); T('P', 100, c + 7, WHITE); }
  else if (k === 'fuel') { R(BLUE); g.fillStyle = WHITE; g.fillRect(16, 18, 96, 92); g.fillStyle = BLACK; g.fillRect(40, 34, 36, 62); g.fillStyle = WHITE; g.fillRect(46, 40, 24, 16); g.strokeStyle = BLACK; g.lineWidth = 6; g.beginPath(); g.moveTo(76, 60); g.lineTo(88, 66); g.lineTo(88, 86); g.lineTo(97, 86); g.lineTo(97, 48); g.lineTo(88, 40); g.stroke(); }
  else if (k === 'works') { tri(true); man(g, 58, 80, 0.72); poly([[72, 102], [98, 102], [86, 86]], BLACK); g.strokeStyle = BLACK; g.lineWidth = 4; g.beginPath(); g.moveTo(60, 74); g.lineTo(82, 94); g.stroke(); }
  else if (k === 'kids') { tri(true); man(g, 52, 82, 0.7); man(g, 77, 84, 0.62); }
  else if (k === 'hump') { tri(true); g.fillStyle = BLACK; g.fillRect(36, 92, 56, 5); g.beginPath(); g.moveTo(42, 93); g.bezierCurveTo(52, 90, 54, 74, 64, 74); g.bezierCurveTo(74, 74, 76, 90, 86, 93); g.fill(); }
  else if (k === 'narrow') { tri(true); g.strokeStyle = BLACK; g.lineWidth = 7; g.beginPath(); g.moveTo(52, 100); g.lineTo(52, 50); g.moveTo(80, 100); g.lineTo(80, 84); g.lineTo(70, 70); g.lineTo(70, 50); g.stroke(); }
  else if (k === 'keepR') { C(64, WHITE); C(61, BLUE); g.save(); g.translate(c, c); g.rotate(Math.PI * 0.75); poly([[-7, 34], [7, 34], [7, -6], [22, -6], [0, -38], [-22, -6], [-7, -6]], WHITE); g.restore(); }
  else if (k === 'nostop') { C(64, RED); C(50, BLUE); g.strokeStyle = RED; g.lineWidth = 13; g.beginPath(); g.moveTo(24, 24); g.lineTo(104, 104); g.moveTo(104, 24); g.lineTo(24, 104); g.stroke(); }
  else if (/^curve/.test(k)) { tri(true); const f = k === 'curveR' ? 1 : -1; g.strokeStyle = BLACK; g.lineWidth = 9; g.beginPath(); g.moveTo(c - 8 * f, 100); g.lineTo(c - 8 * f, 82); g.quadraticCurveTo(c - 8 * f, 68, c + 8 * f, 58); g.stroke(); poly([[c + 20 * f, 51], [c + 1 * f, 50], [c + 13 * f, 68]], BLACK); }
  else if (/^chev/.test(k)) { R(RED); const f = k === 'chevR' ? 1 : -1; for (const d of [-26, 26]) { const x = (q) => c + f * (q + d); poly([[x(-22), 8], [x(2), 8], [x(26), 64], [x(2), 120], [x(-22), 120], [x(2), 64]], WHITE); } }
  else if (k === 'stopTram') { R('#f4c20d'); g.fillStyle = BLACK; g.fillRect(34, 30, 60, 56); g.fillStyle = '#f4c20d'; g.fillRect(41, 38, 20, 22); g.fillRect(67, 38, 20, 22); g.fillStyle = BLACK; g.fillRect(28, 94, 72, 6); g.fillRect(40, 84, 10, 8); g.fillRect(78, 84, 10, 8); g.fillRect(61, 20, 6, 12); }
  else if (k === 'noentry') { C(64, WHITE); C(61, RED); g.fillStyle = WHITE; g.fillRect(22, 52, 84, 24); }
  else if (k === 'oneway') { R(BLUE); g.strokeStyle = WHITE; g.lineWidth = 4; g.strokeRect(5, 5, 118, 118); poly([[55, 108], [73, 108], [73, 56], [92, 56], [64, 20], [36, 56], [55, 56]], WHITE); }
  else if (k === 'ring') { C(64, WHITE); C(61, BLUE); for (let i = 0; i < 3; i++) { g.save(); g.translate(c, c); g.rotate((i * Math.PI * 2) / 3); g.strokeStyle = WHITE; g.lineWidth = 11; g.beginPath(); g.arc(0, 0, 33, -0.35, 1.15); g.stroke(); poly([[20, -6], [46, -10], [29, -30]], WHITE); g.restore(); } }
  else if (k === 'grey') R('#7f868b'); else R(WHITE);
}
function atlas() {
  const cv = document.createElement('canvas'); cv.width = CELL * N; cv.height = CELL * Math.ceil(FACE.length / N); const g = cv.getContext('2d');
  FACE.forEach((k, i) => { g.save(); g.translate((i % N) * CELL, Math.floor(i / N) * CELL); g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip(); drawFace(k, g); g.restore(); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { rows: Math.ceil(FACE.length / N) }; return t;
}

/** Az alak sarokpontjai: [x, y] az egység méretű mezőben (-0.5…0.5). */
function outline(shape) {
  const ring = (n, o, r = 0.5) => Array.from({ length: n }, (_, i) => [r * Math.cos(o + (i / n) * 6.2832), r * Math.sin(o + (i / n) * 6.2832)]);
  if (shape === 'oct') return ring(8, Math.PI / 8, 0.495); if (shape === 'dia') return ring(4, 0, 0.495); if (shape === 'tri') return [[0, 0.42], [-0.485, -0.42], [0.485, -0.42]]; if (shape === 'down') return [[0, -0.42], [0.485, 0.42], [-0.485, 0.42]];
  if (shape === 'round') return ring(22, 0, 0.495); return [[0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]];
}

const CS = 220;
export class RoadSigns {
  constructor(world, scene) {
    this.world = world; this.scene = scene; this.cells = new Map(); this.boards = []; this.list = []; this.lazy = !!world.lazy; if (this.lazy) this._lots(); else this._collect(); this.tex = atlas();
    const m = (this.mat = new THREE.MeshStandardMaterial({ map: this.tex, emissiveMap: this.tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.5, metalness: 0 })); this.bmat = []; void m;
    const by = new Map(); if (!this.lazy) for (const s of this.list) { /* igény szerinti betöltésnél a sort() szűri és sorolja be őket */ const k = Math.floor(s.x / CS) + ':' + Math.floor(s.z / CS); if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
    for (const [k, L] of by) { const [i, j] = k.split(':').map(Number), cx = (i + 0.5) * CS, cz = (j + 0.5) * CS; this.cells.set(k, { cx, cz, L, mesh: null }); }
    this.t = 0;
  }
  /** Igény szerinti feltöltés (valódi Budapest): az új táblák mezőkbe sorolása és ütközői. */
  sort() {
    const W = this.world; for (const s of this.list) {
      if (W.net.onRoad(s.x, s.z, s.y, 0.25) || W.solids.query(s.x - 0.3, s.z - 0.3, s.x + 0.3, s.z + 0.3, (o) => (circleOBB(s.x, s.z, 0.3, o) ? true : undefined))) continue; W.barrier(s.x, s.z, 0.09, 0.09, 1, 0, s.y, 'sign');
      const i = Math.floor(s.x / CS), j = Math.floor(s.z / CS), k = i + ':' + j; let c = this.cells.get(k); if (!c) this.cells.set(k, (c = { cx: (i + 0.5) * CS, cz: (j + 0.5) * CS, L: [], mesh: null })); c.L.push(s); if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; }
    }
    this.list = [];
  }
  /** Tábla elhelyezése az e él menetirány szerinti jobb szélén; s: a megtett út az élen, lat: oldaltávolság. */
  _put(kind, e, dir, s, extra = {}) {
    const f = e.flag[clamp(Math.round((dir === 1 ? s : e.len - s) / e.ds), 0, e.n)]; if (f || s < 1 || s > e.len - 1) return; const sp = e.spec, lat = extra.lat ?? sp.half + (sp.walk ? 0.75 : sp.fast ? 1.9 : 1.5), p = this.world.net.pose(e, dir, s, lat);
    if (this.world.inGap(e, dir === 1 ? s : e.len - s, lat > 0 ? dir : -dir, 1)) return;
    this.list.push({ kind, x: p.x, y: p.y, z: p.z, ry: Math.atan2(-p.tx, -p.tz) + (extra.turn || 0), h: extra.h ?? (sp.walk ? 2.45 : 2.0), size: (extra.size || 1) * (e.spec.fast ? 1.35 : 1), under: extra.under });
  }
  _collect() {
    const { net } = this.world; for (const n of net.nodes) this.node(n); for (const e of net.edges) this.edge(e); this._lots();
    this._guide(); const solid = (x, z, r) => this.world.solids.query(x - r, z - r, x + r, z + r, (o) => (circleOBB(x, z, r, o) ? true : undefined)); this.boards = this.boards.filter((b) => !solid(b.x, b.z, b.w / 2)); this.list = this.list.filter((q) => !solid(q.x, q.z, 0.3) && !net.onRoad(q.x, q.z, q.y, 0.25));
  }
  /** Csomópont táblái: elsőbbség, stop, főútvonal, zebra, körforgalom, behajtani tilos. */
  node(n) {
    const R = (e) => e.rank ?? e.spec.rank;
    {
      if (n.arms.length < 3) return; const top = Math.max(...n.arms.map((a) => R(a.e))), low = Math.min(...n.arms.map((a) => R(a.e)));
      n.arms.forEach((a, i) => {
        const e = a.e, dir = -a.dir, end = e.len - (dir === 1 ? e.tb : e.ta), sig = n.signal ? a.group !== -1 : false, real = e.sv !== undefined; if (real && n.signal && a.group === -1 && e.a.hal && e.a.hal === e.b.hal) return; if (e.ow && a.dir === 1 && e.spec.minor && e.len > 60) this._put('oneway', e, 1, e.ta + 6);
        if (e.ow && a.dir === -1 && !n.fast && e.cls !== 'ramp') this._put('noentry', e, -1, e.tb + 3.4); // egyirányú utca vége: szemből tilos behajtani
        if (end < 40 || (e.ow && dir === -1)) return; if (n.rnd) { this._put('yield', e, dir, end - 5.2); this._put('ring', e, dir, end - 5.2, { h: 1.5, size: 0.8 }); return; }
        if (!n.junction) { // elsőbbség: a jelzőlámpás csomópontban is kint van a tábla
          if (R(e) < top) this._put(this._stop(e, dir, end, n, i, sig) ? 'stop' : 'yield', e, dir, end - (sig ? 8.5 : 5.2)); else if (low < top && !e.spec.fast) this._put('main', e, dir, end - 21);
        }
        if (!real && e.spec.walk && (n.mark ?? true) && (!e.spec.minor || hash2(n.id * 3, i) < 0.4)) { this._put('zebra', e, dir, end - 11.5); if (e.spec.half > 6) this._put('zebra', e, -dir, e.len - end + 1.5); }
      });
    }
  }
  /** STOP-tábla: Budapesten a felmért helyeken, az országos térképen véletlenszerűen. */
  _stop(e, dir, end, n, i, sig) {
    if (!BpData.signs) return !sig && e.spec.minor && hash2(n.id, i) < 0.4;
    if (!this.known) { this.known = new SpatialHash(40); BpData.signs.forEach((L, k) => { for (const [x, z] of L) this.known.insert({ x, z, k }, x, z, x, z); }); }
    let best = 1, bd = 13; for (const b of [2, 9, 18]) { if (end - b < 1) break; const p = this.world.net.pose(e, dir, end - b, 0); this.known.query(p.x - 13, p.z - 13, p.x + 13, p.z + 13, (q) => { const u = q.x - p.x, v = q.z - p.z, lat = Math.abs(-u * p.tz + v * p.tx), d = Math.hypot(u, v); if (lat < e.spec.half + 3 && d < bd) { bd = d; best = q.k; } }); } return best === 0;
  }
  /** Útszakasz táblái: sebesség, megállás, ívek, vasúti átjáró. */
  edge(e) {
    for (const z of e.sv !== undefined && e.zeb || []) { const s = clamp(z.s, e.ta + 2, e.len - e.tb - 2); if (e.len - e.ta - e.tb < 12) break; this._put('zebra', e, 1, s - 2.6); if (!e.ow) this._put('zebra', e, -1, e.len - s - 2.6); }
    const hump = this.world.faults ? this.world.faults.list(e).filter((o) => o.hump) : []; if (hump.length) for (const dir of e.ow ? [1] : [1, -1]) { const s = dir === 1 ? hump[0].s : e.len - hump[hump.length - 1].s; this._put('hump', e, dir, Math.max((dir === 1 ? e.ta : e.tb) + 6, s - 32)); }
    for (const dir of e.ow ? [1] : [1, -1]) {
      const t0 = dir === 1 ? e.ta : e.tb, L = e.len, v = Math.round((e.spec.speed * 3.6) / 10) * 10;
      if (e.spec.fast) { if (L < 200) continue; if (e.ow || this.lazy) { this._put(v >= 125 ? 'v130' : v >= 100 ? 'v110' : v >= 75 ? 'v80' : 'v60', e, dir, t0 + 40); continue; } this._put('v' + (v >= 120 ? 130 : 110), e, dir, t0 + 60); if (L > 900) this._put('v' + (v >= 120 ? 130 : 110), e, dir, L * 0.55); }
      else if (e.cls === 'ramp') { if (L > 120) this._put('v60', e, dir, t0 + 24); }
      else if (!e.spec.minor && e.cls !== 'country') { if (L > 90) this._put(e.c === undefined ? 'v60' : FACE.includes('v' + v) ? 'v' + v : 'v50', e, dir, t0 + 30); if (L > 170) this._put('nostop', e, dir, L * 0.52); }
      else if (e.spec.minor && L > 90 && !hump.length && hash2(e.id, dir + 4) < 0.35) { if (!BpData.signs) this._put(hash2(e.id, 7) < 0.5 ? 'v30' : 'park', e, dir, t0 + 22); else if (v === 30) this._put('v30', e, dir, t0 + 22); }
      // éles ívek a nyílt pályán: sebességkorlát, veszélyt jelző tábla, terelőlapok
      if ((e.cls === 'country' || e.cls === 'highway') && L > 140) {
        const W = 5, k = (i) => { const a = Math.max(0, i - W), b = Math.min(e.n, i + W); let d = Math.atan2(e.TZ[b], e.TX[b]) - Math.atan2(e.TZ[a], e.TX[a]); d = Math.atan2(Math.sin(d), Math.cos(d)); return (d * dir) / ((b - a) * e.ds); }; let last = -1e9, run = 0;
        for (let q = 0; q <= e.n; q++) { const i = dir === 1 ? q : e.n - q, s = q * e.ds, c = k(i), lim = e.cls === 'highway' ? 0.0042 : 0.0105; if (Math.abs(c) < lim || s < t0 + 30 || s > L - 30) { run = 0; continue; }
          if (s - last > 170 && s > t0 + 110) { this._put(c > 0 ? 'curveR' : 'curveL', e, dir, s - 80); if (e.cls === 'country') this._put('v70', e, dir, s - 62); } last = s;
          if (run++ % 4 === 1) this._put(c > 0 ? 'chevR' : 'chevL', e, dir, s, { lat: c > 0 ? -(e.spec.half + 1.6) : e.spec.half + 1.6, h: 1.15 }); }
      }
      for (const x of e.cross || []) if (!x.over) { const at = (dir === 1 ? x.s : L - x.s) - x.bar; [[150, 'c3'], [100, 'c2'], [50, 'c1']].forEach(([d, c]) => { if (at - d > t0 + 12) this._put(c, e, dir, at - d, { h: 1.3 }); }); if (at - 153 > t0 + 12) this._put('rail', e, dir, at - 152); else if (at - 40 > t0 + 10) this._put('rail', e, dir, at - 40); }
    }
  }
  _lots() {
    for (const l of this.world.lots) if (l.gate && l.type === 'hospital') for (const a of l.gate.arms) { const e = a.e, dir = -a.dir; if (e.cls !== 'drive' && !(e.ow && dir === -1) && e.len > 40) this._put('hosp', e, dir, Math.max((dir === 1 ? e.ta : e.tb) + 8, e.len - 55)); }
    for (const l of this.world.lots) if (l.type !== 'station' && !l.real) for (const dir of l.e.ow ? [1] : [1, -1]) { const s = dir === 1 ? l.s : l.e.len - l.s; this._put(l.type === 'hospital' ? 'hosp' : 'fuel', l.e, dir, Math.max((dir === 1 ? l.e.ta : l.e.tb) + 14, s - 78)); }
  }
  /** Útbaigazító táblák: minden irányhoz a legközelebbi és egy távolabbi úti cél. */
  /** Nagy tábla helye az út mentén: ha ott egy szomszédos út futna, odébb kerül (step: merre), amíg szabad helyet talál. */
  _clear(e, dir, s, lat, w, step) {
    const { net } = this.world; for (let k = 0; k < 24; k++) { const q = s + step * k * 8; if (q < 20 || q > e.len - 20) break; const p = net.pose(e, dir, q, lat); if (![-0.5, 0, 0.5].some((t) => net.onRoad(p.x - p.tz * w * t, p.z + p.tx * w * t, p.y, 0.3))) return p; }
    return net.pose(e, dir, s, lat);
  }
  _guide() {
    const { net } = this.world, T = []; let bp = null; for (const n of net.nodes) if (!n.junction && n.edges.length > 2 && (!bp || Math.hypot(n.x - 200, n.z) < Math.hypot(bp.x - 200, bp.z))) bp = n; T.push(['Budapest', bp, 3]);
    const seen = new Set(); for (const n of net.nodes) if (n.town && n.town.center && !seen.has(n.town)) { seen.add(n.town); T.push([n.town.name, n.town.center, /Győr|Szeged|Debrecen|Pécs|Miskolc|Kecskemét|Székesfehérvár|Szombathely|Szolnok|Eger|Nyíregyháza/.test(n.town.name) ? 2 : 1]); }
    const dist = T.map(([, c]) => { const D = new Map([[c, 0]]), Q = [c]; while (Q.length) { let b = 0; for (let i = 1; i < Q.length; i++) if (D.get(Q[i]) < D.get(Q[b])) b = i; const n = Q.splice(b, 1)[0], d = D.get(n); for (const e of n.edges) { const m = e.a === n ? e.b : e.a, q = d + e.len; if (q < (D.get(m) ?? 1e9)) { if (!D.has(m)) Q.push(m); D.set(m, q); } } } return D; });
    // helységnévtáblák: érkezéskor a név, a túloldalon áthúzva
    for (const e of net.edges) {
      if (e.town || !['country', 'highway', 'avenue'].includes(e.cls) || e.len < 160) continue;
      for (const [n, dir] of [[e.a, -1], [e.b, 1]]) {
        const cap = n.city && !n.auto && Math.hypot(n.x, n.z) > 1200 && e.cls !== 'avenue' && !n.town; if (!n.town && !cap) continue; const name = n.town ? n.town.name : 'Budapest', hw = e.cls === 'highway', w = hw ? 4.6 : clamp(1.1 + name.length * 0.17, 1.9, 3.4);
        for (const out of [false, true]) { const d = out ? -dir : dir, p = this._clear(e, d, out ? 66 : e.len - 72, e.spec.half + (hw ? 1.9 : 1.2) + w / 2, w, out ? 1 : -1); this.boards.push({ x: p.x, y: p.y, z: p.z, ry: Math.atan2(-p.tx, -p.tz), w, town: name, out, bg: hw ? '#0b57a4' : WHITE, hw, mesh: null }); }
      }
    }
    for (const n of net.nodes) {
      if (n.arms.length < 3 || n.town || Math.hypot(n.x, n.z) < 1500) continue;
      n.arms.forEach((a) => {
        const e = a.e; if (e.cls === 'street' || e.len < 150) return; const dir = -a.dir, end = e.len - (dir === 1 ? e.tb : e.ta), hw = e.cls === 'highway', rows = [], inn = net.pose(e, dir, end, 0, {});
        for (const b of n.arms) { if (b === a) continue; const m = b.e.a === n ? b.e.b : b.e.a, via = []; T.forEach(([name, , big], i) => { const dn = dist[i].get(n) ?? 1e9, dm = dist[i].get(m) ?? 1e9; if (Math.abs(dn - dm - b.e.len) < 1 && dn > 200) via.push([name, dn, big]); }); if (!via.length) continue; via.sort((p, q) => p[1] - q[1]); const near = via[0], far = via.filter((v) => v !== near && v[2] > 1)[0];
          const o = net.pose(b.e, b.dir, b.dir === 1 ? b.e.ta : b.e.tb, 0, {}), cr = inn.tx * o.tz - inn.tz * o.tx, dt = inn.tx * o.tx + inn.tz * o.tz, ang = Math.atan2(cr, dt), way = ang > 0.55 ? 'r' : ang < -0.55 ? 'l' : 'u'; rows.push({ way, names: far ? [near, far] : [near], hw: b.e.cls === 'highway' }); }
        if (!rows.length) return; rows.sort((p, q) => 'ulr'.indexOf(p.way) - 'ulr'.indexOf(q.way)); const s = end - (hw ? 130 : 75), S = Math.max((dir === 1 ? e.ta : e.tb) + 20, s), i = clamp(Math.round((dir === 1 ? S : e.len - S) / e.ds), 0, e.n); if (e.flag[i]) return;
        const w = hw ? 5.2 : 3.3, p = this._clear(e, dir, S, e.spec.half + (hw ? 1.9 : 1.2) + w / 2, w, -1); this.boards.push({ x: p.x, y: p.y, z: p.z, ry: Math.atan2(-p.tx, -p.tz), w, rows, bg: hw ? '#0b57a4' : '#0c6b3c', hw, mesh: null });
      });
    }
  }
  _mesh(c) {
    const P = [], NN = [], UV = [], rows = this.tex.userData.rows, uv = (k, u, v) => { const i = FACE.indexOf(k); return [((i % N) + 0.5 + clamp(u, -0.492, 0.492)) / N, 1 - (Math.floor(i / N) + 0.5 - clamp(v, -0.492, 0.492)) / rows]; };
    for (const s of c.L) {
      const S = Math.sin(s.ry), C = Math.cos(s.ry), W = (x, y, z) => [s.x - c.cx + x * C + z * S, s.y + y, s.z - c.cz - x * S + z * C], n3 = (x, y, z) => [x * C + z * S, y, -x * S + z * C];
      const tri = (a, b, d, n, k, ta, tb, td) => { P.push(...W(...a), ...W(...b), ...W(...d)); const q = n3(...n); NN.push(...q, ...q, ...q); UV.push(...uv(k, ...ta), ...uv(k, ...tb), ...uv(k, ...td)); };
      const [shape, base] = SHAPE[s.kind] || ['round', 0.62], z = base * s.size, sx = shape === 'strip' ? z : z, sy = shape === 'strip' ? z * 2.7 : shape === 'tall' ? z * 1.35 : z, O = outline(shape), h = s.h, zf = 0.05;
      for (let i = 1; i < O.length - 1; i++) { const p = [O[0], O[i], O[i + 1]], v = (q, d) => [q[0] * sx, h + q[1] * sy, d]; tri(v(p[0], zf), v(p[1], zf), v(p[2], zf), [0, 0, 1], s.kind, p[0], p[1], p[2]); tri(v(p[0], zf - 0.022), v(p[2], zf - 0.022), v(p[1], zf - 0.022), [0, 0, -1], 'grey', [0, 0], [0.1, 0], [0, 0.1]); }
      const r = 0.032, top = h + sy * 0.46; for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832, b = ((i + 1) / 6) * 6.2832, A = [Math.sin(a) * r, -0.5, Math.cos(a) * r - 0.01], B = [Math.sin(b) * r, -0.5, Math.cos(b) * r - 0.01], A1 = [A[0], top, A[2]], B1 = [B[0], top, B[2]], m = [Math.sin((a + b) / 2), 0, Math.cos((a + b) / 2)]; tri(A, B, B1, m, 'grey', [0, 0], [0.1, 0], [0.1, 0.1]); tri(A, B1, A1, m, 'grey', [0, 0], [0.1, 0.1], [0, 0.1]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.position.set(c.cx, 0, c.cz); m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; this.scene.add(m); c.mesh = m;
  }
  /** Helységnévtábla képe. */
  _town(b) {
    const W = 512, H = Math.round(W * (b.hw ? 0.3 : 0.74 / b.w)), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), f = b.hw ? WHITE : BLACK; g.fillStyle = b.bg; g.fillRect(0, 0, W, H); g.strokeStyle = f; g.lineWidth = 6; g.beginPath(); g.roundRect(7, 7, W - 14, H - 14, 12); g.stroke();
    let q = Math.round(H * 0.6); g.font = FONT(q, 600); while (g.measureText(b.town).width > W - 50) g.font = FONT(--q, 600); g.fillStyle = f; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.town, W / 2, H / 2 + 3); if (b.out) { g.strokeStyle = RED; g.lineWidth = 11; g.beginPath(); g.moveTo(14, H - 14); g.lineTo(W - 14, 14); g.stroke(); } return cv;
  }
  _board(b) {
    if (b.town) return this._stand(b, this._town(b));
    const lines = b.rows.reduce((n, r) => n + r.names.length, 0), rh = 62, W = 512, H = lines * rh + (b.rows.length - 1) * 8 + 26, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.fillStyle = b.bg; g.fillRect(0, 0, W, H); g.strokeStyle = WHITE; g.lineWidth = 5; g.beginPath(); g.roundRect(7, 7, W - 14, H - 14, 14); g.stroke();
    let y = 13; b.rows.forEach((r, i) => { const h = r.names.length * rh, cy = y + h / 2; if (i) { g.fillStyle = WHITE; g.fillRect(16, y - 6, W - 32, 3); } g.save(); g.translate(r.way === 'r' ? W - 52 : 52, cy); g.rotate(r.way === 'r' ? Math.PI / 2 : r.way === 'l' ? -Math.PI / 2 : 0); g.fillStyle = WHITE; g.beginPath(); [[-6, 26], [6, 26], [6, -2], [19, 9], [19, -7], [0, -27], [-19, -7], [-19, 9], [-6, -2]].forEach(([a, c], k) => (k ? g.lineTo(a, c) : g.moveTo(a, c))); g.fill(); g.restore();
      const x0 = r.way === 'r' ? 28 : 98, x1 = r.way === 'r' ? W - 98 : W - 28; r.names.forEach(([name, d], k) => { const ly = y + (k + 0.5) * rh + 2; if (r.hw && !b.hw) { g.fillStyle = '#0b57a4'; g.fillRect(x0 - 8, ly - 27, x1 - x0 + 16, 52); } g.fillStyle = WHITE; g.textBaseline = 'middle'; g.textAlign = 'left'; let q = 46; g.font = FONT(q, 600); while (g.measureText(name).width > x1 - x0 - 62 && q > 24) g.font = FONT(--q, 600); g.fillText(name, x0, ly); g.textAlign = 'right'; g.font = FONT(42, 600); g.fillText(String(Math.max(1, Math.round(d / 1000))), x1, ly); }); y += h + 8; });
    this._stand(b, cv);
  }
  /** A lap két oszlopra szerelve. */
  _stand(b, cv) {
    const W = cv.width, H = cv.height, t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const h = (b.w * H) / W, y0 = b.hw ? 2.1 : 1.5, grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: this.mat.emissiveIntensity, roughness: 0.5 });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(b.w, h), mat); f.position.set(0, y0 + h / 2, 0.06); const bk = new THREE.Mesh(new THREE.BoxGeometry(b.w, h, 0.05), (this.back ||= new THREE.MeshStandardMaterial({ color: 0x80878c, roughness: 0.6, metalness: 0.2 }))); bk.position.set(0, y0 + h / 2, 0.02); grp.add(f, bk);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, y0 + h + 0.6, 7), this.back); p.position.set(s * b.w * 0.36, (y0 + h - 0.6) / 2, -0.06); grp.add(p); }
    grp.position.set(b.x, b.y, b.z); grp.rotation.y = b.ry; grp.updateMatrixWorld(true); grp.traverse((m) => { m.matrixAutoUpdate = false; if (m.isMesh) m.castShadow = true; }); this.scene.add(grp); b.mesh = grp; b.mat = mat;
  }
  _drop(b) { this.scene.remove(b.mesh); b.mesh.traverse((m) => m.geometry && m.geometry.dispose()); b.mat.map.dispose(); b.mat.dispose(); b.mesh = null; }

  update(x, z) {
    const e = U.uNight.value * 0.3; this.mat.emissiveIntensity = e; let made = 0;
    for (const c of this.cells.values()) { const d = Math.max(Math.abs(c.cx - x), Math.abs(c.cz - z)), v = d < 430; if (v && !c.mesh && made < 1) { this._mesh(c); made++; } if (c.mesh) { if (c.mesh.visible !== v) c.mesh.visible = v; if (d > 900) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; } } }
    for (const b of this.boards) { const d = Math.max(Math.abs(b.x - x), Math.abs(b.z - z)); if (!b.mesh && d < 420 && made < 1) { this._board(b); made++; } else if (b.mesh) { b.mat.emissiveIntensity = e; if (d > 520) this._drop(b); } }
  }
}
