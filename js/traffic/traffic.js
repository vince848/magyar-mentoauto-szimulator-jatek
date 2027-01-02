// A forgalom: sávkövetés, valódi kanyarodás, lámpák, vasúti átjárók, dugók, és a szirénára adott – olykor bunkó – reakciók.
// Alapelv: egy jármű sosem léphet olyan helyre, ahol már áll valami (lásd _free), így az autók nem mehetnek át egymáson.
import * as THREE from 'three';
import { LaneGraph } from './paths.js';
import { Bubbles } from './bubbles.js';
import { Works } from './works.js';
import { Events } from './esemenyek.js';
import { Fleet, wheelBlur, wheelTurn } from '../vehicles/fleet.js';
import { M } from '../world/materials.js';
import { S } from '../world/signals.js';
import { ORIGIN, localInstances, toOrigin } from '../world/origin.js';
import { clamp, damp, lerp, makeOBB, circleOBB, obbOverlap, wrapAngle } from '../core/utils.js';

// a hazai utak színei: fehér, szürke, fekete, ezüst a többség; a második szám az arány, az M a metálfény
const COLORS = [[0xeff1f1, 20], [0xd9dcdc, 5], [0xb4babe, 13, 'M'], [0x80868b, 12, 'M'], [0x565d63, 12, 'M'], [0x1a1d21, 10, 'M'], [0x0e0f11, 3], [0x234a80, 8, 'M'], [0x3a78b5, 6, 'M'], [0x94161d, 5, 'M'], [0xc0181e, 5], [0x3f5c49, 2, 'M'], [0xa89c86, 3, 'M'], [0x6e452c, 2, 'M'], [0xc9601f, 2, 'M']];
const RIMS = [0xc4c9cc, 0xc4c9cc, 0xaab0b4, 0xaab0b4, 0x6a7075, 0x3a3e42, 0x1b1d1f];
const paint = () => { let r = Math.random() * COLORS.reduce((a, c) => a + c[1], 0); for (const c of COLORS) if ((r -= c[1]) <= 0) return c; return COLORS[0]; };
const SPORT = [0xc4161c, 0xf2b705, 0xe8590c, 0x1f4a86, 0xf1f2f2, 0x15171a, 0x5a6066, 0x2f7d32], CURTAIN = [0x1d4f91, 0xb3261e, 0xf0f1f0, 0x2f6b3c, 0x3a3f45, 0xe0a100, 0x0f7c86, 0xf0f1f0], TRACTOR = [0xf1f2f2, 0xf1f2f2, 0xb3261e, 0x1d4f91, 0x24272b, 0xe0a100, 0x2f6b3c], FIELD = [0x35553d, 0x4a4f3c, 0x24272b, 0xf1f2f2, 0xa38b5d, 0x8f1d22];
export const SAY = {
  rude: ['Mit dudálsz?!', 'Nekem is sietni kell!', 'Várjál már a sorodra!', 'Nem látod, hogy dugó van?', 'Én fizetem az adómat!', 'Hova repüljek, öcsém?', 'Majd ha odaérek!'],
  cut: ['Bocs, én is sietek!', 'Előbb én!', 'Befértem!', 'Kösz a helyet!'],
  asleep: ['…épp üzenetet írok…', 'Mi? Ja, zöld?', 'Egy pillanat, telefonálok!'],
  relent: ['Jól van már, megyek!', 'Na jó, menjél…', 'Bocsánat, nem hallottam!'],
  polite: ['Menjen csak!', 'Húzódom félre!'],
  stay: ['Kerülj ki, nem férek el!', 'Hova menjek, dugó van!', 'Én itt maradok.'],
  hit: ['A kocsim!!', 'Ezt ki fizeti ki?!', 'Hé, a lökhárítóm!'],
  squeeze: ['Hova menjek? Piros van!', 'Jól van, húzódom már…', 'Lassan a testtel, szűk a hely!', 'Várjon, mindjárt odébb állok!', 'Itt a bója, ott a járda…'],
  blocked: ['Haladjunk már!', 'Ne az út közepén!'],
};
const MIX = [['sedan', 0.2], ['hatch', 0.18], ['estate', 0.13], ['suv', 0.16], ['city', 0.09], ['van', 0.08], ['taxi', 0.05], ['offroad', 0.035], ['pickup', 0.03], ['coupe', 0.035], ['super', 0.012]];
const pick = (a) => a[(Math.random() * a.length) | 0];
// a c.s az első tengely helye a sávon; fo: az első túlnyúlás, wb: tengelytáv, wf: az első tengely helye a kocsi közepétől
let NEXT = 1;

