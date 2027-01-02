// Külső követőkamera, vezetőfülke-nézet és a menü körbejáró kamerája.
import * as THREE from 'three';
import { EYE } from '../vehicles/ambulance.js';
import { circleOBB, clamp, damp, lerp, wrapAngle } from './utils.js';

export class CameraRig {
  constructor(camera, world, canvas) {
    this.cam = camera; this.world = world; this.h = 0; this.lx = 0; this.ly = 0; this.idle = 9; this.dist = 1; this.shake = 0; this.y = null; this.t = 0;
    this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._w = new THREE.Vector3();
    let p = null; this.canvas = canvas; this.mx = 0; this.look = 0; this.inside = false; // mx: az egér helye −1..1, look: oldalra nézés a fülkében
    canvas.addEventListener('pointerdown', (e) => { p = [e.clientX, e.clientY]; });
    // a fülkében gombnyomás nélkül is néz: az egér helye dönti el, merre fordul a fej; a kezelőgombok fölött nem mozdul tovább
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && this.inside && canvas.contains(e.target)) this.mx = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1); });
    document.documentElement.addEventListener('pointerleave', () => (this.mx = 0)); window.addEventListener('blur', () => (this.mx = 0));
    window.addEventListener('pointermove', (e) => { if (!p) return; if (this.inside && e.pointerType === 'mouse') { p[0] = e.clientX; } this.lx = clamp(this.lx - (e.clientX - p[0]) * 0.006, -Math.PI, Math.PI); this.ly = clamp(this.ly + (e.clientY - p[1]) * 0.004, -0.5, 0.8); this.idle = 0; p = [e.clientX, e.clientY]; });
    for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, () => (p = null));
  }
  snap(d) { this.h = d.h; this.y = null; this.lx = this.ly = this.look = this.mx = 0; this.dist = 1; }

  /** Legfeljebb ennyire fordulhat a fej: az út eleje a kép szélén, „szemsarokból” mindig látszik. */
  maxLook(tanH) { return Math.atan(tanH * 0.8); }

  update(dt, d, amb, cockpit, service) {
    if (cockpit !== this.inside) { this.inside = cockpit; this.mx = this.look = 0; }
    const c = this.cam, sp = Math.abs(d.v); this.t += dt; this.idle += dt;
    if (this.idle > 1.6 && (sp > 3 || this.idle > 5)) { this.lx = damp(this.lx, 0, 3.5, dt); this.ly = damp(this.ly, 0, 3.5, dt); }
    this.shake = Math.max(0, this.shake - dt * 1.9); const sh = this.shake * this.shake * 0.11, w = this.t * 31, sx = Math.sin(w) * sh, sy = Math.sin(w * 0.83 + 1.7) * sh; // sima, lecsengő lengés
    const asp = c.aspect, wj = service && service.job && service.job.kind === 'wash' ? service.job : null;
    if (wj && !cockpit) { // mosás közben a kijárat felől nézzük a kocsit
      const s = Math.sin(d.h), q = Math.cos(d.h), k = wj.t / wj.T, f = 8.8 - k * 1.2, l = 1.9 - k * 1.5; c.position.set(d.x + s * f + q * l, d.y + 1.9 + k * 0.5, d.z + q * f - s * l); c.lookAt(this._w.set(d.x + s * 0.4, d.y + 1.45, d.z + q * 0.4)); this._set(asp < 0.9 ? 74 : 56, 0.3); this.y = null; c.updateMatrixWorld(); return;
    }
    const low = service && (service.at === 'tunnel' || service.at === 'wash'); this.low = damp(this.low || 0, low ? 1 : 0, 3, dt);
    if (cockpit) {
      const e = this._v.copy(amb.eye || EYE); e.x += clamp(d.v * d.yaw * 0.006, -0.05, 0.05); e.z -= clamp(d.ax * 0.006, -0.05, 0.05);
      amb.body.updateWorldMatrix(true, false);
      const fov = clamp(Math.atan(1.13 / asp) * 114.6, 64, 78) + (amb.fov || 0) + (asp < 1.2 ? 0 : sp * 0.1), lim = this.maxLook(Math.tan((fov * Math.PI) / 360) * asp);
      const m = Math.abs(this.mx), k = clamp((m - 0.14) / 0.8, 0, 1), to = -Math.sign(this.mx) * k * (0.45 + 0.55 * k) * lim; this.look = damp(this.look, to, 7, dt); this.lx = clamp(this.lx, -lim, lim);
      const yaw = clamp((amb.turn || -0.055) + this.look + this.lx + d.steer * 0.22, -lim, lim), turn = Math.abs(yaw) / lim; e.x += Math.sin(yaw) * 0.09; e.z += turn * turn * 0.05; // a fej a nyakkal együtt mozdul
      c.position.copy(amb.body.localToWorld(this._w.copy(e)));
      amb.body.getWorldQuaternion(this._q); this._e.set(-(0.19 + this.ly * 0.7), Math.PI + yaw, 0); // a kamera -Z felé néz
      c.quaternion.copy(this._q).multiply(new THREE.Quaternion().setFromEuler(this._e));
      this._set(fov, 0.28); // a látómezőbe mindkét külső tükör beleférjen
    } else {
      // a kamera a haladás irányába fordul, gyorsításkor lemarad, fékezéskor közelebb ér, kanyarban kissé bedől és befelé néz
      const k0 = amb.dist || 1, dyn = amb.dyn || 0.45, slide = d.v > 5 ? clamp(d.beta || 0, -0.9, 0.9) * 0.6 : 0, F = this.focus; let see = 0; if (F) { const e = wrapAngle(Math.atan2(F.x - d.x, F.z - d.z) - d.h), q = Math.hypot(F.x - d.x, F.z - d.z); see = Math.abs(e) < 1.4 && q > 8 && q < 140 ? clamp(e * 0.4, -0.3, 0.3) : 0; } this.see = damp(this.see || 0, see, 2.2, dt);
      this.acc = damp(this.acc || 0, clamp(d.ax, -9, 6), 3.2, dt); this.lean = damp(this.lean || 0, clamp(d.v * d.yaw, -10, 10), 3.4, dt); this.h += wrapAngle(d.h + slide - this.h) * (1 - Math.exp(-(2.6 + sp * 0.09) * dt));
      const a = this.h + this.see + this.lx + Math.PI, D = (11.8 * k0 + sp * 0.06 + this.acc * 0.16 * dyn) * (asp < 0.9 ? 1.3 : 1), H = 4.7 * k0 - Math.min(0.75, sp * 0.022) * dyn + this.ly * 7, ty = d.y + 1.95 * k0;
      this.y = this.y === null ? ty : damp(this.y, ty, 10, dt);
      const tun = d.inTunnel, fx = d.x + Math.sin(d.h) * 1.2, fz = d.z + Math.cos(d.h) * 1.2;
      // épületek kikerülése: közelebb húzódik
      let k = 1; const S = Math.sin(a), C = Math.cos(a);
      if (!tun) for (; k > 0.3; k -= 0.07) { const x = fx + S * D * k, z = fz + C * D * k; if (!this.world.solids.query(x - 1, z - 1, x + 1, z + 1, (o) => (!o.cone && circleOBB(x, z, 0.7, o) ? true : undefined))) break; }
      this.dist = k < this.dist ? damp(this.dist, k, 14, dt) : damp(this.dist, k, 2.2, dt);
      const r = D * this.dist, x = fx + S * r, z = fz + C * r; let y = this.y + (H - 1.95 * k0) * lerp(1.25, 1, this.dist);
      const g = this.world.ground(x, z, d.y, this._g || (this._g = {})); y = Math.max(y, g.y + 0.9); if (tun) y = Math.min(y, d.y + 4.4); if (this.low > 0.01) y = lerp(y, Math.min(y, d.y + 2.7), this.low);
      c.position.set(x + Math.cos(a) * sx, y + sy, z - Math.sin(a) * sx);
      const la = 4.2, ls = this.lean * 0.05 * dyn; c.lookAt(this._w.set(d.x + Math.sin(d.h) * la + Math.cos(d.h) * ls, this.y - 0.55 * (k0 < 0.9 ? 0.4 : 1), d.z + Math.cos(d.h) * la - Math.sin(d.h) * ls)); c.rotateZ(-this.lean * 0.0036 * dyn);
      this._set(56 + 2 * dyn + Math.min(sp, 46) * (0.3 + 0.14 * dyn), 0.8);
    }
    c.updateMatrixWorld();
  }
  menu(dt, out, d) {
    this.t += dt; const c = this.cam, a = out + 0.55 + Math.sin(this.t * 0.09) * 0.42, wide = c.aspect > 1.15;
    c.position.set(d.x + Math.sin(a) * 13.5, d.y + 3.0 + Math.sin(this.t * 0.13) * 0.5, d.z + Math.cos(a) * 13.5);
    // a kocsi a képernyő jobb felére kerül, hogy a menü ne takarja
    const s = wide ? 3.7 : 0; c.lookAt(this._w.set(d.x - Math.cos(a) * s, d.y + (wide ? 1.9 : 0.4), d.z + Math.sin(a) * s)); this._set(48, 0.5); c.updateMatrixWorld();
  }
  _set(fov, near) { const c = this.cam; if (Math.abs(c.fov - fov) > 0.05 || c.near !== near) { c.fov = fov; c.near = near; c.updateProjectionMatrix(); } }
}
