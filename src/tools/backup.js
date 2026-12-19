// 1단계: 전체 백업 + 검사 (읽기만 한다)
import { COUNTRY_CITIES } from '../data/countryCities'
import { CITY_I18N } from '../data/translations'
import { getDoc, listAll, reads } from './firestore'
import { pool } from './net'

// 이름만 남기기로 한 36개국 수도 (2026-12-19 결정) — 비어 있어도 정상
export const NAME_ONLY = new Set(['아스마라','하르툼','은자메나','니아메','바마코','누악쇼트','평양','프라이아','반줄','비사우','코나크리','프리타운','몬로비아','아비장','와가두구','로메','코토누','말라보','야운데','상투메','방기','주바','지부티시','모가디슈','리브르빌','브라자빌','킨샤사','키갈리','기테가','루안다','루사카','릴롱궤','음바바네','마세루','모로니','빅토리아(세이셸)'])

// 앱 화면(App.jsx fetchHotspotsFor + 제외 필터)과 똑같이 목록을 만든다: 자동 수집분 + 수동 추가분 − 제외, 순서 그대로
export const shownList = (cache, cacheKey, excluded) => {
  const base = cache?.hotspots || []
  const ids = new Set(base.map(p => p.place_id))
  const add = (cache?.manualHotspots || []).filter(m => m.place_id && !ids.has(m.place_id))
  const all = add.length ? [...base, ...add].sort((a, b) => (b.user_ratings_total || 0) - (a.user_ratings_total || 0)) : base
  return all.filter(p => !excluded.has(p.place_id) && !excluded.has(`${p.place_id}||${cacheKey}`))
}

// 이름이 어떤 글자로 되어 있나
export const scriptOf = (s) => {
  if (/[가-힣]/.test(s)) return '한글'
  if (/[぀-ヿ]/.test(s)) return '일본어'
  if (/[㐀-鿿]/.test(s)) return '한자'
  if (/[Ѐ-ӿ]/.test(s)) return '키릴'
  if (/[؀-ۿ]/.test(s)) return '아랍'
  if (/[฀-๿]/.test(s)) return '태국'
  if (/[Ͱ-Ͽ]/.test(s)) return '그리스'
  return /[a-z]/i.test(s) ? '영문' : '기타'
}

// only: 시험용 도시 이름 목록(없으면 전체)
export const runBackup = async ({ only, onStep, stop }) => {
  reads.n = 0
  const raw = { madeAt: new Date().toISOString(), config: {}, cityCache: {}, countries: {}, journals: [], sharedCourses: [] }
  onStep('설정(제외·완료 목록) 읽는 중')
  for (const id of ['excludedAttractions', 'completedCities']) raw.config[id] = (await getDoc(`config/${id}`))?.data || null
  const excluded = new Set(raw.config.excludedAttractions?.ids || [])

  if (only) {
    for (const c of only) for (const lg of ['ko', 'en', 'ja', 'zh']) { const d = await getDoc(`cityCache/${c}_${lg}`); if (d?.data) raw.cityCache[d.id] = d.data }
  } else {
    for (const d of await listAll('cityCache', { pageSize: 20, onPage: n => onStep(`도시 목록 읽는 중 ${n}`) })) raw.cityCache[d.id] = d.data
  }

  // 나라·도시: 지금 앱 목록 + (되면) 예전에 지운 도시까지
  const pairs = new Map()
  for (const [country, cs] of Object.entries(COUNTRY_CITIES)) for (const c of cs) if (!only || only.includes(c.name)) pairs.set(`${country}/${c.name}`, [country, c.name])
  if (!only) {
    onStep('예전에 지운 도시가 있는지 확인 중')
    try {
      const cs = await listAll('countries', { missing: true })
      await pool(cs, 6, async (c) => { for (const d of await listAll(`countries/${c.id}/cities`, { missing: true })) pairs.set(`${c.id}/${d.id}`, [c.id, d.id]) }, stop)
    } catch (e) { raw.oldCitiesSkipped = String(e.message || e) }
  }
  let n = 0
  await pool([...pairs.values()], 6, async ([country, city]) => {
    const path = `countries/${country}/cities/${city}`
    const [doc, attrs] = await Promise.all([getDoc(path), listAll(`${path}/attractions`)])
    if (doc?.data || attrs.length) raw.countries[`${country}/${city}`] = { doc: doc?.data || null, attractions: Object.fromEntries(attrs.map(a => [a.id, a.data])) }
    onStep(`관광지·사진 기록 읽는 중 ${++n}/${pairs.size}`)
  }, stop)
  if (stop()) return null
  if (!only) {
    onStep('여행기·공유 코스 읽는 중')
    for (const c of ['journals', 'sharedCourses']) { try { raw[c] = await listAll(c) } catch (e) { raw[`${c}Error`] = String(e.message || e) } }
  }
  raw.reads = reads.n
  return { raw, clean: makeClean(raw, excluded, only) }
}

