// 사람 재질: 피부(빛이 스며듦·모공·유분), 눈(각막 반사·홍채 굴절), 머리카락(Kajiya-Kay), 옷감(솜털·주름·바램)을 한 셰이더에서 나눠 계산한다
import * as T from 'three'
import { grainT } from './mats.js'
import { LITE } from './gfx.js'
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
// 꼭짓점마다: x 눈, y 얇은 곳(귀·코끝), z 주름이 지는 관절, w 잘 닳는 곳(무릎·팔꿈치)
export function bodyMap(g, bones) { if (g.attributes.aH) return g; const P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, n = P.count, A = new Float32Array(n * 4), N = bones.map(b => b.name), id = (re) => N.map((s, i) => re.test(s) ? i : -1).filter(i => i >= 0), set = (re) => { const o = new Uint8Array(N.length); for (const i of id(re)) o[i] = 1; return o }, eye = set(/_[LR]Eye$/), head = set(/_(Head|M[A-Z]|[LR](Eye|Mouth|Masseter|Caninus|Outer|Inner|Cheek|Upper))/), nose = set(/MNose/), th = set(/Thigh/), ca = set(/Calf/), ua = set(/UpperArm/), fa = set(/Forearm/), sp = set(/Spine$|Pelvis/), sp2 = set(/Spine[12]/)
  const w = (s, i) => { let v = 0; for (let k = 0; k < 4; k++) if (s[J.getComponent(i, k)]) v += W.getComponent(i, k); return v }; let cx = 0, c = 0, y0 = 1e9, y1 = -1e9, z1 = -1e9, mx = 0; const hv = []; for (let i = 0; i < n; i++) if (w(head, i) > .8) { hv.push(i); cx += P.getX(i); c++; y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)) } cx /= c || 1; const mid = (i) => (P.getY(i) - y0) / (y1 - y0); for (const i of hv) if (mid(i) > .3 && mid(i) < .68) mx = Math.max(mx, Math.abs(P.getX(i) - cx)); for (const i of hv) if (w(nose, i) > .5) z1 = Math.max(z1, P.getZ(i))
  for (const i of hv) { const m = mid(i); A[i * 4] = w(eye, i) > .9 ? 1 : 0; const d = y1 - y0; A[i * 4 + 1] = Math.max(ss(.86, .99, Math.abs(P.getX(i) - cx) / mx) * ss(.22, .34, m) * ss(.74, .64, m), w(nose, i) * ss(d * .07, 0, z1 - P.getZ(i)) * .55) }
  for (let i = 0; i < n; i++) { const a = w(th, i) * w(ca, i), b = w(ua, i) * w(fa, i), e = w(sp, i) * w(th, i), f = w(sp, i) * w(sp2, i); A[i * 4 + 2] = Math.min(1, 4 * Math.max(a, b, e * .9, f * .5)); A[i * 4 + 3] = Math.min(1, 4 * Math.max(a, b * .8)) } g.setAttribute('aH', new T.BufferAttribute(A, 4)); return g }
