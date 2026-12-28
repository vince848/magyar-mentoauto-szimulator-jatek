// Járókelők a járdákon: néhány alap testalkat, egyedi ruhaszínek, az árnyalóban mozgatott végtagok.
import { walkOn } from '../config.js';
import * as THREE from 'three';
import { Body, human } from '../game/people.js';
import { localInstances, toOrigin } from './origin.js';
import { patch } from './materials.js';
import { clamp, damp, wrapAngle, circleOBB } from '../core/utils.js';

const TOPC = 0xff00ff, PANTC = 0x00ffff, D = THREE.DynamicDrawUsage, CAP = 40, NEAR = 26, FAR = 135;
const WHO = [
  { hair: 0x2c2018, skin: 0xd2a07c, shoe: 0x2a2a2d, long: true }, { hair: 0x5a3b22, skin: 0xdcaa88, shoe: 0xd8d6d0 }, { hair: 0xa9a59e, skin: 0xcf9f80, old: true, long: true, fat: 0.8, shoe: 0x3a2d22 },
  { female: true, hair: 0x4a2c1a, skin: 0xe0b090, long: true, shoe: 0x201c1c }, { female: true, hair: 0xb58a4e, skin: 0xe3b698, bun: true, shoe: 0xe5e2dc }, { female: true, hair: 0x1d1613, skin: 0xb98560, pose: 'telefon', long: true, shoe: 0x5a3a2a },
];
const TOPS = [0x23303f, 0x3c4148, 0x6b6f74, 0x8b3a35, 0x51603f, 0xb9ab8e, 0xd9d7d1, 0x1c1d20, 0x2f4f73, 0x7b5a3e, 0x9aa4ac, 0x5d3a4c, 0xc2a24a, 0x39555a], PANTS = [0x25304a, 0x1e1f23, 0x3d4756, 0x54483a, 0x6d6659, 0x2c3a57, 0x8a8577, 0x33363a];
const col = (a) => a.map((h) => new THREE.Color(h)), TC = col(TOPS), PC = col(PANTS);

/** Járás: comb a csípő, lábszár a térd, kar a váll körül. iW: [lépésfázis, kilengés, karlengés, –] */
const WALK = /* glsl */ `
  { float sd = position.x>0. ? 1. : -1., ph = iW.x+(sd>0. ? 0. : 3.14159), am = iW.y; vec3 q = transformed;
    float lg = 1.-smoothstep(.84,.98,q.y);
    if (q.y<.56) { float k = am*1.05*max(0.,cos(ph)), w = 1.-smoothstep(.44,.56,q.y); k *= w; vec2 r = vec2(q.y-.5,q.z); float c = cos(k), s = sin(k); q.y = .5+r.x*c-r.y*s; q.z = r.x*s+r.y*c; }
    if (lg>0.) { float a = -am*.52*sin(ph)*lg; vec2 r = vec2(q.y-.95,q.z); float c = cos(a), s = sin(a); q.y = .95+r.x*c-r.y*s; q.z = r.x*s+r.y*c; }
    float ar = smoothstep(.185,.225,abs(position.x))*smoothstep(.7,.76,position.y)*(1.-smoothstep(1.4,1.47,position.y))*iW.z;
    if (ar>0.) { float a = am*.5*sin(ph)*ar; if (q.y<1.13) { float k = -.28*am*ar; vec2 r = vec2(q.y-1.13,q.z+.03); q.y = 1.13+r.x*cos(k)-r.y*sin(k); q.z = -.03+r.x*sin(k)+r.y*cos(k); } vec2 r = vec2(q.y-1.4,q.z); float c = cos(a), s = sin(a); q.y = 1.4+r.x*c-r.y*s; q.z = r.x*s+r.y*c; }
    q.y -= .022*am*(1.-cos(ph*2.)); transformed = q; }`;

function geometry(o, q) {
  Body.q = q; const g = human({ ...o, top: TOPC, pants: PANTC }).children[0].geometry; Body.q = 1;
  const c = g.attributes.color, k = new Float32Array(c.count * 2); // melyik csúcs felső, melyik nadrág
  for (let i = 0; i < c.count; i++) { const r = c.getX(i), a = c.getY(i), b = c.getZ(i); if (a === 0 && r > 0 && r === b) { k[i * 2] = 1; c.setXYZ(i, r, r, r); } else if (r === 0 && a > 0 && a === b) { k[i * 2 + 1] = 1; c.setXYZ(i, a, a, a); } }
  g.setAttribute('aK', new THREE.BufferAttribute(k, 2)); return g;
}

