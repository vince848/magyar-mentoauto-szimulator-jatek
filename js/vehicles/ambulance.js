// A mentőautó modellje: Sprinter-jellegű kasztni OMSZ-stílusú festéssel, villogókkal, ablaktörlővel, vezetőfülkével.
// Helyi tengelyek: +Z előre, +X balra, +Y fel.
import * as THREE from 'three';
import { Tri } from './models.js';
import { Cockpit, MIR } from './cockpit.js';
import { Mirrors } from './mirrors.js';
import { wheelGeometry } from './cars.js';
import { carMaterial, shadowTexture, wheelBlur, wheelTurn } from './fleet.js';
import { vanGeometry, WS } from './vanbody.js';
import { vanLivery } from './livery.js';
import { M, U } from '../world/materials.js';
import { clamp, lerp, smoothstep } from '../core/utils.js';

const col = (h) => new THREE.Color(h);
const PIVOTS = [{ p: -0.56, len: 0.8 }, { p: 0.08, len: 0.74 }];
const A0 = 0.07, A1 = 1.82;
export const EYE = new THREE.Vector3(0.43, 1.79, 0.62);

const DROP_FRAG = /* glsl */ `
uniform sampler2D uWetT; uniform float uTime, uFrost, uLight, uFog; uniform vec4 uPA, uPB; varying vec2 vQ;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float seen(vec4 pv){ vec2 d=vQ-pv.xy; float r=length(d), a=atan(d.y,d.x); if(r<.1||r>pv.z||a<${A0.toFixed(2)}-.05||a>${A1.toFixed(2)}+.05) return 2.;
  return texture2D(uWetT, vec2((a-${A0.toFixed(2)})/${(A1 - A0).toFixed(2)},.5)).r; }
void main(){
  float base=texture2D(uWetT, vec2(.5,.9)).g, w=min(seen(uPA),seen(uPB)); if(w>1.5) w=base;
  vec3 c=vec3(0.); float al=0.;
  for(int L=0;L<3;L++){
    float s=L==0?.075:(L==1?.042:.024); vec2 q=vQ/s+float(L)*13.7; if(L==0) q.y+=uTime*.05*h(vec2(floor(q.x),2.));
    vec2 id=floor(q), f=fract(q)-.5; float k=h(id), on=step(k,w*(L==2?.95:.72)); vec2 o=(vec2(h(id+3.1),h(id+7.7))-.5)*.45; f-=o; f.y*=.86;
    float r=.16+.26*h(id+1.3), d=length(f)/r; if(on>.5&&d<1.){ float e=smoothstep(1.,.72,d); float hi=smoothstep(.55,.1,length(f/r-vec2(-.3,.38))); float lo=smoothstep(.2,1.,d)*.6;
      vec3 dc=mix(vec3(.62,.7,.76)*uLight*(1.-lo)+f.y*.5*uLight, vec3(1.)*uLight*1.25, hi); c=mix(c,dc,e); al=max(al,e*(.42+.45*hi+.25*lo)); }
  }
  float film=w*.34; c=mix(vec3(.6,.66,.7)*uLight,c,clamp(al*1.3,0.,1.)); al=max(al,film*uFog);
  if(uFrost>.01){ float n=0.; for(int L=0;L<2;L++){ float s=L==0?.06:.03; vec2 q=vQ/s+float(L)*5.3; vec2 id=floor(q),f=fract(q)-.5-(vec2(h(id+3.1),h(id+7.7))-.5)*.5; n=max(n,step(h(id),w*.98)*smoothstep(.52,.28,length(f)*(.8+.5*h(id+4.)))); }
    float a=max(n*.96,w*.5); c=mix(c,vec3(.93,.96,1.)*max(uLight,.25),uFrost); al=mix(al,a,uFrost); }
  gl_FragColor=vec4(c,al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Ambulance {
  constructor(scene) {
    this.root = new THREE.Group();   // helyzet + irány
    this.body = new THREE.Group();   // rugózás (dőlés, bólintás)
    this.root.add(this.body); this.inner = this.body; // inner: a fülke csoportja (másik kocsinál külön méretezhető)
    scene.add(this.root);
    this.siren = false; this.beacons = false; this.wiper = 0; this.head = false; this.ind = 0; this.blink = false; this.indT = 0; this.indTurn = 0; // ind: −1 bal, 1 jobb irányjelző
    this.wipePhase = 0; this.wipeAng = A0;
    this._shell(); this._lights(scene); this._windshield(); this._interior();
    this.setCockpit(false);
  }

  /** A szélvédő síkja, fél szélessége lent és fent, a törlők tengelye; a fülke osztálya. */
  get pane() { return { ...WS, b: 0.89, t: 0.79, pivots: PIVOTS }; }
  get Cabin() { return Cockpit; }

  _shell() {
    const fine = !matchMedia('(pointer: coarse)').matches, L = vanLivery(fine ? 420 : 280), g = vanGeometry(L.uv);
    this.lamps = new THREE.Vector4(); this.blue = new THREE.Vector3(); this.uDirt = { value: 0 };
    this.paintMat = carMaterial({ uLiv: { value: L.map }, uLm: { value: L.mat }, uStA: { value: this.lamps }, uBlue: { value: this.blue }, uDirt: this.uDirt });
    this.shell = new THREE.Mesh(g.body, this.paintMat); this.shell.castShadow = this.shell.receiveShadow = true; this.body.add(this.shell);
    this.housing = new THREE.Mesh(g.housing, this.paintMat); this.housing.castShadow = true; this.body.add(this.housing);
    // rendszám: egyetlen kis textúra elöl és hátul
    const c = document.createElement('canvas'); c.width = 512; c.height = 108; const x = c.getContext('2d'); x.fillStyle = '#f3f4f1'; x.fillRect(0, 0, 512, 108); x.strokeStyle = '#1b1d20'; x.lineWidth = 5; x.strokeRect(4, 4, 504, 100); x.fillStyle = '#17419b'; x.fillRect(6, 6, 42, 96); x.fillStyle = '#fff'; x.font = '700 30px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('H', 27, 92); x.fillStyle = '#ffd617'; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; x.fillRect(25 + Math.cos(a) * 13, 34 + Math.sin(a) * 13, 4, 4); } x.fillStyle = '#121417'; x.font = '700 88px Arial, sans-serif'; x.textBaseline = 'middle'; x.fillText('MA 01-04', 280, 58, 440);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const pm = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 });
    for (const [px, py, front] of [[0, 0.415, 1], [0.39, 0.7, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.51, 0.105), pm), z = this._face(g.body, px, py, front); m.position.set(px, py, z); m.rotation.y = front ? 0 : Math.PI; this.body.add(m); }

    // kerekek
    const wg = wheelGeometry('acel'), wm = carMaterial(); wm.customProgramCacheKey = () => 'kerek3';
    this.wcol = new THREE.InstancedBufferAttribute(new Float32Array(16).fill(0.62), 4).setUsage(THREE.DynamicDrawUsage); wg.setAttribute('iCol', this.wcol); wg.setAttribute('iSt', new THREE.InstancedBufferAttribute(new Float32Array(16), 4));
    this.wheels = new THREE.InstancedMesh(wg, wm, 4); this.wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.wheels.castShadow = this.wheels.receiveShadow = true; this.wheels.frustumCulled = false; this.root.add(this.wheels); this.wspin = 0; this._wm = new THREE.Matrix4(); this._we = new THREE.Euler(0, 0, 0, 'YXZ'); this._ws = new THREE.Vector3(0.24, 0.37, 0.37); this._roll(0, 0, 0);
    // puha árnyékfolt a kocsi alatt
    const sg = new THREE.PlaneGeometry(2.0 * 1.34, 6.05 * 1.13); sg.rotateX(-Math.PI / 2); this.ao = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: shadowTexture(), color: 0, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); this.ao.position.y = 0.02; this.ao.renderOrder = 1; this.root.add(this.ao);
  }
  /** A karosszéria legkülső pontja adott helyen (rendszámhoz). */
  _face(g, x, y, front) { const r = new THREE.Raycaster(new THREE.Vector3(x, y, front ? 6 : -6), new THREE.Vector3(0, 0, front ? -1 : 1)), h = r.intersectObject(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })))[0]; return h.point.z + (front ? 0.004 : -0.004); }
  /** A kerekek annyit fordulnak, amennyit a kocsi halad; az elsők kormányzódnak, gyors forgásnál a tárcsa elmosódik. */
  _roll(d, speed, steer) {
    this.wspin = (this.wspin + wheelTurn(d / 0.37, 'acel')) % 6.2832; const b = wheelBlur(speed / 0.37, 'acel'), a = this.wcol.array; let i = 0;
    for (const z of [1.93, -1.88]) for (const s of [1, -1]) { this._we.set(this.wspin * s, (s > 0 ? 0 : Math.PI) + (z > 0 ? steer : 0), 0); this._wm.makeRotationFromEuler(this._we).scale(this._ws).setPosition(s * 0.995, 0.36, z); this.wheels.setMatrixAt(i, this._wm); a[i * 4 + 3] = b; i++; }
    this.wheels.instanceMatrix.needsUpdate = true; this.wcol.needsUpdate = true;
  }

  _lights(scene) {
    // fényudvarok a villogók és a fényszórók körül
    const spr = (x, y, z, s, c) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 })); m.position.set(x, y, z); m.scale.setScalar(s); this.body.add(m); return m; };
    this.halos = [[0.74, 2.5, 1.12, 2.4, 0], [-0.74, 2.5, 1.12, 2.4, 1], [0.74, 2.46, -2.98, 1.9, 1], [-0.74, 2.46, -2.98, 1.9, 0], [0.27, 0.905, 3.12, 0.8, 1], [-0.27, 0.905, 3.12, 0.8, 0], [0.98, 0.73, 2.82, 0.6, 0], [-0.98, 0.73, 2.82, 0.6, 1]].map(([x, y, z, s, grp]) => ({ m: spr(x, y, z, s, 0x3f7dff), grp }));
    this.headHalos = [0.74, -0.74].map((x) => spr(x, 0.98, 3.06, 1.2, 0xfff0cf));
    // a környezetre vetülő kék fény
    this.pl = [new THREE.PointLight(0x2a62ff, 0, 75, 1.35), new THREE.PointLight(0x2a62ff, 0, 75, 1.35)];
    this.pl[0].position.set(1.6, 4.0, 1.4); this.pl[1].position.set(-1.6, 4.0, 1.4); this.root.add(...this.pl);
    this.spot = new THREE.SpotLight(0xfff1d8, 0, 110, 0.56, 0.85, 0.95); this.spot.position.set(0, 1.0, 2.9);
    this.spot.target.position.set(0, -1.6, 22); this.root.add(this.spot, this.spot.target);
    void scene;
  }

  _windshield() {
    // helyi keret: X = jobbra (a vezetőből nézve), Y = felfelé a síkban, Z = befelé
    const W = this.pane, L = Math.hypot(W.y1 - W.y0, W.z1 - W.z0), P = W.pivots, f = (this.ws = new THREE.Group()), qy = (W.y1 - W.y0) / L, qz = (W.z1 - W.z0) / L;
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, qy, qz), new THREE.Vector3(-1, 0, 0).cross(new THREE.Vector3(0, qy, qz)));
    f.quaternion.setFromRotationMatrix(m); f.position.set(0, W.y0, W.z0); this.inner.add(f);
    const g = new THREE.BufferGeometry(), b = W.b, t = W.t;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-b, 0, 0, b, 0, 0, t, L, 0, -t, L, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    this.glassOut = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: 0x0c1418, roughness: 0.06, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1.6 }));
    this.glassOut.position.z = -0.004; this.glassOut.visible = false;
    this.wetData = new Uint8Array(64 * 4); this.wetArr = new Float32Array(64); this.baseWet = 0;
    this.wetTex = new THREE.DataTexture(this.wetData, 64, 1); this.wetTex.magFilter = THREE.LinearFilter; this.wetTex.needsUpdate = true;
    this.dropMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fragmentShader: DROP_FRAG, vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      uniforms: { uWetT: { value: this.wetTex }, uTime: U.uTime, uFrost: { value: 0 }, uLight: { value: 1 }, uFog: { value: 1 }, uPA: { value: new THREE.Vector4(P[0].p, 0.02, P[0].len, 0) }, uPB: { value: new THREE.Vector4(P[1].p, 0.02, P[1].len, 0) } },
    });
    this.drops = new THREE.Mesh(g, this.dropMat); this.drops.renderOrder = 8; f.add(this.drops);
    // törlőlapátok
    this.wipers = P.map(({ p, len }) => {
      const w = new THREE.Group(), k = new Tri(), B = col(0x101112);
      k.box(0, -0.012, -0.045, len * 0.62, 0.012, -0.03, B); k.box(0.1, -0.02, -0.03, len, -0.004, -0.008, B); k.box(-0.03, -0.03, -0.05, 0.03, 0.03, 0.0, B);
      const me = new THREE.Mesh(k.geo(0), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })); w.add(me); w.position.set(p, 0.02, 0); f.add(w); return w;
    });
  }

  _interior() {
    const c = (this.inside = new this.Cabin(this.inner, this.look)); this.cab = c.g; this.navMat = c.navMat; this.ws.add(c.frit);
    this.mirrors = new Mirrors(this.body, c.mirrorMats, c.mir || MIR, this.views);
  }
  setNavTexture(tex) { this.navMat.map = tex; this.navMat.color.set(0xffffff); this.navMat.needsUpdate = true; }

  setCockpit(on) {
    this.cockpit = on;
    this.cab.visible = this.inside.frit.visible = on; this.housing.visible = !on; this.drops.visible = true;
    for (const h of this.halos) h.m.visible = !on;
    for (const h of this.headHalos) h.visible = !on;
  }

  /** Irányjelző: dir −1 bal, 1 jobb; ugyanarra az oldalra nyomva kikapcsol. */
  signal(dir) { this.ind = this.ind === dir ? 0 : dir; this.indT = 0; this.indTurn = 0; }
  _indicator(dt, s) {
    this.blink = !!this.ind && this.indT % 0.7 < 0.38; if (!this.ind) return; this.indT += dt;
    // kanyar után, a kormány visszaforgásakor magától kikapcsol
    const turn = -(s.yaw || 0) * this.ind; this.indTurn = Math.max(0, this.indTurn + turn * dt); if (this.indTurn > 0.75 && s.steer * -this.ind < 0.05) this.signal(this.ind);
  }

  /** dt mp; s: {steer, speed, roll, pitch, brake, rain, snow, night, rough} */
  update(dt, s) {
    this._roll(s.speed * dt, s.speed, s.steer);
    this.uDirt.value = this.dirt || 0; this.body.rotation.set(s.pitch, 0, s.roll); this.body.position.y = s.heave || 0;
    // kék villogó: kettős villanás, bal–jobb váltakozva
    const T = (this.fl = ((this.fl || 0) + dt) % 0.72), f = (t) => { t = (t + 0.72) % 0.72; return t < 0.05 || (t > 0.09 && t < 0.14) || (t > 0.18 && t < 0.24) ? 1 : 0; };
    const on = this.beacons ? [f(T), f(T - 0.36)] : [0, 0], day = 1 - s.night * 0.0;
    this.flash = on;
    this.blue.set(on[0], on[1], this.beacons ? 0.12 : 0.01);
    for (const h of this.halos) h.m.material.opacity = on[h.grp] * lerp(0.75, 0.62, s.night) * day;
    for (let i = 0; i < 2; i++) this.pl[i].intensity = on[i] * lerp(7, 21, s.night) * (1 - 0.6 * U.uSnow.value); // a hó sokkal többet ver vissza
    this.spot.intensity = this.head ? lerp(12, 112, s.night) : 0;
    for (const h of this.headHalos) h.material.opacity = this.head ? lerp(0.35, 0.8, s.night) : 0;
    this._indicator(dt, s); this.lamps.set(this.head ? 1 : 0, s.brake ? 1 : 0, this.blink && this.ind < 0 ? 1.6 : 0, this.blink && this.ind > 0 ? 1.6 : 0);
    if (this.cockpit) this.inside.update(dt, { steer: s.steer, w: s.w, tunnel: s.tunnel, flash: on[0] + on[1], lamp: s.lamp });

    // ablaktörlő
    const spd = [0, 2.6, 5.2][this.wiper];
    const prev = this.wipeAng;
    if (spd || this.wipePhase > 0.001) { this.wipePhase += dt * (spd || 3.2); if (this.wipePhase >= Math.PI * 2) { this.wipePhase = spd ? this.wipePhase - Math.PI * 2 : 0; this.wiped = true; } }
    this.wipeAng = lerp(A0, A1, 0.5 - 0.5 * Math.cos(this.wipePhase));
    this.wipers.forEach((w) => (w.rotation.z = this.wipeAng));
    const rain = Math.max(s.rain, s.snow), k = rain > 0.05 ? rain * (0.2 + Math.abs(s.speed) * 0.006) : -0.12;
    this.baseWet = clamp(this.baseWet + k * dt * 1.6, 0, 1);
    const i0 = Math.floor(((Math.min(prev, this.wipeAng) - A0) / (A1 - A0)) * 63), i1 = Math.ceil(((Math.max(prev, this.wipeAng) - A0) / (A1 - A0)) * 63), moving = Math.abs(prev - this.wipeAng) > 1e-5;
    for (let i = 0; i < 64; i++) {
      this.wetArr[i] = clamp(this.wetArr[i] + k * dt, 0, 1);
      if (moving && i >= i0 && i <= i1) this.wetArr[i] = 0;
      this.wetData[i * 4] = this.wetArr[i] * 255; this.wetData[i * 4 + 1] = this.baseWet * 255; this.wetData[i * 4 + 3] = 255;
    }
    this.wetTex.needsUpdate = true;
    this.drops.visible = this.baseWet > 0.01 && this.cockpit;
    this.dropMat.uniforms.uFrost.value = s.snow > 0.05 ? smoothstep(0, 0.6, s.snow) : this.dropMat.uniforms.uFrost.value * (1 - dt * 0.4);
    this.dropMat.uniforms.uLight.value = lerp(1, 0.22, s.night) + (on[0] || on[1] ? 0.12 * s.night : 0);
  }
}
