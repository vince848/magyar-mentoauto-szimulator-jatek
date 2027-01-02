// Küldetések: riasztás → helyszín → sérült felvétele → kórház → átadás → bázis vagy új riasztás.
import * as THREE from 'three';
import { person, lying, stretcher } from './people.js';
import { buildScene, NEED } from './helyszin.js';
import { NAV_COLORS } from './navigation.js';
import { lotPoint } from '../world/lots.js';
import { Economy, PAY } from './economy.js';
import { circleOBB, clamp, lerp, smoothstep } from '../core/utils.js';

const pick = (a) => a[(Math.random() * a.length) | 0];
/** sev: súlyosság 1–3 (gyorsabban romlik az állapot, több pont jár érte). */
const CASES = [
  { title: 'Mellkasi fájdalom', scene: 'mell', d: 'szívinfarktus gyanúja', sev: 3, who: ['58 éves férfi', '64 éves nő', '71 éves férfi'] },
  { title: 'Közúti baleset', scene: 'gyalogos', d: 'gyalogost ütött el egy autó', sev: 3, who: ['34 éves férfi', '27 éves nő', '45 éves férfi'] },
  { title: 'Közúti baleset', scene: 'karambol', d: 'két autó összeütközött, sérült sofőr', sev: 3, who: ['38 éves férfi', '29 éves nő', '51 éves férfi'] },
  { title: 'Közúti baleset', scene: 'karambol', d: 'frontális ütközés, mellkasi sérülés', sev: 3, who: ['43 éves nő', '24 éves férfi', '60 éves férfi'] },
  { title: 'Közúti baleset', scene: 'kamion', d: 'személyautó rohant teherautóba', sev: 3, who: ['33 éves férfi', '47 éves nő'] },
  { title: 'Közúti baleset', scene: 'borult', d: 'felborult egy autó, a sofőr kiszabadult', sev: 3, who: ['22 éves férfi', '35 éves nő'] },
  { title: 'Közúti baleset', scene: 'motor', d: 'motoros ütközött autóval, lábtörés', sev: 3, who: ['28 éves férfi', '41 éves férfi'] },
  { title: 'Eszméletvesztés', d: 'összeesett az utcán', sev: 3, who: ['52 éves nő', '66 éves férfi'] },
  { title: 'Légzési nehézség', scene: 'legzes', d: 'súlyos asztmás roham', sev: 3, who: ['23 éves nő', '41 éves férfi'] },
  { title: 'Allergiás reakció', d: 'darázscsípés, duzzadó torok', sev: 3, who: ['36 éves férfi', '29 éves nő'] },
  { title: 'Rollerbaleset', scene: 'roller', d: 'fejsérülés, zavart tudat', sev: 2, who: ['19 éves férfi', '25 éves nő'] },
  { title: 'Kerékpáros baleset', scene: 'bicikli', d: 'kulcscsonttörés', sev: 2, who: ['31 éves férfi', '48 éves nő'] },
  { title: 'Esés létráról', scene: 'letra', d: 'gerincsérülés gyanúja', sev: 2, who: ['55 éves férfi'] },
  { title: 'Elesett idős ember', scene: 'idos', d: 'combnyaktörés gyanúja', sev: 2, who: ['82 éves nő', '79 éves férfi'] },
  { title: 'Vajúdó kismama', scene: 'kismama', d: 'tízperces fájások', sev: 2, who: ['30 éves nő', '26 éves nő'] },
  { title: 'Hőguta', d: 'magas láz, kiszáradás', sev: 1, who: ['68 éves nő', '20 éves férfi'], dry: true },
  { title: 'Bokatörés', scene: 'boka', d: 'elcsúszott a járdán', sev: 1, who: ['44 éves nő', '17 éves fiú'] },
  { title: 'Lázgörcs', d: 'kisgyermek, 40 fokos láz', sev: 3, who: ['3 éves kislány', '2 éves kisfiú'], child: true },
  { title: 'Leesett a mászókáról', scene: 'jatszoter', d: 'kartörés a játszótéren', sev: 2, who: ['7 éves kisfiú', '9 éves kislány'], child: true },
];

