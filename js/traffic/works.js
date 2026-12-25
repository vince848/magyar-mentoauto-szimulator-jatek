// Bójával leválasztott villamospálya: a piros lámpánál álló kocsisor csak lassan húzódik le, a sínre viszont nem lehet felhajtani.
import * as THREE from 'three';
import { K, Geo } from '../vehicles/cars.js';
import { makeOBB } from '../core/utils.js';
import { M, U } from '../world/materials.js';
import { S } from '../world/signals.js';

const LAT = 3.28, SPAN = 80, STEP = 1.7, MAX = 10, HOLD = 34;

/** Gumitalpas, fényvisszaverő csíkos terelőkúp. */
export function coneGeometry() {
  const g = new Geo(), O = K(0xf2500a, 0, 0.6), W = K(0xf4f5f3, 0, 0.35), B = K(0x1b1c1e, 0, 0.9), n = 12, R = (y) => 0.15 - 0.125 * ((y - 0.05) / 0.7);
  g.box(-0.2, 0, -0.2, 0.2, 0.05, 0.2, B); const y = [0.05, 0.24, 0.38, 0.48, 0.6, 0.75], k = [O, W, O, W, O];
  for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, P = (t, h) => [Math.cos(t) * R(h), h, Math.sin(t) * R(h)]; g.q(P(b, y[j]), P(a, y[j]), P(a, y[j + 1]), P(b, y[j + 1]), k[j]); }
  return g.build(0.6);
}
/** Piros-fehér műanyag terelőfal, 1,5 m. */
export function barrierGeometry(red) {
  const g = new Geo(), C = red ? K(0xc3211d, 0, 0.45) : K(0xeef0ee, 0, 0.45), H = 0.74, p = [[0.24, 0], [0.24, 0.16], [0.1, 0.32], [0.08, H]];
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) g.sq(s, [s * p[i][0], p[i][1], -H], [s * p[i][0], p[i][1], H], [s * p[i + 1][0], p[i + 1][1], H], [s * p[i + 1][0], p[i + 1][1], -H], C);
  g.q([-0.08, H, H], [0.08, H, H], [0.08, H, -H], [-0.08, H, -H], C);
  for (const d of [1, -1]) for (let i = 0; i < 3; i++) g.face(-Math.max(p[i][0], p[i + 1][0]), p[i][1], Math.max(p[i][0], p[i + 1][0]), p[i + 1][1], d * H, d, C);
  return g.build(0.4);
}
/** Terelőtábla lámpával a szakasz elején. */
export function boardGeometry() {
  const g = new Geo(), W = K(0xf2f3f1, 0, 0.4), R = K(0xc3211d, 0, 0.4), B = K(0x1b1c1e, 0, 0.9), Y = K(0xffb21e, 0, 0.3, 0, 6);
  g.box(-0.2, 0, -0.35, 0.2, 0.1, 0.35, B); g.box(-0.13, 0.1, -0.02, 0.13, 1.1, 0.02, W);
  for (const d of [1, -1]) for (let i = 0; i < 4; i++) { const y = 0.12 + i * 0.25, a = [-0.13, y, d * 0.024], b = [0.13, y + 0.1, d * 0.024], c = [0.13, y + 0.2, d * 0.024], e = [-0.13, y + 0.1, d * 0.024]; if (d > 0) g.q(a, b, c, e, R); else g.q(e, c, b, a, R); }
  g.tube(0, 1.22, -0.05, 0.05, 0.1, Y, 12); return g.build(0.4);
}

/** Villogó lámpás kellékek közös anyaga. */
export function worksMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  mat.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; varying float vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = aM.w;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying float vL;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vL > .5) totalEmissiveRadiance += vec3(1., .55, .05) * (.25 + 2.6 * step(.5, fract(uTime * .9)));'); };
  return mat;
}

