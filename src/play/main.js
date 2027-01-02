import * as T from 'three'
import { FULL, LITE, GPU } from './gfx.js'
import { auto, loadAutos, hi, lo, wheelM } from './autos.js'
import { Fleet } from './fleet.js'
import { Flight } from './fly.js'
import { person } from './folk.js'
import { newCar, stepCar, carHitCar, boxPush } from './phys.js'
import { Splash } from './splash.js'
import { Perf } from './perf.js'
import { LIFE } from './life.js'
import { KINDS } from './fleet.js'
import { Post } from './post.js'
import { makeSky, loadMats, hazeC, SUN, U } from './mats.js'
import { loadDem, DEM_URL } from './dem.js'
import { Peds } from './peds.js'
import { warm, POOL } from './crowd.js'
import { World } from './world.js'
import { Traffic } from './traffic.js'
import { CITIES, loadCity, photo } from './places.js'

const $ = (i) => document.getElementById(i), TEST = location.hash.startsWith('#test'), TEST_WARM = location.hash === '#testwarm'
const TILEJSON = 'https://tiles.openfreemap.org/planet'
let r
try { r = new T.WebGLRenderer({ antialias: LITE, stencil: LITE, depth: LITE, powerPreference: 'high-performance', preserveDrawingBuffer: TEST }) } catch (e) { $('note').textContent = '이 브라우저에서는 3D 화면을 켤 수 없습니다.'; throw e }
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = T.CustomToneMapping; r.toneMappingExposure = 1.3; document.body.prepend(r.domElement)
const s = new T.Scene(), cam = new T.PerspectiveCamera(55, 1, .3, 16000)
const sky = { bg: new T.Color(0xaebfcc), env: null }; s.environmentIntensity = .42
const fog = s.fog = new T.Fog(0xffffff, 200, 760); fog.color.copy(hazeC()); const amb = new T.HemisphereLight(0xbccada, 0xa39a8c, 2.1); s.add(amb); const post = FULL ? new Post(r) : null
const sun = new T.DirectionalLight(0xffecd2, 4.7), SR = LITE ? 50 : 60, SM = LITE ? 1536 : 2048; sun.castShadow = true; sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -.0005; sun.shadow.normalBias = .06; sun.shadow.radius = 1.8; Object.assign(sun.shadow.camera, { left: -SR, right: SR, bottom: -SR, top: SR, near: 1, far: 520 }); s.add(sun, sun.target)

let mine = null, fleet = null
// ── 주인공 ──
// 차와 사람 바로 밑의 어두운 자리 (그늘에서도 땅에 붙어 보이게)
const spots = (() => { const m = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); m.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position.xz*2.;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <color_fragment>', 'vec2 e=smoothstep(vec2(1.),vec2(.55),abs(vQ));diffuseColor.a=e.x*e.y*.62;') }; const i = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, 100); i.count = 0; i.frustumCulled = false; i.renderOrder = 35; i.userData.o = new T.Object3D(); i.userData.o.rotation.order = 'YXZ'; s.add(i); return i })()
const spot = (x, y, z, ry, l, w, pt = 0) => { if (spots.count >= 100) return; const o = spots.userData.o; o.position.set(x, y + .05, z); o.rotation.set(0, ry, pt); o.scale.set(l, 1, w); o.updateMatrix(); spots.setMatrixAt(spots.count++, o.matrix) }
// 주인공: 남자와 여자. 고른 것을 기억해 두고, 돌아다니는 중에 바꿔도 그 자리에서 바뀐다
const WHO = { m: { name: '남자', id: 'm1' }, f: { name: '여자', id: 'f4' } }; let who = 'm'; try { const w = localStorage.getItem('atlasPlayWho'); if (WHO[w]) who = w } catch { /* 저장이 막힌 브라우저 */ }
const whoUI = () => $('who').replaceChildren(...Object.keys(WHO).map(k => { const b = document.createElement('button'), i = document.createElement('img'), n = document.createElement('span'); i.src = `play/people/${WHO[k].id}.webp`; i.alt = ''; n.textContent = WHO[k].name; b.append(i, n); b.className = k === who ? 'on' : ''; b.setAttribute('aria-pressed', k === who); b.onclick = () => choose(k); return b }))
async function choose(k) { if (k === who) return; who = k; try { localStorage.setItem('atlasPlayWho', k) } catch { /* 이번에만 적용 */ } whoUI(); if (!ready_) return; try { await ready_; const h = await person(WHO[k].id, true); if (who !== k) { h.dispose(); return } h.mesh.visible = H.mesh.visible; h.mesh.position.copy(H.mesh.position); h.mesh.rotation.y = H.mesh.rotation.y; s.remove(H.mesh); H.dispose(); H = h; s.add(H.mesh); H.move(.02, { v: 0 }) } catch { $('note').textContent = '캐릭터를 받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요' } }
let H = null, ready_ = null, bad = false; const animate = (h, dt, o) => { h.ad = Math.min(.2, (h.ad || 0) + dt); h.o = o }
// 벽·길 사진, 하늘, 차, 사람을 한 번만 받는다
const assets = () => ready_ ||= Promise.all([loadMats(), makeSky(r), loadAutos(), person(WHO[who].id, true)]).then(([, k, , h]) => { Object.assign(sky, k); s.background = sky.bg; s.environment = sky.env; sky.probe.intensity = 1.3 + s.environmentIntensity; amb.intensity = .75; s.add(sky.probe); sf?.env(sky.env, sky.probe); H = h; H.mesh.visible = false; mine = auto(0x7c1210); fleet = new Fleet(s, hi.w3, lo.w3, wheelM); mine.visible = false; s.add(H.mesh, mine); sea = new Splash(s) })
const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, ry: Math.PI, ground: true, turn: 0, acc: 0, mode: 'off', t: 0, coy: 0, wet: 0, dep: 0, sw: 0, pr: 0, sh: 0, st: 0, swim: false }
const me = newCar(0, 0, 0); me.car = 1; me.dr = [0, 0]; me.dt = [0, 0] // dr: 문이 열린 정도, dt: 목표
const SINK = 1.25 // 가슴 높이. 물이 이보다 깊으면 헤엄친다
let sea = null
const C = { yaw: Math.PI, pitch: .16, dist: 5.2, d: 5.2, idle: 9, fov: 55, p: new T.Vector3(), sh: 0, f: new T.Vector3(), fall: 0 }
let wn = 0, peds = null, W = null, TR = null, tileUrl = '', city = null, places = [], target = null, clock = 0, state = 'menu', mcars = []

