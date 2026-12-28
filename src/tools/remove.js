// 6단계: 위치 확인으로 확정한 관광지를 앱 추천에서 뺀다 (2026-12-28 사용자 결정)
// 앱의 영구 제외 버튼과 똑같이 config/excludedAttractions.ids 에 `place_id||도시_언어` 를 넣는다.
// 그 도시 목록에서만 빠지고, 같은 place_id 가 있는 다른 도시(예: 파리의 뤽상부르 공원)와 사진은 그대로다.
import { getDoc } from './firestore'
import { shownList } from './backup'

export const REMOVE = [
  { city: '세렝게티', id: 'ChIJXbloH5sTlR4Rl-V5PAFBNDw', name: 'Serengeti Estates', why: '좌표가 남아공 하우텡주의 골프 주택단지' },
  { city: '룩셈부르크시티', id: 'ChIJe2jeNttx5kcRi_mJsGHdkQc', name: 'Jardin du Luxembourg', why: '좌표가 파리 (파리 목록에 같은 곳이 있음)' },
  { city: '스베티스테판', id: 'ChIJVVVVRWHDUBMRt3xaQN4qCW4', name: 'Cave Church of Saint Stephen', why: '좌표가 북마케도니아, 도시에서 206km' },
  { city: '트리폴리', id: 'ChIJ1X2yYaH2IRURZLRsawFOcEI', name: 'Tripoli Castle', why: '좌표가 레바논 트리폴리, 2,100km' },
  { city: '유르말라', id: 'ChIJh6nz0A2m-kYRbVjiLmCJjvs', name: 'Liepaja seaside park', why: '좌표가 리에파야, 177km' },
  { city: '하얼빈', id: 'ChIJq6raXBaAQ14RfdXnDxVFhCc', name: 'Harbin Ice & Snow World', why: '좌표가 강 건너 다오와이구, Bingxue Big World와 같은 곳' },
  { city: '라우터브룬넨', id: 'ChIJX0OtFkugj0cRhocu2FtBoRI', name: 'Staubbach Falls', why: 'Staubbachfall과 같은 폭포' },
  { city: '아테네', id: 'ChIJfTbCMhi9oRQROi2CUm6xemk', name: 'Lycabettus Hill', why: '같은 이름이 하나 더 있음 (리뷰가 많은 쪽을 남김)' },
  { city: '시기리야', id: 'ChIJMefAImSh_DoRHMwUFvB6j-k', name: 'Sigiriya Lion Rock', why: 'Sigiriya와 같은 곳' },
  { city: '아테네', id: 'ChIJY4jjQiDxoRQRa-bGrCV1kR0', name: 'Archaeological Site of Sounion', why: 'Temple of Poseidon과 같은 곳' },
  { city: '아그라', id: 'ChIJHRn4rRh4dDkRoisDbV0bLw0', name: 'Sikandra Fort', why: 'Tomb of Akbar와 같은 곳' },
]

const LANGS = ['ko', 'en', 'ja', 'zh']
const has = (cache, id) => [...(cache?.hotspots || []), ...(cache?.manualHotspots || [])].some(p => p.place_id === id)

// 지금 저장된 데이터에서 항목마다 넣을 열쇠와 상태를 구한다 (읽기만)
// state: 'todo' 앱 목록에 보임 / 'done' 이미 빠짐 / 'missing' 저장된 목록에 없음
export const planRemove = async (read = getDoc, list = REMOVE) => {
  const ex = new Set((await read('config/excludedAttractions'))?.data?.ids || [])
  const caches = {}
  for (const c of new Set(list.map(r => r.city))) for (const lg of LANGS) {
    const d = await read(`cityCache/${c}_${lg}`)
    if (d?.data) caches[`${c}_${lg}`] = d.data
  }
  return list.map(r => {
    const keys = LANGS.map(lg => `${r.city}_${lg}`).filter(ck => has(caches[ck], r.id)).map(ck => `${r.id}||${ck}`)
    const showing = keys.filter(k => { const ck = k.split('||')[1]; return shownList(caches[ck], ck, ex).some(p => p.place_id === r.id) })
    return { ...r, keys, add: showing, state: !keys.length ? 'missing' : showing.length ? 'todo' : 'done' }
  })
}

// add(key) → true/false : 앱의 addExcludedAttraction 과 같은 쓰기. 끝나면 다시 읽어 실제로 빠졌는지 확인한다
export const applyRemove = async (rows, add, read = getDoc) => {
  const failed = []
  for (const k of rows.flatMap(r => r.add)) if (!(await add(k))) failed.push(k)
  const after = await planRemove(read, rows.map(({ city, id, name, why }) => ({ city, id, name, why })))
  return { failed, after }
}

