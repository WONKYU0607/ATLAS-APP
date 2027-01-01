import * as T from 'three';import{mat,add,box,loft,canvasTex}from'./util.js';
const glass=()=>new T.MeshStandardMaterial({color:0x3a5260,roughness:.07,metalness:.75,envMapIntensity:2});
const paint=c=>new T.MeshPhysicalMaterial({color:c,roughness:.38,metalness:.12,clearcoat:.9,clearcoatRoughness:.12});
const blk=mat(0x17191b,{roughness:.9}),chrome=mat(0xc9ced2,{metalness:.9,roughness:.25}),tire=mat(0x1b1c1e,{roughness:.95});
const head=mat(0xffffff,{emissive:0xfff3d6,emissiveIntensity:.9,roughness:.2}),tail=mat(0xc4161c,{emissive:0xd01018,emissiveIntensity:.8,roughness:.3});
function wheel(g,x,z,r,w=.24){const s=Math.sign(z);const c=new T.Group();c.position.set(x,r,z);
 add(c,new T.CylinderGeometry(r,r,w,20).rotateX(Math.PI/2),tire);add(c,new T.TorusGeometry(r-.045,.045,5,18),tire,0,0,s*w/2);
 add(c,new T.CylinderGeometry(r*.66,r*.66,.02,18).rotateX(Math.PI/2),mat(0x4a4f54,{metalness:.7,roughness:.4}),0,0,s*(w/2+.002));
 for(let i=0;i<5;i++){const b=add(c,box(r*.62,.065,.03),chrome,0,0,s*(w/2+.018));b.rotation.z=i*Math.PI*.4;b.translateX(r*.31)}
 add(c,new T.CylinderGeometry(.06,.06,.05,20).rotateX(Math.PI/2),chrome,0,0,s*(w/2+.02));c.userData.wheel={x,z,r};g.add(c);return c}
const plate=(t,bg='#f4f5f2')=>new T.MeshStandardMaterial({roughness:.5,map:canvasTex(256,64,(c,w,h)=>{c.fillStyle=bg;c.fillRect(0,0,w,h);c.strokeStyle='#222';c.lineWidth=3;c.strokeRect(4,4,w-8,h-8);c.fillStyle='#15181a';c.font='900 44px "Noto Sans CJK KR"';c.textAlign='center';c.textBaseline='middle';c.fillText(t,w/2,h/2+3)})});
// 차체 공통: 앞이 +x
export function car(type,color,num){const g=new T.Group();
 const S={sedan:{L:4.7,W:.92,hood:.98,tail:1.02,belt:1.0,roof:1.47,cab:[1.15,.35,-1.0,-1.85],r:.34,wb:[1.45,-1.38]},
  suv:{L:4.65,W:.95,hood:1.13,tail:1.2,belt:1.16,roof:1.74,cab:[1.2,.55,-1.55,-2.16],r:.39,wb:[1.45,-1.4]},
  hatch:{L:3.95,W:.9,hood:1.0,tail:1.1,belt:1.05,roof:1.57,cab:[1.25,.55,-1.15,-1.82],r:.35,wb:[1.27,-1.27]}}[type];
 const P=paint(color),h=S.L/2,lo=.24;
 add(g,loft([[-h,.5,S.tail-.12,S.W*.84,.05],[-h+.14,.32,S.tail-.02,S.W*.94,.06],[-h*.62,lo,S.tail+.01,S.W,.07],[-h*.2,lo,S.belt+.01,S.W,.07],[h*.25,lo,S.belt,S.W,.07],[h*.62,lo,S.hood-.015,S.W,.09],[h-.34,.25,S.hood-.05,S.W*.985,.09],[h-.07,.28,S.hood-.13,S.W*.93,.07],[h,.34,S.hood-.21,S.W*.87,.05]],5.5,{N:72,M:64}),P);
 const[a,b,c,d]=S.cab,q=S.belt-.06,tp=.2;
 // 유리 온실 + 지붕
 add(g,loft([[d,q,q+.06,S.W*.9,.06],[c-(c-d)*.25,q,S.roof-.16,S.W*.92,tp],[c,q,S.roof-.035,S.W*.93,tp],[(b+c)/2,q,S.roof-.01,S.W*.94,tp],[b,q,S.roof-.05,S.W*.93,tp],[b+(a-b)*.62,q,S.belt+(S.roof-S.belt)*.36,S.W*.92,tp*.6],[a,q,q+.06,S.W*.88,.05]],5,{N:60,M:56}),glass());
 const y0=S.roof-.075;add(g,loft([[c-.16,y0-.03,S.roof-.03,S.W*.72,.1],[c+.12,y0,S.roof+.012,S.W*.765,.1],[(b+c)/2,y0,S.roof+.03,S.W*.78,.1],[b-.08,y0,S.roof+.008,S.W*.765,.1],[b+.1,y0-.05,S.roof-.055,S.W*.72,.1]],4,{N:30,M:40}),P);
 for(const s of[1,-1]){ // 기둥, 손잡이, 거울, 문틈
  const mid=(b+c)/2+.1;const p=add(g,box(.09,S.roof-S.belt+.02,.03),blk,mid,(S.roof+S.belt)/2-.03,s*S.W*.855);p.rotation.x=-s*.3;
  for(const x of[mid+.72,mid-.28])add(g,new T.CapsuleGeometry(.016,.13,4,8).rotateZ(Math.PI/2),chrome,x,S.belt-.13,s*(S.W*.975));
  for(const x of[mid,mid+.98])add(g,box(.012,S.belt-.42,.01),blk,x,(S.belt+.38)/2,s*(S.W*.994));
  add(g,new T.SphereGeometry(.1,16,12).scale(.7,.65,1),P,b+.38,S.belt+.07,s*(S.W+.08));
  add(g,box(S.wb[0]-S.wb[1]-.85,.09,.03),blk,(S.wb[0]+S.wb[1])/2,.3,s*(S.W-.0));
  for(const x of S.wb){add(g,new T.CylinderGeometry(S.r+.075,S.r+.075,.02,40).rotateX(Math.PI/2),blk,x,S.r+.02,s*(S.W*.985));wheel(g,x,s*(S.W-.125),S.r)}
  // 등
  const hb=add(g,loft([[-.06,-.085,.085,.25,0],[.03,-.08,.08,.235,0]],5,{N:6,M:32}),blk,h-.035,S.hood-.335,s*S.W*.6);hb.rotation.y=-s*.2;const hl=add(g,loft([[-.05,-.05,.05,.2,0],[.045,-.042,.042,.185,0]],4,{N:6,M:32}),head,h-.026,S.hood-.325,s*S.W*.6);hl.rotation.y=-s*.2;
  const tl=add(g,box(.06,.1,.44),tail,-h+.03,S.tail-.25,s*S.W*.6);tl.rotation.y=s*.2}
 add(g,box(.05,.05,S.W*.62),blk,h-.012,S.hood-.33,0);add(g,box(.06,.17,S.W*1.2),blk,h-.025,.43,0);add(g,box(.03,.025,.9),tail,-h-.005,S.tail-.25,0);
 const pl=plate(num);add(g,box(.02,.115,.5),[pl,pl,blk,blk,blk,blk],h+.008,.46,0);add(g,box(.02,.115,.5),[pl,pl,blk,blk,blk,blk],-h-.01,.62,0);
 return g}
