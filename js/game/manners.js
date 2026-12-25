// Vezetési stílus figyelése: sok ütközés, durván bevett kanyar vagy megcsúszás után figyelmeztet.
import { clamp } from '../core/utils.js';

const G = 9.81, WINDOW = 45; // ennyi másodpercen belül számít „soknak” az ütközés

export class Manners {
  /** warn({ title, text, say }): a figyelmeztetés kiírása és bemondása. */
  constructor(warn) { this.warn = warn; this.reset(); }
  reset() { this.t = 0; this.hits = []; this.turn = 0; this.slide = 0; this.quiet = 0; this.rough = []; }

  /** Egy ütközés; speed: az ütközés ereje (m/s). */
  hit(speed, patient) {
    this.hits.push(this.t); if (speed > 7) this.hits.push(this.t); // a nagy csattanás kettőnek számít
    this.hits = this.hits.filter((q) => this.t - q < WINDOW); if (this.hits.length < 3 || this.quiet > 0) return;
    this.hits.length = 0; this._say('Vezess óvatosabban!', patient ? 'Sokat ütközöl, és beteg van a kocsiban' : 'Sokat ütközöl', patient ? 'ov-beteg' : 'ov-utk');
  }
  /** d: a mentő mozgása, grip: az út tapadása (1 = száraz aszfalt). */
  update(dt, d, grip, patient) {
    this.t += dt; this.quiet = Math.max(0, this.quiet - dt); const v = Math.abs(d.v), lat = v * Math.abs(d.yaw), side = Math.sign(d.yaw);
    // lendületes kanyar: egy irányban, nagy oldalgyorsulással, jelentős elfordulással
    const lim = 0.62 * G * clamp(grip, 0.35, 1); if (v > 11.5 && lat > lim && (side === this.side || !this.turn)) { this.side = side; this.turn += Math.abs(d.yaw) * dt; } else this.turn = Math.max(0, this.turn - dt * 0.9);
    this.slide = v > 8 && Math.abs(d.u) > 2.2 ? this.slide + dt : Math.max(0, this.slide - dt); // keresztbe álló, csúszó kocsi
    if (this.turn < 0.62 && this.slide < 0.55) return; const slid = this.slide >= 0.55; this.turn = this.slide = 0; if (this.quiet > 0) return;
    this._say(slid ? 'Megcsúsztál! Vezess óvatosabban!' : 'Lassabban a kanyarban!', patient ? 'Beteg van a kocsiban, vezess óvatosabban' : slid ? 'Fékezz le, mielőtt kanyarodsz' : 'Vezess óvatosabban', patient ? 'ov-beteg' : 'ov-kanyar');
  }
  _say(title, text, say) { this.quiet = 9; this.warn({ title, text, say }); }
}
