// A vezetőfülke középső kijelzője: térkép, következő kanyar, visszaszámláló, hátralévő út.
import { ALERTS, distText } from '../game/navigation.js';
import { clamp } from '../core/utils.js';

const F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif', W = 960, H = 600;
const two = (n) => String(n).padStart(2, '0');

export class NavScreen {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H; this.g = this.canvas.getContext('2d', { willReadFrequently: true }); this.icons = {};
  }
  _icon(name, x, y, size, color) {
    const p = (this.icons[name] ||= new Path2D(document.querySelector(`#n-${name} path`)?.getAttribute('d') || '')), g = this.g;
    g.save(); g.translate(x, y); g.scale(size / 24, size / 24); g.strokeStyle = color; g.lineWidth = 2.7; g.lineCap = g.lineJoin = 'round'; g.stroke(p); g.restore();
  }
  _text(t, x, y, px, w, color, align = 'left', max) { const g = this.g; g.font = `${w} ${px}px ${F}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y, max); }
  _box(x, y, w, h, r, c) { const g = this.g; g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }

  /** o: {map, opt, nav, m: küldetés, eco, street, clock, temp, limit, kmh} */
  draw(o) {
    const { g } = this, i = o.nav.info, j = o.m.job, night = o.opt.night, bar = night ? 'rgba(28,33,44,.96)' : 'rgba(255,255,255,.96)', ink = night ? '#f2f5f9' : '#20282e', dim = night ? '#9aa6b6' : '#6a757c';
    o.map.draw(g, W, H, o.opt); g.setTransform(1, 0, 0, 1, 0, 0); g.lineJoin = 'round';
    // utasítás: nagy nyíl, távolság, teendő, utca
    if (i) {
      this._box(14, 14, 610, 138, 22, '#1d63d8'); this._icon(i.icon, 30, 30, 104, '#fff');
      this._text(i.big, 156, 52, 58, 800, '#fff', 'left', i.then ? 330 : 450); this._text(i.main, 156, 95, 31, 600, '#fff', 'left', 450); this._text(i.sub || '', 156, 128, 27, 500, '#cfe0ff', 'left', 450);
      if (i.then) { this._box(498, 28, 112, 46, 14, 'rgba(255,255,255,.18)'); this._text('majd', 510, 52, 24, 600, '#fff'); this._icon(i.then, 562, 32, 38, '#fff'); }
    } else { this._box(14, 14, 380, 92, 22, '#1d63d8'); this._text('Készenlét', 40, 47, 42, 800, '#fff'); this._text('Nincs úti cél', 40, 82, 26, 500, '#cfe0ff'); }
    this._box(W - 252, 14, 238, 48, 16, bar); this._text(o.clock, W - 236, 39, 31, 700, ink); this._text(`${o.temp} °C`, W - 28, 39, 27, 600, dim, 'right');
    const a = o.nav.alert; if (a) { this._box(W - 252, 72, 238, 60, 16, bar); o.map._pin(g, W - 222, 102, 18, { dugo: '#e5352d', boja: '#f59a1b', sav: '#f59a1b', baleset: '#c4161f', defekt: '#f59a1b', lezaras: '#c4161f', vonat: '#33405a' }[a.kind], a.kind); this._text(ALERTS[a.kind].text, W - 192, 92, 25, 700, ink, 'left', 168); this._text(distText(a.d), W - 192, 117, 22, 500, dim); }
    // utcanév, sebesség és korlátozás
    if (o.street) { g.font = `700 28px ${F}`; const w = Math.min(420, g.measureText(o.street).width + 44); this._box(W / 2 - w / 2, H - 148, w, 42, 21, 'rgba(29,99,216,.94)'); this._text(o.street, W / 2, H - 126, 28, 700, '#fff', 'center', 384); }
    const over = o.kmh > o.limit + 6; g.fillStyle = over ? '#e5352d' : bar; g.beginPath(); g.arc(62, H - 154, 46, 0, 7); g.fill(); this._text(Math.round(o.kmh), 62, H - 162, 44, 800, over ? '#fff' : ink, 'center'); this._text('km/h', 62, H - 131, 18, 600, over ? '#fff' : dim, 'center');
    g.fillStyle = '#fff'; g.beginPath(); g.arc(130, H - 134, 25, 0, 7); g.fill(); g.strokeStyle = '#d5202a'; g.lineWidth = 6; g.stroke(); this._text(o.limit, 130, H - 133, 26, 800, '#111', 'center');
    // alsó sáv: visszaszámláló, érkezés, távolság, beteg állapota
    this._box(14, H - 94, W - 28, 80, 22, bar);
    const own = o.m.panel && o.m.panel(); // a rendőrös játék saját alsó sávja: { a: [érték, felirat, rossz-e], b: [érték, felirat, 0–1], idle }
    if (own && (own.a || own.b || o.nav.route)) {
      const cell = (x, t, b, c = ink) => { this._text(t, x, H - 62, 42, 800, c); this._text(b, x, H - 31, 21, 500, dim); }, bad = night ? '#ff6b66' : '#d3201d';
      if (own.a) cell(40, own.a[0], own.a[1], own.a[2] ? bad : ink); if (o.nav.route) { cell(own.a ? 262 : 40, `${Math.max(1, Math.round(o.nav.eta / 60))} perc`, 'várható menetidő'); cell(own.a ? 486 : 300, distText(o.nav.left), 'hátralévő út'); }
      if (own.b) { const c = clamp(own.b[2], 0, 1); cell(690, own.b[0], own.b[1]); this._box(800, H - 70, 128, 16, 8, night ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.12)'); if (c > 0.01) this._box(800, H - 70, Math.max(16, 128 * c), 16, 8, c > 0.5 ? '#1fa860' : c > 0.25 ? '#e79a00' : '#e5352d'); }
    } else if (own) this._text(own.idle, W / 2, H - 53, 32, 600, dim, 'center');
    else if (j || o.nav.route) {
      const cell = (x, t, b, c = ink) => { this._text(t, x, H - 62, 42, 800, c); this._text(b, x, H - 31, 21, 500, dim); };
      if (j) {
        const s = Math.max(0, Math.ceil(j.left)), busy = o.m.state === 'loading' || o.m.state === 'unloading', bad = night ? '#ff6b66' : '#d3201d';
        cell(40, Math.floor(s / 60) + ':' + two(s % 60), j.kind === 'hospital' ? 'idő a kórházig' : 'idő a sérülthöz', busy ? dim : j.left < 45 ? bad : ink);
        const c = clamp(j.cond, 0, 100), col = c > 60 ? '#1fa860' : c > 30 ? '#e79a00' : '#e5352d'; cell(690, Math.ceil(c) + '%', 'beteg állapota', col); this._box(800, H - 70, 128, 16, 8, night ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.12)'); if (c > 0) this._box(800, H - 70, Math.max(16, 1.28 * c), 16, 8, col);
      }
      if (o.nav.route) { cell(j ? 262 : 40, `${Math.max(1, Math.round(o.nav.eta / 60))} perc`, 'várható menetidő'); cell(j ? 486 : 300, distText(o.nav.left), 'hátralévő út'); }
    } else this._text('Várjuk a következő riasztást', W / 2, H - 53, 32, 600, dim, 'center');
  }
}
