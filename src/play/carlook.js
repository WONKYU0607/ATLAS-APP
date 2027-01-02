// 차 재질: 메탈릭 도장 위 투명 코트, 유리 너머 차 안, 등 안쪽 반사판, 타이어 홈, 달리며 묻은 흙·빗물 자국·돌 튄 자국
import * as T from 'three'
import { grainT } from './mats.js'
import { DEF, LITE } from './gfx.js'
const f = (v) => v.toFixed(3)
const VS = (s, drv) => { if (drv) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aD;flat varying float vDr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDr=aD;'); s.uniforms.gT = grainT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;varying vec3 vON;varying vec3 vOd;').replace('#include <begin_vertex>', `#include <begin_vertex>
vO=position;vON=normal;{mat4 W=modelMatrix;
#ifdef USE_INSTANCING
W=modelMatrix*instanceMatrix;
#endif
vOd=((W*vec4(position,1.)).xyz-cameraPosition)*mat3(W);}`) }
const HD = `${DEF}uniform sampler2D gT;varying vec3 vO;varying vec3 vON;varying vec3 vOd;float cD;vec2 gu;vec4 g1,g2;
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){return vec3(h3(p),h3(p+17.3),h3(p+41.9));}`
// A: {ax 앞바퀴 축, 뒷바퀴 축, r 바퀴, hl 길이 절반, sill 바닥}, mask: 도장·유리·등 구분 그림을 쓰는지
export function carPaint(m, A, mask) { const old = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m), P = mask ? 'mq.r' : '1.'
  m.clearcoat = LITE ? 0 : 1; m.clearcoatRoughness = .04; m.ior = 1.5
  m.onBeforeCompile = (s, r) => { old && old.call(m, s, r); VS(s, A.cab); s.uniforms.cA = { value: new T.Vector4(A.ax[0], A.ax[1], A.r, A.hl) }; s.uniforms.cB = { value: new T.Vector2(A.sill, A.cab ? 1 : 0) }; if (A.cab) { s.uniforms.cC = { value: new T.Vector4(...A.cab) }; s.uniforms.cW = { value: A.hw } }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 cA;uniform vec2 cB;${A.cab ? 'uniform vec4 cC;uniform float cW;flat varying float vDr;' : ''}float dirt,chip;${HD}
${A.cab ? `// 유리 너머: 맞은편 창, 좌석, 운전자까지 시선을 따라가 찾는다
vec3 cabin(vec3 p,vec3 d){vec3 lo=vec3(cC.y,cB.x+.25,-cW*.74),hi=vec3(cC.x,cC.w,cW*.74),t3=max((lo-p)/d,(hi-p)/d);float tm=max(0.,min(t3.x,min(t3.y,t3.z)));vec3 e=p+d*tm;vec3 c=vec3(.012);
if(tm==t3.y)c=d.y>0.?vec3(.050,.047,.042):vec3(.010);else if(e.y>cC.z+.04){float mid=mix(cC.y,cC.x,.48);float pil=tm==t3.z?step(.05,abs(e.x-mid)):1.;c=mix(vec3(.018),mix(vec3(.10,.10,.098),vec3(.26,.31,.36),smoothstep(-.02,.22,d.y+(h3(floor(vec3(e.x*3.,e.z*3.,1.)))-.5)*.10)),pil);}
float L=cC.x-cC.y,bt=tm;vec3 sc=vec3(.030,.029,.028);for(int i=0;i<2;i++){float sx=i==0?cC.x-L*.50:cC.x-L*.86;if(L<1.5&&i==1)break;
for(int k=0;k<2;k++){float sz=(k==0?-.40:.40)*cW;float t=(sz-p.z)/d.z;if(t>0.&&t<bt){vec2 q=p.xy+d.xy*t-vec2(sx,cC.z);q.x+=q.y*.22;if((abs(q.x)<.075&&q.y<.14)||(abs(q.x)<.05&&q.y>.17&&q.y<.34)){bt=t;c=sc*(1.+.7*smoothstep(-.1,.3,q.y));}}
t=(sx-p.x)/d.x;if(t>0.&&t<bt){vec2 q=p.zy+d.zy*t-vec2(sz,cC.z);float w=abs(q.x);if((w<.24-.05*smoothstep(0.,.14,q.y)&&q.y<.14)||(w<.12&&q.y>.17&&q.y<.34)||(w<.07&&w>.05&&q.y<.2)){bt=t;c=sc*(1.+.7*smoothstep(-.1,.3,q.y));}}}}
if(vDr>.5){vec3 o=p-vec3(cC.x-L*.50+.17,cC.z+.22,-.40*cW);float b=dot(o,d),q=b*b-dot(o,o)+.0092;if(q>0.&&-b-sqrt(q)>0.&&-b<bt+.1){vec3 n=(o+d*(-b-sqrt(q)))*9.;c=mix(vec3(.13,.080,.058),vec3(.012,.011,.010),smoothstep(-.12,.02,n.y*.45-n.x*.6))*(.7+.5*n.y);bt=-b;}
o=(p-vec3(cC.x-L*.50+.10,cC.z-.16,-.40*cW))*vec3(1.,.62,.62);vec3 dd=d*vec3(1.,.62,.62);float a=dot(dd,dd);b=dot(o,dd);q=b*b-a*(dot(o,o)-.022);if(q>0.){float t=(-b-sqrt(q))/a;if(t>0.&&t<bt)c=vec3(.045,.05,.062)*(.8+.4*h3(vec3(3.)));}}
return c;}` : ''}`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
cD=length(vViewPosition);gu=abs(vON.y)>.6?vO.xz:abs(vON.x)>.6?vO.zy:vO.xy;g1=texture2D(gT,gu*.55);g2=texture2D(gT,gu*3.1);
{float near=clamp(1.5-cD/22.,0.,1.),y=vO.y-cB.x;
// 흙먼지: 아래쪽, 바퀴 둘레, 바퀴 뒤로 튄 자국
float arch=0.,spl=0.;for(int i=0;i<2;i++){vec2 q=vO.xy-vec2(i==0?cA.x:cA.y,cA.z);float R=length(q);arch=max(arch,smoothstep(cA.z+.30,cA.z+.06,R));spl=max(spl,smoothstep(-.95,-.35,q.x)*step(q.x,0.)*smoothstep(.42,0.,y));}
float n=g1.r*.6+g2.g*.3+g2.r*.25;float low=smoothstep(.62,.02,y);dirt=clamp(low*low*.55+arch*.30*low+spl*.28+.03,0.,1.)*smoothstep(.42,.95,n+low*.22);
// 빗물 자국: 위에서 아래로 가늘게
vec4 st=texture2D(gT,vec2((abs(vON.x)>.6?vO.z:vO.x)*5.3,vO.y*.22));float side=1.-smoothstep(.35,.7,abs(vON.y));dirt=clamp(dirt+side*smoothstep(.62,.85,st.r)*.07*near,0.,.85);if(abs(vON.y)>.6)dirt=max(dirt,smoothstep(.5,.9,g1.r)*.06);
// 돌 튄 자국: 앞쪽과 아래쪽에만 드물게
vec3 cp=floor(vO*240.+(g2.rgb-.5)*2.);float fr=smoothstep(cA.w-.5,cA.w-.05,vO.x)*smoothstep(.75,.2,vO.y)*.0016+smoothstep(.20,.0,y)*.0022;chip=step(1.-fr,h3(cp))*clamp(1.4-cD/7.,0.,1.)*${P};
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.17,.13)*(.75+.5*g2.r),dirt*.62);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.26),vec3(.12,.09,.075),step(.6,h3(cp+5.))),chip*.8);
roughnessFactor=clamp(roughnessFactor+dirt*.45+(g2.r-.5)*.12+(g1.g-.5)*.06,.05,.97);metalnessFactor*=1.-max(dirt,chip);}`)
    .replace('#include <lights_physical_fragment>', `{vec3 V=normalize(vViewPosition);float nv=clamp(dot(normal,V),0.,1.),pm=${P}*(1.-dirt)*(1.-chip);
// 각도에 따라 색이 살짝 바뀌고, 금속 알갱이가 반짝인다
vec3 c=diffuseColor.rgb;float l=dot(c,vec3(.3,.6,.1));vec3 sh=c*vec3(.80,.90,1.16);sh*=.72;diffuseColor.rgb=mix(c,sh,pow(1.-nv,1.6)*.6*pm);
float fk=clamp(1.4-cD/2.6,0.,1.)*pm;if(fk>0.){vec3 q=h33(floor(vO*900.));normal=normalize(normal+(q-.5)*.045*fk);diffuseColor.rgb*=1.+(q.x-.5)*.14*fk;}}
${A.cab ? `float gls=mq.g*(1.-dirt*.5);if(mq.g>.5){vec3 d=normalize(vOd);float F=.04+.96*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.);vec3 ci=cB.y>.5&&cD<${LITE ? '16.' : '60.'}?cabin(vO,d):vec3(.045,.05,.052);diffuseColor.rgb=vec3(.02)*(1.+3.*dirt);totalEmissiveRadiance+=ci*vec3(.80,.92,.88)*(1.-F)*(1.-dirt*.7)*.62;metalnessFactor=0.;roughnessFactor=.05+dirt*.35;}
// 등: 유리 커버 안쪽에 반사판과 전구가 있다
if(mq.b>.5){vec3 d=refract(normalize(vOd),normalize(vON),1./1.5);vec3 p=vO+d*(.055/max(.25,abs(dot(d,normalize(vON)))));bool rd=diffuseColor.r>diffuseColor.g*2.2;vec2 q=(abs(vON.x)>.5?p.zy:p.xy);float v=clamp((mq.b-.56)/.43,0.,1.)-.5,nr=vO.y>1.35&&!rd?0.:clamp(1.6-cD/18.,0.,1.);float par=dot(d,vec3(0.,1.,0.))*.35;v=clamp(v+par,-.5,.5);float bw=length(vec2(fract(q.x*10.5)-.5,v*.9)),ed=smoothstep(.5,.40,abs(v));
float pt=rd?mix(1.,(.40+.35*(.5+.5*sin(v*38.))+.75*smoothstep(.16,.04,abs(v)))*mix(.5,1.,ed),nr):mix(1.,.08+1.9*smoothstep(.27,.14,bw)+.35*smoothstep(.05,.0,abs(bw-.36)),nr);totalEmissiveRadiance*=pt;diffuseColor.rgb*=mix(1.,rd?.7:.14+.6*smoothstep(.27,.14,bw)+.4*smoothstep(.05,.0,abs(bw-.36)),nr);roughnessFactor=.10;}` : ''}
#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat*=${mask ? 'max(mq.r,step(.5,mq.b))' : '1.'}*(1.-dirt*.9)*(1.-chip);material.clearcoatRoughness=clamp(.085+dirt*.4+(g1.r-.5)*.05+(g2.g-.5)*.03,.03,1.);
#endif`) }
  m.customProgramCacheKey = () => 'car' + (mask ? 1 : 0) + (A.cab ? 1 : 0) + (key ? key() : ''); return m }
