// 2단계: 한국에서 실제로 부르는 이름 찾기
// 번역하지 않는다. 좌표와 이름이 둘 다 맞는 위키데이터 항목을 찾아 그 항목의 한국어 위키백과 제목(없으면 한국어 표기)을 쓴다
import { get, pool } from './net'
import { scriptOf } from './backup'

const API = 'https://www.wikidata.org/w/api.php?format=json&origin=*'
// 이름 비교용 현지어 (나라 → 위키 언어)
export const LOCAL = {
  Greece:'el',Italy:'it',Spain:'es',France:'fr',Germany:'de',Austria:'de',Switzerland:'de',Portugal:'pt',Brazil:'pt',Netherlands:'nl',Belgium:'nl',Poland:'pl',Czechia:'cs',
  Hungary:'hu',Romania:'ro',Bulgaria:'bg',Croatia:'hr',Serbia:'sr',Slovakia:'sk',Slovenia:'sl',Sweden:'sv',Norway:'no',Denmark:'da',Finland:'fi',Iceland:'is',Estonia:'et',Latvia:'lv',Lithuania:'lt',
  Russia:'ru',Ukraine:'uk',Turkey:'tr',Israel:'he',Iran:'fa',Egypt:'ar',Morocco:'ar',Tunisia:'ar',Jordan:'ar','Saudi Arabia':'ar','United Arab Emirates':'ar',Japan:'ja',China:'zh',Taiwan:'zh',
  Vietnam:'vi',Thailand:'th',Indonesia:'id',Malaysia:'ms',Mexico:'es',Argentina:'es',Chile:'es',Peru:'es',Colombia:'es',Cuba:'es',Bolivia:'es',Ecuador:'es',Uruguay:'es',Paraguay:'es',Venezuela:'es',
  Guatemala:'es','Costa Rica':'es',Panama:'es','Dominican Republic':'es',Georgia:'ka',Armenia:'hy',Azerbaijan:'az',Kazakhstan:'kk',Uzbekistan:'uz',Mongolia:'mn',Albania:'sq',Luxembourg:'fr',Monaco:'fr',
}

// ── 이름 비교 ──
const STOP = new Set('of the de di del della delle dei la le il los las el and e a o du des da dos do van der den das die am im in at on y l d s st saint san santa sankt sv'.split(' '))
// 건물 종류를 뜻하는 흔한 말: 이것만 같아서는 같은 곳으로 보지 않는다
const GENERIC = new Set(('church temple cathedral basilica chapel monastery abbey convent mosque masjid synagogue shrine museum museo musee museu gallery castle palace palacio palazzo palais fort fortress tower bridge gate square plaza piazza place park parque garden gardens beach playa market mercado '
  + 'street avenue road house hall statue monument memorial fountain ruins site archaeological orthodox catholic national city town old new great grand central centre center view viewpoint observation deck building lake river mount mountain hill island bay cave waterfall falls zoo aquarium theatre theater opera library university station port harbor harbour historic historical art arts history natural nature royal world heritage complex area village district quarter zone botanical memorial gate wat pagoda stupa iglesia catedral igreja eglise kirche dom schloss burg').split(' '))
