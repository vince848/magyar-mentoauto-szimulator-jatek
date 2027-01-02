// A mentőautó mozgása: egyszerűsített kerékpármodell csúszással, rugózással és ütközésekkel.
import { PLAYER, walkOn } from '../config.js';
import { clamp, damp, lerp, smoothstep, wrapAngle, circleOBB, makeOBB, obbOverlap } from '../core/utils.js';

const G = 9.81;
/**
 * Egy jármű menettulajdonságai. circles, cr: ütközőkörök a hossztengely mentén; ax, tr: a kerekek helye; acc, pw: indulási gyorsulás és teljesítmény (gyorsulás = pw / sebesség);
 * late: nagy tempónál derül ki a teljes erő; drag: légellenállás; lat: oldalirányú tapadás; lean: mennyire dől; up, top: a váltó felkapcsolási és végsebességei.
 */
export const VAN = { halfL: PLAYER.halfL, halfW: PLAYER.halfW, wheelbase: PLAYER.wheelbase, reverse: PLAYER.reverse, circles: [2.0, 0, -2.0], cr: 1.08, ax: 1.9, tr: 0.8, rail: 2.7, side: 1.15, acc: 2.25, pw: 22, late: 0.66, drag: 0.00061, brake: 9.6, lat: 1.4, turn: 8.6, lean: 1, up: [0, 5, 10, 16, 23, 99], top: [0, 6.4, 12.2, 18.6, 25.5, 33] };

export class Drive {
  constructor(world, spec = VAN) {
    this.world = world; this.spec = spec;
    Object.assign(this, { x: 0, y: 0, z: 0, h: 0, v: 0, u: 0, yaw: 0, vy: 0, steer: 0, rpm: 0.8, gear: 1, slip: 0, throttle: 0, braking: false, tcs: false, tcsT: 0, time: 0 });
    Object.assign(this, { roll: 0, pitch: 0, heave: 0, rollV: 0, pitchV: 0, heaveV: 0, gPitch: 0, gRoll: 0, ax: 0, skF: 0, skR: 0 }); // skF, skR: mennyire csúsznak az első és a hátsó kerekek
    this.surface = 'road'; this.near = null; this.inTunnel = false; this.empty = false; this.mods = { brake: 1, grip: 1, power: 1 }; // fejlesztések (palya.js)
    this.obb = makeOBB(0, 0, spec.halfL, spec.halfW, 0, 1);
    this.hits = [];          // az utolsó lépés ütközései: {speed, kind}
    this.vx = 0; this.vz = 0;
    this._g = [{}, {}, {}, {}, {}];
  }

  place(x, y, z, h) {
    Object.assign(this, { x, y, z, h, v: 0, u: 0, yaw: 0, vy: 0, steer: 0, roll: 0, pitch: 0, heave: 0, rollV: 0, pitchV: 0, heaveV: 0, vx: 0, vz: 0 });
    this._align(1, true); this._sync();
  }

  /** A legközelebbi út jobb oldali sávjába áll. */
  toRoad() {
    const { net } = this.world;
    const nr = net.nearest(this.x, this.z, 900);
    if (!nr) return;
    const p = net.pose(nr.e, 1, nr.s, 0), dir = Math.sin(this.h) * p.tx + Math.cos(this.h) * p.tz >= 0 ? 1 : -1;
    const lo = nr.e.ta + 6, hi = nr.e.len - nr.e.tb - 6, s = clamp(nr.s, Math.min(lo, hi), Math.max(lo, hi));
    const lanes = nr.e.spec.lanes, q = net.pose(nr.e, dir, dir === 1 ? s : nr.e.len - s, lanes[lanes.length - 1]);
    this.place(q.x, q.y, q.z, Math.atan2(q.tx, q.tz));
  }