// 좌표 고치기: 저장된 좌표가 관광지 본체가 아닌 곳 (2026-12-28 사용자 결정 "좌표도 고쳐")
// to 는 오픈스트리트맵 지명 검색 결과(위키데이터 좌표와 대조). from 이 지금 저장된 값과 다르면 건드리지 않는다
export const FIX = [
  { city: '장자제', country: 'China', id: 'ChIJMeawKk0PmzYRVoqGJkusxhg', name: 'Yuanjiajie', from: [29.353463, 110.53638], to: [29.3501206, 110.435534], why: '우링위안 읍내 → 위안자제 (오픈스트리트맵 袁家界社区, 아바타 할렐루야산·천하제일교와 600m 안)' },
  { city: '스타방에르', country: 'Norway', id: 'ChIJAXLM2to0OkYRn_3qFx41MBw', name: 'Flor og Fjære', from: [58.9716791, 5.7418647], to: [59.0516066, 5.8213181], why: '배 타는 스타방에르 항구 → 쇠르히들레 섬의 정원 (오픈스트리트맵 Flor & fjære, 위키데이터와 일치)' },
  { city: '하이데라바드', country: 'India', id: 'ChIJlVOHr4oJyzsRG2cIAmyERMM', name: 'Ramoji Film City', from: [17.3111861, 78.6824167], to: [17.2521371, 78.6798167], why: '북쪽 6.6km 진입 도로 → 필름시티 본체 (오픈스트리트맵, 위키데이터와 일치)' },
]
const near = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6
const locOf = (p) => { const l = p?.geometry?.location; return l ? [l.lat, l.lng] : null }
const spots = (cache, id) => [...(cache?.hotspots || []), ...(cache?.manualHotspots || [])].filter(p => p.place_id === id)
const attrPath = (f) => `countries/${f.country}/cities/${f.city}/attractions/${f.id}`

// state: 'todo' 고칠 것 / 'done' 이미 고침 / 'changed' 확인한 뒤 누가 바꿈(건드리지 않음) / 'missing' 목록에 없음
export const planFix = async (read = getDoc, list = FIX) => {
  const out = []
  for (const f of list) {
    const locs = []
    for (const lg of LANGS) { const d = await read(`cityCache/${f.city}_${lg}`); if (d?.data) spots(d.data, f.id).forEach(p => locs.push(locOf(p))) }
    const a = (await read(attrPath(f)))?.data
    if (a && typeof a.lat === 'number') locs.push([a.lat, a.lng])
    const state = !locs.length ? 'missing' : locs.every(l => l && near(l, f.to)) ? 'done' : locs.every(l => l && (near(l, f.from) || near(l, f.to))) ? 'todo' : 'changed'
    out.push({ ...f, state })
  }
  return out
}

// geometry.location 을 옮기고, 같은 크기의 viewport 도 새 자리로 옮긴다
const moveGeom = (g, [lat, lng]) => {
  const o = g.location, v = g.viewport
  const nv = v ? { northeast: { lat: v.northeast.lat - o.lat + lat, lng: v.northeast.lng - o.lng + lng }, southwest: { lat: v.southwest.lat - o.lat + lat, lng: v.southwest.lng - o.lng + lng } } : undefined
  return { ...g, location: { lat, lng }, ...(nv ? { viewport: nv } : {}) }
}

// io.get(path) → 문서 데이터 / io.update(path, fields) : 로그인한 Firebase 로 읽고 쓴다. 끝나면 다시 읽어 확인
export const applyFix = async (rows, io, read = getDoc) => {
  const failed = []
  for (const f of rows) {
    try {
      for (const lg of LANGS) {
        const path = `cityCache/${f.city}_${lg}`, d = await io.get(path)
        if (!d) continue
        const fields = {}
        for (const k of ['hotspots', 'manualHotspots']) {
          if (!Array.isArray(d[k]) || !d[k].some(p => p.place_id === f.id && p.geometry?.location)) continue
          fields[k] = d[k].map(p => p.place_id === f.id && p.geometry?.location ? { ...p, geometry: moveGeom(p.geometry, f.to) } : p)
        }
        if (Object.keys(fields).length) await io.update(path, fields)
      }
      const a = await io.get(attrPath(f))
      if (a && typeof a.lat === 'number') await io.update(attrPath(f), { lat: f.to[0], lng: f.to[1] })
    } catch (e) { failed.push(`${f.name}: ${e.message || e}`) }
  }
  const after = await planFix(read, rows.map(({ state, ...f }) => f))
  return { failed, after }
}