export class Traffic {
  constructor(world, scene, max = 160) {
    this.world = world; this.scene = scene; this.net = world.net;
    this.graph = new LaneGraph(world.net);
    this.cars = []; this.target = 80; this.max = max; this.density = 1;
    this.extra = [];       // villamosok és egyéb akadályok OBB-i
    this.jams = []; this.jamT = 4; this.props = []; this.blocks = [];
    this.onHorn = null;    // (x, z, típus) => hang
    this.guests = [];      // nem a forgalom által vezetett kocsik (rendőrautó, menekülő), ugyanazzal a rajzolóval
    this.bubbles = new Bubbles(scene);
    this.fleet = new Fleet(scene, max); this.types = this.fleet.types;
    for (const l of world.lots) if (l.gap) (l.e.keep ||= []).push([l.gap.s0 - 1, l.gap.s1 + 1]);
    const D = THREE.DynamicDrawUsage;
    // fényszórók: földre vetülő fényfolt + csillogó pontok
    const pg = new THREE.PlaneGeometry(6.4, 15); pg.rotateX(-Math.PI / 2); pg.translate(0, 0.17, 9.2);
    this.poolMat = M.pool.clone(); this.poolMat.color.set(0xfff0d0);
    this.pools = localInstances(new THREE.InstancedMesh(pg, this.poolMat, max)); this.pools.instanceMatrix.setUsage(D); this.pools.frustumCulled = false; this.pools.count = 0; this.pools.renderOrder = 2; scene.add(this.pools);
    const gg = new THREE.BufferGeometry();
    this.gp = new Float32Array(max * 4 * 3); this.gc = new Float32Array(max * 4 * 3);
    gg.setAttribute('position', new THREE.BufferAttribute(this.gp, 3).setUsage(D)); gg.setAttribute('color', new THREE.BufferAttribute(this.gc, 3).setUsage(D));
    this.glow = new THREE.Points(gg, new THREE.PointsMaterial({ map: M.glow, size: 1.7, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    this.glow.frustumCulled = false; this.glow.renderOrder = 5; scene.add(this.glow);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._p = new THREE.Vector3(); this._1 = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color();
    this.works = new Works(world, scene, this.graph); this.events = new Events(world, scene, this); this.a = {}; this.b = {}; this.t = 0; this.spawnT = 0; this.touched = []; this.viewDist = 900; this.pace = 1; this.gripF = 1; this.route = null; this.routeI = 0; this.rejected = 0;
  }

  // ───────── megjelenés, eltűnés ─────────
  _make(seg, s, jam = false) {
    const cls = seg.e.cls, fast = seg.e.spec.fast, wide = !seg.e.spec.minor, city = !!seg.e.a.city || !!seg.e.town || (this.world.isCity(seg.e.X[0], seg.e.Z[0]) && !fast); let type, r = Math.random();
    const semi = seg.work || s < 17 ? 0 : fast ? 0.17 : cls === 'country' ? 0.09 : wide ? 0.02 : 0, lorry = seg.work ? 0 : fast ? 0.08 : !wide ? 0.025 : 0.05;
    if (city && (cls === 'tram' || cls === 'avenue') && seg.lane === seg.e.spec.lanes.length - 1 && Math.random() < (seg.work ? 0.03 : jam ? 0.08 : 0.13) && this.count('bus') < 16) type = 'bus';
    else if (r < semi && this.count('semi') < 18) type = 'semi';
    else if ((r = Math.random()) < lorry && this.count('truck') < 16) type = 'truck';
    else { r = Math.random(); for (const [k, p] of MIX) if ((r -= p) <= 0) { type = k; break; } type ||= 'sedan'; if (type === 'taxi' && !city) type = 'estate'; }
    const t = this.types[type], q = Math.random();
    const mood = t.big ? 'polite' : q < 0.56 ? 'polite' : q < 0.7 ? 'slow' : 'rude';
    const c = {
      id: NEXT++, type, big: !!t.big, l: t.l, w: t.w, h: t.h, wf: t.wf, wb: t.wb, fo: t.l / 2 - t.wf, tail: t.l / 2 + t.wf + (t.trail ? 11.1 : 0), tr: null, odo: Math.random() * 6, spin: 0, blur: 0, steer: 0, seg, s, prev: null, n1: null, n2: null, v: 0, dev: 0, tdev: 0, mood, stay: null,
      trick: mood === 'rude' ? pick(['cutter', 'blocker', 'blocker', 'sleeper', 'sleeper']) : null,
      hurry: t.big ? 0.85 : mood === 'rude' ? 1.02 + Math.random() * 0.18 : 0.84 + Math.random() * 0.2, am: type === 'semi' ? 0.8 : t.big ? 1.15 : type === 'super' || type === 'coupe' ? 3.2 : mood === 'rude' ? 2.7 : 1.7 + Math.random() * 0.7,
      color: type === 'taxi' ? 0xffc400 : type === 'bus' ? 0x0c74bd : type === 'semi' || type === 'truck' ? pick(TRACTOR) : type === 'super' || type === 'coupe' ? pick(SPORT) : type === 'offroad' ? pick(FIELD) : type === 'van' && Math.random() < 0.6 ? 0xeff1f1 : 0,
      gap: 99, lv: 0, sense: Math.random() * 0.12, wait: 0, react: 0, delay: 0, relent: 0, cutT: 0, blockT: 0, angry: 0, hit: 0, back: 0, pass: null, ind: 0, sq: 0, kx: 0, kz: 0, kh: 0, kvx: 0, kvz: 0, kvh: 0,
      x: 0, y: 0, z: 0, hd: 0, pitch: 0, roll: 0, dive: 0, heave: 0, rollV: 0, diveV: 0, heaveV: 0, a: 0, du: 0, rev: 0, chg: 0, side: 0, stuck: 0, sh: 0, shv: 0, shd: 0, rx: 0, rz: 0, brake: false, obb: makeOBB(0, 0, t.l / 2, t.w / 2, 0, 1), vx: 0, vz: 0, bubble: null, say: 0,
    };
    let metal = type === 'super' || type === 'coupe' || (type === 'offroad' && c.color !== 0xf1f2f2); if (!c.color) { const p = paint(); c.color = p[0]; metal = !!p[2]; } c.look = Math.random() * 0.9 + (metal ? 1 : 0); c.rimc = t.big ? 0xb9bec2 : type === 'van' || type === 'city' ? 0xa4aaae : pick(RIMS); // metálfény és egyedi szám (vezető, kosz)
    if (t.trail) c.tr = { x: 0, y: 0, z: 0, hd: 0, pitch: 0, roll: 0, ax: 0, az: 0, odo: 0, spin: 0, color: pick(CURTAIN), obb: Object.assign(makeOBB(0, 0, 6.8, 1.275, 0, 1), { vx: 0, vz: 0 }) };
    this._plan(c); c.v = jam ? 0 : Math.min(this.graph.limitAt(seg, s, c.hurry), 14);
    this._pose(c, 0, true);
    return c;
  }
  count(k) { let n = 0; for (const c of this.cars) if (c.type === k) n++; return n; }
  _choose(seg, c) {
    if (seg.k === 1) return seg.b;
    const ex = this.graph.exits(seg), w0 = c && c.tr ? (x) => x.w * Math.pow(Math.max(0.02, (1 + Math.cos(x.conn.ang)) / 2), 4) * (x.conn.b.e.spec.minor ? 0.01 : 1) : c && c.big ? (x) => x.w * (x.conn.b.work ? 0.04 : 1) : (x) => x.w, W = (x) => (x.conn.b.e.shut ? 0 : w0(x)); let sum = 0; // a kamion nem fordul be szűk helyre
    for (const x of ex) sum += W(x);
    if (sum <= 0) return this.graph.conn(seg, this.graph.lane(seg.e, -seg.dir, 0)); // minden irány lezárva: megfordul
    let r = Math.random() * sum;
    for (const x of ex) if ((r -= W(x)) <= 0 && !x.conn.b.e.shut) return x.conn;
    return ex[ex.length - 1].conn;
  }
  _plan(c) { c.n1 = this._choose(c.seg, c); c.n2 = this._choose(c.n1, c); }

  /** Elfér-e itt egy új jármű (minden mástól legalább pad távolságra)? */
  _room(c, pl, pad = 1.6) {
    const o = c.obb, t = { ...o, hl: o.hl + pad, hw: o.hw + 0.25, r: o.r + pad + 0.3 };
    const bad = (t) => {
      for (const q of this.cars) if (Math.abs(q.x - t.x) < 26 && Math.abs(q.z - t.z) < 26 && (obbOverlap(t, q.obb) || (q.tr && obbOverlap(t, q.tr.obb)))) return true;
      for (const q of this.extra) if (Math.abs(q.x - t.x) < 30 && Math.abs(q.z - t.z) < 30 && obbOverlap(t, q)) return true;
      return !!(pl.obb && obbOverlap(t, pl.obb));
    };
    return !bad(t) && !(c.tr && bad(c.tr.obb));
  }
  /** A kamera látja-e (nagyjából) a pontot? */
  _seen(x, z, pl, far = 210) { const dx = x - pl.x, dz = z - pl.z, d = Math.hypot(dx, dz), f = dx * Math.sin(pl.camH || 0) + dz * Math.cos(pl.camH || 0); return d < 45 || (d < Math.min(far, this.viewDist * 0.8) && f > d * 0.42 - 8); }

  _spawn(pl, first) {
    let x, z, near = false;
    const pts = this.route && this.route.pts;
    if (pts && pts.length > 20 && Math.random() < 0.5) {
      // a tervezett útvonal mentén, a játékos előtt
      const p = pts[Math.min(pts.length - 1, (this.routeI || 0) + 14 + ((Math.random() * 50) | 0))]; x = p.x; z = p.z; near = true;
    } else {
      const a = Math.random() * 6.283, d = lerp(first ? 30 : 110, 270, Math.sqrt(Math.random())), sp = Math.hypot(pl.vx, pl.vz) || 1, lead = Math.min(150, sp * 6);
      x = pl.x + Math.cos(a) * d + (pl.vx / sp) * lead; z = pl.z + Math.sin(a) * d + (pl.vz / sp) * lead;
    }
    const nr = this.net.nearest(x, z, near ? 20 : 90, null, (q) => q.cls !== 'drive');
    if (!nr || nr.e.shut || (nr.e.spec.minor && !near && Math.random() < (nr.e.c === undefined ? 0.45 : nr.e.c >= 3 ? 0.25 : 0.75))) return false; // a nagyobb utakon nagyobb a forgalom
    const dir = nr.e.ow || Math.random() < 0.5 ? 1 : -1, lanes = nr.e.spec.lanes.length, seg = this.graph.lane(nr.e, dir, (Math.random() * lanes) | 0);
    const s = (dir === 1 ? nr.s : nr.e.len - nr.s) - seg.t0;
    if (s < 9 || s > seg.len - 10 || this._onRail(seg, s, 12)) return false;
    this.graph.at(seg, s, 0, this.a);
    const px = this.a.x, pz = this.a.z, dp = Math.hypot(px - pl.x, pz - pl.z);
    if (dp < 24 || dp > 430 || (!first && this._seen(px, pz, pl, 175))) return false;
    let crowd = 0; for (const o of this.cars) if (Math.abs(o.x - px) < 60 && Math.abs(o.z - pz) < 60 && ++crowd > 27) return false;
    const c = this._make(seg, s); if (!this._room(c, pl, 4 + c.v * 0.5)) return false;
    this.cars.push(c); return true;
  }
  populate(pl) { let g = 0; while (this.cars.length < this.target * this.density && g++ < 2500) this._spawn(pl, true); }
  clearAround(x, z, r) { this.cars = this.cars.filter((c) => { const k = Math.hypot(c.x - x, c.z - z) > r; if (!k) this.bubbles.drop(c); return k; }); }
  _onRail(seg, s, m) { if (seg.k || !seg.e.cross) return false; return seg.e.cross.some((x) => !x.over && Math.abs(this._railS(seg, x) - s) < x.bar + m); }
  _railS(seg, x) { return (seg.dir === 1 ? x.s : seg.e.len - x.s) - seg.t0; }

  // ───────── dugók ─────────
  /** Torlódások fenntartása: egy szűk keresztmetszet, amelyen percenként csak néhány autó jut át, mögötte álló kocsisor. */
  _jams(dt, pl) {
    for (let i = this.jams.length - 1; i >= 0; i--) {
      const j = this.jams[i]; j.t -= dt; const d = Math.hypot(j.x - pl.x, j.z - pl.z);
      for (const g of j.gates) if ((g.t -= dt) <= 0) { g.open = !g.open; g.t = g.open ? 1.1 : 2.6 + Math.random() * 2.6; } // araszolás
      if (j.t < 0 || d > 460) { this.jams.splice(i, 1); for (const s of j.segs) s.jam = null; continue; }
      // utánpótlás a sor végén, ha a játékos nem látja
      if ((j.f -= dt) <= 0) { j.f = 0.5; if (this.cars.length < this.max - 4) for (const s of j.segs) this._fill(j, s, pl, 1); }
    }
    if ((this.jamT -= dt) > 0) return;
    this.jamT = 1.8;
    const want = this.net.spans ? 1 : 2; // a valódi, sűrű hálózaton a lámpáknál magától is feltorlódik a sor
    if (this.jams.length < want) this._jam(pl);
  }
  _jam(pl) {
    let e = null, dir = 1; const R = this.route;
    if (R && Math.random() < 0.7) { // az útvonalon, a mi irányunkban
      const p = R.pts[Math.min(R.pts.length - 1, (this.routeI || 0) + 26 + ((Math.random() * 44) | 0))], st = p && R.steps[p.step]; if (st && st.e.cls !== 'drive') { e = st.e; dir = st.dir; }
    }
    if (!e) { const a = Math.random() * 6.283, d = 170 + Math.random() * 200, nr = this.net.nearest(pl.x + Math.cos(a) * d, pl.z + Math.sin(a) * d, 80, null, (q) => q.cls !== 'drive'); if (!nr) return; e = nr.e; dir = e.ow || Math.random() < 0.5 ? 1 : -1; }
    const T = pl.target; if (T && T.e === e) return; // a célpont elé nem kerül dugó
    if (e.shut || e.event || e.tunnel || e.len < 80 || (e.keep && Math.random() < 0.7) || this.jams.some((j) => j.e === e) || (e.works && this.graph.lane(e, dir, 0).work) || (e.cls === 'country' && Math.random() < 0.55) || (e.spec.fast && Math.random() < 0.4) || (e.spec.minor && e.c < 3 && Math.random() < 0.8)) return;
    const segs = e.spec.lanes.map((_, i) => this.graph.lane(e, dir, i)), head = segs[0].len - 1.2 - Math.random() * 6; this.graph.at(segs[0], head, 0, this.a);
    const d = Math.hypot(this.a.x - pl.x, this.a.z - pl.z); if (d < 110 || d > 420) return;
    const j = { id: 'dugo' + NEXT++, e, dir, segs, head, x: this.a.x, z: this.a.z, t: 70 + Math.random() * 60, f: 1, len: Math.min(head - 10, 35 + Math.random() * 45), gates: segs.map(() => ({ open: false, t: Math.random() * 3 })) };
    segs.forEach((s, i) => { s.jam = { j, i }; this._fill(j, s, pl, 14); });
    this.jams.push(j);
  }
  _fill(j, seg, pl, n) {
    for (let k = 0; k < n; k++) {
      let tail = j.head; for (const c of this.cars) if (c.seg === seg) tail = Math.min(tail, c.s - c.tail);
      const s = tail - 3.4 - Math.random() * 1.6; if (s < Math.max(9, j.head - j.len) || this.cars.length >= this.max - 2 || this._onRail(seg, s, 6)) return;
      this.graph.at(seg, s, 0, this.a); if (this._seen(this.a.x, this.a.z, pl)) return;
      const c = this._make(seg, s, true); if (!this._room(c, pl, 0.7)) return;
      c.v = 0; this.cars.push(c);
    }
  }

  /** Torlódások és bójás szakaszok a környéken, a navigáció figyelmeztetéseihez. */
  jamsNear(pl) {
    const L = this.jams.map((j) => ({ id: j.id, x: j.x, z: j.z })); for (const w of this.works.list) if (w.d < 900 && w.near) L.push({ id: w.id, x: w.x, z: w.z, kind: 'boja' });
    for (const v of this.events.list) if (v.kind !== 'lezaras' && v.d < 900) L.push({ id: v.id, x: v.x, z: v.z, kind: v.kind });
    return L.filter((j) => Math.hypot(j.x - pl.x, j.z - pl.z) < 900);
  }

  // ───────── lezárások ─────────
  /**
   * Akadály az úton (roncs, bójasor): a járművek a szabad oldalon húznak el mellette. L: ütközőtestek; ha a szembejövő sávra kell átmenni, felváltva haladnak.
   * Vissza: a lezárás leírója az unblock hívásához.
   */
  block(e, L, id = 'z' + NEXT++) {
    const p = {}, b = { id, e, segs: [], x: 0, z: 0, dir: 1, t: 8, turn: 1, hold: 0 }; let a0 = 1e9, a1 = -1e9, l0 = 1e9, l1 = -1e9;
    for (const o of L) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = o.x + o.ux * o.hl * i - o.uz * o.hw * j, z = o.z + o.uz * o.hl * i + o.ux * o.hw * j; let s = 0, bd = 1e9; for (let k = 0; k <= e.n; k++) { const d = (e.X[k] - x) ** 2 + (e.Z[k] - z) ** 2; if (d < bd) { bd = d; s = k * e.ds; } } this.net.pose(e, 1, s, 0, p); const u = (x - p.x) * p.tx + (z - p.z) * p.tz, w = -(x - p.x) * p.tz + (z - p.z) * p.tx; a0 = Math.min(a0, s + u); a1 = Math.max(a1, s + u); l0 = Math.min(l0, w); l1 = Math.max(l1, w); }
    const m = this.net.pose(e, 1, (a0 + a1) / 2, 0, p); b.x = m.x; b.z = m.z; b.s0 = a0; b.s1 = a1; const half = e.spec.half, W = 2.3;
    for (const dir of e.ow ? [1] : [1, -1]) e.spec.lanes.forEach((off, i) => {
      const seg = this.graph.lane(e, dir, i), lo = dir === 1 ? l0 : -l1, hi = dir === 1 ? l1 : -l0, s0 = (dir === 1 ? a0 : e.len - a1) - seg.t0, s1 = (dir === 1 ? a1 : e.len - a0) - seg.t0, clash = off + 1.15 > lo && off - 1.15 < hi, q = { b, s0, s1, lo, hi, side: 0, free: Infinity };
      if (clash) { const L0 = lo + half, R0 = half - hi, own = lo - W > (e.ow ? -half : -0.2); q.side = own ? -1 : R0 > W + 0.4 ? 1 : L0 > W + 0.3 ? -1 : 0; if (!q.side) q.shut = true; else if (!own && q.side < 0) b.alt = true; }
      (seg.blk ||= []).push(q); b.segs.push(seg);
    });
    this.blocks.push(b); return b;
  }
  unblock(b) { const i = this.blocks.indexOf(b); if (i >= 0) this.blocks.splice(i, 1); for (const s of b.segs) { s.blk = s.blk && s.blk.filter((q) => q.b !== b); if (!s.blk || !s.blk.length) s.blk = null; } if (b.e.shut === b) b.e.shut = null; }
  /** A lerakott tárgyak helyéről eltűnnek a kocsik (a játékos ilyenkor messze jár). */
  clearProps(L, pad = 1) { this.cars = this.cars.filter((c) => { const hit = L.some((o) => Math.abs(o.x - c.x) < 25 && Math.abs(o.z - c.z) < 25 && obbOverlap({ ...c.obb, hl: c.obb.hl + pad, hw: c.obb.hw + 0.3, r: c.obb.r + pad }, o)); if (hit) this.bubbles.drop(c); return !hit; }); }
  /** Oldalirányú cél: rendesen a sávközép vagy a félrehúzódás, akadály mellett a szabad sáv. */
  _goal(c) {
    c.blk = false; const seg = c.seg; if (seg.k || !seg.blk || c.pass) return c.tdev; const h = c.w / 2 + 0.38, half = seg.e.spec.half;
    for (const q of seg.blk) { if (c.s < q.s0 - (q.b.alt ? 17 : 24 + c.v) || c.s - c.tail > q.s1 + 0.6) continue; const T = seg.off + c.tdev; c.blk = true; if (T + h <= q.lo || T - h >= q.hi) return c.tdev; const side = q.side || (T > (q.lo + q.hi) / 2 ? 1 : -1), g = side < 0 ? Math.max(q.lo - h, -half + c.w / 2 + 0.1) : Math.min(q.hi + h, half - c.w / 2 + 0.3); return g - seg.off; }
    return c.tdev;
  }
  /** Megállás a szűkület előtt: teljes zárásnál, illetve ha éppen a szembejövők haladnak. */
  _hold(c, seg) {
    for (const q of seg.blk) { const f = c.s + c.fo, d = q.s0 - (q.b.alt && !q.shut ? 21 : 9) - f; if (d < -2.5 || d > 60) continue; if (q.shut || (q.b.alt && (q.b.dir !== seg.dir || q.b.hold > 0))) return Math.max(0.05, d); } return null;
  }
  _blocks(dt, pl = null) {
    for (const b of this.blocks) {
      if (!b.alt) continue; if (pl && pl.alarm && pl.edge === b.e && pl.near && !b.e.ow) { // szirénázó mentő közeledik a szűkülethez: szemből már senki sem hajt be, aki bent van, még kijön
        const u = pl.edgeDir === 1 ? b.s0 - pl.near.s : pl.near.s - b.s1; if (u < 130 && u > -(b.s1 - b.s0) - 6) { let be = 0; for (const s of b.segs) if (s.dir !== pl.edgeDir) for (const q of s.blk) if (q.b === b) for (const c of s.cars) if (c.s + c.fo > q.s0 - 18.4 && c.s - c.tail < q.s1 + 14) be++; b.dir = pl.edgeDir; b.t = 5; b.hold = be ? 0.6 : 0; continue; }
      }
      let busy = 0; b.t -= dt; for (const s of b.segs) for (const q of s.blk) if (q.b === b) for (const c of s.cars) if (c.s + c.fo > q.s0 - 18.4 && c.s - c.tail < q.s1 + 14) busy++;
      if (b.hold > 0) { if (busy) b.hold = Math.max(b.hold, 0.6); else b.hold -= dt; if (b.hold <= 0) { b.dir = -b.dir; b.t = 13; } } else if (b.t < 0) b.hold = 1.2; }
  }

  // ───────── érzékelés ─────────
  /** Az útvonal menti legközelebbi akadály távolsága és sebessége. */
  _look(c, pl) {
    const D = clamp(9 + c.v * 2.7, 14, 105), near = (this._n ||= []), hs = Math.sin(c.hd), hc = Math.cos(c.hd), front = c.fo, R = D + c.l / 2 + 8; near.length = 0;
    const add = (o, tag) => {
      const dx = o.x - c.x, dz = o.z - c.z;
      if (Math.abs(dx) > R + 6 || Math.abs(dz) > R + 6 || dx * hs + dz * hc < (tag && tag !== pl ? 0.6 : -2.5)) return; // két autó közül a hátsó vár
      const bold = c.bold > 0 && tag && tag !== pl && tag.v < 0.3 && tag.id > c.id && tag.seg !== c.seg && tag.seg !== c.n1; // kölcsönös várakozás feloldása: a kisebb sorszámú óvatosan elmegy a másik mellett
      near.push(o, tag, bold ? 1 : 0);
    };
    for (const o of this.cars) if (o !== c) { add(o.obb, o); if (o.tr) add(o.tr.obb, o); }
    for (const o of this.extra) add(o, null);
    add(pl.obb, pl);
    c.gap = 999; c.lv = 0; c.lead = null;
    if (!near.length) return;
    let seg = c.seg, q = 0, order = 0; const o = this.a, want = this._goal(c) - c.dev, ratio = c.v < 3 ? 0.5 : 0.2, sg = Math.sign(want), aw = Math.abs(want);
    const hitAt = (d) => {
      let s = c.s + front + d - q; while (s > seg.len && order < 2) { q += seg.len; s -= seg.len; seg = order === 0 ? c.n1 : c.n2; order++; }
      this.graph.at(seg, Math.min(s, seg.len), seg.k === 0 ? (seg === c.seg ? c.dev + sg * Math.min(aw, d * ratio) : c.dev * 0.4) : c.dev * 0.5, o);
      for (let i = 0; i < near.length; i += 3) {
        const b = near[i], tight = near[i + 2], k0 = c.w / 2 + (tight ? 0.03 : 0.2), dx = o.x - b.x, dz = o.z - b.z, u = Math.abs(dx * b.ux + dz * b.uz), w = Math.abs(-dx * b.uz + dz * b.ux), al = Math.abs(b.ux * o.tx + b.uz * o.tz);
        if (u < b.hl + (tight ? 0.05 : 0.15) + k0 * (1 - al) && w < b.hw + k0 * al + (1 - al) * 0.3) return i;
      }
      return -1;
    };
    for (let d = 0; d <= D; d += d < 16 ? 2 : d < 50 ? 4 : 5) {
      const i = hitAt(d); if (i < 0) continue;
      let lo = Math.max(0, d - 2), hi = d; if (d && order === 0) for (let n = 0; n < 3; n++) { const m = (lo + hi) / 2; if (hitAt(m) >= 0) hi = m; else lo = m; }
      const b = near[i]; c.gap = hi; c.lead = near[i + 1]; c.lv = Math.max(0, (b.vx || 0) * o.tx + (b.vz || 0) * o.tz); return;
    }
  }

  /** Szabad-e behajtani a csomópontba? Visszatérés: true, vagy a megállás oka. */
  _mayEnter(c, conn, pl) {
    const n = conn.node, a = conn.a;
    if (n.signal) {
      const st = this.world.signals.state(n, a.arm), rest = a.len - c.s - c.fo;
      const push = pl.alarm && this.plStill > (a.work ? 12 : 4) && ((c.behind > 0 && c.behind < 34) || (c.react > 0 && Math.hypot(c.x - pl.x, c.z - pl.z) < 12)); // a beszorult mentő előtt óvatosan kihajtanak a piroson is
      if ((st === S.RED || st === S.RED_YELLOW) && !push) { if (!c.bolt || c.cmd) return 'red'; c.onRed = true; } // bolt: áthajt a piroson
      if (st === S.YELLOW && !c.bolt && rest > (c.v * c.v) / 7) return 'red';
    }
    // szirénázó mentő közelít a kereszteződéshez: az udvariasak megállnak
    if (pl.alarm) {
      const dx = n.x - pl.x, dz = n.z - pl.z, d = Math.hypot(dx, dz), ap = (dx * pl.vx + dz * pl.vz) / (d || 1), same = pl.edge === a.e && pl.edgeDir === a.dir;
      const past = !this.plOver && !pl.left && conn.ang > -0.45 && Math.sin(pl.h) * Math.sin(c.hd) + Math.cos(pl.h) * Math.cos(c.hd) < -0.7; // szemből, egyenesen: nem keresztezik egymást
      const util = this.plStill > 3 && Math.hypot(c.x - pl.x, c.z - pl.z) < 24; // a mentő útjában áll: nem vár, hanem kihajt előle
      if (!same && !past && !util && (d < n.maxHalf + 9 || (c.mood !== 'rude' && c.relent <= 0 && d < 75 && (ap > 3 || d < 34)))) return 'siren';
    }
    let used = 0;
    for (const o of n._in || []) {
      if (o === c) continue; const q = o.seg.k === 1 ? o.seg : o.prev; if (!q || q.k !== 1) continue;
      if (this.graph.conflict(conn, q)) return 'busy';
      if (q.b === conn.b && o.seg.k === 1) used += o.l + 2;
    }
    for (const o of n._ap || []) {
      if (o === c || o.seg.k !== 0 || o.n1.k !== 1 || (o.seg.e === a.e && o.seg.dir === a.dir)) continue;
      const rest = o.seg.len - o.s, tt = rest / Math.max(o.v, 0.5);
      const prior = n.signal ? conn.ang < -0.5 && o.n1.ang > -0.5 && this.world.signals.state(n, o.seg.arm) === S.GREEN : o.seg.rank > a.rank;
      if (prior && tt < (c.wait > 7 ? 1.9 : 3.4) && o.v > 2 && this.graph.conflict(conn, o.n1)) return 'yield';
    }
    // ne álljunk be a kereszteződésbe, ha a túloldal tele van
    if (n.arms.length > 2) for (const o of conn.b.cars) if (o.s - o.tail < c.l + 1.5 + used && o.v < 1.8) return 'full';
    return true;
  }
  /** Kórházi és mentőállomási kapubejárat elé dugóban nem állnak be. Vissza: megállási távolság vagy null. */
  _clear(c) {
    const seg = c.seg; if (seg.k || !seg.e.keep) return null; const f = c.s + c.fo;
    for (const [a, b] of seg.e.keep) {
      const s0 = (seg.dir === 1 ? a : seg.e.len - b) - seg.t0, s1 = s0 + b - a, d = s0 - f; if (d < -0.8 || d > 14) continue;
      for (const o of seg.cars) if (o !== c && o.s > c.s && o.s - o.tail < s1 + c.l + 1 && o.s + o.l > s0 && o.v < 1.8) return Math.max(0.05, d);
    }
    return null;
  }
  /** Vasúti átjáró: piros jelzésnél, illetve ha a túloldalon nincs hely, a félsorompó előtt áll meg. Vissza: távolság vagy null. */
  _rail(c) {
    const seg = c.seg; if (seg.k || !seg.e.cross) return null; const f = c.s + c.fo;
    for (const x of seg.e.cross) {
      if (x.over) continue; const pos = this._railS(seg, x), d = pos - x.bar - 1.1 - f;
      if (d < -1.2 || d > 70) continue;
      if (x.state && (d > (c.v * c.v) / 13 || c.v < 3)) return Math.max(0.05, d);
      if (d < 14) for (const o of seg.cars) if (o !== c && o.s > c.s && o.s - o.tail < pos + 5 + c.tail && o.s > pos - 3 && o.v < 1.5) return Math.max(0.05, d);
    }
    return null;
  }

  // ───────── a szirénára adott reakció ─────────
  /** Maradhat-e a sávjában? Csak ha a közelében senki más nem marad ott: így mindig van hely a kikerüléshez. */
  _canStay(c) {
    const e = c.seg.e, m = e.spec.lanes.length > 1, at = (o) => (o.seg.dir === 1 ? o.seg.t0 + o.s : e.len - o.seg.t0 - o.s), s = at(c);
    for (const o of this.cars) if (o !== c && o.stay && o.seg.k === 0 && o.seg.e === e && (!m || o.seg.dir === c.seg.dir) && Math.abs(at(o) - s) < 21) return false;
    return true;
  }
  _siren(c, pl, dt) {
    c.slowTo = 99; c.soft = false; if (c.cmd) return this._ordered(c, dt);
    const rel = c.relent > 0; if (rel) c.relent -= dt;
    const dx = pl.x - c.x, dz = pl.z - c.z, hs = Math.sin(c.hd), hc = Math.cos(c.hd), f = dx * hs + dz * hc, l = -dx * hc + dz * hs, al = Math.sin(pl.h) * hs + Math.cos(pl.h) * hc; // l: + = jobbra
    const seg = c.seg, lanes = seg.k === 0 ? seg.e.spec.lanes : null, last = lanes ? lanes.length - 1 : 0, lane = seg.lane || 0;
    const behind = f < -2 && f > -88 && Math.abs(l) < 14 && al > 0.4, oncoming = f > 0 && f < 75 && Math.abs(l) < 14 && al < -0.4, beside = Math.abs(f) <= 9 && Math.abs(l) < 6.5;
    const facing = al < -0.4, active = pl.alarm && (behind || (this.plOver ? oncoming || beside : beside && al > 0.4)); // aki szemből jön, amíg a mentő a saját oldalán marad, zavartalanul halad tovább
    c.behind = behind ? -f : 0;
    if (!active) {
      if (pl.alarm && al > 0.5 && f > pl.obb.hl + c.l / 2 - 1.2 && f < 24 && Math.abs(l) < 9 && pl.speed < 4 && this.plStill > 0.8 && this.plStill < 45 && seg.k === 0) c.slowTo = 0.01; // az álló mentő mellé hátulról senki sem gurul be: szabadon marad a folyosó
      c.react = Math.max(0, c.react - dt * 0.7);
      if (c.react <= 0) { c.stay = null; if (!c.pass && c.cutT <= 0) c.tdev = 0; }
      if (c.blockT > 0) c.blockT -= dt * 0.5;
      if (c.cutT > 0) { c.cutT -= dt; if (c.cutT <= 0) c.tdev = 0; }
      return;
    }
    if (seg.work && al > 0) return this._squeeze(c, dt, -f);
    const sp = seg.k === 0 ? seg.e.spec : null, edge = sp ? sp.half - c.w / 2 - 0.2 - seg.off + (sp.walk ? 0 : 1.2) : 0.8; // a szegélyig, országúton a padkára
    if (facing) return this._giveWay(c, dt, f, beside);
    if (c.stay && this.plStill > 5 && Math.abs(f) < 34) { c.stay = false; c.relent = 8; if (behind && -f < 16) this.say(c, pick(SAY.relent)); } // ha a mentő végleg beszorult, mindenki helyet ad
    if (c.stay === null && seg.k === 0 && this.plStill < 8) c.stay = ((c.mood === 'rude' && c.trick !== 'cutter') || (c.v < 1.5 && c.id % 5 < 2 && !c.big)) && this._canStay(c); // dugóban páran a helyükön maradnak
    if ((c.stay && !rel) || (c.trick === 'cutter' && c.cutT > 0)) {
      // ── bunkók: a sávban maradnak, ki kell őket kerülni ──
      const d = -f;
      if (c.cutT > 0) { c.cutT -= dt; c.slowTo = 8.5; if (c.cutT <= 0) c.tdev = 0; return; }
      c.tdev = 0;
      if (behind && d < 44) {
        if (c.trick === 'blocker') { c.slowTo = Math.max(5, seg.speed * 0.5); if ((c.blockT += dt) > 18) { c.relent = 9; c.blockT = 0; this.say(c, pick(SAY.relent)); } }
        if (d < 18 && Math.random() < dt * 0.22) this.say(c, pick(c.v < 1.5 ? SAY.stay : SAY.rude));
      }
      return;
    }
    if (c.trick === 'cutter' && seg.k === 0 && behind && -f > 9 && -f < 34 && pl.speed > 6 && !c.didCut && c.v > 3 && last > 0) {
      // elénk vág: átjön a mi vonalunkba, aztán visszahúzódik
      const t = clamp(l, -seg.off + 0.6, edge); if (Math.abs(t) > 1 && this._side(c, t)) { c.didCut = true; c.cutT = 4 + Math.random() * 2; c.tdev = t; this.say(c, pick(SAY.cut)); this.onHorn && Math.random() < 0.4 && this.onHorn(c.x, c.z, c.type); return; }
    }
    const need = rel ? 0 : c.mood === 'slow' ? 2.6 : 0.35 + (c.id % 7) * 0.12;
    c.react += dt; if (c.react < need) return;
    c.react = Math.min(c.react, need + 1.6);
    // „mentőfolyosó”: többsávos úton a belső sáv balra, a külső jobbra húzódik; ha a szomszéd nem mozdul, még jobban
    let extra = 0;
    if (lanes && last > 0) { for (const o of this.cars) if (o.stay && o.seg.k === 0 && o.seg.e === seg.e && o.seg.dir === seg.dir && o.seg.lane !== lane && Math.abs(o.s - c.s) < 11) { extra = 1; break; } }
    const tight = this.plStill > 2.5 && Math.abs(f) < 40;
    c.tdev = lanes && last > 0 && lane < last ? -0.85 - extra * (seg.e.cls === 'tram' ? 0.5 : 0.85) : clamp(edge + (extra || tight ? 1.5 : 0), 0.3, 3.6);
    c.ind = c.tdev > 0 ? 1 : -1;
    if (behind) c.slowTo = -f < 40 ? (last > 0 ? 6 : c.tdev - c.dev < 0.25 ? 0.01 : 3) : 9;
    if (beside) c.slowTo = 1.5;
    if (behind && this.plStill > 4) c.slowTo = 6.5; // ha a mentő beszorult mögötte, araszol tovább, hogy legyen hely
    if (c.mood === 'polite' && !c.said && behind && -f < 26 && Math.random() < dt * 0.1) { c.said = true; this.say(c, pick(SAY.polite)); }
  }
  /** Rendőri megállítás (c.cmd = { t: 0 }): lehúzódik az út szélére és megáll; kereszteződésben, síneken nem. c.cmd.ok: már áll; c.cmd.go: elengedték. */
  _ordered(c, dt) {
    const seg = c.seg, sp = seg.k === 0 ? seg.e.spec : null; c.behind = 0; c.stay = false; c.cutT = 0; c.react = 3;
    if (c.cmd.go) { c.tdev = 0; if (Math.abs(c.dev) < 0.15) { c.cmd = null; c.react = 0; } return; } // visszasorol
    if (!sp) { c.slowTo = 7; return; }
    c.tdev = Math.max(0, sp.half - c.w / 2 - 0.15 - seg.off + (sp.walk ? 0 : 1.2)); const off = c.tdev - c.dev, bad = seg.len - c.s < c.fo + 7 || c.s < c.tail + 2 || this._onRail(seg, c.s, 6) || this._onRail(seg, c.s + 8, 8);
    c.cmd.t += bad ? dt * 0.5 : dt; c.ind = 1; c.slowTo = bad ? 5 : off > 1.6 ? 6 : off > 0.35 ? 3.2 : 0.01; if (!bad && c.cmd.t > 14) c.slowTo = 0.01; // ha nem fér ki a szélére, ott áll meg, ahol tud
    if (c.cmd.t > 9 && (c.stuckT = c.v < 0.3 ? (c.stuckT || 0) + dt : 0) > 4) c.cmd.hold = true; if (c.slowTo < 1 && c.v < 0.8) c.cmd.hold = true; // behúzza a kéziféket
    if (c.cmd.hold) { c.tdev = c.dev; c.slowTo = 0.01; } c.cmd.ok = !!c.cmd.hold && c.v < 0.1;
  }
  /** Átlóg-e a mentő a szembejövők oldalára? (this.plLat: a kocsiközép távolsága a felezővonaltól, + = a saját oldalán) */
  _across(dt, pl) {
    const nr = pl.near, e = pl.edge; if (!nr || !e) return; // kereszteződés közepén, úton kívül marad az előző állapot
    if (e.ow) { this.plOver = pl.edgeDir === -1; this.plLat = this.plOver ? -Math.abs(nr.lat) : 9; return; }
    const p = this.world.net.pose(e, 1, nr.s, 0, (this._ac ||= {})), al = Math.abs(Math.sin(pl.h) * p.tx + Math.cos(pl.h) * p.tz), o = pl.obb, lat = (this.plLat = nr.lat * pl.edgeDir), in_ = lat - o.hw * al - o.hl * Math.sqrt(Math.max(0, 1 - al * al));
    if (in_ < -0.35) { this.plOver = true; this._overT = 0.7; } else if (in_ > -0.05 && (this._overT = (this._overT || 0) - dt) <= 0) this.plOver = false;
  }
  /** Szemből jön, és a mentő az ő sávjában van: előbb csak fékez és habozik, aztán komótosan lehúzódik és elengedi. */
  _giveWay(c, dt, f, beside) {
    const seg = c.seg, sp = seg.k === 0 ? seg.e.spec : null, last = sp ? sp.lanes.length - 1 : 0, lane = seg.lane || 0, tight = this.plStill > 2.5 && f < 40; c.stay = false; c.cutT = 0; c.soft = true; c.held = false;
    const need = (c.need = c.mood === 'rude' ? 3 : c.mood === 'slow' ? 2.7 : 1.3 + (c.id % 5) * 0.2); c.react = Math.min(c.react + dt, need + 1.6); c.slowTo = beside ? 2 : f < 40 ? 4.5 : 9;
    if (c.react < need) { if (c.mood === 'rude' && f < 35 && Math.random() < dt * 0.3) this.say(c, pick(SAY.rude)); return; }
    if (sp) for (const o of seg.cars) { if (o === c || o.s <= c.s || !o.soft) continue; const d = o.s - o.tail - c.s - c.fo; if (d > -o.l * 0.6 && d < 3 && (o.react < o.need || o.held || o.tdev - o.dev > 0.35)) { c.held = true; c.tdev = c.dev; c.slowTo = 0.01; if (d < (o.back > 0 ? 1.4 : 0.3) && c.v < 0.1 && !c.tr) c.back = Math.max(c.back, 0.9); return; } } // előbb az előtte álló húzódik le; aki mellé gurult, visszatolat, különben beszorítaná
    if (!sp) c.tdev = 0.8;
    else if (lane < last && -this.plLat > seg.off + 0.9) c.tdev = -0.85; // a mentő a külső sávban jön: a belső sor középre húzódik
    else c.tdev = clamp(sp.half - c.w / 2 - 0.2 + (sp.walk ? 0 : 1.2) - (last - lane) * 2.3 - seg.off + (tight ? 1.5 : 0), 0.3, 3.6);
    c.ind = c.tdev > 0 ? 1 : -1; if (c.mood !== 'rude' && !c.said && f < 26 && Math.random() < dt * 0.1) { c.said = true; this.say(c, pick(SAY.polite)); }
  }
  /** Bójás szakasz: nem akarnak húzódni, aztán mégis, de csak nagyon lassan; előbb a külső, utána a belső sor. */
  _squeeze(c, dt, d) {
    const seg = c.seg, sp = seg.e.spec, last = sp.lanes.length - 1, near = d < 62; if (near) c.react += dt; c.slowTo = 2.2; c.stay = false; c.cutT = 0;
    if (c.react < 2.2 + (c.id % 5) * 0.9 + (c.mood === 'rude' ? 2.5 : 0)) { c.tdev = 0; return; }
    c.react = Math.min(c.react, 9); let right = sp.half + 0.12; if (seg.lane < last) for (const o of this.cars) if (o !== c && o.seg.e === seg.e && o.seg.dir === seg.dir && o.seg.lane > seg.lane && o.seg.k === 0 && Math.abs(o.s - o.l * 0.3 - c.s + c.l * 0.3) < (o.l + c.l) / 2 + 0.4) right = Math.min(right, sp.half + 0.12 - o.w - 0.3);
    c.tdev = clamp(right - c.w / 2 - seg.off, 0, 2.5); if (Math.abs(c.tdev - c.dev) > 0.08) c.ind = 1; if (d < 30 && Math.random() < dt * 0.12) this.say(c, pick(SAY.squeeze));
  }
  /** Szabad-e mellette a sáv, ahová dev oldaltávolságra húzódna? */
  _side(c, dev, ahead = 14, behind = 9) {
    if (c.tr) return false;
    const a = this.graph.at(c.seg, Math.min(c.s, c.seg.len), dev, this.b), ux = a.tx, uz = a.tz, x = a.x, z = a.z;
    for (const o of this.cars) { if (o === c) continue; const dx = o.x - x, dz = o.z - z, u = dx * ux + dz * uz, w = Math.abs(-dx * uz + dz * ux); if (u > -behind - o.l / 2 && u < ahead + o.l / 2 && w < (c.w + o.w) / 2 + 0.35) return false; }
    return true;
  }

  /** A játékos dudál: a közeli bunkók egy része enged. */
  honk(pl) {
    for (const c of this.cars) {
      const dx = c.x - pl.x, dz = c.z - pl.z, f = dx * Math.sin(pl.h) + dz * Math.cos(pl.h), l = Math.abs(dx * Math.cos(pl.h) - dz * Math.sin(pl.h));
      if (f < 0 || f > 38 || l > 7) continue;
      if (c.delay > 0) { c.delay = Math.min(c.delay, 0.5 + Math.random()); this.say(c, pick(SAY.relent)); continue; }
      if (c.mood === 'slow') { c.react = Math.max(c.react, 3.6); continue; }
      if (c.mood !== 'rude' || c.relent > 0 || (c.honked && this.t - c.honked < 1.4)) continue;
      c.honked = this.t;
      if (Math.random() < 0.5) { c.relent = 9; c.cutT = 0; c.blockT = 0; this.say(c, pick(SAY.relent)); }
      else this.say(c, pick(SAY.rude));
    }
  }
  say(c, text) { if ((this.t - c.say < 3.5 && c.say) || this.t - (this._said ?? -9) < 1.1) return; c.say = this._said = this.t || 0.01; this.bubbles.show(c, text); }

  // ───────── léptetés ─────────
  update(dt, pl) {
    this.plStill = pl.alarm && !pl.busy && pl.speed < 1.5 ? (this.plStill || 0) + dt : Math.max(0, Math.min(6, this.plStill || 0) - dt * 2);
    this.t += dt; this._across(dt, pl);
    const want = Math.min(this.max - 12, Math.round(this.target * this.density));
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 0.08; if (this.cars.length < want) for (let i = 0; i < 14 && !this._spawn(pl, false); i++); }
    for (const q of this.touched) { if (q.arms) q._in = q._ap = null; else q.cars.length = 0; }
    this.touched.length = 0;
    for (const c of this.cars) {
      this.touched.push(c.seg.node);
      if (c.seg.k === 0) {
        c.seg.cars.push(c); this.touched.push(c.seg); if (c.seg.len - c.s < 45) (c.seg.node._ap ||= []).push(c);
        if (c.prev && c.prev.k === 1 && c.s < c.tail + 0.4) { (c.prev.node._in ||= []).push(c); this.touched.push(c.prev.node); } // a hátulja még a kereszteződésben
      } else (c.seg.node._in ||= []).push(c);
    }
    this.works.update(dt, pl, this, this.trams); this._jams(dt, pl); this._blocks(dt, pl); if (pl.near) this.events.update(dt, pl);
    for (const w of this.works.list) if (w.near && w.d > 90 && (w.f = (w.f || 0) - dt) <= 0) { w.f = 0.5; const j = { head: w.segs[0].len - 2.6, len: 52 }; for (const s of w.segs) this._fill(j, s, pl, w.d > 230 ? 10 : 1); }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i], d = Math.hypot(c.x - pl.x, c.z - pl.z);
      if (c.keep && d < 900) { this._step(c, dt, pl); continue; } // akivel a rendőr foglalkozik, nem tűnik el
      if (d > 440 || (c.seg.k === 1 && c.seg.a.e === c.seg.b.e && c.seg.a.e.out) || (d > 300 && this.cars.length > want - 6 && !this._seen(c.x, c.z, pl, 460)) || (c.wait > 24 && d > 60 && !this._seen(c.x, c.z, pl, 330) && !(c.seg.jam && c.seg.k === 0)) || (this.cars.length > want + 26 && d > 260 && !this._seen(c.x, c.z, pl))) { this.bubbles.drop(c); this.cars.splice(i, 1); continue; }
      this._step(c, dt, pl);
    }
  }

  _step(c, dt, pl) {
    c.ind = 0; this._siren(c, pl, dt);
    const g = this.graph, front = c.fo, seg = c.seg, rest = seg.len - c.s;
    // célsebesség: a sáv, az ív és a reakció szerint
    let v0 = Math.min(g.limitAt(seg, c.s, c.hurry) * this.pace, g.limitAt(seg, c.s + c.v * 0.8, c.hurry) * this.pace, c.slowTo);
    if (seg.k === 0 && c.n1.k === 1) {
      const vc = c.n1.speed * lerp(0.75, 1, this.pace); if (vc < v0) v0 = Math.min(v0, Math.sqrt(vc * vc + 2 * 1.9 * Math.max(0, rest)));
      if (!c.ind && rest < 38 && Math.abs(c.n1.ang) > 0.5 && c.seg.node.arms.length > 2) c.ind = c.n1.ang > 0 ? 1 : -1;
    } else if (seg.k === 1 && Math.abs(seg.ang) > 0.5) c.ind = seg.ang > 0 ? 1 : -1;
    if (c.pass) c.ind = Math.sign(c.tdev - c.dev) || -1;
    v0 *= 1 + 0.025 * Math.sin(this.t * 0.23 + c.id * 2.1); // senki sem tart hajszálpontosan egy sebességet
    const goal = this._goal(c), off = goal - c.dev, aside = c.hit <= 0 && !(c.soft && c.back > 0) && Math.abs(off) > 0.08 && (c.pass ? c.back <= 0 : (c.react > 0 || c.cutT > 0) && Math.abs(c.tdev) > 0.05); // állásból is gurulva, elkormányozva húzódik félre
    if (aside && c.v < 1.6) v0 = clamp(v0, 1.1, 1.7);
    if (c.bold > 0) c.bold -= dt;
    if ((c.sense -= dt) <= 0) { c.sense = 0.09 + Math.random() * 0.05; this._look(c, pl); c.gate = true; c.rail = this._rail(c) ?? this._clear(c); if (seg.k === 0 && rest - front < 8 + (c.v * c.v) / 3.6) c.gate = this._mayEnter(c, c.n1, pl); }
    else c.gap -= Math.max(0, c.v - c.lv) * dt;

    let gap = c.gap - 0.35, lv = c.lv, stop = false;
    if (seg.k === 0) {
      const line = rest - front - 1.0 + (aside && c.gate !== 'busy' ? 1.7 : 0);
      if (c.gate !== true && line > -2.0) { stop = c.gate; if (line < gap) { gap = Math.max(0.05, line); lv = 0; } c.wasRed = c.gate === 'red'; }
      else if (c.wasRed) {
        // most lett zöld: az „alvó” bunkó pont előttünk marad ott
        c.wasRed = false;
        if (c.trick === 'sleeper' && c.relent <= 0 && pl.alarm && c.behind > 0 && c.behind < 48 && c.stay) { c.delay = 5 + Math.random() * 3; this.say(c, pick(SAY.asleep)); }
        else c.delay = 0.15 + Math.random() * 0.5;
      }
      if (c.rail !== null) { stop = 'rail'; if (c.rail < gap) { gap = c.rail; lv = 0; } c.rail = Math.max(0.05, c.rail - c.v * dt); }
      if (seg.jam) { const { j, i } = seg.jam, d = j.head - c.s - front + (aside ? 2.6 : 0); if (d > -0.8 && !j.gates[i].open) { stop = 'jam'; if (d < gap) { gap = Math.max(0.05, d); lv = 0; } } }
    }
    if (seg.k === 0 && seg.blk) { const d = this._hold(c, seg); if (d !== null) { stop = 'jam'; if (d < gap) { gap = Math.max(0.05, d); lv = 0; } } if (c.blk) v0 = Math.min(v0, 6.5); }
    let a;
    if (c.hit > 0) { c.hit -= dt; a = -7; }
    else if (c.delay > 0) { c.delay -= dt; a = -6; if (c.delay <= 0) c.sense = 0; }
    else if (c.cmd && c.cmd.hold && !c.cmd.go) a = -1.5;
    else {
      const am = c.am, b = 2.4, dv = c.v - lv, shut = c.behind > 0 && c.behind < 46 && this.plStill > 3, s0 = c.lead === pl && pl.alarm && !c.soft && !(c.behind > 0) ? 5 /* a szirénázó mentő mögött nagyobb távolság */ : aside ? 0.55 : shut ? 0.8 : 1.7, /* a beszorult mentő előtt a sor összehúzódik */ ss = s0 + c.v * (aside ? 0.4 : 0.95) + (c.v * dv) / (2 * Math.sqrt(am * b));
      a = am * (1 - Math.pow(c.v / Math.max(0.5, v0), 4) - Math.pow(Math.max(0, ss) / Math.max(0.35, gap), 2));
      a = clamp(a, -8.5 * this.gripF, am * (c.v < 2 ? 0.75 : 1));
      if (c.back > 0 || c.rev < 0) a = Math.min(a, -1); // tolatás közben nem indul előre
      if (!aside && lv < 0.4 && gap < (shut ? 1.3 : 2.7) && c.v < 0.3 && a < 0.6) a = -0.6; // nem milliméterezik: megáll, és csak valódi helynél indul újra
    }
    // a gyorsulás is csak fokozatosan változik (pedálra lépés), és a megállás vége puha
    const jerk = a > c.a ? (c.a < -0.4 ? 9 : 2 + c.am * 1.1) : a < -4 ? 45 : 7.5; c.a += clamp(a - c.a, -jerk * dt, jerk * dt);
    if (c.a < 0 && c.v < 1.5 && gap > 0.5 && c.hit <= 0) c.a = Math.max(c.a, -(0.5 + c.v * 5.3));
    const va = c.v; c.v = Math.max(0, c.v + c.a * dt); if (c.v === 0 && c.a < 0) c.a = 0;
    if (c.a < -0.75 || (c.v < 0.3 && (stop || gap < 6))) c.brake = true; else if (c.a > -0.25) c.brake = false;

    // ── várakozás és elakadás ──
    if (c.v < 0.35 && c.hit <= 0 && c.delay <= 0) {
      if (stop !== 'red' && stop !== 'rail' && stop !== 'jam') c.wait += dt;
      const byPl = c.lead === pl && c.gap < 9, dead = byPl || (c.lead && (c.lead.hit > 0 || (c.lead.cmd && c.lead.cmd.ok)) && c.gap < 9);
      if (byPl && !pl.alarm && c.wait > 3.5 && this.t - c.angry > 7) { c.angry = this.t; this.onHorn && this.onHorn(c.x, c.z, c.type); if (Math.random() < 0.5) this.say(c, pick(SAY.blocked)); }
      if (dead && c.wait > 4 && seg.k === 0 && !c.pass && !(byPl && c.soft && !pl.busy && this.plStill < 45)) this._overtake(c, byPl ? pl.obb : c.lead.obb);
      if (byPl && c.soft && c.tdev - c.dev > 0.4 && c.back <= 0 && !c.tr) { if (!(Math.abs(c.dev - c.mark) < 0.12)) { c.mark = c.dev; c.still = 0; } else if ((c.still += dt) > 5) { c.back = 2.8; c.still = -4; } } // orr-orr ellen, ha oldalra nem fér ki: kicsit visszatolat
      if (byPl && c.soft && seg.k === 0 && seg.blk && !c.tr && c.back <= 0 && c.wait > 3 && this.plStill > 4 && !pl.busy) { c.back = 4; c.wait = 1; } // szűkületben szemtől szemben: az autó tolat ki
      if (byPl && pl.alarm && !pl.busy && c.back <= 0 && this.plStill > 3 && c.wait > 1.5) { // a beszorult mentő mellől-mögül hátrébb tolatnak, hogy legyen helye kikanyarodni
        const al = Math.sin(pl.h) * Math.sin(c.hd) + Math.cos(pl.h) * Math.cos(c.hd), hatul = (pl.x - c.x) * Math.sin(c.hd) + (pl.z - c.z) * Math.cos(c.hd) > 0;
        if (hatul && !c.tr && (al > 0.6 ? c.gap < 4 : Math.abs(al) < 0.6 || seg.k === 1 || c.s < 14 || rest < 12)) { c.back = 3.2; c.wait = 0; }
      }
      if (!dead && c.wait > 3 && stop !== 'yield' && !(c.bold > 0)) { c.bold = 3; c.sense = 0; if (c.wait > 9 && c.back <= 0) { c.back = 2.2; c.wait = 4; } }
    } else if (c.v > 1) c.wait = 0;
    if (c.pass) { const o = c.pass.o, u = (o.x - c.x) * Math.sin(c.hd) + (o.z - c.z) * Math.cos(c.hd); if (u < -o.hl - c.l / 2 - 1 || (c.pass.t -= dt) < 0) { c.pass = null; c.tdev = 0; } else c.tdev = c.pass.dev; }

    // ── oldalirányú helyzet: csak gurulás közben, a kormányszög és az oldalgyorsulás határain belül ──
    const urge = !c.soft && (c.react > 0.3 || c.cutT > 0) ? 1.7 : 1, free = !c.pass && c.react <= 0 && c.cutT <= 0 && !seg.work && !c.blk, sway = free ? clamp((c.v - 4) / 6, 0, 1) * (0.1 * Math.sin(c.odo * 0.021 + c.id * 1.3) + 0.05 * Math.sin(c.odo * 0.057 + c.id) + (c.weave || 0) * Math.sin(c.odo * 0.085 + c.id)) : 0; // weave: ittas vezető kacsázása
    const want = goal + sway - c.dev, wa = Math.abs(want), ratio = c.v < 3 ? 0.58 : lerp(0.58, 0.2, Math.min(1, (c.v - 3) / 5)), vlat = Math.min(c.v * ratio, 1.35 * urge), al = Math.max(0.75 * urge, 0) + (c.v < 3 ? 0.9 : 0);
    c.du += clamp(Math.sign(want) * Math.min(vlat, Math.sqrt(1.3 * al * wa), wa * 2.6) - c.du, -al * dt, al * dt); c.du = clamp(c.du, -vlat, vlat);
    // beszorulva „előre-hátra” állással jut ki, ahogy a szűk helyről szokás; ha már így sem megy, a helyén araszol kijjebb
    c.stuck = aside && (c.v < 0.12 || c.sh) ? c.stuck + dt : Math.max(0, c.stuck - dt * 2);
    const near = c.pass || seg.work || this.plStill > 0.8 || (pl.alarm && c.behind > 0 && c.behind < 48); /* az álló sor már a mentő érkezése előtt folyosót nyit */ if (aside && near && c.stuck > 0.6 && !c.tr) c.sh ||= gap > 0.75 ? 1 : -1; else c.sh = 0;
    const jam = this.plStill > 5, slide = c.stuck > (jam ? 1.2 : 3) && near ? Math.sign(want) * Math.min(wa, (jam ? 0.34 : 0.16) * dt) : 0;
    let nd = c.dev + (slide || c.du * dt);

    // ── lépés: csak szabad helyre ──
    const s0 = c.s, d0 = c.dev, sg0 = c.seg, x0 = c.x, z0 = c.z, h0 = c.hd, r0 = c.rx, r1 = c.rz, y0 = c.y, p0 = c.pitch, tx0 = c.tr ? c.tr.ax : 0, tz0 = c.tr ? c.tr.az : 0;
    if (c.back > 0) c.back -= dt; const rt = c.back > 0.55 && c.v < 0.05 ? -1.05 : 0; c.rev += clamp(rt - c.rev, -1.1 * dt, 2 * dt); if (c.rev > -0.01 && !rt) c.rev = 0; // tolatás finoman indulva és megállva
    if (c.sh) { c.v = c.a = 0; c.rev = clamp((c.shv = (c.shv || 0) + clamp(c.sh * 0.95 - (c.shv || 0), -2.4 * dt, 2.4 * dt)), -0.95, 0.95); if (c.sh > 0) nd = c.dev + Math.sign(want) * Math.min(wa, 0.62 * Math.max(0, c.rev) * dt) + slide; else nd = c.dev + slide; if ((c.shd = (c.shd || 0) + Math.abs(c.rev) * dt) > 0.85 || (c.sh > 0 && gap < 0.5)) { c.sh = -c.sh; c.shd = 0; } } else c.shv = c.shd = 0;
    const ds = (c.v + c.rev) * dt, pre = ds || nd !== d0 ? this._hits(c, pl) : 0;
    const go = (step, dev) => {
      c.s = s0 + step; c.dev = dev; c.seg = sg0; let adv = 0;
      if (c.s > c.seg.len) { adv = 1; c.s -= c.seg.len; c.seg = c.n1; }
      if (c.s < 0.05) c.s = 0.05;
      if (step < 0) { if (c.sh) this._shuffle(c, dt, -step, slide); else this._reverse(c, dt, -step); } else { if (slide) { c.rx += -Math.cos(c.hd) * slide * 0.8; c.rz += Math.sin(c.hd) * slide * 0.8; } this._pose(c, dt, false, adv ? sg0 : c.prev); }
      if (this._hits(c, pl) > Math.max(0.012, pre)) { c.s = s0; c.dev = d0; c.seg = sg0; c.rx = r0; c.rz = r1; c.x = x0; c.z = z0; c.y = y0; c.hd = h0; c.pitch = p0; this._box(c); if (c.tr) { c.tr.ax = tx0; c.tr.az = tz0; this._trail(c); } return false; }
      if (adv) { if (c.onRed && c.seg.k === 1) { c.ranRed = this.t; c.onRed = false; } c.prev = sg0; c.n1 = c.n2; c.n2 = this._choose(c.n1, c); c.didCut = c.didCut && Math.random() < 0.6; c.stay = null; }
      return true;
    };
    let moved = ds;
    if ((ds || nd !== d0) && !go(ds, nd)) { c.du = 0; if ((ds <= 0 && !c.sh) || !go(ds, d0)) { this.rejected++; moved = 0; if (c.sh) { c.sh = -c.sh; c.shd = c.shv = 0; } c.v = Math.min(c.v * 0.5, 0.6); c.a = Math.min(c.a, 0); c.back = c.rev = 0; if (va > 0.2) c.sense = 0; } }

    // sávváltás lassú jármű mögül
    if (c.seg.k === 0 && c.seg.e.spec.lanes.length > 1 && c.lead && c.lead !== pl && c.gap < 26 && c.lv < v0 * 0.65 && rest > 60 && !pl.alarm && c.v > 4 && c.chg <= 0 && Math.random() < dt * 0.5) { c.chg = 1.3; c.side = c.seg.lane === 0 ? 1 : -1; } // előbb index, aztán sávváltás
    if (c.chg > 0) { c.ind = c.side; if ((c.chg -= dt) <= 0 && c.seg.k === 0 && rest > 40) this._change(c); }
    if (!c.ind && c.seg.k === 0 && c.v > 3 && Math.abs(c.tdev - c.dev) > 0.6) c.ind = Math.sign(c.tdev - c.dev);

    // kerekek: a megtett út forgatja őket, a kormányszög a valódi fordulásból jön
    c.odo += moved; if (c.tr) c.tr.odo = c.odo;
    let yr = c.hd - h0; if (yr > 3.1416) yr -= 6.2832; else if (yr < -3.1416) yr += 6.2832;
    if (Math.abs(moved) > 5e-4) c.steer = damp(c.steer, clamp(Math.atan((yr * c.wb) / moved), -0.62, 0.62), 9, dt); else if (aside && c.v < 0.12) c.steer = damp(c.steer, -Math.sign(off) * 0.5, 2.5, dt);
    // kasztni a rugókon: gyorsításkor megül, fékezéskor bólint, kanyarban dől, az út apró hibáin ringatózik
    const big = c.big, w0 = big ? 6.2 : c.am > 3 ? 12 : 8.8, z2 = (big ? 0.42 : 0.36) * 2 * w0, k2 = w0 * w0, soft = c.am > 3 ? 0.45 : big ? 1.15 : 1, o = c.odo + c.id * 7, ph = Math.min(1, c.v / 11);
    const bump = ph * (0.5 * Math.sin(o * 0.83) + 0.35 * Math.sin(o * 1.97 + 1.3) + 0.25 * Math.sin(o * 4.3)), tw = ph * (0.6 * Math.sin(o * 0.61 + 2) + 0.4 * Math.sin(o * 2.6));
    const spring = (x, v, t) => v + ((t - x) * k2 - v * z2) * dt;
    c.diveV = spring(c.dive, c.diveV, clamp(-c.a * 0.0062 * soft, -0.02, 0.04) + bump * 0.0028); c.dive += c.diveV * dt;
    c.rollV = spring(c.roll, c.rollV, clamp((yr / dt) * c.v * 0.0095 * soft, -0.055, 0.055) + tw * 0.0032); c.roll += c.rollV * dt;
    c.heaveV = spring(c.heave, c.heaveV, bump * 0.006);
    const fe = c.seg && c.seg.e, fl = fe && fe.faults && fe.faults.length && moved && Math.hypot(c.x - pl.x, c.z - pl.z) < 140; if (fl) { // a többi autó is megbillen a kátyún és a fekvőrendőrön
      const W = (c.wh ||= [0, 0, 0, 0]), sn = Math.sin(c.hd), cs = Math.cos(c.hd), G = soft * Math.min(1.5, c.v / 7); for (let i = 0; i < 4; i++) { const f = i < 2 ? c.wf : c.wf - c.wb, l = i % 2 ? -0.75 : 0.75, h = this.world.faults.at(fe, c.x + sn * f + cs * l, c.z + cs * f - sn * l), q = (h - W[i]) * G; W[i] = h; if (!q) continue; c.heaveV += q * 4.5; c.diveV += (i < 2 ? -1 : 1) * q * 4; c.rollV += (i % 2 ? -1 : 1) * q * 6; }
    } else if (c.wh) c.wh.fill(0);
    c.heave = clamp(c.heave + c.heaveV * dt, -0.09, 0.09); c.dive = clamp(c.dive, -0.09, 0.09); c.roll = clamp(c.roll, -0.12, 0.12);

    // ellökött jármű
    if (c.kx || c.kz || c.kh || c.kvx || c.kvz) {
      const f = Math.exp(-3.2 * dt); c.kx += c.kvx * dt; c.kz += c.kvz * dt; c.kh += c.kvh * dt; c.kvx *= f; c.kvz *= f; c.kvh *= f;
      if (c.v > 0.5) { const r = Math.exp(-0.7 * dt); c.kx *= r; c.kz *= r; c.kh *= r; }
      if (Math.abs(c.kx) + Math.abs(c.kz) + Math.abs(c.kh) + Math.abs(c.kvx) + Math.abs(c.kvz) < 0.02) c.kx = c.kz = c.kh = c.kvx = c.kvz = c.kvh = 0;
      this._shove(c);
    }
  }
  /** Legnagyobb átfedés mélysége más járművel (0: szabad). */
  _hits(c, pl) {
    let m = 0; const t = (a, b) => { const r = a.r + b.r; if (Math.abs(a.x - b.x) > r || Math.abs(a.z - b.z) > r) return; const k = obbOverlap(a, b); if (k && k.depth > m) m = k.depth; };
    const own = (o) => { for (const q of this.cars) if (q !== c) { t(o, q.obb); if (q.tr) t(o, q.tr.obb); } for (const q of this.extra) t(o, q); t(o, pl.obb); };
    own(c.obb); if (c.tr) own(c.tr.obb); return m;
  }
  /** Az ellökött kocsi továbblöki, akinek nekimegy. */
  _shove(c) {
    for (const q of this.cars) {
      if (q === c || Math.abs(q.x - c.x) > 13 || Math.abs(q.z - c.z) > 13) continue;
      const k = obbOverlap(c.obb, q.obb); if (!k) continue;
      q.kx += k.nx * k.depth * 0.55; q.kz += k.nz * k.depth * 0.55; c.kx -= k.nx * k.depth * 0.45; c.kz -= k.nz * k.depth * 0.45;
      const vn = c.kvx * k.nx + c.kvz * k.nz; if (vn > 0) { q.kvx += k.nx * vn * 0.6; q.kvz += k.nz * vn * 0.6; c.kvx -= k.nx * vn * 0.7; c.kvz -= k.nz * vn * 0.7; q.v *= 0.5; if (vn > 1.5) q.hit = Math.max(q.hit, 3); }
      this._box(q, true); this._box(c, true);
    }
  }
  /** Álló akadály (mentő, összetört kocsi) kikerülése a szembejövő sávban, ha az szabad. */
  _overtake(c, o) {
    const seg = c.seg, sp = seg.e.spec, a = this.graph.at(seg, c.s, 0, this.b), dx = o.x - a.x, dz = o.z - a.z, lat = -dx * a.tz + dz * a.tx, half = o.hw * Math.abs(o.ux * a.tx + o.uz * a.tz) + o.hl * Math.abs(-o.ux * a.tz + o.uz * a.tx);
    const left = lat - half - c.w / 2 - 0.55, right = lat + half + c.w / 2 + 0.55, minL = seg.work ? 3.6 + c.w / 2 - seg.off : -seg.off - sp.lanes[0] - 0.8, maxR = sp.half - seg.off - c.w / 2 + (sp.walk ? 0.6 : 1);
    let dev = right < maxR ? right : left > minL ? left : null; if (dev === null) return;
    if (dev < -1 && seg.e.cross && this._onRail(seg, c.s, 10)) return;
    for (const q of this.cars) { if (q === c) continue; const ux = q.x - a.x, uz = q.z - a.z, u = ux * a.tx + uz * a.tz, w = -ux * a.tz + uz * a.tx; if (u > 0 && u < (dev < -1 ? 55 : 16) && Math.abs(w - dev) < (q.w + c.w) / 2 + 0.3 && q.obb !== o) return; }
    c.pass = { o, dev, t: 18 }; c.wait = 0; c.sense = 0; if (c.gap < 4.5 && !c.tr) c.back = 3.6; // előbb visszatolat, hogy elférjen mellette
  }

  _change(c) {
    const e = c.seg.e, to = c.seg.lane === 0 ? 1 : c.seg.lane - 1, seg = this.graph.lane(e, c.seg.dir, to); if (seg.jam || this._onRail(c.seg, c.s, 30)) return;
    if (c.tr || c.seg.work) return; for (const o of seg.cars) if (o.s > c.s - 15 - Math.max(0, o.v - c.v) * 2.5 && o.s - o.tail < c.s + 8) return;
    c.dev += c.seg.off - seg.off; c.seg = seg; c.prev = null; c.ind = c.side; this._plan(c); c.sense = 0;
  }

  /** Póz: az első tengely a sáv ívét követi, a hátsó utánfut (vontatási görbe), ettől kanyarodik élethűen. A magasság és a lejtés a két tengely alatti útból jön: a kerekek az aszfalton maradnak. */
  _pose(c, dt, init = false, prev = c.prev) {
    const wb = c.wb, F = this.graph.at(c.seg, clamp(c.s, 0, c.seg.len), c.dev, this.a), s = c.s - wb, B = s >= 0 ? this.graph.at(c.seg, s, c.dev, this.b) : prev ? this.graph.at(prev, Math.max(0, s + prev.len), c.dev, this.b) : null, ry = B ? B.y : F.y - (F.pitch || 0) * wb;
    if (init) { if (B) { c.rx = B.x; c.rz = B.z; } else { c.rx = F.x - F.tx * wb; c.rz = F.z - F.tz * wb; } }
    const dx = F.x - c.rx, dz = F.z - c.rz, l = Math.hypot(dx, dz) || 1; c.rx = F.x - (dx / l) * wb; c.rz = F.z - (dz / l) * wb;
    c.fx = F.x; c.fz = F.z; this._tilt(c, F.y, ry, dt, init); this._box(c, true); if (c.tr) this._trail(c, init);
  }
  /** Szűk helyen hátrafelé: az orr marad, a far fordul be mögé. */
  _shuffle(c, dt, d, slide) {
    const wb = c.wb, F = this.graph.at(c.seg, c.s, c.dev, this.a), l = -(c.rx - F.x) * F.tz + (c.rz - F.z) * F.tx + slide, l2 = l - clamp(l, -0.62 * d, 0.62 * d), u = Math.sqrt(Math.max(0.5, wb * wb - l2 * l2));
    c.rx = F.x - F.tx * u - F.tz * l2; c.rz = F.z - F.tz * u + F.tx * l2; c.fx = F.x; c.fz = F.z; this._tilt(c, F.y, F.y - (F.pitch || 0) * wb, dt); this._box(c, true);
  }
  _tilt(c, fy, ry, dt, init) { const p = Math.atan2(fy - ry, c.wb), y = ry + (fy - ry) * (1 - c.wf / c.wb); if (init || !dt) { c.pitch = p; c.y = y; } else { c.pitch = damp(c.pitch, p, 16, dt); c.y = damp(c.y, y, 24, dt); } }
  /** Tolatás: a hátsó kerekek a kocsi tengelye mentén gurulnak, az orr pedig szép lassan a sáv irányába áll. */
  _reverse(c, dt, d) {
    const wb = c.wb, P = this.graph.at(c.seg, c.s, 0, this.a), h = Math.atan2(c.fx - c.rx, c.fz - c.rz), h2 = h + clamp(wrapAngle(Math.atan2(P.tx, P.tz) - h), (-0.55 * d) / wb, (0.55 * d) / wb);
    c.rx -= Math.sin(h) * d; c.rz -= Math.cos(h) * d; c.fx = c.rx + Math.sin(h2) * wb; c.fz = c.rz + Math.cos(h2) * wb;
    const x = c.fx - P.x, z = c.fz - P.z; c.s = clamp(c.s + x * P.tx + z * P.tz, 0.05, c.seg.len); c.dev = -x * P.tz + z * P.tx;
    this._tilt(c, P.y, P.y - (P.pitch || 0) * wb, dt); this._box(c, true); if (c.tr) this._trail(c);
  }
  /** Nyerges félpótkocsi: a királycsap után fut, a hátsó tengelycsoportja vág be a kanyarba. */
  _trail(c, init = false) {
    const t = c.tr, u = Math.sin(c.hd), w = Math.cos(c.hd), kx = c.x - u * 1.45, kz = c.z - w * 1.45, L = 9.02; if (init) { t.ax = kx - u * L; t.az = kz - w * L; }
    let dx = kx - t.ax, dz = kz - t.az; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; t.ax = kx - dx * L; t.az = kz - dz * L; t.x = t.ax + dx * 3.32; t.z = t.az + dz * 3.32; t.hd = Math.atan2(dx, dz);
    const s = c.s - 12.2, sg = s >= 0 ? c.seg : c.prev, B = sg ? this.graph.at(sg, s >= 0 ? s : Math.max(0, s + sg.len), c.dev, this.b) : null, ya = B ? B.y : c.y, yk = c.y - Math.tan(c.pitch) * 1.45; t.y = ya + ((yk - ya) * 3.32) / L; t.pitch = Math.atan2(yk - ya, L);
    const o = t.obb; o.x = t.x; o.z = t.z; o.ux = dx; o.uz = dz; o.vx = dx * c.v; o.vz = dz * c.v;
  }
  _box(c, full = false) {
    if (full) { const dx = c.fx - c.rx, dz = c.fz - c.rz; const l = Math.hypot(dx, dz) || 1; c.x = c.fx - (dx / l) * c.wf + c.kx; c.z = c.fz - (dz / l) * c.wf + c.kz; c.hd = Math.atan2(dx, dz) + c.kh; }
    const o = c.obb; o.x = c.x; o.z = c.z; o.ux = Math.sin(c.hd); o.uz = Math.cos(c.hd); o.vx = o.ux * c.v + c.kvx; o.vz = o.uz * c.v + c.kvz;
  }

  /** Ütközések a játékossal. */
  collide(drive, onHit) {
    for (const o of this.props) { if (Math.abs(o.x - drive.x) > 14 || Math.abs(o.z - drive.z) > 14 || Math.abs(o.y - drive.y) > 3) continue; const k = drive.hitVehicle(o, true); if (k && k.speed > 0.6) onHit(k.speed); }
    for (const c of this.cars) {
      const far = c.tr ? 22 : 11; if (Math.abs(c.x - drive.x) > far || Math.abs(c.z - drive.z) > far || Math.abs(c.y - drive.y) > 3) continue;
      if (c.tr) { const q = drive.hitVehicle(c.tr.obb, true); if (q && q.speed > 0.6) onHit(q.speed); }
      const k = drive.hitVehicle(c.obb, c.big);
      if (!k) continue;
      const m = c.big ? 0.12 : 0.62;
      c.kx += k.nx * k.depth * (c.big ? 0.1 : 0.6); c.kz += k.nz * k.depth * (c.big ? 0.1 : 0.6);
      if (drive.shove && !c.big) { const s = Math.sin(drive.h), q = Math.cos(drive.h), l = Math.sign((c.x - drive.x) * q - (c.z - drive.z) * s) || 1; c.kvx += s * 0.16 + q * l * 0.13; c.kvz += q * 0.16 - s * l * 0.13; } // a beszorult menekülő félretolja
      if (k.speed > 0.6) {
        c.kvx += k.nx * k.speed * m * 1.5; c.kvz += k.nz * k.speed * m * 1.5; c.kvh += clamp((k.px * k.nz - k.pz * k.nx) * -k.speed * 0.05, -1.4, 1.4); c.v *= 0.4;
        if (k.speed > 2.2) { c.hit = 5 + Math.random() * 3; this.say(c, pick(SAY.hit)); }
        onHit(k.speed);
      }
      this._box(c, true); this._shove(c);
    }
  }
  /** Van-e jármű az adott kör közelében? */
  blocks(x, z, r) { return this.cars.some((c) => circleOBB(x, z, r, c.obb) || (c.tr && circleOBB(x, z, r, c.tr.obb))); }

  // ───────── kirajzolás ─────────
  draw(cam, all, night, lights) {
    const cx = cam.position.x, cz = cam.position.z, e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], F = this.fleet, st = (this._st ||= [0, 0, 0, 0]), P = (this._pose3 ||= {});
    F.begin(); toOrigin(this.pools, this.glow); let np = 0, ng = 0;
    for (const c of this.guests.length ? this.cars.concat(this.guests) : this.cars) {
      if (c.hide) continue; const dx = c.x - cx, dz = c.z - cz, d = Math.hypot(dx, dz), fw = dx * fx + dz * fz;
      if (!all && fw < (c.tr ? -26 : -14)) continue;
      const bl = (this.t * 1.5 + c.id * 0.37) % 1 < 0.55, hz = (c.hit > 0 || (c.cmd && c.cmd.ok)) && (this.t * 1.6) % 1 < 0.5, on = c.head ?? (lights && !c.dark);
      st[0] = on ? 1 : 0; st[1] = c.brake ? 1 : 0; st[2] = hz || (bl && c.ind === -1) ? 1 : 0; st[3] = hz || (bl && c.ind === 1) ? 1 : 0;
      // a kerék annyit fordul, amennyit a kocsi gurult; gyorsan a küllők elmosódnak
      const ty = this.types[c.type], r0 = ty.wheels[0][2]; c.spin = (c.spin + wheelTurn((c.odo - (c.od0 ?? c.odo)) / r0, ty.rim)) % 6.2832; c.od0 = c.odo; c.blur = wheelBlur(c.v / r0, ty.rim);
      P.x = c.x; P.y = c.y; P.z = c.z; P.hd = c.hd; P.pitch = c.pitch; P.dive = c.dive; P.roll = c.roll; P.heave = c.heave; P.lodv = c.lodv; P.spin = c.spin; P.blur = c.blur; P.steer = c.steer; P.look = c.look; P.rimc = c.rimc; F.add(c.type, P, c.color, st, d); c.lodv = P.lodv;
      if (c.tr) { const t = c.tr; P.x = t.x; P.y = t.y; P.z = t.z; P.hd = t.hd; P.pitch = t.pitch; P.dive = c.dive * 0.25; P.roll = c.roll * 0.8; P.heave = c.heave * 0.5; P.lodv = t.lodv; P.steer = 0; F.add('trailer', P, t.color, st, Math.hypot(t.x - cx, t.z - cz)); t.lodv = P.lodv; }
      if (!on) continue; const L0 = this.types[c.type].lamp;
      this._e.set(-c.pitch, c.hd, 0); this._q.setFromEuler(this._e); this._p.set(c.x, c.y + 0.01, c.z); this._m.compose(this._p, this._q, this._1); if (night > 0.3) this.pools.setMatrixAt(np++, this._m);
      const back = c.tr ? c.tr : c, bl2 = c.tr ? 6.8 : c.l / 2;
      for (const f of [1, -1]) { const o = f > 0 ? c : back, s = Math.sin(o.hd), q = Math.cos(o.hd), L = f * ((f > 0 ? c.l / 2 : bl2) + 0.06), W = c.w * L0[1], y = o.y + L0[0] + Math.tan(o.pitch) * L, ex = o.x - cx, ez = o.z - cz, face = -(ex * s + ez * q) * f / (Math.hypot(ex, ez) || 1); if (face < 0.05) continue; const k = face * lerp(0.55, 1, night), r = f > 0 ? 1 : c.brake ? 1 : 0.4;
        for (const l of [W, -W]) { const i = ng * 3; this.gp[i] = o.x - ORIGIN.x + s * L + q * l; this.gp[i + 1] = y; this.gp[i + 2] = o.z - ORIGIN.z + q * L - s * l; this.gc[i] = r * k; this.gc[i + 1] = (f > 0 ? 0.93 : 0.05) * k; this.gc[i + 2] = (f > 0 ? 0.76 : 0.02) * k; ng++; } }
    }
    if (this.parked) this.parked.draw(F, cx, cz, fx, fz, all, this.parkRange || 160);
    F.end();
    this.pools.count = np; this.pools.visible = np > 0; if (np) this.pools.instanceMatrix.needsUpdate = true; this.poolMat.opacity = 0.34 * night;
    this.glow.visible = ng > 0; this.glow.geometry.setDrawRange(0, ng); if (ng) { this.glow.geometry.attributes.position.needsUpdate = true; this.glow.geometry.attributes.color.needsUpdate = true; }
    this.bubbles.update(cam, this.t);
  }
}