// ── 입력 ──
const Ky = {}, on = (c) => !!Ky[c], MV = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyF', 'KeyR', 'KeyM', 'KeyP']); let jumpB = 0, drag = false
const cv = r.domElement
addEventListener('keydown', e => { if (!MV.has(e.code) || e.ctrlKey || e.metaKey || e.target.tagName === 'INPUT') return; if (e.code === 'KeyP') { if (!e.repeat) perf.flip(); return } if (e.code === 'KeyM') { if (!e.repeat && (state === 'play' || state === 'menu' && city)) menu(state === 'play'); return } if (state !== 'play') return; e.preventDefault(); if (e.repeat) return; Ky[e.code] = 1; if (e.code === 'Space') jumpB = .14; if (e.code === 'KeyF') useCar(); if (e.code === 'KeyR') rescue() })
addEventListener('keyup', e => { delete Ky[e.code] }); const clr = () => { for (const k in Ky) delete Ky[k]; drag = false }; addEventListener('blur', clr); document.addEventListener('visibilitychange', clr)
const lock = () => { try { cv.requestPointerLock?.()?.catch?.(() => {}) } catch { /* 마우스 고정이 막힌 브라우저에서는 끌어서 돌린다 */ } }
cv.addEventListener('pointerdown', e => { if (state !== 'play') return; drag = true; lock(); try { cv.setPointerCapture(e.pointerId) } catch { /* 없음 */ } }); addEventListener('pointerup', () => { drag = false })
addEventListener('pointermove', e => { if (document.pointerLockElement !== cv && !drag) return; const c = (v) => Math.max(-90, Math.min(90, v)); C.yaw -= c(e.movementX) * .0032; C.pitch = Math.max(-1.25, Math.min(1.2, C.pitch + c(e.movementY) * .0026)); C.idle = 0 })
cv.addEventListener('wheel', e => { e.preventDefault(); C.dist = Math.max(2.6, Math.min(14, C.dist * (1 + Math.sign(e.deltaY) * .1))) }, { passive: false }); cv.addEventListener('contextmenu', e => e.preventDefault())
const say = (t, ms = 2200) => { $('msg').textContent = t; $('msg').dataset.on = 1; clearTimeout(say.t); say.t = setTimeout(() => { $('msg').dataset.on = '' }, ms) }

// ── 목록 ──
let pick = CITIES[0]
function menu(open) { if (open) { state = 'menu'; clr(); document.exitPointerLock?.(); $('menu').hidden = false; tab(city || pick) } else { $('menu').hidden = true; state = 'play' } }
async function tab(c) { pick = c; whoUI(); $('tabs').replaceChildren(...CITIES.map(k => { const b = document.createElement('button'); b.textContent = k.name; b.className = k === c ? 'on' : ''; b.onclick = () => tab(k); return b })); $('back').hidden = !city
  const ul = $('list'); ul.replaceChildren(); $('note').textContent = '관광지를 불러오는 중입니다'
  let l; try { l = await loadCity(c); $('note').textContent = city && c !== city ? `${city.name}에서 비행기를 타고 갑니다` : '가고 싶은 곳을 누르세요' } catch { l = [{ ...c.start, id: 'start', rank: 1 }]; $('note').textContent = '관광지 목록을 받지 못했습니다. 아래 한 곳으로는 갈 수 있습니다' }
  if (pick !== c) return; const top = l.find(p => c.pin.test(p.name)), L = top ? [top, ...l.filter(p => p !== top)] : l
  ul.replaceChildren(...L.slice(0, 60).map(p => { const b = document.createElement('button'), n = document.createElement('span'), k = document.createElement('small'); n.textContent = p.name; k.textContent = p === top ? '추천' : p.rank + '위'; b.append(n, k); b.onclick = () => go(c, p, l); return b })) }
$('back').onclick = () => { menu(false); lock() }

