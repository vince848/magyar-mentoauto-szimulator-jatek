// A navigáció beszélt hangja: előre felvett magyar mondatdarabok egymás után fűzve (audio/navi.mp3).
// Ha a felvétel nem tölthető be, a böngésző saját magyar hangja szólal meg.
import { CLIPS } from './voiceindex.js';

const RATE = 0.06; // ennyi átfedés (mp) a darabok között, hogy folyamatosan hangozzon

export class Voice {
  /** extra: további felvételek { url, clips } (a rendőrös játék mondatai). */
  constructor(extra = null) { this.extra = extra; this.on = true; this.muted = false; this.raw = null; this.buf = new Map(); this.end = 0; this.rank = 0; this.nodes = []; this.duck = null; }

  /** Az első kattintás után hívódik; a felvétel a háttérben töltődik le. */
  attach(ctx, dest) {
    if (this.ctx) return; this.ctx = ctx;
    const g = (this.gain = ctx.createGain()), hp = ctx.createBiquadFilter(), pk = ctx.createBiquadFilter();
    g.gain.value = 1.5; hp.type = 'highpass'; hp.frequency.value = 170; pk.type = 'peaking'; pk.frequency.value = 2600; pk.gain.value = 4; pk.Q.value = 0.8; // telefonhangszóró-jelleg, a sziréna mellett is érthető
    g.connect(hp); hp.connect(pk); pk.connect(dest);
    if (this.extra) fetch(this.extra.url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (this.raw2 = b)).catch(() => {});
    fetch('audio/navi.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((b) => { this.raw = b; for (const k of ['tovabb', 'ujra', 'riasztas', 'd200', 'd100', 'd300', 'jobb', 'bal', 'jobb.', 'bal.']) this._clip(k); }).catch(() => { this.raw = null; this.failed = true; });
  }
  /** Egy darab dekódolása (gyorsítótárral). */
  _clip(k) {
    if (this.buf.has(k)) return this.buf.get(k); const own = this.extra && this.extra.clips[k], c = own || CLIPS[k], raw = own ? this.raw2 : this.raw; if (!c || !raw) return Promise.resolve(null);
    const p = this.ctx.decodeAudioData(raw.slice(c[0], c[0] + c[1])).catch(() => null); this.buf.set(k, p); return p;
  }
  _c(k) { return (this.extra && this.extra.clips[k]) || CLIPS[k]; }
  has(k) { return !!this._c(k); }
  get busy() { return !!this.ctx && this.ctx.currentTime < this.end; }

  /** keys: egymás után lejátszandó darabok; text: a teljes mondat tartalék felolvasáshoz; rank: a fontosabb félbeszakítja a kevésbé fontosat. */
  say(keys, text, rank = 1) {
    if (!this.on || this.muted) return false;
    if (!this.raw || !this.ctx) { if (this.failed || !this.ctx) this._speech(text); return true; }
    if (this.busy && rank < this.rank) return false;
    if (!keys.some((k) => this._c(k))) { if (this.busy) return false; this._speech(text); return true; } // nincs felvett hang: a böngésző olvassa fel
    this.stop(); this.rank = rank; const id = (this.id = (this.id || 0) + 1), list = keys.filter((k) => this._c(k));
    this.end = this.ctx.currentTime + list.reduce((a, k) => a + this._c(k)[2] / 1000, 0.1);
    Promise.all(list.map((k) => this._clip(k))).then((B) => {
      if (id !== this.id || this.muted) return; let t = this.ctx.currentTime + 0.03;
      for (const b of B) { if (!b) continue; const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.gain); s.start(t); this.nodes.push(s); t += b.duration - RATE; }
      this.end = t + RATE;
    });
    return true;
  }
  stop() { for (const n of this.nodes) try { n.stop(); } catch { /* már véget ért */ } this.nodes = []; this.end = 0; this.id = (this.id || 0) + 1; }
  _speech(text) {
    try {
      const s = window.speechSynthesis; if (!s || !text) return; if (s.speaking || s.pending) s.cancel();
      const u = new SpeechSynthesisUtterance(text), v = s.getVoices().find((q) => q.lang && q.lang.toLowerCase().startsWith('hu')); u.lang = 'hu-HU'; u.rate = 1.05;
      if (v) u.voice = v; else if (s.getVoices().length) return; // magyar hang híján marad a szöveg
      s.speak(u);
    } catch { /* a beszéd csak kiegészítő */ }
  }
}
