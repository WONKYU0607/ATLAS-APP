// 5단계: 위치 확인 (읽기만) — 저장된 좌표가 그 관광지의 실제 위치가 맞는지 다른 자료와 한 곳씩 대조한다
// ① 2단계(이름 찾기)에서 이름과 좌표가 둘 다 맞는 위키데이터 항목을 찾은 곳 → 확인됨
// ② 나머지: 오픈스트리트맵 지명 검색(Nominatim)으로 저장된 좌표 근처에 같은 이름이 있는지 → 있으면 확인됨
// ③ 근처에 없으면 나라 전체에서 같은 이름을 찾아 다른 곳에 있으면 '다른 곳에 있음', 아무 데도 없으면 '못 찾음'
// ④ ③에 걸린 곳은 저장된 좌표의 주소를 받아 둔다 (사람이 웹 검색으로 다시 확인할 때 쓴다)
// Nominatim 사용 규칙: 1초에 1건, 한 줄로만, 결과는 저장해 두고 다시 묻지 않는다
import { get } from './net'
import { similar, variants, tokens, isWide } from './names'
import { COUNTRY_ISO } from '../data/countryInfo'
import { km } from './check'
import V2 from './names-v2-en.json'

export const NOMI = 'https://nominatim.openstreetmap.org'
export const OK = 0.85                       // 이름이 이 이상 같으면 같은 곳
let gap = 1100                               // 요청 사이 간격(ms)
export const setGap = (ms) => { gap = ms }   // 시험용
// 탭이 가려지면 크롬이 페이지의 setTimeout 을 1분에 한 번으로 늦춘다 → 1초 간격 기다리기는 작은 워커에서 잰다
let wk = null, seq = 0
const waits = new Map()
const sleep = (ms) => {
  try {
    if (!wk) {
      wk = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' })))
      wk.onmessage = (e) => { waits.get(e.data)?.(); waits.delete(e.data) }
    }
    return new Promise(r => { const id = ++seq; waits.set(id, r); wk.postMessage([id, ms]) })
  } catch { return new Promise(r => setTimeout(r, ms)) }
}
const plain = (s) => (s || '').replace(/\s*\([^)]*\)\s*$/, '').trim()
const stripTag = (s) => (s || '').replace(/\s*\([^)]*\)\s*$/, '')

// 좌표에서 상자(남, 북, 서, 동)까지 거리 — 상자 안이면 0 (넓은 공원·호수도 맞게 잰다)
export const toBox = (p, b) => {
  const [s, n, w, e] = b.map(Number)
  return km(p, { lat: Math.min(Math.max(p.lat, s), n), lng: Math.min(Math.max(p.lng, w), e) })
}
export const nearKm = (wide) => (wide ? 10 : 2)

// 관광지마다 비교할 영어 이름: 웹으로 확인한 영어 이름(구글 이름+좌표로 찾음) > 위키 영어 제목 > 구글 이름
// 웹 확인 목록을 이름+좌표로 찾으므로 2단계를 다른 기기에서 다시 돌려 결과가 조금 달라도 그대로 맞는다
export const v2Key = (a) => `${a.name}|${(+a.lat).toFixed(5)},${(+a.lng).toFixed(5)}`
export const englishOf = (cities, names) => {
  const out = {}
  for (const c of cities) for (const a of c.list) {
    if (a.id in out || a.lat == null) continue
    const x = names[a.id]
    out[a.id] = V2[v2Key(a)] || (x?.qid && x.level === 'sure' && (plain(x.enwiki) || x.en)) || ''
  }
  return { en: out }
}

// 확인할 관광지 목록 (같은 장소가 두 도시에 있으면 한 번만, 도시는 모두 적는다)
export const jobsOf = (cities, en) => {
  const by = new Map()
  for (const c of cities) for (const a of c.list) {
    if (a.lat == null || a.lng == null) continue
    if (by.has(a.id)) { by.get(a.id).cities.push(stripTag(c.city)); continue }
    const own = variants(a.name), e = (en[a.id] || '').trim()
    const primary = e || own[0] || a.name
    const alt = own.find(n => tokens(n).join('') !== tokens(primary).join('')) || ''
    by.set(a.id, { id: a.id, a, lat: +a.lat, lng: +a.lng, cities: [stripTag(c.city)], country: c.country || '', iso: (COUNTRY_ISO[c.country] || '').toLowerCase(),
      wide: isWide(a), primary, alt, names: [...new Set([primary, ...own, e].filter(Boolean))], cityWords: new Set([...tokens(c.en), ...tokens(c.city)]) })
  }
  return [...by.values()]
}

