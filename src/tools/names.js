// 2단계: 한국에서 실제로 부르는 이름 찾기
// 번역하지 않는다. 좌표와 이름이 둘 다 맞는 위키데이터 항목을 찾아 그 항목의 한국어 위키백과 제목(없으면 한국어 표기)을 쓴다
import { get, pool } from './net'
import { scriptOf } from './backup'
import { COUNTRY_ISO } from '../data/countryInfo'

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
const STOP = new Set('of the de di del della delle dei la le il los las el and e a o du des da dos do van der den das die am im in at on y l d s st saint san santa sankt sv sant santo sao sainte ste sveti svaty swiety'.split(' '))
// 건물 종류를 뜻하는 흔한 말: 이것만 같아서는 같은 곳으로 보지 않는다
const GENERIC = new Set(('church temple cathedral basilica chapel monastery abbey convent mosque masjid synagogue shrine museum museo musee museu gallery castle palace palacio palazzo palais fort fortress tower bridge gate square plaza piazza place park parque garden gardens beach playa market mercado '
  + 'street avenue road house hall statue monument memorial fountain ruins site archaeological orthodox catholic national city town old new great grand central centre center view viewpoint observation deck building lake river mount mountain hill island bay cave waterfall falls zoo aquarium theatre theater opera library university station port harbor harbour historic historical art arts history natural nature royal world heritage complex area village district quarter zone botanical memorial gate wat pagoda stupa iglesia catedral igreja eglise kirche dom schloss burg').split(' '))
