// Gépi vezetők a valódi utakon: a menekülő autó és az erősítésnek küldött járőrkocsik. Ugyanazzal a menetfizikával mennek, mint a játékos.
import * as THREE from 'three';
import { CarDrive } from '../vehicles/auto.js';
import { M } from '../world/materials.js';
import { CAR, flashAt, follow, guest } from './rendorauto.js';
import { U } from '../world/materials.js';
import { clamp } from '../core/utils.js';

const DS = 1.7, DY = 0.4, LO = -24, HI = 22; // a tervezőrács: lépésköz előre és oldalra (m), oldalsó határok (rácspont)

/** Menettulajdonságok a forgalmi járműtípus méreteiből. */
export function specOf(t, o = {}) { const l = t.l / 2, w = t.w / 2; return { ...CAR, halfL: l, halfW: w, wheelbase: t.wb, circles: [l - w, 0, w - l], cr: w + 0.01, ax: t.wb / 2, tr: w - 0.14, rail: l * 0.88, side: w + 0.08, ...o }; }

/** Két saját vezetésű kocsi ütközése; vissza: az ütközés ereje (m/s). */
export function bump(a, b) {
  if (Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7 || Math.abs(a.y - b.y) > 3) return 0;
  const k = a.hitVehicle(b.obb); if (!k) return 0; b.hitVehicle(a.obb); return k.speed;
}

