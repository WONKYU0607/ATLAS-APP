import * as T from 'three'
import { Q, add, mat, loft, limb } from './util.js'
import { car, taxi, bus } from './cars.js'
import { traveler } from './people.js'
import { compact } from './compact.js'
import { rig, animate } from './hero.js'
import { newCar, stepCar, carHitCar } from './phys.js'
import { makeSky } from './mats.js'
import { World } from './world.js'
import { Traffic } from './traffic.js'
import { CITIES, loadCity, photo } from './places.js'

const $ = (i) => document.getElementById(i), TEST = location.hash.startsWith('#test')
const TILEJSON = 'https://tiles.openfreemap.org/planet'
let r
try { r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: TEST }) } catch (e) { $('note').textContent = '이 브라우저에서는 3D 화면을 켤 수 없습니다.'; throw e }
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.02; document.body.prepend(r.domElement)
const s = new T.Scene(), cam = new T.PerspectiveCamera(55, 1, .25, 3000), SUN = new T.Vector3(-.42, .74, .52).normalize()
const sky = makeSky(r); s.background = sky.bg; s.environment = sky.env; s.environmentIntensity = .75
const fog = s.fog = new T.Fog(0xcfd6da, 140, 720); s.add(new T.HemisphereLight(0xcfe2f8, 0xc4aa8a, 1.55))
const sun = new T.DirectionalLight(0xffdcae, 3.2), SR = 60; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .06; Object.assign(sun.shadow.camera, { left: -SR, right: SR, bottom: -SR, top: SR, near: 1, far: 520 }); s.add(sun, sun.target)

// ── 차 모형 ──
const wheelBase = (g) => { const w = []; g.traverse(o => { if (o.userData.wheel) w.push(o) }); const ms = w.map(o => { const d = o.userData.wheel; o.removeFromParent(); o.position.set(0, 0, 0); const m = compact(o, { simple: true }); m.traverse(q => { q.castShadow = false }); return { ...d, m } }); const body = compact(g); body.traverse(q => { if (q.isMesh) q.castShadow = q.material.type === 'MeshStandardMaterial' }); const root = new T.Group(); root.add(body); root.userData.body = body; root.userData.wheels = ms.map(q => { const p = new T.Group(); p.position.set(q.x, q.r, q.z); p.rotation.order = 'YXZ'; p.add(q.m); root.add(p); return { ...q, p } }); return root }
const clone = (o) => { const c = new T.Group(); c.add(o.userData.body.clone()); c.userData.wheels = o.userData.wheels.map(w => { const p = w.p.clone(); c.add(p); return { ...w, p } }); return c }
Q.v = .42
const mine = wheelBase(car('hatch', 0x62c3b4, '77마 2027')); mine.visible = false; s.add(mine)
const FLEET = { kr: () => [car('sedan', 0xf1f2f0, '123가 4567'), taxi(), car('suv', 0x33485c, '45나 8910'), bus(0x2c62b8, '301'), car('sedan', 0x8d2f2c, '88도 1122'), car('suv', 0xdfe3e4, '12하 3456'), car('hatch', 0x8a9096, '30우 7788')],
  us: () => [car('suv', 0xf1f2f0, '7ABC123'), taxi(0xf0b81e, '8TXI204'), car('suv', 0x23272c, '6LAX310'), bus(0xe2682d, '217', 'Hollywood'), car('sedan', 0x2f5f9e, '8KJR552'), car('sedan', 0xb9bdc2, '7PLM908'), car('suv', 0x7c2b28, '5DRV441')] }
const fleet = {}
const MIX = [0, 1, 2, 0, 3, 4, 5, 1, 6, 0, 2, 4, 5, 6]
// ── 주인공 ──
Q.v = .6; const H = rig(traveler()); H.mesh.visible = false; s.add(H.mesh)
const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, ry: Math.PI, ground: true, turn: 0, acc: 0, mode: 'off', t: 0, coy: 0 }
const me = newCar(0, 0, 0); me.car = 1
const C = { yaw: Math.PI, pitch: .16, dist: 5.2, d: 5.2, idle: 9, fov: 55, p: new T.Vector3(), sh: 0, f: new T.Vector3(), fall: 0 }
let W = null, TR = null, tileUrl = '', city = null, places = [], target = null, clock = 0, state = 'menu', mcars = []

