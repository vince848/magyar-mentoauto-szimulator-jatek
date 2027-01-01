// Motoros rendőrök útzára: üldözéskor lezárják a mellékutcákat a menekülő útvonala mentén, és addig nem jön új forgalom.
import * as THREE from 'three';
import { motorbike } from '../game/kellek.js';
import { V, person } from '../game/people.js';
import { M, U } from '../world/materials.js';
import { flashAt } from './rendorauto.js';
import { makeOBB } from '../core/utils.js';

const MAX = 6;

/** Egy szolgálati motor a mellette álló, kezét feltartó rendőrrel. */
function unit() {
  const b = motorbike(0xe9ebeb), B = 0x0c63b4, D = 0x17191b; for (const s of [1, -1]) { b.box(V(s * 0.3, 0.72, -0.68), 0.2, 0.34, 0.46, 0xe9ebeb); b.box(V(s * 0.402, 0.72, -0.68), 0.006, 0.1, 0.44, B); b.box(V(s * 0.17, 0.88, 0.16), 0.02, 0.09, 0.34, B); } // oldaldobozok kék csíkkal
  b.box(V(0, 1.0, -0.86), 0.34, 0.26, 0.3, 0xe9ebeb); b.box(V(0, 1.0, -1.012), 0.3, 0.08, 0.006, B); b.tube([V(0, 1.12, -0.95), V(0, 1.42, -0.95)], [0.012, 0.012], D, { n: 6 }); b.ball(V(0, 1.45, -0.95), 0.045, 0.05, 0.045, 0x0d2a96);
  const g = new THREE.Group(), m = b.mesh(), cop = person({ top: 0xd9e021, pants: 0x18233c, helmet: 0xe9ebeb, hair: 0x2a1d15, vest: true }); m.rotation.z = 0.09; g.add(m); cop.position.set(1.05, 0, 0.5); cop.rotation.y = -Math.PI / 2; cop.arms[1].rotation.x = -2.75; g.add(cop); // a motor keresztben áll, a rendőr a lezárt utca felé néz
  const halo = [[0, 1.46, -0.95], [0, 0.95, 0.72]].map((p) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: 0x3f7dff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 })); s.scale.setScalar(1.7); s.position.set(...p); g.add(s); return s; });
  return { g, cop, halo, obb: null, used: false };
}

export class Closures {
  constructor(G) { this.G = G; this.on = false; this.pool = []; this.L = []; this.t = 0; }
  start() { this.on = true; this.t = 0; }
  stop() { this.on = false; }
  get obbs() { return this.L.map((q) => q.obb); }

  update(dt, pl, r) {
    const { traffic: T } = this.G, f = flashAt(U.uTime.value); if (this.on) this._empty(T, pl);
    for (let i = this.L.length - 1; i >= 0; i--) {
      const q = this.L[i], o = q.obb, d = Math.hypot(o.x - pl.x, o.z - pl.z), dr = r ? Math.hypot(o.x - r.d.x, o.z - r.d.z) : 1e9; q.halo.forEach((s, k) => (s.material.opacity = f[k] * 0.8)); q.cop.arms[1].rotation.z = Math.sin(U.uTime.value * 3 + i) * 0.12;
      if (d > 480 || (dr > 190 && d > 60 && !T._seen(o.x, o.z, pl, 300))) { this.G.scene.remove(q.g); q.used = false; this.L.splice(i, 1); }
    }
    if (this.on && r && (this.t -= dt) <= 0) { this.t = 0.4; this._close(T, pl, r); }
  }
  /** Új autó nem érkezik; ami nem látszik, azt elterelik, ami még ott van, az készségesen félrehúzódik. */
  _empty(T, pl) {
    T.spawnT = Math.max(T.spawnT, 0.5); T.jamT = Math.max(T.jamT, 3); for (const j of T.jams) j.t = -1; for (const w of T.works.list) w.f = Math.max(w.f || 0, 1);
    for (let i = T.cars.length - 1; i >= 0; i--) { const c = T.cars[i]; if (c.cmd || c.keep || c.towed) continue; c.mood = 'polite'; c.trick = null; c.stay = c.stay ? false : c.stay; if (Math.hypot(c.x - pl.x, c.z - pl.z) > 45 && !T._seen(c.x, c.z, pl, 240)) { T.bubbles.drop(c); T.cars.splice(i, 1); } }
  }
  /** A menekülő előtt következő csomópontok mellékágai; csak a játékos látóterén kívül jelennek meg. */
  _close(T, pl, r) {
    const P = r.P, S = r.steps; if (!P || !S || this.L.length >= MAX) return; const me = P[Math.min(r.i, P.length - 1)], { net } = this.G.world, p = {};
    for (let i = r.i + 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], d = b.d - me.d; if (d > 460) return; if (d < 70 || a.step === b.step || b.step === undefined) continue; const A = S[a.step], B = S[b.step]; if (!A || !B) continue; const n = A.dir === 1 ? A.e.b : A.e.a; if (!n || !n.arms || n.arms.length < 3) continue;
      for (const q of n.arms) {
        if (q.e === A.e || q.e === B.e || q.e.cls === 'drive' || q.e.tunnel || q.e.len < q.trim + 12) continue; const half = q.e.spec.half, thin = half < 2.7; net.pose(q.e, q.dir, q.trim + 3, thin ? half - 0.45 : -(half - 1.1), p); // mindig marad mellette hely: ha mégis arra fordul a hajsza, el lehet férni if (T._seen(p.x, p.z, pl, 230) || this.L.some((o) => Math.hypot(o.obb.x - p.x, o.obb.z - p.z) < 16)) continue;
        const u = this.pool.find((o) => !o.used) || (this.pool.length < MAX && (this.pool.push(unit()), this.pool[this.pool.length - 1])); if (!u) return; const h = Math.atan2(p.tx, p.tz) + (thin ? 0 : Math.PI / 2); u.cop.position.set(thin ? 0.75 : 0.95, 0, thin ? 1.1 : 0.3); u.cop.rotation.y = thin ? 0 : -Math.PI / 2; u.used = true; u.g.position.set(p.x, p.y, p.z); u.g.rotation.y = h; u.obb = Object.assign(makeOBB(p.x, p.z, 1.15, 0.5, Math.sin(h), Math.cos(h)), { vx: 0, vz: 0, y: p.y }); T.clearProps([u.obb], 1); this.G.scene.add(u.g); this.L.push(u); return; // lépésenként egy
      }
    }
  }
}