// 타이어: 바닥면은 홈, 옆면은 매끈한 띠와 글자 자리. 휠에는 브레이크 가루
export function tyre(m) { m.onBeforeCompile = (s) => { VS(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HD}`).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
{cD=length(vViewPosition);float R=length(vO.xy),a=atan(vO.y,vO.x),nr=clamp(1.5-cD/14.,0.,1.);g1=texture2D(gT,vec2(a*1.9,R*4.+vO.z*3.));g2=texture2D(gT,vO.xy*3.7);
float rb=step(.262,R)*step(dot(diffuseColor.rgb,vec3(.33)),.12);if(rb>.5){bool tr=R>.368&&abs(normalize(vON).z)<.75;float z=vO.z;float sw=.5+.5*sin(R*420.);
if(tr){float g=smoothstep(.0,.0045,abs(abs(z)-.030)-.0035)*smoothstep(.0,.0045,abs(abs(z)-.072)-.003);float bl=smoothstep(.03,.10,abs(fract(a*11.1+abs(z)*6.)-.5));float k=mix(.8,g*mix(1.,bl,step(.03,abs(z))),nr);diffuseColor.rgb=vec3(.034,.033,.032)*(.35+.75*k)*(.8+.5*g1.r);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.115,.095),.30*g1.g*k);roughnessFactor=.94;}
else{float let=step(.318,R)*step(R,.342)*step(.45,fract(a*9.))*step(.5,sin(a*2.))*step(.35,fract(a*31.));diffuseColor.rgb=vec3(.026,.026,.027)*(.85+.25*sw*nr)*(1.+.8*let*nr);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.15,.12),smoothstep(.45,.85,g1.r*.7+g2.g*.4)*.40*smoothstep(.28,.38,R));roughnessFactor=clamp(.58+(g1.r-.5)*.4+.12*sw*nr,.3,.95);}metalnessFactor=0.;}
else{float d=smoothstep(.35,.8,g2.r*.8+g2.g*.3)*.45;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.07,.058),d);roughnessFactor=clamp(roughnessFactor+d*.5+(g2.r-.5)*.15,.1,1.);metalnessFactor*=1.-d;}}`) }; m.customProgramCacheKey = () => 'tyre'; return m }
// 내 차 유리: 실제로 안이 비친다. 비스듬할수록 바깥을 더 비춘다 (굴절률 1.5)
export function glassLook(m) { m.onBeforeCompile = (s) => { VS(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HD}`).replace('#include <opaque_fragment>', `{float F=.04+.96*pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),5.);vec2 u=abs(vON.y)>.6?vO.xz:vO.xy;float d=smoothstep(.5,.85,texture2D(gT,u*1.1).r)*.10;outgoingLight=outgoingLight/max(.34+F*.6,.34)*mix(1.,.9,F)+vec3(.2,.17,.13)*d*.4;diffuseColor.a=clamp(.34+.66*F+d+dot(reflectedLight.directSpecular,vec3(.33)),0.,1.);}\n#include <opaque_fragment>`) }; m.customProgramCacheKey = () => 'cglass'; return m }