// ── 입력 ──
const Ky = {}, on = (c) => !!Ky[c], MV = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyF', 'KeyR', 'KeyM']); let jumpB = 0, drag = false
const cv = r.domElement
addEventListener('keydown', e => { if (!MV.has(e.code) || e.ctrlKey || e.metaKey || e.target.tagName === 'INPUT') return; if (e.code === 'KeyM') { if (!e.repeat && (state === 'play' || state === 'menu' && city)) menu(state === 'play'); return } if (state !== 'play') return; e.preventDefault(); if (e.repeat) return; Ky[e.code] = 1; if (e.code === 'Space') jumpB = .14; if (e.code === 'KeyF') useCar(); if (e.code === 'KeyR') rescue() })
addEventListener('keyup', e => { delete Ky[e.code] }); const clr = () => { for (const k in Ky) delete Ky[k]; drag = false }; addEventListener('blur', clr); document.addEventListener('visibilitychange', clr)
const lock = () => { try { cv.requestPointerLock?.()?.catch?.(() => {}) } catch { /* 마우스 고정이 막힌 브라우저에서는 끌어서 돌린다 */ } }
cv.addEventListener('pointerdown', e => { if (state !== 'play') return; drag = true; lock(); try { cv.setPointerCapture(e.pointerId) } catch { /* 없음 */ } }); addEventListener('pointerup', () => { drag = false })
addEventListener('pointermove', e => { if (document.pointerLockElement !== cv && !drag) return; const c = (v) => Math.max(-90, Math.min(90, v)); C.yaw -= c(e.movementX) * .0032; C.pitch = Math.max(-.3, Math.min(1.15, C.pitch + c(e.movementY) * .0026)); C.idle = 0 })
cv.addEventListener('wheel', e => { e.preventDefault(); C.dist = Math.max(2.6, Math.min(14, C.dist * (1 + Math.sign(e.deltaY) * .1))) }, { passive: false }); cv.addEventListener('contextmenu', e => e.preventDefault())
const say = (t, ms = 2200) => { $('msg').textContent = t; $('msg').dataset.on = 1; clearTimeout(say.t); say.t = setTimeout(() => { $('msg').dataset.on = '' }, ms) }

// ── 목록 ──
let pick = CITIES[0]
function menu(open) { if (open) { state = 'menu'; clr(); document.exitPointerLock?.(); $('menu').hidden = false; tab(city || pick) } else { $('menu').hidden = true; state = 'play' } }
async function tab(c) { pick = c; $('tabs').replaceChildren(...CITIES.map(k => { const b = document.createElement('button'); b.textContent = k.name; b.className = k === c ? 'on' : ''; b.onclick = () => tab(k); return b })); $('back').hidden = !city
  const ul = $('list'); ul.replaceChildren(); $('note').textContent = '관광지를 불러오는 중입니다'
  let l; try { l = await loadCity(c); $('note').textContent = city && c !== city ? `${city.name}에서 비행기를 타고 갑니다` : '가고 싶은 곳을 누르세요' } catch { l = [{ ...c.start, id: 'start', rank: 1 }]; $('note').textContent = '관광지 목록을 받지 못했습니다. 아래 한 곳으로는 갈 수 있습니다' }
  if (pick !== c) return; const top = l.find(p => c.pin.test(p.name)), L = top ? [top, ...l.filter(p => p !== top)] : l
  ul.replaceChildren(...L.slice(0, 60).map(p => { const b = document.createElement('button'), n = document.createElement('span'), k = document.createElement('small'); n.textContent = p.name; k.textContent = p === top ? '추천' : p.rank + '위'; b.append(n, k); b.onclick = () => go(c, p, l); return b })) }
$('back').onclick = () => { menu(false); lock() }

