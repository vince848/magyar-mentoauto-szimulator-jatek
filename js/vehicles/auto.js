// Személyautók mozgása: dinamikus kétkerék-modell. Minden tengely saját kúszási szöggel és tapadással dolgozik, a súly fékezéskor előre, gyorsításkor hátra vándorol,
// a hosszirányú erő elveszi a tapadás egy részét, ezért a kocsi kézifékre kilendül, gázra tágul vagy befordul, és ellenkormányozni kell. (A nehéz mentő: physics.js.)
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/utils.js';
import { Drive } from './physics.js';

const G = 9.81, B = 13, C = 1.38; // gumi: meredekség és a csúcs utáni visszaesés
const tyre = (al) => Math.sin(C * Math.atan(B * al));

export class CarDrive extends Drive {
  constructor(world, spec) { super(world, spec); Object.assign(this, { ay: 0, beta: 0, shift: 0, spinT: 0, daze: 0 }); }
  place(x, y, z, h) { super.place(x, y, z, h); this.ay = this.beta = this.spinT = 0; }

  step(dt, inp, grip) {
    this.hits.length = 0; const off = this.surface === 'ground', P = this.spec, M = this.mods, mu = grip * M.grip * (off ? 0.62 : 1), sp0 = Math.hypot(this.v, this.u), fw = this.v >= 0 ? 1 : -1;
    // ── kormány: nagy tempónál annyi szög jut, amennyit a gumi még át tud vinni; csúszáskor a kerék magától a haladás irányába fordul ──
    const drift = Math.atan2(this.u, Math.max(Math.abs(this.v), 1.5)), lim = clamp(Math.atan((P.wheelbase * G * 1.02 * mu) / Math.max(sp0 * sp0, 9)) + (inp.hand ? 0.2 : 0.1), 0.06, 0.62), calm = 1 - Math.min(1, this.daze);
    const counter = fw > 0 && !inp.hand ? clamp(drift * smoothstep(5, 9, sp0), -0.55, 0.55) * smoothstep(0.03, 0.14, Math.abs(drift)) * (P.assist ?? 0.8) * calm : 0; this.daze = Math.max(0, this.daze - dt * 1.3);
    const want = clamp(inp.steer * lim + counter, -0.66, 0.66), rate = Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0 ? 15 : 10; this.steer = damp(this.steer, want, rate, dt);

    const v0 = this.v, hand = inp.hand && sp0 > 0.3; let f = this._force(dt, inp, grip, off, mu); if (this.shift > 0) { this.shift -= dt; if (f > 0) f *= 0.35; }
    const n = 2, h = dt / n, a = P.wheelbase * 0.49, b = P.wheelbase - a, k2 = a * b * 1.06, wf = clamp(0.505 - (this.ax * 0.55) / (G * P.wheelbase), 0.28, 0.74), wr = 1 - wf;
    const gas = f > 0 && !this.braking, fF = gas ? f * (1 - P.rear) : f * 0.68, fR = gas ? f * P.rear : f * 0.32, Nf = mu * G * wf * P.grip, Nr = mu * G * wr * P.grip * 1.04;
    const cF = Math.sqrt(1 - Math.min(0.72, (fF / Nf) ** 2)), cR = hand ? 0.12 : Math.sqrt(1 - Math.min(0.8, (fR / Nr) ** 2)), cs = Math.cos(this.steer), sn = Math.sin(this.steer); let af = 0, ar = 0, lat = 0;
    for (let i = 0; i < n; i++) {
      const uf = this.u + a * this.yaw, ur = this.u - b * this.yaw; af = Math.atan2(uf * cs - this.v * sn, Math.abs(this.v * cs + uf * sn) + 0.6); ar = Math.atan2(ur, Math.abs(this.v) + 0.6);
      const Ff = -Nf * cF * tyre(af), Fr = -Nr * cR * tyre(ar); lat = Ff * cs + Fr;
      this.v += (f - Ff * sn + this.yaw * this.u) * h; this.u += (lat - this.yaw * this.v) * h;
      let w = this.yaw + ((a * Ff * cs - b * Fr) / k2) * h; if (hand) w += inp.steer * fw * 2.6 * Math.min(1, mu + 0.15) * smoothstep(5, 9, sp0) * (1 - smoothstep(0.9, 1.5, Math.abs(drift))) * h; else w -= w * smoothstep(0.1, 0.5, Math.abs(ar)) * (P.esp ?? 1.6) * calm * h; this.yaw = clamp(w, -3.6, 3.6); // a menetstabilizáló csak nagy kilendülésnél segít be
      // lépésben a kerekek egyszerűen gördülnek
      const k = 1 - smoothstep(1.2, 4.5, Math.hypot(this.v, this.u)); if (k > 0) { const q = 1 - Math.exp(-22 * k * h); this.yaw += ((this.v * Math.tan(this.steer)) / P.wheelbase - this.yaw) * q; const fr = mu * G * h; this.u -= clamp(this.u * q, -fr, fr); }
      this.h = wrapAngle(this.h + this.yaw * h);
    }
    { const s = this.v; this.v = v0 + f * dt; const g0 = this.v; this._limits(dt, inp, v0); this.v = s + (this.v - g0); if ((!inp.throttle && !inp.brake || inp.hand) && Math.abs(this.v) < 0.14 && Math.abs(this.u) < 0.3) { this.v = 0; this.u = 0; } } // határ, megállás
    this.beta = Math.atan2(this.u, Math.max(Math.abs(this.v), 0.8)); this.ay = damp(this.ay, lat, 14, dt); const sp = Math.hypot(this.v, this.u), lock = inp.brake > 0.9 && this.v > 7 ? 0.28 + 0.14 * Math.sin(this.time * 40) : 0;
    this.skF = sp > 3 ? clamp(smoothstep(0.13, 0.34, Math.abs(af)) + lock, 0, 1) : 0; const burn = gas && inp.throttle > 0.9 && sp < 7.5 && sp > 0.15 && fR > Nr * 0.28 ? 0.55 * (1 - sp / 8) * smoothstep(0, 0.3, this.launch ?? 0) : 0;
    this.launch = inp.throttle > 0.9 && sp < 8 ? Math.min(0.5, (this.launch || 0) + dt) : 0; this.skR = Math.max(sp > 2 ? clamp(smoothstep(0.13, 0.36, Math.abs(ar)) + (hand && sp > 3 ? 0.75 : 0) + lock * 0.6, 0, 1) : 0, burn);
    this.slip = damp(this.slip, Math.max(this.skF * 0.75, this.skR), 14, dt); this.spinT = Math.abs(this.beta) > 0.9 && sp > 3 ? this.spinT + dt : Math.max(0, this.spinT - dt * 2);
    this._move(dt);
  }

