import * as T from 'three';import{mat,add,box,limb,loft,grid,Q}from'./util.js';
const S=(r,a=1,b=1,c=1)=>(Q.v<.5?new T.SphereGeometry(r,r>.1?12:6,r>.1?9:5):new T.SphereGeometry(r,18,13)).scale(a,b,c);
const skin=mat(0xf0c3a0,{roughness:.62});
// 얼굴은 +z 를 본다. 키 약 1.75
function headG(hair,o={}){const h=new T.Group();h.userData.part='head';const k=o.skin||skin,H=mat(hair,{roughness:.6});
 const geo=S(.125,.93,1.12,1);const p=geo.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);if(y<0){const t=-y/.14;p.setX(i,p.getX(i)*(1-.26*t*t));p.setZ(i,p.getZ(i)*(1-.12*t)+.012*t)}}geo.computeVertexNormals();add(h,geo,k);
 for(const s of[1,-1]){add(h,S(.026,.5,1,.75),k,s*.116,-.01,-.005);
  add(h,S(.0185,.82,1.18,.45),mat(0x2a1a14,{roughness:.15}),s*.045,.002,.1135);add(h,S(.0052),mat(0xffffff,{emissive:0xffffff,emissiveIntensity:.5}),s*.045+.006,.011,.122);
  const b=add(h,new T.CapsuleGeometry(.0042,.032,Q.v<.5?1:4,Q.v<.5?4:8).rotateZ(Math.PI/2),H,s*.046,.04,.1165);b.rotation.set(0,s*.3,-s*.1);
  add(h,S(.02,1,.6,.3),mat(0xf09b84,{transparent:true,opacity:.4}),s*.066,-.038,.098)}
 add(h,S(.014,.85,.9,1),k,0,-.022,.124);
 const m=add(h,new T.TorusGeometry(.022,.0035,Q.v<.5?3:8,Q.v<.5?6:20,Math.PI*.7),mat(0xb0564a),0,-.046,.1175);m.rotation.z=Math.PI*1.15;m.castShadow=false;
 add(h,limb([[0,-.2,-.012],[0,-.09,-.01]],[.052,.05],{open:1}),k);
 return{h,H}}
const shell=(r,a,b,c,t0,t1,p0=0,p1=Math.PI*2)=>new T.SphereGeometry(r,48,30,p0,p1,t0,t1).scale(a,b,c);
// 머리카락 : 방향마다 내려오는 길이가 다른 껍질
const hairShell=(H,len,r=.134,sy=1.1,tex=.006)=>{const f=(i,j)=>{const a=(j-.5)*Math.PI*2,L=len(a),out=i>.86?(i-.86)/.14:0,t=L*Math.min(1,i/.86);const q=r*(1+tex/.134*Math.sin(a*19+t*2)*Math.min(1,t*1.4))*(1-.16*out);return[Math.sin(t)*Math.sin(a)*q*.97,Math.cos(t)*q*sy,Math.sin(t)*Math.cos(a)*q*1.05]};return new T.Mesh(grid(Q.v<.5?10:18,Q.v<.5?28:64,f),mat(H.color.getHex(),{roughness:.6,side:T.DoubleSide}))};
const sm=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function shortHair(h,H,cap){const m=hairShell(H,a=>{const A=Math.abs(a);return 1.16+.05*Math.sin(a*9+.6)+.07*Math.sin(a*4+1.2)+.42*sm(.85,1.15,A)-.16*sm(1.3,1.6,A)+.62*sm(1.75,2.2,A)},cap?.134:.143,cap?1.1:1.16,cap?.001:.007);m.castShadow=m.receiveShadow=true;m.position.set(0,.012,-.008);h.add(m);
 if(0){for(let i=0;i<7;i++){const t=(i-3)/3;const o=add(h,limb([[t*.05+.02,.155,-.02],[t*.085,.158-Math.abs(t)*.02,.055],[t*.105-.012,.108-Math.abs(t)*.02,.122-Math.abs(t)*.03]],[.022,.036,.012],{cap:.16,sz:.7}),H)}}}
function hand(g,x,y,z,s,k=skin){add(g,S(.044,.72,1.1,.9),k,x,y,z);add(g,limb([[x+s*.0,y+.01,z+.03],[x-s*.008,y-.03,z+.045]],[.014,.012]),k);add(g,limb([[x,y-.02,z],[x-s*.006,y-.075,z+.014]],[.034,.02],{sx:.65}),k)}
function shoe(g,x,z,c,sole=0xf6f6f4){add(g,loft([[-.1,.03,.1,.036,.1],[-.07,.025,.125,.048,.15],[.0,.025,.125,.05,.25],[.08,.025,.085,.055,.2],[.15,.025,.065,.05,.2],[.175,.03,.05,.035,.1]],3.2,{N:24,M:28}).rotateY(-Math.PI/2),mat(c,{roughness:.6}),x,0,z);
 add(g,loft([[-.108,.0,.034,.042,0],[-.06,0,.036,.055,0],[.08,0,.036,.061,0],[.15,0,.036,.055,0],[.183,.004,.034,.038,0]],3,{N:20,M:24}).rotateY(-Math.PI/2),mat(sole),x,0,z)}