export class Works {
  constructor(world, scene, graph) {
    this.world = world; this.graph = graph; this.list = []; this.group = new THREE.Group(); scene.add(this.group);
    const mat = (this.mat = worksMaterial());
    const cand = [];
    for (const e of world.net.edges) if (e.cls === 'tram' && !e.bridge && e.len > (world.lazy ? 150 : 118) && !(world.lazy && (e.decked || e.tunnel))) for (const dir of [1, -1]) { const n = dir === 1 ? e.b : e.a; if (n.signal && !(e.keep || []).some(([a, b]) => { const s0 = dir === 1 ? e.len - SPAN - 14 : 0, s1 = dir === 1 ? e.len : SPAN + 14; return b > s0 && a < s1; })) cand.push({ e, dir, n }); }
    // jól elosztva: mindig a már kiválasztottaktól legtávolabbi jön
    let best = cand.sort((a, b) => Math.hypot(a.n.x - 420, a.n.z) - Math.hypot(b.n.x - 420, b.n.z))[0];
    while (best && this.list.length < MAX) { this._site(best); best = null; let bd = 330; for (const c of cand) { let d = 1e9; for (const w of this.list) d = Math.min(d, Math.hypot(c.n.x - w.n.x, c.n.z - w.n.z)); if (d > bd) { bd = d; best = c; } } }
  }
  _site({ e, dir, n }) {
    const G = this.graph, segs = e.spec.lanes.map((_, i) => G.lane(e, dir, i)), seg = segs[0], s1 = seg.len - 2.2, s0 = Math.max(1.5, s1 - SPAN), net = this.world.net, at = (s, lat, o = {}) => net.pose(e, dir, seg.t0 + s, lat, o);
    const mid = at((s0 + s1) / 2, LAT), end = at(s1, LAT), w = { id: 'boja' + this.list.length, e, dir, n, segs, s0, s1, x: mid.x, z: mid.z, ex: end.x, ez: end.z, obbs: [], hold: 0, t: 0, seen: 0, arm: seg.arm };
    for (const s of segs) s.work = w;
    const g = new THREE.Group(), C = [], A = [], B = [], T = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1); g.position.set(mid.x, 0, mid.z);
    const put = (L, s, lat, dh = 0) => { const p = at(s, lat); q.setFromAxisAngle(up, Math.atan2(p.tx, p.tz) + dh); L.push(m.compose(v.set(p.x - mid.x, p.y + 0.012, p.z - mid.z), q, one).clone()); };
    for (let i = 0; i < 4; i++) put(i % 2 ? A : B, s0 + 1.1 + i * 1.52, LAT); let s = s0 + 7.4, i = 0; for (; s < s1; s += STEP, i++) put(i % 9 === 8 ? T : C, s, LAT, i % 9 === 8 ? 0 : (i * 2.4) % 6.28); put(T, s0 + 0.1, LAT);
    for (const [L, geo] of [[C, (this.g0 ||= coneGeometry())], [A, (this.g1 ||= barrierGeometry(true))], [B, (this.g2 ||= barrierGeometry(false))], [T, (this.g3 ||= boardGeometry())]]) { const im = new THREE.InstancedMesh(geo, this.mat, L.length); L.forEach((x, k) => im.setMatrixAt(k, x)); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); }
    // folytonos ütközőfal, hogy két kúp között se lehessen átbújni
    for (let a = s0; a < s1 - 0.5; a += 6) { const b = Math.min(s1, a + 6), p = at(a, LAT), r = at(b, LAT), l = Math.hypot(r.x - p.x, r.z - p.z) || 1, o = makeOBB((p.x + r.x) / 2, (p.z + r.z) / 2, l / 2 + 0.05, 0.13, (r.x - p.x) / l, (r.z - p.z) / l); o.vx = o.vz = 0; o.y = p.y; o.cone = true; w.obbs.push(o); this.world.solids.insert(o, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r); }
    w.group = g; this.group.add(g); this.list.push(w); e.works = true;
  }

  update(dt, pl, tr, trams) {
    this.now = null; const sig = this.world.signals;
    for (const w of this.list) {
      const d = Math.hypot(w.x - pl.x, w.z - pl.z); w.d = d; w.group.visible = d < 620;
      if (d > 700) { w.ready = false; w.done = 0; continue; }
      const nr = pl.near, on = !!nr && nr.e === w.e, s = on ? (w.dir === 1 ? nr.s : w.e.len - nr.s) - w.segs[0].t0 : -1, R = tr.route, i = tr.routeI || 0;
      let ahead = 1e9; if (R && R.steps) { const p0 = R.pts[Math.min(R.pts.length - 1, i)], st0 = p0 ? p0.step : 0; for (let k = st0; k < Math.min(R.steps.length, st0 + 6); k++) if (R.steps[k].e === w.e && R.steps[k].dir === w.dir) { ahead = d; break; } }
      const mine = on && pl.edgeDir === w.dir; w.near = mine || ahead < 520;
      // sor és villamos előkészítése, amíg nem látszik
      if (w.near && !w.ready && d < 520) { w.ready = true; w.t = 0; if (trams) trams.bring(w.e, w.dir, w.n, pl); }
      if (w.done > 0) w.done -= dt;
      const rest = w.segs[0].len - s, st = sig.state(w.n, w.arm);
      if (mine && s > -6 && rest > 13 && rest < 190 && !(w.done > 0)) { // közeledünk: a lámpa a mi irányunkban piros marad
        w.t += dt; if (st === S.RED && w.t < HOLD + 14) { w.n.signal.lag = (w.n.signal.lag || 0) + dt; w.holding = true; } else w.holding = false; if (pl.alarm) this.now = w;
      } else { if (w.holding || (mine && rest <= 13)) w.done = 25; w.holding = false; if (!mine) w.t = 0; }
    }
  }
}