  /** inp: {throttle 0..1, brake 0..1, steer -1..1 (+ = balra), hand} */
  step(dt, inp, grip) {
    this.hits.length = 0;
    const off = this.surface === 'ground', M = this.mods, P = this.spec;
    const mu = grip * M.grip * (off ? 0.62 : 1), av = Math.abs(this.v);

    // ── kormányzás: nagy sebességnél kisebb szög ──
    const lim = clamp(Math.atan((P.wheelbase * P.turn) / Math.max(av * av, 14)), 0.03, 0.66);
    const want = inp.steer * lim, rate = Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0 ? 14 : 8;
    this.steer = damp(this.steer, want, rate, dt);

    const v0 = this.v; this.v += this._force(dt, inp, grip, off, mu) * dt; this._limits(dt, inp, v0);

    // ── kanyarodás és oldalcsúszás ──
    const B = inp.brake, fr = mu * G * (inp.hand ? 0.42 : P.lat);
    let r = (this.v * Math.tan(this.steer)) / P.wheelbase;
    const rMax = (mu * G * (inp.hand ? 1.7 : 1.0)) / Math.max(Math.abs(this.v), 2.5);
    r = clamp(r, -rMax, rMax);
    this.yaw = damp(this.yaw, r, inp.hand ? 6 : 16, dt);
    const dh = this.yaw * dt, c = Math.cos(dh), s = Math.sin(dh);
    // a sebességvektor megmarad, a kocsi elfordul alatta (u: + = balra)
    const v1 = this.v * c + this.u * s, u1 = this.u * c - this.v * s;
    this.h = wrapAngle(this.h + dh);
    this.v = v1 + Math.sign(v1) * Math.abs(u1) * 0.05;
    const du = clamp(-u1 * 14 * dt, -fr * dt, fr * dt);
    this.u = Math.abs(u1) < Math.abs(du) ? 0 : u1 + du;
    this.slip = damp(this.slip, clamp((Math.abs(this.u) - 0.9) / 4, 0, 1) + (this.braking && av > 6 && B > 0.9 && mu < 0.9 ? 0.25 : 0) + (inp.hand && av > 3 ? 0.35 : 0), 12, dt);
    this.skR = clamp(this.slip * 1.5 - 0.1, 0, 1); this.skF = this.skR * 0.5 + (B > 0.92 && av > 9 ? 0.3 : 0);
    this._move(dt);
  }

  /** Elmozdulás a kiszámolt sebességgel, majd ütközések, talaj, rugók, motor. */
  _move(dt) {
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    this.vx = sh * this.v + ch * this.u; this.vz = ch * this.v - sh * this.u;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this._sync();
    this._collide();
    this._align(dt, false);
    this._springs(dt);
    this._engine(dt);
  }

  /** Hosszirányú gyorsulás: gáz, fék, kézifék, gördülési és légellenállás, lejtő. */
  _force(dt, inp, grip, off, mu) {
    const M = this.mods, P = this.spec, av = Math.abs(this.v); let a = 0;
    const T = inp.throttle, B = inp.brake;
    this.braking = false; this.throttle = 0; this.time += dt; this.tcsT = Math.max(0, this.tcsT - dt);
    if (T > 0) {
      if (this.v < -0.6) { a = 12 * M.brake * Math.pow(mu, 0.8) * T; this.braking = true; }
      else { a = this.empty ? 0 : this._traction(T * Math.min(P.acc, P.pw / Math.max(av, 1)) * (off ? 1 : lerp(P.late, 1, smoothstep(17, 29, av))) * M.power * Math.min(1, 0.4 + mu), grip * M.grip, off, 1, dt); this.throttle = this.empty ? 0 : T; } // 3,5 tonnás kisteher: 0–50 km/h kb. 11 mp; a végsebesség nem csökken, fűről havon is ki tud jönni
    }
    if (B > 0) {
      if (this.v > 0.6) { a -= P.brake * M.brake * Math.pow(Math.min(1, mu), 0.8) * B; // tárcsafék + ABS: fékezés közben is kormányozható
        this.braking = true; }
      else if (this.v > -P.reverse) if (!this.empty) { a -= this._traction(1.9 * B, grip * M.grip, off, -1, dt); this.throttle = B * 0.6; }
    }
    if (inp.hand) { a -= Math.sign(this.v) * Math.min((P.hand || 5.4) * mu, av / dt); this.braking = true; }
    const roll = (T || B ? 0.12 : 0.55) + (off ? 1.0 + av * 0.06 : 0);
    a -= Math.sign(this.v) * Math.min(roll + P.drag * av * av, av / dt);
    a -= G * Math.sin(this.gPitch) * (av < 0.25 && !T && !B ? 0 : off ? 0.6 : 0.3);
    this.tcs = this.tcsT > 0; return a;
  }

