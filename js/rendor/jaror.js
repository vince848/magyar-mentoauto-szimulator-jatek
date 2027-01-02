// Járőrszolgálat: gyanús autók a forgalomban, igazoltatás, üldözés, erősítés, riasztások, előállítás a kapitányságra.
import * as THREE from 'three';
import { LEG, Missions } from '../game/missions.js';
import { buildScene, NEED } from '../game/helyszin.js';
import { person } from '../game/people.js';
import { S as SIG } from '../world/signals.js';
import { Bot, bump, escape, jink, routeTo } from './vezeto.js';
import { guest } from './rendorauto.js';
import { Closures } from './utzar.js';
import { newPlate, plateOf } from './rendszam.js';
import { clamp, lerp, makeOBB } from '../core/utils.js';
void SIG;

const pick = (a) => a[(Math.random() * a.length) | 0], rnd = (a, b) => a + Math.random() * (b - a), chance = (p) => Math.random() < p;
const NAMES = [0xeff1f1, 'fehér', 0xd9dcdc, 'világosszürke', 0xb4babe, 'ezüst', 0x80868b, 'szürke', 0x565d63, 'sötétszürke', 0x1a1d21, 'fekete', 0x0e0f11, 'fekete', 0x234a80, 'sötétkék', 0x3a78b5, 'kék', 0x94161d, 'bordó', 0xc0181e, 'piros', 0x3f5c49, 'sötétzöld', 0x2f7d32, 'zöld', 0xa89c86, 'bézs', 0x6e452c, 'barna', 0xc9601f, 'narancssárga', 0xffc400, 'sárga'];
/** A legközelebbi köznapi színnév. */
export const colorName = (c) => { let b = '', bd = 1e9; for (let i = 0; i < NAMES.length; i += 2) { const k = NAMES[i], d = ((k >> 16) - (c >> 16)) ** 2 + (((k >> 8) & 255) - ((c >> 8) & 255)) ** 2 + ((k & 255) - (c & 255)) ** 2; if (d < bd) { bd = d; b = NAMES[i + 1]; } } return b; };
export const TYPE = { sedan: 'szedán', hatch: 'ferdehátú', estate: 'kombi', suv: 'városi terepjáró', city: 'kisautó', van: 'furgon', taxi: 'taxi', offroad: 'terepjáró', pickup: 'pickup', coupe: 'kupé', super: 'sportautó' };
export const describe = (c) => (c.type === 'taxi' ? 'sárga taxi' : `${colorName(c.color)} ${TYPE[c.type] || 'autó'}`);
const LAST = ['Kovács', 'Szabó', 'Tóth', 'Varga', 'Kiss', 'Molnár', 'Németh', 'Farkas', 'Balogh', 'Papp', 'Takács', 'Juhász', 'Mészáros', 'Simon', 'Fekete', 'Szűcs', 'Hegedűs', 'Oláh'], MEN = ['Gábor', 'Zoltán', 'Péter', 'Attila', 'László', 'Tamás', 'Balázs', 'Dániel', 'Krisztián', 'Norbert', 'Ádám', 'Márk'], WOMEN = ['Katalin', 'Éva', 'Anna', 'Zsófia', 'Réka', 'Judit', 'Eszter', 'Nóra', 'Petra', 'Ágnes'];

/** Mit látni a gyanús autón, és milyen eséllyel menekül el. */
export const SUS = {
  gyors: { name: 'gyorshajtás', flee: 0.16 }, piros: { name: 'áthajtás a piroson', flee: 0.18 }, ittas: { name: 'kacsázó, bizonytalan vezetés', flee: 0.35 }, sotet: { name: 'kivilágítatlan autó', flee: 0.08 }, lopott: { name: 'körözött jármű', flee: 0.82 },
};
/** Riasztások. run: menekülő autó; drunk: bejelentett kacsázó autó; fight: verekedés; scene: baleseti helyszín. */
const CALLS = [
  { k: 3, title: 'Rablás', d: 'a tettesek autóval menekülnek', run: 1, sev: 3, types: ['sedan', 'suv', 'estate', 'coupe'] }, { k: 2, title: 'Autólopás', d: 'most hajtottak el vele', run: 1, sev: 2, types: ['suv', 'coupe', 'super', 'sedan'] }, { k: 2, title: 'Cserbenhagyás', d: 'gázolás után elhajtott a helyszínről', run: 1, sev: 3, types: ['hatch', 'sedan', 'van'] },
  { k: 2, title: 'Ittas vezető', d: 'bejelentés: egy autó kacsázik az úton', drunk: 1, sev: 2 }, { k: 2, title: 'Verekedés', d: 'két férfi verekszik az utcán', fight: 1, sev: 2 },
  { k: 1, title: 'Közúti baleset', d: 'két autó összeütközött, a helyszínt biztosítani kell', scene: 'karambol', who: '38 éves férfi', sev: 2 }, { k: 1, title: 'Közúti baleset', d: 'felborult egy autó, a helyszínt biztosítani kell', scene: 'borult', who: '35 éves nő', sev: 2 },
];
const COP = { top: 0x1c2b4a, pants: 0x18233c, cap: 0x14203a, hair: 0x2a1d15, long: true }, COP2 = { top: 0xd9e021, pants: 0x18233c, cap: 0xf1f3f2, hair: 0x2a1d15, vest: true };

export const LOST = 30; // ennyi mp után szökik el, ha messze lemaradsz
export const HOLD = 15; // ennyi ideig kell a menekülőt bekerítve tartani (mp)
const WHY = ['rablás után hajtott el', 'lopott autóval menekül', 'gázolás után továbbhajtott', 'nem állt meg az ellenőrzésnél'];

/** Egy lépésenként mozgó alak: pontok között sétál. */
class Walk {
  constructor(fig, pts, v = 1.7) { this.f = fig; this.P = pts; this.v = v; this.i = 0; this.done = false; fig.visible = true; this._at(pts[0]); }
  _at(p) { this.f.position.set(p[0], p[1], p[2]); }
  update(dt) {
    const f = this.f, q = this.P[this.i + 1]; if (!q) { this.done = true; f.position.y = this.P[this.P.length - 1][1]; f.arms[0].rotation.x = f.arms[1].rotation.x = 0; return; }
    const dx = q[0] - f.position.x, dz = q[2] - f.position.z, l = Math.hypot(dx, dz), m = this.v * dt; if (l <= m) { this._at(q); this.i++; return; }
    f.position.x += (dx / l) * m; f.position.z += (dz / l) * m; f.position.y += (q[1] - f.position.y) * Math.min(1, m / l); f.rotation.y = Math.atan2(dx, dz); this.t = (this.t || 0) + dt; const s = Math.sin(this.t * 7); f.arms[0].rotation.x = s * 0.5; f.arms[1].rotation.x = -s * 0.5; f.position.y += 0; f.children[f.children.length - 1].position.y = Math.abs(s) * 0.025;
  }
}