export class Walkers {
  constructor(world, scene) {
    this.world = world; this.list = []; this.want = 0; this.max = 30; this.t = 0; this.busy = 1;
    const attrs = 'attribute vec4 iW; attribute vec3 iTop, iPant; attribute vec2 aK;\n';
    this.mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }), 'jaro', { vPars: attrs + 'varying vec3 vPc;\n', vBegin: WALK + '\n vPc = aK.x>.5 ? iTop*color.r : aK.y>.5 ? iPant*color.r : color.rgb;', fPars: 'varying vec3 vPc;\n', color: 'diffuseColor.rgb = vPc*mix(1.,.8,uWet);', emissive: 'totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.8,.56)*uNight*mix(.06,.24,uCity);' });
    const dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dep.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WALK); }; dep.customProgramCacheKey = () => 'jaroarny';
    this.mesh = WHO.map((o) => [0.8, 0.45].map((q, l) => {
      const g = geometry(o, q), m = localInstances(new THREE.InstancedMesh(g, this.mat, CAP)); for (const [n, s] of [['iW', 4], ['iTop', 3], ['iPant', 3]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * s), s).setUsage(D); g.setAttribute(n, a); m[n] = a; }
      m.instanceMatrix.setUsage(D); m.customDepthMaterial = dep; m.frustumCulled = false; m.count = 0; m.visible = false; m.castShadow = l === 0; m.receiveShadow = true; scene.add(m); return m;
    }));
    this.o = new THREE.Object3D(); this.p = {};
  }
  /** Hányan legyenek kint; k: 0..1 napszak és időjárás szerint. */
  set(max) { this.max = max; }
  _lat(w) { const W = walkOn(w.e.spec, w.side); return w.e.spec.half + (W > 3.8 ? 2.45 : W > 3 ? 2.62 : 2.42) + (w.dir > 0 ? 0.62 : 0) * (W > 3 ? 1 : 0.35) + w.dl; }
  _spawn(px, pz, near) {
    const { net } = this.world;
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * 6.283, d = near ? 8 + Math.random() * 110 : 92 + Math.random() * 34, x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d, t = this.world.tileAt(x, z); if (!t || t.state !== 2 || !this.world.isCity(x, z)) continue;
      const q = net.nearest(x, z, 26, null, (e) => e.spec.walk > 2 && !e.tunnel); if (!q || q.flag || q.s < q.e.ta + 4 || q.s > q.e.len - q.e.tb - 4) continue;
      const out = this.world.geo.kindAt ? this.world.geo.kindAt(q.x ?? x, q.z ?? z) : 2; if (out > 2 && Math.random() < 0.6) continue; // kertvárosban kevesebben járnak
      const v = Math.floor(Math.random() * WHO.length), W = WHO[v], w = { v, e: q.e, s: q.s, side: q.e.spec.wl > 2 && Math.random() < 0.5 ? -1 : 1, dir: Math.random() < 0.5 ? 1 : -1, dl: (Math.random() - 0.5) * 0.12, sp: W.old ? 0.8 + Math.random() * 0.2 : 1.1 + Math.random() * 0.45, stand: Math.random() < (W.pose ? 0.45 : 0.1) ? 4 + Math.random() * 14 : 0, ph: Math.random() * 6.28, am: 0, top: TC[Math.floor(Math.random() * TC.length)], pant: PC[Math.floor(Math.random() * PC.length)], k: (W.female ? 0.94 : 1) * (0.95 + Math.random() * 0.09), hd: 0, off: 0, x: 0, y: 0, z: 0 };
      this._at(w); if (near ? false : Math.hypot(w.x - px, w.z - pz) < 85) continue; if (this._hit(w) || net.onRoad(w.x, w.z, w.y, 0.25) || this.list.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < 2.6)) continue; w.hd = this._head(w); this.list.push(w); return true;
    }
    return false;
  }
  _hit(w) { const hit = (o) => (!o.off && circleOBB(w.x, w.z, 0.22, o) ? true : undefined), f = (g) => g.query(w.x - 0.3, w.z - 0.3, w.x + 0.3, w.z + 0.3, hit); return f(this.world.solids) || f(this.world.treeSolids) || f(this.world.barriers); }
  _at(w) { const p = this.world.net.pose(w.e, 1, w.s, w.side * (this._lat(w) + w.off), this.p); w.x = p.x; w.z = p.z; w.y = p.y + (this.world.inGap(w.e, w.s, w.side) ? 0.02 : 0.165); w.tx = p.tx; w.tz = p.tz; }
  _head(w) { return Math.atan2(w.tx * w.dir, w.tz * w.dir); }
  /** scene: a sérült helye, ahol senki sem sétál át; a járókelők megállnak nézni, vagy visszafordulnak. */
  update(dt, pl, night, rain, scene = null) {
    this.busy = clamp((1 - night * 0.72) * (1 - rain * 0.55), 0.1, 1); const want = Math.round(this.max * this.busy), L = this.list;
    if (Math.hypot(pl.x - (this.lx ?? 1e9), pl.z - (this.lz ?? 0)) > 120) { this.primed = false; L.length = 0; } this.lx = pl.x; this.lz = pl.z;
    if (!this.primed && want) { this.primed = true; for (let i = 0; i < want * 2 && L.length < want; i++) this._spawn(pl.x, pl.z, true); }
    if ((this.t -= dt) <= 0) { this.t = 0.12; if (L.length < want) this._spawn(pl.x, pl.z, false); }
    const sh = Math.sin(pl.h), ch = Math.cos(pl.h), v = Math.abs(pl.v);
    for (let i = L.length - 1; i >= 0; i--) {
      const w = L[i], dx = w.x - pl.x, dz = w.z - pl.z, d = Math.hypot(dx, dz); if (d > FAR) { L.splice(i, 1); continue; }
      const fw = dx * sh + dz * ch, lt = dx * ch - dz * sh, danger = d < 26 && fw > -3.6 && fw < 4 + v * 1.1 && Math.abs(lt) < 1.9 && v > 1.5; let sp = w.stand > 0 ? 0 : w.sp;
      let watch = false; if (scene) { // bámészkodók a helyszín szélén
        const gx = scene.x - w.x, gz = scene.z - w.z, g = Math.hypot(gx, gz); if (g < 6.5 && d > 45) { L.splice(i, 1); continue; }
        if (g < 9) { if (gx * w.tx * w.dir + gz * w.tz * w.dir > 0) { if (!w.seen) { w.seen = true; if (Math.random() < 0.55) w.stand = 10 + Math.random() * 25; } if (w.stand <= 0) w.dir = -w.dir; } watch = w.stand > 0; } else if (g > 20) w.seen = false;
      }
      if (w.stand > 0) w.stand -= dt; if (danger) { w.flee = 0.9; w.fd = lt > 0 === w.tx * ch - w.tz * sh > 0 ? 1 : -1; }
      if (w.flee > 0) { w.flee -= dt; sp = 2.6; w.off = damp(w.off, 0.45, 5, dt); if (w.fd) w.dir = w.dir; } else {
        // senki sem megy át a másikon: a lassabb mögött felzárkózva jön, a szembejövőt kikerüli
        let to = 0; for (const o of L) { if (o === w || o.e !== w.e || o.side !== w.side) continue; const g = (o.s - w.s) * w.dir; if (g < -0.6 || g > 2.4) continue; const la = this._lat(o) + o.off - this._lat(w) - w.off; if (Math.abs(la) > 0.62) continue; if (o.dir === w.dir && o.stand <= 0) { if (g > 0 && g < 1.5) sp = Math.min(sp, o.sp * (g < 0.9 ? 0.55 : 0.95)); } else if (sp > 0) to = la > 0 || (la === 0 && w.dir < 0) ? -0.5 : 0.4; }
        w.off = damp(w.off, to, to ? 4 : 1.2, dt);
      }
      w.s += w.dir * sp * dt; const lo = w.e.ta + 1.5, hi = w.e.len - w.e.tb - 1.5; if (w.s < lo) { w.s = lo; w.dir = 1; } if (w.s > hi) { w.s = hi; w.dir = -1; }
      this._at(w); if (sp > 0 && this.world.net.onRoad(w.x, w.z, w.y, 0.2)) { w.s -= w.dir * sp * dt; if (w.flee > 0) w.stand = 0.3; else w.dir = -w.dir; this._at(w); } const k = d < 7 ? circleOBB(w.x, w.z, 0.4, pl.obb) : null; if (k) { w.x += k.nx * k.depth; w.z += k.nz * k.depth; }
      let hd = this._head(w); if (watch) hd = Math.atan2(scene.x - w.x, scene.z - w.z); else if (w.stand > 0) hd += w.side * -1.2; w.hd += clamp(wrapAngle(hd - w.hd), -4.2 * dt, 4.2 * dt); w.am = damp(w.am, sp > 0 ? 0.62 + sp * 0.24 : 0, 6, dt); w.ph = (w.ph + (sp * dt * 6.283) / (1.16 + sp * 0.2)) % 6.2832;
    }
  }
  draw(cam, all) {
    const cx = cam.position.x, cz = cam.position.z, e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], o = this.o; for (const M of this.mesh) for (const m of M) { m.count = 0; toOrigin(m); }
    for (const w of this.list) {
      const dx = w.x - cx, dz = w.z - cz, d = Math.hypot(dx, dz); if (!all && dx * fx + dz * fz < -8) continue; w.l = d < (w.l === 0 ? NEAR + 3 : NEAR) ? 0 : 1; const m = this.mesh[w.v][w.l]; if (m.count >= CAP) continue; const i = m.count++;
      o.position.set(w.x, w.y, w.z); o.rotation.set(0, w.hd, 0); o.scale.setScalar(w.k); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.iW.setXYZW(i, w.ph, w.am, WHO[w.v].pose ? 0 : 1, 0); m.iTop.setXYZ(i, w.top.r, w.top.g, w.top.b); m.iPant.setXYZ(i, w.pant.r, w.pant.g, w.pant.b);
    }
    for (const M of this.mesh) for (const m of M) { m.visible = m.count > 0; if (m.visible) for (const a of [m.instanceMatrix, m.iW, m.iTop, m.iPant]) a.needsUpdate = true; }
  }
}
