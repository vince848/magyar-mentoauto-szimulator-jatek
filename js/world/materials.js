// Közös anyagok és globális shader-uniformok (idő, hó, nedvesség, éjszaka).
import * as THREE from 'three';
import { TILE } from '../config.js';
import { L, buildGrain, buildRelief, buildLayers, epulet, noiseTexture, normalFrom, glowTexture } from './textures.js';

export const U = {
  uTime: { value: 0 }, uFade: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 }, uCity: { value: 1 },
  uLayers: { value: null }, uNoise: { value: null }, uFA: { value: new THREE.Vector2() }, uFB: { value: new THREE.Vector2() },
};
const COMMON = /* glsl */ `
uniform float uTime, uSnow, uWet, uNight, uFade, uCity;
uniform sampler2D uNoise;
varying vec3 vWPos; varying vec3 vWN;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
`;
const VERT_PARS = 'varying vec3 vWPos; varying vec3 vWN;\n';
const VERT_MAIN = /* glsl */ `
#ifdef USE_INSTANCING
  vWPos = (modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
#else
  vWPos = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);
#endif
`;

export function patch(mat, key, { vPars = '', vBegin = '', vMain = '', fPars = '', color = '', rough = '', emissive = '', normal = '', ambient = '' }) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + vPars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vBegin).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_MAIN + vMain);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON + fPars)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emissive)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + ambient);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

export const M = {};
/** A gyepkép átlagos színe (tools/blender/csomag.py írja ki). */
export const GYEP = [0.0842, 0.1143, 0.0312];

// Közvetlen (utófeldolgozás nélküli) rajzolásnál a köd a színleképzés előtt keveredik a képhez: így pontosan olyan színű, mint az ég alja.
{
  const C = THREE.ShaderChunk, fog = C.fog_fragment;
  C.fog_fragment = '#ifndef TONE_MAPPING\n' + fog + '\n#endif\n';
  C.tonemapping_fragment = '#if defined( TONE_MAPPING ) && defined( USE_FOG )\n' + fog.replace('fogColor, fogFactor', 'sRGBTransferEOTF( vec4( fogColor, 1. ) ).rgb, fogFactor') + '\n#endif\n' + C.tonemapping_fragment;
}

/** Domború felületek és ablakmélység ki- vagy bekapcsolása (Alacsony minőségnél ki). */
export function setDetail(on) { const d = M.static.defines; if (!!d.RELIEF === on) return; if (on) d.RELIEF = 1; else delete d.RELIEF; M.static.needsUpdate = true; }