  /** Országhatár, megállás, tolatási végsebesség. */
  _limits(dt, inp, v0) {
    const T = inp.throttle, B = inp.brake, P = this.spec;
    // országhatár előtt a kocsi magától lassít, így nem csapódik a határnak
    if (this.gate && this.gate.n * Math.sign(this.v) < 0) { const m = Math.sqrt(12 * Math.max(0, this.gate.d - 6.2)) + 0.4; if (Math.abs(this.v) > m) { this.v = Math.sign(this.v) * Math.max(m, Math.abs(this.v) - 15 * dt); this.braking = true; } }
    if (!T && !B && Math.abs(this.v) < 0.12) this.v = 0;
    if (inp.hand && Math.sign(v0) !== Math.sign(this.v)) this.v = 0;
    if (this.v < -P.reverse) this.v = -P.reverse;
    this.ax = damp(this.ax, (this.v - v0) / dt, 10, dt);
  }

  /** Kipörgésgátló: havon a kerekek tapadása szab határt a húzásnak. f: a motor kért gyorsítása, dir: 1 előre, -1 hátra. */
  _traction(f, grip, off, dir, dt) {
    const k = 1 - smoothstep(0.5, 0.62, grip); if (k <= 0) return f;
    const av = Math.abs(this.v), need = 0.34 + (off ? 1 + av * 0.06 : 0) + dir * G * Math.sin(this.gPitch) * (off ? 0.6 : 0.3); // ennyi kell, hogy emelkedőn és fűvön se ragadjon be
    const lim = lerp(3, Math.max((0.8 + av * 0.015) * (this.spec.tc || 1) * (grip / 0.42), need), k);
    if (f <= lim) return f;
    if (dir > 0 || av < this.spec.reverse - 0.4) this.tcsT = 0.4; return lim * (1 + 0.1 * Math.sin(this.time * 26)); // a rendszer szaggatva veszi vissza a nyomatékot
  }

  /** 0: nem avatkozik be, 1–2: villog (2 = éppen világít) */
  get tcsLamp() { return !this.tcs ? 0 : this.time * 4 % 1 < 0.55 ? 2 : 1; }

  _sync() {
    const o = this.obb;
    o.x = this.x; o.z = this.z; o.ux = Math.sin(this.h); o.uz = Math.cos(this.h);
  }

  /** Sebesség módosítása ütközéskor; n: a játékost kitoló normál, (px,pz): az érintkezés helye a középponthoz képest. */
  bounce(nx, nz, px, pz, ovx = 0, ovz = 0, share = 1, kind = 'wall') {
    const rvx = this.vx - ovx, rvz = this.vz - ovz, vn = rvx * nx + rvz * nz;
    if (vn >= 0) return 0;
    const j = -vn * 1.18 * share;
    this.vx += nx * j; this.vz += nz * j;
    // súrlódás a fal mentén
    const tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, f = clamp(-vt * 0.12, -j * 0.3, j * 0.3);
    this.vx += tx * f; this.vz += tz * f;
    const S = this.spec.spin; this.yaw = S ? clamp(this.yaw + (pz * nx - px * nz) * j * (kind === 'car' ? S : S * 0.55), -3.6, 3.6) : clamp(this.yaw + (pz * nx - px * nz) * j * 0.09, -2.4, 2.4);
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    this.v = this.vx * sh + this.vz * ch; this.u = this.vx * ch - this.vz * sh;
    this.rollV += (nx * ch - nz * sh) * j * 0.12; this.pitchV += Math.abs(nx * sh + nz * ch) * j * 0.05;
    if (-vn > 1.2) this.hits.push({ speed: -vn, kind, x: this.x + px, z: this.z + pz, nx, nz });
    return -vn;
  }

