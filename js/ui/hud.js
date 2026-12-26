// Kezelőfelület: panelek, sebességmérő, kapcsolók, menü, értesítések.
import { QUALITY, WEATHER } from '../config.js';
import { ALERTS, NAV_COLORS, distText } from '../game/navigation.js';
import { ft } from '../game/economy.js';
import { TREAT } from '../game/ellatas.js';
import { NEED_RANK, RANKS, RANK_PAY, UPGRADES } from '../game/palya.js';
import { MapView } from './map.js';
import { NavScreen } from './navscreen.js';
import { clamp, lerp } from '../core/utils.js';
import { BP } from '../terkep.js';

const $ = (id) => document.getElementById(id);
const css = (n) => '#' + n.toString(16).padStart(6, '0');
const mmss = (t) => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = (n) => `<svg class="ico"><use href="#${n}"/></svg>`;
const W_ICON = { tiszta: 'i-sun', eso: 'i-rain', ho: 'i-snow', kod: 'i-fog' };

export const OPTIONS = {
  time: { label: 'Napszak', items: [['nappal', 'Nappal', 'i-sun'], ['ejszaka', 'Éjszaka', 'i-moon']] },
  weather: { label: 'Időjárás', items: Object.entries(WEATHER).map(([k, w]) => [k, w.label, W_ICON[k]]) },
  scope: { label: 'Terület', items: [['budapest', 'Budapest 1:1'], ['vegyes', 'Környék'], ['orszag', 'Országos']] },
  quality: { label: 'Grafika', items: Object.entries(QUALITY).map(([k, q]) => [k, q.label]) },
};