const mark=(g,n,part)=>{for(let i=n;i<g.children.length;i++)g.children[i].userData.part=part};
function legs(g,c,o={}){const m=mat(c,{roughness:.88});for(const s of[1,-1]){const n0=g.children.length;const z=s*(o.step??.0);add(g,limb([[s*.085,.92,0],[s*.1,.52,z*.5+.02],[s*.105,.1,z]],o.r||[.102,.082,.07],{open:1}),m);add(g,new T.TorusGeometry((o.r||[0,0,.07])[2]*.98,.012,Q.v<.5?4:8,Q.v<.5?10:28).rotateX(Math.PI/2),mat(o.cuff??c),s*.105,.105,z);shoe(g,s*.108,z+.01,o.shoe??0xffffff,o.sole);mark(g,n0,s>0?'legL':'legR')}
 add(g,loft([[.86,-.07,.07,.07,0],[.9,-.14,.14,.1,0],[.95,-.165,.165,.113,0],[1.0,-.15,.15,.11,0]],2.6,{up:1,N:16}),m)}
function torso(g,m,o={}){const w=o.w||1;add(g,loft([[o.y0??.93,-.175*w,.175*w,.128,0],[1.0,-.178*w,.178*w,.13,0],[1.15,-.172*w,.172*w,.122,0],[1.3,-.19*w,.19*w,.122,0],[1.4,-.185*w,.185*w,.108,0],[1.455,-.125*w,.125*w,.082,0],[1.485,-.07,.07,.062,0]],2.5,{up:1,N:44,M:44}),m)}
function arm(g,m,s,p,r=[.066,.06,.05],cuff){r=[r[0]*.85,r[0]*1.04,r[1],r[2]];const n0=g.children.length;add(g,limb(p.map(([x,y,z])=>[s*x,y,z]),r,{cap:.14,n:44}),m);const e=p[p.length-1];if(cuff)add(g,S(.05,1,.7,1),cuff,s*e[0],e[1]+.005,e[2]);hand(g,s*(e[0]+.004),e[1]-.05,e[2]+.01,s);mark(g,n0,s>0?'armL':'armR')}
const DOWN=[[.135,1.385,0],[.205,1.33,-.004],[.238,1.17,-.012],[.262,.98,.035]];
export function traveler(){const g=new T.Group(),H=mat(0x9a7a3c,{roughness:.9}),N=mat(0x24344f,{roughness:.85});
 legs(g,0x34404f,{cuff:0x46556a,step:0,shoe:0xd9d7d1,sole:0xb9b6ae});torso(g,H,{w:1.05});
 add(g,loft([[.9,-.17,.17,.12,0],[.925,-.183,.183,.134,0],[.965,-.183,.183,.134,0],[.985,-.175,.175,.128,0]],2.5,{up:1,N:16}),mat(0x86692f));
 add(g,loft([[1.01,-.11,.11,.02,0],[1.03,-.12,.12,.025,0],[1.13,-.09,.09,.025,0],[1.15,-.07,.07,.02,0]],4,{up:1,N:14}),mat(0x8d7036),0,0,.118);
 for(const s of[1,-1]){arm(g,H,s,DOWN,[.073,.064,.052],mat(0x86692f));add(g,limb([[s*.045,1.425,.085],[s*.05,1.34,.128],[s*.047,1.26,.136]],[.006,.006,.008]),mat(0xffffff));
  add(g,limb([[s*.1,1.46,-.07],[s*.12,1.462,.03],[s*.128,1.38,.108],[s*.14,1.2,.12],[s*.16,1.06,.06],[s*.13,1.03,-.1]],[.022,.024,.022,.02,.018,.018],{sx:1.1,sz:.55}),N)}
 add(g,limb([[-.1,1.4,-.06],[0,1.455,-.115],[.1,1.4,-.06]],[.05,.066,.05]),mat(0x8f7239));add(g,new T.TorusGeometry(.078,.026,12,32).scale(1,.9,1).rotateX(Math.PI/2+.25),H,0,1.475,.0);
 const B=mat(0x2e4a45,{roughness:.85});add(g,loft([[.98,-.14,.14,.085,0],[1.02,-.158,.158,.105,0],[1.25,-.158,.158,.108,0],[1.4,-.14,.14,.09,0],[1.46,-.09,.09,.055,0]],3.4,{up:1,N:30}),B,0,0,-.215);
 add(g,loft([[1.02,-.11,.11,.03,0],[1.04,-.12,.12,.042,0],[1.16,-.12,.12,.042,0],[1.19,-.1,.1,.03,0]],3.6,{up:1,N:16}),mat(0x38564f),0,0,-.325);add(g,box(.18,.008,.01),mat(0xf2b632),0,1.165,-.366);
 const{h,H:hr}=headG(0x2b201b);h.position.set(0,1.635,.012);shortHair(h,hr,1);
 const c=mat(0x6d2f2b,{roughness:.9});add(h,shell(.147,.99,1.04,1.07,0,1.42),c,0,.04,-.012);add(h,S(.012),c,0,.19,-.012);
 add(h,grid(5,12,(i,j)=>{const a=(j-.5)*1.75,r=.135+i*.085*Math.cos(a*.8);return[Math.sin(a)*r*.98,.062-i*.02-Math.pow(Math.abs(j-.5)*2,2)*.012,Math.cos(a)*r*1.05-.008]}),mat(0x61302c,{side:T.DoubleSide,roughness:.85}));
 h.scale.setScalar(1.13);h.position.y+=.02;g.add(h);return g}
