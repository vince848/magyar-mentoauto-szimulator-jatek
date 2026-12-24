// Benzinkút és autómosó: hol kell megállni, mennyibe kerül, és mi történik közben (forgó kefék, víz, hab).
import * as THREE from 'three';
import { SERVICE, lotPoint } from '../world/lots.js';
import { FUEL, WASH, ft } from './economy.js';
import { clamp, smoothstep } from '../core/utils.js';

export class Service {
  constructor(scene, world, eco, hooks) {
    Object.assign(this, { scene, world, eco, hooks }); this.lots = world.lots.filter((l) => l.type === 'service'); this.job = null; this.prompt = null; this.lot = null; this.t = 0;
    this._brushes();
  }
  /** A legközelebbi kút vagy mosó légvonalban. */
  nearest(x, z) { let b = null, bd = Infinity; for (const l of this.lots) { const d = Math.hypot(l.zx - x, l.zz - z); if (d < bd) { bd = d; b = l; } } return b; }
  /** Navigációs célpont az adott kút egyik részlegéhez. */
  target(l, kind) {
    const a = kind === 'wash' ? [SERVICE.wash.u, SERVICE.wash.v] : [SERVICE.pump.u, SERVICE.pump.v], p = lotPoint(l, ...a);
    return { e: l.e, s: l.s, x: p[0], y: l.y, z: p[1], kind, name: kind === 'wash' ? 'Autómosó' : 'Benzinkút', street: l.e.name };
  }
  _local(l, x, z) { const dx = x - l.x0, dz = z - l.z0; return [dx * l.ux + dz * l.uz, dx * l.vx + dz * l.vz]; }
  /** Hol áll a kocsi: 'pump' | 'wash' | 'tunnel' | null */
  spot(d) {
    this.lot = null;
    for (const l of this.lots) {
      if (Math.abs(l.zx - d.x) + Math.abs(l.zz - d.z) > 90) continue; const [u, v] = this._local(l, d.x, d.z); if (Math.abs(u) > l.w / 2 + 2 || v < -2 || v > l.d) continue;
      this.lot = l; const P = SERVICE.pump, W = SERVICE.wash, T = SERVICE.tunnel;
      if (Math.abs(u - W.u) < W.hu && Math.abs(v - W.v) < W.hv + 0.4) return 'wash';
      if (Math.abs(u - T.u) < T.hl + 3.2 && Math.abs(v - T.v) < T.hw + 0.4) return 'tunnel';
      if (Math.abs(u - P.u) < P.hu + 1 && (Math.abs(v - P.v) < P.hv + 1 || Math.abs(v - 16.2) < P.hv + 1)) return 'pump';
      return null;
    }
    return null;
  }

  act(d) {
    const p = this.prompt; if (!p || !p.ready || this.job) return false;
    if (p.kind === 'spare') { this.eco.add(-FUEL.spareCost); this.eco.fuel = FUEL.spare; this.hooks.event('spare', { cost: FUEL.spareCost }); return true; }
    this.job = { kind: p.kind, t: 0, T: p.kind === 'wash' ? 7.5 : 3.2 + 3.6 * (1 - this.eco.fuel), cost: p.cost, from: p.kind === 'wash' ? this.eco.dirt : this.eco.fuel, lot: this.lot };
    if (p.kind === 'wash') this._place(d);
    this.hooks.event('service', this.job); return true;
  }

  update(dt, d, free) {
    this.t += dt; const e = this.eco; this.prompt = null; const at = (this.at = this.spot(d)), slow = d.speed < 0.6;
    if (this.job) {
      const j = this.job, k = clamp((j.t += dt) / j.T, 0, 1); this.progress = k;
      if (j.kind === 'wash') { e.dirt = j.from * (1 - smoothstep(0.12, 0.92, k)); this._spin(dt, d, k); } else e.fuel = j.from + (1 - j.from) * k;
      if (k >= 1) { e.add(-j.cost); this.job = null; this.brushes.visible = this.foam.visible = false; this.hooks.event('serviced', j); }
      return;
    }
    if (!free) return;
    if (at === 'pump' && e.fuel < 0.96) { const c = Math.max(100, e.fuelCost()); this.prompt = { kind: 'fuel', cost: c, ready: slow, text: `Tankolás: ${ft(c)}`, wait: 'Állj meg a kútoszlopnál' }; }
    else if (at === 'wash' && e.dirt > 0.08) this.prompt = { kind: 'wash', cost: WASH.price, ready: slow, text: `Mosás: ${ft(WASH.price)}`, wait: 'Állj meg a mosó közepén' };
    else if (at === 'tunnel' && e.dirt > 0.08) this.prompt = { kind: 'wash', cost: WASH.price, ready: false, text: `Mosás: ${ft(WASH.price)}`, wait: 'Gurulj be a mosó közepéig' };
    else if (e.fuel <= 0 && slow) this.prompt = { kind: 'spare', cost: FUEL.spareCost, ready: true, text: `Kanna gázolaj: ${ft(FUEL.spareCost)}`, wait: '' };
  }

