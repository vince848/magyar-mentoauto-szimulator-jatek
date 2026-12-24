// Sárga villamosok: kötött pálya, lámpák, végállomási irányváltás.
import * as THREE from 'three';
import { localInstances, toOrigin } from '../world/origin.js';
import { bezier, bezS } from './paths.js';
import { tramSegment } from '../vehicles/models.js';
import { M } from '../world/materials.js';
import { S } from '../world/signals.js';
import { clamp, makeOBB, smoothstep } from '../core/utils.js';

const PITCH = 9.3, SEG = 4, LEN = PITCH * SEG, OFF = 1.75, STEP = 3;

export class Trams {
  constructor(world, scene) {
    this.world = world; this.net = world.net; this.list = []; this.paths = [];
    this.onBell = null;
    for (const l of world.tramLines) {
      const there = this._path(l.edges), back = this._path(l.edges.slice().reverse().map(({ e, dir }) => ({ e, dir: -dir })));
      there.other = back; back.other = there; there.no = back.no = l.no; this.paths.push(there);
      for (let i = 0; i < l.count; i++) {
        const p = i % 2 ? back : there;
        this.list.push({ path: p, d: LEN + ((i + 0.35) / l.count) * (p.len - LEN), v: 8, hold: 0, bell: 0, obbs: Array.from({ length: SEG }, () => Object.assign(makeOBB(0, 0, 4.6, 1.25, 0, 1), { vx: 0, vz: 0, y: 0 })), pos: Array.from({ length: SEG }, () => ({ x: 0, y: 0, z: 0, h: 0, p: 0 })), near: false });
      }
    }
    const n = this.list.length, mk = (g, c) => { const im = localInstances(new THREE.InstancedMesh(g, M.detail, c)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; scene.add(im); return im; };
    this.nose = mk(tramSegment(0), n * 2); this.mid = mk(tramSegment(1), n * (SEG - 2));
    // éjszakai ablakfény
    const w = []; for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const g = new THREE.PlaneGeometry(1.7, 1.2); g.rotateY((s * Math.PI) / 2); g.translate(s * 1.225, 1.9, -3.1 + i * 1.95); w.push(g); }
    const pos = [], idx = []; let b = 0; for (const g of w) { pos.push(...g.attributes.position.array); idx.push(...Array.from(g.index.array, (v) => v + b)); b += g.attributes.position.count; }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx);
    this.winMat = new THREE.MeshBasicMaterial({ color: 0xffe0a8, transparent: true, opacity: 0, depthWrite: false });
    this.win = localInstances(new THREE.InstancedMesh(wg, this.winMat, n * SEG)); this.win.frustumCulled = false; scene.add(this.win);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._p = new THREE.Vector3(); this._1 = new THREE.Vector3(1, 1, 1);
    this.obbs = [];
  }

  _path(edges) {
    const net = this.net, P = [], gates = []; let d = 0, last = null;
    const put = (p) => { if (last) { const q = Math.hypot(p.x - last.x, p.z - last.z); if (q < 0.4) return; d += q; } last = { x: p.x, y: p.y, z: p.z, d }; P.push(last); };
    edges.forEach(({ e, dir }, i) => {
      const t0 = dir === 1 ? e.ta : e.tb, t1 = dir === 1 ? e.tb : e.ta, a = t0, b = e.len - t1;
      if (i) { // csomóponti ív, a kirajzolt sínnel azonos alakban
        const pe = edges[i - 1], pa = net.pose(pe.e, pe.dir, pe.e.len - (pe.dir === 1 ? pe.e.tb : pe.e.ta), OFF), pb = net.pose(e, dir, a, OFF), c = bezier(pa, pb, 0.36), o = {};
        for (let s = STEP; s < c.len; s += STEP) put({ ...bezS(c, s, o) });
      }
      const end = i === edges.length - 1 ? b - 6 : b, start = i === 0 ? a + 6 : a;
      for (let s = start; s < end; s += STEP) put(net.pose(e, dir, s, i === edges.length - 1 ? OFF - 2 * OFF * smoothstep(end - 42, end - 14, s) : OFF));
      put(net.pose(e, dir, end, i === edges.length - 1 ? -OFF : OFF));
      const node = dir === 1 ? e.b : e.a;
      if (i < edges.length - 1 && node.signal) gates.push({ d, node, arm: node.arms.find((q) => q.e === e && q.dir === -dir) });
      // megálló minden harmadik élen
      if (i % 2 === 1 && e.len > 130) gates.push({ d: d - (end - start) * 0.42, stop: true });
    });
    gates.sort((a, b) => a.d - b.d);
    return { pts: P, len: d, gates };
  }
  _at(p, d, o) {
    const P = p.pts; d = clamp(d, 0, p.len - 0.01);
    let i = clamp(Math.floor((d / p.len) * (P.length - 1)), 0, P.length - 2);
    while (i > 0 && P[i].d > d) i--;
    while (i < P.length - 2 && P[i + 1].d < d) i++;
    const a = P[i], b = P[i + 1], t = (d - a.d) / (b.d - a.d);
    o.x = a.x + (b.x - a.x) * t; o.y = a.y + (b.y - a.y) * t; o.z = a.z + (b.z - a.z) * t; return o;
  }

  /** Egy távoli villamost a megadott élre, a csomópont lámpája elé állít (amikor a játékos még nem látja). */
  bring(e, dir, node, pl) {
    for (const p of this.paths.flatMap((q) => [q, q.other])) {
      const g = p.gates.find((q) => !q.stop && q.node === node && q.arm && q.arm.e === e && (dir === 1 ? e.b : e.a) === node); if (!g || g.d < LEN + 4) continue;
      const a = this._at(p, g.d - 20, {}); if (Math.hypot(a.x - pl.x, a.z - pl.z) < 230) return false;
      if (this.list.some((t) => t.path === p && Math.abs(t.d - g.d) < 60)) return true;
      const t = this.list.filter((q) => Math.hypot(q.pos[0].x - pl.x, q.pos[0].z - pl.z) > 520 && q.path !== p).sort((x, y) => Math.hypot(y.pos[0].x - pl.x, y.pos[0].z - pl.z) - Math.hypot(x.pos[0].x - pl.x, x.pos[0].z - pl.z))[0]; if (!t) return false;
      t.path = p; t.d = g.d - 2; t.v = 0; t.hold = 0; t.flip = false; t.served = null; return true;
    }
    return false;
  }

  update(dt, pl, cars) {
    this.obbs.length = 0;
    const A = {}, B = {};
    for (const t of this.list) {
      const p = t.path;
      let gap = p.len - t.d, why = 'end';
      for (const g of p.gates) {
        const q = g.d - t.d; if (q < -1 || q > 60) continue;
        if (g.stop) { if (t.served !== g && q < gap) { gap = q; why = 'stop'; t.gate = g; } }
        else { const s = this.world.signals.state(g.node, g.arm); if ((s === S.RED || s === S.RED_YELLOW || (s === S.YELLOW && q > 12)) && q - 1 < gap) { gap = q - 1; why = 'red'; } }
      }
      // akadály a pályán (csak a játékos közelében érdemes nézni)
      t.near = Math.hypot(t.pos[0].x - pl.x, t.pos[0].z - pl.z) < 420;
      if (t.near) for (let d = 1; d < 34 && d < gap; d += 3) {
        this._at(p, t.d + d, A);
        const hit = (o) => { const dx = A.x - o.x, dz = A.z - o.z, u = dx * o.ux + dz * o.uz, w = -dx * o.uz + dz * o.ux; return Math.abs(u) < o.hl + 0.8 && Math.abs(w) < o.hw + 1.0; };
        if (hit(pl.obb)) { gap = Math.max(0, d - 2.5); why = 'player'; break; }
        if (cars.some((c) => Math.abs(c.x - A.x) < 9 && Math.abs(c.z - A.z) < 9 && hit(c.obb))) { gap = Math.max(0, d - 2.5); why = 'car'; break; }
      }
      if ((why === 'player' || why === 'car') && gap < 24) { t.bell -= dt; if (t.bell <= 0) { t.bell = why === 'player' ? 2.4 : 6; if (this.onBell) this.onBell(t.pos[0].x, t.pos[0].z); } }
      if (t.hold > 0) { t.hold -= dt; t.v = 0; if (t.hold <= 0 && t.flip) { t.flip = false; t.path = p.other; t.d = LEN; t.served = null; } }
      else {
        const vmax = Math.min(12, Math.sqrt(Math.max(0, 2 * 1.9 * (gap - 0.3))));
        t.v += clamp(vmax - t.v, -4.2 * dt, 1.1 * dt); t.v = Math.max(0, t.v); t.d += t.v * dt;
        if (gap < 0.9 && why === 'stop') { t.hold = 5; t.served = t.gate; }
        if (gap < 0.9 && why === 'end') { t.hold = 6; t.flip = true; }
      }
      for (let k = 0; k < SEG; k++) {
        this._at(t.path, t.d - k * PITCH - 0.6, A); this._at(t.path, t.d - (k + 1) * PITCH + 0.6, B);
        const q = t.pos[k], l = Math.hypot(A.x - B.x, A.z - B.z) || 1;
        q.x = (A.x + B.x) / 2; q.y = (A.y + B.y) / 2; q.z = (A.z + B.z) / 2; q.h = Math.atan2(A.x - B.x, A.z - B.z); q.p = Math.atan2(A.y - B.y, l);
        if (t.near) { const o = t.obbs[k]; o.x = q.x; o.z = q.z; o.y = q.y; o.ux = (A.x - B.x) / l; o.uz = (A.z - B.z) / l; o.vx = o.ux * t.v; o.vz = o.uz * t.v; this.obbs.push(o); }
      }
    }
  }
  collide(drive, onHit) {
    for (const o of this.obbs) if (Math.abs(o.x - drive.x) < 12 && Math.abs(o.z - drive.z) < 12 && Math.abs(o.y - drive.y) < 3) { const k = drive.hitVehicle(o, true); if (k && k.speed > 0.6) onHit(k.speed); }
  }
  draw(cam, view, night) {
    let a = 0, b = 0, w = 0; toOrigin(this.nose, this.mid, this.win);
    for (const t of this.list) {
      if (Math.hypot(t.pos[0].x - cam.position.x, t.pos[0].z - cam.position.z) > view) continue;
      t.pos.forEach((q, k) => {
        const back = k === SEG - 1;
        this._e.set(back ? q.p : -q.p, q.h + (back ? Math.PI : 0), 0); this._q.setFromEuler(this._e); this._p.set(q.x, q.y + 0.03, q.z); this._m.compose(this._p, this._q, this._1);
        if (k === 0 || back) this.nose.setMatrixAt(a++, this._m); else this.mid.setMatrixAt(b++, this._m);
        if (k && !back) this.win.setMatrixAt(w++, this._m);
      });
    }
    this.nose.count = a; this.mid.count = b; this.win.count = w; this.win.visible = night > 0.05 && w > 0; this.winMat.opacity = 0.75 * night;
    for (const m of [this.nose, this.mid, this.win]) if (m.count) m.instanceMatrix.needsUpdate = true;
  }
}
