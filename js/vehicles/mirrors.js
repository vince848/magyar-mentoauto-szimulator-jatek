// Visszapillantó tükrök: mindhárom tükörnek saját kamerája és képe van.
// A bal tükör a kocsi bal oldalát és a mögötte jövőket mutatja, a jobb a jobb oldalt, a belső a hátrafelé látható utat.
// Helyi tengelyek: +Z előre, +X balra; a kamera alaphelyzetben hátrafelé (−Z) néz.
import * as THREE from 'three';

/** x, y, z: a kamera helye; yaw: kifelé fordítás; pitch: lefelé döntés; w/h: képarány; hf: vízszintes látószög (fok). */
const VIEWS = {
  left: { p: [1.24, 1.66, 1.82], yaw: -0.15, pitch: -0.085, asp: 0.52, hf: 28 },
  right: { p: [-1.24, 1.66, 1.82], yaw: 0.15, pitch: -0.085, asp: 0.52, hf: 28 },
  mid: { p: [0, 2.25, -3.3], yaw: 0, pitch: -0.055, asp: 4.17, hf: 42 },
};

export class Mirrors {
  /** parent: a karosszéria csoportja; mats: { left, right, mid } tükörlapok anyaga; at: a tükörlapok helye a kocsiban. */
  constructor(parent, mats, at, views = VIEWS) {
    this.views = views;
    this.mats = mats; this.v = {}; this.n = 0; this._f = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._s = new THREE.Sphere(new THREE.Vector3(), 0.24); this.parent = parent; this.at = at;
    for (const k in views) { const o = views[k], c = new THREE.PerspectiveCamera((2 * Math.atan(Math.tan((o.hf * Math.PI) / 360) / o.asp) * 180) / Math.PI, o.asp, 0.12, 420); c.position.set(...o.p); c.rotation.set(o.pitch, o.yaw, 0, 'YXZ'); parent.add(c); this.v[k] = { cam: c, rt: null }; }
  }
  /** size: az oldalsó tükrök képének szélessége képpontban; 0: nincs tükörkép. */
  resize(size, samples) {
    for (const k in this.v) {
      const v = this.v[k], o = this.views[k], w = k === 'mid' ? size * 2 : size, m = this.mats[k]; if (v.rt) { v.rt.dispose(); v.rt = null; }
      if (size) v.rt = new THREE.WebGLRenderTarget(w, Math.round(w / o.asp), { type: THREE.HalfFloatType, samples }); m.map = v.rt ? v.rt.texture : null; m.color.set(v.rt ? 0xffffff : 0x55606a); m.needsUpdate = true;
    }
    this.on = !!size; this.fresh = 3;
  }
  get target() { return this.on ? this.v.left.rt : null; }
  /** A következő, a képen is látható tükör kirajzolása; every: hány képkockánként kerül sor egy tükörre. */
  render(r, scene, cam, frame, every) {
    if (!this.on) return; if (frame % every && !this.fresh) return;
    this._f.setFromProjectionMatrix(this._m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const seen = (k) => this.fresh || this._f.intersectsSphere(this._s.set(this.parent.localToWorld(this._s.center.set(...this.at[k])), 0.24));
    // az oldalsók felváltva, a belső ritkábban frissül
    const order = this.n % 5 === 4 ? ['mid', 'left', 'right'] : this.n % 2 ? ['right', 'left', 'mid'] : ['left', 'right', 'mid'], k = this.fresh ? ['left', 'right', 'mid'][this.fresh - 1] : order.find(seen); this.n++; if (this.fresh) this.fresh--; if (!k) return;
    const v = this.v[k], sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(v.rt); r.render(scene, v.cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = sh;
  }
}
