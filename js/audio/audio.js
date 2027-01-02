// A jármű, a sziréna és a környezet hangjai valós időben szintetizálva (Web Audio API). A navigáció hangja: voice.js.
import { clamp, lerp } from '../core/utils.js';
import { sirenBuffer } from './siren.js';
import { hornBuffer, HORN_LOOP, HORN_START } from './duda.js';

export const TONES = [
  { id: 'neno', label: 'Né-nó' },
  { id: 'vijjogo', label: 'Vijjogó' },
  { id: 'gyors', label: 'Gyors' },
  { id: 'legkurt', label: 'Légkürtös' },
];

export class GameAudio {
  constructor() { this.ctx = null; this.volume = 0.8; this.muted = false; this.tone = 0; }

  /** Csak felhasználói kattintásból hívható. */
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.volume;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    this.master.connect(comp); comp.connect(c.destination);
    // zajminták
    const len = c.sampleRate * 3, mk = (f) => { const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); f(d); return b; };
    this.white = mk((d) => { for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; });
    this.brown = mk((d) => { let v = 0; for (let i = 0; i < len; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.2; } });
    // visszhang: rövid, utcai jellegű
    const ir = c.createBuffer(2, c.sampleRate * 0.9, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.4) * (i < 900 ? 0 : 1) * 0.5; } for (const e of [0.06, 0.11, 0.19]) d[((e + ch * 0.013) * c.sampleRate) | 0] += 0.5; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; this.verbIn = c.createGain(); this.verbIn.gain.value = 0.5; this.verbIn.connect(this.verb); this.verb.connect(this.master);
    // a kinti hangok a fülkében tompábbak
    this.out = c.createBiquadFilter(); this.out.type = 'lowpass'; this.out.frequency.value = 18000; this.out.connect(this.master); this.out.connect(this.verbIn);
    this._engine(); this._siren(); this._horn(); this._ambient();
  }
  noise(buf, type, f, q, dest) { const c = this.ctx, s = c.createBufferSource(); s.buffer = buf; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(dest || this.master); s.start(0, Math.random() * 2); return { g: g.gain, f: b.frequency, r: s.playbackRate }; }
  curve(k) { const n = 512, a = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; a[i] = Math.tanh(x * k) / Math.tanh(k); } return a; }
  set(p, v, t = 0.05) { if (this.ctx) p.setTargetAtTime(v, this.ctx.currentTime, t); }

  _engine() {
    const c = this.ctx, mix = c.createGain(), sh = c.createWaveShaper(), lp = c.createBiquadFilter(), g = c.createGain(); mix.gain.value = 0.9; sh.curve = this.curve(2.4); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 1.1; g.gain.value = 0;
    this.eo = [[0.5, 'sawtooth', 0.42], [1, 'sawtooth', 0.55], [1.5, 'square', 0.12], [2.01, 'triangle', 0.3]].map(([m, type, a]) => { const o = c.createOscillator(), q = c.createGain(); o.type = type; o.frequency.value = 26 * m; q.gain.value = a; o.connect(q); q.connect(mix); o.start(); return { o, m }; });
    // dízelkopogás: a gyújtás ütemében modulált zaj
    const kn = c.createBufferSource(); kn.buffer = this.white; kn.loop = true; const kb = c.createBiquadFilter(); kb.type = 'bandpass'; kb.frequency.value = 1500; kb.Q.value = 0.8; const kg = c.createGain(); kg.gain.value = 0; const lfo = c.createOscillator(); lfo.type = 'sawtooth'; const lg = c.createGain(); lg.gain.value = 0.06; lfo.connect(lg); lg.connect(kg.gain); kn.connect(kb); kb.connect(kg); kg.connect(g); lfo.start(); kn.start(); this.eo.push({ o: lfo, m: 1 }); this.knock = kg.gain;
    mix.connect(sh); sh.connect(lp); lp.connect(g); g.connect(this.master); this.eg = g.gain; this.ef = lp.frequency;
    this.road = this.noise(this.brown, 'lowpass', 420, 0.5); this.skid = this.noise(this.white, 'bandpass', 1150, 5); this.skid2 = this.noise(this.white, 'bandpass', 1720, 8); this.gravel = this.noise(this.brown, 'bandpass', 700, 0.7);
  }
  /** A sziréna saját útvonala: a fülkében tompább, kint éles; a minták az első bekapcsoláskor készülnek el. */
  _siren() {
    const c = this.ctx; this.sLow = c.createBiquadFilter(); this.sLow.type = 'lowpass'; this.sLow.frequency.value = 15000; this.sLow.Q.value = 0.4;
    this.sLow.connect(this.master); this.sLow.connect(this.verbIn); this.sBuf = {}; this.sNode = null;
    // a leggyakoribb hangot már induláskor, a többit üresjáratban számolja ki
    TONES.forEach((t, i) => setTimeout(() => { this.sBuf[t.id] ||= sirenBuffer(c, t.id); }, 60 + i * 700));
  }
  _sirenPlay(on) {
    const c = this.ctx, t = c.currentTime, id = TONES[this.tone].id;
    if (this.sNode && (!on || this.sNode.id !== id)) { const { s, g } = this.sNode; g.gain.setTargetAtTime(0, t, 0.022); s.stop(t + 0.2); this.sNode = null; }
    if (on && !this.sNode) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.sBuf[id] ||= sirenBuffer(c, id); s.loop = true; g.gain.setValueAtTime(0, t); s.connect(g); g.connect(this.sLow); s.start(t + 0.01); this.sNode = { s, g, id }; }
  }
  /** A duda saját útvonala: a fülkében is erőteljes, csak tompább. Kétféle szakasz: indulás, majd ismétlődő kitartás. */
  _horn() {
    const c = this.ctx; this.hLow = c.createBiquadFilter(); this.hLow.type = 'lowpass'; this.hLow.frequency.value = 14000; this.hLow.Q.value = 0.4; this.hLow.connect(this.master); this.hLow.connect(this.verbIn); this.hBuf = {}; this.hNode = null;
    ['mento', 'auto', 'kicsi', 'nagy'].forEach((k, i) => setTimeout(() => this._hornBuf(k), 30 + i * 420));
  }
  _hornBuf(k) { return (this.hBuf[k] ||= hornBuffer(this.ctx, k)); }
  _hornSrc(k, dest, rate = 1) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this._hornBuf(k); s.loop = true; s.loopStart = HORN_START; s.loopEnd = HORN_START + HORN_LOOP; s.playbackRate.value = rate; s.connect(g); g.connect(dest); return { s, g: g.gain }; }
  _hornPlay(on, inn) {
    const t = this.ctx.currentTime, v = inn ? 0.5 : 0.46;
    if (!on && this.hNode) { const { s, g, t0 } = this.hNode, e = Math.max(t, t0 + 0.09); g.setValueAtTime(v, e); g.setTargetAtTime(0, e, 0.02); s.stop(e + 0.25); this.hNode = null; } // a legrövidebb koppintás is megszólal
    if (on && !this.hNode) { const h = (this.hNode = this._hornSrc('mento', this.hLow)); h.t0 = t; h.g.setValueAtTime(v, t); h.s.start(t); }
  }
  _ambient() {
    this.rain = this.noise(this.white, 'highpass', 1800, 0.4); this.rainRoof = this.noise(this.white, 'bandpass', 620, 0.8); this.wind = this.noise(this.brown, 'bandpass', 260, 0.8); this.city = this.noise(this.brown, 'lowpass', 180, 0.4);
  }

  /** A menekülő autó motorja és gumija: távolság, irány és közeledés szerint. */
  _rival(q) {
    const c = this.ctx; if (!q && !this.rv) return;
    if (!this.rv) { const g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), lp = c.createBiquadFilter(), sh = c.createWaveShaper(), mix = c.createGain(); g.gain.value = 0; mix.gain.value = 0.8; sh.curve = this.curve(2); lp.type = 'lowpass'; lp.frequency.value = 900; const O = [[0.5, 'sawtooth', 0.5], [1, 'sawtooth', 0.6], [2, 'triangle', 0.3]].map(([m, t, a]) => { const o = c.createOscillator(), k = c.createGain(); o.type = t; o.frequency.value = 30 * m; k.gain.value = a; o.connect(k); k.connect(mix); o.start(); return { o, m }; }); mix.connect(sh); sh.connect(lp); lp.connect(g); g.connect(p); p.connect(this.out); this.rv = { g: g.gain, p: p.pan, f: lp.frequency, O, s: this.noise(this.white, 'bandpass', 1250, 6, p) }; }
    const R = this.rv; if (!q) { this.set(R.g, 0, 0.1); this.set(R.s.g, 0, 0.1); return; } const k = 11 / (11 + q.dist), near = k * k; for (const { o, m } of R.O) this.set(o.frequency, Math.max(20, (q.rpm * 1000 / 30) * m * clamp(q.dop, 0.85, 1.15)), 0.04);
    this.set(R.g, (0.1 + q.throttle * 0.16) * near * 1.6, 0.06); this.set(R.f, 350 + q.rpm * 260 + q.throttle * 900, 0.08); this.set(R.s.g, clamp(q.slip, 0, 1) * 0.3 * near, 0.05); if (R.p) this.set(R.p, clamp((-q.dx * Math.cos(q.h) + q.dz * Math.sin(q.h)) / (q.dist + 4), -0.85, 0.85), 0.06);
  }

  update(dt, s) {
    if (!this.ctx) return; const pet = s.sport ? 1 : 0; this._rival(s.running ? s.rival : null);
    const f = Math.max(18, (s.rpm * 1000) / 60 * 2 * 0.5 * 2); // négyhengeres gyújtásfrekvencia
    for (const { o, m } of this.eo) this.set(o.frequency, f * m, 0.03);
    const inn = s.cockpit ? 1 : 0;
    this.set(this.eg, s.running ? (0.1 + s.throttle * 0.13 + s.rpm * 0.012) * lerp(1, 0.85, inn) : 0, 0.08); this.set(this.ef, pet ? 260 + s.rpm * 270 + s.throttle * 950 - inn * 160 : 190 + s.rpm * 170 + s.throttle * 480 - inn * 90, 0.08); this.set(this.knock, pet ? 0.006 : 0.05 + s.throttle * 0.05, 0.1); // a benzines járőrkocsi élesebben szól, a dízel mentő kopog
    const sp = Math.min(1, s.speed / 36);
    this.set(this.road.g, sp * sp * 0.34 + sp * 0.07); this.set(this.road.f, 240 + sp * 900 + s.wet * 700);
    const sq = clamp(s.slip, 0, 1) * (s.ground || s.snow > 0.5 ? 0.15 : 1); this.set(this.skid.g, sq * 0.16, 0.04); this.set(this.skid2.g, sq * 0.09, 0.04); this.set(this.skid.f, 980 + s.speed * 14, 0.05); this.set(this.gravel.g, s.ground ? Math.min(0.4, s.speed * 0.03) : 0, 0.06);
    this.set(this.out.frequency, inn ? 1500 : 18000, 0.08); this.set(this.verbIn.gain, s.tunnel ? 1.5 : s.city ? 0.5 : 0.12, 0.2);
    // sziréna
    this.set(this.sLow.frequency, inn ? 1900 : 15000, 0.08); this._sirenPlay(!!s.siren); if (this.sNode) this.set(this.sNode.g.gain, inn ? 0.5 : 0.42, 0.012);
    this.set(this.hLow.frequency, inn ? 3400 : 14000, 0.08); this._hornPlay(!!s.horn, inn);
    const t = this.ctx.currentTime, gust = 0.6 + 0.4 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 1), out = s.tunnel ? 0.12 : 1;
    this.set(this.rain.g, s.rain * 0.05 * out * lerp(1, 0.35, inn), 0.3); this.set(this.rainRoof.g, s.rain * out * lerp(0.03, 0.17, inn), 0.3);
    if (s.wash || s.pump || this.svc) { this.svc ||= [this.noise(this.white, 'bandpass', 900, 0.5), this.noise(this.brown, 'bandpass', 150, 2.5)]; const q = 0.7 + 0.3 * Math.sin(t * 13); this.set(this.svc[0].g, s.wash ? 0.16 * q : s.pump ? 0.018 : 0, 0.1); this.set(this.svc[1].g, s.wash ? 0.4 : s.pump ? 0.32 : 0, 0.1); }
    this.set(this.wind.g, out * (s.wind * 0.5 * gust + sp * sp * 0.22), 0.2); this.set(this.wind.f, 200 + gust * 160 + sp * 380, 0.3); this.set(this.city.g, s.city ? 0.07 : 0.02, 0.5);
  }

  // ───────── egyszeri hangok ─────────
  env(g, a, d, v) { const t = this.ctx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  spot(dx, dz, h, ref = 14) { // távolság és irány szerinti hangerő
    const c = this.ctx, d = Math.hypot(dx, dz), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), g = c.createGain(); g.gain.value = ref / (ref + d * 1.3); if (p.pan) p.pan.value = clamp((-dx * Math.cos(h) + dz * Math.sin(h)) / (d + 4), -0.9, 0.9); g.connect(p); p.connect(this.out); return g;
  }
  crash(speed) {
    if (!this.ctx) return; const c = this.ctx, v = clamp(speed / 14, 0.08, 1), t = c.currentTime;
    for (const [type, f, q, d, a] of [['lowpass', 260, 0.7, 0.35, 0.9], ['bandpass', 1900, 0.6, 0.22, 0.5], ['highpass', 4200, 0.7, 0.5, speed > 6 ? 0.22 : 0.02]]) { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.white; b.type = type; b.frequency.value = f; b.Q.value = q; this.env(g, 0.004, d * (0.6 + v), a * v); s.connect(b); b.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 1.2); }
    const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.2); this.env(g, 0.004, 0.26, 0.8 * v); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.4);
  }
  /** Kátyú vagy fekvőrendőr: tompa dobbanás a futóműből, erősebb ütésnél megzörren a felszerelés. */
  thump(k) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, v = clamp(k, 0.1, 1), o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12); this.env(g, 0.004, 0.16, 0.75 * v); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.3);
    for (const [type, f, q, d, a, w] of [['lowpass', 340, 0.8, 0.12, 0.55, 0], ['bandpass', 2600, 1.4, 0.16, v > 0.45 ? 0.1 : 0, 0.05]]) { if (!a) continue; const s = c.createBufferSource(), b = c.createBiquadFilter(), e = c.createGain(); s.buffer = this.white; b.type = type; b.frequency.value = f; b.Q.value = q; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a * v, t + w + 0.004); e.gain.exponentialRampToValueAtTime(0.0005, t + w + d); s.connect(b); b.connect(e); e.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.5); }
  }
  carHorn(dx, dz, h, type) {
    if (!this.ctx) return; const t = this.ctx.currentTime, dst = this.spot(dx, dz, h), big = ['bus', 'truck', 'semi'].includes(type), L = 0.22 + Math.random() * 0.7, n = Math.random() < 0.4 ? 2 : 1, len = n > 1 ? L * 0.6 : L, rate = 0.94 + Math.random() * 0.13;
    for (let k = 0; k < n; k++) { const s = t + 0.01 + k * (len + 0.12), q = this._hornSrc(big ? 'nagy' : type === 'city' || type === 'hatch' ? 'kicsi' : 'auto', dst, rate); q.g.setValueAtTime(0.42, s); q.g.setTargetAtTime(0, s + len, 0.018); q.s.start(s); q.s.stop(s + len + 0.2); }
  }
  tramBell(dx, dz, h) {
    if (!this.ctx) return; const c = this.ctx, dst = this.spot(dx, dz, h, 22);
    for (let k = 0; k < 4; k++) for (const [m, a] of [[1, 0.2], [2.76, 0.1], [5.4, 0.05]]) { const o = c.createOscillator(), g = c.createGain(), s = c.currentTime + k * 0.17; o.frequency.value = 1180 * m; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(a, s + 0.003); g.gain.exponentialRampToValueAtTime(0.0005, s + 0.5); o.connect(g); g.connect(dst); o.start(s); o.stop(s + 0.55); }
  }
  /** Vasúti átjáró harangja és a vonat zaja/kürtje. */
  crossBell(dx, dz, h) {
    if (!this.ctx) return; const c = this.ctx, dst = this.spot(dx, dz, h, 20), s = c.currentTime;
    for (const [m, a, d] of [[1, 0.16, 0.42], [1.51, 0.08, 0.3], [2.71, 0.09, 0.22], [4.3, 0.05, 0.12]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 890 * m; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(a, s + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, s + d); o.connect(g); g.connect(dst); o.start(s); o.stop(s + d + 0.03); }
  }
  trainHorn(dx, dz, h) {
    if (!this.ctx) return; const c = this.ctx, dst = this.spot(dx, dz, h, 60), t = c.currentTime;
    for (const [f, at, d] of [[370, 0, 0.9], [494, 0.02, 0.88], [370, 1.15, 0.5], [494, 1.17, 0.48]]) { const o = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain(), s = t + at; o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.96, s); o.frequency.linearRampToValueAtTime(f, s + 0.06); b.type = 'bandpass'; b.frequency.value = 1100; b.Q.value = 0.6; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.22, s + 0.05); g.gain.setValueAtTime(0.22, s + d - 0.08); g.gain.linearRampToValueAtTime(0, s + d); o.connect(b); b.connect(g); g.connect(dst); o.start(s); o.stop(s + d + 0.02); }
  }
  train(dist, speed) { if (!this.ctx) return; this.rail ||= [this.noise(this.brown, 'lowpass', 320, 0.7, this.out), this.noise(this.white, 'bandpass', 2300, 1.2, this.out)]; const k = dist < 260 ? Math.pow(22 / (22 + dist), 1.3) * Math.min(1, speed / 16) : 0; this.set(this.rail[0].g, k * 1.1, 0.1); this.set(this.rail[1].g, k * 0.09, 0.1); }
  notes(list, type = 'sine', v = 0.16) { if (!this.ctx) return; const c = this.ctx; for (const [f, at, d] of list) { const o = c.createOscillator(), g = c.createGain(), s = c.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + 0.012); g.gain.setValueAtTime(v, s + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0008, s + d); o.connect(g); g.connect(this.master); o.start(s); o.stop(s + d + 0.02); } }
  pager() { const l = []; for (let k = 0; k < 3; k++) { l.push([988, k * 0.42, 0.13], [1318, k * 0.42 + 0.14, 0.2]); } this.notes(l, 'square', 0.055); }
  pickup() { this.notes([[523, 0, 0.16], [659, 0.12, 0.16], [784, 0.24, 0.3]]); }
  success() { this.notes([[523, 0, 0.2], [659, 0.13, 0.2], [784, 0.26, 0.2], [1047, 0.39, 0.6]]); this.notes([[262, 0.39, 0.7], [392, 0.39, 0.7]], 'triangle', 0.12); }
  fail() { this.notes([[392, 0, 0.35], [330, 0.32, 0.35], [262, 0.64, 0.9]], 'triangle', 0.2); }
  /** Az irányjelző reléje: be- és kikapcsoláskor más a kattanás. */
  relay(on) { this.notes([[on ? 1500 : 1050, 0, 0.018]], 'square', 0.035); }
  caution() { this.notes([[880, 0, 0.14], [660, 0.17, 0.24]], 'triangle', 0.22); }
  click() { this.notes([[1900, 0, 0.025]], 'square', 0.03); }
  wiper() { if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.white; b.type = 'bandpass'; b.Q.value = 2; b.frequency.setValueAtTime(420, c.currentTime); b.frequency.linearRampToValueAtTime(760, c.currentTime + 0.3); this.env(g, 0.08, 0.3, 0.05); s.connect(b); b.connect(g); g.connect(this.master); s.start(0, Math.random()); s.stop(c.currentTime + 0.45); }
  setVolume(v) { this.volume = v; if (this.ctx) this.set(this.master.gain, this.muted ? 0 : v, 0.04); }
  mute(m) { this.muted = m; this.setVolume(this.volume); }
  pause(p) { if (this.ctx) (p ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
}