export class Bot {
  /** kind: 'menekulo' | 'jaror' */
  constructor(G, type, color, kind, spec = {}) {
    const t = G.traffic.types[type]; this.G = G; this.kind = kind; this.d = new CarDrive(G.world, specOf(t, spec)); this.d.mods = { brake: 1, grip: 1.06, power: 1 }; this.g = guest(type, color, t); this.g.id = 900 + ((Math.random() * 90) | 0); this.g.noCull = true;
    this.inp = { throttle: 0, brake: 0, steer: 0, hand: false }; this.P = null; this.i = 0; this.pt = Math.random() * 0.15; this.still = 0; this.rev = 0; this.top = 38; this.want = 99; this.dash = kind === 'menekulo' ? 1.85 : 1.75; this.lat = kind === 'menekulo' ? 7.4 : 7; this.br = 5.6; this.wild = false; this.flick = 0; this.push = 0; this.side = null; this.slam = 0; this.fxT = 0; this.nerve = 1; this.steps = null; this.hp = 100; this.stop = false; this.stuck = 0; this.hit = 0; this.trail = [];
    if (kind === 'jaror') this.halo = [0.38, -0.38].map((x, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: 0x3f7dff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 })); s.scale.setScalar(2); G.scene.add(s); return { s, x, i }; });
  }
  place(x, y, z, h, v = 0) { const d = this.d; d.place(x, y, z, h); d.v = v; d.vx = Math.sin(h) * v; d.vz = Math.cos(h) * v; this._box(); follow(this.g, d, 0); }
  _box() { const { d } = this, o = d.obb; o.vx = d.vx; o.vz = d.vz; o.y = d.y; d.speed = Math.hypot(d.vx, d.vz); }
  dispose() { if (this.halo) for (const q of this.halo) { this.G.scene.remove(q.s); q.s.material.dispose(); } }
  /** Új útvonal: { pts: [{x, z, d}] } */
  path(P, steps = null) { this.P = P; this.steps = steps; this.i = 0; this.pt = 0; }
  get left() { const P = this.P; return P && P.length ? P[P.length - 1].d - P[Math.min(this.i, P.length - 1)].d : 0; }

  step(h, grip) {
    const { d, G, inp } = this; d.shove = this.push > 0 && inp.throttle > 0.5; d.step(h, inp, grip); this._box(); const on = (s) => { this.hit = Math.max(this.hit, s); }; G.traffic.collide(d, on); G.trams.collide(d, on); for (const k of d.hits) { this.hit = Math.max(this.hit, k.speed); if (k.speed > 2.4 && this.fxT <= 0) { this.fxT = 0.12; G.fx.impact(k, d); } } this.fxT -= h; this._box();
  }
  /** Képkockánként: követi az útját, kerülgeti a forgalmat. */
  update(dt) {
    const { d, g } = this; follow(g, d, dt); this._halo(); const T = this.trail; let l = T[T.length - 1]; if (!l || Math.hypot(l.x - d.x, l.z - d.z) > 1.6) {
      for (let p; (p = T[T.length - 2]) && (l.x - p.x) * (d.x - l.x) + (l.z - p.z) * (d.z - l.z) < 0; l = T[T.length - 1]) T.pop(); // tolatásnál a nyom is visszafejtődik
      T.push({ x: d.x, y: d.y, z: d.z, d: l ? l.d + Math.hypot(l.x - d.x, l.z - d.z) : 0 }); if (T.length > 500) this.trail = T.slice(100); }
    const I = this.inp; if (this.stop || !this.P || this.P.length < 3) { I.throttle = 0; I.steer = 0; I.brake = d.v > 0.5 ? (this.hp <= 0 ? 0.35 : 0.8) : 0; I.hand = d.speed < 0.8; return; } this._drive(dt);
  }
  _halo() { if (!this.halo) return; const { d } = this, f = flashAt(U.uTime.value), n = this.G.weather.night, c = Math.cos(d.h), s = Math.sin(d.h); for (const q of this.halo) { q.s.position.set(d.x + c * q.x, d.y + 1.58, d.z - s * q.x); q.s.material.opacity = f[q.i] * (0.75 - 0.1 * n); } }

  _drive(dt) {
    const { d: D, P, G, inp } = this; this.i = Math.min(this.i, P.length - 1); let bd = 1e9, bi = this.i; for (let k = Math.max(0, this.i - 6); k < Math.min(P.length, this.i + 40); k++) { const q = Math.hypot(P[k].x - D.x, P[k].z - D.z); if (q < bd) { bd = q; bi = k; } } this.i = bi; this.off = bd;
    if ((this.pt -= dt) <= 0 || !this.pl) { this.pt = 0.15; this._plan(); }
    const { S, Y, at, dead, bar } = this.pl, me = P[this.i], v = Math.abs(D.v), off = me.d - at, n = Y.length - 1, i = Math.min(n, Math.max(1, Math.round((off + 4 + v * 0.42) / DS))), s = S[i], tx = s.x - s.uz * Y[i] * DY, tz = s.z + s.ux * Y[i] * DY;
    let e = Math.atan2(tx - D.x, tz - D.z) - D.h; e = Math.atan2(Math.sin(e), Math.cos(e)); const gr = G.weather.grip, lim = D.near ? D.near.e.spec.speed : 14;
    let vm = Math.min(this.top, this.want, lim * this.dash + 4); const ice = this.wild ? Math.pow(gr, 1.6) : gr, aLat = this.lat * ice, aBr = this.br * ice;
    for (let q = this.i; q < P.length - 7 && P[q].d < me.d + 95; q += 2) { const A = P[q], B = P[q + 3], C = P[q + 6]; let t = Math.atan2(C.x - B.x, C.z - B.z) - Math.atan2(B.x - A.x, B.z - A.z); t = Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); const L = Math.hypot(C.x - A.x, C.z - A.z) / 2 || 1, vc = Math.sqrt(aLat / Math.max(0.004, t / L)); vm = Math.min(vm, Math.sqrt(vc * vc + 2 * aBr * Math.max(0, A.d - me.d - 4))); }
    let sh = 0; for (let k = 1; k < Math.min(Y.length, 12); k++) sh = Math.max(sh, Math.abs(Y[k] - Y[k - 1])); if (sh >= 2) vm = Math.min(vm, 13); if (Math.abs(e) > 0.5) vm = Math.min(vm, this.wild ? 9.5 : 7); if (Math.abs(e) > 2) vm = 4; if (this.wild && this.stuck > 0 && Math.abs(e) > 0.35) vm = Math.min(vm, 2.5 + 5 * gr); // korlátnál, falnál óvatosan kanyarodik ki
    const gap = Math.min(dead - off - 3, bar - off); if (gap < 70) vm = Math.min(vm, Math.sqrt(2 * aBr * Math.max(0, gap)));
    // beszorult: tolatás, aztán új terv
    this.still = D.speed < 0.5 && this.rev <= 0 && bar > 14 && this.want > 1 ? this.still + dt : 0; if (this.still > (gap < 6 || this.hit > 0.3 ? (this.kind === 'menekulo' ? 0.7 + (1 - this.nerve) * 3.5 : 1.3) : inp.throttle > 0.5 ? 1.1 : 3) / Math.max(this.wild || inp.throttle > 0.5 ? 0.8 : 0.4, gr)) { this.still = 0; this.stuck++; this.rev = (1.1 + Math.min(1.5, this.stuck * 0.3)) * (this.wild ? Math.pow(gr, -0.5) : 1); this.revT = 0; }
    if (D.speed > 7) this.stuck = 0;
    if (this.wild) { if (this.push > 0) this.push -= dt; if ((this.still > 0.35 || this.stuck > 0) && !(this.push > 0.5) && this.nerve > 0.6) { this.push = 3; this.pt = 0; } }
    if (this.rev > 0) { this.rev -= dt; if (this.wild && (this.revT = D.speed < 0.15 ? (this.revT || 0) + dt : 0) > 0.9) this.rev = 0; inp.throttle = 0; inp.brake = 1; inp.hand = false; inp.steer = Math.abs(e) < 0.15 ? (this.stuck & 1 ? 0.5 : -0.5) : e > 0 ? -0.8 : 0.8; if (this.rev <= 0) this.pt = 0; return; }
    inp.hand = false; inp.steer = clamp(e * (v < 6 ? 2.3 : 3), -1, 1); const dv = vm - D.v; inp.throttle = dv > 0.2 ? Math.min(1, dv * 0.6) : 0; inp.brake = dv < -0.8 && D.v > 0.6 ? Math.min(1, -dv * (gr < 0.6 ? 0.4 : 0.3)) : 0; if (vm < 0.4 && D.v < 0.7) { inp.hand = true; inp.throttle = inp.brake = 0; }
    if (this.wild) this._stunt(dt, e, v);
  }
  /** A menekülő fogásai: kézifékes befordulás, odavágódás a mellette haladóhoz, váratlan satufék. */
  _stunt(dt, e, v) {
    const { d: D, inp, P } = this; this.coolT = (this.coolT || 0) - dt;
    if (this.flick > 0) { this.flick -= dt; inp.hand = true; inp.brake = 0; inp.throttle = 0.3; inp.steer = this.fs; if (Math.abs(e) < 0.16 || v < 5) this.flick = 0; return; }
    if (this.coolT <= 0 && v > 8.5 && v < 19 && Math.abs(e) > 0.27) { const me = P[this.i].d; let k = this.i; while (k < P.length - 2 && P[k].d < me + 7 + v * 0.7) k++; const t = Math.atan2(P[k + 1].x - P[k].x, P[k + 1].z - P[k].z) - D.h, w = Math.atan2(Math.sin(t), Math.cos(t)); if (Math.abs(w) > 0.95 && w * e > 0) { this.flick = 0.26 + Math.min(0.3, (Math.abs(w) - 0.95) * 0.3); this.fs = Math.sign(w); this.coolT = 2.5; } }
    if (Math.abs(D.beta) > 0.3 && v > 4) inp.brake = 0; // csúszás közben gázzal húzza ki a kocsit
    if (this.side) { if ((this.side.t -= dt) <= 0) this.side = null; else { inp.steer = clamp(inp.steer + this.side.s * 0.34, -1, 1); inp.throttle = 1; inp.brake = 0; } }
    if (this.slam > 0) { this.slam -= dt; inp.throttle = 0; inp.brake = 1; }
  }

  /** Szabad folyosó keresése az út mentén: a sávok, a szembesáv és a padka rácsán a legolcsóbb ív. */
  _plan() {
    const { d: D, P, G } = this, N = G.world.net, me = P[this.i], v = Math.abs(D.v), n = Math.round(clamp(28 + v * 1.7, 28, 74) / DS), S = []; let k = this.i;
    for (let i = 0; i <= n; i++) { const d = me.d + i * DS; while (k < P.length - 2 && P[k + 1].d < d) k++; const A = P[k], B = P[Math.min(P.length - 1, k + 1)], t = clamp((d - A.d) / Math.max(0.01, B.d - A.d), 0, 1); let x = B.x - A.x, z = B.z - A.z; const l = Math.hypot(x, z), q = S[i - 1]; if (l < 0.01) { x = q ? q.tx : Math.sin(D.h); z = q ? q.tz : Math.cos(D.h); } else { x /= l; z /= l; } S.push({ x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t, tx: x, tz: z, ux: x, uz: z }); if (d > P[P.length - 1].d + 1) break; }
    for (let i = 1; i < S.length - 1; i++) { const x = S[i - 1].tx + S[i].tx + S[i + 1].tx, z = S[i - 1].tz + S[i].tz + S[i + 1].tz, l = Math.hypot(x, z) || 1; S[i].ux = x / l; S[i].uz = z / l; }
    const light = new Set(); // beszorulva a kisebb autókat félretolja
    const O = [], add = (o, R = 65) => { if (o && Math.abs(o.x - D.x) < R && Math.abs(o.z - D.z) < R && Math.abs((o.y ?? D.y) - D.y) < 3) O.push(o); };
    for (const c of G.traffic.cars) { if (Math.abs(c.x - D.x) < 75 && Math.abs(c.z - D.z) < 75) { add(c.obb); if (this.push > 0 && !c.big) light.add(c.obb); if (c.tr) add(c.tr.obb, 75); } } for (const w of G.traffic.works.list) if (w.d < 500) for (const o of w.obbs) add(o); for (const o of G.traffic.extra) if (o !== D.obb && o !== this.prey) add(o);
    if (D !== G.drive && this.prey !== G.drive.obb) add(G.drive.obb);
    let bar = 1e9; for (const c of G.world.rail.level) { if (Math.abs(c.x - D.x) + Math.abs(c.z - D.z) > 110) continue; if (c.arm > 0.4) for (const g of c.gates) if (!g.broken) O.push({ ...g.obb, vx: 0, vz: 0 }); let eta = 99; for (const t of c.l.trains) { const q = (c.rs - t.s) * t.dir; if (q > -(t.len + 4)) eta = Math.min(eta, Math.max(0, q / Math.max(t.v, 8))); } const i = S.findIndex((s) => Math.hypot(s.x - c.x, s.z - c.z) < 7); if (i >= 0) { const d = i * DS, arr = d / Math.max(v, 6); if (d > 7.5 && eta < arr + 3) bar = Math.min(bar, d - c.bar - 4); } }
    const seen = new Set(); G.world.barriers.query(D.x - 40, D.z - 40, D.x + 40, D.z + 40, (o) => { if (!o.off && !seen.has(o) && Math.abs((o.y ?? D.y) - D.y) < 2.2) { seen.add(o); O.push(o); } });
    if (this.wild) for (const [g, R] of [[G.world.treeSolids, 34], [G.world.solids, 16]]) g.query(D.x - R, D.z - R, D.x + R, D.z + R, (o) => { if (!seen.has(o)) { seen.add(o); O.push(o); } });
    const hw = D.spec.halfW + (this.still > 0.6 || this.rev > 0 || v < 0.6 ? 0.08 : 0.2), near = S.map((s) => O.filter((b) => { const q = (b.r || 6) + 10 + Math.hypot(b.vx || 0, b.vz || 0) * 3; return Math.abs(b.x - s.x) < q && Math.abs(b.z - s.z) < q; }));
    const free = (i, y) => { const s = S[i], Y = y * DY, x = s.x - s.uz * Y, z = s.z + s.ux * Y, t = Math.min(3, (i * DS) / Math.max(v, 3)), W = i < 3 ? D.spec.halfW : hw; let soft = 0; for (const b of near[i]) { const dx = x - b.x - (b.vx || 0) * t, dz = z - b.z - (b.vz || 0) * t, al = Math.abs(b.ux * s.ux + b.uz * s.uz), u = Math.abs(dx * b.ux + dz * b.uz), w = Math.abs(-dx * b.uz + dz * b.ux), mu = b.hl + W * (1 - al) + al, mw = b.hw + W * al + (1 - al); if (u < mu && w < mw) { if (!light.has(b)) return -1; soft = 4; continue; } if (u < mu + 1 && w < mw + 0.5) soft = 0.6; } return soft; };
    const y0 = clamp(Math.round((-(D.x - S[0].x) * S[0].uz + (D.z - S[0].z) * S[0].ux) / DY), LO, HI), p = {};
    const lim = S.map((s) => { const nr = N.nearest(s.x, s.z, 24, D.y); if (!nr) return [-2.5, 2.5]; N.pose(nr.e, 1, nr.s, 0, p); const sd = p.tx * s.ux + p.tz * s.uz >= 0 ? 1 : -1, q = (-(s.x - p.x) * p.tz + (s.z - p.z) * p.tx) * sd, h = nr.e.spec.half + (nr.flag ? -0.2 : nr.e.spec.walk ? 0.3 : 0.9) - D.spec.halfW; return [-h - q, h - q, nr.flag ? 30 : 2.5]; }); // hídon, felüljárón a korlát felé nem tervez
    let C = new Map([[y0, { c: 0, p: 0 }]]), dead = -1; const L = [C];
    for (let i = 1; i < S.length; i++) { // squeeze: álló helyzetből, keresztben állva is kiküzdi magát
      const Q = new Map(), F = new Map(), mx = i < 3 ? 1 : 2, squeeze = this.wild && i < 4 && v < 3; for (const [y, a] of C) for (let q = Math.max(LO, y - mx); q <= Math.min(HI, y + mx); q++) { let f = F.get(q); if (f === undefined) F.set(q, (f = free(i, q))); if (f < 0) { if (!squeeze) continue; f = 9; } const w = q * DY, j = q - y, c = a.c + f + Math.abs(w) * 0.05 + j * j * 0.16 + (w < lim[i][0] - 0.05 || w > lim[i][1] + 0.05 ? lim[i][2] ?? 2.5 : 0), e = Q.get(q); if (!e || e.c > c) Q.set(q, { c, p: y }); }
      if (!Q.size) { dead = i; break; } L.push(Q); C = Q;
    }
    let b = 0, bc = 1e9; for (const [y, a] of L[L.length - 1]) if (a.c < bc) { bc = a.c; b = y; } const Y = []; for (let i = L.length - 1, y = b; i >= 0; i--) { Y[i] = y; y = L[i].get(y).p; }
    if (Y.length < 2) Y.push(Y[0]); this.pl = { S, Y, at: me.d, dead: dead < 0 ? 1e9 : dead * DS, bar };
  }
}

