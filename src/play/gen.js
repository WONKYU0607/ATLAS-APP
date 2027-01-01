// 지도 조각 → 게임 세계 (건물·도로·물·나무·충돌선). 화면과 무관한 계산만 한다
import earcut from 'earcut'
import { readTile } from './mvt.js'
export const CELL = 240
const C = 40075016.686
const merc = (lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2
export const project = (o) => { const k = C * Math.cos(o.lat * Math.PI / 180), mx = o.lng / 360 + .5, my = merc(o.lat); return { k, mx, my, fwd: (lat, lng) => [(lng / 360 + .5 - mx) * k, (merc(lat) - my) * k], tile: (x, z, Z = 14) => [Math.floor((x / k + mx) * 2 ** Z), Math.floor((z / k + my) * 2 ** Z)] } }
// 도로 종류별 [차도 반폭(양방향), 차도 반폭(일방), 보도 폭, 등급]
const ROAD = { motorway: [10, 6, 0, 6], trunk: [10, 6.2, 2.6, 5], primary: [9, 5.6, 3, 5], secondary: [7, 4.8, 2.8, 4], tertiary: [5.2, 4, 2.2, 3], minor: [3.3, 2.7, 1.5, 2], service: [2.3, 2.1, 0, 1], track: [1.8, 1.8, 0, 0], path: [1.4, 1.4, 0, 0], busway: [3.5, 3.5, 0, 1], raceway: [5, 5, 0, 0] }
export const rnd = (x, z, s = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + s * 37.719) * 43758.5453; return v - Math.floor(v) }
const area2 = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2 }
export const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c }
const inPoly = (x, z, p) => { if (x < p.bb[0] || x > p.bb[2] || z < p.bb[1] || z > p.bb[3]) return false; if (!inRing(x, z, p.rings[0])) return false; for (let i = 1; i < p.rings.length; i++) if (inRing(x, z, p.rings[i])) return false; return true }
export class Grid { constructor(s = 24) { this.s = s; this.m = new Map() }
  add(x0, z0, x1, z1, v) { const s = this.s; for (let a = Math.floor(Math.min(x0, x1) / s), A = Math.floor(Math.max(x0, x1) / s); a <= A; a++) for (let b = Math.floor(Math.min(z0, z1) / s), B = Math.floor(Math.max(z0, z1) / s); b <= B; b++) { const k = a * 100003 + b; const l = this.m.get(k); l ? l.push(v) : this.m.set(k, [v]) } }
  near(x, z, r, f) { const s = this.s; for (let a = Math.floor((x - r) / s), A = Math.floor((x + r) / s); a <= A; a++) for (let b = Math.floor((z - r) / s), B = Math.floor((z + r) / s); b <= B; b++) { const l = this.m.get(a * 100003 + b); if (l) for (let i = 0; i < l.length; i++) if (f(l[i]) === true) return true } return false } }
export const segDist = (x, z, a) => { const dx = a[2] - a[0], dz = a[3] - a[1], L = dx * dx + dz * dz; const t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) }

