// A rendőrös játék: a közös játékalapra (jatek.js) épül, ugyanazon a térképen, rendőrautóval és járőrszolgálattal.
import { Game } from '../jatek.js';
import { Drive } from '../vehicles/physics.js';
import { Economy, ft } from '../game/economy.js';
import { Career } from '../game/palya.js';
import { Service } from '../game/service.js';
import { Voice } from '../audio/voice.js';
import { U } from '../world/materials.js';
import { PoliceHud } from './hud.js';
import { Patrol, colorName, describe } from './jaror.js';
import { POLICE, stations } from './palya.js';
import { Plates, plateOf } from './rendszam.js';
import { CAR, PoliceCar, follow, registerPolice } from './rendorauto.js';
import { CLIPS } from './hangindex.js';

const spell = (p) => p.replace(/[ -]/g, '').split('').join(' ');

export class PoliceGame extends Game {
  _store() { return 'rendor-beallitasok'; }
  _voice() { return new Voice({ url: 'audio/rendor.mp3', clips: CLIPS }); }
  _hud(act) { return new PoliceHud(this, act, this.input); }
  _vehicle() { this.drive = new Drive(this.world, CAR); this.amb = new PoliceCar(this.scene); }
  _modes(ev) {
    registerPolice(this.traffic.fleet); this.amb.join(this.traffic.types.rendor); this.eco = new Economy('rendor-penz'); this.career = new Career(this.eco, POLICE); this.drive.mods = this.career.mods;
    this.service = new Service(this.scene, this.world, this.eco, ev); this.posts = stations(this.world); this.missions = new Patrol(this, { weather: () => this.opt.weather, ...ev }); this.plates = new Plates(this.scene, this.traffic.types); this.marks = [];
  }
  _start() { const p = this.posts[0]; return { x: p.x, y: p.y, z: p.z, h: p.h }; }
  get busy() { return this.missions.still; }
  get fragile() { return false; }
  _crash() { const m = this.missions; m.crash(); if (m.locked) this.hud.toast('Ütközés! −10 pont', 'bad'); }
  _swim() { return 'A rendőrautó nem úszik! Vissza az útra.'; }
  /** Csak a sziréna kényszeríti félre a forgalmat; a megálló járőrkocsit egyszerűen kikerülik. */
  _pl(dt) { super._pl(dt); this.drive.alarm = this.amb.siren && !this.missions.still; }
  _sub(h) { this.missions.sub(h, this.weather.grip); }
  _extra() { const m = this.missions; return [m.runner && m.runner.d.obb, ...m.units.map((u) => u.d.obb), ...m.parked.map((q) => q.obb)].filter(Boolean); }

  step(dt) {
    super.step(dt); const m = this.missions; if (m.state === 'chase') this.manners.reset(); // üldözésnél nincs „lassabban” figyelmeztetés
    if (m.ramT) { const k = m.ramT; m.ramT = 0; if ((this.ramC || 0) <= 0) { this.ramC = 0.3; this.audio.crash(k); this.rig.shake = Math.min(1, k * 0.08); } } this.ramC = (this.ramC || 0) - dt; if (m.still) this.input.throttle = 0;
  }
  _visual(dt) {
    super._visual(dt); const { drive: d, amb, missions: m, traffic: t } = this, g = amb.guest; follow(g, d, 0); g.odo += d.v * dt; g.color = (amb.beacons ? 0xff0000 : 0) | (Math.round(this.eco.dirt * 200) << 8); g.head = !!amb.head; g.ind = amb.ind; g.hide = this.cockpit;
    t.guests = [g, ...(m.runner ? [m.runner.g] : []), ...m.units.map((u) => u.g), ...m.parked]; for (const q of m.parked) q.v = 0;
    const L = []; for (const c of t.cars) { const q = Math.hypot(c.x - d.x, c.z - d.z); if (q < 45 && !c.big && !c.tr) L.push([q, c]); } if (m.runner) L.push([0, m.runner.g]); this.plates.update(L.sort((a, b) => a[0] - b[0]).slice(0, 9).map((q) => q[1]));
    const M = (this.marks.length = 0, this.marks); if (m.runner) M.push({ x: m.runner.d.x, z: m.runner.d.z, col: '#e5352d', keep: true }); for (const u of m.units) M.push({ x: u.d.x, z: u.d.z, col: '#2f6fe0' }); if (m.target && m.target.seg && m.locked) M.push({ x: m.target.x, z: m.target.z, col: '#f0a500', keep: m.state === 'hunt' }); void U;
  }
  applyQuality() { super.applyQuality(); this.hud.map.posts = this.posts; }

