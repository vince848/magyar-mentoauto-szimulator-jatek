// Pályafutás: szolgálati rangok, összesítés és a mentő pénzért vehető fejlesztései. A mentés a böngészőben marad.
import { clamp } from '../core/utils.js';

/** Rangok az összegyűjtött pontok szerint. Minden rang 500 Ft-tal emeli a fuvardíjat. */
export const RANKS = [
  { at: 0, name: 'Próbaidős' }, { at: 800, name: 'Gépkocsivezető' }, { at: 2500, name: 'Rutinos gépkocsivezető' }, { at: 5500, name: 'Első gépkocsivezető' },
  { at: 10000, name: 'Csoportvezető' }, { at: 17000, name: 'Szolgálatvezető' }, { at: 28000, name: 'A 104 legendája' },
];
export const RANK_PAY = 500;
/** Az egyes fokozatokhoz szükséges rang (a RANKS sorszáma). */
export const NEED_RANK = [0, 1, 3];
/** Fejlesztések: három fokozat, a hatást a mods() számolja. */
export const UPGRADES = [
  { id: 'fek', name: 'Fékek', icon: 'i-brake', price: [20000, 40000, 65000], text: 'Rövidebb féktáv', gain: ['8%', '16%', '24%'].map((g) => g + '-kal erősebb fék') },
  { id: 'gumi', name: 'Gumik', icon: 'i-tyre', price: [20000, 40000, 65000], text: 'Jobb tapadás kanyarban, esőben és hóban', gain: ['5%', '10%', '15%'].map((g) => g + '-kal jobb tapadás') },
  { id: 'motor', name: 'Motor', icon: 'i-engine', price: [30000, 55000, 90000], text: 'Élénkebb gyorsulás', gain: ['7%', '14%', '21%'].map((g) => g + '-kal erősebb gyorsulás') },
  { id: 'tank', name: 'Üzemanyagtank', icon: 'i-fuel', price: [12000, 25000, 45000], text: 'Ritkábban kell tankolni', gain: ['20%', '40%', '60%'].map((g) => g + '-kal nagyobb tank') },
  { id: 'hordagy', name: 'Rugózott hordágy', icon: 'i-stretcher', price: [15000, 30000, 50000], text: 'Ütközéskor kíméli a beteget', gain: ['20%', '40%', '60%'].map((g) => g + '-kal kisebb sérülés') },
];

/** Egy pályafutás leírása; a rendőrös játék sajátot ad meg (rendor/palya.js). */
export const MEDIC = {
  key: 'mento-palya', ranks: RANKS, rankPay: RANK_PAY, needRank: NEED_RANK, upgrades: UPGRADES, per: 'fuvaronként',
  mods: (l) => ({ brake: 1 + 0.08 * l.fek, grip: 1 + 0.05 * l.gumi, power: 1 + 0.07 * l.motor, hurt: 1 - 0.2 * l.hordagy }), tank: (l) => 1 + 0.2 * l.tank,
  stats: (s) => [['Ellátott beteg', s.done], ['Elhunyt', s.lost], ['Sorozat (legjobb)', `${s.run} (${s.best})`]], pay: 'Összes fuvardíj', busy: 'Riasztás közben nem szerelhető',
};
const int = (v, max = 1e9) => clamp(Math.floor(+v) || 0, 0, max);

export class Career {
  constructor(eco, cfg = MEDIC) {
    this.cfg = cfg; this.eco = eco; this.xp = 0; this.stat = { done: 0, lost: 0, m: 0, earned: 0, run: 0, best: 0, ...cfg.zero }; this.level = Object.fromEntries(cfg.upgrades.map((u) => [u.id, 0]));
    try {
      const s = JSON.parse(localStorage.getItem(cfg.key) || 'null');
      if (s) { this.xp = int(s.xp); for (const k in this.stat) this.stat[k] = int(s.stat?.[k]); for (const k in this.level) this.level[k] = int(s.level?.[k], 3); }
    } catch { /* új kezdés */ }
    this.apply();
  }
  save() { try { localStorage.setItem(this.cfg.key, JSON.stringify({ xp: this.xp, stat: this.stat, level: this.level })); } catch { /* nincs tárhely */ } }

  get rank() { const RANKS = this.cfg.ranks; let r = 0; while (r < RANKS.length - 1 && this.xp >= RANKS[r + 1].at) r++; return r; }
  get rankName() { return this.cfg.ranks[this.rank].name; }
  /** Előrehaladás a következő rangig: { k: 0–1, left: hiányzó pont, next: név } */
  get progress() { const RANKS = this.cfg.ranks, r = this.rank, a = RANKS[r], b = RANKS[r + 1]; return b ? { k: (this.xp - a.at) / (b.at - a.at), left: b.at - this.xp, next: b.name } : { k: 1, left: 0, next: '' }; }
  /** A rang után járó pótlék fuvaronként. */
  get bonus() { return this.rank * this.cfg.rankPay; }

  /** Pont jóváírása; előléptetéskor az új rang nevével tér vissza. */
  add(points) { const r = this.rank; this.xp += Math.max(0, Math.round(points)); this.save(); return this.rank > r ? this.rankName : ''; }
  delivered(points, meters, pay) { const s = this.stat; s.done++; s.m += Math.round(meters); s.earned += pay; s.best = Math.max(s.best, ++s.run); return this.add(points); }
  died() { this.stat.lost++; this.stat.run = 0; this.save(); }

  /** Megvehető-e a következő fokozat? { ok, max, price, why } */
  offer(id) {
    const { ranks: RANKS, needRank: NEED_RANK } = this.cfg, u = this.cfg.upgrades.find((q) => q.id === id), l = this.level[id]; if (!u || l >= 3) return { ok: false, max: true };
    const price = u.price[l], need = NEED_RANK[l]; if (this.rank < need) return { ok: false, price, why: `${RANKS[need].name} rang kell hozzá` };
    const miss = price - this.eco.money; return miss > 0 ? { ok: false, price, miss } : { ok: true, price };
  }
  buy(id) { const o = this.offer(id); if (!o.ok) return false; this.level[id]++; this.eco.add(-o.price); this.save(); this.apply(); return true; }

  /** A fejlesztések hatása a vezetésre és a fogyasztásra. */
  apply() {
    this.mods = this.cfg.mods(this.level); this.eco.tank = this.cfg.tank(this.level);
  }
}
