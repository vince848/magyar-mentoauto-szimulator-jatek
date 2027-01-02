// A kész kép utolsó simítása: tempóhoz kötött sugárirányú elmosódás a kép szélén, enyhe élesítés, kontraszt, meleg fények és hűvös árnyékok, sávosodás elleni szemcse.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

export class LookPass extends Pass {
  constructor() {
    super(); this.u = { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2(1, 1) }, uS: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.56) }, uN: { value: 0 }, uK: { value: 1 }, uA: { value: 1.7 } };
    this.fs = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uPx, uC; uniform float uS, uN, uA, uK; varying vec2 v;
float h(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec3 c = texture2D(tDiffuse, v).rgb; float g = h(gl_FragCoord.xy);
  vec2 d = v-uC, e = d*vec2(uA, 1.); float r = length(e), car = length((v-vec2(.5,.36))*vec2(uA*1.15, 1.25)); // a saját kocsi és a menetirány közepe éles marad
  float m = uS*smoothstep(.3, 1.05, r)*smoothstep(.16, .42, car);
  if (m > .004) { vec3 s = c; for (int i = 1; i < 7; i++) s += texture2D(tDiffuse, v-d*m*.07*(float(i)-.5+g*.9)/6.).rgb; c = s/7.; }
  else { vec3 b = (texture2D(tDiffuse, v+vec2(uPx.x,0.)).rgb+texture2D(tDiffuse, v-vec2(uPx.x,0.)).rgb+texture2D(tDiffuse, v+vec2(0.,uPx.y)).rgb+texture2D(tDiffuse, v-vec2(0.,uPx.y)).rgb)*.25; c = clamp(c+clamp((c-b)*.35, -.045, .045), 0., 1.); }
  float l = dot(c, vec3(.299,.587,.114)); c = mix(c, c*c*(3.-2.*c), mix(.3, .12, uN)*uK); c = mix(vec3(dot(c, vec3(.299,.587,.114))), c, 1.1);
  c *= mix(mix(vec3(.965,.99,1.045), vec3(1.035,1.008,.955), smoothstep(.15,.8,l)), vec3(1.), uN*.6);
  c = mix(c, pow(c, vec3(.84)), (1.-uK)*uN); // a sötét fülkében több részlet látszik
  c *= 1.-.17*uK*smoothstep(.45, 1.15, length((v-.5)*vec2(uA*.62, 1.1)));
  gl_FragColor = vec4(c+(g-.5)/255., 1.);
}` }));
  }
  setSize(w, h) { this.u.uPx.value.set(1 / w, 1 / h); this.u.uA.value = w / h; }
  render(r, write, read) { this.u.tDiffuse.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.fs.render(r); }
  dispose() { this.fs.material.dispose(); this.fs.dispose(); }
}
