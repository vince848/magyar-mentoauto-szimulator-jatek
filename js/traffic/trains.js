// Vonatok és a fénysorompós, félsorompós vasúti átjárók vezérlése.
import * as THREE from 'three';
import { localInstances, toOrigin } from '../world/origin.js';
import { M } from '../world/materials.js';
import { trainTypes } from '../vehicles/trainmodels.js';
import { gateLamps } from '../world/railmesh.js';
import { rgb } from '../world/geobuilder.js';
import { Tri } from '../vehicles/models.js';
import { clamp, makeOBB, obbOverlap } from '../core/utils.js';

const SETS = {
  hev: [{ v: 15.5, cars: ['hevCab', 'hevMid', 'hevMid', '-hevCab'] }, { v: 15.5, cars: ['hevCab', 'hevMid', '-hevCab'] }],
  mav: [{ v: 24, cars: ['flirtCab', 'flirtMid', 'flirtMid', '-flirtCab'] }, { v: 26, cars: ['loco', 'ic', 'ic', 'ic', 'ic'] }, { v: 19, cars: ['loco', 'cargoA', 'cargoB', 'cargoA', 'cargoA', 'cargoB', 'cargoA'] }, { v: 24, cars: ['flirtCab', 'flirtMid', '-flirtCab'] }],
};
const WARN = 13, OPEN = 1.42, NEAR = 720;

export class Trains {
  constructor(world, scene) {
    this.world = world; this.rail = world.rail; this.list = []; this.obbs = []; this.t = 0; this.scan = 0; this.onBell = this.onHorn = this.onHit = null; this.nearest = 1e9; this.nearSpeed = 0;
    this.types = trainTypes(); this.im = {};
    for (const k in this.types) { const im = localInstances(new THREE.InstancedMesh(this.types[k].geo, M.detail, 14)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.count = 0; scene.add(im); this.im[k] = im; }
    const g = []; for (const s of [1, -1]) { const p = new THREE.PlaneGeometry(1, 1); p.rotateY((s * Math.PI) / 2); p.translate(s * 1.455, 2.22, 0); g.push(p); }
    const pos = [], idx = []; g.forEach((q, i) => { pos.push(...q.attributes.position.array); idx.push(...Array.from(q.index.array, (v) => v + i * 4)); });
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx);
    this.winMat = new THREE.MeshBasicMaterial({ color: 0xffe0a8, transparent: true, opacity: 0, depthWrite: false }); this.win = localInstances(new THREE.InstancedMesh(wg, this.winMat, 40)); this.win.frustumCulled = false; this.win.count = 0; scene.add(this.win);
    for (const l of this.rail.lines) { l.cool = 3 + Math.random() * 6; l.trains = []; l.near = null; }
    this._gates(scene);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._p = new THREE.Vector3(); this._1 = new THREE.Vector3(1, 1, 1); this._s = new THREE.Vector3(1, 1, 1);
  }