// ── 이동 ──
const delay = (ms) => new Promise(q => setTimeout(q, ms)); let trip = 0
async function go(c, p, list) { const id = ++trip, far = !!city && c !== city; $('menu').hidden = true; clr(); $('hud').hidden = true; state = 'wait'; $('fade').dataset.on = 1; await delay(TEST ? 0 : 320); if (id !== trip) return
  const same = W && !W.dead && c === city && Math.hypot(...W.pr.fwd(p.lat, p.lng)) < 1500; places = list; target = p
  if (!tileUrl) { try { tileUrl = window.__TILES || (await (await fetch(TILEJSON)).json()).tiles[0] } catch { return fail(id, c, p, list) } }
  const from = city; city = c
  if (!same) { if (W) W.dispose(); for (const m of mcars) s.remove(m.m); mcars = []; fleet[c.style] ||= (Q.v = .42, (FLEET[c.style] || FLEET.us)().map(wheelBase)); W = new World(s, { lat: p.lat, lng: p.lng }, c.style, tileUrl, (t, d) => { if (!TR) return; t ? TR.add(t) : TR.drop(d) }); W.left = false; TR = new Traffic(false); TR.me = me; MIX.forEach((k, i) => { const m = clone(fleet[c.style][k]); m.visible = false; s.add(m); const o = { id: i, m, car: 1, long: k === 3, vmax: 10 + (i * 7 % 5) * .8, first: true, x: 1e6, z: 1e6, h: 0, v: 0, on: false }; mcars.push(o); TR.cars.push(o) }) }
  const [tx, tz] = W.pr.fwd(p.lat, p.lng); W.update(tx, tz); W.setMarks(); H.mesh.visible = mine.visible = false; P.mode = 'off'; mode3 = far ? 'fly' : 'load'; if (!far) { r.setRenderTarget(null); r.clear() }
  if (far) { flight(from, c); $('fade').dataset.on = '' } else { $('load').hidden = false; $('loadT').textContent = `${p.name} 주변을 그리는 중입니다` }
  const t0 = performance.now(), min = far && !TEST ? 6500 : 0; let sp = null
  while (true) { if (id !== trip) return; W.update(tx, tz, 4); const el = performance.now() - t0; $('bar').style.width = Math.min(100, el / 65) + '%'; if (W.ready(tx, tz) && el >= min) break; if (W.err && el > 20000) return fail(id, c, p, list); await delay(16) }
  sp = W.spot(tx, tz, false); if (!sp) { const o = W.inside(tx, tz) ? null : { x: tx, z: tz }; sp = o || { x: tx, z: tz }; W.push(sp, .5) }
  const cs = W.spot(sp.x, sp.z, true)
  Object.assign(P, { x: sp.x, z: sp.z, y: 0, vx: 0, vz: 0, vy: 0, ground: true, mode: 'walk', ry: Math.atan2(tx - sp.x, tz - sp.z) }); Object.assign(me, newCar(0, 0, 0), { car: 1, off: !cs }); if (cs) { me.x = cs.x; me.z = cs.z; me.h = cs.h } else { me.x = 1e6 }
  for (const k of mcars) { k.first = true; k.on = false; k.e = null; k.cool = 0 }
  { let by = P.ry, bs = -1; for (let i = 0; i < 24; i++) { const y = P.ry + i * Math.PI / 12, o = { x: P.x, y: 1.6, z: P.z }, k = 60 * W.ray(o, { x: P.x + Math.sin(y) * 60, y: 1.6, z: P.z + Math.cos(y) * 60 }), v = Math.min(45, k) + Math.cos(y - P.ry) * 14 + 7 * W.ray(o, { x: P.x - Math.sin(y) * 6, y: 2, z: P.z - Math.cos(y) * 6 }); if (v > bs) { bs = v; by = y } } P.ry = by }
  C.yaw = P.ry; C.pitch = .12; C.idle = 9; C.d = C.dist; C.f.set(P.x, 1.5, P.z); C.fall = TEST ? 0 : 1; C.sx = .38; mode3 = 'city'; H.mesh.visible = true; mine.visible = !!cs; for (let i = 0; i < 30; i++) TR.step(1 / 30, P, [Math.sin(C.yaw), Math.cos(C.yaw)], [me]); step(1 / 90)
  $('load').hidden = true; $('fly').hidden = true; $('fade').dataset.on = ''; $('hud').hidden = false; $('where').textContent = `${c.name}  ${p.name}`; state = 'play'; pins(); card(p); window.ready = (window.ready || 0) + 1 }
function fail(id, c, p, list) { if (id !== trip) return; $('fade').dataset.on = ''; $('load').hidden = false; $('fly').hidden = true; $('loadT').textContent = '지도를 받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요'; const b = $('again'); b.hidden = false; b.onclick = () => { b.hidden = true; $('load').hidden = true; if (W) { W.dispose(); W = null } city = null; go(c, p, list) } }

// ── 비행 장면 ──
let mode3 = 'load'; const sf = new T.Scene(), cf = new T.PerspectiveCamera(42, 1, .5, 3000); let plane = null, clouds = null, flyT = 0
function sceneFly() { if (!plane) { sf.background = sky.bg; sf.environment = sky.env; sf.fog = new T.Fog(0xdfe8ef, 200, 1100); sf.add(new T.HemisphereLight(0xd8e9ff, 0xffffff, 1.6)); const l = new T.DirectionalLight(0xffe3bd, 3); l.position.set(-60, 90, 50); sf.add(l)
    Q.v = .8; const g = new T.Group(), w = mat(0xf7f8f9, { roughness: .35 }), t = mat(0x2f8f86, { roughness: .4 }), d = mat(0x22303a, { roughness: .3 }), e = mat(0xc9ced2, { metalness: .6, roughness: .35 })
    add(g, loft([[-15, 1.6, 2.4, .35, 0], [-11, .2, 2.8, 1.3, 0], [-5, -1.5, 2.4, 1.95, 0], [6, -1.6, 2.4, 2, 0], [11, -1.5, 2.1, 1.85, 0], [14.2, -1, 1.1, 1.2, 0], [15.4, -.5, .2, .4, 0]], 2.2, { N: 50, M: 40 }), w)
    for (const k of [1, -1]) { const wing = (pts, y, th, m) => { const sh = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1] * k))); const o = add(g, new T.ExtrudeGeometry(sh, { depth: th, bevelEnabled: true, bevelSize: .12, bevelThickness: .1, bevelSegments: 2 }).rotateX(Math.PI / 2), m, 0, y, 0); return o }; wing([[4.2, 1.2], [-2.6, 1.2], [-6.4, 16], [-4.4, 16]], -.5, .28, w).rotation.x = -k * .07; wing([[-11, .6], [-13.8, .6], [-15.2, 6], [-13.8, 6]], 1.9, .16, w)
      add(g, limb([[2.5, -1.75, k * 6], [-.9, -1.75, k * 6]], [.95, 1.05, .7], { cap: .08 }), t); add(g, new T.CylinderGeometry(.8, .8, .1, 20).rotateZ(Math.PI / 2), d, 2.52, -1.75, k * 6); add(g, new T.BoxGeometry(2, 1, .2), w, -.2, -1.0, k * 6)
      for (let i = 0; i < 17; i++) add(g, new T.SphereGeometry(.2, 8, 6).scale(1, 1.3, .3), d, 9.4 - i * 1.05, .75, k * 1.93); add(g, new T.BoxGeometry(1.1, .5, .1), d, 13.1, .78, k * 1.2).rotation.y = k * .42 }
    const fin = new T.Shape([[-10.4, 2.3], [-14.6, 2.3], [-16.4, 7.4], [-14.4, 7.4]].map(p => new T.Vector2(...p))); add(g, new T.ExtrudeGeometry(fin, { depth: .22, bevelEnabled: true, bevelSize: .08, bevelThickness: .06, bevelSegments: 1 }), t, 0, 0, -.11); plane = compact(g); sf.add(plane)
    const n = 700, im = clouds = new T.InstancedMesh(new T.IcosahedronGeometry(1, 2), new T.MeshLambertMaterial({ color: 0xffffff }), n), o = new T.Object3D(); let sd = 3; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647 }; for (let i = 0; i < n; i += 7) { const x = (R() - .5) * 1700, z = (R() - .5) * 900 - 60, k = 14 + R() * 26; for (let j = 0; j < 7; j++) { o.position.set(x + (R() - .5) * k * 2.6, -46 + (R() - .5) * k * .35, z + (R() - .5) * k * 1.7); o.scale.set(k * (.5 + R() * .5), k * (.3 + R() * .2), k * (.5 + R() * .4)); o.updateMatrix(); im.setMatrixAt(i + j, o.matrix) } } sf.add(im); im.frustumCulled = false }
  }
