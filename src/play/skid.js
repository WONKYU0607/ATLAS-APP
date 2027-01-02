// 타이어 자국. 200칸을 미리 만들어 두고 가장 오래된 칸부터 다시 쓴다
import * as T from 'three'
const N = 200, HALF = .115
export class Skid {
  constructor(scene) { this.n = 0; this.w = [{ on: false }, { on: false }]; const g = new T.BufferGeometry(); this.p = new Float32Array(N * 12); this.a = new Float32Array(N * 12); const I = new Uint16Array(N * 6); for (let i = 0; i < N; i++) { I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); for (let k = 0; k < 4; k++) { this.a[(i * 4 + k) * 3] = k % 2 ? 1 : -1; this.a[(i * 4 + k) * 3 + 2] = i } }
    g.setIndex(new T.BufferAttribute(I, 1)); g.setAttribute('position', new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aQ', new T.BufferAttribute(this.a, 3).setUsage(T.DynamicDrawUsage)); g.setDrawRange(0, 0); this.u = { value: 0 }
    // aQ: x 너비 방향, y 진하기, z 몇 번째 칸. 오래된 칸은 사라지기 전에 서서히 옅어진다
    const m = new T.MeshBasicMaterial({ color: 0x060606, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); m.onBeforeCompile = (s) => { s.uniforms.uH = this.u; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aQ;uniform float uH;varying vec4 vS;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvS=vec4(aQ.xy,mod(uH-aQ.z+${N}.,${N}.)/${N}.,position.x+position.z);`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vS;').replace('#include <color_fragment>', 'float e=smoothstep(1.,.72,abs(vS.x))*(.80+.20*cos(vS.x*9.4));diffuseColor.a=e*clamp(vS.y,0.,1.)*.74*(1.-smoothstep(.86,1.,vS.z))*(.88+.12*sin(vS.w*23.));') }; m.customProgramCacheKey = () => 'skid'
    this.g = g; this.m = new T.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 34; scene.add(this.m) }
  put(i, x, y, z, nx, nz, s) { const k = i * 3; this.p[k] = x - nx * HALF; this.p[k + 1] = y; this.p[k + 2] = z - nz * HALF; this.p[k + 3] = x + nx * HALF; this.p[k + 4] = y; this.p[k + 5] = z + nz * HALF; this.a[k + 1] = this.a[k + 4] = s }
  // 바퀴 j 가 지금 (x,z)에서 세기 s 로 미끄러진다. 곧게 갈 때는 칸 하나를 늘이고, 방향이 꺾이거나 길어지면 다음 칸으로 넘어간다
  lay(j, x, y, z, s) { const w = this.w[j]; if (!(s > .05)) { if (w.on) { w.on = false; if (w.i !== undefined) { const k = (w.i * 4 + 2) * 3; this.a[k + 1] = this.a[k + 4] = 0; this.dirty() } } return } y += .035
    if (!w.on || Math.hypot(x - w.x, z - w.z) > 6) { w.on = true; w.x = w.sx = x; w.y = w.sy = y; w.z = w.sz = z; w.i = undefined; w.s0 = 0; w.nx = undefined; return }
    const dx = x - w.sx, dz = z - w.sz, L = Math.hypot(dx, dz); if (L < .12) return; const nx = -dz / L, nz = dx / L
    if (w.i === undefined || L > 3.2 || w.nx !== undefined && L > .45 && nx * w.nx + nz * w.nz < .9975) { if (w.i !== undefined) { w.sx = w.x; w.sy = w.y; w.sz = w.z; w.s0 = w.s; w.px = w.nx; w.pz = w.nz } const i = w.i = this.n++ % N, ex = x - w.sx, ez = z - w.sz, l = Math.hypot(ex, ez) || 1; w.nx = -ez / l; w.nz = ex / l; this.put(i * 4, w.sx, w.sy, w.sz, w.px ?? w.nx, w.pz ?? w.nz, w.s0); this.u.value = i; this.g.setDrawRange(0, Math.min(this.n, N) * 6) } else { w.nx = nx; w.nz = nz }
    w.x = x; w.y = y; w.z = z; w.s = s; this.put(w.i * 4 + 2, x, y, z, w.nx, w.nz, s); this.dirty() }
  dirty() { this.g.attributes.position.needsUpdate = true; this.g.attributes.aQ.needsUpdate = true }
  clear() { this.n = 0; this.g.setDrawRange(0, 0); for (const w of this.w) { w.on = false; w.i = undefined } }
}
