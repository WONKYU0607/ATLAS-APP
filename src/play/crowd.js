// 지나다니는 사람들: 걷기·뛰기·서 있기 동작을 미리 그림표에 담아 두고, 같은 모델은 한 번에 그린다
import * as T from 'three'
import { loader, getClips } from './folk.js'
import { LITE } from './gfx.js'
import { bodyMap, human } from './human.js'
const S = { idle: 24, walk: 32, run: 24 }, ROWS = 80, OFF = { idle: 0, walk: 24, run: 56 }, V = { m: { walk: 1.01, run: 2.88 }, f: { walk: 1.21, run: 2.77 } }, IDLE = 7
export const POOL = { kr: ['kf1', 'km1', 'kf3', 'km4', 'kf5', 'km2', 'kf4', 'km5', 'kf2', 'km3', 'kf6', 'km6', 'kf7', 'km7'], us: ['uf1', 'um1', 'uf3', 'um4', 'uf2', 'um5', 'uf5', 'um2', 'uf4', 'um3', 'um6', 'um7'], beach: ['bf1', 'bm1', 'bf2', 'um1', 'bm2', 'kf6'] }
const cache = {}, sexOf = (k) => k[1]
const nap = () => new Promise(q => setTimeout(q, 0))
// 동작 그림표: 가로 = 뼈마다 세 칸(회전+위치), 세로 = 장면
async function bake(k) { const [g, clips] = await Promise.all([loader.loadAsync('play/crowd/' + k + '.glb'), getClips(sexOf(k))]), root = g.scene, sk = []; root.traverse(x => { if (x.isSkinnedMesh) sk.push(x) }); sk.sort((a, b) => b.geometry.index.count - a.geometry.index.count); const s = sk[0], B = s.skeleton.bones, N = B.length, D = new Float32Array(N * 3 * ROWS * 4), mx = new T.AnimationMixer(root), m = new T.Matrix4(), f = new T.Matrix4(); root.updateMatrixWorld(true); const bx = new T.Box3().setFromObject(s, true), sc = bx.max.y - bx.min.y > 20 ? .01 : 1
  for (const n of ['idle', 'walk', 'run']) { const c = clips[n], a = mx.clipAction(c); mx.stopAllAction(); a.reset().play(); const dur = n === 'idle' ? IDLE : c.duration; for (let i = 0; i < S[n]; i++) { mx.setTime(n === 'idle' ? dur * (.5 - .5 * Math.cos(Math.PI * 2 * i / S[n])) : dur * i / S[n]); root.updateMatrixWorld(true); for (let b = 0; b < N; b++) { m.multiplyMatrices(B[b].matrixWorld, s.skeleton.boneInverses[b]).multiply(s.bindMatrix); f.makeScale(sc, sc, sc).multiply(m); const e = f.elements, o = ((OFF[n] + i) * N * 3 + b * 3) * 4; for (let r = 0; r < 3; r++) { D[o + r * 4] = e[r]; D[o + r * 4 + 1] = e[4 + r]; D[o + r * 4 + 2] = e[8 + r]; D[o + r * 4 + 3] = e[12 + r] } } if (i % 8 === 7) await nap() } }
  const t = new T.DataTexture(D, N * 3, ROWS, T.RGBAFormat, T.FloatType); t.needsUpdate = true; const map = s.material.map; map.anisotropy = 2; return { t, map, geo: sk.map(x => bodyMap(x.geometry, B)), dur: { walk: clips.walk.duration, run: clips.run.duration }, v: V[sexOf(k)] } }