function flight(a, b) { sceneFly(); flyT = 0; $('fly').hidden = false; $('from').textContent = a.name; $('to').textContent = b.name }

// ── 차 타기 ──
const door = (k) => { const rx = Math.sin(me.h), rz = Math.cos(me.h); return { x: me.x + rx * 1.45 * k + Math.cos(me.h) * .15, z: me.z + rz * 1.45 * k - Math.sin(me.h) * .15 } }
const nearCar = () => Math.hypot(P.x - me.x, P.z - me.z) < 4
function useCar() { if (P.mode === 'walk') { if (!nearCar() || !P.ground) return; const a = door(-1), b = door(1), ok = (d) => { const q = { ...d }; return !(W.push(q, .25) && Math.hypot(q.x - d.x, q.z - d.z) > .25) }; let k = Math.hypot(P.x - a.x, P.z - a.z) < Math.hypot(P.x - b.x, P.z - b.z) + 1.2 ? -1 : 1; if (!ok(k > 0 ? b : a)) k = -k; P.side = k; P.mode = 'in'; P.t = 0; P.sit = 0 }
  else if (P.mode === 'drive') { if (Math.hypot(me.vx, me.vz) > 3) { say('차를 세운 다음 내릴 수 있습니다'); return } for (const k of [-1, 1]) { const d = door(k), q = { ...d }; W.push(q, .3); if (Math.hypot(q.x - d.x, q.z - d.z) < .2 && !W.inside(d.x, d.z) && !mcars.some(t => t.on && Math.hypot(t.x - d.x, t.z - d.z) < (t.long ? 2.2 : 1.7))) { P.side = k; P.mode = 'out'; P.t = 0; me.vx = me.vz = 0; return } } say('양쪽 문이 막혀 있습니다. 차를 조금 옮겨 주세요') } }
function rescue() { if (P.mode === 'in' || P.mode === 'out' || !W) return; if (P.mode === 'drive') { const q = W.spot(me.x, me.z, true); if (q) Object.assign(me, newCar(q.x, q.z, q.h), { car: 1 }) } else { const q = W.spot(P.x, P.z, false); if (q) Object.assign(P, { x: q.x, z: q.z, y: 0, vx: 0, vz: 0, vy: 0, ground: true }); if (Math.hypot(P.x - me.x, P.z - me.z) > 25) { const k = W.spot(P.x, P.z, true); if (k) { Object.assign(me, newCar(k.x, k.z, k.h), { car: 1 }); mine.visible = true } } } say('가까운 길로 옮겼습니다') }
const ang = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