// 나라마다 다른 같은 뜻의 말 맞추기
const SAME = Object.fromEntries(Object.entries({
  museum: 'museo musee museu muzeum muzeul muzej', church: 'iglesia igreja eglise kirche chiesa crkva kerk', cathedral: 'catedral cathedrale dom duomo cattedrale katedrala', basilica: 'basilique basilika',
  palace: 'palacio palazzo palais palace pałac palast', castle: 'castillo castello chateau castelo schloss burg zamek hrad kastell', square: 'plaza piazza place platz praca piata trg namesti plein', park: 'parc parque parco',
  beach: 'playa praia plage spiaggia strand', market: 'mercado mercato marche markt pazari', tower: 'torre turm tour', bridge: 'puente ponte pont brucke most', garden: 'gardens jardin jardins giardino jardim garten',
  theater: 'theatre teatro', harbor: 'harbour', center: 'centre centro', mount: 'mt monte', mosque: 'masjid camii mezquita', fort: 'fortress fortaleza forte fuerte', monastery: 'monasterio mosteiro manastir', lake: 'lago lac', falls: 'waterfall waterfalls cascada', street: 'calle rue strasse', national: 'nacional nazionale nationale narodni', zone: 'zona', site: 'sitio sito', archaeological: 'arqueologica arqueologico archeologico archeologica archaologisch archeologique', temple: 'templo tempio tempel', university: 'universidad universita universite universitat', statue: 'estatua statua', botanical: 'botanic botanico botanica botanischer botanique', old: 'viejo vieja vecchio vieux alt altstadt',
}).flatMap(([k, v]) => v.split(' ').map(x => [x, k])))
export const tokens = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/æ/g, 'ae').replace(/œ/g, 'oe')
  .replace(/\([^)]*\)/g, ' ').replace(/[’'`´]s\b/g, '').split(/[^\p{L}\p{N}]+/u).filter(t => t && !STOP.has(t)).map(t => SAME[t] || t)
const near1 = (a, b) => {            // 한 글자 차이
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0, j = 0, d = 0
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++ } else { if (++d > 1) return false; if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++ } } }
  return d + (a.length - i) + (b.length - j) <= 1
}
const same = (a, b) => (a === b ? 1 : (Math.min(a.length, b.length) >= 5 && (a.startsWith(b) || b.startsWith(a))) ? 0.9 : (Math.min(a.length, b.length) >= 6 && near1(a, b)) ? 0.9 : 0)
// x: 우리 이름, y: 위키 이름, cityWords: 도시 이름 낱말(도시 이름만 같은 것은 같은 곳이 아니다)
export const similar = (x, y, cityWords = new Set()) => {
  const A = tokens(x), B = tokens(y)
  if (!A.length || !B.length) return 0
  if (A.join('') === B.join('')) return 1
  const common = (t) => GENERIC.has(t) || cityWords.has(t), weight = (t) => (common(t) ? 0.35 : 1)
  const usedB = new Set(), usedA = new Set(); let hit = 0, special = false
  A.forEach((a, ai) => {
    let best = 0, bi = -1
    B.forEach((b, i) => { if (!usedB.has(i)) { const s = same(a, b); if (s > best) { best = s; bi = i } } })
    if (best) { usedB.add(bi); usedA.add(ai); hit += best * Math.max(weight(a), weight(B[bi])); if (!common(a)) special = true }
  })
  // 고유한 낱말이 하나도 안 겹치면(Art Museum ↔ History Museum) 남남
  if (!special && [...A, ...B].some(t => !common(t))) return 0
  const restA = A.filter((_, i) => !usedA.has(i)), restB = B.filter((_, i) => !usedB.has(i))
  const sum = (L) => L.reduce((s, t) => s + weight(t), 0)
  const base = Math.min(1, hit / Math.max(sum(A), sum(B)))
  // 우리 쪽에만 종류 말이 더 붙은 것(Louvre Museum ↔ Louvre)은 같은 곳
  if (special && !restB.length && restA.every(t => GENERIC.has(t))) return Math.max(base, 0.9)
  // 양쪽에 서로 다른 종류 말이 남으면(Charles Bridge ↔ Charles Square) 다른 곳
  if (restA.some(t => GENERIC.has(t)) && restB.some(t => GENERIC.has(t))) return base * 0.6
  return base
}
// 구글 이름에 붙은 꼬리표 떼기: "Tokyo Tower | 東京タワー", "Alcázar - Royal Palace"
export const variants = (name) => [...new Set([name, ...name.split(/\s*[|/·•]\s*|\s+[-–—]\s+/), name.replace(/\([^)]*\)/g, ' '), ...(name.match(/\(([^)]+)\)/) || []).slice(1)].map(s => s.trim()).filter(s => s.length > 2))]