  _collide() {
    const w = this.world, sh = Math.sin(this.h), ch = Math.cos(this.h), R = 6, CR = this.spec.cr;
    const nr = this.near;
    if (nr && nr.flag && Math.abs(nr.y - this.y) < 4) this._rails();
    if (this.inTunnel) return;
    const test = (o) => {
      for (const c of this.spec.circles) {
        const k = circleOBB(this.x + sh * c, this.z + ch * c, CR, o);
        if (!k) continue;
        this.x += k.nx * k.depth; this.z += k.nz * k.depth; this._sync();
        this.bounce(k.nx, k.nz, sh * c - k.nx * CR, ch * c - k.nz * CR, 0, 0, 1, o.tree ? 'pole' : 'wall');
      }
    };
    w.solids.query(this.x - R, this.z - R, this.x + R, this.z + R, test);
    w.treeSolids.query(this.x - R, this.z - R, this.x + R, this.z + R, test);
    this._barriers(); this._posts();
    // országhatár: láthatatlan, rugalmas fal
    const g = w.geo, bd = g.borderDist(this.x, this.z), onRoad = nr && nr.d < nr.e.spec.half + 12;
    // a határhoz simuló utakon szabad a közlekedés, csak a határátkelő sorompója állít meg
    let gate = 999, gd = 0;
    if (onRoad) { if (nr.e.a.border) { gate = nr.s; gd = 1; } if (nr.e.b.border && nr.e.len - nr.s < gate) { gate = nr.e.len - nr.s; gd = -1; } }
    this.atBorder = onRoad ? gate < 24 : bd < 26;
    this.gate = null;
    if (gate < 130) { const p = w.net.pose(nr.e, 1, nr.s, 0, this._bp || (this._bp = {})); this.gate = { d: gate, n: (p.tx * sh + p.tz * ch) * gd }; }
    if (gate < 5.5) {
      const p = w.net.pose(nr.e, 1, nr.s, 0, this._bp || (this._bp = {})), nx = p.tx * gd, nz = p.tz * gd;
      this.x += nx * (5.5 - gate); this.z += nz * (5.5 - gate); this._sync(); this.bounce(nx, nz, 0, 0);
    } else if (bd < 110 && !onRoad) {
      let nx = g.borderDist(this.x + 12, this.z) - g.borderDist(this.x - 12, this.z), nz = g.borderDist(this.x, this.z + 12) - g.borderDist(this.x, this.z - 12);
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      this.gate = { d: bd, n: nx * sh + nz * ch };
      if (bd < 6) { this.x += nx * Math.min(1.5, 6 - bd); this.z += nz * Math.min(1.5, 6 - bd); this._sync(); this.bounce(nx, nz, 0, 0); }
    }
  }

  /** Szalagkorlát, táblák, oszlopok, kerítések: körönként mindig a legmélyebb érintkezés számít, így a korlát illesztésein sem akad el. */
  _barriers() {
    const w = this.world, sh = Math.sin(this.h), ch = Math.cos(this.h), R = 4, CR = this.spec.cr;
    for (let it = 0; it < 2; it++) for (const c of this.spec.circles) {
      const x = this.x + sh * c, z = this.z + ch * c; let best = null, kind = '';
      w.barriers.query(x - R, z - R, x + R, z + R, (o) => { if (o.hl < 0.3 || o.off || Math.abs(o.y - this.y) > 4) return; const k = circleOBB(x, z, CR, o); if (k && (!best || k.depth > best.depth)) { best = k; kind = o.kind; } });
      if (!best) continue; this.x += best.nx * best.depth; this.z += best.nz * best.depth; this._sync();
      this.bounce(best.nx, best.nz, sh * c - best.nx * CR, ch * c - best.nz * CR, 0, 0, 1, kind);
    }
  }