// ── 이동 ──
const delay = (ms) => new Promise(q => setTimeout(q, ms)); let trip = 0
async function go(c, p, list) { const id = ++trip, far = !!city && c !== city; $('menu').hidden = true; clr(); $('hud').hidden = true; state = 'wait'; for (const e of shown.values()) e.hidden = true; $('fade').dataset.on = 1; await delay(TEST ? 0 : 320); if (id !== trip) return
  try { await assets() } catch { bad = true; return fail(id, c, p, list) } if (id !== trip) return
  const same = W && !W.dead && c === city && Math.hypot(...W.pr.fwd(p.lat, p.lng)) < 1500; places = list; target = p
  if (!tileUrl) { try { tileUrl = window.__TILES || (await (await fetch(TILEJSON)).json()).tiles[0] } catch { return fail(id, c, p, list) } }
  warm(POOL[c.style] || POOL.us); const from = city; city = c; let dem = null; if (far) { mode3 = 'fly'; flight(from, c); $('fade').dataset.on = '' } const demP = same ? null : loadDem({ lat: p.lat, lng: p.lng }, window.__DEM || DEM_URL).then(d => d.ok ? d : null, () => null)
  if (!same) { if (W) W.dispose(); dem = await demP; if (id !== trip) return; W = new World(s, { lat: p.lat, lng: p.lng }, c.style, tileUrl, (t, d) => { if (!TR) return; t ? TR.add(t) : TR.drop(d) }, dem, r); W.left = false; TR = new Traffic(false, c.style); TR.me = me; for (const q of list) [q.x, q.z] = W.pr.fwd(q.lat, q.lng); peds?.dispose(); peds = new Peds(s, W, TR, c.style, list); TR.W = W; mcars = Array.from({ length: 64 }, (_, i) => ({ id: i, car: 1, vmax: 10 + (i * 7 % 5) * .8, first: true, x: 1e6, z: 1e6, h: 0, v: 0, on: false })); TR.cars.push(...mcars) }
  const [tx, tz] = W.pr.fwd(p.lat, p.lng); W.update(tx, tz); W.setMarks(); H.mesh.visible = mine.visible = false; P.mode = 'off'; mode3 = far ? 'fly' : 'load'; if (!far) { r.setRenderTarget(null); r.clear() }
  if (!far) { $('load').hidden = false; $('loadT').textContent = `${p.name} 주변을 그리는 중입니다` }
  const t0 = performance.now(), min = far && !TEST ? 6500 : 0; let sp = null
  let wm = false; prep(c, id).then(() => { wm = true }, () => { wm = true }); while (true) { if (id !== trip) return; W.update(tx, tz, 4); const el = performance.now() - t0; $('bar').style.width = Math.min(100, el / 65) + '%'; if (W.ready(tx, tz) && el >= min && (wm || el > 25000)) break; if (W.err && el > 20000) return fail(id, c, p, list); await delay(16) }
  sp = W.spot(tx, tz, false); if (!sp) { const o = W.inside(tx, tz) ? null : { x: tx, z: tz }; sp = o || { x: tx, z: tz }; sp.y = W.H(sp.x, sp.z); W.push(sp, .5, sp.y) }
  const cs = W.spot(sp.x, sp.z, true)
  Object.assign(P, { x: sp.x, z: sp.z, y: sp.y, vx: 0, vz: 0, vy: 0, ground: true, mode: 'walk', ry: Math.atan2(tx - sp.x, tz - sp.z) }); Object.assign(me, newCar(0, 0, 0), { car: 1, off: !cs }); if (cs) { me.x = cs.x; me.z = cs.z; me.h = cs.h; me.y = cs.y } else { me.x = 1e6 }
  for (const k of mcars) { k.first = true; k.on = false; k.e = null; k.cool = 0 }
  { let by = P.ry, bs = -1; for (let i = 0; i < 24; i++) { const y = P.ry + i * Math.PI / 12, o = { x: P.x, y: P.y + 1.6, z: P.z }, k = 60 * W.ray(o, { x: P.x + Math.sin(y) * 60, y: P.y + 1.6, z: P.z + Math.cos(y) * 60 }), v = Math.min(45, k) + Math.cos(y - P.ry) * 14 + 7 * W.ray(o, { x: P.x - Math.sin(y) * 6, y: P.y + 2, z: P.z - Math.cos(y) * 6 }); if (v > bs) { bs = v; by = y } } P.ry = by }
  C.yaw = P.ry; C.pitch = .12; C.idle = 9; C.d = C.dist; C.f.set(P.x, P.y + 1.5, P.z); C.fall = TEST ? 0 : 1; C.sx = .38; mode3 = 'city'; H.mesh.visible = true; mine.visible = !!cs; for (let i = 0; i < 30; i++) TR.step(1 / 30, P, [Math.sin(C.yaw), Math.cos(C.yaw)], [me]); step(1 / 90); await settle(); if (id !== trip) return; ema = 16; chk = -4000
  $('load').hidden = true; $('fly').hidden = true; $('fade').dataset.on = ''; $('hud').hidden = false; $('where').textContent = `${c.name}  ${p.name}`; state = 'play'; pins(); card(p); window.ready = (window.ready || 0) + 1 }
// 도착 전에 그 도시의 차와 사람 모형을 모두 만들어 둔다
async function prep(c, id) { const L = LIFE[c.style] || LIFE.us, K = new Set(['sedan']); for (let i = 0; i < 40; i++) { const k = L.kind(i / 40); K.add(k === 'taxi' ? 'sedan' : k) } for (const k of K) { if (id !== trip || !KINDS.includes(k)) continue; fleet.kind(k); await delay(30) } const pool = POOL[c.style] || POOL.us; for (let i = 0; i < 160 && id === trip; i++) { if (pool.filter(k => peds.C.ready(k)).length >= 5) break; await delay(60) } }
// 재질을 미리 컴파일하고 한 점짜리 화면에 모두 한 번 그려, 돌아다니는 중에 멈추지 않게 한다
async function settle() { if (TEST && !TEST_WARM) return; const keep = state, m = mode3; state = 'wait'; mode3 = city && $('fly').hidden === false ? 'fly' : 'hold'; r.setRenderTarget(post ? post.main : null); try { await Promise.race([r.compileAsync(s, cam), delay(12000)]) } catch { /* 처음 그릴 때 만든다 */ } const im = []; s.traverse(o => { if (o.isInstancedMesh && o.count === 0 && o !== spots) { o.count = 1; im.push([o, o.visible, o.frustumCulled]); o.visible = true } if (o.material?.map) r.initTexture(o.material.map) }); r.shadowMap.needsUpdate = true; r.setRenderTarget(post ? post.main : null); r.setScissorTest(true); r.setScissor(0, 0, 1, 1); cam.position.copy(C.p); cam.updateMatrixWorld(); r.render(s, cam); r.setScissorTest(false); for (const [o, v] of im) { o.count = 0; o.visible = v } state = keep; mode3 = m }
function fail(id, c, p, list) { if (id !== trip) return; $('fade').dataset.on = ''; $('load').hidden = false; $('fly').hidden = true; $('loadT').textContent = '지도를 받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요'; const b = $('again'); b.hidden = false; b.onclick = () => { if (bad) return location.reload(); b.hidden = true; $('load').hidden = true; if (W) { W.dispose(); W = null } city = null; go(c, p, list) } }

// ── 비행 장면 ──
let mode3 = 'load', flyT = 0, sf = null
function sceneFly() { if (!sf) { sf = new Flight(r); sf.size(innerWidth, innerHeight); if (sky.env) sf.env(sky.env, sky.probe) } }
function flight(a, b) { sceneFly(); flyT = 0; $('fly').hidden = false; $('from').textContent = a.name; $('to').textContent = b.name }

// ── 차 타기 ──
const local = (x, z) => ({ x: me.x + Math.cos(me.h) * x + Math.sin(me.h) * z, z: me.z - Math.sin(me.h) * x + Math.cos(me.h) * z })
// 문이 열리는 자리 바로 뒤에 선다. 좌석은 차 안쪽
const door = (k) => local(-.62, 1.34 * k), seatAt = (k) => local(-.24, .4 * k)
const nearCar = () => Math.hypot(P.x - me.x, P.z - me.z) < 4
function useCar() { if (P.mode === 'walk') { if (!nearCar() || !P.ground) return; const a = door(-1), b = door(1), ok = (d) => { const q = { ...d }; return !(W.push(q, .25, me.y) && Math.hypot(q.x - d.x, q.z - d.z) > .25) }; let k = Math.hypot(P.x - a.x, P.z - a.z) < Math.hypot(P.x - b.x, P.z - b.z) + 1.2 ? -1 : 1; if (!ok(k > 0 ? b : a)) k = -k; P.side = k; P.mode = 'in'; P.t = 0; P.sit = 0; P.ph = 0 }
  else if (P.mode === 'drive') { if (Math.hypot(me.vx, me.vz) > 3) { say('차를 세운 다음 내릴 수 있습니다'); return } for (const k of [-1, 1]) { const d = door(k), q = { ...d }; W.push(q, .3, me.y); if (Math.hypot(q.x - d.x, q.z - d.z) < .2 && W.inside(d.x, d.z) !== 'b' && !mcars.some(t => t.on && Math.hypot(t.x - d.x, t.z - d.z) < (t.long ? 2.2 : 1.7))) { P.side = k; P.mode = 'out'; P.t = 0; P.ph = 0; me.vx = me.vz = 0; return } } say('양쪽 문이 막혀 있습니다. 차를 조금 옮겨 주세요') } }