function step(dt) { clock += dt; const fwd = (on('KeyW') || on('ArrowUp') ? 1 : 0) - (on('KeyS') || on('ArrowDown') ? 1 : 0), rt = (on('KeyD') || on('ArrowRight') ? 1 : 0) - (on('KeyA') || on('ArrowLeft') ? 1 : 0); jumpB -= dt
  const oth = me.off ? [] : [me]; if (P.mode !== 'drive') oth.push(P); TR.step(dt, P, [Math.sin(C.yaw), Math.cos(C.yaw)], oth)
  const drive = P.mode === 'drive'; if (!me.off && (drive || Math.hypot(P.x - me.x, P.z - me.z) < 220)) stepCar(me, drive ? { gas: fwd, steer: rt, hb: on('Space') } : { gas: 0, steer: 0, hb: true }, dt, W); for (const t of mcars) if (t.on && Math.hypot(t.x - me.x, t.z - me.z) < 9) { const b = carHitCar(me, t); if (b > 5) C.sh = Math.min(.5, b * .03) }
  if (me.bump > .45) C.sh = Math.max(C.sh, me.bump * .35)
  if (P.mode === 'walk') { const d = [Math.sin(C.yaw), Math.cos(C.yaw)], rx = -d[1], rz = d[0]; let mx = d[0] * fwd + rx * rt, mz = d[1] * fwd + rz * rt; const m = Math.hypot(mx, mz), run = on('ShiftLeft') || on('ShiftRight'), sp = m ? run ? 6.4 : 2 : 0; if (m) { mx /= m; mz /= m }
    const v0 = Math.hypot(P.vx, P.vz), k = P.ground ? (m ? (run ? 7 : 9) : 11) : 2.2; P.vx += (mx * sp - P.vx) * (1 - Math.exp(-k * dt)); P.vz += (mz * sp - P.vz) * (1 - Math.exp(-k * dt)); const v = Math.hypot(P.vx, P.vz); P.acc += ((v - v0) / dt - P.acc) * .25
    if (m && v > .05) { const q = ang(Math.atan2(mx, mz), P.ry) * (1 - Math.exp(-(P.ground ? 11 : 4) * dt)); P.ry += q; P.turn += (q / dt - P.turn) * .25 } else P.turn *= .85
    P.coy = P.ground ? .1 : P.coy - dt; if (jumpB > 0 && P.coy > 0) { P.vy = 4.9; P.ground = false; P.coy = 0; jumpB = 0 }
    P.x += P.vx * dt; P.z += P.vz * dt; const q = { x: P.x, z: P.z }, h = W.push(q, .3, P.y); if (h) { const vn = P.vx * h.nx + P.vz * h.nz; if (vn < 0) { P.vx -= h.nx * vn; P.vz -= h.nz * vn } } P.x = q.x; P.z = q.z
    for (const c of [me, ...mcars]) { if (c.on === false || c.off) continue; const fx = Math.cos(c.h), fz = -Math.sin(c.h), L = c.long ? 5.35 : 2.3, w = c.long ? 1.27 : .95, ox = P.x - c.x, oz = P.z - c.z; if (ox * ox + oz * oz > 60 || P.y > 1.5) continue; const a = ox * fx + oz * fz, b = -ox * fz + oz * fx, ca = Math.max(-L, Math.min(L, a)), cb = Math.max(-w, Math.min(w, b)); let da = a - ca, db = b - cb, dd = Math.hypot(da, db); if (dd >= .3) continue; if (dd < 1e-5) { if (L - Math.abs(a) < w - Math.abs(b)) { da = Math.sign(a) || 1; db = 0; dd = -(L - Math.abs(a)) } else { db = Math.sign(b) || 1; da = 0; dd = -(w - Math.abs(b)) } } else { da /= dd; db /= dd } const pen = .3 - dd, nx = da * fx - db * fz, nz = da * fz + db * fx; P.x += nx * pen; P.z += nz * pen; const vr = (P.vx - (c.vx || 0)) * nx + (P.vz - (c.vz || 0)) * nz; if (vr < 0) { P.vx -= nx * vr; P.vz -= nz * vr } }
    if (!P.ground) { P.vy -= 14.5 * dt; P.y += P.vy * dt; if (P.y <= 0 && P.vy <= 0) { H.land = Math.min(1, -P.vy / 8); P.y = 0; P.ground = true; P.vy = 0 } }
    animate(H, dt, { v, ground: P.ground, vy: P.vy, turn: P.turn, acc: P.acc }) }
  else if (P.mode === 'in') { P.t += dt; const d = door(P.side); if (!P.sit) { const dx = d.x - P.x, dz = d.z - P.z, D = Math.hypot(dx, dz); if (D > .12 && P.t < 1.6) { const v = Math.min(3.2, D * 6 + .6); P.x += dx / D * Math.min(D, v * dt); P.z += dz / D * Math.min(D, v * dt); P.ry += ang(Math.atan2(dx, dz), P.ry) * (1 - Math.exp(-12 * dt)); animate(H, dt, { v, ground: true, vy: 0, turn: 0, acc: 0 }) } else { P.sit = .001; P.sx = P.x; P.sz = P.z } } else { P.sit += dt / .42; const k = Math.min(1, P.sit), e = k * k * (3 - 2 * k); P.x = P.sx + (me.x - P.sx) * e * .8; P.z = P.sz + (me.z - P.sz) * e * .8; P.ry += ang(Math.atan2(Math.cos(me.h), -Math.sin(me.h)), P.ry) * (1 - Math.exp(-10 * dt)); H.land = e * .9; animate(H, dt, { v: 0, ground: true, vy: 0, turn: 0, acc: 0 }); if (k >= 1) { P.mode = 'drive'; P.sit = 0; H.mesh.visible = false; C.idle = 9 } } }
  else if (P.mode === 'out') { P.t += dt / .45; const k = Math.min(1, P.t), e = k * k * (3 - 2 * k), d = door(P.side); H.mesh.visible = true; P.x = me.x + (d.x - me.x) * (.2 + .8 * e); P.z = me.z + (d.z - me.z) * (.2 + .8 * e); P.y = 0; P.ry = Math.atan2(d.x - me.x, d.z - me.z); H.land = (1 - e) * .9; animate(H, dt, { v: 0, ground: true, vy: 0, turn: 0, acc: 0 }); if (k >= 1) { P.mode = 'walk'; P.ground = true; P.vx = P.vz = P.vy = 0 } }
  if (drive) { P.x = me.x; P.z = me.z; P.y = me.y; if (!W.here(me.x + me.vx * 2, me.z + me.vz * 2)) { me.vx *= Math.exp(-3 * dt); me.vz *= Math.exp(-3 * dt); if (clock % 2 < dt) say('앞쪽 지도를 불러오는 중입니다', 900) } }
  // 카메라
  C.idle += dt; const car_ = P.mode === 'drive' || P.mode === 'in', spd = drive ? Math.hypot(me.vx, me.vz) : Math.hypot(P.vx, P.vz); let ty = null, rate = 0; if (drive && spd > 1.5 && C.idle > 1.1) { ty = me.f < -1 ? Math.atan2(Math.cos(me.h), -Math.sin(me.h)) : Math.atan2(me.vx + Math.cos(me.h) * 6, me.vz - Math.sin(me.h) * 6); rate = Math.min(4.2, 1 + spd * .2) } else if (P.mode === 'walk' && spd > 1 && C.idle > 1.6 && fwd >= 0) { ty = P.ry; rate = .9 * Math.max(0, Math.cos(ang(ty, C.yaw) * .5)) }
  if (ty !== null) { C.yaw += ang(ty, C.yaw) * (1 - Math.exp(-rate * dt)); C.pitch += (.15 - C.pitch) * (1 - Math.exp(-rate * .5 * dt)) }
  const e = (k) => 1 - Math.exp(-k * dt), th = car_ ? 1.25 : 1.5; C.f.x += (P.x - C.f.x) * e(drive ? 30 : 18); C.f.z += (P.z - C.f.z) * e(drive ? 30 : 18); C.f.y += (P.y + th - C.f.y) * e(9); C.fov += ((drive ? 56 + Math.min(16, spd * .5) : 55 + (spd > 4 ? 5 : 0)) - C.fov) * e(4); C.sh *= Math.exp(-6 * dt)
  const D = C.dist * (car_ ? 1.28 : 1) + (drive ? spd * .035 : 0), cp = Math.cos(C.pitch), sh = drive ? 0 : .38, rx = -Math.cos(C.yaw), rz = Math.sin(C.yaw); C.sx = (C.sx ?? sh) + (sh - (C.sx ?? sh)) * e(5); let o = { x: C.f.x + rx * C.sx, y: C.f.y + .1, z: C.f.z + rz * C.sx }; const so = W.ray({ x: C.f.x, y: C.f.y, z: C.f.z }, o); if (so < 1) o = { x: C.f.x + rx * C.sx * so, y: o.y, z: C.f.z + rz * C.sx * so }; const w = { x: o.x - Math.sin(C.yaw) * cp * D, y: o.y + Math.sin(C.pitch) * D, z: o.z - Math.cos(C.yaw) * cp * D }; let t = W.ray(o, w); if (w.y < .35) t = Math.min(t, Math.max(.1, (o.y - .35) / (o.y - w.y))); const nd = D * t; C.d += (nd - C.d) * (nd < C.d ? e(28) : e(4)); const u = Math.min(1, C.d / D); C.p.set(o.x + (w.x - o.x) * u, o.y + (w.y - o.y) * u, o.z + (w.z - o.z) * u)
  if (C.fall > 0) C.fall = Math.max(0, C.fall - dt / 2.8) }