const SK = `attribute vec4 skinIndex;attribute vec4 skinWeight;attribute vec3 aA;uniform highp sampler2D bT;
mat4 bM(float b,int y){int x=int(b+.5)*3;vec4 p=texelFetch(bT,ivec2(x,y),0),q=texelFetch(bT,ivec2(x+1,y),0),r=texelFetch(bT,ivec2(x+2,y),0);return mat4(p.x,q.x,r.x,0.,p.y,q.y,r.y,0.,p.z,q.z,r.z,0.,p.w,q.w,r.w,1.);}
mat4 pose(int y){return bM(skinIndex.x,y)*skinWeight.x+bM(skinIndex.y,y)*skinWeight.y+bM(skinIndex.z,y)*skinWeight.z+bM(skinIndex.w,y)*skinWeight.w;}\n`
const patch = (m, t, key) => { m.onBeforeCompile = (s) => { s.uniforms.bT = { value: t }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SK).replace('void main() {', 'void main() {\nmat4 PM=pose(int(aA.x+.5))*(1.-aA.z)+pose(int(aA.y+.5))*aA.z;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=normalize(mat3(PM)*objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed=(PM*vec4(position,1.)).xyz;') }; m.customProgramCacheKey = () => key; return m }
// 모델은 한 번에 하나씩 준비한다 (한꺼번에 하면 화면이 멈칫한다)
let line = Promise.resolve()
const get = (k) => cache[k] ||= (line = line.catch(() => {}).then(() => bake(k))).catch(x => { delete cache[k]; throw x })
export const warm = (l) => l.forEach(k => get(k).catch(() => {}))
const CAP = 24
export class Crowd {
  constructor(scene) { this.sc = scene; this.g = new T.Group(); scene.add(this.g); this.k = {}; this.o = new T.Object3D() }
  // 모델 하나를 준비한다 (처음 한 번만 받는다)
  load(k) { const have = this.k[k]; if (have) return have; const e = this.k[k] = { ok: false }; get(k).then(b => { if (this.dead) return; e.b = b; const mk = () => patch(new T.MeshLambertMaterial({ map: b.map, alphaTest: .4, side: T.DoubleSide }), b.t, 'crowd'), mats = [human(mk(), 'crowd'), mk()], dm = patch(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), b.t, 'crowdD'); e.L = b.geo.map((g0, li) => { const g = new T.BufferGeometry(); g.index = g0.index; for (const a of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'aH']) g.setAttribute(a, g0.attributes[a]); const at = new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); at.setUsage(T.DynamicDrawUsage); g.setAttribute('aA', at); const m = new T.InstancedMesh(g, mats[li] || mats[1], CAP); m.customDepthMaterial = dm; m.castShadow = !LITE || li === 0; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; this.g.add(m); return m }); e.ok = true }, () => { delete this.k[k] }); return e }
  ready(k) { return !!this.load(k).ok }
  dispose() { this.dead = true; this.sc.remove(this.g); for (const k in this.k) for (const m of this.k[k].L || []) { m.material.dispose(); m.customDepthMaterial.dispose(); m.dispose() } }
  begin() { for (const k in this.k) for (const m of this.k[k].L || []) m.count = 0 }
  // p: 위치·방향·속도. 발이 미끄러지지 않게 걸음 박자를 속도에 맞춘다
  add(p, dt, far) { const e = this.k[p.k]; if (!e?.ok) return; const b = e.b, run = p.sp > 2.1, c = run ? 'run' : 'walk', mv = p.sp > .22; p.bl = Math.max(0, Math.min(1, (p.bl || 0) + (mv ? dt : -dt) * 4)); p.ph = ((p.ph ?? p.i * .37) + dt * Math.max(.3, p.sp) / (b.v[c] * b.dur[c])) % 1; p.ip = ((p.ip ?? p.i * .21) + dt / (IDLE * 2)) % 1
    const m = e.L[far ? 1 : 0]; if (m.count >= CAP) return; const i = m.count++, A = m.geometry.attributes.aA.array, o = this.o; let a, d, f; if (p.bl > .99) { const q = p.ph * S[c]; a = OFF[c] + Math.floor(q); d = OFF[c] + (Math.floor(q) + 1) % S[c]; f = q % 1 } else if (p.bl < .01) { const q = p.ip * S.idle; a = Math.floor(q); d = (a + 1) % S.idle; f = q % 1 } else { a = Math.floor(p.ip * S.idle); d = OFF[c] + Math.floor(p.ph * S[c]); f = p.bl * p.bl * (3 - 2 * p.bl) }
    A[i * 3] = a; A[i * 3 + 1] = d; A[i * 3 + 2] = f; o.position.set(p.x, p.y, p.z); o.rotation.y = p.ry; o.scale.setScalar(p.sc); o.updateMatrix(); m.setMatrixAt(i, o.matrix) }
  end() { for (const k in this.k) for (const m of this.k[k].L || []) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aA.needsUpdate = true } } }
}