function rescue() { if (P.mode === 'in' || P.mode === 'out' || !W) return; if (P.mode === 'drive') { const q = W.spot(me.x, me.z, true); if (q) Object.assign(me, newCar(q.x, q.z, q.h), { car: 1, y: q.y }) } else { const q = W.spot(P.x, P.z, false); if (q) Object.assign(P, { x: q.x, z: q.z, y: q.y, vx: 0, vz: 0, vy: 0, ground: true }); if (Math.hypot(P.x - me.x, P.z - me.z) > 25) { const k = W.spot(P.x, P.z, true); if (k) { Object.assign(me, newCar(k.x, k.z, k.h), { car: 1, y: k.y }); mine.visible = true } } } say('가까운 길로 옮겼습니다') }
const ang = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

// 차에 막히면 겉을 따라 미끄러진다
function hitBox(c, L, w) { const n = boxPush(P, .3, c, L, w); if (!n) return; const vr = (P.vx - (c.vx || 0)) * n.nx + (P.vz - (c.vz || 0)) * n.nz; if (vr < 0) { P.vx -= n.nx * vr; P.vz -= n.nz * vr } }
// 사람과 스치기: 서로 통과하지 않되 멈추지도 않는다. 상대를 내 진행 방향의 옆으로 밀어내고, 나는 조금만 비켜난다
function brush(dt) { const v = Math.hypot(P.vx, P.vz); for (const q of peds.l) { if (!q.on || q.d > 4) continue; const dx = q.x - P.x, dz = q.z - P.z, d2 = dx * dx + dz * dz; if (d2 > .3 || d2 < 1e-9 || Math.abs(q.y - P.y) > 1.2) continue; const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = .55 - d, soft = Math.min(pen, 2.6 * dt + pen * .35); q.x += nx * soft * .75; q.z += nz * soft * .75; P.x -= nx * soft * .25; P.z -= nz * soft * .25
    if (v > .3) { const ux = P.vx / v, uz = P.vz / v, sd = (dx * -uz + dz * ux) >= 0 ? 1 : -1, k = Math.min(3.2, .8 + v * .45); q.shx += (-uz * sd * k + ux * k * .35 - q.shx) * (1 - Math.exp(-14 * dt)); q.shz += (ux * sd * k + uz * k * .35 - q.shz) * (1 - Math.exp(-14 * dt)); const vn = P.vx * nx + P.vz * nz; if (vn > 0) { const s = vn * (1 - Math.exp(-3.2 * dt)); P.vx -= nx * s; P.vz -= nz * s } } } }
// 얕으면 걸어서 건너고, 가슴보다 깊으면 바로 헤엄친다
function swimStep(dt) { const was = P.swim; P.swim = P.mode === 'walk' && P.ground && P.dep > (was ? SINK - .15 : SINK); const e = (k) => 1 - Math.exp(-k * dt), v = Math.hypot(P.vx, P.vz); P.sw += ((P.swim ? 1 : 0) - P.sw) * e(7); P.pr += ((P.swim && v > .35 ? 1 : 0) - P.pr) * e(3.5); if (!sea) return
  if (P.swim) { if (!was && !P.wn) { sea.burst(P.x, P.y, P.z, 16, 2.2, 1.3, P.vx * .4, P.vz * .4); sea.ring(P.x, P.y, P.z, 1.3) } const h0 = P.sh; P.sh += dt * (2.1 + v * 2.1); const hit = (o) => Math.floor((P.sh + o) / 6.2832) !== Math.floor((h0 + o) / 6.2832), ux = Math.sin(P.ry), uz = Math.cos(P.ry); if (P.pr > .5) { for (const [o, s] of [[2.2, 1], [2.2 + Math.PI, -1]]) if (hit(o)) { const x = P.x + ux * 1.15 + uz * .27 * s, z = P.z + uz * 1.15 - ux * .27 * s; sea.burst(x, P.y, z, 7, 1.5, .8, ux * .4, uz * .4); sea.ring(x, P.y, z, .5, .9) } P.st += dt * (4 + v * 9); while (P.st > 1) { P.st--; sea.burst(P.x - ux * .85, P.y, P.z - uz * .85, 1, 1.5 + v * .5, .6, -ux * .3, -uz * .3) } } else if (hit(0)) sea.ring(P.x, P.y, P.z, .9, 1.6) }
  else if (P.mode === 'walk' && P.ground && P.dep > .04 && v > .6) { P.st += v * dt * 1.35; if (P.st > 1) { P.st = 0; const s = P.sd = -(P.sd || 1), x = P.x + Math.cos(P.ry) * .14 * s, z = P.z - Math.sin(P.ry) * .14 * s; sea.burst(x, P.y, z, v > 3 ? 12 : 5, .9 + v * .32, .5 + v * .18, P.vx * .35, P.vz * .35); sea.ring(x, P.y, z, .55, .9) } } P.wn = 0 }