export function hanbok(){const g=new T.Group(),J=mat(0xfdf4ec,{roughness:.6}),C=new T.MeshStandardMaterial({color:0xd8607c,roughness:.55,side:T.DoubleSide});
 add(g,grid(40,120,(i,j)=>{const a=j*Math.PI*2;const t=i;const r=.135+.37*Math.pow(t,.72)-.03*Math.pow(t,6);const f=1+.045*t*Math.sin(a*16)+.015*t*Math.sin(a*7+1);return[Math.cos(a)*r*f,1.3-t*1.26,Math.sin(a)*r*f*.93]}),C);
 add(g,grid(4,120,(i,j)=>{const a=j*Math.PI*2,t=.905+i*.06,r=.139+.37*Math.pow(t,.72)-.03*Math.pow(t,6),f=1+.045*t*Math.sin(a*16)+.015*t*Math.sin(a*7+1);return[Math.cos(a)*r*f,1.3-t*1.26,Math.sin(a)*r*f*.93]}),mat(0xe8c26a,{roughness:.5,metalness:.25,side:T.DoubleSide}));
 add(g,loft([[1.21,-.16,.16,.125,0],[1.25,-.165,.165,.128,0],[1.33,-.175,.175,.122,0],[1.4,-.165,.165,.105,0],[1.45,-.11,.11,.08,0],[1.485,-.06,.06,.058,0]],2.4,{up:1,N:30}),J);
 const R=mat(0xa52a45,{roughness:.5});
 for(const s of[1,-1]){add(g,limb([[s*.12,1.385,0],[s*.19,1.33,0],[s*.232,1.19,.03],[s*.175,1.06,.165],[s*.06,1.04,.225]],[.05,.07,.085,.094,.058],{cap:.12,n:50}),J);add(g,limb([[s*.085,1.04,.212],[s*.05,1.04,.229]],[.063,.06],{cap:.02}),R);hand(g,s*.022,1.045,.238,s);
  add(g,limb([[s*.05,1.49,.02],[s*.045,1.43,.088],[-s*.02,1.34,.126]],[.013,.014,.012],{sz:.7}),s>0?mat(0xffffff):R)}
 add(g,limb([[.0,1.31,.13],[.03,1.2,.165],[.04,.98,.3],[.05,.66,.395]],[.014,.02,.022,.02],{sz:.35}),R);add(g,limb([[-.005,1.31,.13],[-.01,1.2,.17],[-.0,.98,.315],[0,.78,.372]],[.014,.02,.022,.02],{sz:.35}),R);add(g,S(.026,1.3,.8,.7),R,0,1.312,.134);
 for(const s of[1,-1])shoe(g,s*.07,.28,0xe8c26a,0xffffff);
 const{h,H}=headG(0x211815);h.position.set(0,1.635,.012);{const m=hairShell(H,a=>{const A=Math.abs(a);return .78+.62*sm(.12,1.05,A)+.3*sm(1.05,1.5,A)+.45*sm(1.7,2.3,A)},.135,1.12,.002);m.castShadow=m.receiveShadow=true;m.position.set(0,.012,-.01);h.add(m)}
 add(h,limb([[0,-.02,-.14],[.0,-.12,-.165],[.01,-.3,-.15],[.0,-.46,-.16],[0,-.56,-.17]],[.04,.038,.032,.024,.012]),H);for(const s of[1,-1])add(h,S(.03,1.3,.8,.6),R,s*.035,-.47,-.178);
 add(h,S(.016,1.2,1,.6),mat(0xe8c26a,{metalness:.5,roughness:.3}),0,.122,.1);h.scale.setScalar(1.13);h.position.y+=.02;g.add(h);return g}
