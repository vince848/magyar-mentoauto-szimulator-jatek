// A játék alapja: betöltés, játékhurok, képrajzolás, a modulok összekötése. Erre épül a mentős (main.js) és a rendőrös játék (rendor/).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { QUALITY } from './config.js';
import { loadFlora } from './world/flora.js';
import { initMaterials, setDetail, U } from './world/materials.js';
import { loadSurfaces } from './world/textures.js';
import { AoPass } from './core/ao.js';
import { Effects } from './core/hatas.js';
import { LookPass } from './core/kep.js';
import { Parked } from './world/utcakep.js';
import { Walkers } from './world/jarokelok.js';
import { World } from './world/world.js';
import { Weather } from './world/weather.js';
import { Ambulance } from './vehicles/ambulance.js';
import { Drive } from './vehicles/physics.js';
import { Traffic } from './traffic/traffic.js';
import { Trams } from './traffic/trams.js';
import { Trains } from './traffic/trains.js';
import { NAV_COLORS, Navigation, distText } from './game/navigation.js';
import { Missions } from './game/missions.js';
import { Economy, ft } from './game/economy.js';
import { Career } from './game/palya.js';
import { Service } from './game/service.js';
import { Manners } from './game/manners.js';
import { Voice } from './audio/voice.js';
import { GameAudio, TONES } from './audio/audio.js';
import { Input } from './core/input.js';
import { CameraRig } from './core/camera.js';
import { Hud, OPTIONS } from './ui/hud.js';
import { clamp } from './core/utils.js';
import { moveOrigin } from './world/origin.js';
import { BP, chooseMap } from './terkep.js';

const coarse = matchMedia('(pointer: coarse)').matches;

export class Game {
  constructor() {
    this.store = this._store();
    this.opt = { time: 'nappal', weather: 'tiszta', scope: 'vegyes', quality: coarse ? 'low' : 'medium' };
    try { const s = JSON.parse(localStorage.getItem(this.store) || '{}'); for (const k in this.opt) if (OPTIONS[k].items.some(([v]) => v === s[k])) this.opt[k] = s[k]; } catch { /* alapértékek */ }
    if (BP) this.opt.scope = 'budapest'; else if (this.opt.scope === 'budapest') this.opt.scope = 'vegyes'; if (!QUALITY[this.opt.quality]) this.opt.quality = 'medium';
    this.state = 'load'; this.playing = false; this.cockpit = false; this.toneLabel = TONES[0].label; this.street = ''; this.ratio = 1; this.frame = 0;
  }

  // ───────── ezeket cseréli le a másik játék ─────────
  _store() { return 'mento-beallitasok-2'; }
  _hud(act) { return new Hud(this, act, this.input); }
  _voice() { return new Voice(); }
  _vehicle() { this.amb = new Ambulance(this.scene); this.drive = new Drive(this.world); }
  _modes(ev) {
    this.eco = new Economy(); this.career = new Career(this.eco); this.drive.mods = this.career.mods;
    this.service = new Service(this.scene, this.world, this.eco, ev);
    this.missions = new Missions(this.scene, this.world, this.nav, this.eco, { weather: () => this.opt.weather, ...ev }, this.traffic, this.career);
  }
  /** A kezdőhely: {x, y, z, h} és a menü kamerájának iránya. */
  _start() { const l = this.world.station; return { x: l.zx, y: l.y, z: l.zz, h: l.out ?? Math.atan2(-l.vx, -l.vz) }; }
  /** Kötött ideig tartó teendő: ilyenkor a kocsi áll. */
  get busy() { const s = this.missions.state; return s === 'loading' || s === 'unloading'; }
  /** Beteg van a kocsiban? */
  get fragile() { return this.missions.state === 'toHospital'; }
  /** Plusz lépés a mozgás minden részlépésében (saját járművek, ütközések). */
  _sub(h, hit) { void h; void hit; }
  /** Járműfajta és egyéb kocsik a motorhanghoz. */
  _sounds() { return null; }
  /** Kocsik, amelyek füstöt, port, féknyomot hagynak. */
  _fxCars() { return (this._fc ||= [{ id: 'p', d: this.drive, w: 0.125 }]); }
  /** További mozgó akadályok a forgalomnak. */
  _extra() { return []; }
  _crash(worst) { const m = this.missions; m.crash(worst); if (m.job) this.hud.toast('Ütközés! −10 pont', 'bad'); }
  _swim() { return 'A mentő nem úszik! Vissza az útra.'; }

