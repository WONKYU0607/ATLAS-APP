import * as T from 'three';
const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const BP={hips:[0,.93,0],spine:[0,1.03,0],head:[0,1.49,0],uaL:[.15,1.375,0],faL:[.238,1.17,-.01],uaR:[-.15,1.375,0],faR:[-.238,1.17,-.01],thL:[.1,.9,0],shL:[.103,.5,.01],ftL:[.106,.1,0],thR:[-.1,.9,0],shR:[-.103,.5,.01],ftR:[-.106,.1,0]};
const PAR={spine:'hips',head:'spine',uaL:'spine',faL:'uaL',uaR:'spine',faR:'uaR',thL:'hips',shL:'thL',ftL:'shL',thR:'hips',shR:'thR',ftR:'shR'};
const names=Object.keys(BP),id=Object.fromEntries(names.map((n,i)=>[n,i]));
export function rig(model){model.updateMatrixWorld(true);const p=[],n=[],c=[],si=[],sw=[];
 const W=(part,v)=>{if(part==='head')return[['head',1]];if(part.startsWith('leg')){const s=part[3],k=ss(.56,.44,v.y),f=ss(.15,.09,v.y),h=ss(.84,.97,v.y);return f>0?[['sh'+s,1-f],['ft'+s,f]]:k>0?[['th'+s,1-k],['sh'+s,k]]:[['th'+s,1-h],['hips',h]]}
  if(part.startsWith('arm')){const s=part[3],k=ss(1.23,1.11,v.y),b=ss(.2,.12,Math.abs(v.x))*ss(1.28,1.36,v.y)*.8;return k>0?[['ua'+s,1-k],['fa'+s,k]]:[['ua'+s,1-b],['spine',b]]}
  const t=ss(.92,1.1,v.y);return[['hips',1-t],['spine',t]]};
 model.traverse(x=>{if(!x.isMesh||x.material.transparent)return;let part='body';for(let o=x;o&&o!==model;o=o.parent)if(o.userData.part){part=o.userData.part;break}
  const g=x.geometry.index?x.geometry.toNonIndexed():x.geometry,P=g.attributes.position,N=g.attributes.normal,M=x.matrixWorld,NM=new T.Matrix3().getNormalMatrix(M),v=new T.Vector3(),w=new T.Vector3(),C=x.material.color;
  for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(M);w.fromBufferAttribute(N,i).applyMatrix3(NM).normalize();p.push(v.x,v.y,v.z);n.push(w.x,w.y,w.z);c.push(C.r,C.g,C.b);const a=W(part,v);si.push(id[a[0][0]],a[1]?id[a[1][0]]:0,0,0);sw.push(a[0][1],a[1]?a[1][1]:0,0,0)}});
 const g=new T.BufferGeometry();for(const[k,a,s]of[['position',p,3],['normal',n,3],['color',c,3],['skinWeight',sw,4]])g.setAttribute(k,new T.Float32BufferAttribute(a,s));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));
 return bones(g)}
export function bones(g){const B={};for(const k of names){B[k]=new T.Bone();const q=BP[k],r=PAR[k]?BP[PAR[k]]:[0,0,0];B[k].position.set(q[0]-r[0],q[1]-r[1],q[2]-r[2]);if(PAR[k])B[PAR[k]].add(B[k])}
 const m=new T.SkinnedMesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));m.add(B.hips);m.updateMatrixWorld(true);m.bind(new T.Skeleton(names.map(k=>B[k])));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;
 return{mesh:m,B,ph:0,air:0,land:0,run:0,amp:0,lean:0,roll:0,t:0}}
const L1=.4,L2=.4; // 허벅지, 정강이 길이
export function animate(R,dt,{v,ground,vy,turn,acc}){const B=R.B,e=(k)=>1-Math.exp(-k*dt);R.t+=dt;R.run+=(ss(2.9,5.2,v)-R.run)*e(8);R.amp+=(Math.min(1,v/1.7)-R.amp)*e(12);R.air+=((ground?0:1)-R.air)*e(ground?16:11);R.land*=Math.exp(-7*dt);
 R.lean+=(Math.max(-.16,Math.min(.2,acc*.016))-R.lean)*e(7);R.roll+=(Math.max(-.22,Math.min(.22,-turn*v*.012))-R.roll)*e(7);
 const r=R.run,a=R.amp*(1-R.air);if(ground)R.ph+=v*dt/(1.42+1.75*r)*Math.PI*2;const A=.47+.33*r,K=.95+.85*r;let low=9;
 for(const[s,o]of[['L',0],['R',Math.PI]]){const q=R.ph+o,sn=Math.sin(q),cs=Math.cos(q);
  let th=-(A*sn+.1*r)*a,kn=(.1+.1*r+K*Math.pow(Math.max(0,cs),1.3)+.25*Math.max(0,-sn)*(.5+r*.5))*a,ft=(-.28*Math.max(0,sn)+.5*Math.max(0,-sn-.35))*a;
  const j=R.air,up=s==='L'?1:.45;th+=-(.75*up)*j;kn+=(1.15*up+.15)*j;ft+=.35*j;const l=R.land;th-=.62*l;kn+=1.2*l;ft-=.55*l;th-=.015;kn+=.03;
  B['th'+s].rotation.set(th,0,(s==='L'?1:-1)*(.015+.02*(1-a)));B['sh'+s].rotation.x=kn;B['ft'+s].rotation.x=ft-(1-R.air)*(th+kn)*(.55*(1-Math.max(0,cs)*a));
  const y=L1*Math.cos(th)+L2*Math.cos(th+kn);low=Math.min(low,.8-y);
  const sw=Math.sin(q+Math.PI),sd=s==='L'?1:-1;B['ua'+s].rotation.set(-(.38+.42*r)*sw*a+.12*r*a-.25*j-.2*l,0,sd*(-.02+.05*r*a+.75*j*(s==='L'?1:.8)+.02*Math.sin(R.t*1.7)*(1-a)+.25*l));B['fa'+s].rotation.set(-(.12+(.18+1.25*r)*a+.18*Math.max(0,-sw)*a+.35*j+.3*l),0,0)}
 const fl=r*a*.055*(.5+.5*Math.cos(R.ph*2));
 B.hips.position.y=.93-low*(1-R.air)+fl-.0;B.hips.rotation.set(0,Math.sin(R.ph)*-.09*a*(1+r*.5),Math.sin(R.ph)*.03*a);
 B.spine.rotation.set(.03+.05*a+.17*r*a+R.lean+.22*R.land+.012*Math.sin(R.t*1.7),Math.sin(R.ph)*.17*a*(1+r*.4),-Math.sin(R.ph)*.03*a+R.roll);B.head.rotation.set(-(.03+.05*a+.13*r*a+R.lean*.8),-Math.sin(R.ph)*.08*a+Math.sin(R.t*.5)*.1*(1-R.amp),-R.roll*.6)}