/** Visszaszámláló: k × becsült menetidő + km × kilométer + indulási ráhagyás (mp). */
export const LEG = { k: 2.7, km: 25, a: 80, b: 70 };

export class Missions {
  constructor(scene, world, nav, eco, hooks, traffic, career) {
    Object.assign(this, { scene, world, nav, eco, hooks, traffic, career });
    this.state = 'base'; this.scope = 'vegyes'; this.score = 0; this.done = 0; this.lost = 0;
    this.job = null; this.t = 0; this.prompt = null; this.last = null;
    try { this.best = +localStorage.getItem(this._key()) || 0; } catch { this.best = 0; }
    // világító zóna: gyűrű, áttetsző fényhenger, forgó szaggatott perem
    const z = (this.zone = new THREE.Group()); z.visible = false; scene.add(z);
    const mat = (o) => new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending, fog: false });
    this.ringMat = mat(0.5); this.fillMat = mat(0.07);
    const flat = (g) => { g.rotateX(-Math.PI / 2); return g; };
    z.add((this.ring = new THREE.Mesh(flat(new THREE.RingGeometry(0.93, 1, 56)), this.ringMat)), new THREE.Mesh(flat(new THREE.CircleGeometry(0.93, 48)), this.fillMat));
    this.dash = new THREE.Group(); for (let i = 0; i < 12; i++) this.dash.add(new THREE.Mesh(flat(new THREE.RingGeometry(0.8, 0.86, 6, 1, (i / 12) * 6.283, 0.28)), this.ringMat)); z.add(this.dash);
    this.beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, k: { value: 1 } }, vertexShader: 'varying float h; void main(){ h=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float h; uniform vec3 c; uniform float k; void main(){ gl_FragColor=vec4(c, pow(1.-h,2.2)*k); }' });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true); cyl.translate(0, 0.5, 0);
    this.wall = new THREE.Mesh(cyl, this.beamMat); z.add(this.wall);
    // szereplők
    this.actors = null; // az aktuális helyszín (helyszin.js)
    this.crew = [person({ top: 0xd8301f, pants: 0xc22a1c, vest: true, hair: 0x2a1d15, beard: true }), person({ top: 0xd8301f, pants: 0xc22a1c, vest: true, hair: 0x7a5a34, female: true, bun: true })];
    this.stretcher = stretcher(); this.blanket = lying({ blanket: true }); this.blanket.position.y = 0.83; this.stretcher.add(this.blanket);
    this.helpers = new THREE.Group(); this.helpers.add(this.stretcher, ...this.crew); this.helpers.visible = false; scene.add(this.helpers);
    this.R = 6.5;
  }

  _key() { return 'mento-rekord'; }
  _zone(x, y, z, r, kind) {
    this.zone.visible = true; this.zone.position.set(x, y + 0.1, z); this.R = r; this.zone.kind = kind;
    const c = new THREE.Color(NAV_COLORS[kind]); this.ringMat.color.copy(c); this.fillMat.color.copy(c); this.beamMat.uniforms.c.value.copy(c);
    for (const o of [this.zone.children[0], this.zone.children[1], this.dash]) o.scale.set(r, 1, r);
    this.wall.scale.set(r, 1.3, r);
  }

  /** Az utcák zónánként: Budapest, környékbeli települések, távoli vidék. */
  _zones() {
    const { net, geo } = this.world, Z = { bp: [], near: [], far: [] };
    if (net.spans) { for (const e of net.edges) if (e.len >= 60 && e.name && !e.tunnel && !e.decked && !e.spec.fast && e.cls !== 'ramp' && e.cls !== 'drive' && geo.kindAt((e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2) && geo.borderDist(e.x0, e.z0) > 500 && geo.borderDist(e.x1, e.z1) > 500) Z.bp.push(e); return Z; } // valódi Budapest
    for (const e of net.edges) {
      if (e.bridge || e.tunnel || e.cls === 'highway' || e.len < 60) continue;
      const m = e.n >> 1, d = Math.hypot(e.X[m], e.Z[m]); if (geo.borderDist(e.X[m], e.Z[m]) < 40) continue;
      const z = e.town ? e.town.zone || 'far' : d < 1700 ? 'bp' : d < 3300 ? 'near' : null; if (!z) continue; // a nagyon távoli országutakon nincs eset
      Z[z].push(e); if (e.town && z !== 'bp') Z[z].push(e, e);
    }
    return Z;
  }
  /** Véletlen helyszín, mindig jó messze: az úton mért távolság számít. Vidékre ritkábban, a messzi városokba ritkán szól a riasztás. */
  _place(pl) {
    const Z = (this.zones ||= this._zones()), W = { budapest: [1, 0, 0], vegyes: [0.52, 0.4, 0.08], orszag: [0.3, 0.42, 0.28] }[this.scope] || [1, 0, 0], tank = this.eco.fuel;
    const real = !!this.world.net.spans, away = !real && Math.hypot(pl.x, pl.z) > 3400; let r = Math.random(), z = r < W[0] ? 'bp' : r < W[0] + W[1] ? 'near' : 'far';
    if (z === 'far' && tank < 0.7) z = 'near'; // félig üres tankkal nem küldenek az ország másik végébe
    if (away && this.scope !== 'budapest' && Math.random() < 0.3) z = 'local'; // ha már messze járunk, néha a környéken adódik eset
    const list = z === 'local' ? [...Z.near, ...Z.far] : Z[z], lim = { bp: real ? [1500, 4200] : [1500, 3600], near: [2600, 6000], far: [5000, 10500], local: [1800, 5200], ...this.reach }[z]; let best = null, far = lim[1], near = lim[0];
    for (let k = 0, n = 0; k < (real ? 6000 : 700) && n < (real ? 7 : 26); k++) {
      if (k && k % (real ? 1500 : 90) === 0) { far *= 1.35; near *= 0.85; } // a térkép széléről is legyen mindig találat
      const e = pick(list); if (real && (Math.abs(e.x0 - pl.x) > far || Math.abs(e.z0 - pl.z) > far || (Math.hypot(e.x0 - 1000, e.z0) > 6500 && Math.random() < 0.6))) continue; const i = 2 + ((Math.random() * (e.n - 3)) | 0), s = i * e.ds; if (e.works || e.flag[i] || s < e.ta + 14 || s > e.len - e.tb - 14) continue;
      const d = Math.hypot(e.X[i] - pl.x, e.Z[i] - pl.z); if (d < near * 0.6 || d > far) continue;
      if ([...this.world.gaps.get(e) || []].some((g) => s > g.s0 - 12 && s < g.s1 + 12)) continue;
      if (e.shut || this._tight(e, s)) continue; // fa, oszlop, kapu ne essen a sérültre
      n++; const route = this.nav.plan(pl, { e, s }, pl.h); if (!route) continue;
      if (route.len > near && route.len < far) return { e, s, zone: z, route };
      if (!best || Math.abs(route.len - near) < Math.abs(best.route.len - near)) best = { e, s, zone: z, route };
    }
    return best;
  }

  /** Van-e fa, lámpa vagy tábla a sérült helyén, az út bármelyik oldalán? */
  _tight(e, s, only) {
    const w = this.world, side = e.spec.half + (e.spec.walk ? 1.5 : 2.2), hit = (o, x, z, r) => (o.kind !== 'car' && circleOBB(x, z, r, o) ? true : undefined);
    for (const dir of only ? [only] : e.ow ? [1] : [1, -1]) for (const [a, r] of [[0, 1.5], [2.2, 0.8]]) { const p = w.net.pose(e, dir, (dir === 1 ? s : e.len - s) + a, side); for (const g of [w.treeSolids, w.solids, w.barriers]) if (g.query(p.x - r, p.z - r, p.x + r, p.z + r, (o) => hit(o, p.x, p.z, r))) return true; }
    return false;
  }

  /** Közeledéskor, amikor a környék már felépült: ha fa, oszlop vagy ház állna a sérült helyén, odébb kerül az úton. */
  _site(pl) {
    const j = this.job, e = j.e, d = Math.hypot(j.x - pl.x, j.z - pl.z), t = this.world.tileAt(j.px, j.pz); if (d > 480 || !t || t.state !== 2) return; j.sited = true; if (d < 90 || !this._tight(e, j.s, j.dir)) return;
    const { net } = this.world, need = NEED[j.scene] || 6, side = e.spec.half + (e.spec.walk ? 1.5 : 2.2), out = (s) => { const f = j.dir === 1 ? s : e.len - s, i = Math.round(s / e.ds); return f < e.ta + 20 || e.len - f < e.tb + need + 4 || e.flag[i] || (this.world.gaps.get(e) || []).some((g) => s > g.s0 - 6 && s < g.s1 + 6); };
    for (let k = 1; k < 60; k++) { const s = j.s + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 1.5; if (s < 1 || s > e.len - 1 || out(s) || this._tight(e, s, j.dir)) continue;
      const f = j.dir === 1 ? s : e.len - s, L = e.spec.lanes, z = net.pose(e, j.dir, f, L[L.length - 1]), p = net.pose(e, j.dir, f, side); Object.assign(j, { s, x: z.x, y: z.y, z: z.z, px: p.x, pz: p.z, py: this.world.ground(p.x, p.z, p.y).y, hd: Math.atan2(z.tx, z.tz) });
      Object.assign(this.nav.target, { s, x: z.x, y: z.y, z: z.z }); this.nav.replan(pl); this._zone(z.x, z.y, z.z, 6.5, this.zone.kind); this._actors(); return; }
  }

  alarm(pl) {
    if (!['base', 'done', 'toBase'].includes(this.state)) return false;
    const at = this._place(pl); if (!at) return false;
    const { net } = this.world, route = at.route, last = route.steps[route.steps.length - 1], e = at.e, dir = last.e === e ? last.dir : 1, s = dir === 1 ? at.s : e.len - at.s;
    const c = pick(CASES.filter((q) => (!q.dry || this.hooks.weather() === 'tiszta') && (!q.scene || !NEED[q.scene] || (e.spec.half > 4.2 && (dir === 1 ? e.len - e.tb - at.s : at.s - e.ta) > NEED[q.scene] && s > e.ta + 20)))), sp = e.spec, lane = sp.lanes[sp.lanes.length - 1], z = net.pose(e, dir, s, lane), side = sp.half + (sp.walk ? 1.5 : 2.2), p = net.pose(e, dir, s, side);
    const gy = this.world.ground(p.x, p.z, p.y).y;
    this.job = { ...c, who: pick(c.who), e, s: at.s, dir, x: z.x, y: z.y, z: z.z, px: p.x, py: gy, pz: p.z, hd: Math.atan2(z.tx, z.tz), street: e.name + (e.town && e.town.zone !== 'bp' ? ` (${e.town.name})` : ''), name: e.name, cond: 100, t: 0, crashes: 0, bonus: 0, from: route.len };
    // a kórház már a hívásnál eldől, így előre látszik a teljes út és a fuvardíj
    const to = this._hospital({ x: z.x, y: z.y, z: z.z, h: this.job.hd }, c.child); this.hosp = to.l; this.job.hospital = to.l.name; this.job.total = route.len + to.r.len; this.job.extra = this.career.bonus; this.job.pay = Economy.fare(this.job.total) + this.job.extra;
    this._leg('patient', route);
    this.nav.setTarget({ e, s: at.s, x: z.x, y: z.y, z: z.z, kind: 'patient', name: this.job.street }, pl);
    this._zone(z.x, z.y, z.z, 6.5, 'patient');
    this._actors(); this.state = 'toScene'; this.last = null;
    this.hooks.event('alarm', this.job);
    return true;
  }

  /** Új visszaszámláló: bőven elég idő az úthoz. A beteg állapota végig romlik, és a nulla másodperchez ér a nullára. */
  _leg(kind, route) {
    const j = this.job, first = kind === 'patient';
    j.kind = kind; j.lim = j.left = Math.ceil((route.time * LEG.k + (route.len / 1000) * LEG.km + (first ? LEG.a : LEG.b)) / 5) * 5; j.warned = false;
  }

  _actors() {
    this._clear(); this.actors = buildScene(this.scene, this.traffic.fleet, this.world, this.job); this.traffic.props.push(...this.actors.obbs);
    const j = this.job, L = this.actors.obbs.filter((o) => o.hl > 1.2); if (L.length) this.actors.block = this.traffic.block(j.e, L, 'mentes'); this.traffic.clearProps(this.actors.obbs, 1.5);
  }
  /** A helyszín lebontása: a roncsokat akkor viszik el, amikor a játékos már messze jár. */
  _clear() { const a = this.actors; if (!a) return; const P = this.traffic.props; for (const o of a.obbs) { const i = P.indexOf(o); if (i >= 0) P.splice(i, 1); } if (a.block) this.traffic.unblock(a.block); a.dispose(); this.actors = null; }

  /** Kórház a beteghez: nem a szomszéd sarkon lévő, hanem a szabad ággyal rendelkezők közül az egyik, legalább jó másfél kilométerre. */
  _hospital(pl, child) {
    const L = this.world.hospitals.filter((l) => child || !l.child).map((l) => [Math.hypot(l.zx - pl.x, l.zz - pl.z), l]).sort((a, b) => a[0] - b[0]).slice(0, 7), R = [];
    for (const [, l] of L) { const r = this.nav.plan(pl, { e: l.e, s: l.s }, pl.h); if (r) R.push({ l, r }); }
    R.sort((a, b) => a.r.len - b.r.len); const far = R.filter((q) => q.r.len > 1700); if (!far.length) return R[R.length - 1];
    const kid = child && far.find((q) => q.l.child && q.r.len < 5200), ok = far.filter((q) => q.r.len < Math.max(3800, far[0].r.len * 1.35)).slice(0, 3);
    return kid || pick(ok);
  }

  toBase(pl) {
    if (this.state !== 'done' && this.state !== 'base') return;
    const l = this.world.station; this.state = 'toBase'; this.last = null;
    this.nav.setTarget({ e: l.e, s: l.s, x: l.zx, y: l.y, z: l.zz, kind: 'base', name: l.name }, pl); this._zone(l.zx, l.y, l.zz, 6, 'base');
    this.hooks.event('toBase');
  }

  /** X gomb. */
  act(pl) {
    if (!this.prompt || !this.prompt.ready) return false;
    if (this.state === 'toScene') { this._done(); this.state = 'loading'; this.t = 0; this._carry(pl, true); this.hooks.event('loading', this.job); return true; }
    if (this.state === 'toHospital') { this._done(); this.state = 'unloading'; this.t = 0; this._carry(pl, false); this.hooks.event('unloading', this.job); return true; }
    return false;
  }
  /** A megmaradt idő arányában jár az időbónusz. */
  _done() { const j = this.job; j.bonus += Math.round(70 * clamp(j.left / j.lim, 0, 1)); }
  _carry(pl, inn) {
    const back = [pl.x - Math.sin(pl.h) * 4.3, pl.z - Math.cos(pl.h) * 4.3], j = this.job;
    const other = inn ? [j.px, j.pz] : lotPoint(this.hosp, this.hosp.real ? 0 : this.hosp.zone.u, this.hosp.real ? 0.7 : 28);
    this.path = { a: inn ? back : back, b: other, y0: pl.y, y1: inn ? j.py : this.hosp.y, inn };
    this.helpers.visible = true; this.zone.visible = false;
  }

  /** Lejárt az idő: a beteg meghalt, nincs fuvardíj, és levonás jár érte. */
  _die() {
    const j = this.job; j.left = 0; j.cond = 0; this.eco.add(-PAY.death); this.lost++; this.career.died(); this.last = { dead: true, title: j.title, who: j.who, street: j.street, hospital: j.hospital, kind: j.kind, pay: -PAY.death, balance: this.eco.money, t: j.t };
    this.state = 'done'; this.zone.visible = this.helpers.visible = false; this.prompt = null; this.nav.clear(); this.job = null; this.hooks.event('died', this.last);
  }
  /** Pontlevonás (például letört sorompóért). */
  fine(p) { if (this.job) this.job.fine = (this.job.fine || 0) + p; }
  crash(speed) {
    const j = this.job; if (!j || !['toScene', 'toHospital'].includes(this.state) || speed < 3) return;
    j.crashes++; j.run = 0; j.streak = 0; if (this.state === 'toHospital') j.cond = Math.max(4, j.cond - Math.min(14, speed * 0.9) * this.career.mods.hurt);
  }

  update(dt, pl) {
    const j = this.job; this.time = (this.time || 0) + dt; this.prompt = null; if (this.state === 'toScene' && !j.sited) this._site(pl);
    // zóna animáció
    if (this.zone.visible) {
      this.dash.rotation.y += dt * 0.7; const b = 0.5 + 0.5 * Math.sin(this.time * 3.4);
      this.ringMat.opacity = lerp(0.35, 0.6, b); this.fillMat.opacity = lerp(0.04, 0.1, b); this.beamMat.uniforms.k.value = lerp(0.12, 0.24, b);
    }
    const A = this.actors; if (A) {
      const d = Math.hypot(A.x - pl.x, A.z - pl.z), w = this.time; A.g.visible = d < 700; if (A.g.visible) A.update(dt, w);
      if (this.state !== 'toScene' && this.state !== 'loading' && d > 330) this._clear();
      else if (d < 160 && A.waver) { const f = A.waver, on = this.state === 'toScene'; f.arms[0].rotation.z = on ? 2.6 + Math.sin(w * 7) * 0.35 : 0; f.arms[1].rotation.z = on ? -2.5 - Math.sin(w * 7 + 1) * 0.35 : 0; f.rotation.y = Math.atan2(pl.x - A.x - f.position.x, pl.z - A.z - f.position.z); }
    }
    const inZone = this.zone.visible && Math.hypot(this.zone.position.x - pl.x, this.zone.position.z - pl.z) < this.R, slow = pl.speed < 1.2;
    if (j && ['toScene', 'loading', 'toHospital', 'unloading'].includes(this.state)) {
      j.t += dt;
      if (this.state === 'toScene' || this.state === 'toHospital') {
        // a megmaradt idővel arányosan fogy az állapot is: együtt érnek nullára
        const q = Math.max(0, j.left - dt) / Math.max(0.001, j.left); j.left -= dt; j.cond *= q;
        // ütközés nélküli, lendületes haladásért egyre több pont jár
        if (pl.speed > 8) { if ((j.run = (j.run || 0) + dt) > 20) { j.run = 0; j.streak = Math.min(3, (j.streak || 0) + 1); const n = Math.min(j.streak * 5, 60 - (j.flow || 0)); if (n > 0) { j.flow = (j.flow || 0) + n; this.hooks.event('bonus', { t: 'Lendületes, tiszta vezetés', n }); } } } else if (pl.speed < 2) j.run = Math.max(0, (j.run || 0) - dt * 0.5);
        if (j.left < 30 && !j.warned && j.lim > 60) { j.warned = true; this.hooks.event('hurry', j); }
        if (j.left <= 0) { this._die(); return; }
      } else if (this.state === 'loading') j.cond = Math.min(100, j.cond + 7 * dt); // a helyszínen stabilizálják
    }
    if (this.state === 'toScene' && inZone) this.prompt = { text: 'Sérült felvétele', ready: slow };
    if (this.state === 'toHospital' && inZone) this.prompt = { text: 'Beteg átadása', ready: slow };
    if (this.state === 'toBase' && inZone && slow) {
      this.state = 'base'; this.zone.visible = false; this.nav.clear(); this.score += 25; this._save(); this.hooks.event('base', { bonus: 25, rank: this.career.add(25) });
    }
    if (this.state === 'loading' || this.state === 'unloading') this._helpers(dt, pl);
  }

  _helpers(dt, pl) {
    const D = this.state === 'loading' ? 5.4 : 4.6; this.t += dt; const k = clamp(this.t / D, 0, 1), p = this.path;
    // betöltés: a mentősök kimennek a hordággyal, felveszik a sérültet, visszatérnek; átadás: csak ki
    const u = p.inn ? (k < 0.38 ? smoothstep(0, 0.38, k) : k < 0.55 ? 1 : 1 - smoothstep(0.55, 1, k)) : smoothstep(0, 1, k), has = p.inn ? k > 0.48 : true;
    const x = lerp(p.a[0], p.b[0], u), z = lerp(p.a[1], p.b[1], u), y = lerp(p.y0, p.y1, u), out = p.inn ? k < 0.5 : true, h = Math.atan2(p.b[0] - p.a[0], p.b[1] - p.a[1]) + (out ? 0 : Math.PI);
    this.helpers.position.set(x, y, z); this.helpers.rotation.y = h; this.blanket.visible = has; if (p.inn && this.actors) this.actors.victim.visible = !has;
    this.crew.forEach((c, i) => { c.position.set(0, 0, i ? 1.45 : -1.45); const w = Math.sin(this.t * 9) * 0.03; c.position.y = Math.abs(w); for (const a of c.arms) a.rotation.x = i ? 0.55 : -0.55; });
    this.progress = k;
    if (k < 1) return;
    this.helpers.visible = false; this.progress = 0;
    const j = this.job;
    if (p.inn) {
      const l = this.hosp, r = this.nav.plan(pl, { e: l.e, s: l.s }, pl.h); this.state = 'toHospital';
      this._leg('hospital', r || { len: j.total - j.from, time: (j.total - j.from) / 11 }); j.from = j.total;
      this.nav.setTarget({ e: l.e, s: l.s, x: l.zx, y: l.y, z: l.zz, kind: 'hospital', name: l.name }, pl); this._zone(l.zx, l.y, l.zz, 6.5, 'hospital');
      this.hooks.event('loaded', j);
    } else {
      const base = 100 * j.sev, time = j.bonus, cond = Math.round(j.cond), pen = j.crashes * 10 + (j.fine || 0), dist = j.from > 3000 ? Math.round((j.from - 3000) / 200) * 5 : 0, flow = j.flow || 0, sum = Math.max(20, base + time + cond + dist + flow - pen);
      this.score += sum; this.done++; this.eco.add(j.pay); const rank = this.career.delivered(sum, j.total, j.pay); this.last = { rank, extra: j.extra, pay: j.pay, km: j.total / 1000, balance: this.eco.money, base, time, cond, dist, flow, pen, sum, t: j.t, hospital: j.hospital, record: this.score > this.best }; this._save();
      this.state = 'done'; this.nav.clear(); this.job = null; this.hooks.event('delivered', this.last);
    }
  }
  _save() { if (this.score > this.best) { this.best = this.score; try { localStorage.setItem(this._key(), String(this.best)); } catch { /* nincs tárhely */ } } }
}
