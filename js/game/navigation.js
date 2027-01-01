// Navigáció: útvonaltervezés, kanyarutasítások képernyőn és beszélve, figyelmeztetések (dugó, lezárás, vonat).
import { clamp, lerp } from '../core/utils.js';

export const NAV_COLORS = { patient: 0xffb300, hospital: 0xf0453a, base: 0x1fb36b, fuel: 0xf08a1d, wash: 0x1c9fd8, eset: 0xf0453a, gyanus: 0xffb300, ors: 0x2f6fe0 };
/** A tervező elméleti menetideje és a mentő valós (lassabb, forgalmas) tempója közti szorzó. */
const PACE = 1.55;

const roundM = (d) => (d > 1000 ? Math.round(d / 100) * 100 : d > 200 ? Math.round(d / 50) * 50 : Math.max(10, Math.round(d / 10) * 10));
export const distText = (d) => { d = roundM(d); return d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : d + ' m'; };
const STEPS = [[1000, 'Egy kilométer'], [800, 'Nyolcszáz méter'], [500, 'Ötszáz méter'], [400, 'Négyszáz méter'], [300, 'Háromszáz méter'], [200, 'Kétszáz méter'], [100, 'Száz méter'], [50, 'Ötven méter']];
const KM = ['', 'egy', 'két', 'három', 'négy', 'öt'];
const PLACE = { patient: ['a sérülthöz', 'A sérült'], hospital: ['a kórházhoz', 'A kórház'], base: ['az állomásra', 'Az állomás'], fuel: ['a benzinkúthoz', 'A benzinkút'], wash: ['az autómosóhoz', 'Az autómosó'], eset: ['a helyszínre', 'A helyszín'], gyanus: ['a gyanús autóhoz', 'A gyanús autó'], ors: ['a kapitányságra', 'A kapitányság'] };
export const ALERTS = { dugo: { text: 'Dugó', say: 'Vigyázz, dugó van előtted.' }, boja: { text: 'Lezárt sáv', say: 'Vigyázz, lezárás előtted. A villamospálya le van bójázva.' }, sav: { text: 'Sávlezárás', say: 'Vigyázz, lezárt sáv előtted.' }, baleset: { text: 'Baleset', say: 'Vigyázz, baleset előtted.' }, defekt: { text: 'Lerobbant jármű', say: 'Vigyázz, álló jármű előtted.' }, vonat: { text: 'Vasúti átjáró', say: 'Vigyázz, vasúti átjáró előtted.' } };

export class Navigation {
  /** voice: beszélt hang (audio/voice.js) */
  constructor(net, voice) {
    this.net = net; this.v = voice; this.route = null; this.target = null; this.i = 0; this.info = null; this.left = 0; this.said = {}; this.offT = 0; this.alert = null; this.alerts = []; this.heard = new Map(); this.t = 0;
  }
  get voice() { return this.v.on; }
  set voice(on) { this.v.on = on; if (!on) this.v.stop(); }
  set muted(m) { this.v.muted = m; if (m) this.v.stop(); }

  /** target: {e, s, x, y, z, kind: 'patient'|'hospital'|'base'|'fuel'|'wash', name} */
  setTarget(target, pl) { this.target = target; this.said = {}; this.replan(pl); this.fresh = 2.5; }
  clear() { this.target = this.route = this.info = null; this.left = 0; }

  plan(from, to, h) {
    const nr = this.net.nearest(from.x, from.z, 700, from.y); if (!nr) return null;
    return this.net.route({ e: nr.e, s: nr.s }, { e: to.e, s: to.s }, Math.sin(h), Math.cos(h));
  }
  replan(pl) {
    const r = this.plan(pl, this.target, pl.h); this.i = 0; this.offT = 0;
    if (!r) { this.route = null; return; }
    // rávezetés az úttól a célzónáig
    const T = this.target, p = r.pts[r.pts.length - 1], n = Math.max(1, Math.ceil(Math.hypot(T.x - p.x, T.z - p.z) / 5));
    let d = p.d;
    for (let i = 1; i <= n; i++) { const t = i / n, q = { x: lerp(p.x, T.x, t), y: lerp(p.y, T.y, t), z: lerp(p.z, T.z, t), step: p.step }; const l = r.pts[r.pts.length - 1]; d += Math.hypot(q.x - l.x, q.z - l.z); q.d = d; r.pts.push(q); }
    r.len = d; this.route = r; this.said = {};
    r.turns = r.turns.filter((t) => Math.abs(t.ang) > 0.42);
  }

  update(dt, pl) {
    this.t += dt; this.fresh = Math.max(0, (this.fresh || 0) - dt);
    if (!this.target) return;
    if (!this.route) { this.offT += dt; if (this.offT > 2) this.replan(pl); return; }
    const P = this.route.pts;
    // haladás az útvonalon
    let bi = this.i, bd = Infinity;
    for (let k = Math.max(0, this.i - 8); k < Math.min(P.length, this.i + 45); k++) { const d = Math.hypot(P[k].x - pl.x, P[k].z - pl.z) + Math.abs(P[k].y - pl.y) * 0.5; if (d < bd) { bd = d; bi = k; } }
    this.i = bi;
    const toEnd = Math.hypot(this.target.x - pl.x, this.target.z - pl.z);
    if (bd > 32 && toEnd > 45) { this.offT += dt; if (this.offT > 1.1) { this.replan(pl); if (!this.fresh) this.v.say(['ujra'], 'Újratervezés.', 1); } } else this.offT = 0;
    if (!this.route) return;
    const Q = this.route.pts, me = Q[Math.min(this.i, Q.length - 1)], left = Math.max(0, this.route.len - me.d), T = this.route.turns, ni = T.findIndex((t) => t.d > me.d - 2), next = ni < 0 ? null : T[ni], then = next ? T[ni + 1] : null;
    this.left = left; this.me = me; this.eta = ((this.route.time * left) / Math.max(1, this.route.len)) * PACE;
    this.info = this._text(me, left, next, then, toEnd);
    if (!this.fresh) this._speak(me, left, next, then, toEnd, pl.speed || 0);
  }

