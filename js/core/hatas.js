// Mozgalmas részletek: gumifüst, féknyom, szikra, szétrepülő darabok, por, vízpermet, hófelhő. Mindkét játék használja.
// A részecskék a kamera közelében elhalványulnak, így sosem takarják el vagy villantják fel a képet.
import * as THREE from 'three';
import { ORIGIN, localInstances, toOrigin } from '../world/origin.js';
import { clamp, lerp } from './utils.js';

const DYN = THREE.DynamicDrawUsage, R = Math.random, rnd = (a, b) => a + R() * (b - a);

/** Gomolygó, puha folt. */
function puff() {
  const c = document.createElement('canvas'), n = 128, g = c.getContext('2d'); c.width = c.height = n; let s = 11; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 34, q = 10 + r() * 17, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, k = g.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, `rgba(255,255,255,${0.1 + r() * 0.16})`); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, n, n); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; return t;
}
const quad = (n, extra) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const o = {}; for (const [k, m] of extra) { o[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * m), m).setUsage(DYN); g.setAttribute(k, o[k]); } g.instanceCount = 0; return [g, o]; };

export class Effects {
  constructor(scene, world) {
    this.world = world; this.P = []; this.S = []; this.D = []; this.last = new Map(); this.ox = this.oz = 1e9; this.uL = { value: new THREE.Color(1, 1, 1) }; this.k = 1;
    // füst, por, permet
    const N = (this.N = 420), [g, a] = quad(N, [['iP', 4], ['iC', 4], ['iR', 1]]); this.pa = a;
    this.smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uT: { value: puff() }, uL: this.uL }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 iP, iC; attribute float iR; varying vec2 v; varying vec4 vC; void main(){ vec4 m = modelViewMatrix * vec4(iP.xyz, 1.); float c = cos(iR), s = sin(iR); m.xy += mat2(c, s, -s, c) * position.xy * iP.w; v = position.xy * .5 + .5; vC = iC; vC.a *= smoothstep(1.6, 5., -m.z); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform sampler2D uT; uniform vec3 uL; varying vec2 v; varying vec4 vC; void main(){ float a = texture2D(uT, v).a * vC.a; if (a < .004) discard; gl_FragColor = vec4(vC.rgb * uL * (.8 + .35 * v.y), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 5; scene.add(this.smoke);
    // szikra: a sebesség irányában megnyúló fénycsík
    const [h, b] = quad((this.NS = 180), [['iA', 4], ['iV', 3]]); this.sa = b;
    this.spark = new THREE.Mesh(h, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 iA; attribute vec3 iV; varying float vL, vX; void main(){ vec4 a = modelViewMatrix * vec4(iA.xyz, 1.), b = modelViewMatrix * vec4(iA.xyz - iV * .035, 1.); vec2 d = normalize(a.xy - b.xy + vec2(1e-5, 0.)); vec4 p = mix(b, a, position.y * .5 + .5); p.xy += vec2(-d.y, d.x) * position.x * (.008 + .0011 * -p.z); vL = iA.w; vX = position.y * .5 + .5; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float vL, vX; void main(){ gl_FragColor = vec4(mix(vec3(1.6, .35, .05), vec3(4., 2.6, 1.1), vL) * vL * vX, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    })); this.spark.frustumCulled = false; this.spark.renderOrder = 6; scene.add(this.spark);
    // letört darabok: műanyag, fémlemez, lámpaüveg
    this.bits = localInstances(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 0.6), new THREE.MeshStandardMaterial({ roughness: 0.5 }), 70)); this.bits.instanceMatrix.setUsage(DYN); this.bits.count = 0; this.bits.frustumCulled = false; this.bits.setColorAt(0, new THREE.Color()); scene.add(this.bits); this._o = new THREE.Object3D(); this._c = new THREE.Color();
    // gumicsíkok az úton
    const M = (this.M = 2600); this.mw = new Float64Array(M * 12); this.mi = 0; this.mn = 0; const q = new THREE.BufferGeometry(), ix = new Uint32Array(M * 6); for (let i = 0; i < M; i++) ix.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 12), 3).setUsage(DYN)); q.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(M * 8), 2).setUsage(DYN)); q.setIndex(new THREE.BufferAttribute(ix, 1)); q.setDrawRange(0, 0);
    const mm = new THREE.MeshBasicMaterial({ color: 0x08080a, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
    mm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aA; varying vec2 vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vA;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat e = abs(vA.y * 2. - 1.); diffuseColor.a = vA.x * (1. - smoothstep(.62, 1., e)) * (.78 + .22 * smoothstep(.1, .3, abs(fract(vA.y * 4.) - .5)));'); };
    this.marks = new THREE.Mesh(q, mm); this.marks.frustumCulled = false; this.marks.renderOrder = 1; scene.add(this.marks);
  }

  /** Egy füst- vagy porgomoly. col: [r, g, b] lineáris, 0–1. */
  puff(x, y, z, vx, vy, vz, size, grow, life, alpha, col) { if (this.P.length >= this.N) this.P.shift(); this.P.push({ x, y, z, vx, vy, vz, s: size, g: grow, t: 0, T: life, a: alpha, c: col, r: R() * 6.28, w: rnd(-0.8, 0.8) }); }

  /** Ütközés: szikra, letört darabok, porfelhő. q: {x, z, speed, nx, nz, kind} */
  impact(q, d) {
    const k = clamp((q.speed - 2) / 12, 0, 1); if (k <= 0 || q.x === undefined || Math.hypot(d.x - this.cx, d.z - this.cz) > 110) return; const y = d.y + 0.45, hard = q.kind !== 'pole' && q.kind !== 'ground', vx = d.vx * 0.35, vz = d.vz * 0.35;
    if (hard) for (let i = 0, n = 5 + k * 34; i < n && this.S.length < this.NS; i++) this.S.push({ x: q.x, y: y + rnd(-0.2, 0.3), z: q.z, vx: vx + (q.nx || 0) * rnd(0, 5) + rnd(-4, 4), vy: rnd(0.5, 5), vz: vz + (q.nz || 0) * rnd(0, 5) + rnd(-4, 4), t: 0, T: rnd(0.25, 0.8), y0: d.y });
    if (q.speed > 4.5) for (let i = 0, n = 2 + k * 12; i < n; i++) { if (this.D.length >= 70) this.D.shift(); const g = R(); this.D.push({ x: q.x, y: y + rnd(0, 0.4), z: q.z, vx: vx + rnd(-4, 4), vy: rnd(1.5, 5), vz: vz + rnd(-4, 4), a: R() * 6, b: R() * 6, wa: rnd(-14, 14), wb: rnd(-14, 14), s: rnd(0.04, 0.2), t: 0, y0: d.y + 0.03, c: g < 0.25 ? 0x8f1a14 : g < 0.45 ? 0xcfd6da : g < 0.6 ? 0xd07a1c : 0x1b1d20 }); }
    if (q.speed > 3.5) for (let i = 0; i < 2 + k * 5; i++) this.puff(q.x + rnd(-0.4, 0.4), y, q.z + rnd(-0.4, 0.4), vx + rnd(-1, 1), rnd(0.3, 1.4), vz + rnd(-1, 1), 0.35, 1.8, rnd(0.6, 1.3), 0.22 + k * 0.2, [0.55, 0.53, 0.5]);
  }

  _mark(key, x, y, z, a, w) {
    const l = this.last.get(key); if (a < 0.06) { if (l) this.last.delete(key); return; } if (!l) { this.last.set(key, { x, y, z, a: 0, p: null }); return; }
    const dx = x - l.x, dz = z - l.z, L = Math.hypot(dx, dz); if (L < 0.3) return; if (L > 5) { this.last.delete(key); return; }
    const nx = (-dz / L) * w, nz = (dx / L) * w, W = this.mw, i = this.mi, o = i * 12, A = this.marks.geometry.attributes, p = l.p || [l.x + nx, l.z + nz, l.x - nx, l.z - nz], e = [x + nx, z + nz, x - nx, z - nz];
    W.set([p[0], l.y, p[1], p[2], l.y, p[3], e[0], y, e[1], e[2], y, e[3]], o); this._put(i); A.aA.array.set([l.a, 0, l.a, 1, a, 0, a, 1], i * 8); A.aA.addUpdateRange(i * 8, 8); A.aA.needsUpdate = true;
    l.x = x; l.y = y; l.z = z; l.a = a; l.p = e; this.mi = (i + 1) % this.M; this.mn = Math.min(this.M, this.mn + 1); this.marks.geometry.setDrawRange(0, this.mn * 6);
  }
  _put(i, all) { const q = this.marks.geometry.attributes.position, W = this.mw, a = q.array; for (let k = i * 12; k < i * 12 + 12; k += 3) { a[k] = W[k] - ORIGIN.x; a[k + 1] = W[k + 1]; a[k + 2] = W[k + 2] - ORIGIN.z; } if (!all) { q.addUpdateRange(i * 12, 12); q.needsUpdate = true; } }

  /** cars: [{ id, d: Drive, hp, w: kerékszélesség }], env: { wet, snow, night, city } */
  update(dt, pl, cars, env, traffic = null) {
    this.cx = pl.x; this.cz = pl.z; const P = this.P, { wet, snow, night } = env, dry = 1 - Math.max(wet, snow);
    for (const at of ['position', 'aA']) this.marks.geometry.attributes[at].clearUpdateRanges();
    if (ORIGIN.x !== this.ox || ORIGIN.z !== this.oz) { this.ox = ORIGIN.x; this.oz = ORIGIN.z; for (let i = 0; i < this.mn; i++) this._put(i, true); this.marks.geometry.attributes.position.needsUpdate = true; } toOrigin(this.marks, this.smoke, this.spark, this.bits);
    { const l = lerp(0.95, 0.16, night) * (1 - 0.35 * wet * (1 - night)); this.uL.value.setRGB(l, l * (night > 0.5 && env.city ? 0.86 : 0.99), l * (night > 0.5 && env.city ? 0.68 : 1.02)); }
    if (dt > 0) for (const c of cars) {
      const d = c.d; if (Math.abs(d.x - pl.x) > 130 || Math.abs(d.z - pl.z) > 130) continue; const sh = Math.sin(d.h), ch = Math.cos(d.h), sp = Math.hypot(d.vx, d.vz), air = d.vy < -1.5, ground = d.surface === 'ground', A = d.spec.ax, B = d.spec.tr;
      for (let i = 0; i < 4; i++) {
        const f = i < 2 ? A : -A, l = i % 2 ? -B : B, s = i < 2 ? d.skF || 0 : d.skR || 0, x = d.x + sh * f + ch * l, z = d.z + ch * f - sh * l, y = d.y + f * Math.tan(d.gPitch) + l * Math.tan(d.gRoll) + 0.025;
        this._mark(c.id + i, x, y, z, air || d.surface === 'water' ? 0 : ground ? clamp(sp / 14, 0, 0.5) + s * 0.3 : snow > 0.5 ? 0.3 : wet > 0.5 ? s * 0.16 : clamp(s * 1.05 - 0.14, 0, 0.82), c.w || 0.115);
        const go = (rate) => R() < rate * dt * this.k;
        if (!ground && dry > 0.3 && s > 0.3 && go(34 * s)) this.puff(x - sh * 0.2, y + 0.15, z - ch * 0.2, d.vx * 0.22 + rnd(-0.7, 0.7), rnd(0.3, 1), d.vz * 0.22 + rnd(-0.7, 0.7), 0.3, rnd(1.5, 2.5), rnd(0.9, 1.9), 0.3 * s * dry, [0.82, 0.83, 0.85]);
        if (i < 2) continue; // a hátsó kerekek verik fel a port és a vizet
        if (ground && sp > 4 && snow < 0.5 && go(Math.min(26, sp * 1.5) * (1 - wet * 0.8))) this.puff(x, y + 0.2, z, d.vx * 0.25 + rnd(-0.8, 0.8), rnd(0.4, 1.3), d.vz * 0.25 + rnd(-0.8, 0.8), 0.35, 1.9, rnd(0.8, 1.7), 0.26, [0.42, 0.34, 0.24]);
        else if (wet > 0.4 && sp > 6 && go(Math.min(34, sp * 1.3))) this.puff(x, y + 0.2, z, d.vx * 0.5 + rnd(-0.5, 0.5), rnd(0.3, 1.1), d.vz * 0.5 + rnd(-0.5, 0.5), 0.26, 1.5, rnd(0.35, 0.75), clamp(sp / 90, 0.07, 0.26) * wet, [0.8, 0.85, 0.9]);
        else if (snow > 0.4 && sp > 4 && go(Math.min(30, sp * 1.5 + s * 14))) this.puff(x, y + 0.2, z, d.vx * 0.4 + rnd(-0.7, 0.7), rnd(0.4, 1.4), d.vz * 0.4 + rnd(-0.7, 0.7), 0.28, 1.5, rnd(0.5, 1.1), 0.3 * snow, [0.97, 0.98, 1]);
      }
      if (c.hp !== undefined && c.hp < 60 && R() < (6 + (60 - c.hp) * 0.3) * dt) { const q = clamp((32 - c.hp) / 32, 0, 1), f = d.spec.halfL * 0.72, g = lerp(0.75, 0.12, q); this.puff(d.x + sh * f + rnd(-0.3, 0.3), d.y + 0.95, d.z + ch * f + rnd(-0.3, 0.3), d.vx * 0.55, rnd(0.8, 1.6), d.vz * 0.55, 0.3, 1.5, rnd(1, 2), 0.2 + 0.28 * q, [g, g, g]); }
    }
    if (traffic && wet > 0.4) for (const c of traffic) if (c.v > 8 && Math.abs(c.x - pl.x) < 45 && Math.abs(c.z - pl.z) < 45 && R() < 9 * dt * this.k) { const s = Math.sin(c.hd), q = Math.cos(c.hd), l = R() < 0.5 ? 0.7 : -0.7; this.puff(c.x - s * c.l * 0.32 + q * l, c.y + 0.22, c.z - q * c.l * 0.32 - s * l, s * c.v * 0.5, rnd(0.3, 0.9), q * c.v * 0.5, 0.26, 1.4, rnd(0.35, 0.7), 0.12 * wet, [0.8, 0.85, 0.9]); }

    // ── léptetés és feltöltés ──
    let n = 0; { const { iP, iC, iR } = this.pa, f = Math.exp(-1.7 * dt); for (let i = 0; i < P.length; i++) { const p = P[i]; if ((p.t += dt) >= p.T) continue; P[n] = p; p.vx *= f; p.vz *= f; p.vy = p.vy * f + 0.25 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.g * dt * (1 - 0.6 * (p.t / p.T)); p.r += p.w * dt; const u = p.t / p.T, al = p.a * Math.min(1, u * 9) * (1 - u) * (1 - u * 0.4); iP.array.set([p.x - ORIGIN.x, p.y + p.s * 0.45, p.z - ORIGIN.z, p.s], n * 4); iC.array.set([p.c[0], p.c[1], p.c[2], al], n * 4); iR.array[n] = p.r; n++; } P.length = n; this.smoke.geometry.instanceCount = n; this.smoke.visible = n > 0; for (const a of [iP, iC, iR]) a.needsUpdate = true; }
    { const S = this.S, { iA, iV } = this.sa; let m = 0; for (const p of S) { if ((p.t += dt) >= p.T) continue; S[m] = p; p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.y0 + 0.03 && p.vy < 0) { p.y = p.y0 + 0.03; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; } iA.array.set([p.x - ORIGIN.x, p.y, p.z - ORIGIN.z, 1 - p.t / p.T], m * 4); iV.array.set([p.vx, p.vy, p.vz], m * 3); m++; } S.length = m; this.spark.geometry.instanceCount = m; this.spark.visible = m > 0; iA.needsUpdate = iV.needsUpdate = true; }
    { const D = this.D, o = this._o; let m = 0; for (const p of D) { if ((p.t += dt) > 14) continue; D[m] = p; if (!p.rest) { p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.wa * dt; p.b += p.wb * dt; if (p.y < p.y0) { p.y = p.y0; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; p.wa *= 0.5; p.wb *= 0.5; if (Math.abs(p.vy) < 0.4) { p.rest = true; p.a = 0; } } } o.position.set(p.x, p.y, p.z); o.rotation.set(p.a, p.b, 0); o.scale.setScalar(p.s); o.updateMatrix(); this.bits.setMatrixAt(m, o.matrix); this.bits.setColorAt(m, this._c.setHex(p.c)); m++; } D.length = m; this.bits.count = m; this.bits.visible = m > 0; if (m) { this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor.needsUpdate = true; } }
  }
}
