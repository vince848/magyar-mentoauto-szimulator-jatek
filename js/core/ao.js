// Sarkok, kocsialjak, párkányok puha árnyéka és a nedves úton tükröződő házak, autók, fények a mélységkép alapján (Magas minőségnél).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = 'uniform highp sampler2D tD; uniform vec2 uNF, uPx, uTan; varying vec2 v; float lin(vec2 p){ float d = texture2D(tD, p).x; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); } vec3 pos(vec2 p){ float z = lin(p); return vec3((p*2.-1.)*uTan*z, -z); }\n';
const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

export class AoPass extends Pass {
  constructor(camera) {
    super(); this.camera = camera; const o = { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    const S = (this.S = { tD: { value: null }, uNF: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() } });
    this.calc = mat(HEAD + /* glsl */ `
      void main(){
        vec3 P = pos(v); float z = -P.z; if (z > 170.) { gl_FragColor = vec4(1., 1., 0., 1.); return; }
        vec3 l = pos(v-vec2(uPx.x,0.)), r = pos(v+vec2(uPx.x,0.)), d = pos(v-vec2(0.,uPx.y)), u = pos(v+vec2(0.,uPx.y));
        vec3 dx = abs(l.z-P.z)<abs(r.z-P.z) ? P-l : r-P, dy = abs(d.z-P.z)<abs(u.z-P.z) ? P-d : u-P, N = normalize(cross(dx,dy));
        float R = min(1.25, z*.3), rp = clamp(R/(uTan.y*z)*.5, uPx.y*3., .11); vec2 as = vec2(uTan.y/uTan.x, 1.);
        vec2 g = mod(gl_FragCoord.xy, 4.); float rot = mod(g.x*5.+g.y*9.+g.x*g.y*3., 16.)/16., oc = 0.;
        for (int i = 0; i < 12; i++) { float t = (float(i)+.35+rot*.6)/12., a = float(i)*2.39996+rot*6.2832; vec2 q = v+vec2(cos(a),sin(a))*as*rp*t; vec3 D = pos(q)-P; float L = length(D)+1e-4; oc += max(0., dot(N,D)/L-.09-z*.0012)*(1.-smoothstep(R*.55,R*1.5,L)); }
        float ao = 1.-clamp(oc/12.*2.7, 0., .82); ao = mix(ao, 1., smoothstep(80., 165., z)); gl_FragColor = vec4(ao, clamp(z/170.,0.,1.), 0., 1.);
      }`, S);
    this.blur = mat('uniform sampler2D tA; uniform vec2 uPx; varying vec2 v; void main(){ vec2 c = texture2D(tA, v).rg; float s = 0., w = 0.; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 q = texture2D(tA, v+(vec2(float(x),float(y))-1.5)*uPx).rg; float k = 1.-smoothstep(.01, .03+c.y*.12, abs(q.y-c.y)); s += q.x*k; w += k; } gl_FragColor = vec4(w > .01 ? s/w : c.x, c.y, 0., 1.); }', { tA: { value: this.a.texture }, uPx: S.uPx });
    this.W = { uWet: { value: 0 }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uCam: { value: new THREE.Matrix4() }, uNoise: { value: null }, uFull: { value: new THREE.Vector2() } };
    this.mix = mat(HEAD + /* glsl */ `uniform sampler2D tDiffuse, tA, uNoise; uniform float uWet; uniform vec3 uUp; uniform mat4 uCam; uniform vec2 uFull;
      vec3 wet(vec3 c){
        vec3 P = pos(v); float z = -P.z; if (z < 3. || z > 95.) return c; vec2 e = uFull*(1.+2./z); vec3 l = pos(v-vec2(e.x,0.)), r = pos(v+vec2(e.x,0.)), d = pos(v-vec2(0.,e.y)), u = pos(v+vec2(0.,e.y));
        vec3 dx = abs(l.z-P.z)<abs(r.z-P.z) ? P-l : r-P, dy = abs(d.z-P.z)<abs(u.z-P.z) ? P-d : u-P, N = normalize(cross(dx,dy)); float g = smoothstep(.93-z*.002, .985-z*.002, dot(N,uUp)); if (g < .01) return c;
        vec2 W = (uCam*vec4(P,1.)).xz; float n1 = texture2D(uNoise, W*.031).r, n2 = texture2D(uNoise, W*.21).r, pud = smoothstep(.46,.62,n1+(n2-.5)*.18);
        vec3 V = P/length(P), M = normalize(uUp+(1.-pud)*.035*vec3(n2-.5, 0., texture2D(uNoise, W*.37).r-.5)), R = reflect(V, M); float t = .35, t0 = 0., hit = 0., F = pow(1.-clamp(-dot(V,uUp),0.,1.), 4.); vec2 q = v;
        for (int i = 0; i < 15; i++) { vec3 Q = P+R*t; if (Q.z > -.5) break; q = Q.xy/(-Q.z)/uTan*.5+.5; if (q.x < 0. || q.x > 1. || q.y > 1. || q.y < 0.) break; float b = -Q.z-lin(q); if (b > .03 && b < .6+t*.5) { hit = 1.; break; } t0 = t; t *= 1.38; }
        if (hit < .5) return c;
        for (int i = 0; i < 4; i++) { float m = (t0+t)*.5; vec3 Q = P+R*m; q = Q.xy/(-Q.z)/uTan*.5+.5; if (-Q.z > lin(q)) t = m; else t0 = m; }
        float bl = (1.-pud)*(.004+.012*min(t,8.)/8.), ed = smoothstep(0.,.08,q.x)*smoothstep(0.,.08,1.-q.x)*smoothstep(0.,.1,1.-q.y);
        vec3 s = min(texture2D(tDiffuse, q).rgb, vec3(5.))*.4+(min(texture2D(tDiffuse, q+vec2(0.,bl)).rgb, vec3(5.))+min(texture2D(tDiffuse, q-vec2(0.,bl)).rgb, vec3(5.)))*.3;
        return mix(c, s, uWet*g*ed*mix(.14+.5*F, .24+.6*F, pud)*(1.-smoothstep(55.,95.,z)));
      }
      void main(){ vec4 c = texture2D(tDiffuse, v); if (uWet > .03) c.rgb = wet(c.rgb); float ao = texture2D(tA, v).r, l = dot(min(c.rgb,vec3(4.)), vec3(.3,.6,.1)); gl_FragColor = vec4(c.rgb*mix(ao, 1., smoothstep(.25, 1.6, l)*.6), c.a); }`, { ...S, ...this.W, tDiffuse: { value: null }, tA: { value: this.b.texture } });
    this.fs = new FullScreenQuad(this.calc);
  }
  setSize(w, h) { const W = Math.max(1, Math.round(w / 2)), H = Math.max(1, Math.round(h / 2)); this.a.setSize(W, H); this.b.setSize(W, H); this.S.uPx.value.set(1 / W, 1 / H); this.W.uFull.value.set(1 / w, 1 / h); }
  _draw(r, m, t) { this.fs.material = m; r.setRenderTarget(t); this.fs.render(r); }
  render(r, write, read) {
    const c = this.camera, t = Math.tan((c.fov * Math.PI) / 360) / c.zoom; this.S.tD.value = read.depthTexture; this.S.uNF.value.set(c.near, c.far); this.S.uTan.value.set(t * c.aspect, t);
    { const e = c.matrixWorldInverse.elements; this.W.uUp.value.set(e[4], e[5], e[6]); this.W.uCam.value.copy(c.matrixWorld); }
    this._draw(r, this.calc, this.a); this._draw(r, this.blur, this.b); this.mix.uniforms.tDiffuse.value = read.texture; this._draw(r, this.mix, this.renderToScreen ? null : write);
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.calc.dispose(); this.blur.dispose(); this.mix.dispose(); this.fs.dispose(); }
}