const V = new T.Vector3()
function draw() { if (mode3 === 'fly') { const t = flyT; plane.position.set(0, Math.sin(t * .7) * 1.2, 0); plane.rotation.set(Math.sin(t * .5) * .05, 0, .03 + Math.sin(t * .6) * .015); clouds.position.x = -((t * 55) % 340); if (!city) { const a = .5 + Math.sin(t * .12) * .25, w = innerWidth > 800 ? -11 : 0; cf.position.set(Math.sin(a) * 50 + w, 12, Math.cos(a) * 50); cf.lookAt(w * .9, 0, 0) } else { cf.position.set(-14 + Math.min(t, 12) * 2.6, 13, 52 - Math.min(t, 12) * 1.1); cf.lookAt(2, 0, 0) }; r.render(sf, cf); return }
  if (mode3 !== 'city') { r.setClearColor(0xbfd6e6); return }
  H.mesh.position.set(P.x, P.y, P.z); H.mesh.rotation.y = P.ry; const B = mine.userData.body; mine.position.set(me.x, 0, me.z); mine.rotation.y = me.h; B.position.y = me.y; B.rotation.set(me.ro, 0, me.pi); for (const w of mine.userData.wheels) { w.p.rotation.y = w.x > 0 ? -me.st : 0; w.p.children[0].rotation.z = -me.spin }
  cam.position.copy(C.p); if (C.sh > .01) { cam.position.y += Math.sin(clock * 55) * C.sh * .12; cam.position.x += Math.sin(clock * 47) * C.sh * .08 } const c = Math.cos(C.pitch), dx = Math.sin(C.yaw) * c, dz = Math.cos(C.yaw) * c; V.set(cam.position.x + dx, cam.position.y - Math.sin(C.pitch) + .04, cam.position.z + dz)
  if (C.fall > 0) { const k = C.fall * C.fall * (3 - 2 * C.fall), h = 260 * k * k; cam.position.y += h; cam.position.x -= Math.sin(C.yaw) * 90 * k; cam.position.z -= Math.cos(C.yaw) * 90 * k; V.x += (P.x - V.x) * Math.min(1, k * 6); V.y += (1.2 - V.y) * Math.min(1, k * 6); V.z += (P.z - V.z) * Math.min(1, k * 6); if (k > .02) { const q = V.clone().sub(cam.position).normalize(); V.copy(cam.position).add(q) } }
  cam.fov = C.fov; cam.updateProjectionMatrix(); cam.lookAt(V); fog.near = W.R * .22 + C.fall * 200; fog.far = W.R * 1.08 + C.fall * 500
  for (const t of mcars) { if (!t.on) { t.m.visible = false; continue } t.m.position.set(t.x, 0, t.z); t.m.rotation.y = t.h; for (const w of t.m.userData.wheels) w.p.children[0].rotation.z = -(t.roll || 0) / w.r; t.m.visible = Math.hypot(t.x - cam.position.x, t.z - cam.position.z) > (t.long ? 5.6 : 2.7) || cam.position.y > 5 }
  const q = Math.round((P.x + Math.sin(C.yaw) * SR * .5) / 2) * 2, z = Math.round((P.z + Math.cos(C.yaw) * SR * .5) / 2) * 2; sun.target.position.set(q, 0, z); sun.position.set(q + SUN.x * 300, SUN.y * 300, z + SUN.z * 300); r.render(s, cam) }

