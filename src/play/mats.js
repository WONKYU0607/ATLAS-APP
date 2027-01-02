import * as T from 'three'
import { DEF, LITE } from './gfx.js'
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js'
import { LightProbeGenerator } from 'three/examples/jsm/lights/LightProbeGenerator.js'
export const HAZE = 0xb9c7d2
export const SUN = new T.Vector3(-.431, .745, .517).normalize() // 하늘 사진 속 해와 같은 높이
// 안개도 하늘 끝과 같은 빛의 세기로 섞고, 색 변환은 마지막에 함께 거친다
export const hazeC = () => new T.Color(HAZE).multiplyScalar(1.05)
const hz = (h) => { const c = new T.Color(h); const o = {}; c.getRGB(o, T.SRGBColorSpace); return `vec3(${o.r.toFixed(3)},${o.g.toFixed(3)},${o.b.toFixed(3)})` }
const lz = (h) => { const c = new T.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})` }
export const NOISE = `float hh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
uniform sampler2D nT;
float ns(vec2 p){return textureLod(nT,p/64.,0.).r;}
float bx(vec2 f,vec2 a,vec2 b,vec2 w){vec2 l=smoothstep(a-w,a+w,f),r=1.-smoothstep(b-w,b+w,f);return l.x*l.y*r.x*r.y;}`
T.ShaderChunk.fog_fragment = T.ShaderChunk.fog_fragment.replace('fogColor', `${lz(HAZE)}*1.05`)
const world = (s, extraV = '', extraB = '') => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;varying vec3 vWN;' + extraV).replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xyz;vWN=normal;' + extraB) }
// 멀리 있는 것(산·높은 탑)은 옅은 안개만
// 얼룩 무늬는 셰이더에서 매번 계산하지 않고 미리 만든 그림에서 읽는다
const noiseT = (() => { const N = 64, K = 4, S = N * K, g = new Float32Array(N * N), d = new Uint16Array(S * S); let sd = 7; for (let i = 0; i < N * N; i++) g[i] = (sd = sd * 16807 % 2147483647) / 2147483647; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + .5) / K, v = (y + .5) / K, a = Math.floor(u), b = Math.floor(v); let f = u - a, h = v - b; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const q = (i, j) => g[(j % N) * N + i % N]; d[y * S + x] = T.DataUtils.toHalfFloat((q(a, b) * (1 - f) + q(a + 1, b) * f) * (1 - h) + (q(a, b + 1) * (1 - f) + q(a + 1, b + 1) * f) * h) } const t = new T.DataTexture(d, S, S, T.RedFormat, T.HalfFloatType); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return { value: t } })()
// 표면 잔결: 씨앗을 고정한 fBm(뭉게 무늬)과 Worley(알갱이 무늬)를 섞어 거칠기(r), 알갱이(g), 법선(b, a)을 만든다
export const grainT = (() => { const S = 256, h = new Float32Array(S * S), F = new Float32Array(S * S), W = new Float32Array(S * S); let sd = 29; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647
  for (const [n, a] of [[4, .42], [8, .26], [16, .17], [32, .10], [64, .05]]) { const g = Array.from({ length: n * n }, R); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v); let s = u - i, t = v - j; s = s * s * (3 - 2 * s); t = t * t * (3 - 2 * t); const q = (b, c) => g[(j + c) % n * n + (i + b) % n]; F[y * S + x] += a * ((q(0, 0) * (1 - s) + q(1, 0) * s) * (1 - t) + (q(0, 1) * (1 - s) + q(1, 1) * s) * t) } }
  for (const [n, a] of [[11, .6], [27, .4]]) { const p = Array.from({ length: n * n * 2 }, R); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v); let m = 9; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) { const k = ((j + c + n) % n * n + (i + b + n) % n) * 2, dx = i + b + p[k] - u, dy = j + c + p[k + 1] - v; m = Math.min(m, dx * dx + dy * dy) } W[y * S + x] += a * Math.min(1, Math.sqrt(m)) } }
  const d = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) h[i] = F[i] * .55 + W[i] * .45; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, k = i * 4, dx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], dy = h[(y + 1) % S * S + x] - h[(y + S - 1) % S * S + x]; d[k] = F[i] * 255; d[k + 1] = Math.min(255, W[i] * 255); d[k + 2] = Math.max(0, Math.min(255, 127.5 + dx * 900)); d[k + 3] = Math.max(0, Math.min(255, 127.5 + dy * 900)) }
  const t = new T.DataTexture(d, S, S); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return { value: t } })()
// 차·금속처럼 매끈한 재질에 먼지와 미세한 굴곡을 준다 (아래쪽일수록 먼지가 많다)
export const grime = (m, k = 1) => { const old = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (s, r) => { old && old.call(m, s, r); s.uniforms.gT = grainT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vON=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D gT;varying vec3 vO;varying vec3 vON;').replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nvec2 gu=abs(vON.y)>.6?vO.xz:abs(vON.x)>.6?vO.zy:vO.xy;vec4 g1=texture2D(gT,gu*.55),g2=texture2D(gT,gu*3.1);float du=smoothstep(.75,.12,vO.y)*.55+.16;du*=smoothstep(.30,.72,g1.r*.7+g2.g*.45)*${k.toFixed(2)};diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.165,.13),du*.42);roughnessFactor=clamp(roughnessFactor+du*.5+(g2.r-.5)*.10,.04,1.);metalnessFactor*=1.-du;`) }; m.customProgramCacheKey = () => 'grime' + k + (key ? key() : ''); return m }
export const far = (m, k = 5600) => { m.fog = false; const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old && old.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `gl_FragColor.rgb=mix(gl_FragColor.rgb,${lz(HAZE)}*1.05,1.-exp(-(1./gl_FragCoord.w)/${k.toFixed(1)}));`) }; m.customProgramCacheKey = () => 'far' + k + m.type + (m.map ? 1 : 0); return m }