// 나라마다 다른 같은 뜻의 말 맞추기
const SAME = Object.fromEntries(Object.entries({
  museum: 'museo musee museu muzeum muzeul muzej', church: 'iglesia igreja eglise kirche chiesa crkva kerk', cathedral: 'catedral cathedrale dom duomo cattedrale katedrala', basilica: 'basilique basilika',
  palace: 'palacio palazzo palais palace pałac palast', castle: 'castillo castello chateau castelo schloss burg zamek hrad kastell', square: 'plaza piazza place platz praca piata trg namesti plein', park: 'parc parque parco',
  beach: 'playa praia plage spiaggia strand', market: 'mercado mercato marche markt pazari', tower: 'torre turm tour', bridge: 'puente ponte pont brucke most', garden: 'gardens jardin jardins giardino jardim garten',
  theater: 'theatre teatro', harbor: 'harbour', center: 'centre centro', mount: 'mt monte', mosque: 'masjid camii mezquita', fort: 'fortress fortaleza forte fuerte', monastery: 'monasterio mosteiro manastir', lake: 'lago lac', falls: 'waterfall waterfalls cascada', street: 'calle rue strasse', national: 'nacional nazionale nationale narodni', zone: 'zona', site: 'sitio sito', archaeological: 'arqueologica arqueologico archeologico archeologica archaologisch archeologique', temple: 'templo tempio tempel', university: 'universidad universita universite universitat', statue: 'estatua statua', station: 'estacao estacion stazione gare bahnhof', botanical: 'botanic botanico botanica botanischer botanique', old: 'viejo vieja vecchio vieux alt altstadt',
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

// ── 종류 검사: 구글 이름에 성·공원 같은 종류 말이 있으면, 맞춘 항목도 그 종류여야 한다 ──
// (Castello di Riomaggiore ↔ 마을 리오마조레, Nanakita Park ↔ 나나키타촌 같은 것을 거른다)
// 한 글자 한국어 말은 낱말 끝에 올 때만 인정 (경복궁의 '궁', 고토쿠인의 '인')
const KINDS = [
  ['park garden botanical giardini jardines arboretum', '공원 정원 가든 파크 숲 식물원 수목원 원 엔'],
  ['square', '광장 플라자 스퀘어 피아차 플라츠 플라사 프라사'],
  ['falls cascata cachoeira wasserfall chute', '폭포 다키 폭'],
  ['museum gallery galleria galeria pinacoteca', '박물관 미술관 뮤지엄 기념관 갤러리 전시관 자료관 과학관 뮤제 관'],
  ['temple pagoda monastery abbey convent wat stupa', '사원 사찰 수도원 수녀원 데라 스투파 왓_ 사 절 암 원 지 인 쓰 궁 탑'],
  ['shrine jinja', '신사 신궁 대사 다이샤 진자 사당 궁 구 묘'],
  ['castle fort citadel citadelle alcazar alcazaba rocca kale', '요새 성채 보루 성곽 성터 성벽 카스텔 샤토 부르크 알카사르 성 조'],
  ['palace', '궁전 왕궁 저택 팔라초 팔라시오 팔레 궁 성 관 저'],
  ['church cathedral basilica chapel mosque synagogue sanctuary santuario cappella capilla kaple', '성당 교회 대성전 모스크 회당 예배당 사원 성전 두오모 경당 바실리카 자미 성지 수도원 돔'],
  ['bridge', '다리 브리지 대교 바시 하시 교'],
  ['tower', '타워 망루 전망대 탑 루'],
  ['zoo aquarium oceanarium', '동물원 수족관 아쿠아리움'],
  ['beach', '해변 해수욕장 비치 해안 사장'],
  ['lake', '호수 연못 호반 호 못'],
  ['mount mountain hill volcano', '언덕 고개 화산 야마 다케 산맥 산 봉 령 잔'],
  ['cave caves grotto grotta cueva', '동굴 석굴 굴'],
  ['market bazaar souk bazar', '시장 마켓 바자르 수크 바자 장'],
  ['island isla isola ilha', '아일랜드 섬 도'],
  ['station', '역'],
  ['theater opera', '극장 오페라 공연장'],
  ['library', '도서관'],
].map(([t, k]) => [new Set(t.split(' ')), k.split(' ')])
const koHas = (s, words) => {
  const parts = (s || '').split(/[\s()·,「」]+/).filter(Boolean)
  return words.some(w => w.endsWith('_') ? s.includes(w.slice(0, -1) + ' ') : w.length >= 2 ? s.includes(w) : parts.some(p => p.endsWith(w)))
}
export const kindsOf = (name) => { const T = tokens(name); return KINDS.filter(([t]) => T.some(x => t.has(x))) }
// 종류가 안 맞으면 true. labels: 외국어 이름들, kos: 한국어 이름들
export const kindMiss = (name, labels, kos) => {
  const ks = kindsOf(name)
  if (!ks.length) return false
  const L = new Set(labels.flatMap(tokens)), K = kos.filter(hangul)
  return !ks.some(([t, k]) => [...L].some(x => t.has(x)) || K.some(s => koHas(s, k)))
}

// 나라 한국어 이름 (위키 제목 괄호 처리용)
let regionKo = null
const countryKo = (en) => { try { regionKo ||= new Intl.DisplayNames(['ko'], { type: 'region' }); return COUNTRY_ISO[en] ? regionKo.of(COUNTRY_ISO[en]) : '' } catch { return '' } }
const stripTag = (s) => (s || '').replace(/\s*\([^)]*\)\s*$/, '')
// place: { cityKo, countryKo } — "국립박물관 (덴마크)"처럼 괄호가 도시·나라이고 이름이 짧으면 "덴마크 국립박물관"
export const koNameOf = (ent, place) => {
  const raw = ent?.sitelinks?.kowiki?.title || '', m = raw.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  let wiki = m ? m[1] : raw
  if (m && place) { const p = m[2].trim(); if ([place.cityKo, place.countryKo].some(x => x && p === x) && wiki.replace(/\s+/g, '').length <= 6 && !wiki.includes(p)) wiki = `${p} ${wiki}` }
  const label = ent?.labels?.ko?.value || ''
  const pick = hangul(wiki) ? wiki : hangul(label) ? label : ''
  const other = [label, ...(ent?.aliases?.ko || []).map(a => a.value)].filter(x => hangul(x) && x !== pick)
  return { ko: pick, from: pick ? (pick === wiki ? '한국어 위키백과' : '위키데이터') : '', other: [...new Set(other)].slice(0, 4) }
}
const distKm = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)) }

