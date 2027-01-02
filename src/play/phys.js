// 차 움직임 (충돌은 world.js 의 W)
const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
export const newCar=(x,z,h)=>({x,z,h,vx:0,vz:0,st:0,yr:0,y:0,vy:0,init:1,pi:0,ro:0,pv:0,rv:0,f:0,l:0,spin:0,bump:0});
export const C3=[1.25,0,-1.25],CR=.93;
// 차 한 대의 움직임. in: gas,-1..1 steer, hb
export function stepCar(c,i,dt,W){const fx=Math.cos(c.h),fz=-Math.sin(c.h),rx=Math.sin(c.h),rz=Math.cos(c.h);let f=c.vx*fx+c.vz*fz,l=c.vx*rx+c.vz*rz;const f0=f,l0=l;
 const sp=Math.abs(f);let a=0;if(i.gas>0)a=f<-.3?15:7.4*(1-Math.pow(cl(f/36,0,1),1.6));else if(i.gas<0)a=f>.3?-15:-5.5*(1-cl(-f/9,0,1));else a=-Math.sign(f)*Math.min(sp/dt,.9+.012*sp*sp*.35);
 if(i.hb)a-=Math.sign(f)*Math.min(sp/dt,5.5);{const u=W.floor(c.x+fx*1.27,c.z+fz*1.27,c.y+.9),v=W.floor(c.x-fx*1.27,c.z-fz*1.27,c.y+.9),sl=Math.max(-.5,Math.min(.5,(u-v)/2.54));if(!(i.hb||i.gas===0)||sp>1.2)a-=9.8*sl*.75}f+=a*dt;if(i.gas===0&&Math.abs(f)<.06)f=0;
 const ms=.58/(1+sp*.062),tgt=i.steer*ms;c.st+=cl(tgt-c.st,-2.6*dt,2.6*dt);
 // 옆 미끄러짐: 핸드브레이크나 급회전이면 잘 미끄러진다
 const want=f*Math.tan(c.st)/2.54,maxg=i.hb?15:10.5,yl=maxg/Math.max(3,sp);const yr=cl(want*(i.hb&&sp>4?1.45:1),-yl*1.15,yl*1.15);c.yr+=(yr-c.yr)*(1-Math.exp(-(i.hb?5:9)*dt));
 const grip=i.hb&&sp>3?1.5:cl(9-Math.abs(l)*.45,3.6,9);l*=Math.exp(-grip*dt);c.h-=c.yr*dt;c.h=Math.atan2(Math.sin(c.h),Math.cos(c.h));
 c.vx=fx*f+rx*l;c.vz=fz*f+rz*l;c.x+=c.vx*dt;c.z+=c.vz*dt;c.f=f;c.l=l;c.spin+=f*dt/.35;
 // 부딪힘
 c.bump=Math.max(0,c.bump-dt*3);const nf=[Math.cos(c.h),-Math.sin(c.h)];for(const o of C3){const p={x:c.x+nf[0]*o,z:c.z+nf[1]*o},q={...p};const h=W.push(p,CR,c.y,.3);if(h){const mx=cl(p.x-q.x,-.6,.6),mz=cl(p.z-q.z,-.6,.6);c.x+=mx;c.z+=mz;const vn=c.vx*h.nx+c.vz*h.nz;if(vn<0){c.vx-=h.nx*vn*1.22;c.vz-=h.nz*vn*1.22;c.vx*=.985;c.vz*=.985;c.bump=Math.max(c.bump,cl(-vn/12,0,1));const tq=o*(nf[0]*h.nz-nf[1]*h.nx)*-vn*.05;c.yr+=cl(tq,-1.6,1.6);c.pv+=vn*.05*Math.sign(o||1)}}}
 // 서스펜션
 const pts=[[1.27,.8],[1.27,-.8],[-1.27,.8],[-1.27,-.8]].map(([u,v])=>W.floor(c.x+nf[0]*u-nf[1]*v,c.z+nf[1]*u+nf[0]*v,c.y+.9));
 const gy=(pts[0]+pts[1]+pts[2]+pts[3])/4,tp=Math.atan2((pts[0]+pts[1]-pts[2]-pts[3])/2,2.54),tr=Math.atan2((pts[1]+pts[3]-pts[0]-pts[2])/2,1.6);
 if(c.init){c.y=gy;c.pi=tp;c.ro=tr;c.init=0}
 c.vy+=((gy-c.y)*210-c.vy*19)*dt;c.y+=c.vy*dt;const ax=(f-f0)/dt,ay=c.yr*f;c.pv+=((tp+cl(ax*.0042,-.055,.055)-c.pi)*130-c.pv*12)*dt;c.pi+=c.pv*dt;c.rv+=((tr+cl(ay*.0062,-.085,.085)-c.ro)*120-c.rv*11)*dt;c.ro+=c.rv*dt}
// 사람(반지름 r)을 차 상자 밖으로 민다. 밀렸으면 방향을 담아 돌려준다 (같은 객체를 돌려 쓴다)
const BP={nx:0,nz:0};
export function boxPush(p,r,c,L,w){const ox=p.x-c.x,oz=p.z-c.z;if(ox*ox+oz*oz>60||Math.abs(p.y-(c.y||0))>1.5)return null;const fx=Math.cos(c.h),fz=-Math.sin(c.h),a=ox*fx+oz*fz,b=-ox*fz+oz*fx;let da=a-cl(a,-L,L),db=b-cl(b,-w,w),d=Math.hypot(da,db);if(d>=r)return null;if(d<1e-5){if(L-Math.abs(a)<w-Math.abs(b)){da=Math.sign(a)||1;db=0;d=Math.abs(a)-L}else{db=Math.sign(b)||1;da=0;d=Math.abs(b)-w}}else{da/=d;db/=d}BP.nx=da*fx-db*fz;BP.nz=da*fz+db*fx;p.x+=BP.nx*(r-d);p.z+=BP.nz*(r-d);return BP}
export function carHitCar(a,b,k=.5){let did=0;if(Math.abs((a.y||0)-(b.y||0))>2.2)return 0;for(const p of C3)for(const q of(b.long?[4,2.4,.8,-.8,-2.4,-4]:C3)){const ax=a.x+Math.cos(a.h)*p,az=a.z-Math.sin(a.h)*p,bx=b.x+Math.cos(b.h)*q,bz=b.z-Math.sin(b.h)*q;const R=CR*1.9+(b.long?.3:0),dx=ax-bx,dz=az-bz,d2=dx*dx+dz*dz;if(d2>=R*R)continue;const d=Math.sqrt(d2)||1e-4,nx=dx/d,nz=dz/d,pen=R-d;const s=b.long?.95:.55;a.x+=nx*pen*s;a.z+=nz*pen*s;b.x-=nx*pen*(1-s);b.z-=nz*pen*(1-s);const vn=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;if(vn<0){const j=-vn*1.15;a.vx+=nx*j*s;a.vz+=nz*j*s;b.kx=(b.kx||0)-nx*j*(1-s);b.kz=(b.kz||0)-nz*j*(1-s);b.hit=1.2;a.bump=Math.max(a.bump,cl(-vn/12,0,1));did=Math.max(did,-vn)}}return did}
