// Szövegbuborékok az autósok feje fölött.
import * as THREE from 'three';
import { clamp } from '../core/utils.js';

export class Bubbles {
  constructor(scene, n = 5) {
    this.pool = Array.from({ length: n }, () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 144;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false, toneMapped: false }));
      s.visible = false; s.renderOrder = 30; scene.add(s);
      return { s, c, tex, car: null, t: -1 };
    });
    this.now = 0;
  }
  show(car, text) {
    let b = this.pool.find((q) => q.car === car) || this.pool.find((q) => !q.car);
    if (!b) b = this.pool.reduce((p, q) => (q.t < p.t ? q : p));
    const g = b.c.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, 512, 144);
    let fs = 46; g.font = `600 ${fs}px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif`;
    let w = g.measureText(text).width;
    if (w > 460) { fs = Math.floor((fs * 460) / w); g.font = `600 ${fs}px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif`; w = g.measureText(text).width; }
    const x0 = 256 - w / 2 - 24, x1 = 256 + w / 2 + 24;
    g.fillStyle = 'rgba(255,255,255,.96)'; g.beginPath(); g.roundRect(x0, 8, x1 - x0, 90, 26); g.fill();
    g.beginPath(); g.moveTo(236, 96); g.lineTo(256, 134); g.lineTo(276, 96); g.fill();
    g.fillStyle = '#16191c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 55);
    b.tex.needsUpdate = true; b.car = car; b.t = this.now;
  }
  drop(car) { for (const b of this.pool) if (b.car === car) { b.car = null; b.s.visible = false; } }
  update(cam, now) {
    this.now = now;
    for (const b of this.pool) {
      if (!b.car) continue;
      const age = now - b.t;
      if (age > 3.6) { b.car = null; b.s.visible = false; continue; }
      const c = b.car, d = Math.hypot(c.x - cam.position.x, c.z - cam.position.z), k = clamp(d * 0.06, 0.55, 3.4) * Math.min(1, 0.6 + age * 4);
      b.s.visible = d < 75; b.s.position.set(c.x, c.y + c.h + 0.35 + k * 0.7, c.z); b.s.scale.set(k * 5, k * 1.41, 1); b.s.material.opacity = clamp((3.6 - age) * 2.5, 0, 1);
    }
  }
}