export function taxi(color=0xe8711a,num='서울 32 아'){const g=car('sedan',color,num);
 const m=mat(0xfdfbf0,{emissive:0xfff0c0,emissiveIntensity:.5,roughness:.4});
 const t=new T.MeshStandardMaterial({roughness:.5,map:canvasTex(256,80,(c,w,h)=>{c.fillStyle='#fffdf2';c.fillRect(0,0,w,h);c.fillStyle='#1b2a55';c.font='900 52px "Noto Sans CJK KR"';c.textAlign='center';c.textBaseline='middle';c.fillText('TAXI',w/2,h/2+4)})});
 add(g,box(.2,.17,.56),[t,t,m,m,m,m],-.25,1.59,0);return g}
export function bus(color=0x2c62b8,no='103',dest='잠실'){const g=new T.Group(),P=paint(color),L=10.6,h=L/2,W=1.24;
 const body=[[-h,.5,3.05,W*.95,.02],[-h+.12,.36,3.16,W,.02],[-h*.4,.34,3.18,W,.02],[h*.4,.34,3.18,W,.02],[h-.16,.36,3.16,W,.02],[h,.46,3.02,W*.94,.03]];
 add(g,loft(body,9,{N:40,M:72}),P);
 const G=glass();
 add(g,loft([[h-.3,1.18,2.55,W*.96,.02],[h-.1,1.18,2.58,W*.97,.02],[h+.03,1.22,2.55,W*.9,.02]],9,{N:16,M:56}),G);
 add(g,loft([[-h-.03,1.7,2.6,W*.84,.02],[-h+.1,1.66,2.66,W*.88,.02]],9,{N:8,M:56}),G);
 for(const s of[1,-1]){add(g,box(L-.9,1.12,.03),G,-.15,1.98,s*W*.992);
  for(let x=-h+1.3;x<h-.8;x+=1.45)add(g,box(.07,1.12,.02),blk,x,1.98,s*(W*.992+.014));
  add(g,box(L-.5,.07,.02),mat(0xf2f4f6),0,1.2,s*(W*.998));
  const mr=add(g,new T.CapsuleGeometry(.1,.26,6,12),blk,h+.16,2.3,s*(W+.13));const arm=add(g,box(.3,.05,.05),blk,h+.02,2.58,s*(W+.08));
  for(const x of[h-2.4,-h+2.7]){add(g,new T.CylinderGeometry(.6,.6,.02,40).rotateX(Math.PI/2),blk,x,.53,s*W*.999);wheel(g,x,s*(W-.13),.49,.28)}
  add(g,new T.SphereGeometry(.15,20,12).scale(.4,.75,1.25),head,h+.0,.82,s*.86);add(g,box(.05,.42,.14),tail,-h-.005,1.15,s*.98)}
 for(const x of[h-.95,-.4]){add(g,box(1.1,2.1,.04),G,x,1.5,W*.995);add(g,box(.05,2.1,.03),blk,x,1.5,W+.012);for(const d of[-.56,.56])add(g,box(.05,2.14,.03),mat(0xe8ecef),x+d,1.5,W+.01)}
 const led=new T.MeshStandardMaterial({emissive:0xffffff,emissiveIntensity:.9,roughness:.6});led.map=led.emissiveMap=canvasTex(512,80,(c,w,hh)=>{c.fillStyle='#0b0d0f';c.fillRect(0,0,w,hh);c.fillStyle='#ffb52e';c.font='900 58px "Noto Sans CJK KR"';c.textAlign='center';c.textBaseline='middle';c.fillText(no+'  '+dest,w/2,hh/2+4)});
 add(g,box(.05,.3,1.9),[led,led,blk,blk,blk,blk],h+.005,2.8,0);
 const big=canvasTex(256,128,(c,w,hh)=>{c.fillStyle='#fff';c.font='900 104px "Noto Sans CJK KR"';c.textAlign='center';c.textBaseline='middle';c.fillText(no,w/2,hh/2+8)});
 for(const s of[1,-1]){const o=add(g,new T.PlaneGeometry(1.1,.55),new T.MeshStandardMaterial({map:big,transparent:true,roughness:.6}),s>0?-3.9:3.1,.84,s*(W+.012));o.castShadow=false;if(s<0)o.rotation.y=Math.PI}
 add(g,box(.03,.12,1.5),blk,h+.01,.5,0);add(g,loft([[-2.6,3.1,3.4,.75,.1],[-2.3,3.1,3.45,.8,.1],[0,3.1,3.45,.8,.1],[.4,3.1,3.36,.75,.1]],6,{N:16,M:32}),mat(0xe9edf0));
 return g}