// 위키데이터로 이미 확인된 곳 (이름 찾기에서 이름·좌표가 둘 다 맞아 '확실'로 고른 항목)
export const wikiOk = (x) => !!(x?.qid && x.level === 'sure' && typeof x.km === 'number')

// Nominatim 결과 하나를 우리 관광지와 비교 → { sc, d, n }
export const judgeHit = (j, r) => {
  const theirs = [r.name, ...Object.values(r.namedetails || {}), (r.display_name || '').split(',')[0]]
    .filter(Boolean).flatMap(s => String(s).split(';')).map(s => s.trim()).filter(Boolean)
  let sc = 0, n = ''
  for (const o of j.names) for (const t of theirs) { const s = similar(o, t, j.cityWords); if (s > sc) { sc = s; n = t } }
  const d = r.boundingbox ? toBox(j, r.boundingbox) : km(j, { lat: +r.lat, lng: +r.lon })
  return { sc: +sc.toFixed(2), d: +d.toFixed(2), n: r.display_name ? r.display_name.split(',').slice(0, 3).join(',').trim() : n, at: `${(+r.lat).toFixed(5)},${(+r.lon).toFixed(5)}` }
}

// 요청 사이 간격 지키기
let last = 0
const nomi = async (path) => {
  const wait = last + gap - Date.now()
  if (wait > 0) await sleep(wait)
  last = Date.now()
  try { return await get(`${NOMI}${path}`, { tries: 3 }) }
  catch (e) { if (e.status === 403) throw Object.assign(new Error('오픈스트리트맵 검색이 막혔습니다(403). 멈추고 알려 주세요.'), { fatal: true }); throw e }
}
const box = (j) => {
  const dy = j.wide ? 0.25 : 0.04, dx = dy / Math.max(0.2, Math.cos(j.lat * Math.PI / 180))
  return `${(j.lng - dx).toFixed(5)},${(j.lat + dy).toFixed(5)},${(j.lng + dx).toFixed(5)},${(j.lat - dy).toFixed(5)}`
}
const search = (q, j, bounded) => nomi(`/search?format=jsonv2&namedetails=1&accept-language=en&limit=10${j.iso ? `&countrycodes=${j.iso}` : ''}${bounded ? `&viewbox=${box(j)}&bounded=1` : ''}&q=${encodeURIComponent(q)}`)
const reverse = (j) => nomi(`/reverse?format=jsonv2&zoom=14&accept-language=en&lat=${j.lat}&lon=${j.lng}`)

// 결과 목록에서 가장 나은 것: 이름이 같은 것 중 가까운 것, 없으면 이름이 가장 비슷한 것
export const pick = (j, list) => {
  const hits = (list || []).map(r => judgeHit(j, r))
  const strong = hits.filter(h => h.sc >= OK).sort((a, b) => a.d - b.d)
  const weak = hits.filter(h => h.sc < OK).sort((a, b) => b.sc - a.sc || a.d - b.d)
  return { near: strong.find(h => h.d <= nearKm(j.wide)) || null, far: strong[0] || null, weak: weak[0] || null, any: hits.length > 0 }
}

// 한 곳 확인. 결과: { s: 'osm' | 'far' | 'none', ... , rev }
export const locateOne = async (j) => {
  let weak = null
  const keepWeak = (w) => { if (w && w.sc >= 0.5 && (!weak || w.sc > weak.sc)) weak = w }
  for (const q of [j.primary, j.alt].filter(Boolean)) {                     // ② 근처
    const p = pick(j, await search(q, j, true))
    if (p.near) return { s: 'osm', n: p.near.n, d: p.near.d, sc: p.near.sc }
    keepWeak(p.weak)
  }
  let found = null                                                          // ③ 나라 전체
  for (const q of [j.primary, j.alt].filter(Boolean)) {
    const p = pick(j, await search(q, j, false))
    if (p.near) return { s: 'osm', n: p.near.n, d: p.near.d, sc: p.near.sc }
    if (p.far && (!found || p.far.sc > found.sc)) found = p.far
    keepWeak(p.weak)
    if (p.any) break                                                        // 결과가 있었으면 다른 이름으로 또 묻지 않는다
  }
  const r = await reverse(j)                                                // ④ 저장된 좌표의 주소
  const rev = (r?.display_name || '').replace(/,\s*\d[\d\s-]{2,}(?=,|$)/g, '')
  return found ? { s: 'far', f: found, w: weak, rev } : { s: 'none', w: weak, rev }
}