// ── 표지·카드·작은 지도 ──
const shown = new Map(); let near = null
function pins() { for (const e of shown.values()) e.remove(); shown.clear(); places.forEach(p => { const [x, z] = W.pr.fwd(p.lat, p.lng); p.x = x; p.z = z }); near = null }
async function card(p) { near = p; const c = city; $('card').hidden = false; $('cn').textContent = p.name; $('cr').textContent = p.id === 'start' ? city.name : `${city.name} ${p.rank}위`; $('ci').hidden = true; if (p.id === 'start') return; const u = await photo(c, p.id); if (near === p && u) { $('ci').onload = () => { if (near === p) $('ci').hidden = false }; $('ci').src = u } }
function labels() { const L = places.map(p => ({ p, d: Math.hypot(p.x - P.x, p.z - P.z) })).filter(q => q.d < 1400).sort((a, b) => a.d - b.d).slice(0, 7); const keep = new Set(); for (const { p, d } of L) { keep.add(p); let e = shown.get(p); if (!e) { e = document.createElement('div'); e.className = 'pin'; e.append(document.createElement('b'), document.createElement('small')); e.firstChild.textContent = p.name; $('pins').append(e); shown.set(p, e) } V.set(p.x, 7 + d * .045, p.z).project(cam); const vis = V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05 && d > 14 && C.fall === 0; e.hidden = !vis; if (vis) { e.style.transform = `translate(-50%,-100%) translate(${(V.x * .5 + .5) * innerWidth}px,${(.5 - V.y * .5) * innerHeight}px)`; const k = d < 1000 ? Math.round(d / 10) * 10 + 'm' : (d / 1000).toFixed(1) + 'km'; if (e.lastChild.textContent !== k) e.lastChild.textContent = k } } for (const [p, e] of shown) if (!keep.has(p)) { e.remove(); shown.delete(p) }
  const c = L[0]; if (c && c.d < 70 && near !== c.p) card(c.p); else if (near && Math.hypot(near.x - P.x, near.z - P.z) > 160) { near = null; $('card').hidden = true } }