const hangul = (s) => /[가-힣]/.test(s || '')
export const koNameOf = (ent) => {
  const wiki = (ent?.sitelinks?.kowiki?.title || '').replace(/\s*\([^)]*\)\s*$/, '')
  const label = ent?.labels?.ko?.value || ''
  const pick = hangul(wiki) ? wiki : hangul(label) ? label : ''
  const other = [label, ...(ent?.aliases?.ko || []).map(a => a.value)].filter(x => hangul(x) && x !== pick)
  return { ko: pick, from: pick ? (pick === wiki ? '한국어 위키백과' : '위키데이터') : '', other: [...new Set(other)].slice(0, 4) }
}
const distKm = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)) }

// 넓은 곳(산·호수·국립공원·해변)은 좌표가 멀리 찍힌다
const isWide = (a) => /\b(park|lake|mount|mountain|river|island|beach|bay|canyon|valley|desert|glacier|national|forest|reserve|falls|volcano|peninsula|road|trail|wall)\b/i.test(a.name) || (a.types || []).some(t => ['natural_feature', 'park', 'campground'].includes(t))

// 점수 + 거리 → 확실 / 확인 필요 / 탈락
export const judge = (score, km, wide) => {
  if (score >= 0.97 && km <= (wide ? 30 : 3)) return 'sure'
  if (score >= 0.85 && km <= (wide ? 10 : 1)) return 'sure'
  if (score >= 0.6 && km <= (wide ? 5 : 0.5)) return 'check'
  return ''
}
const entities = async (ids, langs, lg) => {
  const out = {}
  for (let i = 0; i < ids.length; i += 50) {
    const d = await get(`${API}&action=wbgetentities&ids=${ids.slice(i, i + 50).join('|')}&props=labels|aliases|sitelinks&languages=${langs}&sitefilter=kowiki|enwiki|commonswiki${lg ? `|${lg}wiki` : ''}`)
    Object.assign(out, d.entities || {})
  }
  return out
}
const bestOf = (a, names, ents, pos, cityWords, lg) => {
  const wide = isWide(a); let best = null
  for (const [id, e] of Object.entries(ents)) {
    if (!pos[id] || e.missing !== undefined) continue
    const labels = [...Object.values(e.labels || {}).map(l => l.value), ...Object.values(e.aliases || {}).flat().map(l => l.value), e.sitelinks?.enwiki?.title].filter(Boolean)
    let score = 0
    for (const n of names) for (const l of labels) score = Math.max(score, similar(n, l, cityWords))
    const km = distKm(a, pos[id]), level = judge(score, km, wide)
    if (!level) continue
    const ko = koNameOf(e)
    // 순위: 확실 > 점수 > 한국어 이름 있음 > 가까움
    const order = (level === 'sure' ? 10 : 0) + score * 2 + (ko.ko ? 0.3 : 0) - Math.min(km, 1) * 0.2
    if (!best || order > best.order) best = { order, level, score: +score.toFixed(2), km: +km.toFixed(3), qid: id, en: e.labels?.en?.value || '', lat: pos[id].lat, lng: pos[id].lng, enwiki: e.sitelinks?.enwiki?.title || '', kowiki: e.sitelinks?.kowiki?.title || '', localwiki: (lg && e.sitelinks?.[`${lg}wiki`]?.title) || '', commons: e.sitelinks?.commonswiki?.title || '', ...ko }
  }
  if (best) delete best.order
  return best
}

