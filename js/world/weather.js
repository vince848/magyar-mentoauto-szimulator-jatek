// Égbolt, fények, köd, eső és hó – sima átmenettel a kiválasztott körülmények között.
import * as THREE from 'three';
import { WEATHER } from '../config.js';
import { U } from './materials.js';
import { damp, lerp, rng } from '../core/utils.js';

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop, uHor, uSunCol, uSun; uniform float uCloud, uStars, uT; varying vec3 vDir;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
void main(){
  vec3 d=normalize(vDir); float y=max(d.y,0.);
  vec3 c=mix(uHor,uTop,pow(smoothstep(0.,.62,y),.62));
  float sd=max(dot(d,uSun),0.);
  c+=uSunCol*(pow(sd,900.)*6.+pow(sd,60.)*.22+pow(sd,7.)*.1);
  if(uStars>.01&&d.y>0.){ vec2 q=d.xz/(d.y+.35)*90.; vec2 g=floor(q); float s=h(g); vec2 o=fract(q)-.5; c+=vec3(.9,.95,1.)*step(.972,s)*smoothstep(.22,.0,length(o))*uStars*(.5+.5*sin(uT*2.+s*90.))*smoothstep(.05,.3,d.y); }
  if(d.y>.01){
    vec2 q=d.xz/(d.y+.12)*1.25+vec2(uT*.004,uT*.002);
    float f=fbm(q*1.1), cover=mix(.62,.22,uCloud);
    float a=smoothstep(cover,cover+.26,f)*smoothstep(.02,.3,d.y);
    float sh=fbm(q*1.1+uSun.xz*.22);
    vec3 cc=mix(uHor*1.05+uSunCol*.12, uHor*.62, smoothstep(.3,.8,sh)*.75*mix(.55,1.,uCloud));
    c=mix(c,cc,a*.88);
  }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const C = (h) => new THREE.Color(h);
const LOOK = {
  nappal: {
    tiszta: { top: C(0x2f6fb8), hor: C(0xb9d3e6), sun: C(0xfff0d2), si: 3.1, hs: C(0xd3dee8), hg: C(0x7d7564), hi: 1.4, exp: 1.0 },
    eso: { top: C(0x59656f), hor: C(0x8d989f), sun: C(0xd9e2ea), si: 0.5, hs: C(0xaebac4), hg: C(0x5a5a55), hi: 1.35, exp: 0.95 },
    ho: { top: C(0x9aa7b3), hor: C(0xcdd6dd), sun: C(0xf4f3ee), si: 0.9, hs: C(0xdbe6f0), hg: C(0xa9adb0), hi: 1.35, exp: 0.95 },
    kod: { top: C(0xaab2b7), hor: C(0xbcc3c6), sun: C(0xf0ece0), si: 0.45, hs: C(0xd2d8dc), hg: C(0x8a8a84), hi: 1.35, exp: 0.95 },
  },
  ejszaka: {
    tiszta: { top: C(0x060d22), hor: C(0x1e2c49), sun: C(0x8fb0e6), si: 0.42, hs: C(0x4b5b78), hg: C(0x5e4a34), hi: 2.25, exp: 1.15 },
    eso: { top: C(0x070a10), hor: C(0x161c26), sun: C(0x7f97b8), si: 0.1, hs: C(0x36465e), hg: C(0x553f2a), hi: 2.1, exp: 1.18 },
    ho: { top: C(0x10151f), hor: C(0x2a3342), sun: C(0x9fb4d2), si: 0.24, hs: C(0x4c5d7b), hg: C(0x54483c), hi: 1.3, exp: 1.12 },
    kod: { top: C(0x0f141b), hor: C(0x20272f), sun: C(0x8c9db4), si: 0.1, hs: C(0x3d4a5a), hg: C(0x54412d), hi: 1.4, exp: 1.12 },
  },
};

export class Weather {
  constructor(scene, renderer, camera) {
    Object.assign(this, { scene, renderer, camera, time: 'nappal', kind: 'tiszta', view: 950 });
    this.sunDir = new THREE.Vector3(-0.45, 0.62, 0.52).normalize();
    this.cur = { ...this._target(), first: true };
    const u = (this.u = { uTop: { value: C(0) }, uHor: { value: C(0) }, uSunCol: { value: C(0) }, uSun: { value: this.sunDir }, uCloud: { value: 0 }, uStars: { value: 0 }, uT: U.uTime });
    const mat = new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, vertexShader: 'varying vec3 vDir; void main(){ vDir=(modelMatrix*vec4(position,0.)).xyz; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(vDir,1.); gl_Position=p.xyww; }', fragmentShader: SKY_FRAG });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    scene.add(this.sky);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(this.sky.geometry, mat));
    this.pmrem = new THREE.PMREMGenerator(renderer);
    scene.fog = new THREE.FogExp2(0xffffff, 0.002);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    scene.add(this.sun, this.sun.target, this.hemi);
    this._rain(); this._snow();
    this.dirty = 0;
    this.apply(1);
  }
  setShadow(size) {
    const s = this.sun;
    s.castShadow = size > 0;
    if (!size) return;
    s.shadow.mapSize.set(size, size); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; }
    const c = s.shadow.camera, r = 105; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 20; c.far = 520; c.updateProjectionMatrix();
    s.shadow.bias = -0.0004; s.shadow.normalBias = 0.6;
  }
  _target() { return { ...WEATHER[this.kind], ...LOOK[this.time][this.kind], night: this.time === 'ejszaka' ? 1 : 0 }; }
  set(time, kind) { this.time = time ?? this.time; this.kind = kind ?? this.kind; this.dirty = 3.2; }
  get grip() { return this.cur.grip; }
  get night() { return this.cur.night; }

  _wrapMat(points) {
    return {
      uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uA: { value: 0 }, uCol: { value: C(0xffffff) }, uIn: { value: 0 }, uPx: { value: 1 } },
      transparent: true, depthWrite: false, fog: false,
      vertexShader: points ? /* glsl */ `
        uniform float uT,uPx; uniform vec3 uCam; attribute float aS; varying float vA; const vec3 B=vec3(70.,34.,70.);
        void main(){ vec3 p=position*B; p.y-=uT*(1.9+aS*1.3); p.x+=uT*2.2+sin(uT*1.3+aS*40.)*.6; p.z+=uT*.7+cos(uT*1.1+aS*70.)*.6;
          p=mod(p-uCam+B*.5,B)-B*.5; vec4 m=vec4(mat3(viewMatrix)*p,1.); float d=-m.z; vA=smoothstep(1.6,3.4,d)*(1.-smoothstep(24.,35.,d));
          gl_Position=projectionMatrix*m; gl_PointSize=uPx*(34.+aS*46.)/max(d,1.); }` : /* glsl */ `
        uniform float uT; uniform vec3 uCam,uVel; attribute float aE; attribute float aS; varying float vA; const vec3 B=vec3(56.,30.,56.);
        void main(){ vec3 w=vec3(2.2,-(19.+aS*6.),.8); vec3 p=position*B+w*uT; p=mod(p-uCam+B*.5,B)-B*.5; vec3 rel=w-uVel; p+=rel*aE*.034;
          vec4 m=vec4(mat3(viewMatrix)*p,1.); float d=-m.z; vA=smoothstep(1.7,3.2,d)*(1.-smoothstep(18.,28.,d))*mix(1.,.15,aE); gl_Position=projectionMatrix*m; }`,
      fragmentShader: points ? 'uniform float uA; uniform vec3 uCol; varying float vA; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(uCol,smoothstep(.5,.15,r)*vA*uA); }' : 'uniform float uA; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor=vec4(uCol,vA*uA*.42); }',
    };
  }
  _rain() {
    const N = 5200, r = rng(5), p = new Float32Array(N * 6), e = new Float32Array(N * 2), s = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const a = [r(), r(), r()], q = r(); for (let k = 0; k < 2; k++) { p.set(a, (i * 2 + k) * 3); e[i * 2 + k] = k; s[i * 2 + k] = q; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 1)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial(this._wrapMat(false))); this.rain.frustumCulled = false; this.rain.renderOrder = 6; this.scene.add(this.rain);
  }
  _snow() {
    const N = 5200, r = rng(6), p = new Float32Array(N * 3), s = new Float32Array(N);
    for (let i = 0; i < N; i++) { p[i * 3] = r(); p[i * 3 + 1] = r(); p[i * 3 + 2] = r(); s[i] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.snow = new THREE.Points(g, new THREE.ShaderMaterial(this._wrapMat(true))); this.snow.frustumCulled = false; this.snow.renderOrder = 6; this.scene.add(this.snow);
  }

  apply(k) {
    const c = this.cur, t = this._target();
    for (const q of ['grip', 'fog', 'wet', 'snow', 'rain', 'flakes', 'cloud', 'si', 'hi', 'night', 'wind', 'exp']) c[q] = lerp(c[q], t[q], k);
    if (c.first) { for (const q of ['top', 'hor', 'sun', 'hs', 'hg']) c[q] = t[q].clone(); c.first = false; }
    for (const q of ['top', 'hor', 'sun', 'hs', 'hg']) c[q].lerp(t[q], k);
    this.u.uTop.value.copy(c.top); this.u.uHor.value.copy(c.hor); this.u.uCloud.value = c.cloud; this.u.uStars.value = c.night * (1 - c.cloud) * 1.3;
    this.u.uSunCol.value.copy(c.sun).multiplyScalar(Math.min(1, c.si / 3) * (1 - c.cloud * 0.6));
    U.uSnow.value = c.snow; U.uWet.value = c.wet; U.uNight.value = c.night;
    this.sun.color.copy(c.sun); this.sun.intensity = c.si;
    this.hemi.color.copy(c.hs); this.hemi.groundColor.copy(c.hg); this.hemi.intensity = c.hi;
    this.scene.fog.color.copy(c.hor);
    this.renderer.toneMappingExposure = c.exp;
    this.scene.environmentIntensity = lerp(0.55, 0.42, c.night);
  }

  update(dt, focus, vel, tunnel, camInside) {
    if (this.dirty > 0) {
      this.apply(1 - Math.exp(-2.4 * dt)); this.dirty -= dt;
      if (this.dirty <= 0) this.apply(1);
      this.envAcc = (this.envAcc || 0) + dt;
      if (this.envAcc > 0.8 || this.dirty <= 0) { this.envAcc = 0; this.refreshEnv(); }
    }
    this.vis = damp(this.vis ?? this.view, this.view * this.cur.fog + 60, 2, dt);
    this.scene.fog.density = 2.05 / this.vis;
    const s = this.sun;
    // az árnyéktérkép mindig egész képponttal lép arrébb, így az árnyékok széle menet közben sem remeg
    const D = this.sunDir, hl = Math.hypot(D.x, D.z), ax = D.z / hl, az = -D.x / hl, bx = D.y * az, by = D.z * ax - D.x * az, bz = -D.y * ax, st = 210 / (s.shadow.mapSize.x || 1536);
    const a = Math.round((focus.x * ax + focus.z * az) / st) * st, b = Math.round((focus.x * bx + focus.y * by + focus.z * bz) / st) * st, e = Math.round((focus.x * D.x + focus.y * D.y + focus.z * D.z) / 2) * 2;
    s.target.position.set(ax * a + bx * b + D.x * e, by * b + D.y * e, az * a + bz * b + D.z * e);
    s.position.copy(s.target.position).addScaledVector(this.sunDir, 260);
    s.target.updateMatrixWorld();
    const T = U.uTime.value, cp = this.camera.getWorldPosition(this._v || (this._v = new THREE.Vector3()));
    for (const [m, a] of [[this.rain, this.cur.rain], [this.snow, this.cur.flakes]]) { // csak kis számok mennek a kártyára, hogy a térkép szélén se remegjen
      const u = m.material.uniforms, k = m === this.snow ? 14 : 0; u.uT.value = T % 600; u.uCam.value.set(cp.x % (56 + k), cp.y % (30 + (k ? 4 : 0)), cp.z % (56 + k)); u.uVel.value.copy(vel); u.uA.value = a * (tunnel ? 0 : 1); m.visible = u.uA.value > 0.02;
      u.uCol.value.copy(this.cur.hor).lerp(C(0xffffff), m === this.snow ? 0.75 : 0.35).multiplyScalar(m === this.snow ? lerp(1, 0.55, this.cur.night) : lerp(1.1, 2.2, this.cur.night));
      u.uPx.value = (this.px || 1) * window.innerHeight / 900;
    }
    void camInside;
  }
  /** Új vagy helyreállított képrajzolóhoz: minden videokártyán tárolt kép újra készül. */
  rebuild(renderer) {
    this.renderer = renderer; this.pmrem = new THREE.PMREMGenerator(renderer); this.envRT = null; const m = this.sun.shadow; if (m.map) { m.map.dispose(); m.map = null; }
    renderer.toneMappingExposure = this.cur.exp;
  }
  refreshEnv() {
    const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
    this.scene.environment = rt.texture;
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
  }
}