// 조각 경계에서 정확히 잘라 이웃 조각과 겹치지 않게 한다 (원본은 경계 밖으로 30m쯤 더 들어 있음)
function clipRing(r, E) { let out = r.map(q => [q[0], q[1]]); for (const [ax, lim, sg] of [[0, 0, 1], [0, E, -1], [1, 0, 1], [1, E, -1]]) { const src = out; out = []; const ins = (p) => (p[ax] - lim) * sg >= 0; for (let i = 0; i < src.length; i++) { const a = src[i], b = src[(i + 1) % src.length], A = ins(a), B = ins(b); if (A) out.push(a); if (A !== B) { const t = (lim - a[ax]) / (b[ax] - a[ax]), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; c[ax] = lim; out.push(c) } } if (!out.length) break } return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return p[0] !== q[0] || p[1] !== q[1] }) }
function clipLine(g, E) { const res = []; let cur = null; for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i]; let t0 = 0, t1 = 1, ok = true; for (const ax of [0, 1]) { const d = b[ax] - a[ax]; for (const [lim, sg] of [[0, 1], [E, -1]]) { const n = (lim - a[ax]) * sg, m = d * sg; if (m === 0) { if (n > 0) ok = false } else if (m > 0) t0 = Math.max(t0, n / m); else t1 = Math.min(t1, n / m) } } if (!ok || t0 >= t1) { cur = null; continue } const at = (t) => t <= 0 ? a : t >= 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (!cur || t0 > 0) { cur = [at(t0)]; res.push(cur) } cur.push(at(t1)); if (t1 < 1) cur = null } return res }
class Buf { constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = [] }
  v(x, y, z, nx, ny, nz, u, v, c, s) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.s.push(s) }
  out() { return { p: new Float32Array(this.p), n: new Float32Array(this.n), u: new Float32Array(this.u), c: new Float32Array(this.c), s: new Float32Array(this.s) } } }
class Flat { constructor() { this.p = []; this.c = [] }
  tri(a, b, c, col) { const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0; const q = up ? [a, b, c] : [a, c, b]; for (const v of q) { this.p.push(v[0], 0, v[1]); this.c.push(col[0], col[1], col[2]) } }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col) }
  disc(x, z, r, col, n = 10) { for (let i = 0; i < n; i++) { const a = i / n * 6.28319, b = (i + 1) / n * 6.28319; this.tri([x, z], [x + Math.cos(a) * r, z + Math.sin(a) * r], [x + Math.cos(b) * r, z + Math.sin(b) * r], col) } }
  strip(a, b, h, col, off = 0) { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .01) return; const nx = -dz / L, nz = dx / L; const o = (p, w) => [p[0] + nx * w, p[1] + nz * w]; this.quad(o(a, off - h), o(a, off + h), o(b, off + h), o(b, off - h), col) }
  poly(p, col) { const f = [], h = []; p.rings.forEach((r, i) => { if (i) h.push(f.length / 2); for (const q of r) f.push(q[0], q[1]) }); const t = earcut(f, h); for (let i = 0; i < t.length; i += 3) this.tri([f[t[i] * 2], f[t[i] * 2 + 1]], [f[t[i + 1] * 2], f[t[i + 1] * 2 + 1]], [f[t[i + 2] * 2], f[t[i + 2] * 2 + 1]], col) }
  out() { return { p: new Float32Array(this.p), c: new Float32Array(this.c) } } }
const lin = (h) => [16, 8, 0].map(s => { const v = ((h >> s) & 255) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 })
const K = { side: lin(0xbdb6a8), asph: lin(0x4b5055), alley: lin(0x62666a), path: lin(0xcabfa9), white: lin(0xf0eee7), grass: lin(0x8fb060), wood: lin(0x6f9a4c), park: lin(0x93b465), sand: lin(0xe2d2a4), water: lin(0x4f93b5), plaza: lin(0xc9c1b2), rail: lin(0x77706a), pitch: lin(0x6ba05a), farm: lin(0xb9b878), cem: lin(0x9db183), school: lin(0xcdbf9f) }
const hexes = (l) => l.map(lin)
export const STYLES = {
  kr: { wall: hexes([0xe6ddcd, 0xd8d2c8, 0xc0825f, 0xb5745a, 0xeceae4, 0xcdbda4, 0xa9b2b4, 0xd3c3ab]), tall: hexes([0xe9e6de, 0xd9dde0, 0xc9cfd1, 0xe2d8c8, 0x9fabb1]), roof: hexes([0x5f9a72, 0x6ba37c, 0x9a9c98, 0xa9a69e, 0x8c8f8d]), low: [9, 17], center: lin(0xf0b429), palm: 0, gable: 0 },
  us: { wall: hexes([0xf0e6d2, 0xe8d3b4, 0xf4efe6, 0xd9b48c, 0xe3c7b0, 0xcfd6cf, 0xe9dcc8, 0xc98f6e]), tall: hexes([0xe6ddcf, 0xd2d6d8, 0xcdbba2, 0xb9c3c8]), roof: hexes([0xb9b4a8, 0xa39c90, 0xc9c3b6, 0x8f8a80]), tile: hexes([0xa9573c, 0x8b6a55, 0x77716b, 0x9c6b4c]), low: [4.2, 7.5], center: lin(0xf0b429), palm: .6, gable: 1 },
  eu: { wall: hexes([0xf0dfc0, 0xe8c9a0, 0xf3e9da, 0xe2b48d, 0xd9cdb8, 0xefd3b2, 0xe6bfa0]), tall: hexes([0xe9e0d0, 0xd8d8d4, 0xe3cfb0]), roof: hexes([0xb86b4b, 0xa85f45, 0x9a9690, 0xc07a58]), tile: hexes([0xb5603f, 0xa4553a, 0xc07350]), low: [9, 15], center: K.white, palm: .25, gable: 1 } }