// ── 재질 그림 (여러 장을 한 묶음으로 올려 그리기 횟수를 늘리지 않는다) ──
export const U = { uT: { value: 0 }, uSky: { value: null }, gA: { value: null }, gN: { value: null }, wA: { value: null }, wN: { value: null }, tI: { value: null } }
const stack = async (url, n, srgb, aniso) => { const b = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), N = b.width, c = new OffscreenCanvas(N, N * n), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, N, N * n).data, t = new T.DataArrayTexture(new Uint8Array(d.buffer), N, N, n); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.source.data.data = null }; return t }
let loading = null
export const loadMats = () => loading ||= Promise.all([stack('play/tex/ground_a.webp', 5, 1, LITE ? 4 : 8).then(t => { U.gA.value = t }), stack('play/tex/ground_n.webp', 5, 0, LITE ? 2 : 4).then(t => { U.gN.value = t }), stack('play/tex/wall_a.webp', 6, 1, LITE ? 2 : 4).then(t => { U.wA.value = t }), stack('play/tex/wall_n.webp', 6, 0, LITE ? 1 : 2).then(t => { U.wN.value = t })]).then(() => { U.tI.value ||= shopT() })
// 가게 안쪽 그림 (4칸)
function shopT() { const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const g = c.getContext('2d'); let sd = 3; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647
  for (let n = 0; n < 4; n++) { g.save(); g.translate(n * 512, 0); g.beginPath(); g.rect(0, 0, 512, 512); g.clip(); const q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, ['#8d8069', '#a59a86', '#6a5644', '#7d8285'][n]); q.addColorStop(1, ['#54452f', '#6b604f', '#2f2620', '#4a4d50'][n]); g.fillStyle = q; g.fillRect(0, 0, 512, 512); g.filter = 'blur(2px)'; for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,244,214,.95)'; g.fillRect(36 + i * 124, 16, 70, 9) }
    if (n !== 2) for (let y = 0; y < 4; y++) { g.fillStyle = '#3a3026'; g.fillRect(0, 168 + y * 84, 512, 8); for (let x = 0; x < 40; x++) { if (R() < .12) continue; const h = 22 + R() * 44; g.fillStyle = `hsl(${[22, 205, 95, 352, 46][Math.floor(R() * 5)] + R() * 20},${8 + R() * 20}%,${26 + R() * 36}%)`; g.fillRect(x * 13, 168 + y * 84 - h, 11, h) } } else { for (let i = 0; i < 4; i++) { g.fillStyle = '#4e3a28'; g.fillRect(16 + i * 126, 360, 96, 10); g.fillRect(58 + i * 126, 370, 10, 110); g.fillStyle = '#2b211a'; g.fillRect(8 + i * 126, 390, 26, 90); g.fillRect(94 + i * 126, 390, 26, 90); g.fillStyle = 'rgba(255,214,150,.9)'; g.beginPath(); g.arc(64 + i * 126, 120, 15, 0, 7); g.fill(); g.fillStyle = '#1c1814'; g.fillRect(63 + i * 126, 30, 2, 78) } g.fillStyle = '#c9b996'; g.fillRect(60, 170, 150, 100); g.fillStyle = '#5d4a36'; for (let i = 0; i < 5; i++) g.fillRect(74, 186 + i * 16, 60 + R() * 60, 5) } if (n === 3) { g.fillStyle = '#dfe3e4'; g.fillRect(250, 300, 250, 212) } g.restore() }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; return t }

