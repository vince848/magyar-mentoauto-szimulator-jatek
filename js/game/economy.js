// Pénz, üzemanyag és tisztaság: a mentés a böngészőben marad.
import { clamp, lerp } from '../core/utils.js';

export const PAY = { near: 10000, far: 20000, nearM: 3500, farM: 9000, death: 5000 };
export const FUEL = { range: 24000, price: 3600, spare: 0.15, spareCost: 2000 };   // hatótáv méterben, teli tank ára, vészhelyzeti adag
export const WASH = { price: 1500, dry: 17000, wet: 7500 };                          // ennyi méter alatt lesz teljesen koszos

export const ft = (n) => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0Ft';

export class Economy {
  constructor(key = 'mento-penz') {
    this.key = key; this.money = 10000; this.fuel = 0.7; this.dirt = 0.2; this.tank = 1; // tank: a gyárihoz képest hányszoros méret
    this.t = 0; this.low = false;
    try {
      const s = JSON.parse(localStorage.getItem(this.key) || 'null');
      if (s && Number.isFinite(s.money)) { this.money = s.money; this.fuel = clamp(+s.fuel || 0, 0, 1); this.dirt = clamp(+s.dirt || 0, 0, 1); }
    } catch { /* új kezdés */ }
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify({ money: Math.round(this.money), fuel: +this.fuel.toFixed(4), dirt: +this.dirt.toFixed(4) })); } catch { /* nincs tárhely */ } }
  add(n) { this.money += n; this.save(); return n; }
  /** Fuvardíj a megtett (tervezett) út hossza szerint, 500 Ft-ra kerekítve. */
  static fare(m) { return Math.round(lerp(PAY.near, PAY.far, clamp((m - PAY.nearM) / (PAY.farM - PAY.nearM), 0, 1)) / 500) * 500; }

  /** Fogyasztás és koszolódás menet közben. */
  drive(dt, speed, throttle, wet, ground) {
    const m = speed * dt;
    this.fuel = Math.max(0, this.fuel - ((m * (0.8 + 0.4 * throttle)) / FUEL.range + dt * 0.000012) / this.tank);
    this.dirt = Math.min(1, this.dirt + (m / lerp(WASH.dry, WASH.wet, wet)) * (ground ? 5 : 1));
    if ((this.t += dt) > 5) { this.t = 0; this.save(); }
  }
  get needFuel() { return this.fuel < 0.34; }
  get needWash() { return this.dirt > 0.85; }
  fuelCost() { return Math.round(((1 - this.fuel) * FUEL.price * this.tank) / 100) * 100; }
}