  static kindOf(ang) {
    const a = Math.abs(ang), d = ang > 0 ? 'jobb' : 'bal';
    if (a > 2.75) return { icon: 'uturn', text: 'Fordulj vissza' };
    if (a > 2.05) return { icon: d + '-eles', text: `Fordulj élesen ${d}ra` };
    if (a > 0.8) return { icon: d, text: `Fordulj ${d}ra` };
    return { icon: d + '-enyhe', text: `Tarts ${d}ra` };
  }
  /** Kijelző: {icon, big (távolság), main (teendő), sub (utca), then (az utána jövő kanyar ikonja), dist} */
  _text(me, left, next, then, toEnd) {
    const kind = this.target.kind;
    if (toEnd < 22) return { icon: 'cel', big: 'Megérkeztél', main: { patient: 'Állj meg a sérült mellett', hospital: 'Állj meg a sürgősségi előtt', base: 'Állj be a helyedre', fuel: 'Állj a kútoszlop mellé', wash: 'Gurulj be a mosóba', eset: 'Állj meg a helyszínen', gyanus: 'Itt van a közelben', ors: 'Állj meg a kapitányság előtt' }[kind], sub: this.target.name, dist: toEnd };
    if (next) {
      const d = Math.max(0, next.d - me.d), k = Navigation.kindOf(next.ang);
      if (d < 900) return { icon: k.icon, big: d < 14 ? 'Most' : distText(d), main: k.text, sub: next.name, then: then && then.d - next.d < 110 ? Navigation.kindOf(then.ang).icon : '', dist: d };
      return { icon: 'egyenes', big: distText(d), main: 'Menj tovább egyenesen', sub: next.straightName, dist: d };
    }
    return { icon: left < 260 ? 'cel' : 'egyenes', big: distText(left), main: left < 260 ? `${PLACE[kind][1]} következik` : 'Menj tovább egyenesen', sub: this.target.name, dist: left };
  }

  // ───────── beszéd ─────────
  /** „a Váci útra” – csak ha van róla felvétel */
  _onto(name) { const k = 'u:' + name; return name && this.v.has(k) ? k : null; }
  _speak(me, left, next, then, toEnd, speed) {
    const once = (key, keys, text, rank) => { if (this.said[key]) return; if (this.v.say(keys, text, rank)) this.said[key] = 1; }, kind = this.target.kind;
    if (toEnd < 22) { once('itt', ['itt-' + kind], `Megérkeztél ${PLACE[kind][0]}.`, 3); return; }
    if (next) {
      const d = next.d - me.d, k = Navigation.kindOf(next.ang), id = Math.round(next.d), onto = this._onto(next.name), now = clamp(speed * 3.4, 26, 90);
      const tail = then && then.d - next.d < 90 && ['jobb', 'bal', 'jobb-eles', 'bal-eles'].includes(Navigation.kindOf(then.ang).icon) ? 'majd-' + (then.ang > 0 ? 'jobb' : 'bal') : null;
      if (d <= now) {
        const l = tail ? [k.icon, tail] : [k.icon + '.']; once('c' + id, l, `${k.text}.`, 3); this.said['b' + id] = this.said['a' + id] = 1;
      } else if (d < 330 && d > now + 45) {
        const s = STEPS.find(([m]) => d >= m - 12) || STEPS[6]; once('b' + id, ['d' + s[0], onto ? k.icon : k.icon + '.', onto], `${s[1]} múlva ${k.text.toLowerCase()}.`, 2);
      } else if (speed > 17 && d < 1060 && d > 620) {
        const s = STEPS.find(([m]) => d >= m - 20); once('a' + id, ['d' + s[0], onto ? k.icon : k.icon + '.', onto], `${s[1]} múlva ${k.text.toLowerCase()}.`, 1);
      } else if (d > 1150 && !this.said['k' + id]) {
        const n = clamp(Math.round(d / 1000), 1, 5); once('k' + id, ['k' + n], `Menj egyenesen ${KM[n]} kilométeren át.`, 1);
      }
    } else if (left < 230 && left > 120) once('end', ['cel-' + kind], `Kétszáz méter múlva megérkezel ${PLACE[kind][0]}.`, 2);
    else if (left > 330) once('go', ['tovabb'], 'Menj tovább egyenesen.', 0);
  }
  /** Szabad szöveg a játék eseményeihez. */
  say(keys, text, rank = 4) { this.v.say(keys, text, rank); this.fresh = Math.max(this.fresh || 0, 1.2); }

  /** list: [{kind, d, x, z}] az útvonalon előttünk lévő események, a legközelebbi elöl. */
  setAlerts(list) {
    this.alerts = list; const a = (this.alert = list.find((q) => q.d < 420) || null); if (!a) return;
    const key = a.kind + ':' + a.id; if (this.heard.get(key) > this.t - 90 || a.d < 40) return;
    if (this.v.say([a.kind], ALERTS[a.kind].say, 1)) this.heard.set(key, this.t);
  }
}