  /** Egy erős lökés után rövid időre a stabilizáló is elveszti a fonalat: így lehet a menekülőt hátulról, oldalról kiperdíteni. */
  bounce(nx, nz, px, pz, ovx, ovz, share, kind) {
    const v = super.bounce(nx, nz, px, pz, ovx, ovz, share, kind); if (v > 1.5) this.daze = Math.max(this.daze, Math.min(1.5, v * (kind === 'car' ? 0.3 : 0.12))); return v;
  }

  _springs(dt) {
    const L = this.spec.lean, sp = (p, v, to, k, c) => { const acc = (to - p) * k - v * c; return [p + (v + acc * dt) * dt, v + acc * dt]; }; // lágyabb rugók: a kocsi bedől, bólint, majd egyet visszaleng
    [this.roll, this.rollV] = sp(this.roll, this.rollV, clamp(this.ay * 0.0068 * L, -0.095, 0.095), 74, 7.2); [this.pitch, this.pitchV] = sp(this.pitch, this.pitchV, clamp(-this.ax * 0.0052 * L, -0.05, 0.06), 82, 7.6); [this.heave, this.heaveV] = sp(this.heave, this.heaveV, 0, 120, 10);
    this.roll = clamp(this.roll, -0.16, 0.16); this.pitch = clamp(this.pitch, -0.12, 0.12); this.heave = clamp(this.heave, -0.13, 0.13);
  }

  _engine(dt) {
    const g = this.gear; super._engine(dt); if (this.gear > g && this.throttle > 0.5) { this.shift = 0.14; this.pitchV += 0.16; }
    const sp = Math.abs(this.v), t = this.launch && sp < 6 ? lerp(2.6, this.rpm, smoothstep(0, 6, sp)) : this.rpm; this.rpm = Math.max(this.rpm, damp(this.rpm, t, 9, dt));
  }
}