function step(dt, adt = dt) { clock += dt; if ((wn = (wn + 1) % 8) === 0) { P.dep = P.mode === 'drive' ? 0 : W.depth(P.x, P.z, P.y); P.inW = P.dep > 0; me.inW = !me.off && W.wet(me.x, me.z, me.y) } me.wet = (me.wet || 0) + ((me.inW ? 1 : 0) - (me.wet || 0)) * (1 - Math.exp(-3.2 * dt)); P.wet += ((P.ground ? Math.min(1, P.dep / SINK) : 0) - P.wet) * (1 - Math.exp(-5 * dt)); swimStep(dt); if (me.wet > .05) { const v = Math.hypot(me.vx, me.vz), k = v > 3.2 ? Math.exp(-2.6 * me.wet * dt) : 1; me.vx *= k; me.vz *= k } const fwd = (on('KeyW') || on('ArrowUp') ? 1 : 0) - (on('KeyS') || on('ArrowDown') ? 1 : 0), rt = (on('KeyD') || on('ArrowRight') ? 1 : 0) - (on('KeyA') || on('ArrowLeft') ? 1 : 0); jumpB -= dt
  const oth = me.off ? [] : [me]; if (P.mode !== 'drive') oth.push(P); const look = [Math.sin(C.yaw), Math.cos(C.yaw)]; if (adt) { peds.step(adt, P, me, look, mcars); for (const q of peds.l) if (q.on && q.d < 90) oth.push(q); TR.step(adt, P, look, oth) }
  const drive = P.mode === 'drive'; if (!me.off && (drive || Math.hypot(P.x - me.x, P.z - me.z) < 220)) stepCar(me, drive ? { gas: fwd, steer: rt, hb: on('Space') } : { gas: 0, steer: 0, hb: true }, dt, W); for (const t of mcars) if (t.on && Math.hypot(t.x - me.x, t.z - me.z) < 7 + (t.hl || 2)) { const b = carHitCar(me, t); if (b > 5) C.sh = Math.min(.5, b * .03) }
  if (me.bump > .45) C.sh = Math.max(C.sh, me.bump * .35)
  if (P.mode === 'walk') { const d = [Math.sin(C.yaw), Math.cos(C.yaw)], rx = -d[1], rz = d[0]; let mx = d[0] * fwd + rx * rt, mz = d[1] * fwd + rz * rt; const m = Math.hypot(mx, mz), run = on('ShiftLeft') || on('ShiftRight'), sp = m ? P.swim ? run ? 2.1 : 1.15 : (run ? 6.4 : 2) * (1 - .6 * P.wet) : 0; if (m) { mx /= m; mz /= m }
    const v0 = Math.hypot(P.vx, P.vz), k = P.swim ? 2.2 : P.ground ? (m ? (run ? 7 : 9) : 11) : 2.2; P.vx += (mx * sp - P.vx) * (1 - Math.exp(-k * dt)); P.vz += (mz * sp - P.vz) * (1 - Math.exp(-k * dt)); const v = Math.hypot(P.vx, P.vz); P.acc += ((v - v0) / dt - P.acc) * .25
    if (m && v > .05) { const q = ang(Math.atan2(mx, mz), P.ry) * (1 - Math.exp(-(P.swim ? 4 : P.ground ? 11 : 4) * dt)); P.ry += q; P.turn += (q / dt - P.turn) * .25 } else P.turn *= .85
    P.coy = P.ground ? .1 : P.coy - dt; if (jumpB > 0 && P.coy > 0 && P.wet < .3) { P.vy = 4.9; P.ground = false; P.coy = 0; jumpB = 0 }
    P.x += P.vx * dt; P.z += P.vz * dt; const q = { x: P.x, z: P.z }, h = W.push(q, .3, P.y); if (h) { const vn = P.vx * h.nx + P.vz * h.nz; if (vn < 0) { P.vx -= h.nx * vn; P.vz -= h.nz * vn } } P.x = q.x; P.z = q.z
    if (!me.off) hitBox(me, 2.3, .95); for (const c of mcars) if (c.on) hitBox(c, (c.hl || 2.4) - .05, c.long ? 1.27 : c.kind === 'box' ? 1.05 : .95)
    brush(dt)
    { const fl = W.floor(P.x, P.z, P.y); if (P.ground) { if (fl < P.y - .7) { P.ground = false; P.vy = 0 } else P.y += (fl - P.y) * (1 - Math.exp(-22 * dt)) } else { P.vy -= 14.5 * dt; P.y += P.vy * dt; if (P.y <= fl && P.vy <= 0) { if (P.dep > .25 || W.depth(P.x, P.z, fl) > .25) { const k = Math.min(1, -P.vy / 9); sea?.burst(P.x, fl, P.z, 14 + Math.round(40 * k), 2 + 4 * k, 1.2 + 2 * k, P.vx * .3, P.vz * .3); sea?.ring(P.x, fl, P.z, 1.2 + 1.6 * k, 1.5); P.wn = 1 } H.land = Math.min(1, -P.vy / 8); P.y = fl; P.ground = true; P.vy = 0 } } }
    animate(H, dt, { v: P.swim ? 0 : v, ground: P.ground, vy: P.vy, turn: P.turn, acc: P.acc }) }
  else if (P.mode === 'in') { P.t += dt; const face = Math.atan2(Math.cos(me.h), -Math.sin(me.h)), turn = (a, k) => { P.ry += ang(a, P.ry) * (1 - Math.exp(-k * dt)) }, Dn = P.side < 0 ? 0 : 1
    if (P.ph === 0) { // 문 손잡이 쪽으로 걸어간다
      const d = door(P.side), dx = d.x - P.x, dz = d.z - P.z, D = Math.hypot(dx, dz); if (D > .1 && P.t < 1.8) { const v = Math.min(3, D * 6 + .5); P.x += dx / D * Math.min(D, v * dt); P.z += dz / D * Math.min(D, v * dt); if (D > .35) turn(Math.atan2(dx, dz), 12); else turn(Math.atan2(me.x - P.x, me.z - P.z), 12); animate(H, dt, { v, ground: true }) } else { P.ph = 1; P.t = 0; P.sx = P.x; P.sz = P.z } }
    else if (P.ph === 1) { me.dt[Dn] = 1; turn(face + P.side * 1.15, 10); animate(H, dt, { v: 0, ground: true }); if (me.dr[Dn] > .86) { P.ph = 2; P.t = 0; P.r0 = P.ry } } // 문을 연다
    else if (P.ph === 2) { const k = Math.min(1, P.t / .78), e = k * k * (3 - 2 * k), q = seatAt(P.side); P.x = P.sx + (q.x - P.sx) * e; P.z = P.sz + (q.z - P.sz) * e; P.sit = Math.min(1, k * 1.15); turn(face, 7); animate(H, dt, { v: k < .45 ? .9 : 0, ground: true }); if (k >= 1) { P.ph = 3; P.t = 0; me.dt[Dn] = 0 } } // 몸을 숙여 앉는다
    else { P.ry = face; animate(H, dt, { v: 0, ground: true }); if (me.dr[Dn] < .06) { P.mode = 'drive'; H.mesh.visible = false; C.idle = 9 } } }
  else if (P.mode === 'out') { P.t += dt; const Dn = P.side < 0 ? 0 : 1, face = Math.atan2(Math.cos(me.h), -Math.sin(me.h)), q = seatAt(P.side), d = door(P.side); H.mesh.visible = true; if (P.ph === 0) { me.dt[Dn] = 1; P.sit = 1; P.x = q.x; P.z = q.z; P.ry = face; if (me.dr[Dn] > .86) { P.ph = 1; P.t = 0 } } else { const k = Math.min(1, P.t / .75), e = k * k * (3 - 2 * k); P.x = q.x + (d.x - q.x) * e; P.z = q.z + (d.z - q.z) * e; P.sit = 1 - Math.min(1, k * 1.2); P.ry += ang(Math.atan2(d.x - me.x, d.z - me.z), P.ry) * (1 - Math.exp(-6 * dt)); if (k >= 1) { P.mode = 'walk'; P.sit = 0; P.ground = true; P.vx = P.vz = P.vy = 0; me.dt[Dn] = 0 } } P.y = W.floor(P.x, P.z, me.y + .5); animate(H, dt, { v: P.ph && P.sit < .5 ? 1 : 0, ground: true }) }
  for (let i = 0; i < 2; i++) me.dr[i] += Math.max(-2.9 * dt, Math.min(2.7 * dt, me.dt[i] - me.dr[i]))
  if (drive) { P.x = me.x; P.z = me.z; P.y = me.y; if (Math.hypot(me.vx, me.vz) > 9 && !W.here(me.x + me.vx * 1.5, me.z + me.vz * 1.5)) { me.vx *= Math.exp(-1.6 * dt); me.vz *= Math.exp(-1.6 * dt) } }
  // 카메라
  C.idle += dt; const car_ = P.mode === 'drive' || P.mode === 'in', spd = drive ? Math.hypot(me.vx, me.vz) : Math.hypot(P.vx, P.vz); let ty = null, rate = 0; if (drive && spd > 1.5 && C.idle > 1.1) { ty = me.f < -1 ? Math.atan2(Math.cos(me.h), -Math.sin(me.h)) : Math.atan2(me.vx + Math.cos(me.h) * 6, me.vz - Math.sin(me.h) * 6); rate = Math.min(4.2, 1 + spd * .2) } else if (P.mode === 'walk' && spd > 1 && C.idle > 1.6 && fwd >= 0) { ty = P.ry; rate = .9 * Math.max(0, Math.cos(ang(ty, C.yaw) * .5)) }
  if (ty !== null) { C.yaw += ang(ty, C.yaw) * (1 - Math.exp(-rate * dt)); C.pitch += (.15 - C.pitch) * (1 - Math.exp(-rate * .5 * dt)) }
  const e = (k) => 1 - Math.exp(-k * dt), th = (car_ ? 1.25 : 1.5) - (car_ ? .45 * me.wet : .95 * P.wet); C.f.x += (P.x - C.f.x) * e(drive ? 30 : 18); C.f.z += (P.z - C.f.z) * e(drive ? 30 : 18); C.f.y += (P.y + th - C.f.y) * e(9); C.fov += ((drive ? 56 + Math.min(16, spd * .5) : 55 + (spd > 4 ? 5 : 0)) - C.fov) * e(4); C.sh *= Math.exp(-6 * dt)
  const op = (C.pitch < 0 ? -C.pitch * .28 : C.pitch), D = (C.dist * (car_ ? 1.28 : 1) + (drive ? spd * .035 : 0)) * (C.pitch < 0 ? 1 + C.pitch * .22 : 1), cp = Math.cos(op), sh = drive ? 0 : .38 + Math.max(0, -C.pitch) * 1.1, rx = -Math.cos(C.yaw), rz = Math.sin(C.yaw); C.sx = (C.sx ?? sh) + (sh - (C.sx ?? sh)) * e(5); let o = { x: C.f.x + rx * C.sx, y: C.f.y + .1, z: C.f.z + rz * C.sx }; const so = W.ray({ x: C.f.x, y: C.f.y, z: C.f.z }, o); if (so < 1) o = { x: C.f.x + rx * C.sx * so, y: o.y, z: C.f.z + rz * C.sx * so }; const w = { x: o.x - Math.sin(C.yaw) * cp * D, y: o.y + Math.sin(op) * D, z: o.z - Math.cos(C.yaw) * cp * D }; let t = W.ray(o, w); for (let k = 1; k <= 5; k++) { const u = k / 5, gy = W.H(o.x + (w.x - o.x) * u, o.z + (w.z - o.z) * u) + .3, y = o.y + (w.y - o.y) * u; if (y < gy && u <= t) { if (k === 5 && gy - y < 2.2) w.y = gy; else t = Math.min(t, Math.max(.12, (k - 1) / 5 + .04)); break } } const nd = D * t; C.d += (nd - C.d) * (nd < C.d ? e(28) : e(4)); const u = Math.min(1, C.d / D); C.p.set(o.x + (w.x - o.x) * u, o.y + (w.y - o.y) * u, o.z + (w.z - o.z) * u)
  if (C.fall > 0) C.fall = Math.max(0, C.fall - dt / 2.8) }

