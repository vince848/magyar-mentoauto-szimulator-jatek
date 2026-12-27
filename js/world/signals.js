// Közlekedési lámpák: fázisterv, oszlopok geometriája és a lámpatestek színezése.
import * as THREE from 'three';
import { L } from './textures.js';
import { rgb } from './geobuilder.js';
import { armPose, stations } from './roadmesh.js';
import { circleOBB, hash2, wrapAngle } from '../core/utils.js';

const GREEN = 9, YELLOW = 2.6, CLEAR = 1.6, PH = GREEN + YELLOW + CLEAR;
export const S = { RED: 0, RED_YELLOW: 1, GREEN: 2, YELLOW: 3 };

export class Signals {
  constructor(net) {
    this.net = net;
    this.time = 0;
    if (net.spans) return void this._real();
    this.nodes = net.nodes.filter((n) => {
      if (n.arms.length < 3 || n.junction || n.arms.some((a) => a.e.cls === 'highway' || a.e.cls === 'country')) return false;
      return (n.town && n.town.center === n) || n.arms.filter((a) => a.e.cls === 'avenue' || a.e.cls === 'tram').length >= 2;
    });
    for (const n of this.nodes) {
      const m = n.arms.length, group = new Array(m).fill(-1);
      // szemközti karok párosítása közös fázisba
      let g = 0;
      const cand = [];
      for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) cand.push([Math.abs(Math.abs(wrapAngle(n.arms[i].ang - n.arms[j].ang)) - Math.PI), i, j]);
      cand.sort((a, b) => a[0] - b[0]);
      for (const [d, i, j] of cand) if (d < 0.75 && group[i] < 0 && group[j] < 0) { group[i] = group[j] = g++; }
      for (let i = 0; i < m; i++) if (group[i] < 0) group[i] = g++;
      n.signal = { group, phases: Math.max(2, g), off: hash2(n.id, 17) * 40 };
      n.arms.forEach((a, i) => (a.group = group[i]));
    }
  }
  /** Valódi lámpás kereszteződések: az osztott utak összetartozó csomópontjai közös programmal járnak. Lámpa csak a kereszteződésbe vezető karokon van; a belső darabokon szabad az út. */
  _real() {
    const net = this.net, G = new Map(), into = (a) => !(a.e.ow && a.dir === 1) && a.e.cls !== 'drive', off = (a) => !(a.e.ow && a.dir === -1) && a.e.cls !== 'drive', inner = (a) => a.e.a.hal && a.e.a.hal === a.e.b.hal && a.e.len < 47; this.nodes = [];
    for (const n of net.nodes) if (n.lit && !n.rnd && !n.arms.some((a) => a.e.ring)) { const k = n.hal ? 'h' + n.hal : n.id; if (!G.has(k)) G.set(k, []); G.get(k).push(n); }
    for (const [k, N] of G) {
      const use = N.filter((n) => { const I = n.arms.filter(into).length, O = n.arms.filter(off).length; return I > 1 && (O > 1 || I > 2) && n.arms.filter((a) => a.e.cls !== 'drive').length > 2; }), set = new Set(use), E = [];
      // egy kar akkor lámpás, ha kívülről érkezik (vagy olyan belső darabon, amely előtt még nem volt lámpa)
      for (const n of use) for (const a of n.arms) { a.group = -1; if (!into(a)) continue; const from = a.dir === 1 ? a.e.b : a.e.a; if (inner(a) && set.has(from)) continue; const end = net.pose(a.e, -a.dir, a.e.len - a.trim, 0), h = Math.atan2(end.tz, end.tx); E.push({ a, n, h: ((h % Math.PI) + Math.PI) % Math.PI, w: a.e.rank }); }
      if (!E.length) continue; E.sort((p, q) => q.w - p.w); const P = []; // irányok szerinti fázisok: a szembejövők együtt
      for (const q of E) { const d = (x) => { const v = Math.abs(x - q.h); return Math.min(v, Math.PI - v); }; let b = P.reduce((m, p, i) => (d(p) < (m < 0 ? 0.62 : d(P[m])) ? i : m), -1); if (b < 0 && P.length > 2) b = P.reduce((m, p, i) => (d(p) < d(P[m]) ? i : m), 0); if (b < 0) { P.push(q.h); b = P.length - 1; } q.a.group = b; }
      if (P.length < 2) { for (const q of E) q.a.group = -1; continue; } const all = N.length > 1 ? 3 : CLEAR, s = { phases: P.length, off: hash2(N[0].id, 17) * 40, T: GREEN + YELLOW + all, real: true };
      for (const n of use) { if (!n.arms.some((a) => a.group >= 0)) continue; n.signal = s; this.nodes.push(n); } void k;
    }
    for (const n of net.nodes) n.stopLine = (e, dir) => { const a = n.arms.find((q) => q.e === e && q.dir === -dir); if (!a || n.rnd) return false; return n.signal ? a.group >= 0 : !!a.stop; };
  }
  state(n, arm) {
    const s = n.signal;
    if (!s) return S.GREEN;
    if (arm.group < 0) return S.GREEN; const PHASE = s.T || PH, T = s.phases * PHASE, t = (((this.time + s.off - (s.lag || 0)) % T) + T) % T, k = Math.floor(t / PHASE), u = t - k * PHASE;
    if (k === arm.group) return u < GREEN ? S.GREEN : u < GREEN + YELLOW ? S.YELLOW : S.RED;
    if ((k + 1) % s.phases === arm.group && u > PHASE - 1.1) return S.RED_YELLOW;
    return S.RED;
  }

  /** A lámpák végleges helye, amikor a környék házai már megvannak: a házfalba eső oszlop az út mentén a legközelebbi szabad helyre kerül. */
  fit(n, solids) {
    const H = (n.heads = n.heads || this._heads(n)); if (n.fitted || !solids) return H; n.fitted = true;
    const wall = (x, z) => solids.query(x - 0.25, z - 0.25, x + 0.25, z + 0.25, (o) => (!o.off && circleOBB(x, z, 0.25, o) ? true : undefined));
    for (const h of H) {
      if (!h.pole || !wall(h.px, h.pz)) continue; const tx = -h.fx, tz = -h.fz, rx = -tz, rz = tx; let best = null;
      for (const a of [0, 1, -1, 2, -2, 3, -3, 4.5, -4.5, 6, -6, 8]) { for (const s of [0, -0.15, -0.3]) { const x = h.px + tx * a + rx * s, z = h.pz + tz * a + rz * s; if (wall(x, z) || (this.net.carriage && this.net.carriage(x, z, h.y, 0.02))) continue; best = [tx * a + rx * s, tz * a + rz * s]; break; } if (best) break; }
      const [dx, dz] = best || [-rx * 0.33, -rz * 0.33]; for (const q of H) if (q.i === h.i && q !== h) { q.px += dx; q.pz += dz; q.x += dx; q.z += dz; } h.px += dx; h.pz += dz; h.x += dx; h.z += dz; h.wall = !best; this.cx = NaN; // ha sehol nincs hely, a lámpa a falra kerül, oszlop nélkül
    }
    return H;
  }
  /** Oszlop és lámpaház a csempe statikus hálójába. */
  emit(gb, n, solids = null) {
    this.fit(n, solids);
    const grey = rgb(0x7e858a), black = rgb(0x23262a);
    for (const h of n.heads) {
      if (h.pole && !h.wall) gb.cyl(h.px, h.y - 0.5, h.pz, 0.09, 0.07, h.top, 6, L.PLAIN, grey);
      if (h.arm) gb.beam([h.px, h.top, h.pz], [h.x, h.top + 0.3, h.z], 0.06, grey);
      gb.box(h.x - h.fx * 0.14, h.hy - 0.55, h.z - h.fz * 0.14, 0.12, 0.2, h.hy + 0.55, h.fx, h.fz, L.PLAIN, black);
    }
  }
  /** A megállóvonal távolsága a kar torkolatától. */
  _line(a) { const e = a.e, q = stations(e).find((p) => p[1] === L.STOP && p[2] === -a.dir); return q ? Math.max(0.6, a.dir === 1 ? q[0] + 0.5 - e.ta : e.len - e.tb - q[0]) - 0.6 : 0.6; }
  _heads(n) {
    const out = [];
    n.arms.forEach((a, i) => {
      if ((a.e.ow && a.dir === 1) || a.group < 0) return; // egyirányú út innen indul: nincs szembejövő forgalom
      const p = armPose(this.net, a), sp = a.e.spec;
      // a csomópont felé haladó forgalom iránya: -d; jobbra: r
      const tx = -p.dx, tz = -p.dz, rx = -tz, rz = tx, back = a.e.sv === undefined ? 4.6 : this._line(a), y = n.y + 0.16;
      const q0 = back ? this.net.pose(a.e, a.dir, a.trim + back, 0) : p, px = q0.x + rx * (sp.half + 0.45), pz = q0.z + rz * (sp.half + 0.45);
      const wide = sp.half > 6; if (this.net.onRoad && this.net.onRoad(px, pz, n.y, 0.1)) return;
      out.push({ n, i, pole: true, px, pz, x: px - tx * 0.12, z: pz - tz * 0.12, y, top: y + (wide ? 5.7 : 3.4), hy: y + 2.75, fx: -tx, fz: -tz });
      if (wide) {
        const o = sp.lanes[0] - sp.half - 0.4;
        out.push({ n, i, arm: true, px, pz, x: px + rx * o, z: pz + rz * o, y, top: y + 5.7, hy: y + 5.5, fx: -tx, fz: -tz });
      }
    });
    return out;
  }

  /** Csak a közeli csomópontok lámpafejei vannak a videokártyán; a játékos haladtával frissülnek. */
  _near(px, pz) {
    this.cx = px; this.cz = pz; this.lamps = []; this.mesh.position.set(px, 0, pz); this.mesh.updateMatrixWorld(true);
    for (const n of this.nodes) { if (Math.abs(n.x - px) > 1100 || Math.abs(n.z - pz) > 1100) continue; n.heads = n.heads || this._heads(n); for (const h of n.heads) if (this.lamps.length < this.cap) this.lamps.push(h); }
    const o = new THREE.Object3D(); this.lamps.forEach((h, k) => { for (let j = 0; j < 3; j++) { o.position.set(h.x - px, h.hy + 0.34 - j * 0.34, h.z - pz); o.rotation.set(0, Math.atan2(h.fx, h.fz), 0); o.updateMatrix(); this.mesh.setMatrixAt(k * 3 + j, o.matrix); } h.state = -1; });
    this.mesh.count = this.lamps.length * 3; this.mesh.instanceMatrix.needsUpdate = true;
  }
  buildLamps(scene) {
    this.lamps = []; this.cap = 1600; if (this.net.spans) this.roam = true;
    if (!this.roam) for (const n of this.nodes) { n.heads = n.heads || this._heads(n); for (const h of n.heads) this.lamps.push(h); }
    const geo = new THREE.CircleGeometry(0.15, 10), mat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const im = (this.mesh = new THREE.InstancedMesh(geo, mat, (this.roam ? this.cap : this.lamps.length) * 3)), o = new THREE.Object3D();
    if (this.roam) { for (let i = 0; i < this.cap * 3; i++) im.setColorAt(i, new THREE.Color(0x111111)); im.count = 0; }
    this.lamps.forEach((h, k) => {
      for (let j = 0; j < 3; j++) {
        o.position.set(h.x + h.fx * 0.0, h.hy + 0.34 - j * 0.34, h.z + h.fz * 0.0);
        o.rotation.set(0, Math.atan2(h.fx, h.fz), 0); o.updateMatrix();
        im.setMatrixAt(k * 3 + j, o.matrix); im.setColorAt(k * 3 + j, new THREE.Color(0x111111));
      }
      h.state = -1;
    });
    im.frustumCulled = false;
    scene.add(im);
    this.C = { r: new THREE.Color(2.2, 0.12, 0.06), y: new THREE.Color(2.2, 1.1, 0.05), g: new THREE.Color(0.08, 1.9, 0.45), off: [new THREE.Color(0x2c0c0a), new THREE.Color(0x2b2008), new THREE.Color(0x08240f)] };
    this.acc = 1;
  }
  update(dt, px, pz) {
    this.time += dt; this.acc += dt;
    if (this.acc < 0.15) return;
    this.acc = 0; if (this.roam && !(Math.hypot(px - this.cx, pz - this.cz) < 200)) this._near(px, pz);
    let dirty = false;
    this.lamps.forEach((h, k) => {
      if (h.state >= 0 && Math.abs(h.x - px) + Math.abs(h.z - pz) > 900) return;
      const s = this.state(h.n, h.n.arms[h.i]);
      if (s === h.state) return;
      h.state = s; dirty = true;
      const C = this.C;
      this.mesh.setColorAt(k * 3, s === S.RED || s === S.RED_YELLOW ? C.r : C.off[0]);
      this.mesh.setColorAt(k * 3 + 1, s === S.YELLOW || s === S.RED_YELLOW ? C.y : C.off[1]);
      this.mesh.setColorAt(k * 3 + 2, s === S.GREEN ? C.g : C.off[2]);
    });
    if (dirty) this.mesh.instanceColor.needsUpdate = true;
  }
}
