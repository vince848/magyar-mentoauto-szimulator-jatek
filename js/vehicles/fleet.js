// A forgalmi járművek példányosított kirajzolása: típusonként három részletesség, közös anyag, forgó kerekek.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { localInstances, toOrigin } from '../world/origin.js';
import { wheelGeometry } from './cars.js';
import { vehicleTypes } from './cartypes.js';
import { ARNYEK } from './autoarnyek.js';
import { U } from '../world/materials.js';
import { clamp } from '../core/utils.js';

const D = THREE.DynamicDrawUsage;

/** Amit a kocsi körül lát a fényezés: útburkolat alul, házsor vagy fasor a látóhatáron. A kocsi haladtával végigfut a karosszérián. */
const STREET = /* glsl */ `
float cH(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float cN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(cH(i),cH(i+vec2(1.,0.)),f.x),mix(cH(i+vec2(0.,1.)),cH(i+vec2(1.,1.)),f.x),f.y); }
vec3 street(vec3 R, vec3 P, float soft){
  float l=max(length(R.xz),.05); vec2 q=P.xz+R.xz/l*13.; float h=R.y/l*13.+1., n=cN(q*.085), n2=cN(q*.31+7.);
  float H=mix(1.8+4.5*n,6.+10.*n,uCity), w=.4+soft*7.;
  vec3 b=mix(vec3(.26,.30,.22)*(.7+.6*n2),vec3(.50,.46,.41)*(.55+.8*n2),uCity);
  b*=1.-.3*uCity*(1.-min(1.,soft*5.))*smoothstep(.3,.5,fract(h*.31))*smoothstep(.3,.45,abs(fract(dot(q,vec2(.21,.27)))-.5));
  vec3 c=mix(b,vec3(1.),smoothstep(H-w,H+w,h));
  float gd=vOp.y/max(.015,-R.y)*l, sw=.15+soft*6.; // az útra eső tükörsugár: a kocsi saját árnyéka, aszfalt, szegély, járda
  vec3 g=mix(vec3(.07,.072,.08),vec3(.25,.255,.265)*(.8+.4*n2),smoothstep(.15,.9+soft*4.,gd)); g=mix(g,vec3(.5,.49,.46)*(.85+.3*n2),smoothstep(4.6-sw,4.6+sw,gd)*.8);
  return mix(c,g,smoothstep(.035+soft*.65,-.035-soft*.55,R.y));
}
vec3 envAt(vec3 d, float r){
#ifdef USE_ENVMAP
  return textureLod(envMap, envMapRotation*d, roughnessToMip(r)).rgb*envMapIntensity;
#else
  return vec3(.5);
#endif
}
/** Éjszaka az utcai lámpák fénye végigsiklik a kocsin. */
float lampsAt(vec3 R, vec3 P){ if(R.y<.12) return 0.; vec2 c=fract((P.xz+R.xz*(6.4/R.y))/vec2(19.,23.))-.5; return exp(-dot(c,c)*(70.+260.*R.y))*smoothstep(.12,.35,R.y); }
`;
/** Belátni az ablakon: a szempont felől kilőtt sugár az ülésekbe, a vezetőbe, a műszerfalba ütközik, vagy kijut a túloldali ablakon. */
const CABIN_GLSL = /* glsl */ `
float cbB(vec3 o, vec3 i, vec3 c, vec3 h, inout float sh){ vec3 a=(c-o)*i, b=abs(i)*h, n=a-b, f=a+b; float t0=max(max(n.x,n.y),n.z), t1=min(min(f.x,f.y),f.z); if(t0>=t1||t0<.0) return 1e3; sh=t0==n.y?1.:t0==n.z?.72:.5; return t0; }
float cbS(vec3 o, vec3 d, vec3 c, vec3 r){ vec3 p=(o-c)/r, q=d/r; float a=dot(q,q), b=dot(p,q), k=b*b-a*(dot(p,p)-1.); return k<0.?1e3:(-b-sqrt(k))/a; }
/** Arc: q a fej közepéhez mért hely a fej méretével osztva (x oldalra, y fel, z előre). */
vec3 face(vec3 q, vec3 skin, vec3 hair, float id){
  float x=abs(q.x), front=smoothstep(.1,.45,q.z), hl=.42+.1*sin(q.x*5.+id*9.); if(q.y>hl||q.z<-.12+q.y*.35) return hair*(.75+.5*q.y);
  vec3 c=skin*(.78+.3*q.y+.12*q.z); c*=1.-.3*smoothstep(-.45,-.95,q.y);
  c=mix(c,skin*.62,front*smoothstep(.2,.05,abs(q.y-.08))*smoothstep(.14,.06,abs(x-.38)));
  c=mix(c,vec3(.03,.025,.02),front*step(length(vec2(x-.38,(q.y-.06)*1.8)),.1)); c=mix(c,hair*.8,front*step(abs(q.y-.24+.12*(x-.38)),.045)*step(abs(x-.38),.19));
  c*=1.+.18*front*smoothstep(.12,.04,x)*step(-.22,q.y)*step(q.y,.1); c=mix(c,skin*.5,front*step(length(vec2(q.x,(q.y+.24)*2.4)),.12)); c=mix(c,skin*vec3(.72,.42,.4),front*step(length(vec2(q.x*.55,(q.y+.45)*2.2)),.13));
  if(id>.6) c=mix(c,hair,front*.45*smoothstep(-.3,-.5,q.y)*step(length(vec2(q.x*.6,(q.y+.46)*2.)),1.)*step(.14,length(vec2(q.x*.55,(q.y+.45)*2.2)))); return c;
}
vec4 cabin(vec3 o, vec3 d, vec4 A, vec4 B, float id){
  d=normalize(d); vec3 i=1./(d+vec3(1e-4)); vec3 lo=vec3(-A.w,A.y-.8,B.x), hi=vec3(A.w,A.z,B.y), tf=max((lo-o)*i,(hi-o)*i); float T=max(0.,min(min(tf.x,tf.y),tf.z)), sh=1., t; vec3 E=o+d*T; vec4 c;
  if(T==tf.y) c=vec4(E.y>A.y?vec3(.36,.35,.33):vec3(.02),0.);
  else { float op=smoothstep(A.y-.02,A.y+.02,E.y)*smoothstep(A.z-.05,A.z-.09,E.y); if(T==tf.x) op*=smoothstep(B.z-.02,B.z+.02,E.z); else if(E.z<A.x) op*=1.-step(.5,B.w); c=vec4(vec3(.035),op); }
  if(B.w>1.5){ // autóbusz: elöl a vezető, mögötte ülések és utasok a két oldalon
    t=cbS(o,d,vec3(.62,1.86,A.x+.1),vec3(.1,.13,.11)); if(t>0.&&t<T) return vec4((o+d*t).y>1.92?vec3(.05,.035,.025):vec3(.5,.34,.26),0.);
    t=cbS(o,d,vec3(.62,1.45,A.x+.08),vec3(.24,.34,.15)); if(t>0.&&t<T) return vec4(.07,.12,.24,0.);
    if(abs(d.x)<.45*abs(d.z)){ t=(A.x-.55-o.z)*i.z; if(t>0.&&t<T&&(o+d*t).y<2.3) return vec4(vec3(.03),0.); return c; }
    for(int k=0;k<2;k++){ float x=(k==0?1.:-1.)*sign(o.x+1e-3)*.72; t=(x-o.x)*i.x; if(t<0.||t>T) continue; vec3 p=o+d*t; if(p.z>B.y-1.6) continue; float ce=floor(p.z/.82), f=fract(p.z/.82), r=cH(vec2(ce,floor(x*4.+.5)+floor(id*97.+.5)*7.)); vec2 e=vec2((f-.42)*.82,p.y-1.92);
      if(r>.45&&dot(e,e)<.0145) return vec4(e.y>.03?vec3(.05,.035,.025):vec3(.5,.34,.26),0.);
      if(r>.45&&abs(e.x)<.2-.1*smoothstep(-.35,-.1,e.y)&&e.y<-.1&&e.y>-.9) return vec4(mix(vec3(.05,.07,.12),vec3(.4,.12,.1),fract(r*9.)),0.);
      if(f>.02&&f<.2&&p.y<1.72) return vec4(.05,.1,.2,0.); if(abs(f-.02)<.02&&fract(ce*.5)<.25) return vec4(.75,.55,.05,0.); }
    return c; }
  float b=T, x=A.w*.44, top=A.z-.03;
  vec3 seat=mix(vec3(.05,.05,.055),vec3(.2,.17,.14),step(.8,fract(id*5.7)));
  for(int k=0;k<2;k++){ float s=k==0?x:-x;
    t=cbB(o,i,vec3(s,top-.7,A.x),vec3(.235,.44,.075),sh); if(t<b){ b=t; c=vec4(seat*sh,0.); }
    t=cbB(o,i,vec3(s,top-.17,A.x-.03),vec3(.125,.075,.045),sh); if(t<b){ b=t; c=vec4(seat*sh,0.); }
    if(id>=0.&&(k==0||fract(id*7.3)>.62)){ float u=k==0?id:id+.37; vec3 wear=mix(mix(vec3(.05,.07,.13),vec3(.20,.21,.22),step(.5,fract(u*3.1))),vec3(.24,.05,.05),step(.8,fract(u*11.3)));
      t=cbS(o,d,vec3(s,top-.62,A.x+.16),vec3(.225,.36,.13)); if(t>0.&&t<b){ b=t; c=vec4(wear*(.55+.6*(o.y+d.y*t-top+.8)),0.); }
      t=cbS(o,d,vec3(s,top-.2,A.x+.17),vec3(.088,.125,.105)); if(t>0.&&t<b){ b=t; vec3 p=o+d*t; c=vec4(face((p-vec3(s,top-.2,A.x+.17))/vec3(.088,.125,.105),vec3(.52,.35,.27),mix(vec3(.035,.025,.02),vec3(.22,.14,.07),fract(u*5.)),fract(u*13.)),0.); } } }
  if(B.x<A.x-.75){ t=cbB(o,i,vec3(0.,top-.72,A.x-.92),vec3(A.w-.12,.42,.09),sh); if(t<b){ b=t; c=vec4(seat*sh,0.); } for(int k=0;k<2;k++){ t=cbB(o,i,vec3(k==0?x:-x,top-.24,A.x-.95),vec3(.12,.065,.04),sh); if(t<b){ b=t; c=vec4(seat*sh,0.); } } }
  t=cbB(o,i,vec3(0.,A.y-.3,B.y-.1),vec3(A.w,.31,.36),sh); if(t<b){ b=t; c=vec4(vec3(.045)*sh,0.); }
  t=(A.x+.5-o.z)*i.z; if(t>0.&&t<b){ vec2 p=(o+d*t).xy-vec2(x,A.y-.02); float r=length(p); if(r<.185&&r>.155||r<.05) c=vec4(vec3(.018),0.); }
  return c;
}
`;
/** Belátni a mentő fülkéjébe: két bajtárs narancs egyenruhában, ülések, műszerfal, kormány. Mellette a kosz mintája. */
const MCAB_GLSL = /* glsl */ `
float dh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float dn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(dh(i), dh(i + vec3(1,0,0)), f.x), mix(dh(i + vec3(0,1,0)), dh(i + vec3(1,1,0)), f.x), f.y), mix(mix(dh(i + vec3(0,0,1)), dh(i + vec3(1,0,1)), f.x), mix(dh(i + vec3(0,1,1)), dh(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec4 mcab(vec3 o, vec3 d){
  d=normalize(d); vec3 i=1./(d+vec3(1e-4)), lo=vec3(-.97,.6,-.2), hi=vec3(.97,2.36,2.32), tf=max((lo-o)*i,(hi-o)*i); float T=max(0.,min(min(tf.x,tf.y),tf.z)), sh=1., t; vec3 E=o+d*T; vec4 c;
  if(T==tf.y) c=vec4(E.y>1.5?vec3(.40,.40,.38):vec3(.02),0.);
  else if(T==tf.x) c=vec4(vec3(.05,.052,.055),smoothstep(1.42,1.46,E.y)*smoothstep(2.15,2.11,E.y)*smoothstep(.66,.70,E.z)*step(E.y,3.72-E.z*1.22)*step(.02,abs(E.z-1.2)));
  else if(E.z<.5) c=vec4(E.y>1.62&&E.y<2.1&&abs(E.x)<.3?vec3(.02):vec3(.20,.205,.21),0.);
  else c=vec4(vec3(.05),smoothstep(1.4,1.46,E.y));
  float b=T;
  for(int k=0;k<2;k++){ float s=k==0?.43:-.5;
    t=cbB(o,i,vec3(s,1.22,.48),vec3(.25,.42,.075),sh); if(t<b){ b=t; c=vec4(vec3(.028)*sh,0.); }
    t=cbB(o,i,vec3(s,1.74,.44),vec3(.13,.09,.045),sh); if(t<b){ b=t; c=vec4(vec3(.028)*sh,0.); }
    vec3 q=vec3(s,1.36,.68); t=cbS(o,d,q,vec3(.245,.37,.155)); if(t>0.&&t<b){ b=t; vec3 p=o+d*t; float y=p.y-1.36; vec3 w=mix(vec3(.62,.07,.02),vec3(.58,.60,.60),step(abs(y+.02),.03)); if(abs(p.x-s)<.03) w=vec3(.05,.06,.12); c=vec4(w*(.62+.5*clamp(y*2.+.5,0.,1.)),0.); }
    for(int a=0;a<2;a++){ t=cbS(o,d,vec3(s+(a==0?.21:-.21),1.29,.90),vec3(.065,.09,.28)); if(t>0.&&t<b){ b=t; vec3 p=o+d*t; c=vec4(p.z>1.09?vec3(.50,.33,.25):p.z>.96&&p.z<1.0?vec3(.58):vec3(.58,.065,.02),0.); } }
    t=cbS(o,d,vec3(s,1.81,.71),vec3(.088,.128,.108)); if(t>0.&&t<b){ b=t; vec3 p=o+d*t; c=vec4(face((p-vec3(s,1.81,.71))/vec3(.088,.128,.108),vec3(.74,.45,.32),k==0?vec3(.03,.022,.018):vec3(.20,.12,.05),k==0?.8:.3),0.); } }
  t=cbB(o,i,vec3(0.,1.0,1.98),vec3(.95,.33,.38),sh); if(t<b){ b=t; c=vec4(vec3(.05)*sh,0.); }
  t=cbB(o,i,vec3(-.24,1.45,1.52),vec3(.2,.125,.02),sh); if(t<b){ b=t; c=vec4(d.z>0.?vec3(.10,.22,.34):vec3(.02),0.); }
  t=(1.33-o.z)*i.z; if(t>0.&&t<b){ vec2 p=(o+d*t).xy-vec2(.43,1.18); float r=length(p); if(r<.2&&r>.168||r<.055) c=vec4(vec3(.018),0.); }
  return c;
}
`;
/** Egyetlen anyag minden járműhöz: a csúcsadat mondja meg, mi fényezés, üveg, gumi vagy lámpa. */
/** liv: a mentőautó matricázott változata: { map, mat, st: Vector4 lámpák, blue: Vector3 villogók, dirt } */
export function carMaterial(liv = null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.uNight; s.uniforms.uSnow = U.uSnow; s.uniforms.uWet = U.uWet; s.uniforms.uTime = U.uTime; s.uniforms.uCity = U.uCity; if (liv) for (const k in liv) s.uniforms[k] = liv[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aM;
#ifdef LIVERY
uniform vec4 uStA; varying vec2 vLv;
#define iCol vec4(1.,1.,1.,.3)
#define iSt uStA
#else
attribute vec4 iCol, iSt;
#endif
varying vec4 vM, vSt; varying vec4 vCol; varying vec3 vUpN, vOp, vOd, vWp;
#ifdef CABIN
attribute vec4 iCa, iCb; varying vec4 vCa, vCb; attribute float aAo; varying float vAo;
#endif`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
if (aM.w > 8.5 && aM.w < 9.5) objectNormal = normalize(mix(objectNormal, vec3(1., 0., 0.), iCol.w * .85));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vM = aM; vCol = iCol; vSt = iSt; vUpN = objectNormal; vOp = position;
#ifdef LIVERY
vLv = uv; vWp = (modelMatrix * vec4(position, 1.)).xyz; vOd = position - transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz);
#else
{ vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.); vWp = wp.xyz; vOd = position - transpose(mat3(instanceMatrix)) * (cameraPosition - modelMatrix[3].xyz - instanceMatrix[3].xyz); }
#endif
#ifdef CABIN
vCa = iCa; vCb = iCb; vAo = aAo;
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight, uSnow, uWet, uTime, uCity; varying vec4 vM, vSt; varying vec4 vCol; varying vec3 vUpN, vOp, vOd, vWp; vec4 gM; float gGl, gOpen = 0., gLow = 1.;
#ifdef CABIN
varying vec4 vCa, vCb; varying float vAo;
#endif
#ifdef LIVERY
varying vec2 vLv; uniform sampler2D uLiv, uLm; uniform vec3 uBlue; uniform float uDirt; float gDirt = 0., gFol = 0., gCab = 0.;
#endif`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + STREET + CABIN_GLSL + (liv ? MCAB_GLSL : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
gM = vM; float cL = floor(vM.w + .5);
#ifdef LIVERY
float cB = cL > 19.5 ? cL - 19. : 0.; if (cB > .5) cL = 0.;
{ vec3 lt = texture2D(uLiv, vLv).rgb, lk = texture2D(uLm, vLv).rgb; vec2 wa = vec2(abs(vOp.z - .025) - 1.905, max(0., vOp.y - .4));
  if (vM.x > .5) { if (abs(vOp.x) > .5 && dot(wa, wa) < .2209) discard; float gl = lk.g + lk.b, pt = max(0., 1. - lk.r - gl); diffuseColor.rgb = lt; gM = vec4(pt, gl > .5 ? .05 : mix(.2, .7, lk.r), .08 * gl, 0.); gFol = pt; gCab = step(.5, lk.g); }
}
#endif
float cMet = step(.95, vCol.a), cId = clamp((vCol.a - cMet) * 1.1, 0., 1.), cDist = length(vOd);
diffuseColor.rgb *= mix(vec3(1.), vCol.rgb, gM.x); gGl = step(gM.y, .06);
if (cL > 8.5) { float r = length(vOp.yz); vec3 av = mix(vCol.rgb * .62, vec3(.035), smoothstep(.12, .62, r) * .62); diffuseColor.rgb = mix(diffuseColor.rgb, r > .665 ? vCol.rgb : av, vCol.a * .9); cMet = 0.; }
#ifdef LIVERY
else {
  gLow = mix(.6, 1., smoothstep(.12, .55, vOp.y));
  { vec3 p = vOp; float n = dn(p * 3.1) * .55 + dn(p * 9.) * .3 + dn(p * 26.) * .15, st = dn(vec3(p.z * 14., p.y * 1.3, 3.)), low = 1. - smoothstep(.45, 1.9, p.y), wh = max(1. - smoothstep(.1, 1.1, length(p.yz - vec2(.5, 1.05))), 1. - smoothstep(.1, 1.1, length(p.yz - vec2(.5, -2.75)))), back = smoothstep(-2.7, -3., p.z);
    gDirt = clamp(uDirt * (.42 + low * .85 + wh * .5 + back * .6) * (.45 + n * 1.1) + (st - .62) * uDirt * .6, 0., .94) * smoothstep(.03, .25, uDirt) * (1. - gGl * .55); }
  if (gCab > .5) { vec4 k = mcab(vOp, vOd); gOpen = k.a; diffuseColor.rgb = k.rgb * .5 * (1. - k.a); }
  else if (gGl > .5 && vM.x > .5) diffuseColor.rgb *= .8;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.155, .118, .078) * (.75 + dn(vOp * 9.) * .6), gDirt);
}
#endif
#ifdef CABIN
else {
  float dirt = (.16 + .5 * cId * cId) * smoothstep(.75, .22, vOp.y) * cN(vOp.zy * vec2(2.3, 5.) + cId * 30.) * (1. - gGl); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .17, .145), dirt * gM.x);
  gLow = vAo * vAo * .35 + vAo * .65;
  if (gM.x > .5 && cL < .5) { // metálfényezés: szemből világosabb, súrlódó szögből sötétebb és telítettebb; közelről látszanak a pikkelyek
    float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))); vec3 bc = diffuseColor.rgb; float bl = dot(bc, vec3(.3,.6,.1));
    if (cMet > .5) diffuseColor.rgb = mix(bc * bc / max(.05, bl) * .55, mix(vec3(bl), bc, .92) * 1.3 + .012, pow(nv, 1.4)); else diffuseColor.rgb = mix(bc * .72, bc, nv); if (cMet > .5 && cDist < 9.) diffuseColor.rgb *= 1. + (cH(floor(vOp.xy * 700.) + floor(vOp.z * 700.)) - .5) * .5 * smoothstep(9., 2., cDist);
  }
  if (gGl > .5 && cL < .5) { vec4 k = cDist < 90. ? cabin(vOp, vOd, vCa, vCb, vSt.x < -.5 ? -1. - cId : cId) : vec4(vec3(.03), .12); gOpen = k.a; diffuseColor.rgb = k.rgb * .2 * (1. - k.a); }
}
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,.95), uSnow * smoothstep(.55, .95, vUpN.y) * .8 * (1. - gGl) * step(cL, 8.5));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cL > 8.5 ? mix(gM.y, .5, vCol.a) : mix(gM.y, mix(.52, .36, cMet), gM.x * step(gM.y, .25)); roughnessFactor = mix(roughnessFactor, roughnessFactor * .75, uWet);\n#ifdef LIVERY\nroughnessFactor = mix(roughnessFactor, .96, gDirt);\n#endif')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = cL > 8.5 ? gM.z : mix(gM.z, cMet * .55, gM.x * step(gM.y, .25));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef LIVERY
totalEmissiveRadiance += diffuseColor.rgb * gFol * (1. - gDirt) * uNight * .075; // fényvisszaverő fólia
if (cB > .5) { vec2 lp = fract(vec2(vOp.x + vOp.z, vOp.y * 1.2) * 22.) - .5; float on = cB < 1.5 ? uBlue.x : uBlue.y; totalEmissiveRadiance += vec3(.05, .2, 1.) * (on * (1.5 + 9. * smoothstep(.45, .1, length(lp))) + uBlue.z) + vec3(.55, .75, 1.) * on * 5. * smoothstep(.22, .05, length(lp)); }
#endif
#ifdef CABIN
if (gGl > .5 && cL < .5 && vCb.w > 1.5) totalEmissiveRadiance += (diffuseColor.rgb * 1.9 + vec3(.05, .043, .031)) * uNight;
#endif
{ float L = cL; vec3 c = diffuseColor.rgb; totalEmissiveRadiance += c * gLow * vec3(1., .8, .56) * uNight * mix(.05, .2, uCity) * (.45 + .55 * vUpN.y);
if (gOpen > .01) { vec3 dv = normalize(vWp - cameraPosition); totalEmissiveRadiance += envAt(dv, .25) * street(dv, vWp, .12) * gOpen * vec3(.50, .56, .55); }
if (L > .5 && L < 8.5) {
  if (L < 1.5) totalEmissiveRadiance += vec3(1., .95, .84) * max(0., vSt.x) * 2.6;
  else if (L < 2.5) totalEmissiveRadiance += vec3(1., .02, .012) * (max(0., vSt.x) * .42 + vSt.y * 1.35);
  else if (L < 3.5) totalEmissiveRadiance += vec3(1., .02, .012) * vSt.y * 1.5;
  else if (L < 4.5) totalEmissiveRadiance += vec3(1., .42, .03) * vSt.z * 2.4;
  else if (L < 5.5) totalEmissiveRadiance += vec3(1., .42, .03) * vSt.w * 2.4;
  else if (L < 6.5) totalEmissiveRadiance += c * 1.5;
  else if (L < 7.5) totalEmissiveRadiance += (c + .12) * vec3(1., .86, .62) * uNight * 1.5;
  else totalEmissiveRadiance += vec3(.95, .98, 1.) * (vSt.x < -.5 ? 0. : 1.25); // -1: üres, parkoló autó
} }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
vec3 cR = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix); float cFar = smoothstep(25., 140., cDist);
radiance *= street(cR, vWp, material.roughness * .8 + cFar * .5);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ reflectedLight.directDiffuse *= mix(.55, 1., gLow); reflectedLight.indirectDiffuse *= gLow; reflectedLight.indirectSpecular *= gLow; float pn = gM.x * step(gM.y, .25) * step(cL, .5);
#ifdef LIVERY
  pn *= 1. - gDirt;