const V = new T.Vector3(); let fno = 0, posed = false
function draw() { if (mode3 === 'fly') { sf.draw(flyT, !city, innerWidth > 800, post ? post.main : null); post?.finish(sf.c, false); return }
  if (mode3 !== 'city') { r.setClearColor(0xbfd6e6); return }
  if (H.ad && H.mesh.visible) { H.move(H.ad, H.o); H.sit(P.sit || 0); H.ad = 0; posed = false } fno++; { const t = clock; const q = Math.max(0, Math.min(.1, t - (draw.t ?? t))); peds?.draw(C.p, C.yaw, q); sea?.step(q); draw.t = t } { const s = P.sw, f = P.pr * s, L = 1.32 * f, bob = Math.sin(P.sh * 2) * .03 * s; H.mesh.rotation.order = 'YXZ'; H.mesh.rotation.set(L + .10 * s * (1 - f), P.ry, Math.sin(P.sh) * .16 * f); H.mesh.position.set(P.x - Math.sin(P.ry) * .92 * f, P.y - SINK * P.wet * (1 - s) - s * (1.46 * (1 - f) + .30 * f) + bob - .62 * (P.sit || 0), P.z - Math.cos(P.ry) * .92 * f); if (s > .001 && !posed) { H.swim(s, P.pr, P.sh); posed = true } } const B = mine.userData.body; mine.position.set(me.x, 0, me.z); mine.rotation.y = me.h; B.position.y = me.y - .62 * me.wet; B.rotation.set(me.ro, 0, me.pi); for (const w of mine.userData.wheels) { w.p.position.y = W.floor(me.x + Math.cos(me.h) * w.x + Math.sin(me.h) * w.z, me.z - Math.sin(me.h) * w.x + Math.cos(me.h) * w.z, me.y + .9) + w.r - .62 * me.wet; w.p.rotation.y = w.x > 0 ? -me.st : 0; w.p.children[0].rotation.z = -me.spin }
  cam.position.copy(C.p); if (C.sh > .01) { cam.position.y += Math.sin(clock * 55) * C.sh * .12; cam.position.x += Math.sin(clock * 47) * C.sh * .08 } const c = Math.cos(C.pitch), dx = Math.sin(C.yaw) * c, dz = Math.cos(C.yaw) * c; V.set(cam.position.x + dx, cam.position.y - Math.sin(C.pitch) + .04, cam.position.z + dz)
  if (C.fall > 0) { const k = C.fall * C.fall * (3 - 2 * C.fall), h = 260 * k * k; cam.position.y += h; cam.position.x -= Math.sin(C.yaw) * 90 * k; cam.position.z -= Math.cos(C.yaw) * 90 * k; V.x += (P.x - V.x) * Math.min(1, k * 6); V.y += (P.y + 1.2 - V.y) * Math.min(1, k * 6); V.z += (P.z - V.z) * Math.min(1, k * 6); if (k > .02) { V.sub(cam.position).normalize().add(cam.position) } }
  cam.fov = C.fov; cam.updateProjectionMatrix(); cam.lookAt(V); fog.near = W.R * .34 + C.fall * 200; fog.far = W.R * 1.16 + C.fall * 500
  mine.userData.doors.forEach((d, i) => { const k = me.dr[i]; d.rotation.y = (i ? 1 : -1) * 1.08 * k * k * (3 - 2 * k) })
  const vx = Math.sin(C.yaw), vz = Math.cos(C.yaw), cx = cam.position.x, cz = cam.position.z; fleet.begin(); for (const t of mcars) { if (!t.on || !t.kind) continue; const ax = t.x - cx, az = t.z - cz, cd = Math.hypot(ax, az); t.seen = cd > (t.hl || 2.4) + .5 || cam.position.y > (t.y || 0) + 4; if (!t.seen || cd > 24 && (ax * vx + az * vz) / cd < .2) continue; fleet.add(t.kind, t.col, t.x, t.y || 0, t.z, t.h, t.pt || 0, t.roll || 0, t.sc, cd < 22, t.taxi) } fleet.end()
  spots.count = 0; if (mine.visible && me.wet < .3) spot(me.x, me.y, me.z, me.h, 5.1, 2.5, me.pi); for (const t of mcars) if (t.on && t.seen && Math.hypot(t.x - cx, t.z - cz) < 90) spot(t.x, t.y || 0, t.z, t.h, (t.hl || 2.4) * 2.08, t.long ? 3.1 : 2.4, t.pt || 0); for (const p of peds.l) if (p.on && p.d < 40) spot(p.x, p.y, p.z, 0, .8, .8); if (H.mesh.visible && P.wet < .3) spot(P.x, W.floor(P.x, P.z, P.y + .3), P.z, 0, .8, .8); spots.instanceMatrix.needsUpdate = true
  const q = Math.round((P.x + Math.sin(C.yaw) * SR * .5) / 2) * 2, z = Math.round((P.z + Math.cos(C.yaw) * SR * .5) / 2) * 2; const sy = Math.round(P.y); U.uT.value = clock; sun.target.position.set(q, sy, z); sun.position.set(q + SUN.x * 300, sy + SUN.y * 300, z + SUN.z * 300); r.shadowMap.needsUpdate = fno % shEvery === 0; r.setRenderTarget(post ? post.main : null); r.render(s, cam); info.calls = r.info.render.calls; info.triangles = r.info.render.triangles; post?.finish(cam, true) }