export function street(){const g=new T.Group(),J=mat(0x2b2f36,{roughness:.55}),W=mat(0xf3f1ec);
 legs(g,0xb9ad94,{r:[.115,.108,.092],step:-.07,shoe:0x23262b,sole:0xf3f3f0});torso(g,W,{w:.98});
 for(const s of[1,-1]){add(g,loft([[.96,-.075,.075,.136,0],[1.0,-.08,.08,.142,0],[1.15,-.078,.078,.138,0],[1.3,-.085,.085,.138,0],[1.41,-.08,.08,.118,0],[1.46,-.05,.05,.085,0]],3,{up:1,N:30}),J,s*.122,0,-.004);arm(g,J,s,DOWN,[.082,.076,.06],mat(0x4a5059));
  add(g,limb([[s*.055,1.47,.05],[s*.075,1.41,.102],[s*.055,1.33,.135]],[.02,.028,.01],{sz:.6}),mat(0x3a3f48))}
 add(g,limb([[-.09,1.46,-.05],[0,1.5,-.075],[.09,1.46,-.05]],[.022,.028,.022]),mat(0x3a3f48));
 const K=mat(0x4fa3a5);add(g,limb([[-.13,1.47,-.03],[-.05,1.3,.145],[.08,1.1,.155],[.19,.99,.07]],[.014,.014,.014,.014],{sz:.5}),K);add(g,loft([[.86,-.09,.09,.045,0],[.89,-.1,.1,.055,0],[1.0,-.1,.1,.055,0],[1.03,-.085,.085,.045,0]],3.5,{up:1,N:16}),K,.215,.02,.1,0,.9);
 const{h,H}=headG(0x5a3a28,{skin:mat(0xe3ad86,{roughness:.62})});h.position.set(0,1.64,.012);shortHair(h,H);
 const gl=mat(0x1a1c1f,{roughness:.3});for(const s of[1,-1]){add(h,new T.TorusGeometry(.03,.0042,8,28),gl,s*.045,.002,.128,0,s*.16);add(h,limb([[s*.075,.006,.118],[s*.118,.008,.02]],[.0035,.0035]),gl)}add(h,limb([[-.016,.006,.134],[.016,.006,.134]],[.0035,.0035]),gl);
 h.scale.setScalar(1.13);h.position.y+=.02;g.add(h);return g}

// 길 가는 사람들: 옷·머리·피부를 바꿔 가며 만든다
export function citizen(o){const g=new T.Group(),t=mat(o.top,{roughness:.9}),k=mat(o.skin,{roughness:.65});legs(g,o.bot,{r:o.slim?[.092,.07,.055]:[.106,.09,.076],step:0,shoe:o.shoe,sole:o.sole??0xd8d5cd});torso(g,t,{w:o.slim?.9:1,y0:o.coat?.72:.93});
 if(o.coat)add(g,loft([[.58,-.2,.2,.15,0],[.75,-.185,.185,.14,0],[.95,-.18,.18,.135,0],[1.05,-.175,.175,.13,0]],2.6,{up:1,N:16}),t);
 if(o.skirt)add(g,loft([[.5,-.21,.21,.16,0],[.7,-.19,.19,.145,0],[.95,-.165,.165,.12,0]],2.4,{up:1,N:14}),mat(o.bot));
 for(const s of[1,-1])arm(g,t,s,DOWN,o.slim?[.056,.05,.042]:[.068,.06,.05]);
 if(o.inner)add(g,loft([[1.0,-.05,.05,.02,0],[1.25,-.05,.05,.02,0],[1.44,-.035,.035,.02,0]],4,{up:1,N:8}),mat(o.inner),0,0,.112);
 if(o.bag){const b=mat(o.bag);add(g,loft([[1.0,-.13,.13,.07,0],[1.03,-.15,.15,.09,0],[1.35,-.14,.14,.09,0],[1.42,-.1,.1,.05,0]],3.4,{up:1,N:14}),b,0,0,-.19)}
 const{h,H}=headG(o.hair,{skin:k});h.position.set(0,1.63,.01);if(o.long){const m=hairShell(H,a=>{const A=Math.abs(a);return .95+.5*sm(.3,1.05,A)+1.05*sm(1.1,1.9,A)},.138,1.14,.004);m.castShadow=true;m.position.set(0,.008,-.012);h.add(m);add(h,limb([[0,.02,-.1],[0,-.12,-.12],[0,-.27,-.11]],[.1,.1,.06],{sz:.5}),H)}else shortHair(h,H);h.scale.setScalar(1.02);g.add(h);return g}