const mm = $('map'), g2 = mm.getContext('2d'); function minimap() { const S = mm.width, k = S / 420; g2.setTransform(1, 0, 0, 1, 0, 0); g2.fillStyle = '#dcd5c6'; g2.fillRect(0, 0, S, S); g2.setTransform(k, 0, 0, k, S / 2 - P.x * k, S / 2 - P.z * k); const R = 300; for (const t of W.tiles.values()) { if (!t.roads) continue; g2.fillStyle = '#7fb4cd'; for (const p of t.water) { if (p.bb[2] < P.x - R || p.bb[0] > P.x + R || p.bb[3] < P.z - R || p.bb[1] > P.z + R) continue; g2.beginPath(); for (const q of p.rings) { q.forEach((a, i) => i ? g2.lineTo(a[0], a[1]) : g2.moveTo(a[0], a[1])); g2.closePath() } g2.fill('evenodd') } g2.lineCap = g2.lineJoin = 'round'; for (const lv of [0, 2, 4]) for (const o of t.roads) { if ((o.g >= 4 ? 4 : o.g >= 1 ? 2 : 0) !== lv || o.g === 0 && lv) continue; const p = o.pts; let hit = false; for (let i = 0; i < p.length; i += 2) if (Math.abs(p[i][0] - P.x) < R + 60 && Math.abs(p[i][1] - P.z) < R + 60) { hit = true; break } if (!hit) continue; g2.strokeStyle = lv === 4 ? '#f3c66a' : lv ? '#ffffff' : '#c6bca8'; g2.lineWidth = lv === 4 ? 11 : lv ? Math.max(5, o.h * 1.6) : 2; g2.beginPath(); p.forEach((a, i) => i ? g2.lineTo(a[0], a[1]) : g2.moveTo(a[0], a[1])); g2.stroke() } }
  const dot = (x, z, c, q) => { g2.fillStyle = c; g2.beginPath(); g2.arc(x, z, q, 0, 7); g2.fill() }; for (const p of places) if (Math.abs(p.x - P.x) < R && Math.abs(p.z - P.z) < R) dot(p.x, p.z, '#d94f43', 9); if (!me.off && P.mode !== 'drive') dot(me.x, me.z, '#2f8f86', 8); g2.translate(P.x, P.z); g2.rotate(Math.PI - (P.mode === 'drive' ? Math.atan2(Math.cos(me.h), -Math.sin(me.h)) : P.ry)); g2.fillStyle = '#1d3f8f'; g2.strokeStyle = '#fff'; g2.lineWidth = 3; g2.beginPath(); g2.moveTo(0, -15); g2.lineTo(10, 11); g2.lineTo(0, 5); g2.lineTo(-10, 11); g2.closePath(); g2.fill(); g2.stroke() }
let mt = 0; function hud() { const d = P.mode === 'drive'; $('spd').hidden = !d; if (d) $('kmh').textContent = Math.round(Math.abs(me.f) * 3.6); $('pr').hidden = !(P.mode === 'walk' && nearCar()); $('hw').hidden = d; $('hd').hidden = !d; labels(); if (clock > mt + .12 || clock < mt) { mt = clock; minimap() } }

let ratio = Math.min(devicePixelRatio || 1, 1), ema = 16, chk = 0, fr = 0, ft = 0
const size = () => { r.setPixelRatio(ratio); r.setSize(innerWidth, innerHeight); cam.aspect = cf.aspect = innerWidth / Math.max(1, innerHeight); cf.updateProjectionMatrix() }; addEventListener('resize', size); size()
let last = 0, acc = 0; const DT = 1 / 90
function loop(t) { requestAnimationFrame(loop); const ms = Math.min(250, t - last || 16); last = t; ema += (ms - ema) * .06; chk += ms; fr++; ft += ms; if (ft > 600) { $('fps').textContent = Math.round(fr * 1000 / ft) + ' fps'; fr = ft = 0 }
  if (mode3 === 'fly') flyT += ms / 1000
  if (state === 'play') { if (chk > 2200) { chk = 0; if (ema > 27) { if (ratio > .6) { ratio = Math.max(.6, ratio - .15); size() } else if (W.R > 420) W.R -= 110; else if (sun.castShadow && ema > 38) sun.castShadow = false } } acc += Math.min(.1, ms / 1000); let n = 0; while (acc >= DT && n++ < 10) { step(DT); acc -= DT } if (n > 10) acc = 0; W.update(P.x, P.z, 1); hud() }
  if (mode3 === 'fly' || mode3 === 'city' && W) draw() }
// 지구본에서 바로 들어올 때: play.html#go=도시,위도,경도,이름
const jump = decodeURIComponent(location.hash).match(/^#go=([^,]+),([-\d.]+),([-\d.]+),(.+)$/)
sceneFly(); mode3 = 'fly'; tab(pick); if (jump) { const c = CITIES.find(k => k.name === jump[1]); if (c) loadCity(c).catch(() => []).then(l => { const p = l.find(q => Math.abs(q.lat - jump[2]) < 1e-4 && Math.abs(q.lng - jump[3]) < 1e-4) || { id: 'start', rank: 1, name: jump[4], lat: +jump[2], lng: +jump[3] }; go(c, p, l.length ? l : [p]) }) }
if (TEST) window.G = { get W() { return W }, get TR() { return TR }, get state() { return state }, P, me, C, K: Ky, get mcars() { return mcars }, city, flight, step, draw, hud, go, useCar, rescue, r, CITIES, fly: (t) => { mode3 = 'fly'; flyT = t }, sun }; else requestAnimationFrame(loop)