const info = {}

// ── 표지·카드·작은 지도 ──
const shown = new Map(); let near = null
function pins() { for (const e of shown.values()) e.remove(); shown.clear(); places.forEach(p => { const [x, z] = W.pr.fwd(p.lat, p.lng); p.x = x; p.z = z }); near = null }
async function card(p) { near = p; const c = city; $('card').hidden = false; $('cn').textContent = p.name; $('cr').textContent = p.id === 'start' ? city.name : `${city.name} ${p.rank}위`; $('ci').hidden = true; if (p.id === 'start') return; const u = await photo(c, p.id); if (near === p && u) { $('ci').onload = () => { if (near === p) $('ci').hidden = false }; $('ci').src = u } }
function labels() { const L = places.map(p => ({ p, d: Math.hypot(p.x - P.x, p.z - P.z) })).filter(q => q.d < 1400).sort((a, b) => a.d - b.d).slice(0, 7); const keep = new Set(); for (const { p, d } of L) { keep.add(p); let e = shown.get(p); if (!e) { e = document.createElement('div'); e.className = 'pin'; e.append(document.createElement('b'), document.createElement('small')); e.firstChild.textContent = p.name; $('pins').append(e); shown.set(p, e) } V.set(p.x, W.H(p.x, p.z) + 7 + d * .045, p.z).project(cam); const vis = V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05 && d > 14 && C.fall === 0; e.hidden = !vis; if (vis) { e.style.transform = `translate(-50%,-100%) translate(${(V.x * .5 + .5) * innerWidth}px,${(.5 - V.y * .5) * innerHeight}px)`; const k = d < 1000 ? Math.round(d / 10) * 10 + 'm' : (d / 1000).toFixed(1) + 'km'; if (e.lastChild.textContent !== k) e.lastChild.textContent = k } } for (const [p, e] of shown) if (!keep.has(p)) { e.remove(); shown.delete(p) }
  const c = L[0]; if (c && c.d < 70 && near !== c.p) card(c.p); else if (near && Math.hypot(near.x - P.x, near.z - P.z) > 160) { near = null; $('card').hidden = true } }
