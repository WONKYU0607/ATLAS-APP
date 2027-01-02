// 래그돌: 관절 13개를 점으로 두고 길이를 지키며 던져진 대로 구르게 한다. 몸의 뼈는 그 점들을 따라간다
import * as T from 'three'
const N = 13, [HL, HR, SL, SR, HD, EL, ER, WL, WR, KL, KR, FL, FR] = Array.from({ length: N }, (_, i) => i)
const NAME = { LThigh: HL, RThigh: HR, LUpperArm: SL, RUpperArm: SR, Head: HD, LForearm: EL, RForearm: ER, LHand: WL, RHand: WR, LCalf: KL, RCalf: KR, LFoot: FL, RFoot: FR }
const RAD = [.11, .11, .11, .11, .12, .06, .06, .06, .06, .08, .08, .07, .07]
const LINK = [[HL, HR], [SL, SR], [HL, SL], [HR, SR], [HL, SR], [HR, SL], [HD, SL], [HD, SR], [HD, HL], [HD, HR], [SL, EL], [EL, WL], [SR, ER], [ER, WR], [HL, KL], [KL, FL], [HR, KR], [KR, FR]]
// 몸이 말도 안 되게 접히지 않게 두 점 사이의 최소 거리를 둔다 (다리·팔 길이에 대한 비율)
const FOLD = [[HL, FL, .5], [HR, FR, .5], [SL, WL, .42], [SR, WR, .42]], HIP = [[SL, FL], [SR, FR], [SL, FR], [SR, FL]]
const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), M = new T.Matrix4(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), q0 = new T.Quaternion(), q1 = new T.Quaternion(), Q = { x: 0, z: 0 }, A = { x: 0, y: 0, z: 0 }, E = { x: 0, y: 0, z: 0 }, a0 = new T.Vector3()
export class Rag {
  constructor() { this.p = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.L = LINK.map(() => 0); this.F = FOLD.map(() => 0); this.Qb = new T.Quaternion(); this.on = false; this.hit = 0 }
  bind(H) { if (this.H === H) return; this.H = H; this.B = []; this.all = []; H.mesh.traverse(x => { if (!x.isBone) return; this.all.push({ arm: /Arm|arm|Hand|Finger|Neck|Head/.test(x.name), b: x, q: new T.Quaternion(), s: new T.Quaternion() }); const k = x.name.replace(/[_\s]/g, '').replace('Bip01', ''); if (k in NAME) this.B[NAME[k]] = x; if (k === 'Pelvis') this.pel = x; if (k === 'Neck') this.neck = x }); this.pp = new T.Vector3(); this.p0 = new T.Vector3() }
  get(i, v) { return v.fromArray(this.p, i * 3) }
  // 몸통의 방향: 오른쪽→왼쪽이 X, 골반→어깨가 Y
  frame(q) { X.fromArray(this.p, HL * 3).sub(a.fromArray(this.p, HR * 3)).add(a.fromArray(this.p, SL * 3)).sub(a.fromArray(this.p, SR * 3)).normalize(); Y.fromArray(this.p, SL * 3).add(a.fromArray(this.p, SR * 3)).sub(a.fromArray(this.p, HL * 3)).sub(a.fromArray(this.p, HR * 3)).normalize(); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); return q.setFromRotationMatrix(M.makeBasis(X, Y, Z)) }
  // 지금 자세 그대로 속도 v 를 받아 던져진다. w: 구르는 빠르기(가던 방향으로 도는 회전)
  start(H, vx, vy, vz, w, dt) { this.bind(H); H.mesh.updateMatrixWorld(true); this.p0.copy(this.pel.position); for (let i = 0; i < N; i++) { this.B[i].getWorldPosition(a); a.toArray(this.p, i * 3) } LINK.forEach(([i, j], k) => { this.L[k] = this.get(i, a).distanceTo(this.get(j, b)) }); FOLD.forEach(([i, j, k], n) => { const m = i === HL ? KL : i === HR ? KR : i === SL ? EL : ER; this.F[n] = k * (this.get(i, a).distanceTo(this.get(m, b)) + b.distanceTo(this.get(j, c))) }); this.Qb0 = this.frame(new T.Quaternion()).invert(); this.pel.getWorldQuaternion(q0); this.Qp = this.Qb0.multiply(q0.clone())
    const yaw = (Math.random() < .5 ? -1 : 1) * Math.min(9, 2 + w * .7), v = Math.hypot(vx, vz) || 1, ux = vx / v, uz = vz / v, cy = (this.p[HL * 3 + 1] + this.p[SL * 3 + 1]) / 2, cx = (this.p[HL * 3] + this.p[SR * 3]) / 2, cz = (this.p[HL * 3 + 2] + this.p[SR * 3 + 2]) / 2; for (let i = 0; i < N; i++) { const k = i * 3, ry = this.p[k + 1] - cy, r = (this.p[k] - cx) * ux + (this.p[k + 2] - cz) * uz, n = .6, dx = this.p[k] - cx, dz = this.p[k + 2] - cz; this.o[k] = this.p[k] - (vx - dz * yaw + ux * ry * w + (Math.random() - .5) * n) * dt; this.o[k + 1] = this.p[k + 1] - (vy - r * w + (Math.random() - .5) * n) * dt; this.o[k + 2] = this.p[k + 2] - (vz + dx * yaw + uz * ry * w + (Math.random() - .5) * n) * dt } this.dt = dt; this.on = true; this.t = 0; this.still = 0; this.ground = false; this.v = v }
  // W: 땅 높이와 벽, cars: 부딪힐 차들, push: 차 상자 밖으로 미는 함수
  step(dt, W, gy, cars, push) { const p = this.p, o = this.o; this.t += dt; const sub = Math.max(1, Math.min(6, Math.ceil(this.v * dt / .3))), h = dt / sub, s = h / this.dt; this.dt = h; let sp = 0, touch = 0
    for (let n = 0; n < sub; n++) { let on = 0; this.center(a0); const r = n ? 1 : s; for (let k = 0; k < N * 3; k += 3) { const x = p[k], y = p[k + 1], z = p[k + 2]; p[k] += (x - o[k]) * r; p[k + 1] += (y - o[k + 1]) * r - 13 * h * h; p[k + 2] += (z - o[k + 2]) * r; o[k] = x; o[k + 1] = y; o[k + 2] = z }
      for (let it = 0; it < 7; it++) { for (let k = 0; k < LINK.length; k++) this.pull(LINK[k][0] * 3, LINK[k][1] * 3, this.L[k], 0); for (let k = 0; k < FOLD.length; k++) this.pull(FOLD[k][0] * 3, FOLD[k][1] * 3, this.F[k], 1); this.pull(KL * 3, KR * 3, .15, 1); this.pull(FL * 3, FR * 3, .12, 1); this.pull(EL * 3, ER * 3, .34, 1); for (const q of HIP) this.pull(q[0] * 3, q[1] * 3, .78, 1); this.pull(KL * 3, KR * 3, .52, 2); this.pull(FL * 3, FR * 3, .8, 2); this.pull(SL * 3, KL * 3, .42, 1); this.pull(SR * 3, KR * 3, .42, 1)
        // 무릎은 앞으로, 팔꿈치는 뒤로만 굽는다
        if (it === 3) { this.frame(this.Qb); this.bend(HL, KL, FL, 1); this.bend(HR, KR, FR, 1); this.bend(SL, EL, WL, -1); this.bend(SR, ER, WR, -1) } }
      for (let i = 0; i < N; i++) { const k = i * 3, g = W.floor(p[k], p[k + 2], gy + .6) + RAD[i]; if (p[k + 1] < g) { const vy = p[k + 1] - o[k + 1]; p[k + 1] = g; o[k + 1] = g + vy * .22; const dx = p[k] - o[k], dz = p[k + 2] - o[k + 2], d = Math.hypot(dx, dz); if (d > 1e-7) { const v = d / h, f = Math.max(0, 1 - (11 + v * .55) * h / v); o[k] = p[k] - dx * f; o[k + 2] = p[k + 2] - dz * f } touch++; on++ } }
      // 몸이 바닥에 닿아 있으면 온몸이 함께 느려진다. 오래 미끄러질수록 더 세게 멈춘다
      { const f = Math.exp(-(on > 1 ? .9 + Math.max(0, this.t - 1.2) * 1.6 : .12) * h); for (let k = 0; k < N * 3; k += 3) { o[k] = p[k] - (p[k] - o[k]) * f; o[k + 2] = p[k + 2] - (p[k + 2] - o[k + 2]) * f } }
      // 빠르게 쓸릴 때는 몸이 가던 방향에 가로놓이며 옆으로 구른다
      if (on > 1 && this.v > 2.5) { let vx = 0, vy = 0, vz = 0, cx = 0, cy = 0, cz = 0; for (let k = 0; k < N * 3; k += 3) { vx += p[k] - o[k]; vy += p[k + 1] - o[k + 1]; vz += p[k + 2] - o[k + 2]; cx += p[k]; cy += p[k + 1]; cz += p[k + 2] } vx /= N; vy /= N; vz /= N; cx /= N; cy /= N; cz /= N; const l = Math.hypot(vx, vz) || 1, ux = vx / l, uz = vz / l, yx = (p[6] + p[9] - p[0] - p[3]), yz = (p[8] + p[11] - p[2] - p[5]), yl = Math.hypot(yx, yz) || 1, al = (yx * ux + yz * uz) / yl, ac = (-yx * uz + yz * ux) / yl, w = Math.min(10, this.v * .8) * (1 - .6 * Math.abs(al)) * h, wy = 5 * al * (ac >= 0 ? 1 : -1) * h, g = 1 - Math.exp(-7 * h)
        for (let k = 0; k < N * 3; k += 3) { const rx = p[k] - cx, ry = p[k + 1] - cy, rz = p[k + 2] - cz, f = rx * ux + rz * uz, tx = vx + ux * ry * w - rz * wy, ty = vy - f * w, tz = vz + uz * ry * w + rx * wy; o[k] += (p[k] - tx - o[k]) * g; o[k + 1] += (p[k + 1] - ty - o[k + 1]) * g; o[k + 2] += (p[k + 2] - tz - o[k + 2]) * g } }
      // 벽과 차: 몸통과 머리, 발만 본다
      for (const i of [HL, HR, SL, SR, HD, FL, FR]) { const k = i * 3; Q.x = p[k]; Q.z = p[k + 2]; const n = W.push(Q, RAD[i] + .03, gy); if (n) this.slide(k, n) ; if (cars) for (const q of cars) { if (q.on === false || q.off || p[k + 1] > (q.y || 0) + 1.5) continue; Q.x = p[k]; Q.z = p[k + 2]; Q.y = q.y || 0; const m = push(Q, RAD[i], q, q.hl || 2.3, q.hw || .95); if (m) this.slide(k, m) } }
      // 아주 빠를 때 벽을 건너뛰지 않게, 몸 한가운데가 지나온 길에 벽이 있는지 본다
      if (this.v > 5) { this.center(b); A.x = a0.x; A.y = a0.y + .25; A.z = a0.z; E.x = b.x; E.y = A.y; E.z = b.z; const L = Math.hypot(E.x - A.x, E.z - A.z); if (L > .02) { const e = .5 / L; E.x += (b.x - a0.x) * e; E.z += (b.z - a0.z) * e; const t = W.ray(A, E); if (t < 1) { const bx = a0.x - b.x, bz = a0.z - b.z; for (let k = 0; k < N * 3; k += 3) { const vx = p[k] - o[k], vz = p[k + 2] - o[k + 2]; p[k] += bx; p[k + 2] += bz; o[k] = p[k] + vx * .18; o[k + 2] = p[k + 2] + vz * .18 } } } }

    }
    let mx = 0, mz = 0, my = 0; for (const i of [HL, HR, SL, SR]) { const k = i * 3; mx += p[k] - o[k]; my += p[k + 1] - o[k + 1]; mz += p[k + 2] - o[k + 2] } this.v = Math.hypot(mx, my, mz) / 4 / h; this.touch = touch; this.still = this.v < .45 && touch ? this.still + dt : 0 }
  slide(k, n) { const p = this.p, o = this.o; let dx = p[k] - o[k], dz = p[k + 2] - o[k + 2]; const v = dx * n.nx + dz * n.nz; if (v < 0) { dx -= n.nx * v * 1.25; dz -= n.nz * v * 1.25 } p[k] = Q.x; p[k + 2] = Q.z; o[k] = Q.x - dx * .9; o[k + 2] = Q.z - dz * .9 }
  pull(i, j, L, min) { const p = this.p, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (min === 1 && d >= L || min === 2 && d <= L) return; const k = (d - L) / d * .5; p[i] += dx * k; p[i + 1] += dy * k; p[i + 2] += dz * k; p[j] -= dx * k; p[j + 1] -= dy * k; p[j + 2] -= dz * k }
  bend(i, m, j, s) { const p = this.p; i *= 3; m *= 3; j *= 3; const d = ((p[m] - (p[i] + p[j]) / 2) * Z.x + (p[m + 1] - (p[i + 1] + p[j + 1]) / 2) * Z.y + (p[m + 2] - (p[i + 2] + p[j + 2]) / 2) * Z.z) * s; if (d >= .015) return; const k = (.015 - d) * .5 * s; p[m] += Z.x * k; p[m + 1] += Z.y * k; p[m + 2] += Z.z * k; for (const q of [i, j]) { p[q] -= Z.x * k * .5; p[q + 1] -= Z.y * k * .5; p[q + 2] -= Z.z * k * .5 } }
  center(v) { return v.set((this.p[0] + this.p[3]) / 2, (this.p[1] + this.p[4]) / 2, (this.p[2] + this.p[5]) / 2) }
  // 점을 따라 뼈를 맞춘다
  pose() { const H = this.H, P = this.pel; H.mesh.updateMatrixWorld(true); this.frame(this.Qb); q0.copy(this.Qb).multiply(this.Qp); P.parent.getWorldQuaternion(q1).invert(); P.quaternion.copy(q1.multiply(q0)); P.updateWorldMatrix(false, true); this.B[HL].getWorldPosition(a); this.B[HR].getWorldPosition(b); a.add(b).multiplyScalar(.5); this.center(b); P.parent.worldToLocal(a); P.parent.worldToLocal(b); P.position.add(b.sub(a)); P.updateWorldMatrix(false, true)
    this.aim(this.neck, this.B[HD], HD); for (const [i, j] of [[SL, EL], [EL, WL], [SR, ER], [ER, WR], [HL, KL], [KL, FL], [HR, KR], [KR, FR]]) this.aim(this.B[i], this.B[j], j, i) }
  aim(bone, kid, j, i) { bone.updateWorldMatrix(true, true); bone.getWorldPosition(a); kid.getWorldPosition(b).sub(a).normalize(); this.get(j, c); if (i === undefined) c.sub(a); else c.sub(X.fromArray(this.p, i * 3)); c.normalize(); q0.setFromUnitVectors(b, c); bone.parent.getWorldQuaternion(q1); const k = q1.clone().invert().multiply(q0).multiply(q1); bone.quaternion.premultiply(k); bone.updateWorldMatrix(false, true) }
  // 일어나기: 누운 자세를 기억해 두고 평소 동작으로 서서히 섞는다
  facing() { this.frame(this.Qb); const up = Z.y; const s = up > 0 ? -1 : 1; return Math.atan2(Y.x * s, Y.z * s) }
  keep() { for (const e of this.all) e.q.copy(e.b.quaternion); this.pp.copy(this.pel.position) }
  // 일어선 뒤의 자세를 기억했다가 섞기 전에 매번 되돌린다 (섞인 값이 쌓이지 않게)
  goal() { for (const e of this.all) (e.t ||= new T.Quaternion()).copy(e.b.quaternion) }
  rest() { for (const e of this.all) e.b.quaternion.copy(e.t) }
  // 팔과 머리는 먼저 제자리로 온다. 안 그러면 만세를 하며 일어선다
  mix(k) { const S = (k) => k * k * (3 - 2 * k), e = S(k), f = S(Math.min(1, k * 2.4)); for (const q of this.all) { q.s.copy(q.b.quaternion); q.b.quaternion.copy(q.q).slerp(q.s, q.arm ? f : e) } this.pel.position.lerpVectors(this.pp, this.p0, e) }
  // 일어나는 동안 몸에서 가장 낮은 곳이 땅에 닿도록 올리거나 내릴 높이
  lift(g, k) { this.H.mesh.updateMatrixWorld(true); let m = -9; for (let i = 0; i < N; i++) { this.B[i].getWorldPosition(a); m = Math.max(m, g + RAD[i] - a.y) } this.pel.getWorldPosition(a); m = Math.max(m, g + .11 - a.y); return m * Math.min(1, (1 - k) * 5) }
  end() { this.on = false; if (this.pel) this.pel.position.copy(this.p0) }
}
