// A rendőrös játék kezelőfelülete: szolgálati kártya, igazoltatás, üldözés, összesítés.
import { $, Hud, css, esc, icon, mmss } from '../ui/hud.js';
import { NAV_COLORS, distText } from '../game/navigation.js';
import { ft } from '../game/economy.js';
import { HOLD, LOST, describe } from './jaror.js';
import { plateOf } from './rendszam.js';
import { clamp } from '../core/utils.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1), signed = (n) => (n < 0 ? '−' : '+') + Math.abs(n);

export class PoliceHud extends Hud {
  constructor(...a) { super(...a); this.max = 180; }
  _texts() { return { start: 'Szolgálat kezdése', from: 'Indulás a rendőrkapitányságról' }; }
  _free(m) { return m.free && !(m.prompt && m.prompt.kind === 'stop'); }
  _promptIcon(p) { return { stop: '#i-beacon', id: '#i-card', arrest: '#i-cuffs', jail: '#i-shield', scene: '#i-shield' }[p.kind] || '#i-shield'; }
  _working(G) { return G.busy && G.missions.state !== 'card'; }
  _busyText(m) { return { walk: 'Odamegy a vezetőhöz…', back: 'Visszamegy a kocsihoz…', back2: 'Visszamegy a kocsihoz…', arrest: 'Elfogás, bilincs…', loading: m.job && m.job.fight ? 'Intézkedés…' : 'A helyszín biztosítása…' }[m.state] || ''; }