const mm = $('map'), g2 = mm.getContext('2d'); function minimap() { const S = mm.width, k = S / 420; g2.setTransform(1, 0, 0, 1, 0, 0); g2.fillStyle = '#dcd5c6'; g2.fillRect(0, 0, S, S); g2.setTransform(k, 0, 0, k, S / 2 - P.x * k, S / 2 - P.z * k); const R = 300; for (const t of W.tiles.values()) { if (!t.roads) continue; g2.fillStyle = '#7fb4cd'; for (const p of t.water) { if (p.bb[2] < P.x - R || p.bb[0] > P.x + R || p.bb[3] < P.z - R || p.bb[1] > P.z + R) continue; g2.beginPath(); for (const q of p.rings) { q.forEach((a, i) => i ? g2.lineTo(a[0], a[1]) : g2.moveTo(a[0], a[1])); g2.closePath() } g2.fill('evenodd') } g2.lineCap = g2.lineJoin = 'round'; for (const lv of [0, 2, 4]) for (const o of t.roads) { if ((o.g >= 4 ? 4 : o.g >= 1 ? 2 : 0) !== lv || o.g === 0 && lv) continue; const p = o.pts; let hit = false; for (let i = 0; i < p.length; i += 2) if (Math.abs(p[i][0] - P.x) < R + 60 && Math.abs(p[i][1] - P.z) < R + 60) { hit = true; break } if (!hit) continue; g2.strokeStyle = lv === 4 ? '#f3c66a' : lv ? '#ffffff' : '#c6bca8'; g2.lineWidth = lv === 4 ? 11 : lv ? Math.max(5, o.h * 1.6) : 2; g2.beginPath(); p.forEach((a, i) => i ? g2.lineTo(a[0], a[1]) : g2.moveTo(a[0], a[1])); g2.stroke() } }
  const dot = (x, z, c, q) => { g2.fillStyle = c; g2.beginPath(); g2.arc(x, z, q, 0, 7); g2.fill() }; for (const p of places) if (Math.abs(p.x - P.x) < R && Math.abs(p.z - P.z) < R) dot(p.x, p.z, '#d94f43', 9); if (!me.off && P.mode !== 'drive') dot(me.x, me.z, '#2f8f86', 8); g2.translate(P.x, P.z); g2.rotate(Math.PI - (P.mode === 'drive' ? Math.atan2(Math.cos(me.h), -Math.sin(me.h)) : P.ry)); g2.fillStyle = '#1d3f8f'; g2.strokeStyle = '#fff'; g2.lineWidth = 3; g2.beginPath(); g2.moveTo(0, -15); g2.lineTo(10, 11); g2.lineTo(0, 5); g2.lineTo(-10, 11); g2.closePath(); g2.fill(); g2.stroke() }
let mt = 0; function hud() { const d = P.mode === 'drive'; $('spd').hidden = !d; if (d) $('kmh').textContent = Math.round(Math.abs(me.f) * 3.6); $('pr').hidden = !(P.mode === 'walk' && nearCar()); $('hw').hidden = d; $('hd').hidden = !d; labels(); if (clock > mt + .12 || clock < mt) { mt = clock; minimap() } }

// 해상도는 처음에 정한 뒤 낮추지 않는다. 내장 그래픽은 화면 배율을 그릴 수 있는 만큼만 따르되 1 아래로는 가지 않는다
const wantR = () => { const d = Math.min(devicePixelRatio || 1, 2); return LITE ? Math.max(1, Math.min(d, Math.sqrt(1.3e6 / (innerWidth * innerHeight)))) : d }
const perf = new Perf(r, $('fps')), dbs = new T.Vector2()
let ratio = wantR(), ema = 16, chk = 0
const size = () => { ratio = wantR(); r.setPixelRatio(ratio); r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / Math.max(1, innerHeight); sf?.size(innerWidth, innerHeight); { const d = r.getDrawingBufferSize(dbs); post?.size(d.x, d.y) } }; addEventListener('resize', size); size()
let last = 0, shEvery = 1; const DT = 1 / 75
// 느릴 때 덜어 내는 순서: 후처리 → 그림자 갱신 간격 → 먼 거리. 해상도는 건드리지 않는다. 재질을 다시 만드는 일(그림자 끄기)은 화면이 멈추므로 하지 않는다
const ease = () => { if (post && post.level > 0 && ema > 20) post.level--; else if (ema <= 21) return; else if (shEvery < 2) shEvery = 2; else if (W.R > 420) W.R -= 110; else if (ema > 28 && shEvery < 3) shEvery = 3; }
function loop(t) { requestAnimationFrame(loop); const ms = Math.min(250, t - last || 16); last = t; ema += (ms - ema) * .06; chk += ms; perf.tick(ms, s, info, dbs.x, dbs.y, post ? post.level : '', [U.gA.value, U.gN.value, U.wA.value, U.wN.value, U.tI.value, sky.bg, sky.env]); perf.begin()
  if (mode3 === 'fly') flyT += ms / 1000
  if (state === 'play') { if (chk > 2500) { chk = 0; ease() } { // 화면 한 장마다 지난 시간만큼 정확히 움직인다 (고정 간격이면 한 장에 한 번, 두 번 섞여 움직여 버벅여 보인다)
    const q = Math.min(.1, ms / 1000), n = Math.max(1, Math.round(q / DT)); for (let i = 0; i < n; i++) step(q / n, i ? 0 : q) } { const q = P.mode === 'drive' ? me : P; W.update(P.x, P.z, 3, P.x + q.vx * 9, P.z + q.vz * 9) } hud() }
  if (mode3 === 'fly' || mode3 === 'city' && W) draw(); perf.end() }
// 지구본에서 바로 들어올 때: play.html#go=도시,위도,경도,이름
const jump = decodeURIComponent(location.hash).match(/^#go=([^,]+),([-\d.]+),([-\d.]+),(.+)$/)
sceneFly(); mode3 = 'fly'; tab(pick); assets().catch(() => { bad = true }); if (jump) { const c = CITIES.find(k => k.name === jump[1]); if (c) loadCity(c).catch(() => []).then(l => { const p = l.find(q => Math.abs(q.lat - jump[2]) < 1e-4 && Math.abs(q.lng - jump[3]) < 1e-4) || { id: 'start', rank: 1, name: jump[4], lat: +jump[2], lng: +jump[3] }; go(c, p, l.length ? l : [p]) }) }
if (TEST) window.G = { get fleet() { return fleet }, get W() { return W }, get TR() { return TR }, get state() { return state }, P, me, C, K: Ky, get H() { return H }, get sea() { return sea }, get mcars() { return mcars }, get peds() { return peds }, city, flight, step, draw, hud, go, useCar, rescue, r, post, info, GPU, get sky() { return sky }, get ratio() { return ratio }, CITIES, fly: (t) => { mode3 = 'fly'; flyT = t }, flyAs: (t) => { mode3 = 'fly'; flyT = t; city = CITIES[0] }, sun }; else requestAnimationFrame(loop)