  // ───────── forgó kefék és permet ─────────
  _brushes() {
    const g = (this.brushes = new THREE.Group()); g.visible = false; this.scene.add(g);
    const shape = (len, r) => { // sörtés henger: egymás mellé fűzött, sugárirányú lapok
      const V = [], N = 90; for (let i = 0; i < N; i++) { const a = i * 2.4, y = (i / N - 0.5) * len, c = Math.cos(a), s = Math.sin(a), w = 0.17, h = 0.09; for (const [ca, sa] of [[c, s], [-s, c], [-c, -s], [s, -c]]) V.push(0, y - h, 0, ca * r - sa * w, y - h, sa * r + ca * w, ca * r + sa * w, y + h, sa * r - ca * w, 0, y - h, 0, ca * r + sa * w, y + h, sa * r - ca * w, 0, y + h, 0); }
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); b.computeVertexNormals(); return b;
    };
    const blue = new THREE.MeshStandardMaterial({ color: 0x1d62c4, roughness: 0.95, side: THREE.DoubleSide }), red = new THREE.MeshStandardMaterial({ color: 0xc8332b, roughness: 0.95, side: THREE.DoubleSide }), sg = shape(2.7, 0.62), tg = shape(3.6, 0.55);
    this.side = [-1, 1].map((s) => { const m = new THREE.Mesh(sg, blue); m.position.set(s * 1.72, 1.5, 0); m.userData.s = s; g.add(m); return m; });
    this.top = new THREE.Mesh(tg, red); this.top.rotation.z = Math.PI / 2; this.topPivot = new THREE.Group(); this.topPivot.add(this.top); this.topPivot.position.y = 3.3; g.add(this.topPivot);
    // vízpermet és hab
    const n = 260, P = new Float32Array(n * 3); this.fv = []; for (let i = 0; i < n; i++) this.fv.push([Math.random() * 6.6 - 3.3, Math.random() * 3.4, Math.random() * 3.8 - 1.9, 1 + Math.random() * 2.6]);
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(P, 3)); fg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.foam = new THREE.Points(fg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.17, transparent: true, depthWrite: false, opacity: 0.75, color: 0xeaf4f8 })); this.foam.visible = false; this.scene.add(this.foam);
  }
  _place(d) { const l = this.job.lot, h = Math.atan2(l.ux, l.uz), p = lotPoint(l, SERVICE.wash.u, SERVICE.wash.v); for (const o of [this.brushes, this.foam]) { o.position.set(p[0], l.y, p[1]); o.rotation.set(0, h, 0); o.visible = true; } void d; }
  _spin(dt, d, k) {
    // a kefesor végigjárja a kocsit oda-vissza, a felső kefe követi a tető vonalát
    const u = Math.sin(k * Math.PI * 2 - Math.PI / 2) * 3.5, l = this.job.lot, [cu] = this._local(l, d.x, d.z), rel = SERVICE.wash.u + u - cu, fwd = Math.sin(d.h) * l.ux + Math.cos(d.h) * l.uz > 0 ? 1 : -1, f = rel * fwd;
    for (const m of this.side) { m.position.z = u; m.position.x = m.userData.s * (Math.abs(f) < 3.3 ? 1.6 : 1.45); m.rotation.y += dt * 9 * m.userData.s; }
    this.topPivot.position.set(0, f < 1.2 ? 3.42 : f < 2.4 ? 3.42 - (f - 1.2) * 1.45 : f < 3.2 ? 1.68 : 1.3, u); this.top.rotation.x += dt * 9;
    const a = this.foam.geometry.attributes.position; this.fv.forEach((q, i) => { q[1] -= q[3] * dt; if (q[1] < 0) { q[1] = 2.6 + Math.random() * 1.1; q[2] = Math.random() * 3.8 - 1.9; q[0] = u + Math.random() * 2.4 - 1.2; } a.setXYZ(i, q[2], q[1], q[0]); }); a.needsUpdate = true;
  }
}