  action(a, key) {
    const m = this.missions; if (this.state === 'play' && !this.garage) {
      if (a.startsWith('opt')) return m.option(+a[3]); if (a === 'query') { const ok = m.query(); if (ok) this.audio.click(); return ok; }
      if (a === 'alarm' && m.state === 'chase') { if (!m.callHelp(this.drive)) this.hud.toast(m.ct < 6 ? 'Még nem kérhetsz erősítést' : 'Most nincs szabad egység'); return true; } if (a === 'alarm' && m.state === 'szallit') return m.handover();
      if (a === 'enter' && m.state === 'done') { this.hud.result(null); m.state = 'base'; return true; } if (a === 'toBase') { this.hud.result(null); m.toBase(this.drive); return true; }
      if (m.still && a === 'act') return false;
    }
    return super.action(a, key);
  }
  event(e, d) {
    const { hud, audio, nav } = this, say = (k, t, r = 4) => nav.say([].concat(k), t, r);
    if (e === 'go') { hud.result(null); return; }
    if (e === 'toBase') { hud.toast('Vissza a kapitányságra'); return; }
    if (e === 'alarm') { audio.pager(); hud.toast(`Hívás: ${d.title}, ${d.street}`, 'bad'); say(['r-hivas', 'r:' + d.title, 'u:' + d.name], `Minden egységnek! ${d.title}. ${d.street}.`); return; }
    if (e === 'hurry') { hud.toast('Fél perced maradt odaérni!', 'bad'); say('felperc', 'Már csak fél perced van.', 3); return; }
    if (e === 'base') { audio.success(); hud.toast(`A kapitányságon vagy. +${d.bonus} pont`, 'good'); this._promoted(d.rank); return; }
    if (e === 'bolo') { audio.caution(); hud.toast(`Körözött autó a közelben: ${d.text}, ${d.plate}`, 'bad'); say(['r-korozes', 'k:' + colorName(d.c.color), 't:' + d.c.type, 'r-rendszam', ...[...d.plate.replace(/[ -]/g, '')].map((q) => 'b:' + q)], `Figyelem! Körözött autó a közelben: ${d.text}. Rendszám: ${spell(d.plate)}.`, 2); return; }
    if (e === 'boloOut') { hud.toast('A körözött autó elhagyta a környéket'); return; }
    if (e === 'red') { hud.toast(`Áthajtott a piroson: ${describe(d)}, ${plateOf(d)}`, 'bad'); return; }
    if (e === 'asked') { if (d.bad) audio.caution(); else audio.relay(true); hud.toast(`${plateOf(d.c)}: ${d.r}`, d.bad === 2 ? 'bad' : ''); if (d.bad === 2) say('r-talalat', 'Figyelem! Találat a nyilvántartásban.', 3); return; }
    if (e === 'stop') { hud.result(null); this.amb.beacons = true; audio.click(); say('r-allj', 'Rendőrség! Húzódjon félre, és álljon meg!'); return; }
    if (e === 'left') { hud.toast('Túl messze mentél, a vezető továbbhajtott'); return; }
    if (e === 'card') { audio.pickup(); return; }
    if (e === 'blow') { (d.alc >= 0.25 ? audio.caution() : audio.relay(true)); return; } if (e === 'trunk') { d.trunk ? audio.caution() : audio.relay(true); return; }
    if (e === 'small') { const W = { let: 'el kellett volna engedni', fine: 'bírság járt volna', arrest: 'el kellett volna fogni' }; this.amb.beacons = this.amb.siren = false; d.right ? audio.success() : audio.fail(); hud.toast(d.right ? `${d.k === 'fine' ? 'Bírság kiszabva' : 'Minden rendben, mehet'}. +${d.pts} pont, +${ft(d.pay)}` : `Hibás döntés: ${W[d.want]}${d.want === 'let' ? '' : ', ' + d.why}. ${d.pts < 0 ? '−' : '+'}${Math.abs(d.pts)} pont`, d.right ? 'good' : 'bad'); this._promoted(d.rank); return; }
    if (e === 'wrong') { audio.fail(); this.amb.beacons = this.amb.siren = false; hud.toast('Jogtalan elfogás! Nem volt rá ok. −80 pont', 'bad'); return; }
    if (e === 'chase') { this.amb.beacons = this.amb.siren = true; hud.result(null); audio.caution(); hud.warn('Menekül!', `${describe(d.src)}, ${plateOf(d.src)}`); say('r-menekul', 'A gyanúsított menekül! Kövesd!'); return; }
    if (e === 'units') { audio.relay(true); hud.toast(`Úton az erősítés: ${d} járőrkocsi`, 'good'); say('r-erosites', 'Vettem, küldjük az erősítést.'); return; }
    if (e === 'strip') { audio.relay(true); hud.toast('Szögesszárat fektetnek le a menekülő elé', 'good'); say('r-szeg', 'Lefektettük a szögesszárat.'); return; }
    if (e === 'flat') { audio.crash(6); hud.toast('Ráhajtott a szögesszárra, kilyukadt a gumija!', 'good'); say('r-lyuk', 'Telitalálat, kilyukadt a gumija!'); return; } if (e === 'miss') { hud.toast('Kikerülte a szögesszárat'); return; }
    if (e === 'caught') { audio.success(); hud.toast(d.why === 'box' ? 'Bekerítetted, megadja magát!' : 'Összetört az autója, megállt!', 'good'); say('r-megallt', 'Megállt! Fogd el a tettest!'); return; }
    if (e === 'failed') { audio.fail(); this.amb.beacons = this.amb.siren = false; hud.result(d); say(d.title.startsWith('Későn') ? 'r-keso' : 'r-elszokott', d.title + '.'); this._serviceTip(); return; }
    if (e === 'hunt') { audio.caution(); hud.toast(`A keresett autó: ${describe(d)}, ${plateOf(d)}`, 'bad'); say('r-keresett', 'A keresett autó a közelben van.'); return; } if (e === 'gone') { hud.toast('A bejelentett autó már nincs a környéken'); return; }
    if (e === 'loaded') { this.amb.siren = false; audio.pickup(); hud.toast(`Irány: ${d.post.name}`, 'good'); say('r-eloallitas', 'A gyanúsított a kocsiban. Vidd be a kapitányságra!'); return; }
    if (e === 'finished') { this.amb.beacons = this.amb.siren = false; audio.success(); hud.result(d); say('r-kesz', 'Szép munka!'); this._serviceTip(); return; }
    super.event(e, d);
  }
}