export class Hud {
  constructor(game, onAction, input) {
    this.game = game; this.onAction = onAction; this.cache = {}; this.mt = 0; this.nt = 0;
    for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { onAction(b.dataset.act); if (b.closest('#hud')) b.blur(); });
    for (const b of document.querySelectorAll('[data-hold]')) input.bind(b, b.dataset.hold);
    this.gauge = $('gauge').getContext('2d'); this.mini = $('miniMap'); this.mctx = this.mini.getContext('2d');
    this.navScreen = new NavScreen();
    this._options($('opts'), ['time', 'weather', 'scope', 'quality']); this._options($('weatherPop'), ['time', 'weather']);
    $('careBtns').innerHTML = TREAT.map((t, i) => `<button type="button" data-i="${i}" title="${t.name} (${i + 1})">${icon(t.icon)}<span class="lg">${t.name}</span><span class="sm">${t.short || t.name}</span><kbd>${i + 1}</kbd></button>`).join(''); this.careBtn = [...$('careBtns').children]; for (const b of this.careBtn) b.addEventListener('click', () => { onAction('ell' + (+b.dataset.i + 1)); b.blur(); });
    this._bigMap(); $('mapName').textContent = BP ? 'Budapest' : 'Magyarország'; $('credit').hidden = $('credit2').hidden = !BP; $('tagline').textContent = BP ? 'Budapest valódi, 1:1 méretarányú úthálózatán' : 'Budapest és egy kicsinyített Magyarország útjain';
  }
  _options(root, keys) {
    for (const k of keys) {
      const o = OPTIONS[k], d = document.createElement('div'); d.className = 'opt'; d.innerHTML = `<span>${o.label}</span><div class="seg" role="radiogroup" aria-label="${o.label}"></div>`;
      for (const [v, label, ic] of o.items) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.k = k; b.dataset.v = v; b.innerHTML = (ic ? icon(ic) : '') + label; b.addEventListener('click', () => this.game.setOption(k, v)); d.lastChild.append(b); }
      root.append(d);
    }
  }
  syncOptions(opt) {
    for (const b of document.querySelectorAll('.seg button')) b.setAttribute('aria-checked', String(opt[b.dataset.k] === b.dataset.v));
    $('wIcon').setAttribute('href', '#' + (opt.weather === 'tiszta' && opt.time === 'ejszaka' ? 'i-moon' : W_ICON[opt.weather]));
  }
  attach(world) { this.map = new MapView(world); }

  set(id, v, f) { if (this.cache[id] !== v) { this.cache[id] = v; f($(id), v); } }
  text(id, v) { this.set(id, v, (e) => (e.textContent = v)); }
  show(id, on) { this.set('v:' + id, on, () => ($(id).hidden = !on)); }
  press(act, on) { const k = 'p:' + act; if (this.cache[k] !== on) { this.cache[k] = on; for (const b of document.querySelectorAll(`[data-act="${act}"]`)) b.setAttribute('aria-pressed', String(on)); } }

  toast(text, cls = '') { const t = $('toasts'), d = document.createElement('div'); d.textContent = text; d.className = cls; t.append(d); while (t.children.length > 3) t.firstChild.remove(); setTimeout(() => d.remove(), 2900); }
  /** Nagy, sárga figyelmeztetés középen. */
  warn(title, text) { const e = $('warn'); $('warnTitle').textContent = title; $('warnText').textContent = text; e.hidden = false; e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); clearTimeout(this.warnT); this.warnT = setTimeout(() => (e.hidden = true), 4200); }
  progress(p, text) { $('loadBar').style.width = Math.round(p * 100) + '%'; $('loadText').textContent = text; }
  loaded() { $('load').classList.add('done'); setTimeout(() => $('load').remove(), 700); }

  /** Képernyők: 'menu' | 'play' | 'pause' | 'map' */
  screen(s, playing) {
    this.show('menu', (s === 'menu' || s === 'pause') && !this.game.garage); this.show('hud', s === 'play'); this.show('big', s === 'map'); this.show('resetBtn', s === 'pause');
    this.text('startText', playing ? 'Folytatás' : 'Szolgálat kezdése'); this.text('startSub', playing ? 'Vissza a volán mögé' : 'Indulás a Központi Mentőállomásról');
    if (s !== 'play') $('weatherPop').hidden = true;
    if (s === 'map') this.bigOpen();
  }
  toggleWeather() { $('weatherPop').hidden = !$('weatherPop').hidden; }

  _rank(c) { const p = c.progress; return `<div class="rk">${esc(c.rankName)}</div><div class="meter"><i style="width:${Math.round(p.k * 100)}%;background:var(--yellow)"></i></div>`; }
  /** Garázs: rang, összesítés és a vehető fejlesztések. */
  garage(on, G) {
    const el = $('garage'); el.hidden = !on; this.show('menu', !on && (G.state === 'menu' || G.state === 'pause')); if (!on) return;
    const c = G.career, s = c.stat, p = c.progress, busy = !!G.missions.job, was = document.activeElement?.dataset?.buy, top = el.scrollTop, num = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
    const stat = [['Ellátott beteg', num(s.done)], ['Elhunyt', num(s.lost)], ['Sorozat (legjobb)', `${s.run} (${s.best})`], ['Megtett út', num(Math.round(s.m / 1000)) + '\u00a0km'], ['Összes fuvardíj', ft(s.earned)], ['Jó ellátás út közben', num(s.care)]];
    const card = (u) => {
      const l = c.level[u.id], o = c.offer(u.id), note = o.max ? 'Teljesen kiépítve' : busy ? 'Riasztás közben nem szerelhető' : o.why || (o.miss ? `Még ${ft(o.miss)} hiányzik` : `Következő: ${u.gain[l]}`);
      return `<li><svg class="ico"><use href="#${u.icon}"/></svg><div><h3>${u.name}</h3><p>${l ? `Most ${u.gain[l - 1]}` : u.text}</p></div><span class="pips" role="img" aria-label="${l}. fokozat a háromból">${[0, 1, 2].map((i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>
        <small>${note}</small>${o.max ? '<b class="full">Kész</b>' : `<button class="btn" type="button" data-buy="${u.id}"${o.ok && !busy ? '' : ' disabled'}>${ft(o.price)}</button>`}</li>`;
    };
    el.innerHTML = `<div class="inner"><header><h2>Garázs</h2><b class="cash${G.eco.money < 0 ? ' neg' : ''}">${ft(G.eco.money)}</b><button class="btn" type="button" data-close>Bezárás <kbd>U</kbd></button></header>
      <section class="rank"><div><span>Rangod</span><strong>${esc(c.rankName)}</strong></div><div><div class="meter"><i style="width:${Math.round(p.k * 100)}%"></i></div><p>${p.next ? `Még ${num(p.left)} pont a következőig: ${esc(p.next)}` : 'Elérted a legmagasabb rangot'}. ${c.bonus ? `Rangpótlék: +${ft(c.bonus)} fuvaronként.` : `Minden új rang +${ft(RANK_PAY)} fuvaronként.`}</p></div></section>
      <ul class="ups">${UPGRADES.map(card).join('')}</ul><p class="tip">A 2. fokozathoz ${RANKS[NEED_RANK[1]].name}, a 3. fokozathoz ${RANKS[NEED_RANK[2]].name} rang kell.</p>
      <dl class="stats">${stat.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>`;
    el.querySelector('[data-close]').onclick = () => this.onAction('garage'); for (const b of el.querySelectorAll('[data-buy]')) b.onclick = () => G.buy(b.dataset.buy);
    el.scrollTop = top; (el.querySelector(`[data-buy="${was}"]:not(:disabled)`) || el.querySelector('[data-close]')).focus({ preventScroll: true });
  }

  jobCard(m, G) {
    const j = m.job, el = $('job'); let h, key;
    const score = `<div class="row"><span>Pont <b>${m.score}</b></span><span>Rekord <b>${Math.max(m.best, m.score)}</b></span></div>${this._rank(G.career)}`;
    if (j) {
      const kind = j.kind, left = j.left, busy = m.state === 'loading' || m.state === 'unloading', cls = busy ? 'ok' : left < 30 ? 'bad' : left < 60 ? 'low' : '', c = Math.ceil(j.cond);
      el.style.setProperty('--c', css(NAV_COLORS[kind]));
      key = [m.state, Math.ceil(left), c].join();
      const label = busy ? (kind === 'patient' ? 'Ellátás a helyszínen' : 'Betegátadás') : kind === 'patient' ? 'Idő a sérülthöz' : 'Idő a kórházig';
      const state = c > 60 ? ['stabil', 'var(--green)'] : c > 30 ? ['romlik', 'var(--yellow)'] : ['életveszély', '#ff6b66'];
      h = `<div class="timer ${cls}"><span>${label}</span><b>${mmss(Math.ceil(Math.max(0, left)))}</b><div class="meter"><i style="width:${clamp((left / j.lim) * 100, 0, 100)}%"></i></div></div>
        <h2>${esc(j.title)}</h2><p>${esc(j.who)}, ${esc(j.d)}</p><div class="where">${icon('i-pin')}<span>${esc(kind === 'hospital' ? j.hospital : j.street)}</span></div>
        <div class="row"><span>Állapot: <em style="color:${state[1]}">${state[0]}</em></span><b>${c}%</b></div><div class="meter"><i style="width:${c}%;background:${state[1]}"></i></div>
        <div class="row pay"><span>Fuvardíj</span><b>${ft(j.pay)}</b></div>`;
    } else {
      const back = m.state === 'toBase', go = G.nav.target && !back ? G.nav.target.kind : ''; key = m.state + m.score + go + G.career.xp; el.style.setProperty('--c', css(NAV_COLORS.base));
      h = `<h2>${back ? 'Vissza a bázisra' : go === 'fuel' ? 'Tankolás' : go === 'wash' ? 'Autómosás' : 'Készenlét'}</h2><p>${go === 'fuel' ? 'Állj a kútoszlop mellé, és nyomd meg az X gombot.' : go === 'wash' ? 'Gurulj be a mosó közepéig, és nyomd meg az X gombot.' : 'Új riasztás bármikor fogadható.'}</p>${score}`;
    }
    if (this.cache.job !== key) { this.cache.job = key; el.innerHTML = h; }
  }
  navCard(nav) {
    const i = nav.info; this.show('nav', !!i); this.show('eta', !!nav.route);
    if (i) {
      this.set('navIcon', '#n-' + i.icon, (e, v) => e.setAttribute('href', v)); this.text('navBig', i.big); this.text('navMain', i.main); this.text('navSub', i.sub || '');
      this.show('navThen', !!i.then); if (i.then) this.set('navThenIcon', '#n-' + i.then, (e, v) => e.setAttribute('href', v));
    }
    const a = nav.alert; this.show('alert', !!a && !!i);
    if (a && i) { this.text('alertText', ALERTS[a.kind].text); this.text('alertDist', distText(a.d)); this.set('alertPin', a.kind, (e, v) => { const g = e.getContext('2d'); g.clearRect(0, 0, 64, 64); this.map._pin(g, 32, 32, 25, { dugo: '#e5352d', boja: '#f59a1b', sav: '#f59a1b', baleset: '#c4161f', defekt: '#f59a1b', lezaras: '#c4161f', vonat: '#33405a' }[v], v); }); }
  }
  /** Betegellátás: a tünet, a hátralévő idő és az öt választható ellátás. */
  careCard(m) {
    const c = m.care.cur; this.show('care', !!c); this.set('careOn', !!c, (e, v) => document.body.classList.toggle('caring', v)); if (!c) return;
    this.text('careText', c.text); this.set('care', !!c.crit, (e, v) => e.classList.toggle('crit', v)); this.set('careBar', Math.round((1 - c.t / c.T) * 100), (e, v) => (e.style.width = v + '%'));
    const key = c.id + c.wrong.join() + c.hint; if (this.cache.careKey === key) return; this.cache.careKey = key;
    this.careBtn.forEach((b, i) => { b.disabled = c.wrong.includes(TREAT[i].id); b.classList.toggle('hint', c.hint && TREAT[i].id === c.need); });
  }
  /** Jobb felső sáv: üzemanyag, tisztaság, pénz. */
  carCard(e) {
    const f = Math.round(e.fuel * 100), c = Math.round((1 - e.dirt) * 100);
    this.text('fuelText', f + '%'); this.set('fuelBar', f, (q, v) => { q.style.width = v + '%'; q.style.background = v < 12 ? 'var(--red)' : v < 34 ? 'var(--yellow)' : 'var(--green)'; }); this.set('fuel', f < 12, (q, v) => q.classList.toggle('low', v));
    this.text('washText', c > 60 ? 'Tiszta' : c > 15 ? 'Poros' : 'Koszos'); this.set('washBar', c, (q, v) => { q.style.width = v + '%'; q.style.background = v <= 15 ? '#b07a3c' : v <= 60 ? '#c9b382' : '#5db7ea'; });
    this.text('moneyText', ft(e.money)); this.set('money', e.money < 0, (q, v) => q.classList.toggle('neg', v));
  }

  drawGauge(kmh, rpm, gear, limit, ind, blink) {
    const g = this.gauge, C = 180, a0 = Math.PI * 0.76, a1 = Math.PI * 2.24, max = 140, F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif'; g.clearRect(0, 0, 360, 360);
    g.fillStyle = 'rgba(11,18,19,.66)'; g.beginPath(); g.arc(C, C, 176, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.stroke();
    const A = (v) => lerp(a0, a1, clamp(v / max, 0, 1)); g.lineCap = 'butt'; g.lineWidth = 13;
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(C, C, 153, a0, a1); g.stroke();
    if (kmh > 0.5) { g.strokeStyle = kmh > limit + 40 ? '#ee3b38' : '#ffd21a'; g.beginPath(); g.arc(C, C, 153, a0, A(kmh)); g.stroke(); }
    g.fillStyle = '#dbe4e3'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 22px ${F}`; g.strokeStyle = '#dbe4e3'; g.lineWidth = 3;
    for (let v = 0; v <= max; v += 10) { const a = A(v), c = Math.cos(a), s = Math.sin(a), big = v % 20 === 0; g.beginPath(); g.moveTo(C + c * 142, C + s * 142); g.lineTo(C + c * (big ? 126 : 134), C + s * (big ? 126 : 134)); g.stroke(); if (big) g.fillText(v, C + c * 106, C + s * 106); }
    for (const d of [-1, 1]) if (ind === d) { const X = (q) => C + d * q; g.fillStyle = blink ? '#35e07a' : 'rgba(53,224,122,.18)'; g.beginPath(); [[74, -70], [48, -92], [48, -79], [22, -79], [22, -61], [48, -61], [48, -48]].forEach(([x, y], k) => (k ? g.lineTo(X(x), C + y) : g.moveTo(X(x), C + y))); g.fill(); }
    g.fillStyle = '#fff'; g.font = `700 104px ${F}`; g.fillText(Math.round(kmh), C, C - 2); g.font = `600 26px ${F}`; g.fillStyle = '#a9b6b5'; g.fillText('km/h', C, C + 62);
    g.font = `700 26px ${F}`; g.fillStyle = '#fff'; g.fillText(gear, C, C + 104);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 6; g.beginPath(); g.moveTo(C - 60, C + 134); g.lineTo(C + 60, C + 134); g.stroke(); g.strokeStyle = rpm > 3.6 ? '#ee3b38' : '#4d8bff'; g.beginPath(); g.moveTo(C - 60, C + 134); g.lineTo(C - 60 + 120 * clamp(rpm / 4.4, 0, 1), C + 134); g.stroke();
  }

  update(dt, G) {
    const { drive: d, amb, missions: m, nav } = G, kmh = Math.abs(d.v) * 3.6;
    this.jobCard(m, G); this.navCard(nav); this.careCard(m); this.carCard(G.eco);
    this.press('beacons', amb.beacons); this.press('siren', amb.siren); this.press('lights', amb.head); this.press('wiper', amb.wiper > 0); this.press('voice', nav.voice); this.press('mute', !G.audio.muted);
    this.set('sIcon', G.audio.muted ? '#i-mute' : '#i-sound', (e, v) => e.setAttribute('href', v));
    this.text('wiperLabel', ['Ablaktörlő', 'Törlő lassú', 'Törlő gyors'][amb.wiper]); this.text('camLabel', G.cockpit ? 'Külső nézet' : 'Vezetőfülke'); this.text('toneLabel', G.toneLabel);
    const sv = G.service, free = (m.state === 'base' || m.state === 'toBase' || m.state === 'done') && !sv.job && !sv.prompt; this.show('alarm', free && $('result').hidden);
    const p = m.prompt || sv.prompt; this.show('prompt', !!p);
    if (p) { this.text('promptText', p.ready ? p.text : p.wait || 'Állj meg a zónában'); this.set('promptIcon', p.kind === 'fuel' || p.kind === 'spare' ? '#i-fuel' : p.kind === 'wash' ? '#i-wash' : '#i-stretcher', (e, v) => e.setAttribute('href', v)); this.text('promptSub', p.ready ? 'Nyomd meg az X gombot' : p.text); this.set('prompt', p.ready, (e, v) => e.classList.toggle('wait', !v)); }
    const busy = m.state === 'loading' || m.state === 'unloading', sj = sv.job; this.show('progress', busy || !!sj);
    if (sj) { const e = $('progress'); e.firstElementChild.textContent = sj.kind === 'wash' ? 'Mosás…' : `Tankolás… ${Math.round(G.eco.fuel * 100)}%`; e.lastElementChild.firstElementChild.style.width = Math.round((sv.progress || 0) * 100) + '%'; }
    if (busy) { const e = $('progress'); e.firstElementChild.textContent = m.state === 'loading' ? 'A sérült beemelése…' : 'Betegátadás a sürgősségin…'; e.lastElementChild.firstElementChild.style.width = Math.round((m.progress || 0) * 100) + '%'; }
    this.drawGauge(kmh, d.rpm, d.v < -0.3 ? 'R' : kmh < 0.6 ? 'N' : d.gear, (d.near ? d.near.e.spec.speed : 14) * 3.6, amb.ind, amb.blink); this.press('indL', amb.ind < 0 && amb.blink); this.press('indR', amb.ind > 0 && amb.blink);
    if ((this.mt -= dt) <= 0) {
      this.mt = 0.066; const c = this.mini, k = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k);
      if (w && h) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } this.map.draw(this.mctx, w, h, this._navOpt(G, h / lerp(250, 520, clamp(kmh / 100, 0, 1)), k * 0.95, 0.68)); }
      this.text('street', G.street || ''); this.text('limit', String(G.limit)); this.set('mini', kmh > G.limit + 6, (e, v) => e.classList.toggle('over', v));
      if (nav.route) { const min = Math.max(1, Math.round(nav.eta / 60)); this.text('etaMin', String(min)); this.text('etaKm', distText(nav.left)); this.text('etaAt', G.clockAt(nav.eta)); }
    }
    if (G.cockpit && (this.nt -= dt) <= 0) {
      this.nt = 0.1; const o = this._navOpt(G, 600 / lerp(230, 430, clamp(kmh / 100, 0, 1)), 2.1, 0.6);
      this.navScreen.draw({ map: this.map, opt: o, nav, m, eco: G.eco, street: G.street, clock: G.clock, temp: G.temp, limit: G.limit, kmh }); G.navTex.needsUpdate = true;
    }
    this.set('cab', G.cockpit, (e, v) => document.body.classList.toggle('cab', v));
  }
  _navOpt(G, scale, unit, ay) {
    const { drive: d, nav } = G; return { cx: d.x, cz: d.z, scale, rot: d.h + Math.PI, ay, unit, player: d, route: nav.route, routeI: nav.i, target: nav.target, color: nav.target ? css(NAV_COLORS[nav.target.kind]) : '#fff', night: G.opt.time === 'ejszaka', alerts: nav.alerts };
  }

  result(r, on) {
    const el = $('result'); if (!r) { el.hidden = true; return; }
    const btns = '<div class="btns"><button class="btn red">Új riasztás <kbd>N</kbd></button><button class="btn">Vissza a bázisra <kbd>Enter</kbd></button></div>', bal = `<li class="${r.balance < 0 ? 'neg' : ''}"><span>Egyenleg</span><b>${ft(r.balance)}</b></li>`;
    el.innerHTML = r.dead
      ? `<h2>A sérült meghalt</h2><p>${esc(r.who)}, ${esc(r.title.toLowerCase())}. ${r.kind === 'patient' ? 'Nem értél oda időben.' : 'Nem értetek be időben a kórházba.'}</p><ul><li class="neg"><span>Levonás</span><b>${ft(r.pay)}</b></li>${bal}</ul>${btns}`
      : `<h2>Beteg átadva</h2><p>${esc(r.hospital)}, ${mmss(r.t)} alatt</p><ul><li class="sum"><span>Fuvardíj, ${r.km.toFixed(1).replace('.', ',')} km</span><b>+${ft(r.pay)}</b></li>${r.extra ? `<li class="pts"><span>ebből rangpótlék</span><b>${ft(r.extra)}</b></li>` : ''}${r.careAll ? `<li class="pts"><span>ebből ellátás út közben, ${r.careOk} / ${r.careAll} jó</span><b>${ft(r.tip)}</b></li>` : ''}${bal}${r.rank ? `<li class="up"><span>Előléptettek</span><b>${esc(r.rank)}</b></li>` : ''}<li class="pts"><span>Pont: ellátás ${r.base}, idő ${r.time}, állapot ${r.cond}${r.dist ? ', táv ' + r.dist : ''}${r.care ? ', út közben ' + r.care : ''}${r.pen ? ', kár −' + r.pen : ''}</span><b>+${r.sum}</b></li></ul>${btns}`;
    const [a, b] = el.querySelectorAll('button'); a.onclick = () => on('alarm'); b.onclick = () => on('toBase'); el.hidden = false;
  }

  // ───────── nagy térkép ─────────
  _bigMap() {
    const c = $('bigMap'); this.big = { cx: 0, cz: 0, z: 1 }; let drag = null;
    c.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; try { c.setPointerCapture(e.pointerId); } catch { /* nem támogatott */ } });
    c.addEventListener('pointermove', (e) => { if (!drag) return; const s = this.big.s; this.big.cx -= (e.clientX - drag[0]) / s; this.big.cz -= (e.clientY - drag[1]) / s; drag = [e.clientX, e.clientY]; });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => (drag = null));
    c.addEventListener('wheel', (e) => { e.preventDefault(); const b = this.big, k = Math.exp(-e.deltaY * 0.0014), z = clamp(b.z * k, 0.8, BP ? 60 : 16), r = c.getBoundingClientRect(), px = (e.clientX - r.left - r.width / 2) / b.s, pz = (e.clientY - r.top - r.height / 2) / b.s, q = z / b.z; b.cx += px * (1 - 1 / q); b.cz += pz * (1 - 1 / q); b.z = z; }, { passive: false });
  }
  bigOpen() { const d = this.game.drive; this.big = BP ? { cx: clamp(d.x, -5000, 17500), cz: clamp(d.z, -8500, 12500), z: 2.6, s: 0.08 } : { cx: 560, cz: 980, z: 1, s: 0.08 }; }
  drawBig(G) {
    const c = $('bigMap'), k = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (!w) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const b = this.big; b.s = (BP ? Math.min(c.clientWidth, c.clientHeight * 1.2) / 32000 : Math.min(c.clientWidth / 14800, c.clientHeight / 11000)) * b.z; const nav = G.nav;
    this.map.draw(c.getContext('2d'), w, h, { cx: b.cx, cz: b.cz, scale: b.s * k, unit: k, big: true, labels: true, player: G.drive, route: nav.route, routeI: nav.i, target: nav.target, color: nav.target ? css(NAV_COLORS[nav.target.kind]) : '#fff', night: G.opt.time === 'ejszaka' });
  }
}
export { distText };