export function buildTile(buf, Z, X, Y, origin, styleId, marks = []) {
  const st = STYLES[styleId] || STYLES.eu, pr = project(origin), S = 2 ** Z
  const L = readTile(buf, ['building', 'transportation', 'landuse', 'landcover', 'park', 'water'])
  const conv = (l) => { const e = l.extent; return (p) => [((X + p[0] / e) / S - pr.mx) * pr.k, ((Y + p[1] / e) / S - pr.my) * pr.k] }
  const size = pr.k / S, ox = (X / S - pr.mx) * pr.k, oz = (Y / S - pr.my) * pr.k
  const own = (x, z) => x >= ox && x < ox + size && z >= oz && z < oz + size
  const polys = (l, f) => { const c = conv(l), out = []; let cur = null; for (const g0 of f.geom) { if (g0.length < 3) continue; const ext = area2(g0) > 0; const g = clipRing(g0, l.extent); if (g.length < 3) { if (ext) cur = 0; continue } const r = g.map(c); if (Math.abs(area2(r)) < .3) continue; r.raw = g
      if (!ext && cur === 0) continue
      if (ext || !cur) { cur = { rings: [r] }; out.push(cur) } else cur.rings.push(r) }
    for (const p of out) { const xs = p.rings[0].map(q => q[0]), zs = p.rings[0].map(q => q[1]); p.bb = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; p.area = Math.abs(area2(p.rings[0])) } return out }
  const cells = new Map(), cell = (x, z) => { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), k = cx + ',' + cz; let c = cells.get(k); if (!c) cells.set(k, c = { cx, cz, b: new Buf(), sw: new Flat(), as: new Flat(), mk: new Flat(), seg: [], tree: [], rail: [] }); return c }
  // 1) 바닥
  const gA = new Flat(), gW = new Flat(), water = [], green = []
  const addA = (name, pick) => { const l = L[name]; if (!l) return; for (const f of l.list) { if (f.type !== 3) continue; const k = pick(f.tags); if (!k) continue; for (const p of polys(l, f)) { gA.poly(p, K[k[0]]); if (k[1]) green.push([p, k[1]]) } } }
  addA('landuse', t => ({ cemetery: ['cem', .15], school: ['school', 0], university: ['school', .05], college: ['school', .05], pitch: ['pitch', 0], playground: ['sand', 0], stadium: ['pitch', 0], zoo: ['park', .4], theme_park: ['plaza', .15], track: ['sand', 0] })[t.class])
  addA('landcover', t => ({ grass: ['grass', t.subclass === 'golf_course' ? .25 : .3], wood: ['wood', 1], farmland: ['farm', 0], sand: ['sand', 0], rock: ['plaza', 0], wetland: ['grass', .1] })[t.class])
  addA('park', t => ['national_park', 'protected_area'].includes(t.class) ? null : ['park', .45])
  if (L.water) for (const f of L.water.list) { if (f.type !== 3 || f.tags.brunnel === 'tunnel') continue; for (const p of polys(L.water, f)) { gW.poly(p, K.water); water.push(p) } }
  const inWater = (x, z) => { for (const p of water) if (inPoly(x, z, p)) return true; return false }
  // 2) 건물
  const walls = new Grid(24), blds = []
  const lb = L.building; if (lb) { const E = lb.extent
    for (const f of lb.list) { if (f.type !== 3 || f.tags.hide_3d) continue
      let h = +f.tags.render_height || 5, y0 = +f.tags.render_min_height || 0; const unknown = Math.abs(h - 5) < .01
      for (const p of polys(lb, f)) { const r0 = p.rings[0]; let cx = 0, cz = 0; for (const q of r0) { cx += q[0]; cz += q[1] } cx /= r0.length; cz /= r0.length
        if (marks.some(m => Math.hypot(cx - m.x, cz - m.z) < m.r && h >= m.minH)) continue
        const q = rnd(Math.round(cx), Math.round(cz)); let hh = h
        if (unknown) { hh = p.area < 25 ? 3 : st.low[0] + (st.low[1] - st.low[0]) * q * q; if (p.area > 1400) hh = Math.max(hh, 9 + q * 7) }
        if (hh - y0 < .5) continue
        blds.push({ p, h: hh, y0, cx, cz, q })
        if (y0 < 3.2) for (const r of p.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r.raw[j], b = r.raw[i]; if (a[0] === b[0] && (a[0] <= 0 || a[0] >= E) || a[1] === b[1] && (a[1] <= 0 || a[1] >= E)) continue; const s = [r[j][0], r[j][1], r[i][0], r[i][1], hh]; walls.add(s[0], s[1], s[2], s[3], s); const mx = (s[0] + s[2]) / 2, mz = (s[1] + s[3]) / 2; cell(mx, mz).seg.push(...s) } } } }
  const bgrid = new Grid(40); for (const b of blds) bgrid.add(b.p.bb[0], b.p.bb[1], b.p.bb[2], b.p.bb[3], b)
  const inBld = (x, z) => bgrid.near(x, z, 0, b => b.y0 < 3.2 && inPoly(x, z, b.p))
  // 3) 도로
  const roads = [], rg = new Grid(24), nodeN = new Map(), nk = (p) => Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2)
  const lt = L.transportation; if (lt) { const cv = conv(lt)
    for (const f of lt.list) { const t = f.tags
      if (f.type === 3) { if (t.class === 'path' || t.subclass === 'pedestrian' || t.class === 'bridge' || t.class === 'pier') for (const p of polys(lt, f)) { gA.poly(p, K.plaza); p.plaza = 1; water.length && (p.over = 1) } continue }
      if (f.type !== 2 || t.brunnel === 'tunnel' || t.indoor) continue
      const cls = (t.class || '').replace('_construction', ''), R = ROAD[cls]; const rail = cls === 'rail' || cls === 'transit'; if (!R && !rail) continue; if (rail && (+t.layer < 0 || t.service)) continue
      const steps = t.subclass === 'steps'
      for (const g of f.geom.flatMap(k => clipLine(k, lt.extent))) { const pts = []; for (const q of g) { const w = cv(q); if (!pts.length || Math.hypot(w[0] - pts[pts.length - 1][0], w[1] - pts[pts.length - 1][1]) > .4) pts.push(w) } if (pts.length < 2) continue
        const ow = t.oneway === 1 || t.oneway === -1; if (t.oneway === -1) pts.reverse()
        const o = { cls, pts, ow, rail, h: rail ? 1.7 : R[ow ? 1 : 0] * (t.ramp ? .7 : 1), sw: rail || t.ramp ? 0 : R[2], g: rail ? -1 : R[3], br: t.brunnel === 'bridge', steps, drive: !rail && R[3] >= 1 && cls !== 'busway' && !(cls === 'service' && /parking|drive/.test(t.service || '')) }
        o.hs = []; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; let cl = 99; if (o.g > 0 && o.g < 5) for (const k of [.15, .5, .85]) { const x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k; walls.near(x, z, o.h + 1, s => { cl = Math.min(cl, segDist(x, z, s)) }) }
          const w = Math.max(1.7, Math.min(o.h, cl - .35)); o.hs.push(w); const s = [a[0], a[1], b[0], b[1], w, o.sw, o]; rg.add(a[0], a[1], b[0], b[1], s) }
        if (o.g >= 2) for (const q of pts) { const k = nk(q); const c = nodeN.get(k) || { n: 0, set: new Set(), x: q[0], z: q[1], w: 0 }; c.n++; c.set.add(o); c.w = Math.max(c.w, o.h); nodeN.set(k, c) }
        roads.push(o) } } }
  const junc = new Grid(24), jl = []; for (const c of nodeN.values()) { let arms = 0; for (const o of c.set) { const e = nk(o.pts[0]) === nk([c.x, c.z]) || nk(o.pts[o.pts.length - 1]) === nk([c.x, c.z]); arms += e ? 1 : 2 } if (arms >= 3) { c.arms = arms; jl.push(c); junc.add(c.x - c.w - 2, c.z - c.w - 2, c.x + c.w + 2, c.z + c.w + 2, c) } }
  const nearJ = (x, z, pad) => junc.near(x, z, 0, c => Math.hypot(x - c.x, z - c.z) < c.w + pad)
  const onRoad = (x, z, pad) => rg.near(x, z, 14, s => s[6].g >= 0 && segDist(x, z, s) < s[4] + s[5] + pad)
  const onAsph = (x, z, pad) => rg.near(x, z, 12, s => s[6].g >= 1 && segDist(x, z, s) < s[4] + pad)
  for (const o of roads) { const P = o.pts, major = o.g >= 3
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], h = o.hs[i - 1], L0 = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L0, dz = (b[1] - a[1]) / L0; const c = cell((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      const col = o.rail ? K.rail : o.g >= 2 ? K.asph : o.g === 1 ? K.alley : K.path, lay = o.g === 0 || o.rail ? c.sw : c.as
      const nb = P[i + 1], bend = !nb || Math.abs((b[0] - a[0]) * (nb[1] - b[1]) - (b[1] - a[1]) * (nb[0] - b[0])) > .06 * L0 * Math.hypot(nb[0] - b[0], nb[1] - b[1]) || Math.abs(o.hs[i] - h) > .3, dn = o.g > 0 ? 10 : 6
      if (o.sw) { c.sw.strip(a, b, h + o.sw, K.side); if (bend) c.sw.disc(b[0], b[1], h + o.sw, K.side); if (i === 1) c.sw.disc(a[0], a[1], h + o.sw, K.side) }
      lay.strip(a, b, h, col); if (bend) lay.disc(b[0], b[1], h, col, dn); if (i === 1) lay.disc(a[0], a[1], h, col, dn)
      const n = Math.max(1, Math.ceil(L0 / 4))
      for (let k = 0; k < n; k++) { const s0 = k * L0 / n, s1 = (k + 1) * L0 / n, m = (s0 + s1) / 2, mx = a[0] + dx * m, mz = a[1] + dz * m; if (!own(mx, mz)) continue
        const q0 = [a[0] + dx * s0, a[1] + dz * s0], q1 = [a[0] + dx * s1, a[1] + dz * s1], phase = Math.floor((rnd(0, 0) + k) % 2) === 0
        if (major && !nearJ(mx, mz, 4)) { if (!o.ow) { c.mk.strip(q0, q1, .07, st.center, .16); c.mk.strip(q0, q1, .07, st.center, -.16) }
          const lanes = Math.max(1, Math.round((o.ow ? 2 * h : h) / 3.2)), lw = (o.ow ? 2 * h : h) / lanes; if (phase) for (let j = 1; j < lanes; j++) { if (o.ow) c.mk.strip(q0, q1, .07, K.white, -h + j * lw); else { c.mk.strip(q0, q1, .07, K.white, j * lw); c.mk.strip(q0, q1, .07, K.white, -j * lw) } } }
        // 다리 난간
        if (water.length && o.g >= 0 && inWater(mx, mz)) for (const sd of [1, -1]) { const w = (h + o.sw + .15) * sd, rx = mx - dz * w, rz = mz + dx * w; if (!inWater(rx, rz) || rg.near(rx, rz, 14, s => s[6] !== o && s[6].g >= 0 && segDist(rx, rz, s) < s[4] + s[5] - .1)) continue; const e = [q0[0] - dz * w, q0[1] + dx * w, q1[0] - dz * w, q1[1] + dx * w, 1.1]; c.seg.push(...e); c.rail.push(e) } }
      // 가로수
      if (o.sw >= 2 && !o.br) for (let s = 9 + 7 * rnd(a[0], a[1]); s < L0; s += 17) for (const sd of [1, -1]) { const w = (h + o.sw * .78) * sd, x = a[0] + dx * s - dz * w, z = a[1] + dz * s + dx * w; if (!own(x, z) || nearJ(x, z, 5) || onAsph(x, z, .5) || inBld(x, z) || walls.near(x, z, 1.6, q => segDist(x, z, q) < 1.5) || water.length && inWater(x, z)) continue; c.tree.push(x, z, .85 + .3 * rnd(x, z), rnd(x, z, 3) < st.palm ? 1 : 0) } } }
  // 횡단보도
  for (const c of jl) { if (c.w < 5 || !own(c.x, c.z)) continue; for (const o of c.set) { if (o.g < 3) continue; const P = o.pts, i = P.findIndex(q => nk(q) === nk([c.x, c.z])); for (const d of [1, -1]) { let j = i + d, left = c.w + 3.2, x = c.x, z = c.z, ok = false, ux, uz, hh; while (P[j]) { const L1 = Math.hypot(P[j][0] - x, P[j][1] - z); if (L1 >= left) { ux = (P[j][0] - x) / L1; uz = (P[j][1] - z) / L1; x += ux * left; z += uz * left; hh = o.hs[Math.min(j, j - d)]; ok = true; break } left -= L1; x = P[j][0]; z = P[j][1]; j += d } if (!ok || junc.near(x, z, 0, q => q !== c && Math.hypot(x - q.x, z - q.z) < q.w + 2)) continue; const ce = cell(x, z); for (let w = -hh + .6; w < hh - .3; w += 1.05) ce.mk.strip([x - uz * w - ux * 1.7, z + ux * w - uz * 1.7], [x - uz * w + ux * 1.7, z + ux * w + uz * 1.7], .26, K.white) } } }
  // 물가 막기
  for (const p of water) for (const r of p.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i], L0 = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L0 / 4)); for (let k = 0; k < n; k++) { const e = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n, .6]; const mx = (e[0] + e[2]) / 2, mz = (e[1] + e[3]) / 2; if (!own(mx, mz) || onRoad(mx, mz, .3)) continue; cell(mx, mz).seg.push(...e) } }
  // 공원·숲 나무
  for (const [p, dens] of green) { const step = dens >= 1 ? 8 : 13; for (let x = Math.ceil(p.bb[0] / step) * step; x < p.bb[2]; x += step) for (let z = Math.ceil(p.bb[1] / step) * step; z < p.bb[3]; z += step) { if (rnd(x, z, 7) > Math.max(.3, dens) * .8) continue; const tx = x + (rnd(x, z, 1) - .5) * step * .8, tz = z + (rnd(x, z, 2) - .5) * step * .8; if (!own(tx, tz) || !inPoly(tx, tz, p) || onRoad(tx, tz, 1) || inBld(tx, tz) || walls.near(tx, tz, 2.5, q => segDist(tx, tz, q) < 2.2) || water.length && inWater(tx, tz)) continue; const c = cell(tx, tz); if (c.tree.length > 4 * 170) continue; c.tree.push(tx, tz, .9 + .5 * rnd(tx, tz), rnd(tx, tz, 3) < st.palm * .5 ? 1 : 0) } }
  // 건물 모양
  for (const b of blds) { const c = cell(b.cx, b.cz), B = c.b, { p, h, y0, q } = b, H = h - y0; const tall = h > 26, pal = tall ? st.tall : st.wall, wc = pal[Math.floor(q * 997) % pal.length], seed = Math.floor(q * 90) + 1; const small = p.area < 260 && h < 9.5
    const kind = H < 2.6 ? 0 : small ? 5 : tall ? [1, 2, 3, 2, 3][Math.floor(q * 131) % 5] : [1, 1, 2][Math.floor(q * 57) % 3]; const shop = y0 < 1 && H > 7.5 && !small && p.area > 90 ? 4 : 0; const E = lb.extent
    const fl = Math.max(1, Math.round((H - shop) / 3.3))
    for (const r of p.rings) { const ccw = area2(r) > 0, outer = r === p.rings[0]; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const A = r.raw[j], D = r.raw[i]; if (A[0] === D[0] && (A[0] <= 0 || A[0] >= E) || A[1] === D[1] && (A[1] <= 0 || A[1] >= E)) continue
        const a = r[j], d = r[i], L0 = Math.hypot(d[0] - a[0], d[1] - a[1]); if (L0 < .05) continue; let nx = (d[1] - a[1]) / L0, nz = -(d[0] - a[0]) / L0; if (ccw !== outer) { nx = -nx; nz = -nz }
        const k = L0 < 2.2 ? 0 : kind, n = Math.max(1, Math.round(L0 / (kind === 3 ? 2.2 : 3.3)))
        const face = (ya, yb, u, v0, v1, s) => { const f = (w, y, uu, vv) => B.v(w[0], y, w[1], nx, 0, nz, uu, vv, wc, s); const cw = (d[0] - a[0]) * nz - (d[1] - a[1]) * nx > 0; const Q = [[a, ya, 0, v0], [d, ya, u, v0], [d, yb, u, v1], [a, yb, 0, v1]]; for (const m of cw ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) f(...Q[m]) }
        if (shop) face(y0, y0 + shop, Math.max(1, Math.round(L0 / 4.5)), 0, 1, (L0 < 2.2 ? 0 : 4) * 100 + seed)
        face(y0 + shop, h, n, 0, fl, k * 100 + seed) } }
    const r = p.rings[0]; const gable = st.gable && small && p.rings.length === 1 && r.length === 4
    if (gable) { const tc = (st.tile || st.roof)[Math.floor(q * 31) % (st.tile || st.roof).length]; const l = (m, n) => Math.hypot(m[0] - n[0], m[1] - n[1]); const P = l(r[0], r[1]) < l(r[1], r[2]) ? r : [r[1], r[2], r[3], r[0]], mid = (m, n) => [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2], m0 = mid(P[0], P[1]), m1 = mid(P[2], P[3]), rh = h + Math.min(2.6, l(P[0], P[1]) * .28)
      const T = (v, col) => { const u = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], w = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]]; let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const N = Math.hypot(...n) || 1; n = n.map(e => e / N); let V = v; const ce = [(v[0][0] + v[1][0] + v[2][0]) / 3 - b.cx, 0, (v[0][2] + v[1][2] + v[2][2]) / 3 - b.cz]; if (n[1] < -.01 || Math.abs(n[1]) <= .01 && n[0] * ce[0] + n[2] * ce[2] < 0) { V = [v[0], v[2], v[1]]; n = n.map(e => -e) } for (const e of V) B.v(...e, ...n, 0, 0, col, 0) }
      const at = (e, y) => [e[0], y, e[1]]; T([at(P[1], h), at(P[2], h), at(m1, rh)], tc); T([at(P[1], h), at(m1, rh), at(m0, rh)], tc); T([at(P[3], h), at(P[0], h), at(m0, rh)], tc); T([at(P[3], h), at(m0, rh), at(m1, rh)], tc); T([at(P[0], h), at(P[1], h), at(m0, rh)], wc); T([at(P[2], h), at(P[3], h), at(m1, rh)], wc) }
    else { const rc = st.roof[Math.floor(q * 311) % st.roof.length], f = [], hs = []; p.rings.forEach((g, i) => { if (i) hs.push(f.length / 2); for (const e of g) f.push(e[0], e[1]) }); const t = earcut(f, hs); for (let i = 0; i < t.length; i += 3) { const v = [0, 1, 2].map(k => [f[t[i + k] * 2], f[t[i + k] * 2 + 1]]); const up = (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[1][1] - v[0][1]) * (v[2][0] - v[0][0]) < 0; for (const e of up ? v : [v[0], v[2], v[1]]) B.v(e[0], h, e[1], 0, 1, 0, 0, 0, rc, 0) }
      if (p.area > 90 && h > 8 && H > 5 && inPoly(b.cx, b.cz, p)) { const w = Math.min(5, Math.sqrt(p.area) * .22), bh = 2.6; const e0 = r[0], e1 = r[1], A = Math.atan2(e1[1] - e0[1], e1[0] - e0[0]), co = Math.cos(A), si = Math.sin(A); const P = [[-w, -w * .7], [w, -w * .7], [w, w * .7], [-w, w * .7]].map(([x, z]) => [b.cx + x * co - z * si, b.cz + x * si + z * co]); for (let i = 0; i < 4; i++) { const a = P[i], d = P[(i + 1) % 4], l = Math.hypot(d[0] - a[0], d[1] - a[1]), nx = (d[1] - a[1]) / l, nz = -(d[0] - a[0]) / l; for (const [v, y] of [[a, h], [d, h + bh], [d, h], [a, h], [a, h + bh], [d, h + bh]]) B.v(v[0], y, v[1], nx, 0, nz, 0, 0, wc, 0) } for (const k of [0, 2, 1, 0, 3, 2]) B.v(P[k][0], h + bh, P[k][1], 0, 1, 0, 0, 0, rc, 0) } } }
  // 충돌용 안쪽 판정을 위해 건물 바닥선도 넘긴다
  const foot = blds.filter(b => b.y0 < 3.2).map(b => ({ bb: b.p.bb, rings: b.p.rings.map(r => r.map(q => [q[0], q[1]])), h: b.h }))
  const out = { ground: gA.out(), water: gW.out(), foot, waterPoly: water.map(p => ({ bb: p.bb, rings: p.rings.map(r => r.map(q => [q[0], q[1]])) })), roads: roads.filter(o => o.g >= 0).map(o => ({ cls: o.cls, g: o.g, ow: o.ow, h: Math.min(...o.hs), hs: o.hs, sw: o.sw, drive: o.drive, steps: o.steps, pts: o.pts })), cells: [], stat: { b: blds.length, r: roads.length, tall: Math.max(0, ...blds.map(b => b.h)), water: water.length } }
  for (const c of cells.values()) out.cells.push({ cx: c.cx, cz: c.cz, b: c.b.out(), sw: c.sw.out(), as: c.as.out(), mk: c.mk.out(), seg: new Float32Array(c.seg), tree: new Float32Array(c.tree), rail: new Float32Array(c.rail.flat()) })
  return out
}
export const transfers = (o) => { const t = []; const g = (x) => { for (const k in x) if (ArrayBuffer.isView(x[k])) t.push(x[k].buffer) }; g(o.ground); g(o.water); for (const c of o.cells) { g(c.b); g(c.sw); g(c.as); g(c.mk); g(c) } return t }