  /** Oszlopok: a kocsi teljes téglalapja számít, így az oldala mellett sem csúszhat bele egy tábla. */
  _posts() {
    const R = 4.2; this.world.barriers.query(this.x - R, this.z - R, this.x + R, this.z + R, (o) => {
      if (o.hl >= 0.3 || o.off || Math.abs(o.y - this.y) > 4) return; const k = obbOverlap(this.obb, o); if (!k) return;
      this.x -= k.nx * k.depth; this.z -= k.nz * k.depth; this._sync(); this.bounce(-k.nx, -k.nz, o.x - this.x, o.z - this.z, 0, 0, 1, o.kind);
    });
  }

  /** Hídkorlát és alagútfal. */
  _rails() {
    const w = this.world, sh = Math.sin(this.h), ch = Math.cos(this.h), p = {};
    for (const c of [this.spec.rail, -this.spec.rail]) {
      const x = this.x + sh * c, z = this.z + ch * c, nr = w.net.nearest(x, z, 24, this.y);
      if (!nr || !nr.flag) continue;
      const lim = nr.e.spec.half + walkOn(nr.e.spec, nr.lat) - this.spec.side, over = Math.abs(nr.lat) - lim;
      if (over <= 0 || over > 3.5) continue;
      w.net.pose(nr.e, 1, nr.s, 0, p);
      const sg = -Math.sign(nr.lat), nx = -p.tz * sg, nz = p.tx * sg;
      this.x += nx * over; this.z += nz * over; this._sync();
      this.bounce(nx, nz, sh * c, ch * c);
    }
  }

  /** Ütközés mozgó járművel. o: {…OBB, vx, vz, mass}. Visszaadja az ütközés erejét (m/s) vagy 0-t. */
  hitVehicle(o, heavy = false) {
    const k = obbOverlap(this.obb, o);
    if (!k) return null;
    const share = heavy ? 1 : 0.36, mv = heavy ? 1 : 0.4;
    this.x -= k.nx * k.depth * mv; this.z -= k.nz * k.depth * mv; this._sync();
    const px = (o.x - this.x) * 0.5, pz = (o.z - this.z) * 0.5;
    const speed = this.bounce(-k.nx, -k.nz, clamp(px, -2.5, 2.5), clamp(pz, -2.5, 2.5), o.vx, o.vz, share, 'car');
    return { ...k, speed, px, pz };
  }

  _align(dt, snap) {
    const w = this.world, sh = Math.sin(this.h), ch = Math.cos(this.h), g = this._g, A = this.spec.ax, B = this.spec.tr;
    const at = (f, l, k) => w.ground(this.x + sh * f + ch * l, this.z + ch * f - sh * l, this.y, g[k]);
    at(0, 0, 4); at(A, B, 0); at(A, -B, 1); at(-A, B, 2); at(-A, -B, 3);
    this.surface = g[4].type; this.near = g[4].near;
    this.inTunnel = !!(this.near && this.near.flag === 2 && Math.abs(this.near.y - this.y) < 5 && Math.abs(this.near.lat) < this.near.e.spec.half + 5);
    this._faults(g, sh, ch, snap);
    const yf = (g[0].y + g[1].y) / 2, yr = (g[2].y + g[3].y) / 2, yl = (g[0].y + g[2].y) / 2, yri = (g[1].y + g[3].y) / 2;
    const ty = (yf + yr) / 2, tp = Math.atan2(yf - yr, 2 * A), tr = Math.atan2(yl - yri, 2 * B);
    if (snap) { this.y = ty; this.gPitch = tp; this.gRoll = tr; this.vy = 0; return; }
    if (this.y > ty + 0.35) { this.vy -= G * dt; this.y = Math.max(ty, this.y + this.vy * dt); if (this.y === ty) { this.heaveV += this.vy * 0.4; if (this.vy < -4) this.hits.push({ speed: -this.vy * 0.6, kind: 'ground' }); this.vy = 0; } }
    else { const y0 = this.y; this.y = damp(this.y, ty, 16, dt); this.vy = clamp((this.y - y0) / dt, -3, 3); const bump = ty - y0; if (Math.abs(bump) > 0.04) this.heaveV -= clamp(bump, -0.2, 0.2) * 3 * Math.min(1, Math.abs(this.v) / 6); }
    this.gPitch = damp(this.gPitch, clamp(tp, -0.6, 0.6), 11, dt); this.gRoll = damp(this.gRoll, clamp(tr, -0.5, 0.5), 11, dt);
    if (this.surface === 'ground' && Math.abs(this.v) > 1) this.heaveV += (Math.random() - 0.5) * Math.min(1, Math.abs(this.v) / 12) * dt * 26;
  }