  _gates(scene) {
    this.gates = []; for (const c of this.rail.level) { c.arm = 0; c.armShown = -1; c.t = 0; c.gates.forEach((g, i) => { g.c = c; g.i = i; gateLamps(g); this.gates.push(g); }); }
    // kar: 1 m hosszú egységgeometria, hosszra nyújtva; ellensúllyal
    const t = new Tri(), R = new THREE.Color(...rgb(0xd01f28)), W = new THREE.Color(...rgb(0xf6f6f4)), D = new THREE.Color(0x2a2c2e);
    for (let i = 0; i < 9; i++) t.box(i / 9, -0.055, -0.03, (i + 1) / 9, 0.055, 0.03, i % 2 ? W : R); t.box(-0.13, -0.12, -0.05, 0, 0.12, 0.05, D);
    this.arms = new THREE.InstancedMesh(t.geo(0), M.detail, this.gates.length); this.arms.frustumCulled = false; this.arms.castShadow = true; scene.add(this.arms);
    const o = new THREE.Object3D(), n = this.gates.length; this.lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.115, 12), new THREE.MeshBasicMaterial({ toneMapped: false }), n * 3); this.lamps.frustumCulled = false;
    this.C = { on: new THREE.Color(3.2, 0.1, 0.05), wh: new THREE.Color(1.7, 1.75, 1.8), off: new THREE.Color(0x2c0c0a), wo: new THREE.Color(0x2a2c2e) };
    this.gates.forEach((g, k) => { g.lamps.forEach((p, j) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, g.rot, 0); o.updateMatrix(); this.lamps.setMatrixAt(k * 3 + j, o.matrix); this.lamps.setColorAt(k * 3 + j, this.C.off); }); this._arm(k, g, OPEN, new THREE.Matrix4()); });
    scene.add(this.lamps);
  }
  _arm(k, g, ang, m) {
    const c = Math.cos(ang), s = Math.sin(ang), dx = g.tz, dz = -g.tx, L = g.arm;
    if (g.broken) m.set(dx * L * 0.8 + g.tx * L * 0.5, 0, g.tx, g.x + g.tx * 0.6, 0.02, 1, 0, g.y + 0.1, dz * L * 0.8 + g.tz * L * 0.5, 0, g.tz, g.z + g.tz * 0.6, 0, 0, 0, 1); // letörve, a földön
    else m.set(dx * c * L, -dx * s, g.tx, g.x + dx * 0.25, s * L, c, 0, g.y + 1.05, dz * c * L, -dz * s, g.tz, g.z + dz * 0.25, 0, 0, 0, 1);
    this.arms.setMatrixAt(k, m);
  }

  _spawn(l, target, eta, pl) {
    const set = SETS[l.kind][(Math.random() * SETS[l.kind].length) | 0], cars = set.cars.map((k) => ({ k: k.replace('-', ''), flip: k[0] === '-' })), len = cars.reduce((a, c) => a + this.types[c.k].len, 0);
    let dir = Math.random() < 0.5 ? 1 : -1, D = set.v * eta; const room = (d) => (d === 1 ? target : l.len - target), P = {};
    if (room(dir) < D && room(-dir) > room(dir)) dir = -dir;
    // ne a játékos szeme láttára jelenjen meg
    while (D < room(dir)) { this.rail.pose(l, target - dir * D, 0, P); if (Math.hypot(P.x - pl.x, P.z - pl.z) > 400) break; D += 40; }
    D = Math.min(D, room(dir));
    const t = { l, dir, s: target - dir * D, v: set.v, v0: set.v, cars, len, horn: 0, obbs: cars.map((c) => Object.assign(makeOBB(0, 0, this.types[c.k].len / 2, 1.45, 0, 1), { vx: 0, vz: 0, y: 0 })), pos: cars.map(() => ({ x: 0, y: 0, z: 0, h: 0, p: 0, on: false })) };
    if (l.trains.length) return; l.trains.push(t); this.list.push(t); l.cool = 9 + Math.random() * 15;
  }

  /** Közeli vonalak keresése és menetrend. */
  _plan(pl, route, ri) {
    for (const l of this.rail.lines) { let b = NEAR, s = -1; for (let i = 0; i <= l.n; i += 3) { const d = Math.hypot(l.X[i] - pl.x, l.Z[i] - pl.z); if (d < b) { b = d; s = i * l.ds; } } l.near = s < 0 ? null : { d: b, s }; }
    // az útvonalon előttünk lévő átjáró: gyakran éppen akkorra érkezik a vonat, amikor mi
    if (route) {
      const P = route.pts; let e0 = null;
      for (let i = Math.min(ri || 0, P.length - 1), d0 = P[i].d; i < P.length && P[i].d - d0 < 560; i++) {
        const st = route.steps[P[i].step], e = st && st.e; if (!e || !e.cross || e === e0) continue;
        for (const c of e.cross) { if (c.over || Math.hypot(c.x - P[i].x, c.z - P[i].z) > 9) continue; const d = P[i].d - d0, l = c.l; e0 = null; if (d > 130 && l.cool <= 0 && !l.trains.length && c.asked !== route) { c.asked = route; if (Math.random() < 0.72) this._spawn(l, c.rs, Math.max(WARN + 3, d / Math.max(13, pl.speed) + 4), pl); else l.cool = 12; } }
      }
    }
    for (const l of this.rail.lines) {
      if (!l.near || l.cool > 0 || l.trains.length) continue;
      let c = null, bd = 620; for (const x of l.cross) if (!x.over) { const d = Math.hypot(x.x - pl.x, x.z - pl.z); if (d < bd) { bd = d; c = x; } }
      this._spawn(l, c ? c.rs : l.near.s, 17 + Math.random() * 5, pl);
    }
  }

  update(dt, pl, route, ri) {
    this.t += dt; if ((this.scan -= dt) <= 0) { this.scan = 0.4; this._plan(pl, route, ri); }
    for (const l of this.rail.lines) if (!l.trains.length) l.cool -= dt;
    this.obbs.length = 0; this.nearest = 1e9; const A = {}, B = {};
    for (let n = this.list.length - 1; n >= 0; n--) {
      const t = this.list[n], l = t.l;
      // akadály a pályán: kürt és vészfék
      let stop = false; const nr = l.near && l.near.d < 40 ? this.rail.nearest(pl.x, pl.z, 8) : null;
      if (nr && nr.l === l && nr.d < 3.6) { const q = (nr.s - t.s) * t.dir; if (q > 0 && q < 230) { stop = pl.speed < 6 && q < 170; if ((t.horn -= dt) <= 0) { t.horn = 3.4; this.onHorn && this.onHorn(t.pos[0].x, t.pos[0].z); } } }
      t.v = clamp(t.v + (stop ? -2.3 : 0.7) * dt, stop ? 0 : 3, t.v0); t.s += t.v * t.dir * dt;
      let off = 0, far = true;
      t.cars.forEach((c, k) => {
        const L = this.types[c.k].len, mid = t.s - t.dir * (off + L / 2), a = mid + t.dir * L * 0.35, b = mid - t.dir * L * 0.35; off += L;
        const at = (s, q) => { this.rail.pose(l, s, 0, q); const ex = s < 0 ? s : s > l.len ? s - l.len : 0; q.x += q.tx * ex; q.z += q.tz * ex; }; at(a, A); at(b, B);
        const q = t.pos[k], h = Math.hypot(A.x - B.x, A.z - B.z) || 1; q.x = (A.x + B.x) / 2; q.y = (A.y + B.y) / 2 + 0.05; q.z = (A.z + B.z) / 2; q.h = Math.atan2(A.x - B.x, A.z - B.z); q.p = Math.atan2(A.y - B.y, h); q.on = mid > -20 && mid < l.len + 20;
        const d = Math.hypot(q.x - pl.x, q.z - pl.z); if (d < 760) far = false;
        if (q.on && d < 480) { const u = t.obbs[k]; u.x = q.x; u.z = q.z; u.y = q.y; u.ux = (A.x - B.x) / h; u.uz = (A.z - B.z) / h; u.vx = u.ux * t.v; u.vz = u.uz * t.v; this.obbs.push(u); if (d < this.nearest) { this.nearest = d; this.nearSpeed = t.v; } }
      });
      const tail = t.s - t.dir * t.len; if (far || tail < -25 && t.dir < 0 && t.s < -t.len || t.dir > 0 && tail > l.len + 20 || t.dir < 0 && tail < -20) { this.list.splice(n, 1); l.trains = l.trains.filter((x) => x !== t); }
    }
    this._cross(dt, pl);
  }

  _cross(dt, pl) {
    let bell = null, bd = 170, dirtyA = false, dirtyL = false; const ph = (this.t * 1.15) % 1 < 0.5 ? 1 : 0, wh = (this.t * 0.75) % 1 < 0.45, m = this._m; this.closed = null;
    this.gates.forEach((g, k) => {
      const c = g.c, d = Math.abs(c.x - pl.x) + Math.abs(c.z - pl.z);
      if (g.i === 0) {
        let on = false; for (const t of c.l.trains) { const q = (c.rs - t.s) * t.dir; if (q < t.v0 * WARN + 12 && q > -(t.len + 9)) { on = true; if (q > 40 && q < 190 && t.horned !== c) { t.horned = c; if (d < 420) this.onHorn && this.onHorn(t.pos[0].x, t.pos[0].z); } } }
        c.t = on ? c.t + dt : 0; c.arm = clamp(c.arm + (on ? (c.t > 2.4 ? dt / 2.8 : 0) : -dt / 2.4), 0, 1); c.state = on || c.arm > 0.25 ? 1 : 0;
        if (c.state && d < bd) { bd = d; bell = c; }
        if (c.state && c.t < 0.1 + dt && d > 900) c.arm = 1;
      }
      if (d > 520 && g.broken) { g.broken = false; c.armShown = -1; }
      if (g.shown !== c.arm || g.wasBroken !== g.broken) { g.shown = c.arm; g.wasBroken = g.broken; this._arm(k, g, OPEN * (1 - c.arm * c.arm * (3 - 2 * c.arm)), m); dirtyA = true; }
      const st = c.state ? 1 + ph : wh && d < 900 ? 3 : 0;
      if (st !== g.st) { g.st = st; dirtyL = true; this.lamps.setColorAt(k * 3, st === 1 ? this.C.on : this.C.off); this.lamps.setColorAt(k * 3 + 1, st === 2 ? this.C.on : this.C.off); this.lamps.setColorAt(k * 3 + 2, st === 3 ? this.C.wh : this.C.wo); }
    });
    if (dirtyA) this.arms.instanceMatrix.needsUpdate = true; if (dirtyL) this.lamps.instanceColor.needsUpdate = true;
    this.closed = bell; this.closedD = bd; if (bell && (this.bt = (this.bt || 0) - dt) <= 0) { this.bt = 0.52; this.onBell && this.onBell(bell.x, bell.z); }
  }

  collide(drive, onHit) {
    for (const o of this.obbs) if (Math.abs(o.x - drive.x) < 17 && Math.abs(o.z - drive.z) < 17 && Math.abs(o.y - drive.y) < 4) { const k = drive.hitVehicle(o, true); if (k && k.speed > 0.6) { onHit(k.speed); if (k.speed > 5 && this.t - (this.lastHit || -9) > 4) { this.lastHit = this.t; this.onHit && this.onHit('train'); } } }
    for (const g of this.gates) {
      if (g.broken || g.c.arm < 0.72 || Math.abs(g.x - drive.x) > 15 || Math.abs(g.z - drive.z) > 15 || !obbOverlap(drive.obb, g.obb)) continue;
      g.broken = true; drive.v *= 0.8; drive.rollV += (Math.random() - 0.5) * 0.4; this.onHit && this.onHit('barrier');
    }
  }

  draw(cam, view, night) {
    const n = {}; for (const k in this.im) { n[k] = 0; toOrigin(this.im[k]); } toOrigin(this.win); let w = 0;
    for (const t of this.list) t.cars.forEach((c, k) => {
      const q = t.pos[k]; if (!q.on || Math.hypot(q.x - cam.position.x, q.z - cam.position.z) > view || n[c.k] >= 14) return;
      this._e.set(c.flip ? q.p : -q.p, q.h + (c.flip ? Math.PI : 0), 0); this._q.setFromEuler(this._e); this._p.set(q.x, q.y, q.z); this._m.compose(this._p, this._q, this._1); this.im[c.k].setMatrixAt(n[c.k]++, this._m);
      if (!/loco|cargo/.test(c.k) && w < 40) { this._s.set(1, 0.95, this.types[c.k].len - (/Cab/.test(c.k) ? 5.6 : 2)); this._m.compose(this._p, this._q, this._s); this.win.setMatrixAt(w++, this._m); }
    });
    for (const k in this.im) { const im = this.im[k]; im.count = n[k]; im.visible = n[k] > 0; if (n[k]) im.instanceMatrix.needsUpdate = true; }
    this.win.count = w; this.win.visible = w > 0 && night > 0.05; this.winMat.opacity = 0.75 * night; if (w) this.win.instanceMatrix.needsUpdate = true;
  }
}