// ── 건물 외벽: 재질 그림 위에 창을 파 넣는다. 창 깊이·방 안·유리 반사는 모두 셰이더 계산이라 물체 수가 늘지 않는다 ──
const ENV = `vec3 env(vec3 d,vec3 p){vec3 k=textureCube(uSky,d).rgb;if(d.y>.33)return k;float at=atan(d.x,d.z);float n=ns(vec2(at*9.+p.x*.02+p.z*.02,1.))*.20${LITE ? '' : '+ns(vec2(at*31.,4.))*.05'};vec3 c=mix(vec3(.10,.105,.11),vec3(.24,.23,.215),ns(vec2(at*17.,d.y*26.)));return mix(c,k,smoothstep(n+.03,n+.07,d.y));}`
// 반복 무늬 지우기: 자리를 옮긴 두 벌을 얼룩 무늬로 섞는다. 줄눈이 있는 재질은 칸 단위로만 옮겨 줄이 어긋나지 않는다
const UNTILE = `vec2 cell(float l){return l<.5?vec2(.05,.025):l<1.5?vec2(.125,1./13.):l<2.5?vec2(1./3.,.25):l<3.5?vec2(.0037):l<4.5?vec2(.5):vec2(.5,1./3.);}
void utl(vec2 M,vec2 e,out vec2 a,out vec2 b,out float k){float n=ns(M*.16+3.)*7.,i=floor(n);a=floor(vec2(hh(vec2(i,1.3)),hh(vec2(i,4.7)))/e)*e;b=floor(vec2(hh(vec2(i+1.,1.3)),hh(vec2(i+1.,4.7)))/e)*e;k=smoothstep(.3,.7,n-i);}`
export function wallMat() {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  m.onBeforeCompile = (s) => { s.uniforms.nT = noiseT; s.uniforms.gT = grainT; s.uniforms.wA = U.wA; s.uniforms.wN = U.wN; s.uniforms.uSky = U.uSky; s.uniforms.tI = U.tI
    world(s, 'attribute float aS;attribute vec2 aU;varying vec2 vW;flat varying float vS;', 'vW=aU;vS=aS;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
${DEF}varying vec3 vP;varying vec3 vWN;varying vec2 vW;flat varying float vS;uniform mediump sampler2DArray wA;uniform mediump sampler2DArray wN;uniform samplerCube uSky;uniform sampler2D tI;uniform sampler2D gT;\n${NOISE}\n${UNTILE}\n${ENV}`).replace('#include <color_fragment>', `#include <color_fragment>
float kd=floor(vS/100.+.001),sd=floor(mod(vS,100.)+.01),pq=floor(fract(vS+.00001)*16384.+.5),nU=floor(pq/64.),nF=pq-nU*64.;vec3 wn=normalize(vWN);float dist=distance(vP,cameraPosition);bool fl=abs(wn.y)>.5;
vec3 Tn=fl?vec3(1.,0.,0.):normalize(vec3(-wn.z,0.,wn.x)),Bn=fl?vec3(0.,0.,1.):vec3(0.,1.,0.);vec2 M=vec2(dot(vP,Tn),fl?vP.z:vP.y);
vec3 wc=diffuseColor.rgb;bool red=wc.r>wc.b*1.9&&wc.r<.42;float hs=hh(vec2(sd,7.));
float ly=red?1.:kd>5.5&&kd<6.5?3.:kd>2.5&&kd<3.5?5.:hs<.30?0.:hs<.62?2.:hs<.86?3.:4.;if(fl||kd<.5)ly=red&&!fl?1.:3.;float sz=ly<1.5?2.:ly<2.5?3.6:ly<3.5?3.:ly<4.5?3.6:2.4;
vec2 oa,ob,mu0=M/sz,dX=dFdx(mu0),dY=dFdy(mu0);float ok;
#ifdef LITE
oa=ob=vec2(0.);ok=0.;
#else
utl(M,cell(ly),oa,ob,ok);
#endif
vec3 al=textureGrad(wA,vec3(mu0+(ok>.5?ob:oa),ly),dX,dY).rgb;
#ifndef LITE
if(ok>.02&&ok<.98&&dist<160.)al=mix(al,textureGrad(wA,vec3(mu0+(ok>.5?oa:ob),ly),dX,dY).rgb,ok>.5?1.-ok:ok);
#endif
float nk=clamp(1.3-dist/55.,0.,1.);vec3 nm=nk>0.?textureGrad(wN,vec3(mu0+(ok>.5?ob:oa),ly),dX,dY).rgb:vec3(.5,.5,1.);bool NR=dist<${LITE ? '45.' : '110.'};
float gr=ns(vec2(M.x*1.3,M.y*.13))*.55+ns(M*.21+sd)*.45;{float wl=dot(wc,vec3(.3,.6,.1));wc=red?mix(vec3(wl),wc,.52)*1.14:mix(vec3(wl),wc,.86)*1.08;}wc*=al*2.05*(1.12-.42*smoothstep(.35,.85,gr));
if(fl){wc*=.78+.4*ns(M*.35);if(cameraPosition.y<vP.y)wc=vec3(.16,.16,.155);}
vec2 FW=fwidth(vW),MX=vec2(dFdx(M.x),dFdy(M.x)),UX=vec2(dFdx(vW.x),dFdy(vW.x)),MY=vec2(dFdx(M.y),dFdy(M.y)),UY=vec2(dFdx(vW.y),dFdy(vW.y));vec2 gx=dFdx(M),gy=dFdy(M);vec4 gq=NR?textureGrad(gT,M*.83,gx*.83,gy*.83):vec4(.5);float gq2=textureGrad(gT,M*.071,gx*.071,gy*.071).g;wc*=mix(1.,.86+.28*gq.r,nk)*(.90+.16*gq2);vec3 gN=normalize(wn+((nm.x-.5)*Tn+(nm.y-.5)*Bn)*(ly>2.5&&ly<3.5?.7:2.)*nk+((gq.b-.5)*Tn+(gq.a-.5)*Bn)*.30*nk);float gm=0.;vec3 gl=vec3(0.);
// 모서리: 살짝 둥글게 꺾이고 닳아 있다. 지붕 끝에서는 빗물이 흘러내린다
float shd=smoothstep(.15,-.35,dot(wn,SD));if(!fl&&NR){float cw0=clamp(length(MX)/max(length(UX),1e-6),.3,40.),ch0=clamp(length(MY)/max(length(UY),1e-6),.3,40.),s0=dot(MX,UX)<0.?-1.:1.;float px=dist*.0012;
 if(nU>.5){float eu=min(vW.x,nU-vW.x)*cw0,sd0=vW.x<nU*.5?-1.:1.;float bw=.045+px*.6,bv=smoothstep(bw,0.,eu)*clamp(1.6-dist/90.,0.,1.);gN=normalize(gN+Tn*s0*sd0*bv*.95);float wr=smoothstep(.20+.10*gq.r,.0,eu+(gq.g-.45)*.16+(gr-.5)*.10)*clamp(1.6-dist/70.,0.,1.);wc=mix(wc,ly>.5&&ly<1.5?wc*.60+.03:mix(wc*1.25,vec3(.34,.325,.30),.45),wr*.55);wc*=1.-.16*smoothstep(.5,.0,eu)*gr;}
 if(nF>.5){float et=(nF-vW.y)*ch0;gN=normalize(gN+Bn*smoothstep(.06+px*.6,0.,et)*.8);float sk=ns(vec2(M.x*3.1,M.y*.10+sd))*.6+ns(vec2(M.x*9.,M.y*.2))*.4;wc*=1.-.30*smoothstep(.46,.78,sk)*exp(-et/2.6);}
 float lo=kd<.5?smoothstep(1.3,.0,vW.y*ch0):vW.y<1.?smoothstep(1.4,.0,vW.y*ch0)*.8:0.;wc*=1.-.22*lo*(.4+gr);float ms=smoothstep(.50,.72,gq.r*.35+ns(M*.9+sd)*.55+lo*.28)*lo*(.25+.75*shd);wc=mix(wc,vec3(.060,.072,.030)*(.7+.8*gq.g),ms*.62);}
if(kd>.5){vec2 c=floor(vW),f=vW-c,w=max(FW*.75,vec2(.002));float fa=clamp(max(w.x,w.y)*1.7-.25,0.,1.);float r=hh(c+sd*1.7),r2=hh(c.yx*1.3+sd),r3=hh(c*2.7+sd*.3);
 vec2 dM=MX,dU=UX;float cw=clamp(length(dM)/max(length(dU),1e-6),.5,9.),sg=dot(dM,dU)<0.?-1.:1.,ch=clamp(length(MY)/max(length(UY),1e-6),1.,9.);vec2 cs=vec2(cw,ch);
 vec3 vd=normalize(vP-cameraPosition);vec3 vt=vec3(dot(vd,Tn)*sg,vd.y,max(.06,-dot(vd,wn)));
 vec2 a=vec2(.2,.24),b=vec2(.8,.80);float mu=.5,dp=.17,sp=0.,mt=0.;vec3 fc=vec3(.045,.048,.05);
 if(kd<1.5){a=vec2(.16,.24);b=vec2(.84,.80);float q=hh(vec2(sd,2.));fc=q>.62?vec3(.62):q>.45?vec3(.30,.20,.13):fc;}
 else if(kd<2.5){a=vec2(-.3,.28);b=vec2(1.3,.84);mu=1.;dp=.12;mt=.15;}
 else if(kd<3.5){a=vec2(.02,.03);b=vec2(.98,.97);mu=0.;dp=.05;mt=.42;fc=vec3(.16,.17,.18);}
 else if(kd<4.5){a=vec2(.035,.045);b=vec2(.965,.70);mu=.34;dp=.24;sp=1.;}
 else if(kd<5.5){a=vec2(.28,.3);b=vec2(.72,.76);fc=vec3(.58);}
 else if(kd<6.5){a=vec2(.04,.30);b=vec2(.96,.90);mu=.25;dp=.10;fc=vec3(.52,.53,.53);}
 else if(kd<7.5){a=vec2(.24,.06);b=vec2(.76,.94);mu=0.;dp=.14;mt=.2;}
 else{a=vec2(.10,.30);b=vec2(.90,.82);mu=.34;dp=.13;fc=hh(vec2(sd,3.))>.5?vec3(.60):vec3(.06);}
 float pk=smoothstep(95.,45.,dist);vec2 f2=f+vt.xy/vt.z*dp*pk/cs;float m=mix(bx(f,a,b,w),clamp((min(b.x,1.)-max(a.x,0.))*(b.y-a.y),0.,1.),fa);float in2=step(a.x,f2.x)*step(f2.x,b.x)*step(a.y,f2.y)*step(f2.y,b.y);
 if(kd>5.5&&kd<6.5)wc*=mix(.82,1.,smoothstep(.27,.30,f.y))*(f.y<.045?.7:1.);if(kd>1.5&&kd<2.5)wc*=.94;
 // 아파트 색띠, 층 사이 색판: 건물마다 다르게
 {float q=hh(vec2(sd,5.));vec3 ac=q<.2?vec3(.05,.13,.28):q<.38?vec3(.06,.17,.10):q<.54?vec3(.42,.15,.04):q<.68?vec3(.20,.035,.04):q<.84?vec3(.07,.075,.08):vec3(.36,.25,.09);float on=0.;if(kd>5.5&&kd<6.5)on=step(mod(c.x+floor(q*40.),7.),.5)*.85;else if(kd>7.5)on=(1.-step(a.y-.03,f.y)*step(f.y,b.y+.03))*step(.55,hh(vec2(sd,8.)))*.72;else if(kd<1.5)on=step(a.x,f.x)*step(f.x,b.x)*step(f.y,a.y)*step(.7,hh(vec2(sd,9.)))*.7;if(on>0.)wc=mix(wc,ac*(al/.5)*1.3,on*(1.-fa*.4));}
 // 창틀 아래로 흐른 빗물 얼룩과 이끼
 if(NR&&(kd<2.5||kd>4.5)){float ds=f.y<a.y?(a.y-f.y)*ch:f.y>b.y?(a.y+1.-f.y)*ch:9.;float xx=(f.x-a.x)/(b.x-a.x);float en=max(smoothstep(.13,.0,abs(xx-.02)),smoothstep(.13,.0,abs(xx-.98)));float sk=ns(vec2(M.x*7.3,M.y*.22+c.y*3.+sd))*.62+ns(vec2(M.x*21.,M.y*.5))*.38;float lk=step(-.05,xx)*step(xx,1.05)*smoothstep(.40,.74,sk+en*.26)*exp(-ds/.85)*(.35+.65*r3);wc=mix(wc,wc*vec3(.46,.44,.40),lk*.8*(1.-fa*.5));wc=mix(wc,vec3(.065,.075,.034),lk*shd*smoothstep(.55,.8,gr+.2*r)*.5);}
 if(m>.001){vec2 g=clamp((f2-a)/(b-a),0.,1.);
  // 창틀
  vec2 fw=vec2(.055/cw,.055/ch)/(b-a),e2=min(g,1.-g);float fm=max(smoothstep(fw.x+w.x,fw.x,e2.x),smoothstep(fw.y+w.y,fw.y,e2.y));if(mu>0.){float q=abs(fract(g.x/mu+.5)-.5)*mu;fm=max(fm,smoothstep(fw.x*.6+w.x,fw.x*.6,q));}if(sp>.5){float q=abs(g.y-.76);fm=max(fm,smoothstep(fw.y*.7+w.y,fw.y*.7,q));}fm*=1.-fa;
  // 방 안: 시선이 닿는 벽을 계산
  vec3 ro=vec3(.050,.047,.042);if(fa<.92){
  float D0=sp>.5?3.2:3.6;vec2 pm=f2*cs;vec3 tt=vec3((vt.x>0.?cw-pm.x:pm.x)/max(abs(vt.x),1e-3),(vt.y>0.?ch-pm.y:pm.y)/max(abs(vt.y),1e-3),D0/vt.z);float tm=min(tt.x,min(tt.y,tt.z));vec2 hp=(pm+vt.xy*tm)/cs;float dz=vt.z*tm/D0;vec3 rc=mix(vec3(.16,.145,.125),vec3(.20,.20,.19),r3);float li=mix(.30,1.25,step(.72,r2));
  ro=tm==tt.z?rc*.55:tm==tt.y?(vt.y>0.?rc*(.9+1.6*step(.72,r2)*step(abs(fract(dz*2.)-.5),.12)):rc*.35):rc*.7;ro*=li*mix(1.1,.45,dz)*.34;
  if(sp>.5){vec3 bk=textureLod(tI,vec2((floor(r*4.)+clamp(hp.x,.02,.98))/4.,clamp(hp.y*1.2,.01,.99)),clamp(log2(max(FW.y*400.,1.)),0.,6.)).rgb;ro=(tm==tt.z?bk*.55:tm==tt.y?(vt.y>0.?vec3(.42,.39,.33):vec3(.10,.085,.07)):mix(rc,bk,.4)*.8)*mix(1.,.62,dz)*.62;}
  else{
  // 가구: 방 가운데쯤에 책상·소파·책장·스탠드·화분, 뒷벽에 액자나 선반
  if(pk>.01&&dist<${LITE ? '45.' : '110.'}*.7){float ty=hh(c*3.1+sd*.7),xo=cw*(.30+.40*r2),k0=li*.34;if(tm==tt.z){vec2 q=hp*cs-vec2(cw-xo,0.);if(ty<.45){if(abs(q.x)<.42&&abs(q.y-ch*.56)<.28)ro=mix(ro,(max(abs(q.x)/.42,abs(q.y-ch*.56)/.28)>.88?vec3(.03):mix(vec3(.20,.13,.08),vec3(.07,.12,.17),hh(floor(q*6.)+sd)))*k0*.9,pk);}else if(ty<.75&&abs(q.x)<.75&&q.y<ch*.78){vec2 z=vec2(q.x*14.,q.y*3.);float bk=step(.12,fract(z.y))*step(.15,hh(floor(z)));ro=mix(ro,mix(vec3(.05,.035,.022),(.05+.17*hh(floor(z)+1.))*mix(vec3(1.),mix(vec3(1.25,.85,.62),vec3(.70,.95,1.15),hh(floor(z)+2.)),.75),bk*step(fract(z.y),.62+.3*hh(floor(z)+4.)))*k0,pk);}}
   float td=D0*.46/vt.z;if(td<tm){vec2 q=pm+vt.xy*td;q.x-=xo;vec3 fq=vec3(-1.);
#define RB(x_,y_,w_,h_) (abs(q.x-(x_))<w_&&abs(q.y-(y_))<h_)
    bool of=kd<2.5&&kd>1.5||kd>2.5&&kd<3.5||ty<.34;if(of){if(RB(.0,.72,.70,.022)||RB(-.66,.36,.02,.36)||RB(.66,.36,.02,.36))fq=vec3(.26,.19,.12);if(RB(.12,1.02,.27,.165))fq=vec3(.035,.037,.04);if(RB(.12,.79,.03,.07))fq=vec3(.03);if(RB(-.28,.62,.22,.46)&&q.y>.42)fq=vec3(.045,.05,.06);}
    else if(ty<.66){vec3 sf=mix(vec3(.20,.17,.13),vec3(.09,.12,.15),step(.5,r3));if(RB(0.,.50,.82,.32))fq=sf*(q.y>.52?1.:.72)*(abs(q.x)<.012?.5:1.);if(RB(-.86,.38,.10,.26)||RB(.86,.38,.10,.26))fq=sf*.85;if(abs(q.x-.45)+abs(q.y-.66)<.20)fq=vec3(.30,.16,.07);}
    else{if(RB(.55,.75,.012,.75))fq=vec3(.05);if(abs(q.y-1.55)<.14&&abs(q.x-.55)<.20-(q.y-1.55)*.4)fq=vec3(1.5,1.15,.70);if(RB(-.45,.18,.13,.18))fq=vec3(.22,.20,.18);if(length((q-vec2(-.45,.78))*vec2(1.15,.8))<.24+.10*ns(q*23.+sd))fq=vec3(.045,.085,.03)*(.6+.9*ns(q*31.));}
    if(fq.x>=0.)ro=mix(ro,fq*k0*1.15*(.75+.35*clamp(q.y,0.,1.5)),pk);}}
  float op=.25+.75*r;float cu=step(r3,.66)*step(1.-op,g.y)*step(r2<.5?g.x:1.-g.x,.52+.5*step(.4,r));float stp=.86+.14*sin(g.y*ch*150.)*(1.-fa)*pk;vec3 bl=mix(vec3(.30,.285,.25),vec3(.20,.21,.215),step(.5,r2))*stp*.85;ro=mix(ro,bl,cu*.92);}}
  vec3 rf=reflect(vd,normalize(wn+(nm.xyz-.5)*.0+vec3(ns(M*.35+sd)-.5,ns(M*.31+9.)-.5,0.)*.020));float fr=mix(.05,1.,pow(1.-clamp(-dot(vd,wn),0.,1.),5.));fr=clamp(fr+mt+.035,0.,1.);vec3 en=env(rf,vP);vec3 gt=sp>.5?vec3(1.):hh(vec2(sd,4.))<.3?vec3(.52,.78,1.):hh(vec2(sd,4.))<.52?vec3(.55,.92,.80):hh(vec2(sd,4.))<.66?vec3(1.,.78,.52):vec3(.86,.94,1.);vec3 gc=mix(ro*mix(vec3(1.),gt,.5),en*mix(vec3(1.),gt*1.05,clamp(mt*2.2,0.,1.)),fr);
  gc+=vec3(1.,.9,.72)*pow(max(dot(rf,SD),0.),900.)*2.2*step(.5,kd)*(1.-sp);
  gc*=mix(1.,.45,smoothstep(.86,1.,g.y)*(1.-fa)*(1.-mt));
  vec3 rv=f2.y>b.y?wc*.30:f2.y<a.y?wc*.95:wc*.55;
  float gi=in2*(1.-fm)*m;gm=mix(gi,m*.9,fa);gl=gc;wc=mix(wc,mix(rv,fc,in2*max(fm,0.)),m);if(in2>.5&&fm>.3)gN=wn;}}
diffuseColor.rgb=wc*(1.-gm);totalEmissiveRadiance+=gl*gm;`).replaceAll('SD)', `vec3(${SUN.toArray().map(v => v.toFixed(4)).join()}))`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(gN,0.)).xyz)*(gl_FrontFacing?1.:-1.);if(!gl_FrontFacing)normal=-normal;')
  }
  return m
}
// ── 길·땅 ──
const GK = `vec2 X=vP.xz,Xx=dFdx(X),Xy=dFdy(X);float D=distance(vP,cameraPosition),nk=clamp(1.25-D/45.,0.,1.);vec3 vc=diffuseColor.rgb,gc=vc,gN=normalize(vWN);vec2 oa,ob;float ok;${LITE ? 'oa=ob=vec2(0.);ok=0.;' : 'utl(X*.6,vec2(.0041),oa,ob,ok);'}vec2 pa=floor(oa*10.)/10.,pb=floor(ob*10.)/10.;float gs=0.;float big=ns(X*.045)*.5+ns(X*.19)*.3+ns(X*.8)*.2;
#define GT(l_,z_) two(l_,X/z_+oa,X/z_+ob,Xx/z_,Xy/z_,ok)
#define GP(l_,z_) two(l_,X/z_+pa,X/z_+pb,Xx/z_,Xy/z_,ok)
#define NT(l_,z_,k_) if(nk>.01){vec2 o_=l_<1.5&&l_>.5?(ok>.5?pb:pa):(ok>.5?ob:oa);vec3 q=textureGrad(gN,vec3(X/z_+o_,l_),Xx/z_,Xy/z_).rgb-.5;gN=normalize(gN+vec3(q.x,0.,-q.y)*2.*nk*k_);gs=q.z+.5;}else gs=.85;
if(kd<.5){gc=GT(2.,1.3)*.9*(.75+.5*big);}
else if(kd<1.5){gc=GT(0.,4.)*mix(1.,vc.r/.052,.45)*(.70+.62*big);float pt=step(.84,ns(floor(X*vec2(.13,.09))+3.));gc*=1.-.18*pt;NT(0.,4.,1.)}
else if(kd<2.5){gc=GP(1.,2.)*mix(vec3(1.),vc/.315,.5)*(.72+.56*big);NT(1.,2.,1.)}
else if(kd<3.5){gc=mix(GT(3.,3.),GT(3.,7.3),.4)*(.62+.80*big)*1.05;NT(3.,3.,.8)}
else if(kd<4.5){vec3 v=normalize(vP-cameraPosition);vec2 d1=vec2(ns(X*.55+uT*.45)-ns(X*.55+vec2(.6,0.)+uT*.45),ns(X*.55+uT*.45)-ns(X*.55+vec2(0.,.6)+uT*.45)),d2=vec2(ns(X*2.3-uT*.8)-ns(X*2.3+vec2(.5,0.)-uT*.8),ns(X*2.3-uT*.8)-ns(X*2.3+vec2(0.,.5)-uT*.8));vec3 n=normalize(vec3((d1.x*.16+d2.x*.10)*clamp(60./D,.12,1.),1.,(d1.y*.16+d2.y*.10)*clamp(60./D,.12,1.)));vec3 rf=reflect(v,n);rf.y=abs(rf.y);float f=.03+.97*pow(1.-clamp(dot(-v,n),0.,1.),5.);gc=vec3(.030,.060,.062)*(.8+.5*big);vec3 e=textureCube(uSky,rf).rgb;totalEmissiveRadiance+=e*f*.85+vec3(1.,.88,.68)*pow(max(dot(rf,SD),0.),260.)*1.4;gc*=1.-f;}
else if(kd<5.5){gc=GT(4.,3.)*(.72+.56*big);NT(4.,3.,1.)}
else if(kd<6.5){float we=ns(X*7.)*.5+ns(X*23.)*.3+ns(X*1.3)*.2;float k=smoothstep(.70,.58,we+.06*clamp(1.-D/30.,0.,1.));gc=mix(GT(0.,4.)*1.0,vc*.80,k);}
else if(kd<7.5){vec2 q=fract(X/.3),c=abs(fract(X*vec2(13.33))-.5);float dt=smoothstep(.36,.26,length(c)),ed=smoothstep(.02,.05,min(min(q.x,1.-q.x),min(q.y,1.-q.y)));gc=vec3(.50,.315,.035)*(.55+.6*big)*mix(.55,1.,ed)*mix(1.,1.18,dt*nk);gN=normalize(gN+vec3((fract(X.x*13.33)-.5),0.,(fract(X.y*13.33)-.5))*dt*1.2*nk);}
else if(kd<8.5){gc=GT(2.,1.)*(.8+.4*big);NT(2.,1.,1.)}
else{float h0=ns(X*2.1)+.5*ns(X*5.3),h1=ns((X+vec2(.12,0.))*2.1)+.5*ns((X+vec2(.12,0.))*5.3),h2=ns((X+vec2(0.,.12))*2.1)+.5*ns((X+vec2(0.,.12))*5.3);gc=vec3(.50,.41,.285)*(.80+.34*big)*(.93+.14*ns(X*31.));gN=normalize(gN+vec3(h0-h1,0.,h0-h2)*1.5*nk);gs=.95;}`
const TWO = `${DEF}vec3 two(float l,vec2 a,vec2 b,vec2 x,vec2 y,float k){vec3 c=textureGrad(gA,vec3(k>.5?b:a,l),x,y).rgb;if(k>.02&&k<.98)c=mix(c,textureGrad(gA,vec3(k>.5?a:b,l),x,y).rgb,k>.5?1.-k:k);return c;}`.replace('if(k>.02&&k<.98)c=', LITE ? 'if(false)c=' : 'if(k>.02&&k<.98)c=')
const GU = (s) => { s.uniforms.nT = noiseT; s.uniforms.gT = grainT; s.uniforms.uT = U.uT; s.uniforms.gA = U.gA; s.uniforms.gN = U.gN; s.uniforms.uSky = U.uSky }, GD = 'uniform float uT;uniform sampler2D gT;uniform mediump sampler2DArray gA;uniform mediump sampler2DArray gN_;uniform samplerCube uSky;', SDs = `vec3(${SUN.toArray().map(v => v.toFixed(4)).join()})`
const gk = (s) => s.replaceAll('Grad(gN,', 'Grad(gN_,').replaceAll('dot(rf,SD)', `dot(rf,${SDs})`), nrm = '#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(gN,0.)).xyz);'
// 비스듬히 보면 길이 하늘빛을 살짝 받는다
const sheen = `{vec4 gq=texture2D(gT,vP.xz*.62);gs=clamp(gs+(gq.r-.5)*.5-(1.-gq.g)*.12,0.,1.);gN=normalize(gN+vec3(gq.b-.5,0.,gq.a-.5)*.22*nk);vec3 v=normalize(vP-cameraPosition);float f=pow(1.-clamp(-dot(v,gN),0.,1.),5.);totalEmissiveRadiance+=vec3(.42,.47,.52)*f*.20*(1.15-gs);}`
// 위에 깔린 것부터 그리고 이미 칠한 자리는 건너뛴다. 땅·길·선이 겹친 곳을 여러 번 칠하지 않게
const ONE = { stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp }
// 땅의 깊이만 먼저 그린다. 살짝 뒤로 밀어 두면 그 위의 길·선이 깜빡이지 않고, 길은 제 높이에 그려져 차바퀴나 발을 덮지 않는다
export const depthMat = () => { const m = new T.MeshBasicMaterial({ colorWrite: false }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n{float L=length(mvPosition.xyz);gl_Position=projectionMatrix*vec4(mvPosition.xyz*(1.+min(.3,(.5*(1.+L*.05))/L)),1.);}`) }; return m }
export const layerMat = (bias) => { const m = new T.MeshLambertMaterial({ vertexColors: true, ...ONE }); m.onBeforeCompile = (s) => { GU(s); s.uniforms.gN_ = U.gN; world(s, 'attribute float aK;flat varying float vK;', 'vK=aK;'); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${bias ? `gl_Position.z-=${bias};` : ''}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec3 vWN;flat varying float vK;${GD}\n${NOISE}\n${UNTILE}\n${TWO}`).replace('#include <color_fragment>', `#include <color_fragment>\nfloat kd=vK;${gk(GK)}\ndiffuseColor.rgb=gc;if(kd<3.5||kd>4.5)${sheen}`).replace('#include <normal_fragment_maps>', nrm) }; m.customProgramCacheKey = () => 'layer' + bias; return m }
// 길이 없는 맨땅: 평지는 콘크리트·흙, 비탈은 숲 바닥
export function landMat(green) { const m = new T.MeshLambertMaterial({ color: 0xffffff, ...ONE }); m.onBeforeCompile = (s) => { GU(s); s.uniforms.gN_ = U.gN; world(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec3 vWN;${GD}\n${NOISE}\n${UNTILE}\n${TWO}`).replace('#include <color_fragment>', `#include <color_fragment>\n${gk(`
#define GT(l_,z_) two(l_,X/z_+oa,X/z_+ob,Xx/z_,Xy/z_,ok)
vec2 oa,ob;float ok;${LITE ? 'oa=ob=vec2(0.);ok=0.;' : 'utl(vP.xz*.6,vec2(.0041),oa,ob,ok);'}vec2 X=vP.xz,Xx=dFdx(X),Xy=dFdy(X);float D=distance(vP,cameraPosition),nk=clamp(1.25-D/45.,0.,1.);vec3 gN=normalize(vWN);float gs=.9;float big=ns(X*.045)*.5+ns(X*.19)*.3+ns(X*.8)*.2;float sl=smoothstep(.992,.968,gN.y);float gd=smoothstep(${(.82 - green * .3).toFixed(2)},${(.92 - green * .3).toFixed(2)},ns(X*.021+5.)+.12*ns(X*.3));
float k=sl;vec3 a=vec3(0.),b=vec3(0.),q=vec3(0.);
if(k<.99){if(gd<.99)a=GT(0.,4.)*vec3(2.35,2.28,2.12)*(.74+.52*big);if(gd>.01)a=mix(a,GT(4.,3.)*(.72+.56*big),gd);if(nk>.01)q=textureGrad(gN,vec3(X/4.,0.),Xx/4.,Xy/4.).rgb-.5;}
if(k>.01){b=mix(GT(3.,3.),GT(3.,9.),.5)*vec3(.70,.74,.70)*(.55+.9*big);if(nk>.01)q=mix(q,textureGrad(gN,vec3(X/3.,3.),Xx/3.,Xy/3.).rgb-.5,k);}
gc=mix(a,b,k);gN=normalize(gN+vec3(q.x,0.,-q.y)*2.*nk*.8);`.replace('gc=mix', 'vec3 gc=mix'))}\ndiffuseColor.rgb=gc;${sheen}`).replace('#include <normal_fragment_maps>', nrm) }; m.customProgramCacheKey = () => 'land' + green; return m }

// ── 하늘: 실제로 찍은 하늘 사진 (CC0) ──
export async function makeSky(r) { let t = null; try { t = await new EXRLoader().loadAsync('play/sky.exr') } catch { /* 못 받으면 단색 하늘 */ } if (t) { t.wrapS = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter }
  // 사진 속 해의 위치를 찾아 그림자 방향과 맞춘다
  let rot = 0; if (t) { const { data, width: w, height: h } = t.image, half = data instanceof Uint16Array; let bi = 0, bv = -1; for (let i = 0; i < w * h; i++) { const v = half ? T.DataUtils.fromHalfFloat(data[i * 4 + 1]) : data[i * 4 + 1]; if (v > bv) { bv = v; bi = i } } const u = (bi % w + .5) / w; rot = (u - .5) * Math.PI * 2 - Math.atan2(SUN.z, SUN.x)
    // 사진의 해 둘레에는 압축하다 생긴 깨진 값(음수, 지나치게 밝은 점)이 있다. 잘라 낸 뒤 둘레를 부드럽게 흐려 검은 점과 얼룩을 없앤다
    const rd = (i) => half ? T.DataUtils.fromHalfFloat(data[i]) : data[i], wr = (i, v) => { data[i] = half ? T.DataUtils.toHalfFloat(v) : v }, X = bi % w, Y = bi / w | 0; for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) { const v = rd(i * 4 + c); if (!(v >= 0 && v <= 6)) wr(i * 4 + c, v > 6 || !(v === v) ? 6 : v < -.5 ? 6 : 0) }
    const Q = 22, N = Q * 2 + 1, B = new Float32Array((N + 12) * (N + 12) * 3), at = (x, y) => ((Math.max(0, Math.min(h - 1, y)) * w) + (x + w) % w) * 4, M = N + 12; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) for (let c = 0; c < 3; c++) B[(j * M + i) * 3 + c] = rd(at(X - Q - 6 + i, Y - Q - 6 + j) + c)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = Math.hypot(i - Q, j - Q) / Q; if (d >= 1) continue; const k = Math.min(1, (1 - d) * 2.2), g = 1.2 + 2.6 * k, o = at(X - Q + i, Y - Q + j); for (let c = 0; c < 3; c++) { let a = 0, b = 0; for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const q = Math.exp(-(x * x + y * y) / (2 * g * g)); a += q * B[((j + 6 + y) * M + i + 6 + x) * 3 + c]; b += q } wr(o + c, rd(o + c) * (1 - k) + a / b * k) } } t.needsUpdate = true }
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { t: { value: t } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform sampler2D t;
void main(){vec3 v=normalize(d);vec3 H=${lz(HAZE)}*1.05;float y=max(v.y,0.);vec3 c=mix(vec3(.42,.52,.63),vec3(.10,.20,.40),smoothstep(0.,.7,y));${t ? `float a=atan(v.z,v.x)+${rot.toFixed(5)};vec2 uv=vec2(a/6.2831853+.5,asin(clamp(max(v.y,.012),-1.,1.))/3.1415927+.5);vec3 k=textureLod(t,uv,0.).rgb*.62;float l=max(k.r,max(k.g,k.b));c=k/max(1.,l/1.15);` : ''}c=mix(H,c,smoothstep(.0,.16,y));vec3 S=${`vec3(${SUN.toArray().map(v => v.toFixed(4)).join()})`};float g=max(dot(v,S),0.);c+=vec3(1.,.90,.72)*(pow(g,1500.)*5.+pow(g,60.)*.16+pow(g,7.)*.07);if(v.y<0.)c=mix(c,vec3(.30,.31,.31),smoothstep(0.,.22,-v.y));gl_FragColor=vec4(c,1.);}` })
  const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(900, 64, 40), m)); const rt = new T.WebGLCubeRenderTarget(1024, { type: T.HalfFloatType, generateMipmaps: false }); const tm = r.toneMapping; r.toneMapping = T.NoToneMapping; new T.CubeCamera(1, 2000, rt).update(r, es)
  const gr = new T.Mesh(new T.CircleGeometry(850, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x5b5a57 })); gr.position.y = -20; es.add(gr)
  // 주변 건물 대신 어두운 띠를 둘러 차·유리 반사가 도시처럼 보이게
  for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, h = 60 + 190 * Math.abs(Math.sin(i * 12.9898) * 43758.5 % 1), b = new T.Mesh(new T.PlaneGeometry(90, h), new T.MeshBasicMaterial({ color: new T.Color().setScalar(.15 + .05 * Math.abs(Math.sin(i * 7.7) * 997 % 1)), side: T.DoubleSide })); b.position.set(Math.cos(a) * 560, h / 2 - 20, Math.sin(a) * 560); b.lookAt(0, h / 2 - 20, 0); es.add(b) }
  // 하늘 사진 전체에서 오는 빛을 모아 그늘 쪽 밝기와 색을 정한다 (IBL)
  const sr = new T.WebGLCubeRenderTarget(32, { type: T.HalfFloatType }); new T.CubeCamera(1, 2000, sr).update(r, es); const probe = await LightProbeGenerator.fromCubeRenderTarget(r, sr); sr.dispose()
  const pm = new T.PMREMGenerator(r), env = pm.fromScene(es, .01, 1, 2000).texture; r.toneMapping = tm; U.uSky.value = rt.texture; return { bg: rt.texture, env, probe } }

// ── 간판 그림판: 0~63 한국어, 64~127 영어, 128~191 한국어 세로, 192 옆면. 모두 지어낸 일반 이름 ──
const KR = '봄날약국,카페 온도,김밥한줄,우리부동산,미소치과,24시 편의점,헤어살롱 결,대박노래방,놀터PC방,고향삼겹살,뚝배기국밥,엄마손분식,한빛내과,새빛안경,명인세탁,꽃집 다온,참좋은빵집,황금치킨,한큐당구장,태백태권도,하늘영어학원,으뜸수학학원,맑은피부과,경희한의원,튼튼정형외과,빠른인쇄,모아휴대폰,동네문구,왕손만두,바다횟집,할매족발,원조감자탕,왕손칼국수,스시 하루,대구막창,바삭돈까스,국민떡볶이,달콤빙수,싱싱과일,한우마을,믿음철물,열쇠도장,햇살사진관,네일 봄,숨 요가,바른필라테스,솔향기헬스,우리동물병원,아이사랑소아과,편한이비인후과,밝은안과,정문법무사,한마음세무,북경반점,파스타 공방,브런치 담,와인 한잔,수제맥주창고,커피 볶는 집,빵굼터,엄마반찬,포호아쌀국수,수원갈비,새벽해장국'.split(',')
const EN = 'CAFE,MARKET,TACOS,LIQUOR,PHARMACY,VINTAGE,TATTOO,PIZZA,BURGERS,DINER,BAR & GRILL,LAUNDROMAT,BARBER,NAILS,RECORDS,BOOKS,SMOKE SHOP,DONUTS,SUSHI,RAMEN,THAI FOOD,BAKERY,JEWELRY,GIFTS,SOUVENIRS,TOURS,HOSTEL,MOTEL,PARKING,RENT A CAR,GYM,YOGA,DENTAL,OPTICAL,PET SHOP,FLOWERS,HARDWARE,ELECTRONICS,PHONE REPAIR,SHOES,WIGS,COSTUMES,COMICS,GUITARS,STUDIO,GALLERY,THEATER,COMEDY CLUB,LOUNGE,COCKTAILS,WINE,DELI,BAGELS,JUICE,ICE CREAM,SALON,SPA,BOUTIQUE,DENIM,SNEAKERS,THRIFT,GROCERY,COFFEE,NOODLES'.split(',')
export function signMat() { const c = document.createElement('canvas'); c.width = 2048; c.height = 2048; const g = c.getContext('2d'), S = [['#f5f3ed', '#1d6b3a'], ['#efbf1f', '#7f1b12'], ['#242220', '#f1e6d2'], ['#fbfbfa', '#1a4f8c'], ['#a5211b', '#fff4de'], ['#fafaf8', '#c3241c'], ['#274b3a', '#f2ead6'], ['#1e6ab0', '#ffffff'], ['#f4f4f0', '#123c86'], ['#562518', '#ffe6b0'], ['#fdfdfc', '#2a7a5f'], ['#163a69', '#ffdf4e'], ['#e8eef1', '#1a4f8c'], ['#38164c', '#ffd44c'], ['#1b1c1e', '#ff8a2e'], ['#efe1c6', '#6a3a1c']]; let sd = 9; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647; g.textAlign = 'center'; g.textBaseline = 'middle'; const F = (f) => { g.font = `900 ${f}px "Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif` }; g.fillStyle = '#26282a'; g.fillRect(0, 0, 2048, 2048)
  for (let i = 0; i < 192; i++) { const x = i % 8 * 256, y = Math.floor(i / 8) * 64, en = i >= 64 && i < 128, v = i >= 128, t = (en ? EN : KR)[i % 64] || 'SHOP', [bg, fg] = S[(i * 7 + (i >> 3) * 5) % 16]; g.save(); g.beginPath(); g.rect(x, y, 256, 64); g.clip(); g.fillStyle = bg; g.fillRect(x, y, 256, 64); const q = v ? g.createLinearGradient(x, y, x + 256, y) : g.createLinearGradient(0, y, 0, y + 64); q.addColorStop(0, 'rgba(0,0,0,.10)'); q.addColorStop(.3, 'rgba(255,255,255,.10)'); q.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = q; g.fillRect(x, y, 256, 64); for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(40,34,26,${R() * .09})`; v ? g.fillRect(x, y + R() * 64, 256, 1 + R() * 2) : g.fillRect(x + R() * 256, y, 1 + R() * 4, 64) } g.fillStyle = fg
    if (v) { const n = [...t.replace(/ /g, '')].slice(0, 5), f = Math.min(46, 240 / n.length); g.translate(x + 128, y + 32); g.rotate(-Math.PI / 2); F(f); n.forEach((h, j) => g.fillText(h, 0, (j - (n.length - 1) / 2) * f * 1.04)) } else { const sub = !en && i % 3 === 0; let f = 40; F(f); const w = g.measureText(t).width, mw = sub ? 168 : 226; if (w > mw) f *= mw / w; F(f); g.fillText(t, x + (sub ? 102 : 128), y + 34); if (sub) { F(12); g.fillText('T.000-0000', x + 220, y + 26); g.fillText('2F', x + 220, y + 43) } } g.restore(); g.strokeStyle = 'rgba(20,20,20,.55)'; g.lineWidth = 3; g.strokeRect(x + 1, y + 1, 254, 62) }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .10 }) }