  /** Kátyúk és fekvőrendőrök: a kerék belezuhan vagy felszalad, a kocsi megbillen; gyorsan ráhajtva nagyot dob. */
  _faults(g, sh, ch, snap) {
    const w = this.world, W = (this._wh ||= [0, 0, 0, 0]), nr = this.near, F = w.faults && nr && !nr.flag && w.faults.list(nr.e), av = Math.abs(this.v); if (!F || !F.length) { W.fill(0); return; }
    const k = clamp(av / 9, 0, 1.8); for (let i = 0; i < 4; i++) {
      const f = i < 2 ? this.spec.ax : -this.spec.ax, l = i % 2 ? -this.spec.tr : this.spec.tr, h = w.faults.at(nr.e, this.x + sh * f + ch * l, this.z + ch * f - sh * l), d = snap ? 0 : h - W[i]; W[i] = h; g[i].y += h; if (!d) continue;
      const q = d * k * (d > 0 ? 1 : h < 0 ? 0.8 : 0.35); /* felfelé keményebb az ütés */ this.heaveV += q * 9; this.pitchV += (i < 2 ? -1 : 1) * q * (h < 0 ? 9 : 6); this.rollV += (i % 2 ? -1 : 1) * q * 17;
      const hit = Math.abs(d) * k; if (hit > 0.012) { this.jolt = Math.max(this.jolt || 0, Math.min(1, hit * 12)); this.joltUp = h > 0; if (h < 0) this.yaw += (i % 2 ? -1 : 1) * hit * 0.5; this.v *= 1 - Math.min(0.02, hit * 0.25); }
    }
  }

  _springs(dt) {
    const lat = this.v * this.yaw;
    const sp = (p, v, target, k, c) => { const acc = (target - p) * k - v * c; return [p + (v + acc * dt) * dt, v + acc * dt]; };
    [this.roll, this.rollV] = sp(this.roll, this.rollV, clamp(lat * 0.0085 * this.spec.lean, -0.085, 0.085), 70, 9);
    [this.pitch, this.pitchV] = sp(this.pitch, this.pitchV, clamp(-this.ax * 0.0062 * this.spec.lean, -0.05, 0.06), 80, 10);
    [this.heave, this.heaveV] = sp(this.heave, this.heaveV, 0, 120, 13);
    this.roll = clamp(this.roll, -0.16, 0.16); this.pitch = clamp(this.pitch, -0.12, 0.12); this.heave = clamp(this.heave, -0.14, 0.14);
  }

  _engine(dt) {
    const av = Math.abs(this.v), { up, top: tops } = this.spec, g = this.gear;
    if (av > up[g] && g < 5) this.gear++; else if (g > 1 && av < up[g - 1] - 1.8) this.gear--;
    const top = tops[this.gear], t = 0.8 + (av / top) * 3.3 * (this.throttle ? 1 : 0.94) + (this.throttle && av < 2 ? 0.7 : 0);
    this.rpm = damp(this.rpm, clamp(t + (this.tcs ? 0.35 + 0.3 * Math.sin(this.time * 26) : 0), 0.8, 4.4), this.tcs ? 14 : 7, dt);
  }
}