// a: { name, lat, lng, types }, city: { country, en, city }
const findItem = async (a, city) => {
  const lg = LOCAL[city.country] || '', ko = hangul(a.name)
  const langs = [...new Set(['en', 'ko', lg].filter(Boolean))].join('|'), names = variants(a.name), cityWords = new Set([...tokens(city.en), ...tokens(city.city)])
  let found = null
  // ① 좌표 근처 항목 중에서
  if (a.lat != null) {
    const d = await get(`${API}&action=query&list=geosearch&gscoord=${a.lat}|${a.lng}&gsradius=1000&gslimit=50`)
    const pos = Object.fromEntries((d.query?.geosearch || []).map(g => [g.title, { lat: g.lat, lng: g.lon }]))
    if (Object.keys(pos).length) found = bestOf(a, names, await entities(Object.keys(pos), langs, lg), pos, cityWords, lg)
    if (found?.level === 'sure') return found          // 같은 곳을 확실히 찾았으면 이름 검색은 건너뜀(속도)
  }
  // ② 이름으로 검색 → 좌표로 확인 (넓은 곳, 좌표가 어긋난 곳)
  const ids = new Set()
  for (const n of names.slice(0, 2)) {
    const s = await get(`${API}&action=wbsearchentities&search=${encodeURIComponent(n)}&language=${ko ? 'ko' : 'en'}&type=item&limit=7`)
    ;(s.search || []).forEach(x => ids.add(x.id))
  }
  if (ids.size && a.lat != null) {
    const c = await get(`${API}&action=query&prop=coordinates&colimit=max&titles=${[...ids].join('|')}`), pos = {}
    for (const p of Object.values(c.query?.pages || {})) if (p.coordinates?.[0]) pos[p.title] = { lat: p.coordinates[0].lat, lng: p.coordinates[0].lon }
    if (Object.keys(pos).length) {
      const b = bestOf(a, names, await entities(Object.keys(pos), langs, lg), pos, cityWords, lg)
      const rank = (x) => (x ? (x.level === 'sure' ? 2 : 0) + (x.ko ? 1 : 0) + x.score / 10 : -1)
      if (rank(b) > rank(found)) found = b
    }
  }
  return found
}
export const findName = async (a, city) => {
  const item = await findItem(a, city)
  if (!hangul(a.name)) return item || { level: '', ko: '', qid: '' }
  // 이미 한글인 이름: 그대로 쓰되, 긴 공식 이름 속에 흔히 부르는 이름이 들어 있으면 그쪽을 쓴다 (대한불교조계종 … 불국사 → 불국사)
  const own = a.name.trim(), squeeze = (s) => s.replace(/\s+/g, '')
  const wiki = item?.level === 'sure' ? item.ko : '', shorter = wiki && wiki !== own && squeeze(own).includes(squeeze(wiki)) && squeeze(wiki).length >= 3 && own.length - wiki.length >= 5
  return { ...(item?.level === 'sure' ? item : { qid: '' }), level: 'sure', ko: shorter ? wiki : own, from: shorter ? item.from : '원래 한글', other: [...new Set([own, wiki, ...(item?.other || [])])].filter(x => x && x !== (shorter ? wiki : own)).slice(0, 4) }
}

export const runNames = async ({ cities, done, onItem, stop }) => {
  const jobs = [], seen = new Set()
  for (const c of cities) for (const a of c.list) if (!seen.has(a.id) && !done[a.id]) { seen.add(a.id); jobs.push([a, c]) }
  await pool(jobs, 6, async ([a, c]) => {
    try { done[a.id] = await findName(a, c) } catch (e) { done[a.id] = undefined; onItem(a, c, null, e); return }
    onItem(a, c, done[a.id])
  }, stop)
}

export const nameReport = (cities, done) => {
  const r = { total: 0, sure: 0, check: 0, itemOnly: 0, none: 0 }, seen = new Set()
  for (const c of cities) for (const a of c.list) {
    if (seen.has(a.id)) continue
    seen.add(a.id); r.total++
    const x = done[a.id]
    if (!x) continue
    if (x.ko) r[x.level === 'sure' ? 'sure' : 'check']++; else if (x.qid) r.itemOnly++; else r.none++
  }
  return r
}
export { scriptOf }
