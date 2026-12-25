// Sarkok, kocsialjak, párkányok puha árnyéka a mélységkép alapján (Magas minőségnél).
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
    this.mix = mat('uniform sampler2D tDiffuse, tA; varying vec2 v; void main(){ vec4 c = texture2D(tDiffuse, v); float ao = texture2D(tA, v).r, l = dot(min(c.rgb,vec3(4.)), vec3(.3,.6,.1)); gl_FragColor = vec4(c.rgb*mix(ao, 1., smoothstep(.25, 1.6, l)*.6), c.a); }', { tDiffuse: { value: null }, tA: { value: this.b.texture } });
    this.fs = new FullScreenQuad(this.calc);
  }
  setSize(w, h) { const W = Math.max(1, Math.round(w / 2)), H = Math.max(1, Math.round(h / 2)); this.a.setSize(W, H); this.b.setSize(W, H); this.S.uPx.value.set(1 / W, 1 / H); }
  _draw(r, m, t) { this.fs.material = m; r.setRenderTarget(t); this.fs.render(r); }
  render(r, write, read) {
    const c = this.camera, t = Math.tan((c.fov * Math.PI) / 360) / c.zoom; this.S.tD.value = read.depthTexture; this.S.uNF.value.set(c.near, c.far); this.S.uTan.value.set(t * c.aspect, t);
    this._draw(r, this.calc, this.a); this._draw(r, this.blur, this.b); this.mix.uniforms.tDiffuse.value = read.texture; this._draw(r, this.mix, this.renderToScreen ? null : write);
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.calc.dispose(); this.blur.dispose(); this.mix.dispose(); this.fs.dispose(); }
}
