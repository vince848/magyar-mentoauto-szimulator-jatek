// Betegellátás szállítás közben: hátul a mentőápoló szól, ha a beteg rosszabbul lesz, a játékos választja ki az ellátást.
import { clamp } from '../core/utils.js';

/** Az öt ellátás, a billentyűk sorrendjében (1–5). */
export const TREAT = [
  { id: 'oxigen', name: 'Oxigén', icon: 'i-oxygen', done: 'Megkapta az oxigént' },
  { id: 'infuzio', name: 'Infúzió', icon: 'i-drip', done: 'Bekötve az infúzió' },
  { id: 'gyogyszer', name: 'Gyógyszer', icon: 'i-pill', done: 'Beadva a gyógyszer' },
  { id: 'kotes', name: 'Kötés, sín', short: 'Kötés', icon: 'i-bandage', done: 'Rendben a kötés' },
  { id: 'defi', name: 'Defibrillátor', short: 'Defi', icon: 'i-defi', done: 'Újra ver a szíve!' },
];
/** Tünetek: t = a megfelelő ellátás. A hangfelvétel kulcsa: 'e:' + név. */
export const SYMPTOMS = {
  oxigen: { t: 'oxigen', text: 'Esik az oxigénszintje' }, fullad: { t: 'oxigen', text: 'Nehezen kap levegőt' },
  nyomas: { t: 'infuzio', text: 'Leesett a vérnyomása' }, szed: { t: 'infuzio', text: 'Szédül, kiszáradt' },
  fajdalom: { t: 'gyogyszer', text: 'Erős fájdalmai vannak' }, laz: { t: 'gyogyszer', text: 'Felszökött a láza' }, mellkas: { t: 'gyogyszer', text: 'Erősödik a mellkasi fájdalma' }, torok: { t: 'gyogyszer', text: 'Tovább duzzad a torka' },
  verzes: { t: 'kotes', text: 'Átvérzett a kötése' }, sin: { t: 'kotes', text: 'Elmozdult a sín' },
  sziv: { t: 'defi', text: 'Leállt a szíve!', crit: true },
};
const INJURY = ['verzes', 'fajdalom', 'nyomas', 'sin', 'oxigen'];
/** Mi fordulhat elő az egyes eseteknél. heart: ekkora eséllyel áll le egyszer a szíve. */
const BY_CASE = {
  'Mellkasi fájdalom': { list: ['mellkas', 'oxigen', 'nyomas'], heart: 0.45 }, 'Eszméletvesztés': { list: ['nyomas', 'oxigen', 'fullad'], heart: 0.4 }, 'Közúti baleset': { list: INJURY, heart: 0.2 },
  'Légzési nehézség': { list: ['fullad', 'oxigen'] }, 'Allergiás reakció': { list: ['torok', 'fullad', 'nyomas'] }, 'Rollerbaleset': { list: ['verzes', 'fajdalom', 'nyomas'] }, 'Kerékpáros baleset': { list: ['sin', 'fajdalom', 'verzes'] },
  'Esés létráról': { list: ['fajdalom', 'nyomas', 'oxigen'] }, 'Elesett idős ember': { list: ['sin', 'fajdalom', 'nyomas'] }, 'Vajúdó kismama': { list: ['oxigen', 'nyomas', 'szed'] }, 'Hőguta': { list: ['szed', 'laz'] }, 'Bokatörés': { list: ['sin', 'fajdalom'] },
  'Lázgörcs': { list: ['laz', 'oxigen'] }, 'Leesett a mászókáról': { list: ['sin', 'fajdalom'] },
};
export const CARE = { time: 18, critTime: 15, hint: 8, first: [16, 26], gap: [34, 58], max: 4, pay: 500, points: 15 };

const rnd = ([a, b]) => a + Math.random() * (b - a);

export class Care {
  /** hooks.event(név, adat): 'care' új tünet, 'careOk', 'careBad' rossz választás, 'careMiss' lejárt az idő. */
  constructor(career, hooks) { this.career = career; this.hooks = hooks; this.cur = null; this.job = null; }
  /** Új beteg a kocsiban. */
  start(job) {
    const c = BY_CASE[job.title] || { list: INJURY }; job.care = { all: 0, ok: 0 }; this.job = job; this.cur = null; this.last = ''; this.list = c.list; this.wait = rnd(CARE.first);
    this.heartAt = Math.random() < (c.heart || 0) ? 1 + Math.floor(Math.random() * 3) : -1; // hányadik tünet legyen a szívmegállás
  }
  stop() { this.cur = null; this.job = null; }
  /** left: hátralévő út méterben; busy: épp átadás van vagy megérkeztünk. */
  update(dt, left, busy) {
    const j = this.job; if (!j) return; if (busy) { this.cur = null; return; } // a kórháznál már az orvosok veszik át
    const c = this.cur;
    if (c) {
      c.t += dt; c.lock = Math.max(0, c.lock - dt); c.hint = c.t > (this.career.stat.care < 3 ? 1.5 : CARE.hint); // az első beteg(ek)nél hamar megmutatja a jó gombot
      if (c.t >= c.T) { this._end(); j.cond = Math.max(4, j.cond - (c.crit ? 28 : 11)); this.hooks.event('careMiss', c); }
      return;
    }
    if (j.care.all >= CARE.max || left < 350) return; if ((this.wait -= dt) > 0) return;
    const n = j.care.all, id = n === this.heartAt ? 'sziv' : this._pick(), s = SYMPTOMS[id]; this.last = id; j.care.all++;
    this.cur = { id, text: s.text, crit: !!s.crit, need: s.t, t: 0, T: s.crit ? CARE.critTime : CARE.time, lock: 0, wrong: [], hint: false }; this.hooks.event('care', this.cur);
  }
  _pick() { const L = this.list.filter((q) => q !== this.last); return L[Math.floor(Math.random() * L.length)]; }
  _end() { this.cur = null; this.wait = rnd(CARE.gap); }
  /** Az i. ellátás (0–4) kiválasztása. */
  give(i) {
    const c = this.cur, j = this.job, tr = TREAT[i]; if (!c || !tr) return false; if (c.lock > 0 || c.wrong.includes(tr.id)) return true;
    if (tr.id !== c.need) { c.wrong.push(tr.id); c.lock = 0.8; j.cond = Math.max(4, j.cond - 3); this.hooks.event('careBad', c); return true; }
    j.care.ok++; j.cond = clamp(j.cond + (c.crit ? 6 : 8), 0, 100); this.career.cared(); this._end(); this.hooks.event('careOk', { ...c, treat: tr }); return true;
  }
}
