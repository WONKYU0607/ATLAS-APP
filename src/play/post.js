// 화면 마무리: 장면은 빛의 세기 그대로(리니어, HalfFloat) 그려 두고, 색 변환은 맨 마지막에 한 번만 한다
// 순서: 장면 → 주변 그늘(SSAO) → 번짐(Bloom) → 초점·톤 매핑·sRGB·필름 입자
import * as T from 'three'
const VS = 'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}'
const tri = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); return g }
const DEPTH = `uniform highp sampler2D tD;uniform vec2 nf;uniform vec2 pr;float vz(vec2 u){float d=texture2D(tD,u).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}`
const AO = `precision highp float;varying vec2 q;${DEPTH}uniform vec2 px;
vec3 vp(vec2 u,float z){return vec3((u*2.-1.)*pr*z,-z);}
// 깊이는 점마다 하나뿐이라, 자리를 점 한가운데로 맞춰야 비스듬한 면에 줄무늬가 생기지 않는다
vec2 sn(vec2 u){return(floor(u/px)+.5)*px;}
void main(){vec2 q0=sn(q);float z=vz(q0);if(z>110.){gl_FragColor=vec4(1.,1.,0.,1.);return;}vec3 p=vp(q0,z);
vec3 a=vp(q0+vec2(px.x,0.),vz(q0+vec2(px.x,0.)))-p,b=p-vp(q0-vec2(px.x,0.),vz(q0-vec2(px.x,0.))),c=vp(q0+vec2(0.,px.y),vz(q0+vec2(0.,px.y)))-p,d=p-vp(q0-vec2(0.,px.y),vz(q0-vec2(0.,px.y)));
vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
float R=mix(.9,2.6,smoothstep(8.,70.,z)),sr=min(.22,R/(z*pr.y*2.)),rot=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,o=0.;
for(int i=0;i<11;i++){float k=(float(i)+.5)/11.,an=rot+float(i)*2.3999632;vec2 u=sn(q0+vec2(cos(an)*pr.y/pr.x,sin(an))*sr*sqrt(k)*k);if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;vec3 v=vp(u,vz(u))-p;float l=dot(v,v);o+=max(0.,dot(v,n)-.02-z*.0016)/(l+.03)*max(0.,1.-l/(R*R))*R;}
float ao=pow(clamp(1.-o*.25,0.,1.),1.5);gl_FragColor=vec4(mix(ao,1.,smoothstep(70.,110.,z)),clamp(z/110.,0.,1.),0.,1.);}`
const AOB = `varying vec2 q;uniform sampler2D t;uniform vec2 d;void main(){vec2 c=texture2D(t,q).rg;float s=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 e=texture2D(t,q+d*float(i)).rg;float k=exp(-float(i*i)*.11)*max(0.,1.-abs(e.g-c.g)/(.0035+c.g*.05));s+=e.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`
const DOWN = `varying vec2 q;uniform sampler2D t;uniform vec2 d;uniform float first;vec3 S(vec2 o){vec3 c=texture2D(t,q+o*d).rgb;return first>.5?min(c,vec3(14.)):c;}float W(vec3 c){return first>.5?1./(1.+max(c.r,max(c.g,c.b))):1.;}
void main(){vec3 a=S(vec2(-1.,-1.)),b=S(vec2(1.,-1.)),c=S(vec2(-1.,1.)),e=S(vec2(1.,1.)),f=S(vec2(0.));float A=W(a),B=W(b),C=W(c),E=W(e),F=W(f)*2.;gl_FragColor=vec4((a*A+b*B+c*C+e*E+f*F)/(A+B+C+E+F),1.);}`
const UP = `varying vec2 q;uniform sampler2D t,u;uniform vec2 d;uniform float k;void main(){vec3 s=texture2D(u,q).rgb*4.;s+=(texture2D(u,q+vec2(d.x,0.)).rgb+texture2D(u,q-vec2(d.x,0.)).rgb+texture2D(u,q+vec2(0.,d.y)).rgb+texture2D(u,q-vec2(0.,d.y)).rgb)*2.;s+=texture2D(u,q+d).rgb+texture2D(u,q-d).rgb+texture2D(u,q+vec2(d.x,-d.y)).rgb+texture2D(u,q+vec2(-d.x,d.y)).rgb;gl_FragColor=vec4(mix(texture2D(t,q).rgb,s/16.,k),1.);}`
const OUT = `precision highp float;varying vec2 q;${DEPTH}uniform sampler2D tC,tA,tB,tS;uniform float ao,bl,dof,seed;
float h(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
void main(){vec3 c=texture2D(tC,q).rgb;
if(dof>.5){float z=vz(q);float f=smoothstep(260.,900.,z)*.42*step(z,7000.)+smoothstep(1.5,.55,z)*.85;if(f>.003)c=mix(c,texture2D(tS,q).rgb,f);}
if(ao>.5){float a=texture2D(tA,q).r,l=dot(c,vec3(.3,.6,.1));a=mix(a,1.,smoothstep(.35,1.5,l)*.55);c*=mix(vec3(a),vec3(1.),vec3(.06,.03,0.)*(1.-a));}
if(bl>.5)c=mix(c,texture2D(tB,q).rgb,.055);
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
float g=h(gl_FragCoord.xy+seed*vec2(37.,17.))+h(gl_FragCoord.xy*1.37+seed*vec2(11.,53.))-1.;float y=dot(gl_FragColor.rgb,vec3(.3,.6,.1));gl_FragColor.rgb+=g*.016*(1.-.6*y);}`
export class Post {
  // level 2: 전부 · 1: 주변 그늘과 초점 빼기 · 0: 색 변환만
  constructor(r) { this.r = r; this.level = 2; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new T.Scene(); this.q = new T.Mesh(tri(), null); this.q.frustumCulled = false; this.sc.add(this.q); const m = (f, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false }), v = () => new T.Vector2(), D = () => ({ tD: null, nf: v(), pr: v() }); this.mA = m(AO, { ...D(), px: v() }); this.mB = m(AOB, { t: null, d: v() }); this.mD = m(DOWN, { t: null, d: v(), first: 0 }); this.mU = m(UP, { t: null, u: null, d: v(), k: .5 }); this.mO = m(OUT, { ...D(), tC: null, tA: null, tB: null, tS: null, ao: 0, bl: 0, dof: 0, seed: 0 }); this.n = 0 }
  rt(w, h, type, fmt = T.RGBAFormat) { return new T.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type, format: fmt, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }) }
  size(w, h) { if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.free(); const d = new T.DepthTexture(w, h, T.UnsignedInt248Type); d.format = T.DepthStencilFormat; d.minFilter = d.magFilter = T.NearestFilter; this.main = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4, depthBuffer: true, stencilBuffer: true, depthTexture: d, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); const a = w >> 1, b = h >> 1; this.a0 = this.rt(a, b, T.UnsignedByteType, T.RGFormat); this.a1 = this.rt(a, b, T.UnsignedByteType, T.RGFormat); this.dn = []; this.up = []; for (let i = 0, x = a, y = b; i < 6 && y > 6; i++, x >>= 1, y >>= 1) { this.dn.push(this.rt(x, y, T.HalfFloatType)); this.up.push(this.rt(x, y, T.HalfFloatType)) } }
  free() { for (const t of [this.main, this.a0, this.a1, ...(this.dn || []), ...(this.up || [])]) { t?.depthTexture?.dispose(); t?.dispose() } }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam) }
  finish(cam, dof) { const r = this.r, au = r.shadowMap.needsUpdate, L = this.level, M = this.main, dep = (u) => { u.tD.value = M.depthTexture; u.nf.value.set(cam.near, cam.far); const t = Math.tan(cam.fov * Math.PI / 360); u.pr.value.set(t * cam.aspect, t) }; r.shadowMap.needsUpdate = false; const O = this.mO.uniforms; dep(O)
    if (L > 1) { const u = this.mA.uniforms, b = this.mB.uniforms; dep(u); u.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mA, this.a0); b.t.value = this.a0.texture; b.d.value.set(1.2 / this.a0.width, 0); this.pass(this.mB, this.a1); b.t.value = this.a1.texture; b.d.value.set(0, 1.2 / this.a0.height); this.pass(this.mB, this.a0); O.tA.value = this.a0.texture }
    if (L > 0) { const d = this.mD.uniforms, u = this.mU.uniforms, n = this.dn.length; let s = M.texture, sw = this.w, sh = this.h; for (let i = 0; i < n; i++) { d.t.value = s; d.d.value.set(1 / sw, 1 / sh); d.first.value = i ? 0 : 1; this.pass(this.mD, this.dn[i]); s = this.dn[i].texture; sw = this.dn[i].width; sh = this.dn[i].height } let prev = this.dn[n - 1]; for (let i = n - 2; i >= 0; i--) { u.t.value = this.dn[i].texture; u.u.value = prev.texture; u.d.value.set(1 / prev.width, 1 / prev.height); u.k.value = .62; this.pass(this.mU, this.up[i]); prev = this.up[i] } O.tB.value = prev.texture; O.tS.value = this.dn[Math.min(1, n - 1)].texture }
    O.tC.value = M.texture; O.ao.value = L > 1 ? 1 : 0; O.bl.value = L > 0 ? 1 : 0; O.dof.value = L > 1 && dof ? 1 : 0; O.seed.value = ++this.n % 61; this.pass(this.mO, null); r.shadowMap.needsUpdate = au }
}