const FV = `
#ifdef USE_MAP
vec4 hQ=vec4(.35,0.,0.,0.);vec3 hT,hB;
void basis(vec3 p,vec2 u){vec3 a=dFdx(p),b=dFdy(p);vec2 c=dFdx(u),d=dFdy(u);float k=c.x*d.y-c.y*d.x;k=abs(k)<1e-12?1e-12:k;hT=(a*d.y-b*c.y)/k;hB=(b*c.x-a*d.x)/k;}
#endif\n`
// kind: hero(몸·얼굴 그림 따로) / hair / crowd(한 장에 모두)
export function human(m, kind, mask) { const old = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m), crowd = kind === 'crowd', hair = kind === 'hair'; m.onBeforeCompile = (s, r) => { old && old.call(m, s, r); s.uniforms.gT = grainT; if (mask) s.uniforms.hM = { value: mask }
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aH;varying vec4 vH;').replace(crowd ? 'vec3 transformed=' : '#include <begin_vertex>', (crowd ? 'vH=aH;vec3 transformed=' : '#include <begin_vertex>\nvH=aH;'))
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vH;uniform sampler2D gT;${mask ? 'uniform sampler2D hM;' : ''}`).replace('void main() {', FV + 'void main() {')
    .replace('#include <map_fragment>', `basis(-vViewPosition,vMapUv);float hD=length(vViewPosition),hN=clamp(1.5-hD/8.,0.,1.);vec2 hU=vMapUv;
if(vH.x>.5&&hN>0.){vec3 v=normalize(vViewPosition),n=normalize(vNormal),t=-(v-n*dot(v,n))*${crowd ? '.0016' : '.0019'};hU+=vec2(dot(t,hT)/max(dot(hT,hT),1e-9),dot(t,hB)/max(dot(hB,hB),1e-9));}
vec4 sampledDiffuseColor=texture2D(map,hU);diffuseColor*=sampledDiffuseColor;
${crowd ? `bool hz=vMapUv.x>.6154&&vMapUv.y>.625;hQ.y=hz?0.:clamp((1.-sampledDiffuseColor.a)/.28,0.,1.);hQ.z=hz?1.:0.;hQ.x=.32;` : hair ? 'hQ.z=1.;' : 'vec3 hq=texture2D(hM,vMapUv).rgb;hQ.x=hq.r;hQ.y=hq.g;'}
if(vH.x>.5){hQ.y=0.;hQ.z=0.;}hQ.w=(1.-hQ.y)*(1.-hQ.z)*(vH.x>.5?0.:1.);
vec4 gp=texture2D(gT,vMapUv*${crowd ? '24.' : '15.'}),gf=texture2D(gT,vMapUv*vec2(3.1,1.7)+.3);
// 옷: 접히는 곳은 바래고 골은 짙다. 피부: 붉은 기와 잡티가 고르지 않다
diffuseColor.rgb*=mix(1.,.90+.22*gf.r+vH.w*.30*smoothstep(.42,.75,gf.r),hQ.w);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,1.-.35*vH.w*gf.r),hQ.w);
diffuseColor.rgb*=mix(vec3(1.),vec3(.97,.90,.88)+vec3(.05,.17,.20)*gf.r+.05*gp.r*hN,hQ.y);
diffuseColor.rgb=clamp(diffuseColor.rgb,vec3(.012),vec3(.80));`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec3 a=normalize(hT),b=normalize(hB);vec4 cr=texture2D(gT,vMapUv*vec2(2.3,7.5)),cw=texture2D(gT,vMapUv*46.);vec2 k=(gp.ba-.5)*(.30*hQ.y*hN)+(cr.ba-.5)*(1.25*vH.z*hQ.w)+(cw.ba-.5)*(.38*hQ.w*hN);if(vH.x<.5)normal=normalize(normal-a*k.x-b*k.y);}`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS>0
{vec3 L=directLight.direction,V=geometryViewDir,N=normal,S=directLight.color,A=reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.01));float nl=dot(N,L),p=max(nl,0.),nv=clamp(dot(N,V),0.,1.);vec3 H=normalize(L+V);float nh=max(dot(N,H),0.),vhh=max(dot(V,H),0.);vec3 add=vec3(0.);
if(hQ.y>.02){float so=1.;
#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
if(receiveShadow${LITE ? '&&hD<7.' : ''})so=getShadow(directionalShadowMap[0],directionalLightShadow.shadowMapSize,directionalLightShadow.shadowIntensity,directionalLightShadow.shadowBias-.00055,directionalLightShadow.shadowRadius,vDirectionalShadowCoord[0]);
#endif
vec3 sun=directionalLight.color*so,w=vec3(.44,.15,.075),d=clamp((nl+w)/(1.+w),0.,1.);d=d*d*(1.+w*.5);
vec3 sk=diffuseColor.rgb*d*sun/PI;reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,sk,hQ.y);reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.07,.985,.95),hQ.y);
add+=hQ.y*vH.y*sun*vec3(.62,.13,.055)*(pow(clamp(dot(V,-normalize(L+N*.35)),0.,1.),2.)*.55+max(0.,-nl)*.16);
float oil=clamp(hQ.x*1.5+(gp.r-.5)*.35,.05,1.),F=.028+.972*pow(1.-vhh,5.);add+=hQ.y*S*p*F*(pow(nh,18.)*.9*(1.-oil*.5)+pow(nh,70.)*5.5*oil)*.42;add+=hQ.y*A*(.028+.35*pow(1.-nv,5.))*(.35+.65*oil);}
if(hQ.z>.5){vec3 dn=normalize((viewMatrix*vec4(.12,-1.,-.25,0.)).xyz);vec3 t=dn-N*dot(dn,N);t=normalize(t+.001)*1.;t=normalize(t+N*(gf.r-.5)*.30+normalize(cross(t,N))*(gp.r-.5)*.25);float a=dot(normalize(t+N*.10),H),b=dot(normalize(t-N*.12),H);float s1=pow(max(0.,1.-a*a),46.),s2=pow(max(0.,1.-b*b),11.);float g=.45+.9*gp.g,lit=clamp(nl*.7+.35,0.,1.);add+=S*lit*((vec3(.010)+diffuseColor.rgb*.28)*s1+diffuseColor.rgb*.34*s2)*g;add+=A*diffuseColor.rgb*.5*pow(1.-nv,2.);}
if(vH.x>.5){add+=S*p*pow(nh,700.)*16.;add+=A*(.03+.97*pow(1.-nv,5.))*1.1;vec3 wl=normalize(V+vec3(.30,.55,.10));add+=A*smoothstep(.988,.994,dot(N,wl))*.7;}
if(hQ.w>.01){float f=pow(1.-nv,3.2);add+=hQ.w*f*(A*.85+S*.16*clamp(nl+.45,0.,1.))*mix(diffuseColor.rgb,vec3(.42),.38);}
reflectedLight.directDiffuse+=add;}
#endif`) }; m.customProgramCacheKey = () => 'human' + kind + (key ? key() : ''); return m }
