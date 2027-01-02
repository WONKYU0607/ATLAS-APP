// ATLAS 에 쌓아 둔 관광지 목록·이름·사진을 그대로 읽는다 (읽기 전용)
import koUrl from '../data/placeNames/ko.json?url'
const BASE = 'https://firestore.googleapis.com/v1/projects/atlas-travel-7a977/databases/(default)/documents/'
const dec = (v) => { if (!v) return null; if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return +v.integerValue; if ('doubleValue' in v) return v.doubleValue; if ('booleanValue' in v) return v.booleanValue; if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec); if ('mapValue' in v) { const o = {}; for (const k in v.mapValue.fields || {}) o[k] = dec(v.mapValue.fields[k]); return o } return null }
const get = async (path, mask = []) => { const r = await fetch(BASE + path.split('/').map(encodeURIComponent).join('/') + (mask.length ? '?' + mask.map(m => 'mask.fieldPaths=' + m).join('&') : '')); if (r.status === 404) return {}; if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(), o = {}; for (const k in j.fields || {}) o[k] = dec(j.fields[k]); return o }
export const CITIES = [
  { name: '서울', country: 'South Korea', lat: 37.57, lng: 126.98, style: 'kr', bus: '잠실', pin: /롯데월드타워|lotte world tower|서울스카이|seoul sky/i, start: { name: '롯데월드타워', lat: 37.5126, lng: 127.1026 } },
  { name: '로스앤젤레스', country: 'United States of America', lat: 34.05, lng: -118.24, style: 'us', pin: /hollywood walk|명예의 거리/i, start: { name: '할리우드 명예의 거리', lat: 34.1016, lng: -118.3350 } },
]
let names = null, excl = null
const memo = {}
export const loadCity = (c) => memo[c.name] ||= (async () => {
  const key = c.name + '_ko'
  const [d, n, x] = await Promise.all([get('cityCache/' + key, ['hotspots', 'manualHotspots']), names || fetch(koUrl).then(r => r.json()).catch(() => ({})), excl || get('config/excludedAttractions', ['ids']).catch(() => ({}))]); names = n; excl = x
  const ids = new Set(excl.ids || []), seen = new Set(), all = [...(d.hotspots || []), ...(d.manualHotspots || [])]
  const list = all.filter(p => p && p.place_id && !seen.has(p.place_id) && seen.add(p.place_id) && !ids.has(p.place_id) && !ids.has(p.place_id + '||' + key)).sort((a, b) => (b.user_ratings_total || 0) - (a.user_ratings_total || 0))
    .map((p, i) => ({ id: p.place_id, rank: i + 1, name: names[p.place_id] || p.name, lat: p.geometry?.location?.lat, lng: p.geometry?.location?.lng, n: p.user_ratings_total || 0 })).filter(p => isFinite(p.lat) && isFinite(p.lng))
  if (!list.length) throw new Error('empty')
  return list
})().catch(e => { delete memo[c.name]; throw e })
const ph = {}
export const photo = (c, id) => ph[id] ||= get(`countries/${c.country}/cities/${c.name}/attractions/${id}`, ['photos']).then(d => d.photos?.[0]?.url || '').catch(() => '')
