import * as T from 'three'
export const HAZE = 0xc3ced6
const hz = (h) => { const c = new T.Color(h); const o = {}; c.getRGB(o, T.SRGBColorSpace); return `vec3(${o.r.toFixed(3)},${o.g.toFixed(3)},${o.b.toFixed(3)})` }
const NOISE = `float hh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
float bx(vec2 f,vec2 a,vec2 b,vec2 w){vec2 l=smoothstep(a-w,a+w,f),r=1.-smoothstep(b-w,b+w,f);return l.x*l.y*r.x*r.y;}`
const world = (s, extraV = '', extraB = '') => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;varying vec3 vWN;' + extraV).replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xyz;vWN=normal;' + extraB) }
// 멀리 있는 것(산·높은 탑)은 옅은 안개만
export const far = (m, k = 5600) => { m.fog = false; const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old && old.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `gl_FragColor.rgb=mix(gl_FragColor.rgb,${hz(HAZE)},1.-exp(-(1./gl_FragCoord.w)/${k.toFixed(1)}));`) }; m.customProgramCacheKey = () => 'far' + k + m.type + (m.map ? 1 : 0); return m }

// 건물 외벽: 창, 발코니, 벽돌, 콘크리트 얼룩을 셰이더로 그린다
export function wallMat() {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  m.onBeforeCompile = (s) => {
    world(s, 'attribute float aS;attribute vec2 aU;varying vec2 vW;flat varying float vS;', 'vW=aU;vS=aS;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vP;varying vec3 vWN;varying vec2 vW;flat varying float vS;\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
float kd=floor(vS/100.+.001),sd=floor(mod(vS,100.)+.5);vec3 wn=normalize(vWN);float dist=distance(vP,cameraPosition);
vec2 M=abs(wn.y)>.7?vP.xz:vec2(dot(vP.xz,vec2(-wn.z,wn.x)),vP.y);float nearK=clamp(1.-dist/90.,0.,1.);
vec3 wc=diffuseColor.rgb;wc*=.84+.22*ns(M*.35)+.10*ns(M*2.3)*nearK;
if(abs(wn.y)<.5){wc*=.93+.10*ns(vec2(M.x*1.6,M.y*.12));
 if(wc.r>wc.b*1.42&&wc.r<.42){vec2 q=M*vec2(4.6,13.);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q),w=fwidth(q);float l=max(smoothstep(.06+w.x,.06,min(f.x,1.-f.x)),smoothstep(.1+w.y,.1,min(f.y,1.-f.y)));wc=mix(wc*(.82+.34*hh(floor(q))),wc*1.25+.05,l*clamp(1.-max(w.x,w.y)*1.5,0.,1.));}}
else{wc*=.8+.3*ns(M*.8);if(cameraPosition.y<vP.y)wc=vec3(.20,.20,.195)*(.85+.3*ns(M*.5));}
diffuseColor.rgb=wc;
if(kd>.5){vec2 c=floor(vW),f=vW-c,w=max(fwidth(vW)*.75,vec2(.003));float fa=clamp(max(w.x,w.y)*1.7-.25,0.,1.);float r=hh(c+sd*1.7),r2=hh(c.yx*1.3+sd);
 vec3 vd=normalize(vP-cameraPosition);vec3 rf=reflect(vd,wn);float fr=.16+.84*pow(1.-clamp(abs(dot(vd,wn)),0.,1.),3.);
 vec3 sky=mix(vec3(.50,.55,.58),vec3(.20,.33,.50),clamp(rf.y*1.6,0.,1.));sky=mix(vec3(.16,.17,.17),sky,smoothstep(-.12,.10,rf.y+.05*ns(M*.25)));
 vec3 ins=mix(vec3(.035,.042,.05),vec3(.17,.16,.14),r*r);if(r2>.62)ins=mix(ins,vec3(.46,.44,.40),step(.35+.5*r,f.y));vec3 gl=mix(ins,sky,clamp(fr+.12,0.,1.));
 vec2 a=vec2(.2,.24),b=vec2(.8,.80);float mu=0.;vec3 fc=vec3(.20,.21,.22);
 if(kd<1.5){a=vec2(.19,.26);b=vec2(.81,.80);mu=.5;fc=mix(vec3(.55),vec3(.16),step(.5,hh(vec2(sd,2.))));}
 else if(kd<2.5){a=vec2(-.3,.30);b=vec2(1.3,.82);mu=1.;}
 else if(kd<3.5){a=vec2(.03,.04);b=vec2(.97,.96);fc=vec3(.32,.35,.37);gl=mix(gl,sky,.35);}
 else if(kd<4.5){a=vec2(.04,.03);b=vec2(.96,.70);mu=.5;float sh=step(.5,fract(f.y*5.5))*.35+.65;vec3 inn=mix(vec3(.05,.05,.055),vec3(.55,.45,.32),(.25+.75*r)*(.35+.65*ns(M*vec2(2.3,1.4)))*sh*smoothstep(.05,.5,f.y));inn=mix(inn,vec3(.5*r2,.28,.5*(1.-r2)),step(.86,hh(floor(vec2(c.x*3.+f.x*3.,1.))+sd))*step(.2,f.y)*step(f.y,.55)*.35);gl=mix(inn,sky,fr*.7);if(f.y<.11)gl=diffuseColor.rgb*.45;}
 else if(kd<5.5){a=vec2(.3,.3);b=vec2(.7,.76);mu=.5;fc=vec3(.72);}
 else if(kd<6.5){a=vec2(.05,.36);b=vec2(.95,.93);mu=.33;fc=vec3(.66,.67,.67);}
 else{a=vec2(.26,.05);b=vec2(.74,.95);mu=0.;}
 float m=mix(bx(f,a,b,w),clamp((min(b.x,1.)-max(a.x,0.))*(b.y-a.y),0.,1.),fa);
 // 창틀과 창 깊이 그림자
 vec2 g=(f-a)/(b-a);float fm=0.;if(mu>0.){float q=abs(fract(g.x/mu+.5)-.5)*mu;fm=smoothstep(.022+w.x,.022,q);}vec2 e2=min(g,1.-g);fm=max(fm,smoothstep(.045+max(w.x,w.y),.045,min(e2.x*1.3,e2.y)));
 gl=mix(gl,fc,fm*(1.-fa)*step(.001,m));gl*=1.-.45*smoothstep(.80,1.,g.y)*(1.-fa);
 if(kd>5.5&&kd<6.5){float sl=smoothstep(.30,.33,f.y);diffuseColor.rgb=mix(diffuseColor.rgb*mix(.80,1.,step(.06,f.y)),diffuseColor.rgb,sl);}
 if(kd>6.5){diffuseColor.rgb*=.92+.1*step(.5,fract(c.x*.5));}
 if(kd>1.5&&kd<3.5)diffuseColor.rgb*=.9;
 diffuseColor.rgb=mix(diffuseColor.rgb,gl,m);}`)
  }
  return m
}
// 길·땅: 아스팔트, 보도블록, 풀, 물
const GK = `vec2 X=vP.xz;float D=distance(vP,cameraPosition),nk=clamp(1.-D/70.,0.,1.);vec3 gc=diffuseColor.rgb;
if(kd<.5)gc*=.85+.3*ns(X*.9);
else if(kd<1.5){gc*=.80+.22*ns(X*.14)+.16*ns(X*1.1)+(.30*hh(floor(X*55.))-.15)*nk;float cr=abs(ns(X*.21+ns(X*1.9)*.35)-.5);gc*=1.-.28*smoothstep(.007,.0,cr)*nk*step(.55,ns(X*.05));float pt=step(.80,ns(floor(X*vec2(.16,.11))+3.));gc*=1.-.13*pt;}
else if(kd<2.5){vec2 q=X*vec2(2.5,5.);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q),w=fwidth(q);float l=max(smoothstep(.05+w.x,.05,min(f.x,1.-f.x)),smoothstep(.07+w.y,.07,min(f.y,1.-f.y)));float fd=clamp(1.-max(w.x,w.y)*1.4,0.,1.);gc*=(.84+.24*ns(X*.3))*mix(1.,(.86+.26*hh(floor(q)))*(1.-.38*l),fd);}
else if(kd<3.5){float n=ns(X*.06),n2=ns(X*.9),n3=ns(X*9.);gc*=.62+.34*n+.24*n2+.34*n3*nk;gc=mix(gc,gc*vec3(1.35,1.18,.75),smoothstep(.55,.85,ns(X*.17))*.55);}
else if(kd<4.5){vec3 v=normalize(vP-cameraPosition);float rp=ns(X*.8+uT*.5)+ns(X*2.1-uT*.7)*.5;vec3 n=normalize(vec3((rp-.75)*.10,1.,(ns(X*.9-uT*.4)-.5)*.12));vec3 rf=reflect(v,n);float f=.05+.95*pow(1.-clamp(dot(-v,n),0.,1.),5.);gc=mix(gc*(.75+.3*ns(X*.02)),mix(vec3(.56,.63,.68),vec3(.20,.36,.56),clamp(rf.y*1.8,0.,1.)),clamp(f+.12,0.,1.));}
else if(kd<5.5)gc*=.75+.3*ns(X*.5)+.25*ns(X*6.)*nk;
else gc*=.72+.38*ns(X*3.)*(.6+.4*ns(X*19.));`
export const U = { uT: { value: 0 } }
export const layerMat = (bias) => { const m = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false }); m.onBeforeCompile = (s) => { s.uniforms.uT = U.uT; world(s, 'attribute float aK;flat varying float vK;', 'vK=aK;'); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n{float L=length(mvPosition.xyz);gl_Position=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.3,(${bias.toFixed(3)}*(1.+L*.05))/L)),1.);}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec3 vWN;flat varying float vK;uniform float uT;\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>\nfloat kd=vK;${GK}\ndiffuseColor.rgb=gc;`) }; m.customProgramCacheKey = () => 'layer' + bias; return m }
// 길이 없는 맨땅: 평지는 흙·콘크리트, 비탈은 숲
export function landMat(color) { const m = new T.MeshLambertMaterial({ color }); m.onBeforeCompile = (s) => { world(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;varying vec3 vWN;\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>\nvec2 X=vP.xz;float D=distance(vP,cameraPosition),nk=clamp(1.-D/70.,0.,1.);float sl=smoothstep(.992,.965,normalize(vWN).y);vec3 a=diffuseColor.rgb*(.74+.24*ns(X*.11)+.14*ns(X*1.3)+.14*hh(floor(X*30.))*nk);vec3 b=vec3(.085,.115,.045)*(.7+.6*ns(X*.09)+.5*ns(X*3.)*nk);diffuseColor.rgb=mix(a,b,sl);`) }; return m }
export function makeSky(r) {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;${NOISE}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*ns(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return s;}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 H=${hz(HAZE)};vec3 c=mix(H,vec3(.47,.64,.80),smoothstep(0.,.20,y));c=mix(c,vec3(.19,.37,.62),smoothstep(.12,.85,y));vec3 S=normalize(vec3(-.42,.74,.52));float g=max(dot(v,S),0.);c+=vec3(1.,.92,.78)*(pow(g,900.)*1.5+pow(g,24.)*.16+pow(g,4.)*.06);
if(v.y>.01){vec2 p=v.xz/(v.y+.14)*1.25;float q=fb(p+.6*fb(p*.7)),k=smoothstep(.50,.74,q)*smoothstep(.02,.20,v.y);float sh=smoothstep(.5,.95,fb(p+vec2(-.10,.12)+.6*fb(p*.7)));c=mix(c,mix(vec3(.97,.96,.94),vec3(.66,.70,.75),sh),k*.88);}
if(v.y<0.)c=mix(c,vec3(.74,.80,.85),smoothstep(0.,.25,-v.y));gl_FragColor=vec4(pow(min(c,vec3(1.2)),vec3(2.2)),1.);}` })
  const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(900, 48, 32), m)); const rt = new T.WebGLCubeRenderTarget(1024, { type: T.HalfFloatType, generateMipmaps: false }); const tm = r.toneMapping; r.toneMapping = T.NoToneMapping; new T.CubeCamera(1, 2000, rt).update(r, es)
  const gr = new T.Mesh(new T.CircleGeometry(850, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x5f5d58 })); gr.position.y = -20; es.add(gr); const env = new T.PMREMGenerator(r).fromScene(es, 0, 1, 2000).texture; r.toneMapping = tm; return { bg: rt.texture, env }
}
// 간판 그림판: 위 절반 한국어, 아래 절반 영어. 모두 지어낸 일반 이름
const KR = '약국,카페,김밥천지,행복부동산,미소치과,24시 편의점,헤어살롱,노래연습장,PC방,삼겹살,국밥집,분식나라,한빛내과,안경원,세탁소,꽃집,베이커리,치킨호프,당구장,태권도,영어학원,수학학원,피부과,한의원,정형외과,인쇄복사,휴대폰,문구점,만두가게,횟집,족발보쌈,감자탕,칼국수,초밥,곱창,돈까스,떡볶이,아이스크림,과일가게,정육점,철물점,열쇠도장,사진관,네일샵,요가,필라테스,헬스클럽,동물병원,소아과,이비인후과,안과의원,법무사,세무회계,중국집,파스타,브런치,와인바,맥주창고,커피볶는집,빵굼터,반찬가게,쌀국수,갈비명가,해장국'.split(',')
const EN = 'CAFE,MARKET,TACOS,LIQUOR,PHARMACY,VINTAGE,TATTOO,PIZZA,BURGERS,DINER,BAR & GRILL,LAUNDROMAT,BARBER,NAILS,RECORDS,BOOKS,SMOKE SHOP,DONUTS,SUSHI,RAMEN,THAI FOOD,BAKERY,JEWELRY,GIFTS,SOUVENIRS,TOURS,HOSTEL,MOTEL,PARKING,RENT A CAR,GYM,YOGA,DENTAL,OPTICAL,PET SHOP,FLOWERS,HARDWARE,ELECTRONICS,PHONE REPAIR,SHOES,WIGS,COSTUMES,COMICS,GUITARS,STUDIO,GALLERY,THEATER,COMEDY CLUB,LOUNGE,COCKTAILS,WINE,DELI,BAGELS,JUICE,ICE CREAM,SALON,SPA,BOUTIQUE,DENIM,SNEAKERS,THRIFT,GROCERY,COFFEE,NOODLES'.split(',')
export function signMat() { const c = document.createElement('canvas'); c.width = 2048; c.height = 2048; const g = c.getContext('2d'), BG = ['#1e3a63', '#7a1f1c', '#e8e4da', '#22352a', '#202124', '#c8402f', '#f0eee8', '#d9a21b', '#3a2a22', '#2c6a8a', '#efe7d3', '#1f5a3c'], FG = ['#fff', '#fff3d0', '#1d2a44', '#f2e6c0', '#ffd45a', '#fff', '#a3211b', '#2a1c0c', '#f0dcb8', '#fff', '#3b2b20', '#fff']; g.textAlign = 'center'; g.textBaseline = 'middle'
  for (let i = 0; i < 128; i++) { const x = i % 8 * 256, y = Math.floor(i / 8) * 64, en = i >= 64, t = (en ? EN : KR)[i % 64] || 'SHOP', k = (i * 7 + (i >> 3) * 5) % 12; g.fillStyle = BG[k]; g.fillRect(x, y, 256, 64); const q = g.createLinearGradient(0, y, 0, y + 64); q.addColorStop(0, 'rgba(255,255,255,.14)'); q.addColorStop(.5, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = q; g.fillRect(x, y, 256, 64); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; g.strokeRect(x + 1, y + 1, 254, 62); g.fillStyle = FG[k]; let fs = 42; g.font = `800 ${fs}px "Noto Sans KR","Malgun Gothic","Noto Sans CJK KR",sans-serif`; const w = g.measureText(t).width; if (w > 224) { fs = fs * 224 / w; g.font = `800 ${fs}px "Noto Sans KR","Malgun Gothic","Noto Sans CJK KR",sans-serif` } g.fillText(t, x + 128, y + 34) }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .12 }) }
