// 차 움직임 (충돌은 world.js 의 W)
const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
export const newCar=(x,z,h)=>({x,z,h,vx:0,vz:0,st:0,yr:0,y:0,vy:0,init:1,pi:0,ro:0,pv:0,rv:0,f:0,l:0,spin:0,bump:0,dft:0,air:0});
export const C3=[1.25,0,-1.25],CR=.93;
// 차마다 다른 몸: C 충돌 원의 자리, R 그 반지름, h 앞뒤 바퀴 거리의 절반, t 좌우, v 최고 속도, a 가속, m 무게, g 접지력
export const SPORT={C:C3,R:CR,h:1.27,t:.8,v:300/3.6,a:10.5,m:1.4,g:1,ra:-1.315,tw:.82};
const PERF={sedan:[220,6.2,1.5,.9],suv:[205,5.6,2,.84],compact:[185,5.2,1.1,.88],van:[175,4.6,2.3,.78],pickup:[185,5.4,2.4,.8],porter:[150,3.8,2,.74],box:[125,2.9,5,.66],bus:[110,2.3,11,.6]};
export const specOf=(k,L,W,ax)=>{const[v,a,m,g]=PERF[k],R=W/2,e=L/2-R+.05,n=Math.max(3,Math.ceil(2*e/1.35)+1);return{C:Array.from({length:n},(_,i)=>e-2*e*i/(n-1)),R,h:(ax[0]-ax[1])/2,t:W/2-.15,v:v/3.6,a,m,g,ra:ax[1],tw:W/2-.1}};
export const VMAX=300/3.6; // 최고 300km/h
const A={x:0,z:0},WH=[[1,1],[1,-1],[-1,1],[-1,-1]],G4=[0,0,0,0];
// 차 한 대의 움직임. in: gas,-1..1 steer, hb
export function stepCar(c,i,dt,W){const S=c.spc||SPORT,VM=S.v,wb=S.h*2,fx=Math.cos(c.h),fz=-Math.sin(c.h),rx=Math.sin(c.h),rz=Math.cos(c.h);let f=c.vx*fx+c.vz*fz,l=c.vx*rx+c.vz*rz;const f0=f,air=c.air>.18;
 const sp=Math.abs(f);let a=0;if(i.gas>0)a=f<-.3?15:S.a*Math.max(0,1-Math.pow(Math.max(0,f)/(VM*1.03),2.3))*(1-.62*c.dft);else if(i.gas<0)a=f>.3?-16*(.45+.55*S.g):-5.5*(1-cl(-f/9,0,1));else a=-Math.sign(f)*Math.min(sp/dt,.9+.0013*sp*sp);
 // 드리프트 정도: 핸드브레이크를 당기면 빠르게 오르고, 놓아도 옆으로 미끄러지는 동안은 천천히 풀린다
 const on=i.hb&&sp>5?1:0;c.dft+=(on-c.dft)*(1-Math.exp(-(on?11:Math.abs(l)>3?1.9:5)*dt));const dr=c.dft;
 if(i.hb)a-=Math.sign(f)*Math.min(sp/dt,i.gas>0?2.2:6.5);if(air)a=0;{const u=W.floor(c.x+fx*S.h,c.z+fz*S.h,c.y+.9),v=W.floor(c.x-fx*S.h,c.z-fz*S.h,c.y+.9),sl=Math.max(-.5,Math.min(.5,(u-v)/wb));if(!air&&(!(i.hb||i.gas===0)||sp>1.2))a-=9.8*sl*.75}f+=a*dt;if(i.gas===0&&Math.abs(f)<.06)f=0;f=cl(f,-VM,VM);
 const ms=.58/(1+sp*.062)*(1+.9*dr),tgt=i.steer*ms;c.st+=cl(tgt-c.st,-(2.6+2*dr)*dt,(2.6+2*dr)*dt);
 // 뒷바퀴 옆 마찰을 낮추면 차 머리가 먼저 돌고 몸은 가던 쪽으로 미끄러진다. 너무 돌아가면 가던 쪽으로 되돌리는 힘이 생겨 헛돌지 않는다
 const slip=f>3?Math.atan2(l,f):0,want=f*Math.tan(c.st)/wb,yl=(10.5+11*dr)*S.g/Math.max(3,sp);let yr=cl(want*(1+.5*dr),-yl*1.15,yl*1.15);if(f>3)yr+=Math.sign(slip)*Math.max(0,Math.abs(slip)-.62)*4.5+(1-dr)*slip*1.6;if(!air)c.yr+=(yr-c.yr)*(1-Math.exp(-(9-4*dr)*dt));
 const g0=cl(9-Math.abs(l)*.45,3.6,9),grip=air?0:g0+(.95-g0)*dr,l1=l*Math.exp(-grip*dt);if(dr>.1&&i.gas>0&&f>0)f=Math.min(VM,f+Math.abs(l-l1)*.3*dr);l=l1;c.h-=c.yr*dt;c.h=Math.atan2(Math.sin(c.h),Math.cos(c.h));
 c.vx=fx*f+rx*l;c.vz=fz*f+rz*l;c.f=f;c.l=l;c.spin+=(i.hb&&!(i.gas>0)&&sp>3?f*.15:f)*dt/.35;
 // 움직이면서 부딪힘을 본다. 한 번에 0.4m 넘게 가지 않게 나눠, 아무리 빨라도 벽을 건너뛰지 못한다
 c.bump=Math.max(0,c.bump-dt*3);const nx=Math.cos(c.h),nz=-Math.sin(c.h),n=Math.max(1,Math.ceil(Math.hypot(c.vx,c.vz)*dt/.4)),d=dt/n;for(let k=0;k<n;k++){c.x+=c.vx*d;c.z+=c.vz*d;for(const o of S.C){const px=A.x=c.x+nx*o,pz=A.z=c.z+nz*o,h=W.push(A,S.R,c.y,.3);if(h){c.x+=cl(A.x-px,-.6,.6);c.z+=cl(A.z-pz,-.6,.6);const vn=c.vx*h.nx+c.vz*h.nz;if(vn<0){c.vx-=h.nx*vn*1.22;c.vz-=h.nz*vn*1.22;c.vx*=.985;c.vz*=.985;c.bump=Math.max(c.bump,cl(-vn/12,0,1));c.yr+=cl(o*(nx*h.nz-nz*h.nx)*-vn*.05,-1.6,1.6);c.pv+=cl(vn*.05,-.7,.7)*Math.sign(o||1)}}}}
 // 서스펜션
 for(let k=0;k<4;k++){const u=WH[k][0]*S.h,v=WH[k][1]*S.t;G4[k]=W.floor(c.x+nx*u-nz*v,c.z+nz*u+nx*v,c.y+.9)}
 const gy=(G4[0]+G4[1]+G4[2]+G4[3])/4,tp=Math.atan2((G4[0]+G4[1]-G4[2]-G4[3])/2,wb),tr=Math.atan2((G4[1]+G4[3]-G4[0]-G4[2])/2,S.t*2);
 if(c.init){c.y=gy;c.pi=tp;c.ro=tr;c.init=0}
 // 땅이 갑자기 낮아지면 끌려 내려가지 않고 떨어지며, 땅 밑으로는 내려가지 않는다
 c.vy+=Math.max(-16,(gy-c.y)*210-c.vy*19)*dt;c.y+=c.vy*dt;if(c.y<gy-.22){c.y=gy-.22;if(c.vy<0)c.vy=0}c.air=c.y-gy;const ax=(f-f0)/dt,ay=c.yr*f;c.pv+=((tp+cl(ax*.0042,-.055,.055)-c.pi)*130-c.pv*12)*dt;c.pi+=c.pv*dt;c.rv+=((tr+cl(ay*.0062,-.085,.085)-c.ro)*120-c.rv*11)*dt;c.ro+=c.rv*dt}