// 넓은 곳(산·호수·국립공원·해변)은 좌표가 멀리 찍힌다
export const isWide = (a) => /\b(park|lake|mount|mountain|river|island|beach|bay|canyon|valley|desert|glacier|national|forest|reserve|falls|volcano|peninsula|road|trail|wall)\b/i.test(a.name) || (a.types || []).some(t => ['natural_feature', 'park', 'campground'].includes(t))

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
const bestOf = (a, names, ents, pos, cityWords, lg, place) => {
  const wide = isWide(a); let best = null
  for (const [id, e] of Object.entries(ents)) {
    if (!pos[id] || e.missing !== undefined) continue
    const labels = [...Object.values(e.labels || {}).map(l => l.value), ...Object.values(e.aliases || {}).flat().map(l => l.value), e.sitelinks?.enwiki?.title].filter(Boolean)
    let score = 0
    for (const n of names) for (const l of labels) score = Math.max(score, similar(n, l, cityWords))
    const kos = [e.labels?.ko?.value, e.sitelinks?.kowiki?.title, ...(e.aliases?.ko || []).map(x => x.value)].filter(Boolean)
    if (!hangul(a.name) && kindMiss(a.name, labels, kos)) score *= 0.8      // 종류가 다르면 확실로 보지 않는다
    const km = distKm(a, pos[id]), level = judge(score, km, wide)
    if (!level) continue
    const ko = koNameOf(e, place)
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
  const place = { cityKo: stripTag(city.city), countryKo: countryKo(city.country) }
  let found = null
  // ① 좌표 근처 항목 중에서
  if (a.lat != null) {
    const d = await get(`${API}&action=query&list=geosearch&gscoord=${a.lat}|${a.lng}&gsradius=1000&gslimit=50`)
    const pos = Object.fromEntries((d.query?.geosearch || []).map(g => [g.title, { lat: g.lat, lng: g.lon }]))
    if (Object.keys(pos).length) found = bestOf(a, names, await entities(Object.keys(pos), langs, lg), pos, cityWords, lg, place)
    if (found?.level === 'sure' && found.ko) return found          // 한국어 이름까지 확실히 찾았을 때만 이름 검색을 건너뜀(속도)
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
      const b = bestOf(a, names, await entities(Object.keys(pos), langs, lg), pos, cityWords, lg, place)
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
    try { done[a.id] = { ...(await findName(a, c)), v: 2 } } catch (e) { done[a.id] = undefined; onItem(a, c, null, e); return }
    onItem(a, c, done[a.id])
  }, stop)
}

// 보완 전(1차) 결과 중 다시 찾을 것: 한국어 이름이 없거나, 확인 필요이거나, 종류가 안 맞거나, 위키 제목에 괄호가 있던 것
export const needRedo = (a, x) => !!x && x.v !== 2 && (!x.ko || x.level !== 'sure' || /\(/.test(x.kowiki || '')
  || (!hangul(a.name) && kindMiss(a.name, [x.en, x.enwiki, x.localwiki].filter(Boolean), [x.ko, x.kowiki, ...(x.other || [])].filter(Boolean))))
export const redoList = (cities, done) => {
  const ids = [], seen = new Set()
  for (const c of cities) for (const a of c.list) if (!seen.has(a.id)) { seen.add(a.id); if (needRedo(a, done[a.id])) ids.push(a.id) }
  return ids
}
// 3단계: 한국어 이름이 없는 곳 → 실제 영어 이름(위키 영어 제목, 없으면 구글 이름)을 기준으로 번역할 목록
// 순서는 도시 순서·목록 순서 그대로, sig로 목록이 바뀌지 않았는지 확인한다
const plain = (s) => (s || '').replace(/\s*\([^)]*\)\s*$/, '').trim()
export const translateList = (cities, done) => {
  const rows = [], seen = new Set()
  for (const c of cities) for (const a of c.list) {
    if (seen.has(a.id)) continue
    seen.add(a.id)
    const x = done[a.id]
    if (!x || (x.ko && x.level === 'sure')) continue
    const sure = x.level === 'sure', eng = (sure && (plain(x.enwiki) || x.en)) || a.name, local = sure ? plain(x.localwiki) : ''
    rows.push({ id: a.id, eng, local: local && local !== eng ? local : '', cand: !sure && x.ko ? x.ko : '', city: stripTag(c.city) })
  }
  let h = 2166136261
  for (const r of rows) for (const ch of r.id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 }
  return { rows, sig: `${rows.length}-${h.toString(16)}` }
}
// 4단계: 번역 목록 중 영어 이름을 위키에서 못 얻고 구글 이름을 기준으로 삼은 곳 → 웹에서 실제 영어 표기를 확인할 목록
// i는 번역 목록 번호 그대로(같은 sig), 검색이 헷갈리지 않게 영어 도시·나라 이름과 좌표를 같이 준다
export const engCheckList = (cities, done) => {
  const { rows, sig } = translateList(cities, done), at = new Map()
  for (const c of cities) for (const a of c.list) if (!at.has(a.id)) at.set(a.id, [a, c])
  const out = []
  rows.forEach((r, i) => {
    const x = done[r.id]
    if (x.level === 'sure' && (plain(x.enwiki) || x.en)) return
    const [a, c] = at.get(r.id)
    out.push({ i: i + 1, name: a.name, city: c.en || stripTag(c.city), country: c.country || '', at: a.lat != null ? `${(+a.lat).toFixed(5)},${(+a.lng).toFixed(5)}` : '', cand: r.cand })
  })
  return { rows: out, sig }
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