// 영어 이름이 없는 외국 관광지(구글 이름이 한국어): 위치 확인 전에 웹으로 실제 영어 표기를 찾아 넣을 목록
// 한국 관광지는 한국 지도 자료가 한국어라 그대로 찾는다. 위키데이터로 확인된 곳은 이미 위치가 확인돼 빠진다
const hangul = (s) => /[가-힣]/.test(s || '')
export const needEnglish = (cities, names) => {
  const out = [], seen = new Set()
  for (const c of cities) for (const a of c.list) {
    if (seen.has(a.id) || a.lat == null) continue
    seen.add(a.id)
    if (!hangul(a.name) || c.country === 'South Korea' || wikiOk(names[a.id]) || V2[v2Key(a)]) continue
    out.push({ name: a.name, city: c.en || stripTag(c.city), country: c.country, at: `${(+a.lat).toFixed(5)},${(+a.lng).toFixed(5)}` })
  }
  return out
}

export const FINAL = new Set(['wiki', 'osm', 'far', 'none'])
export const runLocate = async ({ cities, names, done, onItem, onStep, stop }) => {
  const { en } = englishOf(cities, names), jobs = jobsOf(cities, en)
  for (const j of jobs) if (!done[j.id] && wikiOk(names[j.id])) done[j.id] = { s: 'wiki', d: names[j.id].km }
  const todo = jobs.filter(j => !FINAL.has(done[j.id]?.s))
  last = Date.now()                                                         // 새로 고친 뒤 이어서 해도 직전 요청과 1초 넘게 띄운다
  let k = 0, fails = 0
  for (const j of todo) {
    if (stop()) break
    onStep?.(`오픈스트리트맵에서 확인 중 ${(++k).toLocaleString()} / ${todo.length.toLocaleString()} · ${j.cities[0]} · ${j.a.name}`)
    try { done[j.id] = await locateOne(j); fails = 0 }
    catch (e) {
      if (e.fatal) throw e
      onItem(j.a, { city: j.cities[0] }, null, e)
      // 연결이 막혔을 때 계속 두드리지 않는다: 세 곳 연속 실패하면 멈춤 (끝난 곳은 저장돼 있어 나중에 이어서 하면 된다)
      if (++fails >= 3) throw new Error(`오픈스트리트맵 연결이 세 곳 연속 실패했습니다(${e.message}). 한참 뒤에 이어서 하세요.`)
      continue
    }
    onItem(j.a, { city: j.cities[0] }, done[j.id])
  }
}

// 결과 세기 + 사람이 다시 볼 목록
export const locReport = (cities, names, done) => {
  const { en } = englishOf(cities, names), jobs = jobsOf(cities, en)
  const r = { total: jobs.length, wiki: 0, osm: 0, far: 0, none: 0, left: 0 }, rows = []
  for (const j of jobs) {
    const x = done[j.id] || (wikiOk(names[j.id]) ? { s: 'wiki' } : null)
    if (!x || !FINAL.has(x.s)) { r.left++; continue }
    r[x.s]++
    if (x.s === 'far' || x.s === 'none') rows.push({ s: x.s, cities: j.cities.join(' / '), country: j.country, name: j.a.name, en: j.primary !== j.a.name ? j.primary : '',
      at: `${j.lat.toFixed(5)},${j.lng.toFixed(5)}`, rev: x.rev || '', far: x.f ? `${x.f.n} (${x.f.at}, ${x.f.d}km, 이름 ${x.f.sc})` : '',
      weak: x.w ? `${x.w.n} (${x.w.d}km, 이름 ${x.w.sc})` : '', id: j.id, d: x.f?.d || 0 })
  }
  rows.sort((a, b) => (a.s === b.s ? b.d - a.d : a.s === 'far' ? -1 : 1))
  return { ...r, rows }
}