  _ahead(m) {
    const c = m.front; if (!c) return '<p class="none">Nincs autó előtted.</p>'; const O = c.obs || {}, v = Math.round(c.v * 3.6), A = m.ask && m.ask.c === c ? m.ask : null, L = [];
    if (O.gyors) L.push(`Gyorshajtás: ${O.gyors} km/h`); if (O.piros) L.push('Áthajtott a piroson'); if (O.ittas) L.push('Kacsázik'); if (O.sotet) L.push('Nincs kivilágítva'); const hot = m.bolo && m.bolo.c === c && c.near > 1.2; if (hot) L.push('Körözött jármű!');
    return `<div class="plate"><i>H</i>${esc(plateOf(c))}</div><h3>${esc(cap(describe(c)))}</h3><div class="row"><span>Radar</span><b class="${v > m.lim * 1.15 + 5 ? 'hot' : ''}">${v} km/h</b></div>${L.map((t) => `<p class="seen">${icon('i-warn')}${esc(t)}</p>`).join('')}
      <div class="row db"><span>Nyilvántartás</span>${A ? (A.r ? `<b class="b${A.bad}">${esc(A.r)}</b>` : '<b>Lekérdezés…</b>') : O.db ? `<b>${esc(O.db)}</b>` : '<button class="btn mini" data-q>Lekérdezés <kbd>I</kbd></button>'}</div>`;
  }
  jobCard(m, G) {
    const el = $('job'), j = m.job, st = m.state; let h, c = NAV_COLORS.ors;
    const score = `<div class="row"><span>Pont <b>${m.score}</b></span><span>Rekord <b>${Math.max(m.best, m.score)}</b></span></div>${this._rank(G.career)}`, timer = (label, t, lim) => `<div class="timer ${t < 30 ? 'bad' : t < 60 ? 'low' : ''}"><span>${label}</span><b>${mmss(Math.ceil(t))}</b><div class="meter"><i style="width:${Math.round(clamp(t / lim, 0, 1) * 100)}%"></i></div></div>`;
    const bar = (label, v, col) => `<div class="row"><span>${label}</span><b>${Math.ceil(v)}%</b></div><div class="meter"><i style="width:${Math.ceil(v)}%;background:${col}"></i></div>`;
    if (st === 'chase' || st === 'caught') {
      const r = m.runner, lost = Math.ceil(LOST - m.lostT); c = NAV_COLORS.hospital;
      h = `<h2>${st === 'caught' ? 'Megállt!' : m.boxT > 0.2 ? 'Tartsd fel!' : 'Üldözés'}</h2><p>${esc(cap(describe(r.src)))}, ${esc(plateOf(r.src))}</p>${m.lostT > 0 && st === 'chase' ? `<div class="timer bad"><span>Elveszíted a nyomát</span><b>${lost}</b></div>` : `<div class="row big"><span>Távolság</span><b>${Math.round((m.dist || 0) / 5) * 5} m</b></div><div class="row"><span>Sebessége</span><b>${Math.round(r.d.speed * 0.72) * 5} km/h</b></div>`}
        ${bar('Menekülő autó', r.hp, r.hp > 50 ? 'var(--green)' : r.hp > 25 ? 'var(--yellow)' : '#ff6b66')}${m.units.length ? `<p class="ok">${icon('i-beacon')}Erősítés: ${m.units.length} járőrkocsi</p>` : ''}${m.strip ? `<p class="ok">${icon('i-warn')}Szögesszár előtte az úton</p>` : ''}${r.flat ? `<p class="ok">${icon('i-tyre')}Kilyukadt a gumija</p>` : ''}${m.close.on ? `<p class="ok">${icon('i-road')}Az utak lezárva</p>` : ''}`;
    } else if (st === 'les') { c = NAV_COLORS.gyanus; h = `<h2>Autós üldözés</h2><p>${esc(cap(describe(m.target)))}, ${esc(j.d)}</p><div class="plate"><i>H</i>${esc(plateOf(m.target))}</div><div class="row big"><span>Távolság</span><b>${Math.round(m.dist / 5) * 5} m</b></div><p class="${m.spot > 0.45 ? 'seen' : 'tip'}">${m.spot > 0.45 ? `${icon('i-warn')}Gyanakszik!` : 'Még nem vett észre.'}</p>`; }
    else if (st === 'toScene' && j.pursuit) { c = NAV_COLORS.gyanus; h = `<h2>Autós üldözés</h2><p>Egy gyanús autó ${esc(j.d)}. Menj oda!</p><div class="where">${icon('i-pin')}<span>${esc(j.street)}</span></div>`; }
    else if (st === 'toScene') { c = NAV_COLORS.eset; h = `${timer('Idő a helyszínig', j.left, j.lim)}<h2>${esc(j.title)}</h2><p>${esc(cap(j.d))}</p><div class="where">${icon('i-pin')}<span>${esc(j.street)}</span></div>`; }
    else if (st === 'hunt') { c = NAV_COLORS.gyanus; h = `<h2>${esc(j.title)}</h2><p>Keresett autó: ${esc(describe(m.target))}</p><div class="plate"><i>H</i>${esc(plateOf(m.target))}</div><div class="row big"><span>Távolság</span><b>${Math.round(m.dist / 5) * 5} m</b></div>`; }
    else if (st === 'szallit') { h = `${timer('Előállítás', m.dl, m.dl0)}<h2>Gyanúsított a kocsiban</h2><p>${esc(m.post.name)}</p><div class="where">${icon('i-pin')}<span>${esc(m.post.street)}</span></div><button class="btn help" data-help>Átadás másik járőrnek <kbd>N</kbd></button>`; }
    else if (['stop', 'walk', 'card', 'back', 'arrest'].includes(st) && m.target && m.target.type) { c = NAV_COLORS.gyanus; const t = m.target; h = `<h2>Intézkedés</h2><div class="plate"><i>H</i>${esc(plateOf(t))}</div><p>${esc(cap(describe(t)))}</p><p class="tip">${st === 'stop' ? (t.cmd && t.cmd.ok ? 'Félreállt. Állj meg mögötte.' : 'Félrehúzódik. Maradj mögötte!') : 'Igazoltatás folyamatban.'}</p>`; }
    else if (j && m.locked) { c = NAV_COLORS.eset; h = `<h2>${esc(j.title)}</h2><p>${esc(j.street || '')}</p>`; }
    else {
      const go = G.nav.target && st !== 'toBase' ? G.nav.target.kind : ''; if (go === 'fuel' || go === 'wash') h = `<h2>${go === 'fuel' ? 'Tankolás' : 'Autómosás'}</h2><p>${go === 'fuel' ? 'Állj a kútoszlop mellé, és nyomd meg az X gombot.' : 'Gurulj be a mosó közepéig, és nyomd meg az X gombot.'}</p>${score}`;
      else h = `<h2>${st === 'toBase' ? 'Vissza a kapitányságra' : 'Járőrözés'}</h2>${m.bolo ? `<div class="bolo"><span>Körözés</span><b>${esc(cap(m.bolo.text))}</b><em>${esc(m.bolo.plate)}</em></div>` : ''}<div class="ahead">${this._ahead(m)}</div>${score}`;
    }
    el.style.setProperty('--c', css(c)); if (this.cache.job === h) return; this.cache.job = h; el.innerHTML = h;
    const q = el.querySelector('[data-q]'), b = el.querySelector('[data-help]'); if (q) q.onclick = () => this.onAction('query'); if (b) b.onclick = () => this.onAction('alarm');
  }