  async init() {
    this.audio = new GameAudio(); this.input = new Input((a) => this.action(a, true)); this.hud = this._hud((a) => this.action(a));
    this.hud.progress(0.04, 'Anyagok, textúrák…'); await new Promise((r) => setTimeout(r, 30));
    try { await Promise.race([Promise.all([600, 700, 800].map((w) => document.fonts.load(`${w} 40px "Barlow Semi Condensed"`, 'Őű'))), new Promise((r) => setTimeout(r, 2500))]); } catch { /* helyettesítő betűtípus */ }
    await Promise.all([loadFlora(), loadSurfaces('img/', this.opt.quality === 'low')]);
    const r = this._renderer();
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(56, 1, 0.5, 6500);
    initMaterials();
    this.world = new World(this.scene); await this.world.init((p, t) => this.hud.progress(p, t));
    this.weather = new Weather(this.scene, r, this.camera);
    this.hud.progress(0.72, 'Járművek…'); await new Promise((q) => setTimeout(q, 0));
    this._vehicle();
    this.traffic = new Traffic(this.world, this.scene, 300); this.trams = new Trams(this.world, this.scene); this.traffic.trams = this.trams; this.world.carTypes = this.traffic.types; this.parked = this.traffic.parked = new Parked(this.world); this.walkers = new Walkers(this.world, this.scene); this.trains = new Trains(this.world, this.scene);
    this.voice = this._voice(); this.nav = new Navigation(this.world.net, this.voice); this._modes({ event: (e, d) => this.event(e, d) });
    this.fx = new Effects(this.scene, this.world);
    this.manners = new Manners((w) => { this.hud.warn(w.title, w.text); this.audio.caution(); this.nav.say([w.say], `${w.title} ${w.text}.`, 2); });
    this.rig = new CameraRig(this.camera, this.world, document.getElementById('stage')); this.hud.attach(this.world);
    this.traffic.onHorn = (x, z, t) => this.audio.carHorn(x - this.drive.x, z - this.drive.z, this.drive.h, t);
    const ev = this.traffic.events; ev.nav = this.nav; ev.avoid = () => this.missions.job; ev.onShut = (v, on) => { if (!on || !this.nav.target) return; this.nav.replan(this.drive); this.hud.toast(`Útlezárás: ${v.e.name}. Kerülőút tervezve.`, 'bad'); this.nav.say(['ujra'], 'Útlezárás előtted. Újratervezés.', 3); };
    this.trams.onBell = (x, z) => this.audio.tramBell(x - this.drive.x, z - this.drive.z, this.drive.h);
    this.trains.onBell = (x, z) => this.audio.crossBell(x - this.drive.x, z - this.drive.z, this.drive.h);
    this.trains.onHorn = (x, z) => this.audio.trainHorn(x - this.drive.x, z - this.drive.z, this.drive.h);
    this.trains.onHit = (k) => { if (k === 'barrier') { this.audio.crash(4); this.missions.fine(15); this.hud.toast('Letörted a sorompót! −15 pont', 'bad'); } else this.hud.toast('Elütött a vonat!', 'bad'); };
    this.navTex = new THREE.CanvasTexture(this.hud.navScreen.canvas); this.navTex.colorSpace = THREE.SRGBColorSpace; this.navTex.anisotropy = 8; this.amb.setNavTexture(this.navTex); this.amb.setCockpit(false);
    { const p = (this.home = this._start()); this.drive.place(p.x, p.y, p.z, p.h); }
    this.applyQuality(); this.weather.set(this.opt.time, this.opt.weather); this.weather.apply(1); this.weather.dirty = 0; this.weather.refreshEnv(); this.world.setNight(this.weather.night); this.nightSet = this.weather.night; this.autoLights();
    // a kezdőhely környékének felépítése
    const q = QUALITY[this.opt.quality], near = Math.min(q.view, 700), t0 = performance.now(); let n = 0;
    await this.world.preload(this.drive.x, this.drive.z, near + 300);
    while (this.world.update(this.drive.x, this.drive.z, near, q, 1) && n++ < 60) { this.hud.progress(0.74 + Math.min(0.22, n * 0.0075), 'Budapest felépítése…'); await new Promise((s) => setTimeout(s, 0)); if (performance.now() - t0 > 25000) break; }
    this._pl(0); this.traffic.populate(this.drive);
    this.hud.progress(0.98, 'Indulás…'); this.hud.syncOptions(this.opt);
    window.addEventListener('resize', () => (this.rescale = true)); this.resize();
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.action('menu'); this.audio.pause(document.hidden); });
    this.to('menu'); this.tick(1 / 60); await this._compile();
    this.hud.loaded(); this.last = performance.now(); this.renderer.setAnimationLoop((t) => this.loop(t));
  }

  // ───────── képrajzoló ─────────
  _renderer() {
    const old = this.renderer, c = document.createElement('canvas'); c.id = 'view'; c.setAttribute('aria-label', 'A játék 3D-s képe');
    const r = new THREE.WebGLRenderer({ canvas: c, antialias: !QUALITY[this.opt.quality].ao, powerPreference: 'high-performance' }), gl = r.getContext();
    document.getElementById('stage').replaceChildren(c); this.renderer = r; this.sizeKey = '';
    this.direct = gl.getContextAttributes().antialias && gl.getParameter(gl.DEPTH_BITS) >= 24; // élsimított, pontos mélységű vászon: közvetlenül rajzolható
    r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    c.addEventListener('webglcontextlost', () => { if (this.renderer === r) this._lost(); }); c.addEventListener('webglcontextrestored', () => { if (this.renderer === r) this._recover(); });
    if (old) try { old.setAnimationLoop(null); old.dispose(); } catch { /* a régi már nem él */ }
    return r;
  }
  /** Minden árnyaló előre lefordul (a tükörhöz is), hogy menet közben ne akadjon meg a kép. */
  async _compile() {
    const r = this.renderer; try { await r.compileAsync(this.scene, this.camera); const rt = this.composer ? this.composer.readBuffer : this.amb.mirrors.target; if (rt) { r.setRenderTarget(rt); const p = r.compileAsync(this.scene, this.camera); r.setRenderTarget(null); await p; } } catch { r.setRenderTarget(null); }
  }
  /** Túlterheléskor a böngésző eldobhatja a 3D-s képet: a játék ilyenkor megáll, és magától helyreáll. */
  _lost() {
    if (this.lost) return; this.lost = true; this.hud.show('lost', true); this.audio.pause(true); let n = 0; clearInterval(this.lostT);
    this.lostT = setInterval(() => {
      if (!this.lost) { clearInterval(this.lostT); return; }
      if (++n % 3) return; // három másodpercenként próbálkozik új vászonnal
      try { this._renderer(); this._recover(); } catch { this.hud.show('lostBtn', true); }
    }, 1000);
  }
  _recover() {
    clearInterval(this.lostT); this.lost = false; const k = this.opt.quality, next = { ultra: 'high', high: 'medium', medium: 'low', low: 'low' }[k];
    this.opt.quality = next; try { localStorage.setItem(this.store, JSON.stringify(this.opt)); } catch { /* nincs tárhely */ }
    this.hud.syncOptions(this.opt); this.weather.rebuild(this.renderer); this.sizeKey = ''; this.applyQuality(); if (next === k) { this.res = 4; this.vk = 2; this._scale(); } this.resize(); this.weather.refreshEnv(); this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.loop(t)); this.hud.show('lost', false); this.hud.show('lostBtn', false); this.audio.pause(document.hidden || this.state === 'pause');
    this.hud.toast(next === k ? 'A kép helyreállt.' : `A kép helyreállt, a grafika mostantól: ${QUALITY[next].label.toLowerCase()}.`, 'good');
  }

  // ───────── beállítások ─────────
  setOption(k, v) {
    this.opt[k] = v; this.audio.click(); try { localStorage.setItem(this.store, JSON.stringify(this.opt)); } catch { /* nincs tárhely */ }
    if (k === 'quality') { this.applyQuality(); this.resize(); }
    if (k === 'time' || k === 'weather') { this.weather.set(this.opt.time, this.opt.weather); if (k === 'time') this.autoLights(); if (this.state === 'play' && k === 'weather' && (v === 'eso' || v === 'ho') && !this.amb.wiper) this.hud.toast('Kapcsold be az ablaktörlőt (R)'); }
    if (k === 'scope') { if ((v === 'budapest') !== BP) { this.hud.toast('Másik térkép betöltése…'); chooseMap(v === 'budapest' ? 'budapest' : 'orszag'); return; } this.missions.scope = v; }
    this.hud.syncOptions(this.opt);
  }
  autoLights() { this.amb.head = this.opt.time === 'ejszaka' || this.opt.weather !== 'tiszta'; }
  applyQuality() {
    const q = (this.q = QUALITY[this.opt.quality]); this.res = this.vk = 0; this.stuck = {}; this.trial = null; this.raised = this.noUp = false; this.weather.setShadow(q.shadow); this.world.flora.set(q.leaf, q.grass); this.traffic.target = q.cars; this.traffic.parkRange = q.parked; this.walkers.set(q.people); this.missions.scope = this.opt.scope;
    setDetail(this.opt.quality !== 'low'); this.amb.mirrors.resize(q.mirror, q.shadow ? 4 : 0); this.amb.inside.simple(this.opt.quality === 'low');
    if (this.composer) { for (const p of this.composer.passes) if (p.dispose) p.dispose(); this.composer.dispose(); this.composer = null; }
    const look = q.bloom && (q.ao || !matchMedia('(pointer: coarse)').matches); // telefonon Közepes minőségnél marad a gyors, közvetlen rajzolás
    this.look = this.ao = this.bloom = null; if (look || !this.direct) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: q.ao ? new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) : null }); this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera)); if (q.ao) { this.composer.addPass((this.ao = new AoPass(this.camera))); this.ao.W.uNoise.value = U.uNoise.value; }
      if (look) {
        const b = (this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.5, 1.0)), m = b.materialHighPassFilter; this.composer.addPass(b);
        // egyetlen kiugróan fényes vagy hibás képpont se tudjon az egész képen felvillanni
        m.fragmentShader = m.fragmentShader.replace('float v = luminance', 'texel = vec4(clamp(texel.rgb, 0., 6.), 1.); if (!(texel.r + texel.g + texel.b < 100.)) texel = vec4(0.); float v = luminance'); m.needsUpdate = true;
      }
      this.composer.addPass(new OutputPass()); if (look) this.composer.addPass((this.look = new LookPass()));
    }
    this._scale();
  }
  /** A vászon csak az ablak méretével változik; menet közben sosem, mert az átméretezés törli a képet és felvillanhat. */
  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight), pr = Math.min(window.devicePixelRatio || 1, this.q.pixel, Math.sqrt(this.q.maxPx / (w * h))), key = [w, h, pr].join();
    if (key === this.sizeKey) return; this.sizeKey = key;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this._scale();
  }
  /** Alkalmazkodó felbontás: a kép kisebb méretben készül, és még ugyanabban a képkockában, a videokártyán nagyítódik a teljes vászonra. */
  _scale() {
    const r = this.renderer, c = r.domElement, pr = r.getPixelRatio(), k = (this.ratio = [1, 0.87, 0.75, 0.65, 0.56][this.res]), W = Math.max(1, Math.round(c.width * k)), H = Math.max(1, Math.round(c.height * k));
    r.setScissorTest(false); r.setViewport(0, 0, c.width / pr, c.height / pr); this.small = null;
    if (this.composer) { this.composer.setPixelRatio(1); this.composer.setSize(W, H); }
    else if (k < 1) this.small = { w: W / pr, h: H / pr, W: c.width / pr, H: c.height / pr, tex: this._copyTex(W, H) };
    this.world.lampPts.size = 3.4 * k; this.traffic.glow.material.size = 1.7 * k; this.weather.px = pr * k;
    this.view = this.q.view * [1, 0.84, 0.7][this.vk]; this.weather.view = this.traffic.viewDist = this.view;
  }
  _copyTex(w, h) {
    if (this.copyTex) this.copyTex.dispose(); const t = (this.copyTex = new THREE.FramebufferTexture(w, h)); t.magFilter = t.minFilter = THREE.LinearFilter;
    this.blow ||= new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb, 1.); }', depthTest: false, depthWrite: false, toneMapped: false }));
    this.blow.material.uniforms.t.value = t; return t;
  }
  /** Tartósan alacsony képfrissítésnél előbb a felbontás, majd a látótávolság csökken; ami nem segít, azt visszaállítja. */
  _adapt(raw) {
    this.avg = (this.avg ?? raw) + (raw - (this.avg ?? raw)) * 0.04; if ((this.adT = (this.adT || 0) + raw) < 2.5) return; this.adT = 0;
    const a = this.avg, p = this.trial, o = this.res + '/' + this.vk; this.trial = null;
    if (p && a > p.avg * 0.95) { this[p.k] = p.old; this.stuck[p.k] = true; }
    if (a > 1 / 42) {
      this.upT = 0; if (this.raised) this.noUp = true; const k = !this.stuck.res && this.res < 4 ? 'res' : !this.stuck.vk && this.vk < 2 ? 'vk' : '';
      if (k) { this.trial = { k, old: this[k], avg: a }; this[k] = Math.min(k === 'res' ? 4 : 2, this[k] + (k === 'res' && a > 1 / 26 ? 2 : 1)); }
    } else if (a < 1 / 56 && !this.noUp && this.res + this.vk > 0 && (this.upT = (this.upT || 0) + 2.5) > 30) { this.upT = 0; this.raised = true; if (this.vk) this.vk--; else this.res--; }
    if (o !== this.res + '/' + this.vk) this._scale();
  }

  // ───────── vezérlés ─────────
  to(s) { this.state = s; this.input.enabled = s === 'play'; this.hud.screen(s, this.playing); }
  action(a, key) {
    if (this.state === 'load') return false;
    const { amb, audio, hud, missions: m } = this, play = this.state === 'play';
    if (this.garage && !['garage', 'mute'].includes(a)) { if (a === 'menu') this.action('garage'); return a !== 'enter'; } // nyitott garázsnál a többi gomb nem él
    switch (a) {
      case 'garage': return this.openGarage(!this.garage);
      case 'enter': if (play && m.state === 'done') { this.action('toBase'); return true; } return false;
      case 'start': audio.start(); audio.pause(false); if (audio.ctx) this.voice.attach(audio.ctx, audio.master); if (!this.playing) { this.playing = true; this.rig.snap(this.drive); if (this.opt.weather === 'eso' || this.opt.weather === 'ho') amb.wiper = 1; } this.to('play'); return true;
      case 'menu': if (!this.playing) return false; this.to(this.state === 'pause' || this.state === 'map' ? 'play' : 'pause'); return true;
      case 'map': if (!this.playing) return false; this.to(this.state === 'map' ? 'play' : 'map'); return true;
      case 'mute': audio.mute(!audio.muted); this.nav.muted = audio.muted; return true;
      case 'voice': this.nav.voice = !this.nav.voice; hud.toast(this.nav.voice ? 'Hangos navigáció be' : 'Hangos navigáció ki'); return true;
      case 'weather': hud.toggleWeather(); return true;
      case 'toRoad': this.to('play'); this.reset(); return true;
    }
    if (!play) return false;
    switch (a) {
      case 'camera': this.cockpit = !this.cockpit; amb.setCockpit(this.cockpit); this.rig.lx = this.rig.ly = 0; this.rig.h = this.drive.h; break;
      case 'siren': amb.siren = !amb.siren; if (amb.siren) amb.beacons = true; break;
      case 'beacons': amb.beacons = !amb.beacons; if (!amb.beacons) amb.siren = false; break;
      case 'tone': audio.tone = (audio.tone + 1) % TONES.length; this.toneLabel = TONES[audio.tone].label; break;
      case 'lights': amb.head = !amb.head; break;
      case 'indL': case 'indR': amb.signal(a === 'indL' ? -1 : 1); break;
      case 'wiper': amb.wiper = (amb.wiper + 1) % 3; break;
      case 'act': return m.prompt ? m.act(this.drive) : this.service.act(this.drive);
      case 'toFuel': case 'toWash': return this.goService(a === 'toFuel' ? 'fuel' : 'wash', true);
      case 'alarm': if (m.state === 'done' || m.state === 'base' || m.state === 'toBase') { hud.result(null); if (this.service.job) return false; const e = this.eco; if (e.needFuel || e.needWash) { this.goService(e.needFuel ? 'fuel' : 'wash'); return true; } if (!m.alarm(this.drive)) hud.toast('Most nincs hívás, próbáld újra'); return true; } return false;
      case 'toBase': hud.result(null); m.toBase(this.drive); break;
      case 'reset': this.reset(); break;
      default: return false;
    }
    if (['siren', 'beacons', 'tone', 'lights', 'wiper', 'camera', 'indL', 'indR'].includes(a)) audio.click();
    void key; return true;
  }
  /** Garázs és pályafutás: menüből és vezetés közben is nyitható, a játék addig áll. */
  openGarage(on) {
    if (on) { if (this.state === 'map') this.to('play'); this.garageFrom = this.state; this.garage = true; if (this.state === 'play') this.to('pause'); } else { this.garage = false; if (this.garageFrom === 'play') this.to('play'); }
    this.hud.garage(on, this); return true;
  }
  /** Fejlesztés vásárlása; riasztás közben nem lehet szerelni. */
  buy(id) {
    if (this.missions.job || !this.career.buy(id)) return; this.drive.mods = this.career.mods; this.audio.pickup(); this.hud.garage(true, this);
  }
  /** Navigálás a legközelebbi kúthoz vagy mosóhoz. Beteggel a kocsiban vagy riasztás közben az úti cél nem változik. */
  goService(kind, asked) {
    const m = this.missions, { hud, nav } = this; if (m.locked || ['toScene', 'loading', 'toHospital', 'unloading'].includes(m.state)) { hud.toast('Előbb fejezd be a riasztást!', 'bad'); return true; }
    const l = this.service.nearest(this.drive.x, this.drive.z); if (!l) return false; hud.result(null); if (m.state === 'toBase') m.state = 'done'; m.zone.visible = false;
    nav.setTarget(this.service.target(l, kind), this.drive);
    if (!asked) nav.say([kind === 'fuel' ? 'keves' : 'koszos'], kind === 'fuel' ? 'Kevés az üzemanyag. Tankolj meg!' : 'Nagyon koszos az autó. Irány az autómosó!');
    hud.toast(asked ? (kind === 'fuel' ? 'Irány a legközelebbi benzinkút' : 'Irány a legközelebbi autómosó') : kind === 'fuel' ? 'Riasztás előtt tankolj: kevés az üzemanyag' : 'Riasztás előtt mosasd le: nagyon koszos az autó', asked ? '' : 'bad'); return true;
  }
  event(e, d) {
    const { hud, audio, nav } = this;
    if (e === 'alarm') { audio.pager(); hud.toast(`Riasztás: ${d.title}, ${d.street}`, 'bad'); nav.say(['riasztas', 'c:' + d.title, 'u:' + d.name], `Riasztás! ${d.title}. ${d.street}.`); }
    if (e === 'bonus') { hud.bonus(d.t, d.n); return; }
    if (e === 'loading') this.input.throttle = 0;
    if (e === 'loaded') { audio.pickup(); hud.toast(`Irány: ${d.hospital}`, 'good'); nav.say(['fel', 'h:' + d.hospital], `A sérült a fedélzeten. Irány a kórház! ${d.hospital}.`); }
    if (e === 'delivered') { audio.success(); hud.result(d, (a) => this.action(a)); this.amb.siren = false; nav.say(['leadva'], 'Szép munka, a beteget átadtuk.'); this._serviceTip(); }
    if (e === 'died') { audio.fail(); hud.result(d, (a) => this.action(a)); this.amb.siren = false; nav.say(['halott'], 'Elkéstél. A sérült sajnos meghalt.'); this._serviceTip(); }
    if (e === 'hurry') { hud.toast(d.kind === 'patient' ? 'Fél perced maradt odaérni!' : 'Fél perced maradt a kórházig!', 'bad'); nav.say(['felperc'], 'Már csak fél perced van.', 3); }
    if (e === 'service') { if (d.kind === 'fuel') audio.click(); this.input.throttle = 0; }
    if (e === 'serviced') { audio.pickup(); hud.toast(d.kind === 'fuel' ? `Tele a tank. −${ft(d.cost)}` : `Tiszta az autó. −${ft(d.cost)}`, 'good'); nav.say([d.kind === 'fuel' ? 'tele' : 'tiszta'], d.kind === 'fuel' ? 'Tele a tank. Jó utat!' : 'Tiszta az autó. Jó utat!'); if (nav.target && ['fuel', 'wash'].includes(nav.target.kind)) nav.clear(); }
    if (e === 'spare') { audio.pickup(); hud.toast(`Kaptál egy kanna gázolajat. −${ft(d.cost)}`, 'good'); }
    if (e === 'toBase') hud.toast('Vissza a bázisra');
    if (e === 'base') { audio.success(); hud.toast(`A bázison vagy. +${d.bonus} pont`, 'good'); this._promoted(d.rank); }
  }
  /** Óra és külső hőmérséklet a fülke kijelzőire. */
  get clock() { const t = (this.opt.time === 'ejszaka' ? 1332 : 632) + Math.floor(U.uTime.value / 60); return Math.floor(t / 60) % 24 + ':' + String(t % 60).padStart(2, '0'); }
  get temp() { return { tiszta: 21, eso: 12, ho: -3, kod: 6 }[this.opt.weather] - (this.opt.time === 'ejszaka' ? 5 : 0); }
  /** Érkezési idő a megadott menetidő (mp) múlva. */
  clockAt(sec) { const t = (this.opt.time === 'ejszaka' ? 1332 : 632) + Math.round((U.uTime.value + sec) / 60); return Math.floor(t / 60) % 24 + ':' + String(t % 60).padStart(2, '0'); }
  get limit() { const n = this.drive.near; return Math.round(((n ? n.e.spec.speed : 14) * 3.6) / 10) * 10; }
  _promoted(name) { if (name) this.hud.toast(`Előléptettek! Új rangod: ${name}`, 'good'); }
  _serviceTip() { const e = this.eco; if (e.fuel < 0.5 && !e.needFuel) this.hud.toast('Fogy az üzemanyag: érdemes tankolni (K)'); }
  reset() {
    const f = document.getElementById('fade'); if (this.fading) return; this.fading = true; f.classList.add('on');
    setTimeout(() => { this.drive.toRoad(); this.traffic.clearAround(this.drive.x, this.drive.z, 16); this.rig.snap(this.drive); f.classList.remove('on'); this.fading = false; }, 360);
  }

  // ───────── játékhurok ─────────
  _pl(dt) {
    const d = this.drive, nr = d.near; d.speed = Math.hypot(d.vx, d.vz); d.siren = this.amb.siren; d.alarm = this.amb.siren || this.amb.beacons; d.obb.vx = d.vx; d.obb.vz = d.vz; d.obb.y = d.y; d.busy = !!this.missions.prompt || this.busy; d.target = this.nav.target;
    { const r = this.nav.route, q = r && r.pts[Math.min(this.nav.i, r.pts.length - 1)], t = q && r.turns.find((t) => t.d > q.d - 6); d.left = this.amb.ind < 0 || !!(t && t.ang < 0 && t.d - q.d < 60); } // balra készül: a szembejövők útját keresztezi
    d.edge = nr && Math.abs(nr.lat) < nr.e.spec.half + 1 ? nr.e : null; if (d.edge) { const p = this.world.net.pose(nr.e, 1, nr.s, 0, this._t || (this._t = {})); d.edgeDir = Math.sin(d.h) * p.tx + Math.cos(d.h) * p.tz >= 0 ? 1 : -1; }
    const c = this.camera.matrixWorld.elements; d.camH = Math.atan2(-c[8], -c[10]); void dt;
  }
  /** A szimuláció egy lépése (rajzolás nélkül). */
  step(dt) {
    const { drive: d, amb, world, missions: m, weather: w, traffic: tr, audio } = this, busy = this.busy || !!this.service.job;
    const inp = this.input.sample(dt); if (busy) { inp.throttle = 0; inp.brake = 0; inp.hand = true; }
    if (this.autopilot) this.autopilot(inp, dt);
    this.horn = inp.horn; const eco = this.eco; d.empty = eco.fuel <= 0;
    const n = Math.max(1, Math.ceil(dt / 0.0175)), h = dt / n; let worst = 0;
    for (let i = 0; i < n; i++) {
      d.step(h, inp, w.grip); this._pl(h); const hit = (s) => (worst = Math.max(worst, s));
      tr.collide(d, hit); this.trams.collide(d, hit); this.trains.collide(d, hit); this._sub(h, hit); for (const k of d.hits) { if (!k.ram) worst = Math.max(worst, k.speed); if (k.speed > 2.4 && (this.fxT || 0) <= 0) { this.fxT = 0.09; this.fx.impact(k, d); } }
    }
    if (worst > 1.4 && (this.hitT || 0) <= 0) { this.hitT = 0.35; audio.crash(worst); this.rig.shake = Math.min(1, worst * 0.07); if (worst > 3) this._crash(worst); this.manners.hit(worst, this.fragile); }
    if (d.jolt) { if ((this.joltT || 0) <= 0) { this.joltT = 0.12; audio.thump(d.jolt); this.rig.shake = Math.max(this.rig.shake, d.jolt * 0.55); if (d.joltUp && Math.abs(d.v) > 11 && (this.humpT || 0) <= 0) { this.humpT = 25; this.hud.toast('Fekvőrendőr! Lassíts le előtte.', 'bad'); } } d.jolt = 0; } this.joltT = (this.joltT || 0) - dt; this.humpT = (this.humpT || 0) - dt;
    this.fxT = (this.fxT || 0) - dt; this.hitT = (this.hitT || 0) - dt; this.manners.update(dt, d, w.grip * d.mods.grip, this.fragile);
    if (inp.horn && !this.hornOn) tr.honk(d); this.hornOn = inp.horn;
    if ((d.surface === 'water' && d.y < -0.5) || d.y < -6) { if (!this.fading) this.hud.toast(this._swim(), 'bad'); this.reset(); }
    if (d.atBorder && (this.borderT = (this.borderT || 0) - dt) <= 0) { this.borderT = 6; this.hud.toast('Országhatár: itt véget ér a térkép'); }
    tr.route = this.nav.route; tr.routeI = this.nav.i; this._rails(dt);
    const c0 = world.isCity(d.x, d.z) || (d.near && d.near.e.town); this.city = !!c0; U.uCity.value += ((c0 ? 1 : 0) - U.uCity.value) * Math.min(1, dt * 0.6);
    tr.density = (c0 ? 1 : 0.92) * (this.opt.time === 'ejszaka' ? 0.8 : 1); tr.pace = 1 - (1 - w.grip) * 0.5 - (this.opt.weather === 'kod' ? 0.2 : 0); tr.gripF = 0.5 + 0.5 * w.grip;
    tr.update(dt, d); world.signals.update(dt, d.x, d.z);
    eco.drive(dt, d.speed, d.throttle, Math.max(w.cur.wet, w.cur.snow), d.surface === 'ground');
    if (d.empty && !this.wasEmpty) { this.nav.say(['ures'], 'Kifogyott az üzemanyag.'); this.hud.toast('Kifogyott az üzemanyag! Megállás után kérhetsz egy kannával.', 'bad'); } this.wasEmpty = d.empty;
    if (eco.fuel < 0.12 && !this.lowTip) { this.lowTip = true; this.hud.toast('Kevés az üzemanyag!', 'bad'); this.nav.say(['keves'], 'Kevés az üzemanyag. Tankolj meg!', 2); } else if (eco.fuel > 0.3) this.lowTip = false;
    this.nav.update(dt, d); this._alerts(dt); m.update(dt, d); this.service.update(dt, d, !m.prompt && !this.busy);
    this._name(dt);
  }
  /** Kötött pályás járművek és átjárók. */
  _rails(dt) {
    const { drive: d, trams, trains: t, nav } = this; trams.update(dt, d, this.traffic.cars); t.update(dt, d, nav.route, nav.i);
    this.traffic.extra = trams.obbs.concat(t.obbs, this.traffic.props, this._extra());
    if (t.closed && t.closedD < 110 && !this.railTip && this.state === 'play') { this.railTip = true; this.hud.toast('Vonat jön! A félsorompó szlalomban kikerülhető, ha van időd átérni.'); }
    // zökkenő a síneken
    const r = this.world.rail.nearest(d.x, d.z, 3); if (r) { const p = this.world.rail.pose(r.l, r.s, 0, this._rp || (this._rp = {})), sd = Math.sign(-(d.x - p.x) * p.tz + (d.z - p.z) * p.tx); if (this.railSide && sd !== this.railSide && d.speed > 3) { d.heaveV += Math.min(0.55, d.speed * 0.03); d.pitchV += 0.12; } this.railSide = sd; } else this.railSide = 0;
  }
  /** Események az útvonalon előttünk: dugó, bójás lezárás, vasúti átjáró. */
  _alerts(dt) {
    if ((this.alT = (this.alT || 0) - dt) > 0) return; this.alT = 0.6; const { nav, drive: d, world } = this, r = nav.route, L = []; if (!r || !nav.me) { nav.setAlerts([]); return; }
    const at = (x, z, tol) => { let b = null, bd = tol; for (let k = nav.i; k < r.pts.length && r.pts[k].d < nav.me.d + 900; k += 2) { const q = Math.hypot(r.pts[k].x - x, r.pts[k].z - z); if (q < bd) { bd = q; b = r.pts[k]; } } return b; };
    for (const c of world.rail.level) { if (Math.hypot(c.x - d.x, c.z - d.z) > 900) continue; const p = at(c.x, c.z, 9); if (p) L.push({ kind: 'vonat', id: 'v' + (c.x | 0), d: p.d - nav.me.d, x: c.x, z: c.z }); }
    for (const j of this.traffic.jamsNear(d)) { const p = at(j.x, j.z, 14); if (p) L.push({ kind: j.kind || 'dugo', id: j.id, d: p.d - nav.me.d, x: j.x, z: j.z }); }
    nav.setAlerts(L.filter((a) => a.d > 25).sort((a, b) => a.d - b.d).slice(0, 5));
  }
  _name(dt) {
    if ((this.nameT = (this.nameT || 0) - dt) > 0) return; this.nameT = 0.3; const nr = this.drive.near;
    if (nr) { const { x, z } = this.drive, t = nr.e.town || [nr.e.a.town, nr.e.b.town].find((q) => q && Math.hypot(q.center.x - x, q.center.z - z) < 280); this.street = (nr.e.name || (nr.e.cls === 'ramp' ? 'Összekötő út' : 'Névtelen út')) + (t && !nr.e.name.includes(t.name) ? `, ${t.name}` : ''); }
  }

  /** Járókelők és parkoló autók; a helyszín és az úton lévő akadályok környéke szabad marad. */
  _street(dt) {
    const d = this.drive, w = this.weather.cur, j = this.missions.job, Z = (this._clearZ ||= []); Z.length = 0; if (j && j.x !== undefined) Z.push({ x: j.x, z: j.z, r: 34 }, { x: j.px ?? j.x, z: j.pz ?? j.z, r: 30 });
    const A = this.missions.actors; if (A) Z.push({ x: A.x, z: A.z, r: 34 }); for (const v of this.traffic.events.list) Z.push({ x: v.x, z: v.z, r: 30 });
    this.parked.update(dt, d.x, d.z, Z, this.q.parked); this.walkers.update(dt, d, this.weather.night, Math.max(w.rain, w.flakes * 0.6), A || (j && j.sited !== undefined && j.px !== undefined ? { x: j.px, z: j.pz } : null));
  }
  _visual(dt) {
    const { drive: d, amb, weather: w } = this, c = w.cur; U.uTime.value += dt; U.uFade.value = this.cockpit ? 0 : 1; U.uFA.value.set(this.camera.position.x, this.camera.position.z); U.uFB.value.set(d.x, d.z);
    amb.root.position.set(d.x, d.y, d.z); amb.root.rotation.set(-d.gPitch, d.h, d.gRoll, 'YXZ');
    const shelter = d.inTunnel ? 0 : 1, w0 = amb.wipeAng;
    amb.dirt = this.eco.dirt; amb.update(dt, { steer: d.steer, yaw: d.yaw, speed: d.v, roll: d.roll, pitch: d.pitch, heave: d.heave, brake: d.braking, rain: c.rain * shelter, snow: c.flakes * shelter, night: w.night, w, tunnel: d.inTunnel, lamp: this.city && Math.abs(d.v) > 1 ? 0.5 + 0.5 * Math.sin((d.x + d.z) * 0.16) : 0.5 });
    if (amb.blink !== this.wasBlink) { this.wasBlink = amb.blink; if (amb.ind) this.audio.relay(amb.blink); }
    if (amb.wiper && Math.sign(amb.wipeAng - w0) !== this.wd) { this.wd = Math.sign(amb.wipeAng - w0); this.audio.wiper(); }
    if (this.cockpit && this.frame % 3 === 0) {
      const kmh = Math.abs(d.v) * 3.6, i = this.nav.info, tg = this.nav.target;
      amb.inside.drawDash({ kmh, rpm: d.rpm, gear: d.v < -0.3 ? 'R' : kmh < 0.6 ? 'N' : 'D' + d.gear, beacons: amb.beacons, siren: amb.siren, head: amb.head, wiper: amb.wiper, clock: this.clock, temp: this.temp, limit: this.limit, fuel: this.eco.fuel, ind: amb.ind, blink: amb.blink, tcs: d.tcsLamp > 1, nav: i && tg ? { dist: distText(i.dist), color: '#' + NAV_COLORS[tg.kind].toString(16).padStart(6, '0') } : null });
      amb.inside.buttons({ beacons: amb.beacons, siren: amb.siren, head: amb.head, wiper: amb.wiper, horn: this.horn, tone: this.toneLabel });
    }
    if (Math.abs(w.night - this.nightSet) > 0.004) { this.nightSet = w.night; this.world.setNight(w.night); }
    this.fx.update(dt, d, this._fxCars(), { wet: c.wet, snow: c.snow, night: w.night, city: this.city }, this.traffic.cars);
    if (this.look) { const u = this.look.u, s = this.cockpit || this.state !== 'play' ? 0 : clamp((d.speed - 13) / 27, 0, 1); u.uS.value += (s - u.uS.value) * Math.min(1, dt * 3); u.uN.value = w.night; u.uK.value = this.cockpit ? 0.15 : 1; }
    if (this.ao) this.ao.W.uWet.value = d.inTunnel ? 0 : c.wet;
    if (this.bloom) this.bloom.strength = 0.2 + 0.1 * w.night;
  }

  tick(dt) {
    const s = this.state, { drive: d, world, weather: w } = this; this.frame++; moveOrigin(d.x, d.z);
    if (s === 'play') this.step(dt); else if (s === 'menu') { this._pl(dt); this._rails(dt); this.traffic.update(dt, d); world.signals.update(dt, d.x, d.z); d.rpm = 0.8; }
    if (s !== 'pause' && s !== 'map') this._street(dt);
    const live = s !== 'map';
    this._visual(s === 'pause' ? 0 : dt);
    if (s === 'menu') this.rig.menu(dt, this.home.h, d); else if (live) this.rig.update(dt, d, this.amb, this.cockpit, this.service);
    const cam = this.camera, sp = Math.max(1, Math.hypot(d.vx, d.vz)); world.stream(d.x, d.z, this.view * Math.min(1, w.cur.fog + 0.3), this.q, 3, d.vx / sp, d.vz / sp);
    w.update(dt, this._f || (this._f = new THREE.Vector3()), this._vel || (this._vel = new THREE.Vector3()), d.inTunnel, this.cockpit); this._f.set(d.x + Math.sin(d.camH || d.h) * 45, d.y, d.z + Math.cos(d.camH || d.h) * 45); this._vel.set(d.vx, 0, d.vz);
    world.updateLabels(cam); const lights = w.night > 0.25 || w.cur.rain > 0.4 || w.cur.flakes > 0.4 || this.opt.weather === 'kod';
    this.traffic.draw(cam, this.cockpit && this.amb.mirrors.on, w.night, lights); this.walkers.draw(cam, this.cockpit && this.amb.mirrors.on); this.trams.draw(cam, this.view, w.night); this.trains.draw(cam, this.view, w.night); this.audio.train(this.trains.nearest, s === 'pause' ? 0 : this.trains.nearSpeed);
    this.audio.update(dt, { ...this._sounds(), running: s === 'play' || s === 'menu', rpm: d.rpm, throttle: d.throttle, speed: Math.abs(d.v), slip: d.slip, ground: d.surface === 'ground', snow: w.cur.snow, wet: w.cur.wet, rain: w.cur.rain, wind: w.cur.wind, siren: this.amb.siren && s === 'play', horn: this.horn && s === 'play', wash: !!this.service.job && this.service.job.kind === 'wash' && s === 'play', pump: !!this.service.job && this.service.job.kind === 'fuel' && s === 'play', cockpit: this.cockpit, tunnel: d.inTunnel, city: this.city });
    if (s === 'play') this.hud.update(dt, this); else if (s === 'map') this.hud.drawBig(this);
  }
  render() {
    const r = this.renderer; if (this.state === 'map') return; r.info.reset();
    if (this.cockpit && this.amb.mirrors.on) { // visszapillantó tükrök: a saját fülke nélkül
      const { cab, drops, inside, mirrors } = this.amb, w = drops.visible; cab.visible = drops.visible = inside.frit.visible = false;
      mirrors.render(r, this.scene, this.camera, this.frame, this.opt.quality === 'low' || this.res > 2 ? 2 : 1); cab.visible = inside.frit.visible = true; drops.visible = w;
    }
    if (this.composer) { this.composer.render(); return; }
    const m = this.small; if (!m) { r.render(this.scene, this.camera); return; }
    r.setViewport(0, 0, m.w, m.h); r.setScissor(0, 0, m.w, m.h); r.setScissorTest(true); r.render(this.scene, this.camera);
    r.copyFramebufferToTexture(m.tex); r.setScissorTest(false); r.setViewport(0, 0, m.W, m.H); this.blow.render(r);
  }
  loop(t) {
    if (this.lost) { this.last = t; return; }
    if (this.rescale) { this.rescale = false; this.resize(); }
    const raw = (t - this.last) / 1000; this.last = t; this.tick(clamp(raw, 0.001, 0.05)); this.render();
    if (this.state !== 'map' && raw < 0.4) this._adapt(raw);
  }
}

/** Indítás a betöltési hiba kiírásával. */
export function launch(game) {
  window.game = game; // hibakereséshez
  document.getElementById('lostBtn').addEventListener('click', () => location.reload());
  game.init().catch((e) => { console.error(e); const t = document.getElementById('loadText'); if (t) t.textContent = 'Nem sikerült elindítani a játékot: a böngésző WebGL 2 támogatása szükséges. (' + e.message + ')'; });
  return game;
}
