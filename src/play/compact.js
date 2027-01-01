import * as T from 'three';
// 정적인 모델을 재질 종류별로 한 덩어리로 합쳐 그리기 횟수를 줄인다
const cls=m=>m.emissiveIntensity>.3&&m.emissive.getHex()?'em':m.roughness<.2?'glass':m.metalness>.4?'metal':m.isMeshPhysicalMaterial?'paint':'flat';
const made=new Map();
function mk(k,m){const s=m.side;const id=k+'|'+s+'|'+(m.map?m.map.source.uuid:'')+(m.flatShading?'f':'');if(made.has(id))return made.get(id);let map=null;if(m.map){map=m.map.clone();map.repeat.set(1,1);map.needsUpdate=true}
 const b={vertexColors:true,side:s,map,flatShading:m.flatShading};
 const r=k==='em'?new T.MeshBasicMaterial({vertexColors:true,side:s,map}):k==='glass'?new T.MeshStandardMaterial({...b,roughness:.1,metalness:.7,envMapIntensity:1.6}):k==='metal'?new T.MeshStandardMaterial({...b,roughness:.4,metalness:.65}):k==='paint'?new T.MeshStandardMaterial({...b,roughness:.28,metalness:.15,envMapIntensity:1.1}):new T.MeshLambertMaterial(b);r.userData.id=id;made.set(id,r);return r}
export function compact(root,o={}){root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),bins=new Map(),keep=[];
 root.traverse(x=>{if(!x.isMesh||x.userData.skip)return;if(x.isInstancedMesh){const m=x.material;x.material=new T.MeshLambertMaterial({color:m.color,flatShading:m.flatShading});keep.push(x);return}if(x.userData.keep){keep.push(x);return}
  const ms=Array.isArray(x.material)?x.material:[x.material];if(ms[0].transparent&&!o.trans){if(o.dropTrans)return}
  let g=x.geometry.index?x.geometry.toNonIndexed():x.geometry;const M=new T.Matrix4().multiplyMatrices(inv,x.matrixWorld),NM=new T.Matrix3().getNormalMatrix(M);const P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv,C=g.attributes.color;
  const gr=ms.length>1?g.groups:[{start:0,count:P.count,materialIndex:0}];const c0=new T.Vector3().applyMatrix4(M);const big=(()=>{g.computeBoundingSphere();return g.boundingSphere.radius>90})();
  for(const q of gr){const m=ms[q.materialIndex];if(!m)continue;const k=o.simple&&cls(m)!=='em'?'flat':cls(m);const mat=m.transparent?m:mk(k,m);const ch=o.chunk&&!big&&!m.map?Math.floor(c0.z/o.chunk)+','+Math.floor(c0.x/o.chunk):'';const sh=x.castShadow&&!x.userData.ns;const id=(mat.userData.id||m.uuid)+ch+sh;
   let b=bins.get(id);if(!b)bins.set(id,b={mat,sh,p:[],n:[],u:[],c:[]});const col=m.transparent?new T.Color(1,1,1):(k==='em'&&!m.map)?m.emissive.clone().lerp(new T.Color(1,1,1),.15):m.color,v=new T.Vector3(),rx=m.map?m.map.repeat.x:1,ry=m.map?m.map.repeat.y:1;
   for(let i=q.start;i<Math.min(P.count,q.start+q.count);i++){v.fromBufferAttribute(P,i).applyMatrix4(M);b.p.push(v.x,v.y,v.z);v.fromBufferAttribute(N,i).applyMatrix3(NM).normalize();b.n.push(v.x,v.y,v.z);b.u.push(U?U.getX(i)*rx:0,U?U.getY(i)*ry:0);C?b.c.push(col.r*C.getX(i),col.g*C.getY(i),col.b*C.getZ(i)):b.c.push(col.r,col.g,col.b)}}});
 const out=new T.Group();for(const b of bins.values()){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));if(b.mat.map)g.setAttribute('uv',new T.Float32BufferAttribute(b.u,2));g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));const m=new T.Mesh(g,b.mat);m.castShadow=b.sh&&!b.mat.transparent;m.receiveShadow=true;out.add(m)}
 for(const k of keep){const M=new T.Matrix4().multiplyMatrices(inv,k.matrixWorld);k.removeFromParent();M.decompose(k.position,k.quaternion,k.scale);out.add(k)}return out}