export class Patrol extends Missions {
  constructor(G, hooks) {
    super(G.scene, G.world, G.nav, G.eco, hooks, G.traffic, G.career); this.G = G; this.reach = { bp: [600, 2300], near: [900, 3600], far: [2600, 7500], local: [900, 3600] };
    this.front = null; this.target = null; this.runner = null; this.units = []; this.parked = []; this.strip = null; this.bolo = null; this.boloT = 25; this.susT = 2; this.prisoner = null; this.card = null; this.tags = []; this.sum = 0; this.run = 0;
    const g = new THREE.ConeGeometry(0.42, 0.8, 4); g.rotateX(Math.PI); this.arrow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff3b30, fog: false, transparent: true, opacity: 0.92 })); this.arrow.visible = false; G.scene.add(this.arrow); // jelölő a keresett autó fölött
    this.close = new Closures(G); this.cop = person(COP2); this.cop.visible = false; this.thief = null; G.scene.add(this.cop);
  }
  _key() { return 'rendor-rekord'; }
  get free() { return this.state === 'base' || this.state === 'done' || this.state === 'toBase'; }
  get locked() { return !this.free; }
  get still() { return ['walk', 'card', 'back', 'back2', 'arrest', 'loading'].includes(this.state); }
  crash() { if (this.locked) this.pen = (this.pen || 0) + 10; } fine(p) { this.pen = (this.pen || 0) + p; }

  // ───────── gyanús autók ─────────
  _ok(c) { return !c.big && c.type !== 'taxi' && !c.sus && !c.cmd && !c.seen && !c.tr && c.seg.k === 0 && c.hit <= 0; }
  flag(c, k) {
    c.sus = k; c.obs = {}; if (k === 'gyors') { c.hurry = rnd(1.6, 1.85); c.am = 3.4; c.mood = 'polite'; } if (k === 'piros') { c.bolt = true; c.hurry = 1.15; c.mood = 'polite'; } if (k === 'ittas') { c.weave = rnd(0.5, 0.7); c.hurry = rnd(0.75, 0.95); c.mood = 'polite'; } if (k === 'sotet') c.dark = true;
  }
  _seed(pl) {
    const T = this.traffic, D = (c) => Math.hypot(c.x - pl.x, c.z - pl.z); let n = 0; for (const c of T.cars) if (c.sus && !c.seen && D(c) < 330) n++; if (n >= 3) return;
    const L = T.cars.filter((c) => this._ok(c) && D(c) > 70 && D(c) < 300); if (!L.length) return; const night = this.G.weather.night > 0.3 || this.G.opt.weather !== 'tiszta', r = Math.random(); this.flag(pick(L), night && r < 0.25 ? 'sotet' : r < 0.55 ? 'gyors' : r < 0.78 ? 'piros' : 'ittas');
  }
  /** Körözött autó a közelben: a rádió bemondja a leírását. */
  _bolo(dt, pl) {
    const b = this.bolo; if (b) { if (b.c.cmd || b.c.seen || !this.traffic.cars.includes(b.c)) { if (!b.c.cmd && !b.c.seen && !this.runner) this.hooks.event('boloOut', b); this.bolo = null; this.boloT = rnd(50, 90); } return; }
    if ((this.boloT -= dt) > 0) return; this.boloT = 6; const L = this.traffic.cars.filter((c) => { const d = Math.hypot(c.x - pl.x, c.z - pl.z); return this._ok(c) && d > 90 && d < 280 && !this.traffic._seen(c.x, c.z, pl); }); if (!L.length) return;
    const c = pick(L); c.sus = 'lopott'; c.obs = {}; c.keep = true; this.bolo = { c, text: describe(c), plate: plateOf(c) }; this.hooks.event('bolo', this.bolo);
  }

  /** Az előttünk haladó autó: rá vonatkozik a radar, a lekérdezés és a megállítás. */
  _front(dt, pl) {
    const s = Math.sin(pl.h), q = Math.cos(pl.h), sc = (c) => { const dx = c.x - pl.x, dz = c.z - pl.z, f = dx * s + dz * q, l = Math.abs(dx * q - dz * s); return f < 2 || f > 62 || l > 3.6 + f * 0.1 || Math.sin(c.hd) * s + Math.cos(c.hd) * q < 0.3 || Math.abs(c.y - pl.y) > 4 || c.big || c.tr ? 1e9 : f + l * 4; };
    let b = null, bd = 1e9; for (const c of this.traffic.cars) { if (Math.abs(c.x - pl.x) > 64 || Math.abs(c.z - pl.z) > 64 || c.towed) continue; const d = sc(c); if (d < bd) { bd = d; b = c; } }
    const o = this.front; if (b !== o) { if (o && this.traffic.cars.includes(o) && !o.towed && (this.holdT = (this.holdT ?? 1.2) - dt) > 0 && sc(o) < 1e9 && bd > sc(o) - 10) return; if (!b && o && (this.holdT -= dt) > 0 && this.traffic.cars.includes(o)) return; this.front = b; this.ask = null; this.overT = 0; } this.holdT = 1.2;
    const c = this.front; if (!c) return; c.near = (c.near || 0) + dt; const O = (c.obs ||= {}), lim = Math.round((c.seg.k ? 14 : c.seg.e.spec.speed) * 0.36) * 10; this.lim = lim; const v = c.v * 3.6;
    this.overT = v > lim * 1.15 + 5 && c.seg.k === 0 ? (this.overT || 0) + dt : 0; if (this.overT > 0.8 && !c.cmd) O.gyors = Math.max(O.gyors || 0, Math.round(v)); O.lim = O.gyors ? lim : O.lim;
    if (c.weave && c.v > 4 && (c.wobT = (c.wobT || 0) + dt) > 3.5) O.ittas = 1; if (c.dark) O.sotet = 1;
  }
  /** Amit az utcán látunk: a piroson áthajtó a közelben. */
  _watch(pl) { const T = this.traffic; for (const c of T.cars) if (c.ranRed && T.t - c.ranRed < 4 && !(c.obs || {}).piros && Math.hypot(c.x - pl.x, c.z - pl.z) < 95) { (c.obs ||= {}).piros = 1; this.hooks.event('red', c); } }
  /** Rendszám lekérdezése (I). */
  query() { const c = this.front; if (!c || this.ask || this.still) return false; this.ask = { c, t: 1.5 }; return true; }
  _ask(dt) { const a = this.ask; if (!a || a.r) return; if ((a.t -= dt) > 0) return; const d = this.dossier(a.c); a.r = d.stolen ? 'LOPOTT JÁRMŰ' : d.wanted ? 'KÖRÖZÖTT TULAJDONOS' : d.mot ? 'Lejárt műszaki vizsga' : 'Nincs rá adat, rendben'; a.bad = d.stolen || d.wanted ? 2 : d.mot ? 1 : 0; (a.c.obs ||= {}).db = a.r; this.hooks.event('asked', a); }

  /** Az autó és a vezető adatai; az első vizsgálatkor dőlnek el. */
  dossier(c) {
    if (c.dos) return c.dos; const k = c.sus, f = chance(0.35), night = this.G.opt.time === 'ejszaka';
    const d = (c.dos = { name: `${pick(LAST)} ${pick(f ? WOMEN : MEN)}`, age: rnd(18, 72) | 0, alc: k === 'ittas' ? +rnd(0.28, 0.95).toFixed(2) : chance(night ? 0.07 : 0.03) ? +rnd(0.06, 0.22).toFixed(2) : 0, mot: chance(0.08), lic: !chance(k === 'gyors' ? 0.1 : 0.03), stolen: k === 'lopott', wanted: !k && chance(0.03), trunk: '' });
    if (chance(d.stolen ? 0.5 : k ? 0.1 : 0.03)) d.trunk = pick(['kábítószer-gyanús anyag', 'lopott műszaki cikkek', 'engedély nélküli fegyver']); if (d.stolen) d.lic = chance(0.5); return d;
  }

  // ───────── igazoltatás ─────────
  _stopPrompt(pl) {
    const c = this.front; if (!c || c.cmd || c.hit > 0 || this.state === 'done') return; const d = Math.hypot(c.x - pl.x, c.z - pl.z); if (d < 42) this.prompt = { text: 'Megállítás', sub: `${describe(c)} – kék fény, félreállítás`, ready: true, kind: 'stop' };
  }
  _stop(c) {
    this.target = c; c.cmd = { t: 0 }; c.keep = true; this.zone.visible = false; this.state = 'stop'; this.stopT = 0; this.pen = 0; this.t0 = 0; const d = this.dossier(c), p = d.trunk ? Math.max(0.5, c.sus ? SUS[c.sus].flee : 0) : d.wanted ? 0.7 : c.sus ? SUS[c.sus].flee : 0.02; this.bolt = chance(p) ? rnd(1.2, 3.2) : 0; this.hooks.event('stop', c);
  }
  _stopping(dt, pl) {
    const c = this.target, d = Math.hypot(c.x - pl.x, c.z - pl.z); this.stopT += dt;
    if (!this.traffic.cars.includes(c)) { this._over(); return; }
    if (this.bolt && this.stopT > this.bolt && c.seg.k === 0 && d < 70 && c.hit <= 0 && this._way(c)) { this._flee(c); return; } // csak ott lép meg, ahol szabad előtte az út
    if (d > 190) { this._let(c); this._over(); this.hooks.event('left'); return; }
    const ready = c.cmd.ok && pl.speed < 0.6 && d < 17; this.prompt = { text: 'Igazoltatás', ready, kind: 'id', wait: !c.cmd.ok ? 'Húzódik le…' : d < 17 ? 'Állj meg mögötte' : 'Állj meg közvetlenül mögötte' };
  }
  /** Van-e szabad út az autó előtt (18 m) a saját vagy a szomszéd sávban. */
  _way(c) { const s = Math.sin(c.hd), q = Math.cos(c.hd); let a = 1, b = 1; for (const o of this.traffic.cars) { if (o === c || Math.abs(o.x - c.x) > 30 || Math.abs(o.z - c.z) > 30) continue; const dx = o.x - c.x, dz = o.z - c.z, f = dx * s + dz * q, l = dx * q - dz * s; if (f < 2 || f > 22 + o.l / 2 || o.v > 7) continue; if (Math.abs(l) < 2) a = 0; if (l > 1.2 && l < 5) b = 0; } return a || b; }
  /** Elengedés: visszasorol a forgalomba, többet nem gyanús. */
  _let(c) { c.cmd = { t: 0, go: true }; c.seen = true; c.keep = false; c.weave = 0; c.bolt = false; c.dark = false; c.hurry = rnd(0.85, 0.95); c.sus = null; }
  _door(pl) { return [pl.x + Math.cos(pl.h) * 1.35 + Math.sin(pl.h) * 0.3, pl.y, pl.z - Math.sin(pl.h) * 1.35 + Math.cos(pl.h) * 0.3]; }
  _window(c, h = c.hd) { const o = c.w / 2 + 0.5, f = 0.15; return [c.x + Math.cos(h) * o + Math.sin(h) * f, c.y, c.z - Math.sin(h) * o + Math.cos(h) * f]; }
  /** A járőr útja az ajtótól a vezető ablakáig, a két kocsi bal oldalán. */
  _path(pl, c, h = c.hd) { const A = this._door(pl), C = this._window(c, h), o = c.w / 2 + 0.7, b = c.l / 2 + 0.6, B = [c.x + Math.cos(h) * o - Math.sin(h) * b, c.y, c.z - Math.sin(h) * o - Math.cos(h) * b], dx = C[0] - A[0], dz = C[2] - A[2]; return (B[0] - A[0]) * dx + (B[2] - A[2]) * dz > 0 ? [A, B, C] : [A, C]; }
  _walk(pl, c, h) { this.way = this._path(pl, c, h); this.w = new Walk(this.cop, this.way); this.len = 1; }
  /** Mit tudunk eddig a vezetőről; ok: megalapozott-e az elfogás vagy a bírság. */
  _open() {
    const c = this.target, d = this.dossier(c), O = c.obs || {}, L = []; this.hooks.event('card', c);
    if (O.gyors) L.push([`Gyorshajtás: ${O.gyors} km/h ${O.lim} helyett`, 1]); if (O.piros) L.push(['Áthajtott a piros lámpán', 1]); if (O.sotet) L.push(['Kivilágítatlanul közlekedett', 1]); if (O.ittas) L.push(['Kacsázott az úton', 0]);
    this.card = { c, d, seen: L, alc: null, trunk: null, busy: 0 }; this.state = 'card';
  }
  /** A kártya gombjai: 1 szonda, 2 csomagtartó, 3 elengedés, 4 bírság, 5 elfogás. */
  option(n) {
    const k = this.card; if (!k || this.state !== 'card' || k.busy > 0) return false; const d = k.d;
    if (n === 1 && k.alc === null) { k.busy = 1.6; k.next = () => { k.alc = d.alc; this.hooks.event('blow', k); }; return true; }
    if (n === 2 && k.trunk === null) { k.busy = 2.2; k.next = () => { k.trunk = d.trunk || ''; this.hooks.event('trunk', k); }; return true; }
    if (n < 3 || n > 5) return false; this._decide(['let', 'fine', 'arrest'][n - 3]); return true;
  }
  /** A valós helyzet szerint mi a helyes: let | fine | arrest. */
  truth(c) { const d = this.dossier(c), O = c.obs || {}; return d.stolen || d.wanted || d.trunk || d.alc >= 0.25 || c.fled ? 'arrest' : d.alc > 0 || !d.lic || d.mot || O.gyors || O.piros || O.sotet ? 'fine' : 'let'; }
  _decide(k) {
    const c = this.target, K = this.card, want = this.truth(c), d = K.d; this.card = null; this.verdict = { k, want, right: k === want, why: d.stolen ? 'lopott autót vezetett' : d.wanted ? 'körözés alatt állt' : d.trunk ? `a csomagtartóban: ${d.trunk}` : d.alc >= 0.25 ? `ittas volt (${d.alc.toFixed(2).replace('.', ',')} mg/l)` : d.alc > 0 ? `alkoholt fogyasztott (${d.alc.toFixed(2).replace('.', ',')} mg/l)` : !d.lic ? 'nem volt jogosítványa' : d.mot ? 'lejárt a műszaki vizsgája' : 'szabálytalanul közlekedett' };
    this._back(k === 'arrest' ? c : null);
  }
  _back(prisoner) {
    const W = [...this.way].reverse(); this.w = new Walk(this.cop, W, 1.9); this.state = prisoner ? 'arrest' : 'back'; if (prisoner) this._cuff(W);
  }
  _cuff(W) { this._noThief(); this.thief = person({ top: pick([0x3c3f46, 0x6b2f2a, 0x2f4a3a, 0x54503f]), pants: 0x2b2f36, hair: 0x241a14, long: true }); this.G.scene.add(this.thief); const a = W[0], b = W[1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, P = [[a[0] + ((b[0] - a[0]) / l) * 0.95, a[1], a[2] + ((b[2] - a[2]) / l) * 0.95], ...W.slice(1)]; this.w2 = new Walk(this.thief, P, 1.9); }
  _noThief() { if (!this.thief) return; this.G.scene.remove(this.thief); this.thief.traverse((m) => m.geometry && m.geometry.dispose()); this.thief = this.w2 = null; }

  /** Bírság vagy elengedés után azonnal folytatódik a járőrözés. */
  _small() {
    const c = this.target, v = this.verdict, fine = v.k === 'fine', pts = (v.right ? (fine ? 60 : 30) : fine ? (v.want === 'let' ? -30 : 20) : -40) - (this.pen || 0), pay = v.right ? (fine ? 4000 : 1500) : 0; this._let(c); this._reward(Math.max(-60, pts), pay, v.right); this.hooks.event('small', { ...v, pts, pay, rank: this.rankUp }); this._over();
  }
  _reward(pts, pay, good = true) { const s = this.career.stat; this.score = Math.max(0, this.score + pts); this.eco.add(pay); this.rankUp = ''; if (good) this.rankUp = this.career.delivered(Math.max(0, pts), this.odo || 0, pay); else { s.done++; s.run = 0; this.career.save(); } this.odo = 0; this._save(); }
  _over(st = 'base') { this.state = st; this.target = this.front = this.card = this.ask = null; this.cop.visible = false; this._noThief(); this.zone.visible = false; this.job = null; this.prompt = null; this.nav.clear(); this.susT = 1; }

  // ───────── üldözés ─────────
  _flee(c, job = null) {
    const i = this.traffic.cars.indexOf(c); if (i >= 0) this.traffic.cars.splice(i, 1); this.traffic.bubbles.drop(c); c.cmd = null; c.fled = true; this._chase(c, { x: c.x, y: c.y, z: c.z, h: c.hd, v: c.v }, job);
  }
  /** src: type, color, look, rimc, plate és a vezető adatai. */
  _chase(src, at, job = null) {
    const t = this.traffic.types[src.type], r = (this.runner = new Bot(this.G, src.type, src.color, 'menekulo', { acc: t.h > 1.7 ? 3.6 : 4.5, pw: src.type === 'super' || src.type === 'coupe' ? 112 : 92 })); r.src = src; r.d.mods.grip = 1.1; Object.assign(r.g, { look: src.look, rimc: src.rimc, plate: plateOf(src), spin: src.spin || 0, id: src.id || r.g.id }); r.top = src.type === 'super' || src.type === 'coupe' ? 37 : 34; r.hp = 100; r.wild = true; r.dash = 2; r.lat = 8.7; r.br = 7; this.style = 0; this.pitW = this.pitC = this.tailT = this.driftT = 0; this.trT = 5; this.jinkT = 14; this.near = new WeakSet(); r.place(at.x, at.y, at.z, at.h, at.v || 0);
    this.target = src; src.fled = true; escape(this.G, r, this.G.drive); this.state = 'chase'; this.ct = 0; this.lostT = 0; this.boxT = 0; this.freeT = 0; this.pinT = 0; this.dodgeT = 6; this.helpT = -99; this.stripT = -99; this.calls = 0; this.pick = false; this.job = job || { title: 'Üldözés', d: describe(src), name: '' }; this.pen = this.pen || 0; this.zone.visible = false; this.navT = 0; this.hooks.event('chase', { src, job });
  }
  /** A részlépésekben: a menekülő és a társak mozgása, ütközések egymással és a játékossal. */
  sub(h, grip) {
    const { runner: r, units: U } = this, P = this.G.drive, n0 = P.hits.length; if (r) { r.step(h, grip); const k = bump(P, r.d); if (k > 0.8) { this.ramT = Math.max(this.ramT || 0, k); this._damage(k * 1.7 * this.career.mods.ram); if (k > 1.6) this.pitW = 1.4; } }
    for (const u of U) { u.step(h, grip); const k = bump(P, u.d); if (k > 1.5) this.ramT = Math.max(this.ramT || 0, k); if (r) { const q = bump(u.d, r.d); if (q > 1) this._damage(q * 1.2); } for (const v of U) if (v !== u && v.g.id > u.g.id) bump(u.d, v.d); }
    for (let i = n0; i < P.hits.length; i++) P.hits[i].ram = true; // a menekülő meglökése nem baleset: nem jár érte pontlevonás
    for (const o of [...this.parked.map((q) => q.obb), ...this.close.obbs]) { const k = P.hitVehicle(o, true); if (k && k.speed > 1) this.ramT = Math.max(this.ramT || 0, k.speed); if (r) r.d.hitVehicle(o, true); }
  }
  _damage(n) { const r = this.runner; if (!r || r.stop) return; r.hp = Math.max(0, r.hp - n); if (r.hp <= 0 && !r.weak) { r.weak = true; this.hooks.event('wreck', r); } } // összetörve is vánszorog még, de alig bír menni
  /** Megállt: a tettes megadja magát. */
  _end(why) { const r = this.runner; if (r.stop) return; r.stop = true; r.why = why; r.hit = 0; r.g.hit = 1e9; this.state = 'caught'; this.winT = 0; this.pick = false; this.close.stop(); this.nav.clear(); this.hooks.event('caught', r); }
  _chasing(dt, pl) {
    const r = this.runner, d = Math.hypot(r.d.x - pl.x, r.d.z - pl.z); this.ct += dt; this.dist = d;
    if (r.hit > 4.5) { this._damage((r.hit - 3) * 1.1); } r.hit = 0; if (this.state !== 'chase') return;
    if (r.d.surface === 'water' || r.d.y < -4) { r.d.toRoad(); r._box(); r.hp = 0; this._end('crash'); return; }
    // az üldözött a távolsághoz igazítja a tempóját, és csak hosszú hajsza után fárad el
    const tired = 1 - clamp((this.ct - 100) * 0.0024, 0, 0.45); r.want = (d > 300 ? 6 : d > 210 ? 15 : d > 120 ? 24 : 60) * (d > 120 ? 1 : tired) * (r.flat ? 0.42 : 1); if (r.flat) { r.flatT = (r.flatT || 0) + dt; r.want = Math.min(r.want, Math.max(7, 12 - r.flatT * 0.06)); } else if (tired < 1) r.want = Math.min(r.want, 38 * tired); if (r.weak) { r.weakT = (r.weakT || 0) + dt; r.want = r.weakT > 35 ? 0 : Math.min(r.want, 6.5); } // végül leáll a motorja
    if (!r.P || r.left < 130 || r.off > 30 || r.stuck > 4) { const far = r.stuck > 4 && d > 45; if (far) { r.d.toRoad(); r._box(); } r.stuck = 0; r.trail.length = far ? 0 : r.trail.length; if ((this.escT = (this.escT || 0) - dt) <= 0 || !r.P) { this.escT = 1.5; if (!this.strip || this.strip.i < r.i) escape(this.G, r, pl); } }
    this._block(dt, pl); if (this.state !== 'chase') return;
    this.lostT = d > 340 ? this.lostT + dt : Math.max(0, this.lostT - dt * 2); if (this.lostT > LOST) { this._escaped(); return; }
    // messziről a navigáció vezet utána
    if ((this.navT -= dt) <= 0) { this.navT = 2.2; const nr = d > 95 && this.world.net.nearest(r.d.x, r.d.z, 40, r.d.y); if (nr) this.nav.setTarget({ e: nr.e, s: nr.s, x: r.d.x, y: r.d.y, z: r.d.z, kind: 'gyanus', name: nr.e.name || '' }, pl); else if (this.nav.target) this.nav.clear(); }
    this._strip(dt); this._tricks(dt, pl); this._style(dt, pl);
  }
  /** A menekülő húzásai: váratlan befordulás egy mellékutcába, oldalba lökés, satufék az üldöző előtt. */
  _tricks(dt, pl) {
    const r = this.runner, d = r && r.d; if (!r || r.weak || r.flat || this.strip || this.boxT > 0 || !r.P) return; const x = pl.x - d.x, z = pl.z - d.z, s = Math.sin(d.h), c = Math.cos(d.h), f = x * s + z * c, l = x * c - z * s;
    if ((this.trT -= dt) <= 0) { if (Math.abs(f) < 4.2 && Math.abs(l) > 1.6 && Math.abs(l) < 3.7 && d.v > 9) { r.side = { t: 0.5, s: Math.sign(l) }; this.trT = rnd(3, 6); } else if (f < -5 && f > -12 && Math.abs(l) < 1.4 && d.v > 13 && pl.v > 12) { r.slam = 0.5; this.trT = rnd(9, 17); } }
    if ((this.jinkT -= dt) <= 0) { if (this.dist < 60 && d.v > 9 && Math.abs(d.beta) < 0.2 && r.flick <= 0 && jink(this.G, r)) this.jinkT = rnd(11, 20); else this.jinkT = 1.2; }
  }
  /** Pontok a vezetésért: kilökés, rátapadás, hajszálon múló előzés, hosszú csúszás. */
  _style(dt, pl) {
    const r = this.runner; if (!r || this.state !== 'chase') return; const add = (t, n, big) => { this.style += n; this.hooks.event('bonus', { t, n, big }); }, sp = pl.speed; this.pitC -= dt;
    if (this.pitW > 0) { this.pitW -= dt; if (Math.abs(r.d.beta) > 0.55 && r.d.speed > 4 && this.pitC <= 0) { this.pitW = 0; this.pitC = 6; this._damage(6); add('Kilökted!', 30, true); } }
    if (this.dist < 15 && sp > 14 && r.d.speed > 14) { if ((this.tailT += dt) > 5) { this.tailT = 0; add('Rátapadtál', 10); } } else this.tailT = Math.max(0, this.tailT - dt);
    if (Math.abs(pl.beta || 0) > 0.3 && sp > 8 && pl.surface !== 'ground') this.driftT += dt; else { if (this.driftT > 0.75) add('Szép csúszás', 10); this.driftT = 0; }
    this.hurtT = pl.hits.length ? 1 : (this.hurtT || 0) - dt; if (sp > 15 && this.hurtT <= 0) { const s = Math.sin(pl.h), c = Math.cos(pl.h); for (const q of this.traffic.cars) { const x = q.x - pl.x, z = q.z - pl.z; if (Math.abs(x) > 7 || Math.abs(z) > 7 || this.near.has(q)) continue; const f = x * s + z * c, g = Math.abs(x * c - z * s) - (q.w || 1.8) / 2 - pl.spec.halfW; if (f < -1 && f > -5 && g < 0.75 && sp - q.v * (Math.sin(q.hd) * s + Math.cos(q.hd) * c) > 11) { this.near.add(q); add('Hajszál híján', 5); } } }
  }
  /** Előtte áll-e q (rendőrkocsi)? */
  _ahead(q, far) { const d = this.runner.d, x = q.x - d.x, z = q.z - d.z, f = x * Math.sin(d.h) + z * Math.cos(d.h), l = Math.abs(x * Math.cos(d.h) - z * Math.sin(d.h)); return f > 0.4 && f < far && l < 1.6 + f * 0.55; }
  /** Blokkolás: a menekülő áll, a játékos pedig előtte vagy a beszorult kocsi mellett áll. HOLD másodpercig kell tartani; ha kicsúszik, gyorsan fogy. */
  _block(dt, pl) {
    const r = this.runner, d = this.dist, U = this.units.map((u) => u.d); this.pinT = r.d.speed < 1 ? this.pinT + dt : 0;
    const on = r.d.speed < 2.4 && pl.speed < 3 && ((d < 9.5 && (this._ahead(pl, 9) || U.some((q) => this._ahead(q, 8)))) || (d < 7 && this.pinT > 1) || (d < 34 && this.pinT > 2 && U.filter((q) => Math.hypot(q.x - r.d.x, q.z - r.d.z) < 11).length > 1)); this.held = on;
    if (on) { this.boxT += dt; this.freeT = 0; } else if ((this.freeT += dt) > 2 || d > 14) this.boxT = Math.max(0, this.boxT - dt * (d > 14 ? 4 : 1)); r.nerve = 1 - clamp(this.boxT / HOLD, 0, 1); if (this.boxT >= HOLD) { this._end('box'); return; }
    // csel: ha elé kerültél vagy elállod az útját, megfordul vagy másfelé kanyarodik
    if ((this.dodgeT -= dt) > 0 || r.weak || (this.strip && this.strip.i >= r.i)) return; if (on && r.rev > 0) { this.dodgeT = 5 + (1 - r.nerve) * 6; escape(this.G, r, pl, true); } else if (r.d.speed > 7 && this._ahead(pl, 26)) { this.dodgeT = 13; escape(this.G, r, pl); }
  }
  _escaped() { const r = this.runner; this.career.died(); this.last = { lost: true, pursuit: !!(this.job && this.job.pursuit), title: 'A menekülő elszökött', text: `Elvesztetted a nyomát: ${describe(r.src)}.` }; r.dispose(); this.runner = null; this._noStrip(); this._over('done'); this.hooks.event('failed', this.last); }
  /** Elfogás a megállt autónál; a választott üldözés ezzel véget is ér. */
  _caught(dt, pl) { const r = this.runner; if (this.job && this.job.pursuit) { if ((this.winT += dt) > 2) this._won(); return; } const d = Math.hypot(r.d.x - pl.x, r.d.z - pl.z); this.dist = d; this.prompt = { text: 'Elfogás', kind: 'arrest', ready: pl.speed < 0.6 && d < 17 && r.d.speed < 0.6, wait: d < 17 ? 'Állj meg mellette' : 'Állj meg a menekülő autónál' }; if (d > 420) this._escaped(); }

  // ───────── erősítés, szögesszár ─────────
  /** A kérhető segítségek és hogy most kérhetők-e. */
  get aids() {
    const n = this.units.length, w = Math.ceil(15 - (this.ct - this.helpT)), strip = this.strip || (this.runner && this.runner.flat);
    return [
      { k: 'units', name: 'Rendőrautó', sub: n >= 4 ? 'már négyen segítenek' : w > 0 ? `${w} mp múlva kérhető újra` : n ? 'még egy kocsi az üldözéshez' : 'két kocsi segít üldözni', ok: n < 4 && w <= 0 },
      { k: 'moto', name: 'Motoros rendőr', sub: this.close.on ? 'már zárják az utakat' : 'lezárja az utakat, nem lesz forgalom', ok: !this.close.on },
      { k: 'strip', name: 'Szögesszár', sub: strip ? (this.strip ? 'már kint van az úton' : 'már kilyukadt a gumija') : 'kilyukasztja a gumiját', ok: !strip && this.ct - this.stripT > 20 },
    ];
  }
  callHelp(pl, k) {
    const a = this.state === 'chase' && this.aids.find((q) => q.k === k); if (!a || !a.ok) return false;
    if (k === 'units') { const L = this._spots(pl, this.calls ? 1 : 2, 120, 330); if (!L.length) return false; this.calls++; this.helpT = this.ct; for (const p of L) { const u = new Bot(this.G, 'rendor', 0xff0000, 'jaror', { pw: 118, acc: 5.2 }); u.place(p.x, p.y, p.z, p.h, 8); u.top = 46; u.prey = this.runner.d.obb; routeTo(this.G, u, this.runner.d); this.units.push(u); } this.hooks.event('units', L.length); return true; }
    if (k === 'moto') { this.close.start(); this.hooks.event('moto'); return true; }
    if (!this._layStrip()) return false; this.stripT = this.ct; this.hooks.event('strip'); return true;
  }
  /** Szabad hely egy érkező kocsinak: úton, a játékos látóterén kívül. */
  _spots(pl, n, a, b) {
    const { net } = this.world, L = [], r = this.runner.d; for (let k = 0; k < 160 && L.length < n; k++) { const t = Math.random() * 6.283, q = rnd(a, b), nr = net.nearest(r.x + Math.cos(t) * q, r.z + Math.sin(t) * q, 50, null, (e) => e.cls !== 'drive' && !e.tunnel); if (!nr || nr.e.shut || nr.s < nr.e.ta + 9 || nr.s > nr.e.len - nr.e.tb - 9) continue; const e = nr.e, p0 = net.pose(e, 1, nr.s, 0), dir = e.ow || (r.x - p0.x) * p0.tx + (r.z - p0.z) * p0.tz > 0 ? 1 : -1, p = net.pose(e, dir, dir === 1 ? nr.s : e.len - nr.s, e.spec.lanes[0]); if (this.traffic._seen(p.x, p.z, pl, 260) || this.traffic.cars.some((c) => Math.abs(c.x - p.x) < 7 && Math.abs(c.z - p.z) < 7) || L.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 12)) continue; L.push({ x: p.x, y: p.y, z: p.z, h: Math.atan2(p.tx, p.tz) }); } return L;
  }
  _units(dt) {
    const r = this.runner, pl = this.G.drive; for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i], far = Math.hypot(u.d.x - pl.x, u.d.z - pl.z); u.hit = 0;
      if (!r || this.state === 'done') { u.g.color = 0; u.want = 9; if (!u.P || u.left < 40) { u.stop = true; } if ((far > 130 && !this.traffic._seen(u.d.x, u.d.z, pl)) || far > 420) { u.dispose(); this.units.splice(i, 1); continue; } u.update(dt); continue; }
      // a menekülő nyomán: előbb útvonalon, aztán pontosan a keréknyomán
      const T = r.trail; let bi = -1, bd = 16; for (let k = T.length - 1; k >= 0; k -= 2) { const q = Math.hypot(T[k].x - u.d.x, T[k].z - u.d.z); if (q < bd) { bd = q; bi = k; } } const d = Math.hypot(r.d.x - u.d.x, r.d.z - u.d.z), gap = 8 + i * 8;
      if (bi >= 0 && T.length > 4) { if (u.P !== T) { u.path(T); u.i = bi; } u.want = clamp(r.d.speed + (T[T.length - 1].d - T[bi].d + 3 - gap) * 0.55, 0, 60); } else { u.want = 60; if (u.P === T || (u.reT = (u.reT || 0) - dt) <= 0 || u.stuck > 3) { u.reT = 3; if (u.stuck > 3 && far > 60) { u.d.toRoad(); u._box(); } u.stuck = 0; routeTo(this.G, u, r.d); } }
      if (r.stop && d < 15 + i * 7) { u.stop = true; } if (d > 700) { u.dispose(); this.units.splice(i, 1); continue; } u.update(dt);
    }
  }
  /** A menekülő útvonalán, tőle távolabb szögesszárat fektetnek le; mellette egy járőrkocsi áll. */
  _layStrip() {
    const r = this.runner, P = r.P; if (!P) return false; const { net } = this.world, me = P[r.i].d, p = {}; let at = null; for (let i = r.i; i < P.length - 12; i++) { const q = P[i]; if (q.d < me + 150) continue; if (q.d > me + 420) break; const nr = net.nearest(q.x, q.z, 12, q.y); if (!nr || nr.flag || nr.e.tunnel || nr.s < nr.e.ta + 14 || nr.s > nr.e.len - nr.e.tb - 14 || nr.e.cls === 'drive' || nr.e.cross) continue; at = { i, e: nr.e, s: nr.s }; break; } if (!at) return false;
    const e = at.e, q = net.pose(e, 1, at.s, 0, p), h = Math.atan2(q.tx, q.tz), W = e.spec.half * 2, g = new THREE.Group(), base = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, 0.42), new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.8 })), cone = new THREE.ConeGeometry(0.022, 0.09, 5), n = Math.round(W / 0.14) * 2, sp = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: 0xc9ced2, roughness: 0.3, metalness: 0.8 }), n), m = new THREE.Matrix4(); base.position.y = 0.03; for (let i = 0; i < n; i++) { m.makeTranslation(-W / 2 + ((i >> 1) + 0.5) * 0.14, 0.08, i & 1 ? 0.1 : -0.1); sp.setMatrixAt(i, m); } g.add(base, sp); g.position.set(q.x, q.y, q.z); g.rotation.y = h; this.G.scene.add(g); this.strip = { g, x: q.x, y: q.y, z: q.z, i: at.i, t: 0, W: W / 2 };
    const dir = e.ow ? 1 : Math.sign((P[at.i + 3].x - q.x) * q.tx + (P[at.i + 3].z - q.z) * q.tz) || 1, s = (dir === 1 ? at.s : e.len - at.s) + 7, c = net.pose(e, dir, s, e.spec.half - 0.95 + (e.spec.walk ? 0 : 0.8)), t = this.traffic.types.rendor, gu = guest('rendor', 0xff0000, t), hd = Math.atan2(c.tx, c.tz); Object.assign(gu, { x: c.x, y: c.y, z: c.z, hd }); gu.obb = Object.assign(makeOBB(c.x, c.z, t.l / 2, t.w / 2, Math.sin(hd), Math.cos(hd)), { vx: 0, vz: 0, y: c.y }); this.parked.push(gu); this.traffic.clearProps([gu.obb], 0.5); return true;
  }
  _strip(dt) {
    const s = this.strip, r = this.runner; if (!s) return; s.t += dt; const dx = r.d.x - s.x, dz = r.d.z - s.z;
    if (Math.hypot(dx, dz) < s.W + 1 && Math.abs(r.d.y - s.y) < 3 && Math.abs(dx * Math.sin(s.g.rotation.y) + dz * Math.cos(s.g.rotation.y)) < 2.2 && !r.flat) { r.flat = true; r.d.mods.grip = 0.8; this._damage(35); this.hooks.event('flat'); this._noStrip(); return; }
    if (s.t > 45 || (r.i > s.i + 14 && r.P && !r.flat)) { this.stripT = this.ct; this._noStrip(); this.hooks.event('miss'); }
  }
  _noStrip() { const s = this.strip; if (!s) return; this.G.scene.remove(s.g); s.g.traverse((m) => { if (m.geometry) { m.geometry.dispose(); m.material.dispose(); } }); this.strip = null; }

  // ───────── választott autós üldözés ─────────
  /** Odavezet egy gyanús autóhoz; az a rendőrt észrevéve menekülni kezd. */
  pursuit(pl) {
    if (!this.free) return false; const R = this.reach; let at = null; this.reach = { bp: [450, 1300], near: [600, 1900], far: [600, 1900], local: [600, 1900] }; try { at = this._place(pl); } finally { this.reach = R; } if (!at) return false;
    const { net } = this.world, e = at.e, last = at.route.steps[at.route.steps.length - 1], dir = last.e === e ? last.dir : 1, z = net.pose(e, dir, dir === 1 ? at.s : e.len - at.s, e.spec.lanes[e.spec.lanes.length - 1]);
    this.job = { pursuit: true, title: 'Autós üldözés', d: pick(WHY), sev: 2, e, s: at.s, dir, x: z.x, y: z.y, z: z.z, hd: Math.atan2(z.tx, z.tz), street: e.name + (e.town && e.town.zone !== 'bp' ? ` (${e.town.name})` : ''), name: e.name, t: 0, sited: true };
    this.pen = 0; this.last = null; this.state = 'toScene'; this.zone.visible = false; this._clear(); this.nav.setTarget({ e, s: at.s, x: z.x, y: z.y, z: z.z, kind: 'gyanus', name: this.job.street }, pl); this.hooks.event('pursuit', this.job); return true;
  }
  /** A közelbe érve: egy valódi forgalmi autó lesz a keresett kocsi. */
  _find(pl, d) {
    const j = this.job; if (d > 230) return; let c = null, bd = 210; for (const q of this.traffic.cars) { if (!this._ok(q) || q.type === 'van') continue; const k = Math.hypot(q.x - j.x, q.z - j.z) + (this.traffic._seen(q.x, q.z, pl, 90) ? 70 : 0) + (q.type === 'city' ? 40 : 0); if (k < bd) { bd = k; c = q; } }
    if (c) { c.sus = 'lopott'; c.obs = {}; c.keep = true; c.mood = 'polite'; c.trick = null; c.hurry = 0.72; Object.assign(this.dossier(c), { stolen: j.d.startsWith('lopott'), trunk: j.d.startsWith('rablás') ? 'a rablott holmi' : '' }); this.target = c; this.state = 'les'; this.spot = 0; this.navT = 0; this.nav.clear(); this.hooks.event('found', c); return; }
    if (d < 90) { const t = pick(['sedan', 'suv', 'estate', 'coupe']); this.traffic.clearAround(j.x, j.z, 9); this._chase({ type: t, color: pick(NAMES.filter((_, i) => i % 2 === 0).slice(0, 12)), look: 1.3, rimc: 0xaab0b4, plate: newPlate(), l: this.traffic.types[t].l, w: this.traffic.types[t].w, dos: { name: `${pick(LAST)} ${pick(MEN)}`, age: rnd(19, 45) | 0, alc: 0, mot: false, lic: true, stolen: false, wanted: true, trunk: '' } }, { x: j.x, y: j.y, z: j.z, h: j.hd, v: 4 }, j); }
  }
  /** Megközelítés: minél közelebb vagy (vagy ha szól a sziréna), annál hamarabb vesz észre. */
  _les(dt, pl) {
    const c = this.target, d = Math.hypot(c.x - pl.x, c.z - pl.z); this.dist = d; if (!this.traffic.cars.includes(c) || d > 800) { this._over(); this.hooks.event('gone'); return; }
    const loud = pl.siren ? 130 : this.G.amb.beacons ? 90 : 0; this.spot = clamp(this.spot + dt * (d < loud ? 1.3 : d < 60 ? 0.06 + ((60 - d) / 60) * 0.55 : -0.1), 0, 1);
    if (this.spot >= 1) { this.spotT = (this.spotT || 0) + dt; if ((c.seg.k === 0 && c.hit <= 0 && this._way(c)) || this.spotT > 5) { this.spotT = 0; this.nav.clear(); this._flee(c, this.job); return; } }
    if ((this.navT -= dt) <= 0) { this.navT = 2.5; if (d > 80 && c.seg.k === 0) this.nav.setTarget({ e: c.seg.e, s: clamp(c.seg.dir === 1 ? c.seg.t0 + c.s : c.seg.e.len - c.seg.t0 - c.s, 1, c.seg.e.len - 1), x: c.x, y: c.y, z: c.z, kind: 'gyanus', name: c.seg.e.name }, pl); else if (d < 70) this.nav.clear(); }
  }
  /** Letelt a 15 másodperc: a menekülő megadta magát, a kiérkező járőrök viszik el. */
  _won() { this.verdict = { k: 'arrest', want: 'arrest', right: true, why: 'a menekülő megadta magát' }; this.prisoner = { v: this.verdict, chase: { t: this.ct, style: this.style, hp: this.runner.hp, why: this.runner.why } }; this._park(); this._finish(false); }
  _park() { const r = this.runner; if (!r) return; r.g.obb = r.d.obb; this.parked.push(r.g); r.dispose(); this.runner = null; }

  // ───────── riasztások ─────────
  alarm(pl) {
    if (!this.free) return false; const at = this._place(pl); if (!at) return false; const { net } = this.world, route = at.route, last = route.steps[route.steps.length - 1], e = at.e, dir = last.e === e ? last.dir : 1, s = dir === 1 ? at.s : e.len - at.s, L = [];
    for (const c of CALLS) { if (c.scene && !(e.spec.half > 4.2 && (dir === 1 ? e.len - e.tb - at.s : at.s - e.ta) > NEED[c.scene] && s > e.ta + 20)) continue; for (let i = 0; i < c.k; i++) if (c.title !== this.lastCall || i === 0) L.push(c); }
    const c = pick(L), sp = e.spec, z = net.pose(e, dir, s, sp.lanes[sp.lanes.length - 1]), p = net.pose(e, dir, s, sp.half + (sp.walk ? 1.5 : 2.2)); this.lastCall = c.title;
    this.job = { ...c, who: c.who || '', e, s: at.s, dir, x: z.x, y: z.y, z: z.z, px: p.x, pz: p.z, py: this.world.ground(p.x, p.z, p.y).y, hd: Math.atan2(z.tx, z.tz), street: e.name + (e.town && e.town.zone !== 'bp' ? ` (${e.town.name})` : ''), name: e.name, t: 0, kind: 'eset', from: route.len, sited: !(c.scene || c.fight) };
    this.job.lim = this.job.left = Math.ceil((route.time * LEG.k * 0.6 + (route.len / 1000) * LEG.km * 0.6 + 50) / 5) * 5; this.pen = 0; this.last = null; this.state = 'toScene';
    this.nav.setTarget({ e, s: at.s, x: z.x, y: z.y, z: z.z, kind: 'eset', name: this.job.street }, pl); this._zone(z.x, z.y, z.z, 7.5, 'eset'); if (c.run || c.drunk) this.zone.visible = false; this._actors(); this.hooks.event('alarm', this.job); return true;
  }
  _actors() {
    this._clear(); const j = this.job; if (j.scene) { this.actors = buildScene(this.scene, this.traffic.fleet, this.world, j); this.traffic.props.push(...this.actors.obbs); const L = this.actors.obbs.filter((o) => o.hl > 1.2); if (L.length) this.actors.block = this.traffic.block(j.e, L, 'mentes'); this.traffic.clearProps(this.actors.obbs, 1.5); } else if (j.fight) this.actors = this._brawl(j);
  }
  /** Két verekedő férfi a járdán; a járőr érkezésekor abbahagyják. */
  _brawl(j) {
    const g = new THREE.Group(), s = Math.sin(j.hd), c = Math.cos(j.hd), F = [person({ top: 0x7a2f2b, pants: 0x2b2f36, hair: 0x1d1612, beard: true, long: true }), person({ top: 0x3d5a78, pants: 0x3a3f4a, hair: 0x5b3a20 })], by = person({ top: 0xb3823a, pants: 0x3a3f4a, female: true, hair: 0x7b5630, long: true }); F.forEach((f, i) => { const q = i ? 0.42 : -0.42; f.position.set(s * q, 0, c * q); f.rotation.y = j.hd + (i ? Math.PI : 0); g.add(f); }); by.position.set(s * -3.2, 0, c * -3.2); by.rotation.y = j.hd; g.add(by); g.position.set(j.px, j.py, j.pz); this.scene.add(g); const S = this;
    return { g, x: j.px, z: j.pz, obbs: [], victim: F[0], calm: false, update(dt, w) { F.forEach((f, i) => { const q = Math.sin(w * 7 + i * 2.4); if (this.calm) { f.arms[0].rotation.x = f.arms[1].rotation.x = 0; f.rotation.z = 0; return; } f.arms[0].rotation.x = -1.35 + q * 0.5; f.arms[1].rotation.x = -1.35 - q * 0.5; f.rotation.z = q * 0.05; f.position.y = Math.abs(q) * 0.03; }); by.arms[1].rotation.x = -2.2; }, dispose() { S.scene.remove(g); g.traverse((m) => m.geometry && m.geometry.dispose()); } };
  }
  _toScene(dt, pl) {
    const j = this.job, d = Math.hypot(j.x - pl.x, j.z - pl.z); j.t += dt; if (j.pursuit) { this._find(pl, d); return; } j.left -= dt; if (j.left < 30 && !j.warned && j.lim > 60) { j.warned = true; this.hooks.event('hurry', j); } if (!j.sited && (j.scene || j.fight)) this._site(pl);
    if (j.left <= 0) { this.career.died(); this.last = { lost: true, title: 'Későn értél oda', text: `${j.title}, ${j.street}. Mire odaértél volna, másik járőr vette át az esetet.` }; this._over('done'); this.hooks.event('failed', this.last); return; }
    if (j.run && d < 165) { const t = pick(j.types), c = { type: t, color: pick(NAMES.filter((_, i) => i % 2 === 0).slice(0, 12)), look: 1.3, rimc: 0xaab0b4, plate: newPlate(), l: this.traffic.types[t].l, w: this.traffic.types[t].w, dos: { name: `${pick(LAST)} ${pick(MEN)}`, age: rnd(19, 45) | 0, alc: 0, mot: false, lic: true, stolen: j.title === 'Autólopás', wanted: false, trunk: j.title === 'Rablás' ? 'a rablott holmi' : '' } }; this.traffic.clearAround(j.x, j.z, 9); this._chase(c, { x: j.x, y: j.y, z: j.z, h: j.hd, v: 4 }, j); return; }
    if (j.drunk && d < 200) { // a bejelentett autó: a helyszínhez legközelebbi alkalmas kocsi
      let c = null, bd = 190; for (const q of this.traffic.cars) { const k = Math.hypot(q.x - j.x, q.z - j.z) + (this.traffic._seen(q.x, q.z, pl, 90) ? 60 : 0); if (this._ok(q) && k < bd) { bd = k; c = q; } } if (!c) { if (d < 30) { this.last = null; this._over(); this.hooks.event('gone'); } return; }
      this.flag(c, 'ittas'); c.keep = true; c.call = j; this.target = c; this.state = 'hunt'; this.huntT = 0; this.navT = 0; this.nav.clear(); this.hooks.event('hunt', c); return;
    }
    const A = this.actors; if (A) { const near = Math.hypot(j.x - pl.x, j.z - pl.z) < this.R; if (near) this.prompt = { text: j.fight ? 'Intézkedés' : 'Helyszín biztosítása', kind: 'scene', ready: pl.speed < 0.8, wait: 'Állj meg a zónában' }; }
  }
  /** A bejelentett autó követése: ugyanúgy állítható meg, mint a többi. */
  _hunt(dt, pl) {
    const c = this.target, d = Math.hypot(c.x - pl.x, c.z - pl.z); this.huntT += dt; this.dist = d; if (!this.traffic.cars.includes(c) || d > 800) { this._over(); this.hooks.event('gone'); return; }
    if ((this.navT -= dt) <= 0) { this.navT = 2.5; if (d > 80 && c.seg.k === 0) this.nav.setTarget({ e: c.seg.e, s: clamp(c.seg.dir === 1 ? c.seg.t0 + c.s : c.seg.e.len - c.seg.t0 - c.s, 1, c.seg.e.len - 1), x: c.x, y: c.y, z: c.z, kind: 'gyanus', name: c.seg.e.name }, pl); else if (d < 70) this.nav.clear(); } if (d < 45) this.prompt = { text: 'Megállítás', sub: describe(c), ready: true, kind: 'stop' };
  }

  // ───────── X gomb, léptetés ─────────
  act(pl) {
    const p = this.prompt; if (!p || !p.ready) return false; const st = this.state;
    if (p.kind === 'stop') { this.nav.clear(); this._stop(st === 'hunt' ? this.target : this.front); return true; }
    if (st === 'stop') { this.state = 'walk'; this._walk(pl, this.target); return true; }
    if (st === 'caught') { const r = this.runner; this._walk(pl, { x: r.d.x, y: r.d.y, z: r.d.z, l: r.g.l, w: r.g.w }, r.d.h); this.state = 'walk'; return true; }
    if (st === 'toScene') { const j = this.job; this.state = 'loading'; this.t = 0; this.zone.visible = false; this.nav.clear(); const A = this._door(pl), B = [lerp(j.px, j.x, 0.18), j.py, lerp(j.pz, j.z, 0.18)]; this.way = [A, B]; this.w = new Walk(this.cop, this.way, 2.2); this.T = j.fight ? 5 : 7; return true; }
    if (st === 'szallit') { this._finish(true); return true; }
    return false;
  }
  _steps(dt, pl) {
    const st = this.state; if (this.w) { this.w.update(dt); if (st !== 'loading') this.progress = clamp((this.w.i + 0.5) / Math.max(1, this.w.P.length - 1), 0, 1); } if (this.w2) { this.w2.update(dt); if (this.thief) for (const a of this.thief.arms) a.rotation.x = 0.55; }
    if (st === 'walk' && this.w.done) { const c = this.target, r = this.runner; this.cop.rotation.y = (r ? r.d.h : c.hd) - Math.PI / 2; if (r) { this.verdict = { k: 'arrest', want: 'arrest', right: true, why: 'elmenekült a rendőr elől' }; this._back(c); } else this._open(); }
    if (st === 'card' && this.card.busy > 0 && (this.card.busy -= dt) <= 0) this.card.next();
    if ((st === 'back' || st === 'arrest') && this.w.done) { this.cop.visible = false; this.w = null; if (st === 'back') this._small(); else this._loaded(pl); }
    if (st === 'loading' && this.w && this.w.done) { const A = this.actors, j = this.job; if (A && j.fight) A.calm = true; this.t += dt; this.progress = clamp(this.t / this.T, 0, 1); if (this.t >= this.T) { if (j.fight) { this.target = { dos: { name: '', trunk: '' }, fight: 1 }; this.verdict = { k: 'arrest', want: 'arrest', right: true, why: 'garázdaság' }; if (A) A.victim.visible = false; this._back({}); } else { this.w = new Walk(this.cop, [...this.way].reverse(), 2.2); this.state = 'back2'; } } }
    if (st === 'back2' && this.w.done) { this.cop.visible = false; this.w = null; this._finish(false); }
  }
  /** A gyanúsított a kocsiban: irány a legközelebbi kapitányság. */
  _loaded(pl) {
    const c = this.target, v = this.verdict; this._noThief(); this.prisoner = { v, chase: this.runner ? { t: this.ct, style: this.style, hp: this.runner.hp, why: this.runner.why } : null }; if (c.cmd) { c.towed = true; c.keep = true; c.sus = null; } this._park();
    if (!v.right && v.k === 'arrest') { if (c.cmd) { c.towed = false; this._let(c); } this._reward(-80, 0, false); this.prisoner = null; this._over(); this.hooks.event('wrong', v); return; }
    const L = this.G.posts.map((p) => [Math.hypot(p.x - pl.x, p.z - pl.z), p]).sort((a, b) => a[0] - b[0]).slice(0, 3); let b = null; for (const [, p] of L) { const r = this.nav.plan(pl, p, pl.h); if (r && (!b || r.len < b.r.len)) b = { p, r }; }
    if (!b) { this._finish(false); return; } this.post = b.p; this.state = 'szallit'; this.dl = this.dl0 = Math.ceil((b.r.time * LEG.k * 0.7 + (b.r.len / 1000) * LEG.km * 0.7 + 45) / 5) * 5; this.nav.setTarget({ ...b.p, kind: 'ors', name: `${b.p.name}, ${b.p.street}` }, pl); this._zone(b.p.x, b.p.y, b.p.z, 7.5, 'ors'); this.hooks.event('loaded', { post: b.p, v });
  }
  /** Átadás a kapitányságon (own) vagy egy másik járőrnek; összesítés. */
  _finish(own) {
    const j = this.job, P = this.prisoner, L = []; let pts = 0, pay = 0; const add = (t, n) => { if (n) { pts += n; L.push([t, (n > 0 ? '+' : '−') + Math.abs(n)]); } };
    if (P) { add('Elfogás', 120); if (P.chase) { add('Üldözés', 100); if (P.chase.style) add('Vezetői tudás', Math.min(150, P.chase.style)); add('Gyors elfogás', Math.round(clamp(100 - P.chase.t * 0.35, 0, 80))); if (P.chase.hp > 50) add('Kevés kár az autóban', 40); pay += 9000; } pay += 8000; if (own) { add('Előállítás', 40 + Math.round(40 * clamp(this.dl / this.dl0, 0, 1))); pay += 4000; } }
    if (j && j.sev) { add('Riasztás', 50 * j.sev); if (j.lim) add('Kiérkezés ideje', Math.round(50 * clamp(j.left / j.lim, 0, 1))); pay += 3000 * j.sev; } add('Ütközések, kár', -Math.min(150, this.pen || 0)); pts = Math.max(20, pts); pay += this.career.bonus;
    if (P) { this.career.stat.caught++; if (P.chase) this.career.stat.chase++; } this._reward(pts, pay); this.last = { title: P ? 'Elfogva' : 'Helyszín biztosítva', text: P ? `${P.v.why[0].toUpperCase() + P.v.why.slice(1)}.${own ? ` Átadva: ${this.post.name}.` : j && j.pursuit ? ' A kiérkező járőrök viszik el.' : ' Másik járőr vitte tovább.'}` : `${j.title}, ${j.street}.`, lines: L, pts, pay, pursuit: !!(j && j.pursuit), bal: this.eco.money, rank: this.rankUp };
    this.prisoner = null; this.pen = 0; this._over('done'); this.hooks.event('finished', this.last);
  }
  /** N szállítás közben: másik járőr viszi be. */
  handover() { if (this.state !== 'szallit') return false; this._finish(false); return true; }
  toBase(pl) {
    if (this.state !== 'done' && this.state !== 'base') return; const p = this.G.posts[0]; this.state = 'toBase'; this.last = null; this.nav.setTarget({ ...p, kind: 'ors', name: `${p.name}, ${p.street}` }, pl); this._zone(p.x, p.y, p.z, 7.5, 'ors'); this.hooks.event('toBase');
  }

  update(dt, pl) {
    this.time = (this.time || 0) + dt; this.prompt = null; this.odo = (this.odo || 0) + pl.speed * dt; const st = this.state, z = this.zone;
    if (z.visible) { this.dash.rotation.y += dt * 0.7; const b = 0.5 + 0.5 * Math.sin(this.time * 3.4); this.ringMat.opacity = lerp(0.35, 0.6, b); this.fillMat.opacity = lerp(0.04, 0.1, b); this.beamMat.uniforms.k.value = lerp(0.12, 0.24, b); }
    const A = this.actors; if (A) { const d = Math.hypot(A.x - pl.x, A.z - pl.z); A.g.visible = d < 700; if (A.g.visible) A.update(dt, this.time); if (st !== 'toScene' && st !== 'loading' && d > 300) this._clear(); }
    this._watch(pl); if (st !== 'chase' && st !== 'caught') this._front(dt, pl); this._ask(dt);
    if (this.free) { if ((this.susT -= dt) <= 0) { this.susT = 3; this._seed(pl); } this._bolo(dt, pl); this._stopPrompt(pl); } else if (this.bolo && !this.traffic.cars.includes(this.bolo.c)) this.bolo = null;
    if (st === 'stop') this._stopping(dt, pl); else if (st === 'toScene') this._toScene(dt, pl); else if (st === 'hunt') this._hunt(dt, pl); else if (st === 'chase') this._chasing(dt, pl); else if (st === 'caught') this._caught(dt, pl); else if (st === 'les') this._les(dt, pl); else this._steps(dt, pl);
    if (st === 'szallit') { this.dl = Math.max(0, this.dl - dt); const d = Math.hypot(z.position.x - pl.x, z.position.z - pl.z); if (d < this.R + 2) this.prompt = { text: 'Előállítás', kind: 'jail', ready: pl.speed < 0.8, wait: 'Állj meg a zónában' }; }
    if (st === 'done' && pl.speed > 7 && (this.goT = (this.goT || 0) + dt) > 2.5) { this.state = 'base'; this.goT = 0; this.hooks.event('go'); } // elindult: folytatódik a járőrözés
    if (st === 'toBase' && Math.hypot(z.position.x - pl.x, z.position.z - pl.z) < this.R + 2 && pl.speed < 1.2) { this._over(); this.score += 25; this._save(); this.hooks.event('base', { bonus: 25, rank: this.career.add(25) }); }
    { const q = this.runner ? this.runner.d : ['hunt', 'stop', 'les'].includes(st) ? this.target : null, a = this.arrow; a.visible = !!q && !this.still; if (q) { a.position.set(q.x, q.y + this.traffic.types[this.runner ? this.runner.g.type : q.type].h + 0.95 + Math.sin(this.time * 4) * 0.12, q.z); a.rotation.y = this.time * 1.8; a.material.color.setHex(this.runner ? 0xff3b30 : 0xffb300); } }
    if (this.runner) this.runner.update(dt); this._units(dt); if (!this.runner) { this._noStrip(); this.close.stop(); this.pick = false; } this.close.update(dt, pl, this.runner);
    // otthagyott kocsik eltakarítása, ha már nem látszanak
    for (let i = this.parked.length - 1; i >= 0; i--) { const q = this.parked[i], d = Math.hypot(q.x - pl.x, q.z - pl.z); if (d > 420 || (d > 110 && !this.strip && !this.traffic._seen(q.x, q.z, pl))) this.parked.splice(i, 1); else if (!this.runner && q.type === 'rendor') q.color = 0; }
    for (const c of this.traffic.cars) if (c.towed && (Math.hypot(c.x - pl.x, c.z - pl.z) > 110 && !this.traffic._seen(c.x, c.z, pl))) { c.keep = false; this.traffic.cars.splice(this.traffic.cars.indexOf(c), 1); this.traffic.bubbles.drop(c); break; }
  }
  /** Mit mutasson a fülke kijelzője. */
  panel() {
    const j = this.job, two = (n) => String(Math.floor(n % 60)).padStart(2, '0'), ms = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + two(t); }, st = this.state;
    if (st === 'les') return { a: [`${Math.round(this.dist || 0)} m`, 'a gyanús autó', false] }; if (st === 'toScene' && j.pursuit) return { idle: 'Gyanús autó a közelben' }; if (st === 'chase' && this.boxT > 0.2) return { a: [`${Math.ceil(HOLD - this.boxT)} mp`, 'tartsd feltartóztatva', false], b: [`${Math.round((this.boxT / HOLD) * 100)}%`, 'feltartóztatás', this.boxT / HOLD] }; if (st === 'chase') return { a: [`${Math.round(this.dist || 0)} m`, this.lostT > 0 ? 'elveszíted a nyomát' : 'távolság a menekülőtől', this.lostT > 0], b: [`${Math.ceil(this.runner.hp)}%`, 'menekülő autó', this.runner.hp / 100] }; if (st === 'toScene') return { a: [ms(j.left), 'idő a helyszínig', j.left < 30] }; if (st === 'szallit') return { a: [ms(this.dl), 'előállítás ideje', false] }; return { idle: this.front ? `${describe(this.front)} · ${plateOf(this.front)}` : 'Járőrözés' };
  }
}
