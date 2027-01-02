// 사람: 마이크로소프트 Rocketbox (MIT). 몸은 한 번만 받아 복제하고, 동작은 걷기·뛰기·서 있기를 섞는다
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { bodyMap, human } from './human.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
const TX = new T.Vector3(), TZ = new T.Vector3(), TP = new T.Quaternion(), TQ = new T.Quaternion(), TI = new T.Quaternion()
export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const B = 'play/people/', body = {}, clips = {}
const skin = (m, mask) => { const hair = m.name === 'hair', k = new T.MeshLambertMaterial({ map: m.map, normalMap: hair ? null : m.normalMap, alphaTest: hair ? .4 : 0, side: hair ? T.DoubleSide : T.FrontSide }); if (k.map) k.map.anisotropy = 4; return human(k, hair ? 'hair' : 'hero', mask) }
const maskT = (u) => new T.TextureLoader().loadAsync(u).then(t => { t.flipY = false; t.anisotropy = 4; return t })
const getBody = (k) => body[k] ||= Promise.all([loader.loadAsync(B + k + '.glb'), maskT(B + k + '_head.webp'), maskT(B + k + '_body.webp')]).then(([g, mh, mb]) => { const o = g.scene; o.traverse(x => { if (x.isMesh) { bodyMap(x.geometry, x.skeleton.bones); x.material = skin(x.material, x.material.name === 'head' ? mh : x.material.name === 'body' ? mb : null); x.castShadow = x.receiveShadow = true; x.frustumCulled = false } }); o.updateMatrixWorld(true); const b = new T.Box3().setFromObject(o, true), h = b.max.y - b.min.y; o.userData.k = h > 20 ? .01 : 1; return o })
export const getClips = (g) => clips[g] ||= loader.loadAsync(B + 'anim_' + g + '.glb').then(a => Object.fromEntries(a.animations.map(c => [c.name, c])))
export class Person {
  constructor(o, c, v) { this.mesh = new T.Group(); const b = clone(o), sk = []; b.traverse(x => { if (x.isSkinnedMesh) sk.push(x) }); for (const x of sk) if (x !== sk[0]) x.skeleton = sk[0].skeleton; this.sk = sk[0]?.skeleton; b.scale.multiplyScalar(o.userData.k); this.mesh.add(b); this.mx = new T.AnimationMixer(b); this.a = {}; for (const [k, [n, sp]] of Object.entries(v)) { const a = this.a[k] = this.mx.clipAction(c[n]); a.play(); a.setEffectiveWeight(k === 'idle' ? 1 : 0); a.sp = sp } this.w = 0; this.r = 0; this.land = 0; this.t = 0; this.air = 0 }
  // 앉는 자세: 허벅지는 앞으로, 종아리는 아래로 접는다
  bones() { if (this.leg) return this.leg; this.leg = []; this.mesh.traverse(x => { const m = x.isBone && x.name.match(/^Bip01_?\s?(?:([LR])_?\s?)?(Thigh|Calf|UpperArm|Forearm|Head)$/); if (m) this.leg.push([x, m[2], m[1] === 'L' ? 1 : -1]) }); const o = { Thigh: 0, UpperArm: 0, Head: 0, Calf: 1, Forearm: 1 }; this.leg.sort((a, b) => o[a[1]] - o[b[1]]); return this.leg }
  // 뼈 하나를 세상 기준 축으로 돌린다
  bend(b, ax, a) { if (!a) return; b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(TP); TQ.setFromAxisAngle(ax, a); TI.copy(TP).invert(); b.quaternion.premultiply(TI.multiply(TQ).multiply(TP)); b.updateWorldMatrix(false, false) }
  sit(k, calf = 1.3) { if (!(k > .001)) return; TX.set(1, 0, 0).applyQuaternion(this.mesh.quaternion); for (const [b, n] of this.bones()) if (n !== 'Forearm' && n !== 'Head') this.bend(b, TX, (n === 'Thigh' ? -1.42 : n === 'Calf' ? calf : -.75) * k) }
  // 헤엄: k 전체 세기, f 엎드린 정도(0 선헤엄, 1 자유형), h 팔 돌리는 박자(라디안)
  swim(k, f, h) { if (!(k > .001)) return; this.mesh.updateWorldMatrix(true, false); TX.set(1, 0, 0).applyQuaternion(this.mesh.quaternion); TZ.set(0, 0, 1).applyQuaternion(this.mesh.quaternion); for (const [b, n, s] of this.bones()) { const q = h + (s > 0 ? 0 : Math.PI), u = ((q % 6.2832) + 6.2832) % 6.2832, c = h * 2.6 + (s > 0 ? 0 : Math.PI)
      if (n === 'UpperArm') { this.bend(b, TZ, s * (1 - f) * (.85 + .22 * Math.sin(h * 1.6)) * k); this.bend(b, TX, ((u > 3.1416 ? u - 6.2832 : u) * f - (1 - f) * (.45 + .30 * Math.cos(h * 1.6))) * k) } else if (n === 'Forearm') this.bend(b, TX, (-1.15 * Math.max(0, Math.sin(u)) * f - .55 * (1 - f)) * k)
      else if (n === 'Thigh') this.bend(b, TX, (Math.sin(c) * .30 * f + (-.55 + .38 * Math.sin(h * 1.3 + (s > 0 ? 0 : Math.PI))) * (1 - f)) * k); else if (n === 'Calf') this.bend(b, TX, ((.22 + .20 * Math.sin(c - 1)) * f + (.75 + .35 * Math.cos(h * 1.3 + (s > 0 ? 0 : Math.PI))) * (1 - f)) * k); else this.bend(b, TX, -.72 * f * k) } }
  dispose() { this.sk?.dispose() }
  // v: 실제 속도(m/s). 발이 미끄러지지 않게 동작 빠르기를 속도에 맞춘다
  move(dt, { v, ground = true }) { const e = 1 - Math.exp(-9 * dt), W = this.a.walk, R = this.a.run; this.w += (Math.min(1, v / .7) - this.w) * e; this.r += ((ground ? T.MathUtils.smoothstep(v, W.sp * 1.25, R.sp * .7) : Math.max(this.r, .75)) - this.r) * e; const w = ground ? this.w : Math.max(this.w, .8); this.a.idle.setEffectiveWeight(1 - w); W.setEffectiveWeight(w * (1 - this.r)); R.setEffectiveWeight(w * this.r)
    // 걷기와 뛰기의 발 박자를 맞춰 섞는다
    const Lw = W.sp * W.getClip().duration, Lr = R.sp * R.getClip().duration, L = Lw + (Lr - Lw) * this.r, hz = Math.max(.15, v) / L * (ground ? 1 : .12); W.timeScale = hz * W.getClip().duration; R.timeScale = hz * R.getClip().duration; if (this.r > .02 && this.r < .98) { const ph = W.time / W.getClip().duration; R.time = ph * R.getClip().duration } this.land *= Math.exp(-8 * dt); this.mx.update(dt); this.mesh.children[0].position.y = -.10 * this.land }
}
const SP = { m: { idle: ['idle', 0], walk: ['walk', 1.01], run: ['run', 2.88] }, f: { idle: ['idle', 0], walk: ['walk', 1.21], run: ['run', 2.77] }, hm: { idle: ['idle', 0], walk: ['walkF2', 2.0], run: ['runF', 5.84] }, hf: { idle: ['idle', 0], walk: ['walkF2', 1.92], run: ['runF', 5.38] } }
export const person = async (k, hero) => { const g = k[0], [o, c] = await Promise.all([getBody(k), getClips(g)]); return new Person(o, c, SP[hero ? 'h' + g : g]) }