#endif
 
  if (pn > .5) { float nv = saturate(dot(geometryNormal, geometryViewDir)), fr = .13 + .87 * pow(1. - nv, 4.5); vec3 co = envAt(cR, .06) * street(cR, vWp, .02 + cDist * .002 + cFar * .4) * mix(.35, 1., gLow); { float lm = dot(co, vec3(.3, .6, .1)); co *= 1. + 1.3 * (1. - uNight) * smoothstep(.2, .7, lm); } co += uNight * mix(vec3(.02, .025, .04), vec3(.34, .25, .15) * (.4 + 1.2 * cN(vWp.xz * .11 + cR.xz * 2.)), uCity) * smoothstep(-.4, .1, cR.y) * smoothstep(.75, .2, cR.y) + vec3(1., .78, .5) * lampsAt(cR, vWp) * uNight * uCity * 6.;
#if NUM_DIR_LIGHTS > 0
    vec3 hv = normalize(directionalLights[0].direction + geometryViewDir); co += directLight.color * pow(saturate(dot(geometryNormal, hv)), mix(1400., 260., cFar)) * 5.;
#endif
    fr *= 1. - .35 * smoothstep(.5, .2, vOp.y); reflectedLight.directDiffuse *= 1. - fr; reflectedLight.indirectDiffuse *= 1. - fr; reflectedLight.directSpecular *= 1. - fr; reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * (1. - fr) + co * fr * (1. - uSnow * .7 * smoothstep(.55, .95, vUpN.y)); }
}`);
  };
  if (liv) m.defines = { ...m.defines, LIVERY: 1 };
  m.customProgramCacheKey = () => (liv ? 'mento2' : 'jarmu6'); return m;
}

/** Puha, sötét folt a kocsi alatt: ettől áll rajta az úton, és nem lebeg fölötte. */
export function shadowTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), I = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = Math.abs((x + 0.5) / 32 - 1), v = Math.abs((y + 0.5) / 64 - 1), du = Math.max(0, u - 0.5) / 0.5, dv = Math.max(0, v - 0.74) / 0.26, d = Math.min(1, Math.hypot(du, dv)), k = 1 - d; I.data[(y * 64 + x) * 4 + 3] = 255 * k * k * (3 - 2 * k); }
  g.putImageData(I, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
/** Küllők szöge: ennél gyorsabban forogva a szem (és a képernyő) már csak elmosódott tárcsát lát. */
const SECTOR = { alloy: 1.2566, multi: 0.6283, cover: 0.6981, acel: 0.5236, truck: 0.6283 };
export const wheelBlur = (rate, rim) => clamp((Math.abs(rate) / 60 / SECTOR[rim] - 0.1) / 0.3, 0, 1);
/** Egy képkocka alatt látható elfordulás: sosem fordul többet, mint amennyit a szem még előre forgásnak lát. */
export const wheelTurn = (d, rim) => clamp(d, -0.4 * SECTOR[rim], 0.4 * SECTOR[rim]);

const indexed = (g) => (g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]));

const NEAR = 40, MID = 125;
export class Fleet {
  constructor(scene, max) {
    this.types = vehicleTypes(); this.mat = carMaterial(); this.wmat = this.mat; this.mat.defines = { ...this.mat.defines, CABIN: 1 }; this.im = {}; this.max = max; this.n = {};
    const wm = carMaterial(); wm.customProgramCacheKey = () => 'kerek3'; this.wmat = wm;
    const mk = (g, n, sh, mat = this.mat, t = null) => {
      const m = localInstances(new THREE.InstancedMesh(g, mat, n)); m.instanceMatrix.setUsage(D); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = sh;
      m.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(D); m.st = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(D); g.setAttribute('iCol', m.col); g.setAttribute('iSt', m.st); m.cap = n; scene.add(m);
      if (t) for (const [nm, v] of [['iCa', t.cab], ['iCb', t.cab2]]) { const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set(v, i * 4); g.setAttribute(nm, new THREE.InstancedBufferAttribute(a, 4)); }
      return m;
    };
    const arny = this.arny = (k, l, g) => { const n = g.attributes.position.count, s = ARNYEK[k] ? atob(ARNYEK[k][l]) : '', a = new Uint8Array(n).fill(255); if (s.length === n) for (let i = 0; i < n; i++) a[i] = s.charCodeAt(i); g.setAttribute('aAo', new THREE.BufferAttribute(a, 1, true)); return g; };
    for (const k in this.types) { const t = this.types[k], n = t.big ? 26 : k === 'super' ? 20 : 120; this.im[k] = [0, 1, 2].map((lod) => mk(arny(k, lod, t.make(lod)), lod === 0 ? Math.min(n, 46) : n, lod < 2, this.mat, t)); }
    this._mk = mk; this.wheels = {}; for (const k of ['alloy', 'multi', 'cover', 'truck']) this.wheels[k] = [mk(wheelGeometry(k), 320, true, wm), mk(wheelGeometry(k, true), 1000, true, wm)];
    // árnyékfoltok a kocsik alatt
    const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
    this.ao = localInstances(new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: shadowTexture(), color: 0x000000, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), max + 260)); this.ao.instanceMatrix.setUsage(D); this.ao.count = 0; this.ao.frustumCulled = false; this.ao.renderOrder = 1; this.ao.cap = max + 260; scene.add(this.ao);
    this.all = [...Object.values(this.im).flat(), ...Object.values(this.wheels).flat()];
    this._m = new THREE.Matrix4(); this._b = new THREE.Matrix4(); this._w = new THREE.Matrix4(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color(); this._cols = new Map();
  }
  /** Új járműtípus saját anyaggal (például rendőrautó). t: mint a cartypes.js típusai; plus(lod): rászerelt alkatrészek (fényhíd); from: melyik típus előre számolt árnyékait használja; n: hány darab lehet egyszerre. */
  extend(k, t, mat, from, plus, n = 8) { this.types[k] = t; this.im[k] = [0, 1, 2].map((l) => this._mk(mergeGeometries([this.arny(from, l, t.make(l)), this.arny('', l, plus(l))].map(indexed)), n, l < 2, mat, t)); this.all.push(...this.im[k]); }
  _rgb(hex) { let c = this._cols.get(hex); if (!c) this._cols.set(hex, (c = new THREE.Color(hex))); return c; }
  begin() { for (const m of this.all) { m.count = 0; toOrigin(m); } this.ao.count = 0; toOrigin(this.ao); }
  /**
   * k: típus; st: [fényszóró, fék, bal index, jobb index]; d: távolság a kamerától.
   * c: {x, y, z, hd, pitch} az út síkjában álló póz; dive, roll, heave: a kasztni mozgása a rugókon; spin: a kerekek elfordulása, blur: elmosódás, steer; look: fényezés (metál + egyedi szám), rimc: felni színe.
   */
  add(k, c, color, st, d) {
    const t = this.types[k]; let lod = c.lodv ?? 1; // két küszöb, hogy a határon ne ugráljon
    if (lod === 0) { if (d > NEAR + 6) lod = 1; } else if (lod === 1) { if (d < NEAR) lod = 0; else if (d > MID + 15) lod = 2; } else if (d < MID) lod = 1; if (d < NEAR) lod = 0; if (d > MID + 60) lod = 2; c.lodv = lod;
    let m = this.im[k][lod]; if (m.count >= m.cap) { if (lod === 0) m = this.im[k][(lod = 1)]; if (m.count >= m.cap) return; } const i = m.count++;
    // az út síkja: ezen állnak a kerekek és az árnyék; a kasztni ehhez képest billen
    this._e.set(-c.pitch, c.hd, 0); this._b.compose(this._p.set(c.x, c.y, c.z), this._q.setFromEuler(this._e), this._s);
    this._e.set(c.dive || 0, 0, c.roll || 0); this._m.compose(this._p.set(0, c.heave || 0, 0), this._q.setFromEuler(this._e), this._s).premultiply(this._b); m.setMatrixAt(i, this._m);
    const q = this._rgb(color), a = m.col.array, b = m.st.array, o = i * 4; a[o] = q.r; a[o + 1] = q.g; a[o + 2] = q.b; a[o + 3] = c.look || 0; b[o] = st[0]; b[o + 1] = st[1]; b[o + 2] = st[2]; b[o + 3] = st[3];
    const e = this._b.elements;
    if (d < 150 && this.ao.count < this.ao.cap) { const w = this._w.elements, sx = t.w * 1.34, sz = t.l * 1.13; for (let j = 0; j < 3; j++) { w[j] = e[j] * sx; w[4 + j] = e[4 + j]; w[8 + j] = e[8 + j] * sz; w[12 + j] = e[12 + j] + e[4 + j] * (0.012 + d * 0.0006); } w[3] = w[7] = w[11] = 0; w[15] = 1; this.ao.setMatrixAt(this.ao.count++, this._w); }
    if (lod > 1) return; const W = this.wheels[t.rim][lod], R = W.instanceMatrix.array, C = W.col.array, ox = W.position.x, oz = W.position.z, rc = this._rgb(c.rimc || 0xb9bec2), r0 = t.wheels[0][2], blur = c.blur || 0;
    for (const [x, z, r, w, str] of t.wheels) {
      const f = str ? c.steer || 0 : 0, cf = Math.cos(f), sf = Math.sin(f), an = (c.spin || 0) * (r0 / r), ca = Math.cos(an) * r, sa = Math.sin(an) * r;
      for (let s = 1; s > -2; s -= 2) { // jobb oldalon a kerék 180 fokkal elfordítva: a külső síkja mindig kifelé néz
        if (W.count >= W.cap) return; const n = W.count++, p = n * 16, h = n * 4, y = r - 0.012, px = s * x;
        for (let j = 0; j < 3; j++) { const X = e[j], Y = e[4 + j], Z = e[8 + j], L = cf * X - sf * Z, F = cf * Z + sf * X; R[p + j] = s * L * w; R[p + 4 + j] = ca * Y + sa * F; R[p + 8 + j] = s * (ca * F - sa * Y); R[p + 12 + j] = e[12 + j] + X * px + Y * y + Z * z; }
        R[p + 3] = R[p + 7] = R[p + 11] = 0; R[p + 15] = 1; R[p + 12] -= ox; R[p + 14] -= oz; C[h] = rc.r; C[h + 1] = rc.g; C[h + 2] = rc.b; C[h + 3] = blur;
      }
    }
  }
  end() { for (const m of this.all) { m.visible = m.count > 0; if (m.visible) { m.instanceMatrix.needsUpdate = true; m.col.needsUpdate = true; m.st.needsUpdate = true; } } this.ao.visible = this.ao.count > 0; if (this.ao.visible) this.ao.instanceMatrix.needsUpdate = true; }
}
