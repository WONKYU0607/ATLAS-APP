// 4단계: 데이터 오류 검사 (읽기만 한다) — 좌표가 도시·나라와 안 맞는 곳, 중복, 관광지가 아닌 분류
import { COUNTRY_CITIES } from '../data/countryCities'

// 앱(App.jsx)이 쓰는 것과 같은 110m 나라 경계. 이름(NAME)이 COUNTRY_CITIES의 나라 키와 같다
export const NE_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson'

export const km = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)) }

// 링 안에 점이 있나 (경도 x, 위도 y)
const inRing = (ring, x, y) => {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c
  }
  return c
}
const inPoly = (rings, x, y) => inRing(rings[0], x, y) && !rings.slice(1).some(h => inRing(h, x, y))
export const inGeom = (g, lat, lng) => g?.type === 'Polygon' ? inPoly(g.coordinates, lng, lat) : g?.type === 'MultiPolygon' ? g.coordinates.some(p => inPoly(p, lng, lat)) : false
export const prepCountries = (geo) => (geo.features || []).map(f => {
  const pts = (f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.coordinates || []).flat(2)
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  return { name: f.properties?.NAME || '', geom: f.geometry, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
})
export const countryAt = (feats, lat, lng) => feats.find(f => lng >= f.box[0] && lng <= f.box[2] && lat >= f.box[1] && lat <= f.box[3] && inGeom(f.geom, lat, lng))?.name || ''

// 맨 앞 분류가 이것이면 관광지가 아닐 수 있다 (사람이 다시 본다)
export const NON = new Set(['lodging', 'store', 'shopping_mall', 'department_store', 'clothing_store', 'jewelry_store', 'shoe_store', 'electronics_store', 'furniture_store', 'home_goods_store', 'book_store', 'supermarket', 'grocery_or_supermarket', 'convenience_store', 'liquor_store', 'travel_agency', 'real_estate_agency', 'restaurant', 'cafe', 'bar', 'night_club', 'bakery', 'meal_takeaway', 'car_rental', 'car_dealer', 'car_repair', 'gas_station', 'parking', 'school', 'primary_school', 'secondary_school', 'university', 'hospital', 'doctor', 'dentist', 'pharmacy', 'gym', 'spa', 'beauty_salon', 'hair_care', 'bank', 'atm', 'finance', 'insurance_agency', 'lawyer', 'accounting', 'local_government_office', 'post_office', 'police', 'fire_station', 'embassy', 'airport', 'bus_station', 'transit_station', 'subway_station', 'light_rail_station', 'taxi_stand', 'moving_company', 'storage', 'general_contractor', 'electrician', 'plumber', 'veterinary_care', 'laundry', 'funeral_home'])

const norm = (s) => (s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0 }
const r1 = (x) => Math.round(x * 10) / 10

// 도시 중심에서 먼 곳: 80km 넘거나, 25km 넘고 그 도시 관광지 거리 가운데값의 4배 넘으면
export const FAR = { abs: 80, rel: 25, times: 4 }

export const checkData = (cities, feats) => {
  const out = [], real = cities.filter(c => !c.nameOnly && c.list.length)
  const neNames = new Set(feats.map(f => f.name))
  const keysOf = (city) => new Set(Object.entries(COUNTRY_CITIES).filter(([, l]) => l.some(x => x.name === city)).map(([k]) => k))
  const where = new Map()                                                 // 같은 장소가 여러 도시에
  let checked = 0, noBorder = new Set()
  for (const c of real) {
    const pts = c.list.filter(a => a.lat != null && a.lng != null)
    const ds = pts.map(a => km(c, a)), med = median(ds), keys = keysOf(c.city)
    const hasBorder = [...keys].some(k => neNames.has(k))
    if (!hasBorder) noBorder.add(c.country)
    pts.forEach((a, i) => {
      checked++
      const base = { city: c.city, country: c.country, name: a.name, at: `${a.lat.toFixed(5)},${a.lng.toFixed(5)}`, id: a.id }
      const d = ds[i]
      if (d > FAR.abs || (d > FAR.rel && d > FAR.times * med)) out.push({ kind: '먼 곳', ...base, detail: `도시에서 ${r1(d)}km (이 도시 가운데값 ${r1(med)}km)`, d })
      if (hasBorder) {
        const got = countryAt(feats, a.lat, a.lng)
        if (got && !keys.has(got)) out.push({ kind: '다른 나라', ...base, detail: `좌표가 ${got} 안 (도시에서 ${r1(d)}km)`, d })
      }
      const t0 = (a.types || [])[0]
      if (t0 && NON.has(t0)) out.push({ kind: '분류', ...base, detail: (a.types || []).filter(t => t !== 'point_of_interest' && t !== 'establishment').join(', '), d })
      if (!where.has(a.id)) where.set(a.id, [])
      where.get(a.id).push(c.city)
    })
    // 같은 도시 안에서 좌표가 거의 같은 두 곳 / 이름이 같은 두 곳
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j]
      if (a.id === b.id) continue
      const g = km(a, b), same = norm(a.name) && norm(a.name) === norm(b.name)
      if (g < 0.03 || same) out.push({ kind: same ? '같은 이름' : '겹친 좌표', city: c.city, country: c.country, name: `${a.name} / ${b.name}`, at: `${a.lat.toFixed(5)},${a.lng.toFixed(5)}`, id: `${a.id} / ${b.id}`, detail: `두 곳 사이 ${Math.round(g * 1000)}m`, d: 0 })
    }
  }
  for (const [id, cs] of where) if (cs.length > 1) {
    const c = real.find(x => x.city === cs[0]), a = c.list.find(x => x.id === id)
    out.push({ kind: '두 도시에', city: cs.join(' / '), country: c.country, name: a.name, at: `${a.lat.toFixed(5)},${a.lng.toFixed(5)}`, id, detail: `${cs.length}개 도시 목록에 같은 장소`, d: 0 })
  }
  const order = ['다른 나라', '먼 곳', '두 도시에', '같은 이름', '겹친 좌표', '분류']
  out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.d - a.d)
  const count = Object.fromEntries(order.map(k => [k, out.filter(x => x.kind === k).length]))
  return { rows: out, count, checked, noBorder: [...noBorder] }
}
