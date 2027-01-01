// 7번: 이 브라우저에 남은 음식 글을 서버(추출 데이터)의 빈 음식 칸에 채움
// 앱은 도시를 열 때 음식 글을 뒤에서 미리 만들어 그 브라우저 기기 저장소(foodCulture3_{도시}_ko)에만 두고,
// '추출'은 음식 탭을 열어 화면에 뜬 글만 가져갔다 → 음식 탭을 안 열고 추출한 도시는 서버 음식 칸이 빈 채로 올라감.
import { COUNTRY_CITIES } from '../data/countryCities'

export const validFood = (f) => !!f && Array.isArray(f.dishes) && f.dishes.length > 0 && f.dishes.every(d => d && d.name && d.desc)
const path = (country, city) => `countries/${country}/cities/${city}`

// 이 브라우저에 있는 한국어 음식 글 (앱 도시 목록 기준, 같은 도시가 나라 별칭으로 두 번 들어 있으면 둘 다 후보)
export function localFoods(storage = localStorage) {
  const out = []
  for (const [country, cities] of Object.entries(COUNTRY_CITIES)) for (const c of cities) {
    let f = null
    try { f = JSON.parse(storage.getItem(`foodCulture3_${c.name}_ko`) || 'null') } catch {}
    if (validFood(f)) out.push({ country, city: c.name, food: f })
  }
  return out
}

// 지금 서버 상태로 나눔: todo = 서버 음식 칸이 비어 있음, has = 이미 있음(건드리지 않음). 서버 문서가 없는 나라 별칭은 뺌
export async function planFood(get, storage = localStorage) {
  const rows = []
  for (const x of localFoods(storage)) {
    const d = await get(path(x.country, x.city))
    if (!d) continue
    rows.push({ ...x, state: validFood(d.food) ? 'has' : 'todo' })
  }
  return rows
}

// 올리기 직전에 한 번 더 읽어 아직 비어 있을 때만 food 칸만 씀. 쓴 뒤 다시 읽어 결과를 돌려줌
export async function applyFood(rows, io) {
  const after = [], failed = []
  for (const r of rows) {
    try {
      const d = await io.get(path(r.country, r.city))
      if (!d) { after.push({ ...r, state: 'missing' }); continue }
      if (validFood(d.food)) { after.push({ ...r, state: 'has' }); continue }
      await io.update(path(r.country, r.city), { food: r.food })
      const d2 = await io.get(path(r.country, r.city))
      after.push({ ...r, state: validFood(d2?.food) ? 'done' : 'todo' })
    } catch (e) { failed.push(`${r.city}: ${e.message || e}`); after.push(r) }
  }
  return { after, failed }
}