  /** Igazoltatás: a vezető adatai és a választható intézkedések. */
  card(m) {
    const el = $('check'), k = m.state === 'card' && m.card; if (!k) { if (!el.hidden) el.hidden = true; this.cache.card = ''; return; }
    const d = k.d, c = k.c, A = (v, t) => `<b class="b${v}">${t}</b>`, busy = k.busy > 0, row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
    const h = `<header><div class="plate"><i>H</i>${esc(plateOf(c))}</div><h2>${esc(cap(describe(c)))}</h2></header><dl>${row('Vezető', `${esc(d.name)}, ${d.age} éves`)}${row('Jogosítvány', d.lic ? A(0, 'érvényes') : A(1, 'nincs érvényes'))}${row('Műszaki vizsga', d.mot ? A(1, 'lejárt') : A(0, 'érvényes'))}${row('Jármű', d.stolen ? A(2, 'lopott, körözött') : A(0, 'nem körözött'))}${row('Személy', d.wanted ? A(2, 'elfogatóparancs') : A(0, 'nem körözött'))}
      ${row('Légalkohol', k.alc === null ? '<i>nem mérted</i>' : k.alc ? A(k.alc >= 0.25 ? 2 : 1, `${k.alc.toFixed(2).replace('.', ',')} mg/l`) : A(0, '0,00 mg/l'))}${row('Csomagtartó', k.trunk === null ? '<i>nem nézted meg</i>' : k.trunk ? A(2, esc(k.trunk)) : A(0, 'rendben'))}</dl>
      ${k.seen.length ? `<ul>${k.seen.map(([t]) => `<li>${icon('i-warn')}${esc(t)}</li>`).join('')}</ul>` : '<p class="tip">Menet közben nem láttál szabálytalanságot.</p>'}<p class="tip">0,25 mg/l-től bűncselekmény, alatta bírság jár.</p>
      <div class="acts"><button class="btn" data-o="1"${busy || k.alc !== null ? ' disabled' : ''}>Szonda <kbd>1</kbd></button><button class="btn" data-o="2"${busy || k.trunk !== null ? ' disabled' : ''}>Csomagtartó <kbd>2</kbd></button></div><div class="acts"><button class="btn green" data-o="3"${busy ? ' disabled' : ''}>Elengedem <kbd>3</kbd></button><button class="btn yellow" data-o="4"${busy ? ' disabled' : ''}>Bírság <kbd>4</kbd></button><button class="btn red" data-o="5"${busy ? ' disabled' : ''}>Elfogás <kbd>5</kbd></button></div>`;
    if (this.cache.card !== h) { this.cache.card = h; el.innerHTML = h; for (const b of el.querySelectorAll('[data-o]')) b.onclick = () => this.onAction('opt' + b.dataset.o); } el.hidden = false;
  }
  /** Segítségkérés: gomb és választó. */
  aids(m) {
    const on = m.state === 'chase'; this.show('askHelp', on && !m.pick && m.boxT <= 0.2); this.show('pursuit', !$('alarm').hidden); const el = $('help'); if (!on || !m.pick) { if (!el.hidden) el.hidden = true; this.cache.aids = ''; return; }
    const h = `<h2>Mit kérsz?</h2>${m.aids.map((q, i) => `<button class="btn" data-k="${i + 1}"${q.ok ? '' : ' disabled'}>${icon({ units: 'i-beacon', moto: 'i-road', strip: 'i-tyre' }[q.k])}<span><b>${q.name}</b><small>${q.sub}</small></span><kbd>${i + 1}</kbd></button>`).join('')}<button class="btn x" data-k="0">Mégsem <kbd>N</kbd></button>`;
    if (this.cache.aids !== h) { this.cache.aids = h; el.innerHTML = h; for (const b of el.querySelectorAll('[data-k]')) b.onclick = () => this.onAction(+b.dataset.k ? 'opt' + b.dataset.k : 'alarm'); } el.hidden = false;
  }
  update(dt, G) {
    super.update(dt, G); this.card(G.missions); this.aids(G.missions); { const m = G.missions, e = $('progress'), on = m.state === 'chase' && m.boxT > 0.2; if (on !== !!this.hold) { this.hold = on; e.classList.toggle('hold', on); e.hidden = !on; this.cache['v:progress'] = undefined; } if (on) { e.hidden = false; e.firstElementChild.textContent = m.held ? `Tartsd fel! Még ${Math.ceil(HOLD - m.boxT)} mp` : 'Kicsúszik, állj elé!'; e.lastElementChild.firstElementChild.style.width = Math.round((m.boxT / HOLD) * 100) + '%'; } }
    const p = G.missions.prompt; if (p && p.ready && p.sub) this.text('promptSub', p.sub); }
  screen(s, playing) { super.screen(s, playing); if (s !== 'play') $('check').hidden = $('help').hidden = true; }

  result(r) {
    const el = $('result'); if (!r) { el.hidden = true; return; } const btns = `<div class="btns"><button class="btn red">${r.pursuit ? 'Új üldözés <kbd>O</kbd>' : 'Új hívás <kbd>N</kbd>'}</button><button class="btn">Tovább járőrözöm <kbd>Enter</kbd></button></div>`;
    el.innerHTML = r.lost ? `<h2>${esc(r.title)}</h2><p>${esc(r.text)}</p>${btns}` : `<h2>${esc(r.title)}</h2><p>${esc(r.text)}</p><ul>${r.lines.map(([a, b]) => `<li class="pts"><span>${esc(a)}</span><b>${b}</b></li>`).join('')}<li class="sum"><span>Pont</span><b>${signed(r.pts)}</b></li><li class="sum"><span>Szolgálati díj</span><b>+${ft(r.pay)}</b></li><li class="${r.bal < 0 ? 'neg' : ''}"><span>Egyenleg</span><b>${ft(r.bal)}</b></li>${r.rank ? `<li class="up"><span>Előléptettek</span><b>${esc(r.rank)}</b></li>` : ''}</ul>${btns}`;
    const [a, b] = el.querySelectorAll('button'); a.onclick = () => this.onAction(r.pursuit ? 'pursuit' : 'alarm'); b.onclick = () => this.onAction('enter'); el.hidden = false;
  }
}
void distText;
