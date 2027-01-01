import * as T from 'three';
export const mat=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.78,...o});
export const sp=(v,p)=>Math.sign(v)*Math.pow(Math.abs(v),p);
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export function add(g,geo,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=o.receiveShadow=true;g.add(o);return o}
export const box=(a,b,c)=>new T.BoxGeometry(a,b,c);
export const Q={v:1};const q=n=>Math.max(1,n<7?n:Math.round(n*Q.v));
export function grid(rows,cols,f,flip=false){const p=[],uv=[],ix=[];for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){const r=f(i/rows,j/cols);p.push(r[0],r[1],r[2]);uv.push(r[3]??j/cols,r[4]??i/rows)}
 const w=cols+1;for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*w+j,b=a+1,c=a+w,d=c+1;flip?ix.push(a,c,b,b,c,d):ix.push(a,b,c,b,d,c)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g}
// 부드럽게 굵기가 변하는 관 (팔다리 등)
export function limb(pts,rad,o={}){const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));const N=q(o.n||28),M=q(20),sx=o.sx||1,sz=o.sz||1;
 const rr=t=>{const k=t*(rad.length-1),i=Math.min(rad.length-2,Math.floor(k)),f=k-i,s=f*f*(3-2*f);return rad[i]+(rad[i+1]-rad[i])*s};
 const cap=o.cap??.06;
 const geo=grid(N,M,(i,j)=>{const t=i,a=j*Math.PI*2,p=c.getPointAt(t),d=c.getTangentAt(t);let u=new T.Vector3(0,0,1);if(Math.abs(d.z)>.9)u.set(0,1,0);const s=new T.Vector3().crossVectors(d,u).normalize();u.crossVectors(s,d).normalize();
  let r=rr(t);if(!o.open){if(t<cap)r*=Math.sqrt(1-Math.pow(1-t/cap,2));if(t>1-cap)r*=Math.sqrt(Math.max(0,1-Math.pow((t-1+cap)/cap,2)))}
  p.addScaledVector(s,Math.cos(a)*r*sx).addScaledVector(u,Math.sin(a)*r*sz);return[p.x,p.y,p.z]},true);return weld(geo,N,M)}
function weld(g,N,M){const n=g.attributes.normal;for(let i=0;i<=N;i++){const a=i*(M+1),b=a+M;const v=new T.Vector3(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)}return g}
// 축(axis)을 따라 둥근 사각 단면을 이어 붙인 덩어리. st:[pos, a0,a1(높이 범위) , halfW, taper]
export function loft(st,n=5,o={}){const N=Math.max(6,q(o.N||48)),M=Math.max(10,q(o.M||48));const at=t=>{const k=t*(st.length-1),i=Math.min(st.length-2,Math.floor(k)),f=k-i;const P=q=>st[Math.max(0,Math.min(st.length-1,q))];return st[0].map((_,c)=>{const a=P(i-1)[c],b=P(i)[c],d=P(i+1)[c],e=P(i+2)[c];const m0=(d-a)/2*(o.ten??.6),m1=(e-b)/2*(o.ten??.6),f2=f*f,f3=f2*f;return(2*f3-3*f2+1)*b+(f3-2*f2+f)*m0+(-2*f3+3*f2)*d+(f3-f2)*m1})};
 const ring=(s,a,k=1)=>{const cx=sp(Math.cos(a),2/n),cy=sp(Math.sin(a),2/n);const m=(s[1]+s[2])/2,h=(s[2]-s[1])/2;return[s[0],m+h*cy*k,s[3]*cx*k*(1-(s[4]||0)*Math.max(0,cy*.5+.5))]};
 const g=grid(N+4,M,(i,j)=>{const q=i*(N+4)-2,a=j*Math.PI*2;const t=Math.max(0,Math.min(1,q/N)),s=at(t);let k=1;if(q<=-2||q>=N+2)k=0;else if(q<=-1||q>=N+1)k=.96;const r=ring(s,a,k);return o.up?[r[1],r[0],r[2]]:r},!o.up);return weld(g,N+4,M)}
export function canvasTex(w,h,f,rep,o={}){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);if(!o.data)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...rep)}return t}
