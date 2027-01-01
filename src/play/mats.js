import * as T from 'three'
// 건물 벽: 창문을 그림 파일 없이 셰이더로 그린다 (칸 번호 = 창문 번호)
export function wallMat() {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS;attribute vec2 aU;varying vec2 vW;flat varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=aU;vS=aS;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vW;flat varying float vS;
float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float bx(vec2 f,vec2 a,vec2 b,vec2 w){vec2 l=smoothstep(a-w,a+w,f),r=1.-smoothstep(b-w,b+w,f);return l.x*l.y*r.x*r.y;}`).replace('#include <color_fragment>', `#include <color_fragment>
float kd=floor(vS/100.+.001),sd=floor(mod(vS,100.)+.5);
if(kd>.5){vec2 c=floor(vW),f=vW-c,w=max(fwidth(vW)*.75,vec2(.004));vec2 a,b;
 if(kd<1.5){a=vec2(.2,.24);b=vec2(.8,.78);}else if(kd<2.5){a=vec2(-.2,.3);b=vec2(1.2,.8);}else if(kd<3.5){a=vec2(.05,.07);b=vec2(.95,.93);}else if(kd<4.5){a=vec2(.05,.06);b=vec2(.95,.72);}else{a=vec2(.3,.3);b=vec2(.7,.76);}
 float far=clamp(max(w.x,w.y)*1.7-.25,0.,1.);float m=mix(bx(f,a,b,w),(min(b.x,1.)-max(a.x,0.))*(b.y-a.y),far);
 float r=hh(c+sd);vec3 g=mix(vec3(.045,.085,.12),vec3(.30,.44,.54),clamp(f.y*.55+r*.4,0.,1.));g=mix(g,vec3(.17,.26,.33),far);
 if(r>.9&&kd<3.5)g=mix(g,vec3(.85,.62,.30),.75*(1.-far));
 if(kd>3.5&&kd<4.5){g=mix(vec3(.05,.07,.09),vec3(.42,.36,.27),step(.45,r)*.6);float aw=smoothstep(.76-w.y,.76+w.y,f.y);vec3 ac=.5+.32*cos(6.283*(hh(vec2(c.x,sd))+vec3(0.,.33,.67)));diffuseColor.rgb=mix(diffuseColor.rgb,mix(ac*.42,diffuseColor.rgb,step(.62,hh(vec2(sd,c.x)))),aw*(1.-far*.6));}
 if(kd>1.5&&kd<2.5){float md=smoothstep(.03+w.x,.03,min(f.x,1.-f.x))*(1.-far);g=mix(g,diffuseColor.rgb*.8,md);}
 diffuseColor.rgb=mix(diffuseColor.rgb,g,m);}`)
  }
  return m
}
export const flatMat = (o) => { const m = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false, depthTest: false, ...o }); return m }
export function makeSky(r) {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(.93,.86,.78),vec3(.50,.73,.90),smoothstep(0.,.24,y));c=mix(c,vec3(.20,.44,.76),smoothstep(.2,.9,y));if(v.y<0.)c=mix(c,vec3(.74,.84,.91),smoothstep(0.,.25,-v.y));vec2 p=v.xz/(abs(v.y)+.18)*1.6;float q=n(p)*.5+n(p*2.1)*.25+n(p*4.3)*.13+n(p*9.)*.07;c=mix(c,vec3(1.,.96,.9),smoothstep(.5,.68,q)*smoothstep(.02,.2,v.y)*.8);gl_FragColor=vec4(pow(c,vec3(2.2))*1.15,1.);}` })
  const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(900, 32, 20), m)); const rt = new T.WebGLCubeRenderTarget(1024, { type: T.HalfFloatType, generateMipmaps: false }); const tm = r.toneMapping; r.toneMapping = T.NoToneMapping; new T.CubeCamera(1, 2000, rt).update(r, es)
  const gr = new T.Mesh(new T.CircleGeometry(850, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x8d877c })); gr.position.y = -20; es.add(gr); const env = new T.PMREMGenerator(r).fromScene(es, 0, 1, 2000).texture; r.toneMapping = tm; return { bg: rt.texture, env }
}