export function initMaterials() {
  U.uLayers.value = buildLayers(); U.uRelief = { value: buildRelief() }; U.uGrain = { value: buildGrain() }; const EP = epulet(); if (EP.c) { U.uEpulet = { value: EP.c }; U.uEpuletN = { value: EP.n }; }
  const noise = noiseTexture(256, 3);
  U.uNoise.value = noise;
  M.noise = noise;
  M.glow = glowTexture();

  // ── minden statikus építmény (út, járda, ház, tető) ──
  M.static = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 }), 'static', {
    vPars: 'attribute vec4 aData; varying vec4 vD; flat varying float vSeed;\n', vMain: 'vD = aData; vSeed = aData.w;\n',
    fPars: 'uniform mediump sampler2DArray uLayers; varying vec4 vD; flat varying float vSeed; vec2 gUv; float gWin, gLay, gGround, gPud, gNear, gCurt; vec3 gAl; uniform mediump sampler2DArray uRelief, uGrain; vec4 gGr; float gBl = -1.; vec2 gBu, gBx, gBy; vec3 gRoom = vec3(0.);\n#ifdef EPULET\nuniform mediump sampler2DArray uEpulet, uEpuletN;\n#endif\n',
    color: /* glsl */ `
      gLay = floor(vD.z+.5);
      bool shop = (gLay>18.5 && gLay<20.5) || (gLay>41.5 && gLay<47.5), facd = (gLay>11.5 && gLay<18.5) || (gLay>20.5 && gLay<21.5); gUv = vD.xy*(facd ? 2. : 1.);
      vec3 gAl0 = normalize(vec3(-vWN.z,0.,vWN.x)+vec3(1e-5,0.,0.));
      vec4 tx = texture(uLayers, vec3(gUv, gLay)); float ck = -1.; vec2 cf = vec2(0.);
      #ifdef EPULET
      gBx = dFdx(vD.xy); gBy = dFdy(vD.xy);
      if (gLay>26.5 && gLay<27.5) { vec2 q = vD.xy*4., c = clamp(floor(q),0.,3.); cf = q-c; ck = (3.-c.y)*4.+c.x; float m = mod(ck,4.); gBl = floor(ck*.25); gBu = (vec2(mod(m,2.),1.-floor(m*.5))+clamp(cf,.004,.996))*.5; gBx *= 2.; gBy *= 2.; }
      else if (abs(gLay-23.)<.1) { gBl = fract(vD.z)>.1 ? 4. : 5.; gBu = vD.xy; } else if (abs(gLay-24.)<.1) { gBl = 6.; gBu = vD.xy; } else if (abs(gLay-33.)<.1) { gBl = 7.; gBu = vD.xy; }
      float sW = vSeed, cav = 0.; vec2 wsz = vec2(1.3,1.5);
      if (facd && (gLay<16.5 || gLay>17.5)) { // bérházak: a modellezett ablak a fal síkja mögött, valódi kávával
        vec2 q = vD.xy*4., ci = floor(q), w = q-ci; vec4 R = vec4(0.), K = vec4(0.); float hz = h21(vec2(floor(vSeed*9.),3.7));
        if (gLay==LECLA) { R = vec4(39.,17.,89.,99.); K = vec4(12.,1.,0.,0.); } else if (gLay==LECLB) { R = vec4(44.,17.,92.,113.); K = vec4(12.,1.,24.,0.); }
        else if (gLay==LBRICK) { R = vec4(31.,23.,97.,103.); K = vec4(hz<.4?11.:0.,1.,0.,0.); } else if (gLay==LMODERN) { R = vec4(8.,34.,120.,100.); K = hz<.45 ? vec4(3.,1.,0.,0.) : vec4(0.,2.,0.,0.); }
        else if (gLay==LPANEL) { if (mod(ci.x,2.)<.5) { R = vec4(23.,35.,105.,97.); K = vec4(0.,1.,0.,0.); } else { R = vec4(38.,8.,102.,104.); K = vec4(2.,1.,0.,57.); } }
        else if (gLay==LHOSP) { R = vec4(14.,28.,114.,102.); K = vec4(0.,2.,0.,0.); } else if (gLay==LHOUSE && mod(ci.x,2.)<.5) { R = vec4(32.,32.,96.,98.); K = vec4(0.,1.,0.,0.); }
        vec2 u = w*128., m0 = u; bool in0 = R.z>0. && u.x>R.x && u.x<R.z && u.y>max(R.y,K.w) && u.y<R.w; vec2 ac = vec2(.5*(R.x+R.z),R.w-K.z); if (K.z>0. && u.y>ac.y && distance(u,ac)>K.z) in0 = false;
        if (in0) {
          vec3 V = normalize(vWPos-cameraPosition); vec2 dd = vec2(-dot(V,gAl0),V.y)/max(-dot(V,vWN),.12); u += dd*(.15/3.3*128.);
          bool in1 = u.x>R.x && u.x<R.z && u.y>R.y && u.y<R.w; if (K.z>0. && u.y>ac.y && distance(u,ac)>K.z) in1 = false;
          if (in1) { cf = (u-R.xy)/(R.zw-R.xy); float n = floor(cf.x*K.y); cf.x = fract(cf.x*K.y); ck = K.x; sW = vSeed+h21(ci*1.37+n*.31)*7.; wsz = (R.zw-R.xy)*vec2(1./K.y,1.)*(3.3/128.); float m = mod(ck,4.); gBl = floor(ck*.25); gBu = (vec2(mod(m,2.),1.-floor(m*.5))+clamp(cf,.004,.996))*.5; vec2 gs = 256./(R.zw-R.xy)*vec2(K.y,1.); gBx *= gs; gBy *= gs; vec2 ed = min(m0-R.xy,R.zw-m0); cav = .45*(1.-smoothstep(0.,9.,R.w-u.y))+.18*(1.-smoothstep(0.,5.,min(u.x-R.x,R.z-u.x))); }
          else { tx = vec4(gLay==LPANEL||gLay==LMODERN ? vec3(.5) : vec3(.62,.6,.56), 1.); if (u.y>R.w-1.) tx.rgb *= .45; else tx.rgb *= .72; }
        }
      }
      if (gBl>-.5) { tx = textureGrad(uEpulet, vec3(gBu,gBl), gBx, gBy); tx.rgb *= 1.-cav; if (facd) diffuseColor.rgb = vec3(1.); else if (gBl>3.5 && gBl<5.5) { tx.rgb = mix(vec3(dot(tx.rgb,vec3(.3,.6,.1))), tx.rgb, .74)*1.12; diffuseColor.rgb = mix(vec3(1.), diffuseColor.rgb, .62); } }
      #endif
      if (shop) diffuseColor.rgb = mix(vec3(1.), diffuseColor.rgb, tx.a); diffuseColor.rgb *= tx.rgb;
      bool win = gLay>26.5 && gLay<27.5; float fac = max(step(11.5,gLay)*step(gLay,22.5), win || shop ? 1. : 0.);
      gWin = fac*(1.-tx.a);
      float road = step(gLay,7.5)+step(37.5,gLay)*step(gLay,41.5), shiny = step(33.5,gLay)*step(gLay,34.5)+step(35.5,gLay)*step(gLay,36.5); // napelem, medence
      gGround = step(gLay,11.5)*step(.6,vWN.y);
      float n1 = texture2D(uNoise, vWPos.xz*.031).r, n2 = texture2D(uNoise, vWPos.xz*.21).r;
      // közelről látszik az aszfalt, a kő és a vakolat szemcséje
      float gd = length(vWPos-cameraPosition), flatN = step(.6,abs(vWN.y)); gNear = 1.-smoothstep(9.,55.,gd);
      gAl = normalize(vec3(-vWN.z,0.,vWN.x)+vec3(1e-5,0.,0.));
      vec2 dq = mix(vec2(dot(vWPos.xz,gAl.xz),vWPos.y)*.42, vWPos.xz*.62, flatN);
      gGr = texture(uGrain, vec3(dq, 1.-flatN));
      diffuseColor.rgb *= 1.+(gGr.b*2.-1.)*mix(.35,.75,flatN)*gNear*(1.-gWin);
      // eső- és koromcsíkok, kifakult foltok a falakon
      float wall = (1.-flatN)*(1.-gWin);
      float st1 = texture2D(uNoise, vec2(dot(vWPos.xz,gAl.xz)*.055, vWPos.y*.0045)).r, st2 = texture2D(uNoise, vec2(dot(vWPos.xz,gAl.xz)*.013, vWPos.y*.017)).r;
      diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.74,.72,.69), vec3(1.05), smoothstep(.3,.62,st1*.55+st2*.45)), wall*.8);
      gCurt = 0.;
      #ifdef RELIEF
      if (gWin>.3 && ck<-.5) {
        // minden ablak más: függöny, reluxa vagy sötét szoba
        bool shp = shop; vec2 wc = vD.xy*vec2(shp?2.:4.,shp?1.:4.), wi = floor(wc), wf = wc-wi; float w1 = h21(wi+vSeed*17.3), w2 = h21(wi*2.3+vSeed*5.1), nf = 1.-smoothstep(25.,90.,gd);
        if (gLay>16.5 && gLay<17.5) diffuseColor.rgb *= mix(.75,1.05,w1);
        else if (!shp && gLay<26.5) {
          float edge = abs(wf.x-.52), side = smoothstep(.02,.05, edge-mix(.02,.17,w2)), fold = 1.+.22*nf*sin(wf.x*170.+w1*9.);
          if (w1<.46) { gCurt = side*.85; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.62,.6,.55),vec3(.5,.42,.33),step(.7,w2))*fold*.62, gCurt); }
          else if (w1<.64) { gCurt = step(mix(.2,.75,w2),wf.y)*.9; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.6,.6,.57)*(1.+.25*nf*sin(wf.y*260.))*.6, gCurt); }
          else diffuseColor.rgb *= .55;
        }
      }
      #endif
      #if defined(RELIEF) && defined(EPULET)
      // ablakok: mögöttük valódi mélységű szoba, függöny vagy leengedett redőny
      if (gWin>.02 || (ck>-.5 && ck<4.5) || ck==11.) if (ck<4.5 ? ck>-.5 : (ck==11. || ck==12. || ck==14.)) {
        vec3 V = normalize(vWPos-cameraPosition), d = vec3(-dot(V,gAl), V.y, max(-dot(V,vWN),.06)); vec2 sz = facd ? wsz : ck==3. || ck==14. ? vec2(2.5,2.2) : ck==2. || ck==12. ? vec2(1.4,2.2) : vec2(1.3,1.5);
        float w1 = h21(vec2(sW*17.3,sW*3.7+1.)), w2 = h21(vec2(sW*5.1+2.,sW*11.9)), w3 = h21(vec2(sW*7.7,sW*2.3+5.)), nf = 1.-smoothstep(12.,55.,gd);
        vec3 o = vec3((cf-.5)*sz+vec2((w3-.5)*1.4,1.55), .1), e = vec3(d.x>0. ? 2.1 : -2.1, d.y>0. ? 2.85 : 0., 4.4), t = (e-o)/(d+vec3(d.x>0.?1e-4:-1e-4,d.y>0.?1e-4:-1e-4,0.)); float tm = min(t.x,min(t.y,t.z)); vec3 h = o+d*tm;
        vec3 wc = mix(vec3(.72,.66,.55), w2<.5 ? vec3(.62,.68,.62) : vec3(.75,.6,.5), w3*.7);
        if (tm==t.y) wc = d.y>0. ? vec3(.85) : vec3(.3,.2,.12); else if (tm==t.z) { vec2 b = h.xy-vec2(w1*2.-1.,0.); if (abs(b.x)<.45+w2*.5 && b.y<1.1+w3) wc = mix(vec3(.2,.12,.07),vec3(.4,.38,.36),w2); else if (abs(b.x+1.)<.4 && abs(b.y-1.6)<.3) wc *= .55; } else wc *= .85;
        gRoom = wc*mix(1.,.45,h.z/4.4); vec3 c = gRoom*mix(.2,.05,clamp(h.z/3.,0.,1.));
        vec2 cp = cf+d.xy/d.z*.12/sz; float fold = 1.+.2*nf*sin(cp.x*sz.x*46.+w1*9.)+.1*nf*sin(cp.x*sz.x*19.+w2*5.), side = smoothstep(0.,.02, abs(cp.x-.5)-mix(.16,.36,w2)); vec3 cc = w3<.6 ? vec3(.7,.68,.62) : w3<.8 ? vec3(.55,.42,.28) : vec3(.42,.5,.52);
        float cu = w1<.34 ? side*.95 : w1<.62 ? .72 : w1<.72 ? step(mix(.35,.8,w2),cp.y) : 0.; if (cu>0.) { c = mix(c, cc*fold*.34, cu); gRoom = mix(gRoom, cc*fold*.8, cu); gCurt = cu*.8; }
        diffuseColor.rgb = mix(diffuseColor.rgb, c*(1.-cav), gWin);
        if (w1>.84 && ck!=3. && ck!=14.) { float r = 1.-(w2<.35 ? .97 : w2<.7 ? .55 : .25); if (cf.y>r && cf.x>.035 && cf.x<.965) { float s = fract(cf.y*sz.y/.042), l = smoothstep(0.,.18,s)*(1.-.35*smoothstep(.6,1.,s)); diffuseColor.rgb = (w3<.6 ? vec3(.72,.7,.64) : vec3(.36,.24,.15))*mix(.86,.45+.62*l,nf)*(1.-.35*smoothstep(.93,1.,cf.y)); gWin = 0.; } else if (cf.y>r-.03) diffuseColor.rgb *= .6; }
      }
      #endif
      diffuseColor.rgb *= mix(1., .86+.28*n1, gGround);
      gPud = uWet*gGround*smoothstep(.5,.62,n1+(n2-.5)*.18);
      diffuseColor.rgb *= mix(1., .58, uWet*gGround);
      float up = smoothstep(.35,.75,vWN.y);
      float cover = road>.5 ? smoothstep(.42,.6,n1*.55+n2*.45)*.72+.12 : abs(gLay-50.)<.5 ? .22 : .94;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,.95), uSnow*up*cover);`,
    normal: /* glsl */ `
      #ifdef RELIEF
      {
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 t0 = dFdx(vD.xy), t1 = dFdy(vD.xy); vec3 N = normal, a1 = cross(q1,N), a0 = cross(N,q0), T = a1*t0.x+a0*t1.x, B = a1*t0.y+a0*t1.y; float dt = max(dot(T,T),dot(B,B)), sc = dt>0. ? inversesqrt(dt) : 0.;
        vec3 rl = texture(uRelief, vec3(gUv, gLay)).xyz;
        #ifdef EPULET
        if (gBl>-.5) rl = textureGrad(uEpuletN, vec3(gBu,gBl), gBx, gBy).xyz;
        #endif
        float far = 1.-smoothstep(60.,220.,length(vViewPosition)); vec2 rn = (rl.xy*2.-1.)*far*(1.-gWin);
        vec3 wT = gGround>.5 || abs(vWN.y)>.6 ? vec3(1.,0.,0.) : gAl, wB = abs(vWN.y)>.6 ? vec3(0.,0.,1.) : vec3(0.,1.,0.); vec2 gn = (gGr.xy*2.-1.)*gNear*(1.-gWin)*(1.-uSnow*gGround);
        N += (T*rn.x+B*rn.y)*sc*1.1+((viewMatrix*vec4(wT*gn.x+wB*gn.y,0.)).xyz)*.85;
        vec2 pane = vec2(h21(floor(vD.xy*4.)+vSeed), h21(floor(vD.xy*4.)*1.9+vSeed))-.5; N += (viewMatrix*vec4(gAl*pane.x+vec3(0.,1.,0.)*pane.y,0.)).xyz*.045*gWin; // egy ablak sem áll tökéletesen egy síkban
        normal = normalize(N);
      }
      #endif`,
    ambient: '#ifdef RELIEF\n { vec3 wr = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix); float az = atan(wr.z,wr.x)*5.; radiance *= mix(1., mix(.3,1.,smoothstep(0.,.05, wr.y-.12-.3*h21(vec2(floor(az),3.)))), gWin); }\n #endif\n iblIrradiance = mix(vec3(dot(iblIrradiance,vec3(.2126,.7152,.0722))), iblIrradiance, .4);', // az árnyékos oldal ne legyen élénkkék
    rough: /* glsl */ `
      roughnessFactor = mix(clamp(roughnessFactor*mix(1.,.72+.5*gGr.a,gNear),.5,1.), .07, max(gWin, shiny));
      roughnessFactor = mix(roughnessFactor, mix(.42,.06,gPud), uWet*gGround*(1.-uSnow));`,
    emissive: /* glsl */ `
      // a közvilágítás szórt, meleg fénye éjjel: az úton erősebb, a falakon felfelé elhal
      totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.8,.56)*uNight*mix(.12,1.,uCity)*mix(.09, .34, gGround)*(1.-gWin);
      if (gWin>.3 && uNight>.01) {
        vec2 cell = floor(vD.xy*vec2(shop?2.:4., shop?1.:4.));
        float h = h21(cell+vSeed*37.7), h2 = h21(cell*1.7+vSeed*11.3);
        float on = step(shop?.35:.66, h);
        vec3 c = mix(vec3(1.,.72,.38), vec3(.85,.93,1.), step(.8,h2));
        totalEmissiveRadiance += c*on*gWin*uNight*(shop?.05+tx.rgb*.85:gRoom.r>0. ? .06+gRoom*1.15 : gLay>26.5 ? .12+tx.rgb*1.5 : vec3(.3+.6*h2));
      }
      if (vSeed>90.) totalEmissiveRadiance += diffuseColor.rgb*(vSeed<100. ? vec3(vSeed-90.) : (vSeed<101. ? vec3(1.,.85,.6) : vec3(1.))*(vSeed-100.)*uNight); // 90+: mindig világít, 100+: éjjel`,
  });

  if (EP.c) Object.assign((M.static.defines ||= {}), { EPULET: 1, LECLA: `${L.ECL_A}.`, LECLB: `${L.ECL_B}.`, LBRICK: `${L.BRICK}.`, LMODERN: `${L.MODERN}.`, LPANEL: `${L.PANEL}.`, LHOSP: `${L.HOSPITAL}.`, LHOUSE: `${L.HOUSE}.` });

  // ── terep ──
  const TER = {
    vPars: 'attribute vec3 aMask; varying vec3 vM; varying vec2 vT;\n', vMain: `vM = aMask; vT = position.xz/${TILE}.+.5;\n`,
    fPars: 'varying vec3 vM; varying vec2 vT; uniform sampler2D uGrass, uGrassN, uDirt, uCover; float gLawn = 0.; uniform mediump sampler2DArray uLayers;\n',
    color: /* glsl */ `
      float n1 = texture2D(uNoise, vWPos.xz*.017).r, n2 = texture2D(uNoise, vWPos.xz*.16).r, n3 = texture2D(uNoise, vWPos.xz*.9).r;
      float dist = length(vWPos-cameraPosition), nr = 1.-smoothstep(18.,120.,dist);
      // a gyep képe az átlagához viszonyítva; két, egymáshoz képest elforgatott réteg, hogy ne látsszon az ismétlődés
      float gm = smoothstep(.35,.65,n2); vec2 gq = mat2(.8,.6,-.6,.8)*vWPos.xz*.29+.37; vec3 g1 = mix(texture2D(uGrass, vWPos.xz*.333).rgb, texture2D(uGrass, gq).rgb, gm); g1 = pow(g1, vec3(2.2))/vec3(${GYEP.map((v) => v.toFixed(4))}); vec3 g2 = vec3(.8+.4*texture2D(uNoise, vWPos.zx*.071+.37).r), d1 = texture2D(uDirt, vWPos.xz*.3).rgb*2.;
      vec3 col = diffuseColor.rgb*(.62+.4*n1+.36*n2)*mix(1.,.8+.4*n3,.5)*mix(vec3(1.),g1,nr*.9)*mix(vec3(1.),g2,.55);
      col = mix(col, col*vec3(1.35,1.12,.8), smoothstep(.52,.72,n1*.6+n2*.4)*.55); // kiszáradt foltok
      // szántóföldek: elforgatott parcellák eltérő terménnyel
      vec2 fp = mat2(.94,.34,-.34,.94)*vWPos.xz;
      float rowi = floor(fp.y/92.); vec2 id = vec2(floor((fp.x+rowi*57.)/ (118.+40.*h21(vec2(rowi,3.)))), rowi);
      float h = h21(id), a = h21(id+7.)*6.28;
      vec3 crop = h<.24 ? vec3(.62,.52,.2) : h<.42 ? vec3(.3,.42,.12) : h<.56 ? vec3(.68,.62,.08) : h<.72 ? vec3(.36,.25,.15) : h<.86 ? vec3(.42,.5,.18) : vec3(.55,.47,.26);
      float rows = .86+.14*sin(dot(vWPos.xz, vec2(cos(a),sin(a)))*3.1);
      rows = mix(rows,.9,smoothstep(60.,220.,dist));
      gLawn = nr*(1.-vM.x)*(1.-vM.y);
      col = mix(col, crop*rows*(.42+.3*n2)*mix(vec3(1.),d1,nr*.8), vM.x);
      col = mix(vec3(dot(col,vec3(.3,.6,.1))), col, .8)*vec3(1.16,.98,.86);
      float slope = 1.-vWN.y;
      col = mix(col, vec3(.2,.18,.15)*(.7+.6*n2)*d1, smoothstep(.36,.6,slope));
      col = mix(col, vec3(.24,.215,.155)*(.8+.4*n2)*mix(vec3(1.),d1,nr*.6), vM.y);
      // kövezett belvárosi tér: kockakő és nagyobb lapok foltokban, helyenként fű nélküli murva
      float pv = smoothstep(.42,.6,vM.z+(n2-.5)*.22);
      if (pv>.003) { vec3 p1 = texture(uLayers, vec3(vWPos.xz*.25, 32.)).rgb, p2 = texture(uLayers, vec3(vWPos.xz*.25, 11.)).rgb; vec2 pg = abs(fract(vWPos.xz/9.)-.5); float band = step(.455, max(pg.x,pg.y)); vec3 pc = mix(p1*vec3(.66,.645,.615), p2*vec3(.92,.89,.85), band)*(.84+.18*n1+.16*n2); col = mix(col, pc, pv); gLawn *= 1.-pv; }
      // felmért burkolatok: r aszfalt, g murva, b gyep, a lapkő; együtt: gumi (ra), homok (ga), sportburkolat (rb), virágágyás (gb), víz (rgb)
      vec4 cv = texture2D(uCover, vT); if (cv.r+cv.g+cv.b+cv.a>.02) {
        float w = clamp(dist*.0035,.06,.5); vec4 c = clamp((cv-.5)/(2.*w)+.5, 0., 1.), k = smoothstep(.56,.72,cv); float lum = dot(diffuseColor.rgb,vec3(.3,.6,.1));
        vec3 lawn = vec3(.108,.158,.045)*(.72+.34*n1+.34*n2)*mix(vec3(1.),g1,nr*.8)*mix(vec3(1.),g2,.5); lawn = mix(lawn, lawn*vec3(1.4,1.1,.75), smoothstep(.55,.75,n1*.5+n2*.5)*.5);
        vec3 grav = vec3(.29,.25,.19)*(.72+.3*n2+.18*n1)*mix(vec3(1.),d1,nr*.75), asph = vec3(.168,.167,.163)*(.8+.2*n1+.2*n2)*mix(1.,.72+.56*n3,nr);
        vec3 pave = texture(uLayers, vec3(vWPos.xz*.5, 32.)).rgb*vec3(.74,.72,.68)*(.82+.2*n1+.16*n2);
        float kb = max(max(smoothstep(.2,.3,cv.r)*(1.-smoothstep(.45,.55,cv.r)), smoothstep(.2,.3,cv.a)*(1.-smoothstep(.45,.55,cv.a))), 0.)*(1.-smoothstep(12.,45.,dist)); // szegélykő
        gLawn *= 1.-max(max(c.r,c.g),max(c.a,k.g*k.b));
        col = mix(col, lawn, c.b); col = mix(col, grav, c.g); col = mix(col, vec3(.27,.26,.24)*(.85+.3*n3), kb*.45); col = mix(col, pave, c.a); col = mix(col, asph, c.r);
        col = mix(col, vec3(.34,.095,.06)*(.86+.24*n2), k.r*k.a); col = mix(col, vec3(.56,.46,.31)*(.86+.26*n2)*mix(vec3(1.),d1,nr*.4), k.g*k.a); col = mix(col, vec3(.05,.17,.13)*(.88+.2*n2), k.r*k.b*(1.-k.g));
        vec2 fc = floor(vWPos.xz*4.); float fh = h21(fc); vec3 flw = mix(vec3(.05,.11,.03), fh<.5 ? vec3(.5,.05,.07) : fh<.72 ? vec3(.6,.42,.05) : vec3(.55,.5,.55), step(.45,h21(fc+3.7))*nr); col = mix(col, flw*(.7+.6*n3), k.g*k.b*(1.-k.r));
        float wt = k.r*k.g*k.b; col = mix(col, mix(vec3(.05,.16,.19), vec3(.3,.42,.5), pow(1.-max(normalize(cameraPosition-vWPos).y,0.),3.))*(.9+.2*n3), wt);
      }
      gLawn *= (1.-uSnow)*(1.-smoothstep(.36,.6,slope));
      col *= mix(1.,.72,uWet);
      col = mix(col, vec3(.86,.9,.95)*(.93+.1*n2), uSnow*(1.-smoothstep(.35,.6,slope))*(.88+.12*n1));
      diffuseColor.rgb = col;`,
    normal: 'if (gLawn>.02) { vec3 gn = mix(texture2D(uGrassN, vWPos.xz*.333).xyz, texture2D(uGrassN, gq).xyz, gm)*2.-1.; normal = normalize(normal+(viewMatrix*vec4(gn.x,0.,gn.y,0.)).xyz*.55*gLawn); }',
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.82,.6)*uNight*mix(.05,.3,uCity)*.42;',
  }, blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  /** Terepanyag a csempe burkolattérképével; a program közös, csak a térkép más. */
  M.terrainOf = (cover) => { const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'terrain', TER), f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.uniforms.uCover = { value: cover }; }; return m; };
  M.terrain = M.terrainOf(blank);

  // ── víz ──
  const wn = normalFrom(noise, 5);
  M.water = patch(new THREE.MeshStandardMaterial({ color: 0x2f5560, roughness: 0.16, metalness: 0.1 }), 'water', {
    fPars: 'uniform sampler2D uWN;\n',
    normal: /* glsl */ `
      vec2 q = vWPos.xz;
      vec3 a = texture2D(uWN, q*.021+vec2(uTime*.008,uTime*.012)).xyz*2.-1., b = texture2D(uWN, q*.063-vec2(uTime*.015,-uTime*.011)).xyz*2.-1.;
      float fd = 1.-smoothstep(150.,900.,length(vWPos-cameraPosition))*.8;
      vec3 wn = normalize(vec3((a.xy+b.xy)*.32*fd, 1.));
      normal = normalize((viewMatrix*vec4(wn.x, wn.z, wn.y, 0.)).xyz);`,
    // éjjel a part fényei függőleges, hullámzó csíkokban tükröződnek; a csillogás a nézett irányhoz tartozik, mert a lámpák messze vannak
    emissive: /* glsl */ `
      if (uNight>.01) { vec3 vd = normalize(vWPos-cameraPosition), rf = reflect(vd, normalize(vec3(wn.x*.35, 1., wn.y*.35))); float az = atan(rf.x,rf.z)*38.+wn.x*1.6, id = floor(az), h1 = fract(sin(id*12.9898)*43758.5453), h2 = fract(sin(id*78.233)*12543.123);
        float lamp = smoothstep(.35,1.,h1)*exp(-pow((fract(az)-.5)*5.5,2.))*smoothstep(mix(.08,.34,h2),0.,rf.y)*(.65+.7*wn.y*step(0.,wn.y));
        totalEmissiveRadiance += uNight*(vec3(.006,.01,.018)+mix(vec3(1.,.66,.32),vec3(.8,.88,1.),step(.72,h2))*lamp*.34*uCity*(1.-.5*uSnow)); }`,
  });
  U.uWN = { value: wn };

  // ── növényzet, utcabútor (instanciált, csúcsszínes) ──
  const instSnow = 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,.95), uSnow*smoothstep(.1,.75,vWN.y)*.85); diffuseColor.rgb *= mix(1.,.75,uWet);';
  M.prop = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 }), 'prop', { color: instSnow });

  // ── járművek ──
  M.detail = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2, vertexColors: true });
  // villamos: tükröződő üveg, világító kijelző és lámpák
  M.tram = patch(new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.05, vertexColors: true }), 'villamos', { rough: 'float tG = step(vColor.r*1.45, vColor.b)*(1.-step(.05, vColor.r)); roughnessFactor = mix(roughnessFactor, .06, tG);', emissive: 'totalEmissiveRadiance += max(vColor.rgb-1., 0.)*1.1 + step(1.2, vColor.r)*vColor.rgb*.25 + tG*step(.025, vColor.b)*step(vColor.b, .05)*vec3(.5,.41,.27)*uNight;' });
  M.lampGlow = new THREE.MeshBasicMaterial({ map: M.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  M.pool = new THREE.MeshBasicMaterial({ map: M.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc27a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
