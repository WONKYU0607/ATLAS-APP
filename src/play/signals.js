import * as T from 'three'
// 교차로 신호: 방향마다 차례로 초록불이 켜지고, 차가 서는 동안 그 길을 가로지르는 횡단보도가 열린다
const YEL = 2.6, CLR = 1.6, WALK = 1.5, MAXH = 260
export class Signals {
  constructor() { this.cl = []; this.t = 40; this.ver = 0 }
  // 지도 조각이 들어오면 그 안의 교차로를 등록한다. 가까이 붙은 교차로(중앙분리대 양쪽)는 한 신호로 묶는다
  add(t, H) { const hit = new Set(); for (const j of t.jx || []) { let c = this.cl.find(k => k.js.some(q => Math.hypot(q.x - j.x, q.z - j.z) < q.w + j.w + 12)); if (!c) { c = { js: [], arms: [], off: 0, id: Math.abs(Math.sin(j.x * 12.9 + j.z * 78.2) * 43758) % 1 }; this.cl.push(c) } c.js.push({ x: j.x, z: j.z, w: j.w, t }); for (const a of j.arms) { const m = this.find(t, a); if (!m) continue; const z = { ...a, t, c, e: m.e, s: m.s, in: m.away > 0 ? -1 : 1, jx: j.x, jz: j.z, y: H(a.x, a.z) }; c.arms.push(z); (m.e.zs ||= []).push(z) } hit.add(c) } for (const c of hit) this.plan(c); this.ver++ }
  find(t, a) { let best = null, bd = 1.4; for (const e of t.edges) for (let i = 1; i < e.pts.length; i++) { const p = e.pts[i - 1], q = e.pts[i], L = e.s[i] - e.s[i - 1]; if (L < .01) continue; const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, k = (a.x - p[0]) * dx + (a.z - p[1]) * dz; if (k < -.3 || k > L + .3) continue; const d = Math.abs((a.x - p[0]) * -dz + (a.z - p[1]) * dx), al = dx * a.ux + dz * a.uz; if (d < bd && Math.abs(al) > .9) { bd = d; best = { e, s: e.s[i - 1] + Math.max(0, Math.min(L, k)), away: al } } } return best }
  drop(t) { for (const c of this.cl) { const n = c.js.length; c.js = c.js.filter(j => j.t !== t); if (c.js.length === n) continue; c.arms = c.arms.filter(a => a.t !== t); if (c.js.length) this.plan(c) } this.cl = this.cl.filter(c => c.js.length); this.ver++ }
  // 신호 순서: 마주 보는 두 방향을 잇따라 켜서, 옆 횡단보도가 건널 만큼 오래 열려 있게 한다
  plan(c) { if (!c.arms.length) { c.ph = []; c.T = 1; return } const m = c.arms.reduce((a, b) => b.hh > a.hh ? b : a), ax = Math.atan2(m.uz, m.ux), inc = [0, 0, 0, 0], need = [0, 0, 0, 0]; for (const a of c.arms) { a.b = ((Math.round((Math.atan2(a.uz, a.ux) - ax) / 1.5708) % 4) + 4) % 4; if (!a.e.ow || a.in === 1) inc[a.b] = Math.max(inc[a.b], a.hh) } for (const a of c.arms) for (const k of [1, -1]) { const f = this.far(a, k); a[k > 0 ? 'fp' : 'fm'] = f; if (f) need[a.b] = Math.max(need[a.b], f.len / WALK + 4) }
    const ph = []; for (const b of [0, 2, 1, 3]) if (inc[b]) ph.push({ b, g: Math.min(13, 7 + inc[b] * .7) }); const win = (b) => ph.map((p, i) => i).filter(i => ph[i].b >= 0 && (ph[i].b - b) % 2 !== 0), dur = (p) => p.g + YEL + CLR; let solo = 0
    for (let b = 0; b < 4; b++) { if (!need[b]) continue; const w = win(b); if (!w.length) { solo = Math.max(solo, need[b]); continue } const s = w.reduce((a, i) => a + dur(ph[i]), -CLR); if (s < need[b]) ph[w[w.length - 1]].g += need[b] - s } if (solo) ph.push({ b: -1, g: solo }); let t = 0; for (const p of ph) { p.t = t; t += dur(p) } c.ph = ph; c.T = t; c.off = c.id * t
    c.win = [0, 1, 2, 3].map(b => { let w = win(b); if (!w.length) w = ph.map((p, i) => i).filter(i => ph[i].b < 0); return w.length ? [ph[w[0]].t, ph[w[w.length - 1]].t + dur(ph[w[w.length - 1]]) - CLR] : null }) }
  now(c) { return (this.t + c.off) % c.T }
  // 차 신호: 0 빨강, 1 노랑, 2 초록
  car(c, b) { const t = this.now(c); for (const p of c.ph) if (p.b === b && t >= p.t && t < p.t + p.g + YEL) return t < p.t + p.g ? 2 : 1; return 0 }
  // 보행 신호에 남은 시간 (0 이면 빨강)
  walk(a) { const w = a.c.win?.[a.b]; if (!w) return 0; const t = this.now(a.c); return t >= w[0] + .8 && t < w[1] ? w[1] - t : 0 }
  // 횡단보도 a 를 k 쪽에서 건너면 닿는 곳. 좁은 중앙분리대를 끼고 나란한 횡단보도는 한 번에 이어 건넌다
  far(a, k) { let z = a, len = 2 * a.hh + 1.1; for (let n = 0; n < 3; n++) { const bx = z.x + a.uz * k * (z.hh + .55), bz = z.z - a.ux * k * (z.hh + .55); let nx = null, nd = 7; for (const q of a.c.arms) { if (q === z || q === a || Math.abs(q.ux * a.ux + q.uz * a.uz) < .9) continue; const ox = q.x - bx, oz = q.z - bz, ac = (ox * a.uz - oz * a.ux) * k - q.hh, al = Math.abs(ox * a.ux + oz * a.uz); if (ac > -1.5 && ac < nd && al < 4) { nd = ac; nx = q } } if (!nx) break; len += Math.max(0, nd) + 2 * nx.hh; z = nx } return { z, len, x: z.x + a.uz * k * (z.hh + .55), y: z.y, zz: z.z - a.ux * k * (z.hh + .55) } }
  inside(o, c) { return c.js.some(j => Math.abs(j.x - o.x) < j.w + 2 && Math.abs(j.z - o.z) < j.w + 2 && Math.hypot(j.x - o.x, j.z - o.z) < j.w + 2) }
  // 초록불이어도 다른 방향 차가 교차로에 남아 있거나, 건너편에 들어갈 자리가 없으면 정지선에서 기다린다
  full(c, z, cars, tr) { const n = c.next, t = this.now(z.c), fresh = z.c.ph.some(p => p.b === z.b && t >= p.t && t < p.t + 5); for (const o of cars) { if (o === c || !o.on || !o.e) continue; if (Math.abs(o.x - c.x) > 60 || Math.abs(o.z - c.z) > 60) continue; if (fresh && o.sb && o.sb.c === z.c && o.sb.b !== z.b && this.inside(o, z.c)) return true; if (n && o.e === n[0] && o.dir === n[1] && o.v < 1.5 && tr.ln(n[0], c.ln) === tr.ln(n[0], o.ln) && o.s < z.hh + 5 + 2 * (c.hl || 2.35) + (o.hl || 2.35)) return true } return false }
  // 이 길을 달리는 차 앞의 정지선까지 남은 거리. 신호에 걸리지 않으면 99
  stop(c, left, cars, tr) { let g = 99; const see = (e, dir, base) => { for (const z of e.zs || []) { if (z.in !== dir) continue; const d = base + (dir > 0 ? z.s : e.len - z.s) - 2.7 - (c.hl || 2.35); if (d < -1.3) { if (base <= 0) c.sb = z; continue } if (d > 45) continue; const s = this.car(z.c, z.b); if ((s === 2 || s === 1 && d < c.v * c.v / 7) && !(d > -.5 && d < 14 && this.full(c, z, cars, tr))) continue; g = Math.min(g, d) } }; see(c.e, c.dir, -c.s); if (c.next && left < 40) see(c.next[0], c.next[1], left); return g }
}
// 켜진 등만 모아 한 번에 그린다
const o = new T.Object3D(), col = new T.Color(), C = { r: 0xff3b2a, y: 0xffb52e, g: 0x35f08a }, NMAX = 420
export class Lamps {
  constructor(scene) { this.m = new T.InstancedMesh(new T.CircleGeometry(1, 14), new T.MeshBasicMaterial({ color: 0xffffff }), NMAX); this.m.frustumCulled = false; this.m.count = 0; this.m.setColorAt(0, col.set(0xffffff)); this.m.instanceColor.array.fill(1); this.m.userData.keepGeo = 1; scene.add(this.m); this.last = -1; this.sc = scene }
  dispose() { this.sc.remove(this.m); this.m.geometry.dispose(); this.m.material.dispose(); this.m.dispose() }
  put(x, y, z, nx, nz, r, c) { if (this.n >= NMAX) return; o.position.set(x, y, z); o.rotation.set(0, Math.atan2(nx, nz), 0); o.scale.setScalar(r); o.updateMatrix(); this.m.setMatrixAt(this.n, o.matrix); this.m.setColorAt(this.n++, col.set(c)) }
  draw(S, cx, cz) { const k = Math.floor(S.t * 5); if (k === this.last) return; this.last = k; this.n = 0
    for (const c of S.cl) { if (!c.arms.length || Math.abs(c.js[0].x - cx) + Math.abs(c.js[0].z - cz) > MAXH * 1.4) continue; const L = [0, 1, 2, 3].map(b => S.car(c, b)); for (const a of c.arms) { if (Math.hypot(a.x - cx, a.z - cz) > MAXH) continue
      if (a.m) for (const s of [1, -1]) { const v = L[s > 0 ? a.b : (a.b + 2) % 4], i = v, rx = -a.uz, rz = a.ux, q = 4.8 + i * .5; this.put(a.m[0] + rx * q + a.ux * .2 * s, a.m[2] + 6.05, a.m[1] + rz * q + a.uz * .2 * s, a.ux * s, a.uz * s, .17, v === 2 ? C.g : v ? C.y : C.r) }
      if (!a.p.length || Math.hypot(a.x - cx, a.z - cz) > 120) continue; const w = S.walk(a), need = Math.max(a.fp?.len || 0, a.fm?.len || 0) / WALK + .8, go = w > need, on = go || w > 0 && k % 5 < 3; for (const p of a.p) { if (w > 0 && !on) continue; this.put(p[0] + p[2] * .125, p[4] + (w > 0 ? 2.33 : 2.63), p[1] + p[3] * .125, p[2], p[3], .105, w > 0 ? C.g : C.r) } } }
    this.m.count = this.n; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true }
}