// 원본 → 정리본: 앞으로 쓸 것만 (구글 평점·리뷰 수·주소는 넣지 않고 순서만 남긴다)
export const makeClean = (raw, excluded, only) => {
  const cities = [], seen = new Set()
  for (const [country, cs] of Object.entries(COUNTRY_CITIES)) for (const c of cs) {
    if (seen.has(c.name) || (only && !only.includes(c.name))) continue
    seen.add(c.name)
    const aliases = Object.entries(COUNTRY_CITIES).filter(([, l]) => l.some(x => x.name === c.name)).map(([k]) => k)
    const lang = ['ko', 'en', 'ja', 'zh'].find(l => raw.cityCache[`${c.name}_${l}`]?.hotspots?.length)
    const key = `${c.name}_${lang || 'ko'}`
    const recs = {}; let doc = null
    for (const a of aliases) { const r = raw.countries[`${a}/${c.name}`]; if (r) { doc ||= r.doc; for (const [id, v] of Object.entries(r.attractions)) recs[id] = { ...recs[id], ...v, photos: [...(recs[id]?.photos || []), ...(v?.photos || [])] } } }
    const shown = shownList(raw.cityCache[key], key, excluded)
    const list = shown.map((p, i) => ({
      id: p.place_id, rank: i + 1, name: p.name, lat: p.geometry?.location?.lat ?? null, lng: p.geometry?.location?.lng ?? null,
      types: p.types || [], photos: (recs[p.place_id]?.photos || []).map(x => (typeof x === 'string' ? { url: x } : x)),
    }))
    const ids = new Set(list.map(x => x.id))
    cities.push({
      country, city: c.name, en: CITY_I18N[c.name]?.[0] || '', lat: c.lat, lng: c.lng, nameOnly: NAME_ONLY.has(c.name), lang: lang || null,
      desc: doc?.desc || raw.cityCache[`${c.name}_ko`]?.desc || '', food: doc?.food || raw.cityCache[`${c.name}_ko`]?.food || null, list,
      notInList: Object.entries(recs).filter(([id]) => !ids.has(id)).map(([id, v]) => ({ id, name: v?.name || '', photos: (v?.photos || []).length })),
      notArchived: list.filter(x => !recs[x.id]).length,
    })
  }
  return cities
}

export const report = (cities) => {
  const real = cities.filter(c => !c.nameOnly), all = real.flatMap(c => c.list.map(a => ({ ...a, city: c.city, country: c.country })))
  const photos = all.flatMap(a => a.photos), scripts = {}
  for (const a of all) { const s = scriptOf(a.name || ''); scripts[s] = (scripts[s] || 0) + 1 }
  return {
    cities: real.length, nameOnly: cities.length - real.length,
    empty: real.filter(c => !c.list.length).map(c => `${c.city} (${c.country})`),
    nameOnlyFilled: cities.filter(c => c.nameOnly && c.list.length).map(c => c.city),
    attractions: all.length, unique: new Set(all.map(a => a.id)).size,
    noPhoto: all.filter(a => !a.photos.length).map(a => `${a.city} · ${a.name}`),
    photos: photos.length, licensed: photos.filter(p => p.license).length, unlicensed: photos.filter(p => !p.license).length,
    noCoord: all.filter(a => a.lat == null).length,
    noDesc: real.filter(c => !c.desc).map(c => c.city), noFood: real.filter(c => !c.food).map(c => c.city),
    leftover: real.reduce((s, c) => s + c.notInList.length, 0), leftoverPhotos: real.reduce((s, c) => s + c.notInList.reduce((x, y) => x + y.photos, 0), 0),
    otherLang: real.filter(c => c.lang && c.lang !== 'ko').map(c => `${c.city} (${c.lang})`), scripts,
  }
}
