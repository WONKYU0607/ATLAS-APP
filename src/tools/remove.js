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
  // 2026-12-31 사용자 결정: 옮겨 간 박물관, 숙소·행사장, 투어 업체 사무실·집결지
  { city: '울란바토르', id: 'ChIJH366ol6Sll0RrkqvEL0h2LI', name: 'National Museum of Natural Sciences, Mongolia', why: '옛 건물 자리 (2019년 철거, 박물관은 옛 레닌박물관 건물로 옮김)' },
  { city: "세렝게티", id: "ChIJ9QG69svGMhgRUu9fabzeY8E", name: "Kubu Kubu Tented Lodge", why: "숙소 (좌표도 5km 틀림)" },
  { city: "세렝게티", id: "ChIJX-F1IDarMhgR1z68gpiLhuU", name: "Singita Serengeti House", why: "숙소 (개인 빌라)" },
  { city: "테카포", id: "ChIJ64-1fcx1K20RTycELPvnqus", name: "Lake Tekapo Scenic", why: "숙소" },
  { city: "하트갈", id: "ChIJuyStqo66DV0RxmlXLZOAAro", name: "Huvsgul sant resort", why: "숙소" },
  { city: "하트갈", id: "ChIJkWvdGQDvEl0RARs7jOQrjOc", name: "Bayan Sant Khairkhan tourist camp", why: "숙소 (게르 캠프)" },
  { city: "판티엣", id: "ChIJrfcHxRuDdjERQk5M3Ju2CMU", name: "TTC Palace", why: "행사장·호텔" },
  { city: "케언즈", id: "ChIJARaXS41meGkRCphVrsG8J_c", name: "Ocean Free & Ocean Freedom - Cairns Premier Great Barrier Reef & Island Tours", why: "투어 업체 사무실·집결지" },
  { city: "케언즈", id: "ChIJ_eY4v41meGkRhvvwj0LYwV0", name: "Sunlover Reef Cruises", why: "투어 업체 사무실·집결지" },
  { city: "케언즈", id: "ChIJ1fFCR9xneGkRbo97EM2U0_M", name: "Cairns Waterfalls", why: "투어 업체 사무실·집결지" },
  { city: "골드코스트", id: "ChIJVZvF5XIFkWsRnSVMIH49cmQ", name: "Aquaduck Gold Coast", why: "투어 업체 사무실·집결지" },
  { city: "샤름엘셰이크", id: "ChIJS_17lw04UxQR3POvuDb88AQ", name: "El Sherif Safari", why: "투어 업체 사무실·집결지" },
  { city: "시기리야", id: "ChIJTw8MZ-in_DoRkwnf1FMaO6I", name: "Adventure Jeep Safari Sigiriya", why: "투어 업체 사무실·집결지" },
  { city: "세렝게티", id: "ChIJg_NMtLDdMhgRKE7L-xrRS3w", name: "Miracle Experience Seronera Basecamp", why: "투어 업체 사무실·집결지" },
  { city: "퀸스타운", id: "ChIJ8SCRH1Qe1akRvjNoLMIRnmo", name: "Skytrek Tandem Hang Gliding & Paragliding", why: "투어 업체 사무실·집결지" },
  { city: "퀸스타운", id: "ChIJfYNVwoMd1akRI7Y-oK1QW6c", name: "Ziptrek Ecotours", why: "투어 업체 사무실·집결지" },
  { city: "테카포", id: "ChIJoXFuysN1K20RCLoTcvWYkfE", name: "Silver River Stargazing", why: "투어 업체 사무실·집결지" },
  { city: "테카포", id: "ChIJwwwany6fK20RtPNlNVw5ew0", name: "Tekapo Chinese Stargazing", why: "투어 업체 사무실·집결지" },
  { city: "테카포", id: "ChIJ-a6MwWB1K20RWFOkXt8UZ4g", name: "Tekapo Stargazing", why: "투어 업체 사무실·집결지" },
  { city: "하트갈", id: "ChIJzeK9C3u6DV0RU3kqY1rak54", name: "KHUVSGUL WATERWAY", why: "투어 업체 사무실·집결지" },
  { city: "티라나", id: "ChIJLzf-jKsxUBMRoyC5eXNc8Xo", name: "Albanian Night", why: "투어 업체 사무실·집결지" },
  { city: "빅토리아폴스", id: "ChIJrXVFQkXlTxkRFPb8T0KBr3c", name: "Zambezi River Cruise", why: "투어 업체 사무실·집결지" },
  { city: "빅토리아폴스", id: "ChIJR4WOQ0XlTxkRBGk0JFYCh-M", name: "Safari Victoria Falls", why: "투어 업체 사무실·집결지" },
  { city: "빅토리아폴스", id: "ChIJQy5NREXlTxkRoVY7HUyLgys", name: "Bungee Jump Victoria Falls", why: "투어 업체 사무실·집결지" },
  { city: "라포르투나", id: "ChIJR-fHUlkMoI8RcxuWF7ONdBI", name: "Rainforest Chocolate Tour", why: "투어 업체 사무실·집결지" },
  { city: "카파도키아", id: "ChIJu28TZHlnKhURu02RVFXJs3I", name: "Tatildokya", why: "투어 업체 사무실·집결지" },
  { city: "디낭", id: "ChIJq8vX-uG_wUcReSPdLebsc90", name: "Croisières sur la Meuse (DINANT EVASION)", why: "투어 업체 사무실·집결지" },
  { city: "마르세유", id: "ChIJ31iVW7_AyRIRyBfgXoyS76I", name: "Les Petits Trains de Marseille", why: "투어 업체 사무실·집결지" },
  { city: "콜마르", id: "ChIJV0xOrudlkUcRjuMEI5xjrqA", name: "PETIT TRAIN TOURISTIQUE de COLMAR (VERT) - TRAIN'S", why: "투어 업체 사무실·집결지" },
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
  // 2026-12-31 사용자 결정 "고쳐"
  { city: '리장', country: 'China', id: 'ChIJI4JIASzSIDcRQtv7wSnj79c', name: 'Yangtze River Bay Lookout', from: [26.902949, 100.041254], to: [26.8685525, 99.9676709], why: '스구진에서 13km 떨어진 곳 → 353번 국도 옆 장강제일만 비석 관람대 (오픈스트리트맵)' },
  { city: '마타마타', country: 'New Zealand', id: 'ChIJd0roN2KrbW0RpiH1qNZ8_yQ', name: 'Hobbiton Movie Set Tours', from: [-37.8720905, 175.6829096], to: [-37.8575, 175.67972], why: '투어 출발 매표소 → 1.65km 떨어진 촬영지 (위키백과)' },
  { city: '두샨베', country: 'Tajikistan', id: 'ChIJdfnaQmrRtTgRDqdwOuB3fmM', name: 'Victory Monument', from: [38.5626455, 68.78539769999999], to: [38.58583, 68.81591], why: '2024년에 옮겨 간 옛 자리(아이니 거리) → 승리공원' },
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