/** Menekülési útvonal: véletlen távoli cél, lehetőleg az üldözőtől elfelé. */
export function escape(G, bot, from, back = false) {
  const { net } = G.world, d = bot.d, nr = net.nearest(d.x, d.z, 60, d.y); if (!nr) return false; const E = net.edges, sg = back ? -1 : 1, hx = Math.sin(d.h) * sg, hz = Math.cos(d.h) * sg; let best = null, bs = -1e9;
  for (let k = 0, n = 0; k < 6000 && n < 3; k++) {
    const e = E[(Math.random() * E.length) | 0], x = e.X[e.n >> 1], z = e.Z[e.n >> 1], dx = x - d.x, dz = z - d.z, l = Math.hypot(dx, dz); if (l < 700 || l > 2300 || e.len < 50 || e.cls === 'drive' || e.shut || e.works) continue;
    const ah = (dx * hx + dz * hz) / l, aw = from ? (dx * (d.x - from.x) + dz * (d.z - from.z)) / (l * (Math.hypot(d.x - from.x, d.z - from.z) || 1)) : 0; if (ah < -0.1 && k < 4000) continue;
    n++; const r = net.route({ e: nr.e, s: nr.s }, { e, s: e.len / 2 }, hx, hz); if (!r || r.pts.length < 30 || r.len > 6500) continue; const p = r.pts[Math.min(10, r.pts.length - 1)], turn = ((p.x - d.x) * hx + (p.z - d.z) * hz) / (Math.hypot(p.x - d.x, p.z - d.z) || 1), sc = ah + aw + turn * 3 + r.len / 6000; if (sc > bs) { bs = sc; best = r; }
  }
  if (!best) return false; bot.path(best.pts, best.steps); return true;
}
/** Váratlan elkanyarodás: az egyenesen előtte lévő kereszteződések egyikénél letér egy oldalsó utcába. */
export function jink(G, bot) {
  const { net } = G.world, d = bot.d, nr = net.nearest(d.x, d.z, 12, d.y); if (!nr || nr.flag) return false; const p = net.pose(nr.e, 1, nr.s, 0), hx = Math.sin(d.h), hz = Math.cos(d.h), fw = p.tx * hx + p.tz * hz; if (Math.abs(fw) < 0.9) return false;
  const safe = 9 + (d.v * d.v) / (10 * G.weather.grip), C = []; let e = nr.e, dir = fw > 0 ? 1 : -1, n = dir > 0 ? e.b : e.a, s = dir > 0 ? e.len - nr.s : nr.s;
  for (let k = 0; k < 8 && s < 190; k++) { // végig az egyenesen
    let on = null, of = 0.86; for (const q of n.edges) { if (q === e || q.shut || q.works || q.tunnel || q.cls === 'drive') continue; const t = q.a === n ? 1 : -1; if (q.ow && t < 0) continue; const i = t > 0 ? 0 : q.n, j = clamp(i + t * Math.max(1, Math.round(14 / q.ds)), 0, q.n), x = q.X[j] - q.X[i], z = q.Z[j] - q.Z[i], l = Math.hypot(x, z) || 1, f = (x * hx + z * hz) / l; if (f > of) { of = f; on = [q, t]; } else if (s > safe && f > -0.3 && f < 0.55 && q.len > 45) C.push([q, t]); }
    if (!on || C.length > 2) break; s += on[0].len; e = on[0]; n = on[1] > 0 ? e.b : e.a;
  }
  for (let k = 0; k < 2 && C.length; k++) { // az oldalutcából tovább, ameddig szabad
    const [q, t] = C.splice((Math.random() * C.length) | 0, 1)[0]; let m = q, w = t, L = q.len; for (let i = 0; i < 8 && L < 320; i++) { const v = w > 0 ? m.b : m.a, O = v.edges.filter((o) => o !== m && !o.shut && !o.works && o.cls !== 'drive' && !(o.ow && o.b === v)); if (!O.length) break; const o = O[(Math.random() * O.length) | 0]; w = o.a === v ? 1 : -1; m = o; L += o.len; }
    const r = net.route({ e: nr.e, s: nr.s }, { e: m, s: m.len / 2 }, hx, hz); if (r && r.pts.length > 12 && r.len > 170 && r.steps.some((o) => o.e === q)) { bot.path(r.pts, r.steps); return true; }
  }
  return false;
}
/** Útvonal egy ponthoz (erősítés). */
export function routeTo(G, bot, q) { const { net } = G.world, d = bot.d, a = net.nearest(d.x, d.z, 80, d.y), b = net.nearest(q.x, q.z, 80, q.y); if (!a || !b) return false; const r = net.route({ e: a.e, s: a.s }, { e: b.e, s: b.s }, Math.sin(d.h), Math.cos(d.h)); if (!r || r.pts.length < 3) return false; bot.path(r.pts, r.steps); return true; }