export function truck(color=0x3c5f8a,box_=1){const g=new T.Group(),P=paint(color),G=glass(),L=5.1,h=L/2,W=.87;
 add(g,loft([[.72,.55,1.35,W*.96,.03],[.8,.5,1.9,W,.06],[1.5,.48,1.98,W,.09],[2.1,.48,1.85,W,.10],[2.38,.48,1.25,W*.98,.05],[h,.52,1.05,W*.92,.03]],7,{N:30,M:44}),P);
 add(g,loft([[1.75,1.28,1.84,W*.97,.09],[2.2,1.24,1.72,W*.95,.1],[2.44,1.2,1.3,W*.9,.05]],7,{N:16,M:40}),G);for(const s of[1,-1]){add(g,box(.95,.5,.03),G,1.42,1.56,s*W*.955);add(g,new T.SphereGeometry(.1,10,8).scale(.5,1.3,1),blk,2.2,1.5,s*(W+.12));const hl=add(g,box(.05,.17,.3),head,h-.02,.86,s*W*.66);add(g,box(.05,.2,.16),tail,-h-.01,.78,s*W*.86);for(const x of[1.72,-1.45])wheel(g,x,s*(W-.12),.33,.2)}
 add(g,box(3.3,.16,W*2),blk,-.92,.72,0);if(box_)add(g,box(3.2,1.65,W*2.06),mat(0xdcdad4,{roughness:.6}),-.95,1.63,0);else{for(const s of[1,-1])add(g,box(3.2,.36,.05),P,-.95,.98,s*W);add(g,box(.05,.36,W*2),P,-2.54,.98,0);add(g,box(1.1,.6,1.1),mat(0x8a6c45),-.6,1.1,.1);add(g,box(.9,.45,.8),mat(0x9b8a70),-1.7,1.03,-.2)}
 add(g,box(.05,.14,W*1.5),blk,h-.01,.6,0);return g}
export function van(color=0xe9e9e6){const g=new T.Group(),P=paint(color),G=glass(),h=2.5,W=.97;
 add(g,loft([[-h,.5,1.9,W*.94,.05],[-h+.12,.34,1.98,W,.07],[0,.32,2.02,W,.08],[1.1,.32,1.98,W,.1],[1.75,.32,1.5,W,.1],[2.2,.34,1.14,W*.97,.07],[h,.4,.92,W*.88,.05]],6,{N:50,M:48}),P);
 add(g,loft([[1.1,1.16,1.9,W*.95,.1],[1.5,1.14,1.66,W*.95,.1],[1.95,1.12,1.3,W*.9,.06]],6,{N:16,M:40}),G);for(const s of[1,-1]){add(g,box(2.9,.5,.03),G,-.55,1.5,s*W*.965);for(const x of[-1.5,-.3,.7])add(g,box(.06,.5,.03),P,x,1.5,s*W*.975);add(g,new T.SphereGeometry(.11,10,8).scale(.6,.8,1),P,1.35,1.2,s*(W+.1));add(g,box(.06,.14,.34),head,h-.09,.84,s*W*.64);add(g,box(.05,.42,.14),tail,-h-.005,1.15,s*W*.84);for(const x of[1.6,-1.5])wheel(g,x,s*(W-.12),.36,.22)}
 add(g,box(.05,.16,W*1.3),blk,h-.02,.55,0);return g}