// 뒷바퀴가 길에 자국을 남기는 세기 (0이면 안 남는다)
export const skidOf=(c,i)=>{const v=Math.hypot(c.vx,c.vz);if(v<3||c.air>.12)return 0;const side=cl((Math.abs(c.l)-1.8)/4,0,1),hb=i.hb&&v>4?.75:0,br=i.gas<0&&c.f>5?cl((c.f-5)/12,.45,.9):0;return Math.max(side,hb,br)};
// 사람(반지름 r)을 차 상자 밖으로 민다. 밀렸으면 방향을 담아 돌려준다 (같은 객체를 돌려 쓴다)
const BP={nx:0,nz:0};
export function boxPush(p,r,c,L,w){const ox=p.x-c.x,oz=p.z-c.z;if(ox*ox+oz*oz>60||Math.abs(p.y-(c.y||0))>1.5)return null;const fx=Math.cos(c.h),fz=-Math.sin(c.h),a=ox*fx+oz*fz,b=-ox*fz+oz*fx;let da=a-cl(a,-L,L),db=b-cl(b,-w,w),d=Math.hypot(da,db);if(d>=r)return null;if(d<1e-5){if(L-Math.abs(a)<w-Math.abs(b)){da=Math.sign(a)||1;db=0;d=Math.abs(a)-L}else{db=Math.sign(b)||1;da=0;d=Math.abs(b)-w}}else{da/=d;db/=d}BP.nx=da*fx-db*fz;BP.nz=da*fz+db*fx;p.x+=BP.nx*(r-d);p.z+=BP.nz*(r-d);return BP}
// 두 차의 부딪힘. 무거운 쪽이 덜 밀린다
export function carHitCar(a,b){let did=0;if(Math.abs((a.y||0)-(b.y||0))>2.2)return 0;const A=a.spc||SPORT,B=b.spc||SPORT,s=B.m/(A.m+B.m);for(const p of A.C)for(const q of B.C){const ax=a.x+Math.cos(a.h)*p,az=a.z-Math.sin(a.h)*p,bx=b.x+Math.cos(b.h)*q,bz=b.z-Math.sin(b.h)*q,R=(A.R+B.R)*.95,dx=ax-bx,dz=az-bz,d2=dx*dx+dz*dz;if(d2>=R*R)continue;const d=Math.sqrt(d2)||1e-4,nx=dx/d,nz=dz/d,pen=R-d;a.x+=nx*pen*s;a.z+=nz*pen*s;b.x-=nx*pen*(1-s);b.z-=nz*pen*(1-s);const vn=(a.vx-(b.vx||0))*nx+(a.vz-(b.vz||0))*nz;if(vn<0){const j=-vn*1.15;a.vx+=nx*j*s;a.vz+=nz*j*s;b.kx=(b.kx||0)-nx*j*(1-s);b.kz=(b.kz||0)-nz*j*(1-s);b.hit=1.2;a.bump=Math.max(a.bump,cl(-vn/12,0,1));did=Math.max(did,-vn)}}return did}
