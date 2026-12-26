// Billentyűzet és érintőgombok egységes kezelése.
import { damp } from './utils.js';

const HOLD = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', KeyH: 'horn' };
const PRESS = { KeyC: 'camera', KeyF: 'siren', KeyB: 'beacons', KeyG: 'tone', KeyL: 'lights', KeyR: 'wiper', KeyX: 'act', KeyQ: 'indL', KeyE: 'indR', KeyN: 'alarm', KeyM: 'map', KeyT: 'reset', KeyV: 'voice', KeyK: 'toFuel', KeyJ: 'toWash', KeyU: 'garage', Digit1: 'ell1', Digit2: 'ell2', Digit3: 'ell3', Digit4: 'ell4', Digit5: 'ell5', Numpad1: 'ell1', Numpad2: 'ell2', Numpad3: 'ell3', Numpad4: 'ell4', Numpad5: 'ell5', Escape: 'menu', KeyP: 'menu', Enter: 'enter' };

export class Input {
  constructor(onAction) {
    this.held = new Set(); this.touch = new Set(); this.steer = 0; this.throttle = 0; this.brake = 0; this.enabled = false;
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const h = HOLD[e.code], p = PRESS[e.code];
      if (this.enabled && h) { this.held.add(h); e.preventDefault(); }
      if (p && !e.repeat) { if (onAction(p)) e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => { const h = HOLD[e.code]; if (h) this.held.delete(h); });
    const clear = () => { this.held.clear(); this.touch.clear(); };
    window.addEventListener('blur', clear); document.addEventListener('visibilitychange', () => document.hidden && clear());
  }
  /** Nyomva tartható képernyőgomb. */
  bind(el, name) {
    const on = (e) => { e.preventDefault(); this.touch.add(name); el.classList.add('le'); try { el.setPointerCapture(e.pointerId); } catch { /* régi böngésző */ } }, off = () => { this.touch.delete(name); el.classList.remove('le'); };
    el.addEventListener('pointerdown', on); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, off); el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); this.touch.add(name); } }); el.addEventListener('keyup', off);
  }
  is(n) { return this.enabled && (this.held.has(n) || this.touch.has(n)); }
  sample(dt) {
    const t = (this.is('left') ? 1 : 0) - (this.is('right') ? 1 : 0);
    this.steer = damp(this.steer, t, t === 0 ? 16 : Math.sign(t) !== Math.sign(this.steer) ? 20 : 9.5, dt); if (Math.abs(this.steer) < 0.002) this.steer = 0;
    this.throttle = damp(this.throttle, this.is('up') ? 1 : 0, 14, dt); if (this.throttle < 0.02) this.throttle = 0;
    this.brake = damp(this.brake, this.is('down') ? 1 : 0, 24, dt); if (this.brake < 0.02) this.brake = 0;
    return { steer: this.steer, throttle: this.throttle, brake: this.brake, hand: this.is('hand'), horn: this.is('horn') };
  }
}
