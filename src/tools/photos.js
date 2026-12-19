// 3단계: 출처가 안 적힌 사진 중 위키미디어에서 온 것을 찾아 진짜 작가·라이선스를 붙일 수 있게 한다
// 그림을 직접 대조해서 같은 사진일 때만 인정한다. 못 찾은 사진은 아무 표시도 하지 않는다(다른 곳 사진일 수 있으므로)
import { get, pool } from './net'
import { LOCAL } from './names'

const API = { commons: 'https://commons.wikimedia.org/w/api.php?format=json&origin=*', wiki: (l) => `https://${l}.wikipedia.org/w/api.php?format=json&origin=*` }
const INFO = '&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=250&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|Credit'
const strip = (h) => (h || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

const toCands = (d) => Object.values(d?.query?.pages || {}).map(p => {
  const i = p.imageinfo?.[0], m = i?.extmetadata || {}
  if (!i?.thumburl || !/\.(jpe?g|png|webp|tiff?)$/i.test(p.title || '')) return null
  return { title: p.title.replace(/^[^:]+:/, ''), thumb: i.thumburl, w: i.width, h: i.height, license: m.LicenseShortName?.value || '', licenseUrl: m.LicenseUrl?.value || '', author: strip(m.Artist?.value).slice(0, 120), page: i.descriptionurl || '' }
}).filter(Boolean)

// 찾아볼 곳: 확률 높은 순서. 앞에서 찾으면 뒤는 안 본다
export const tiers = (a, city, match) => {
  const q = (u) => get(u).then(toCands), list = []
  if (match?.enwiki) list.push(() => q(`${API.wiki('en')}&action=query&generator=images&gimlimit=50&redirects=1&titles=${encodeURIComponent(match.enwiki)}${INFO}`))
  if (/^Category:/.test(match?.commons || '')) list.push(() => q(`${API.commons}&action=query&generator=categorymembers&gcmtype=file&gcmlimit=200&gcmtitle=${encodeURIComponent(match.commons)}${INFO}`))
  const text = (s) => q(`${API.commons}&action=query&generator=search&gsrnamespace=6&gsrlimit=50&gsrsearch=${encodeURIComponent(s)}${INFO}`)
  list.push(() => text(city.en ? `${a.name} ${city.en}` : a.name), () => text(a.name))
  if (a.lat != null) list.push(() => q(`${API.commons}&action=query&generator=geosearch&ggsnamespace=6&ggsradius=300&ggslimit=100&ggscoord=${a.lat}|${a.lng}${INFO}`))
  const lg = LOCAL[city.country]
  if (lg) list.push(async () => {
    const s = await get(`${API.wiki(lg)}&action=query&list=search&srlimit=1&srsearch=${encodeURIComponent(a.name)}`), t = s.query?.search?.[0]?.title
    return t ? q(`${API.wiki(lg)}&action=query&generator=images&gimlimit=50&redirects=1&titles=${encodeURIComponent(t)}${INFO}`) : []
  })
  return list
}

// ── 사진 지문: 32×32 회색 밝기값 ──
const N = 32, M = 256
export const print = async (blob) => {
  const full = await createImageBitmap(blob), w = full.width, h = full.height
  const cv = (cw, ch) => { const c = Object.assign(document.createElement('canvas'), { width: cw, height: ch }), x = c.getContext('2d', { willReadFrequently: cw === M }); x.imageSmoothingQuality = 'high'; return [c, x] }
  // 큰 사진은 반씩 줄여 256×256 으로 맞춘 뒤, 8×8 칸 평균으로 32×32 를 만든다 (크기가 달라도 같은 사진이면 거의 같은 값)
  let src = full, sw = w, sh = h
  while (sw > M * 2 || sh > M * 2) {
    const nw = Math.max(M, Math.round(sw / 2)), nh = Math.max(M, Math.round(sh / 2)), [c, x] = cv(nw, nh)
    x.drawImage(src, 0, 0, sw, sh, 0, 0, nw, nh); src = c; sw = nw; sh = nh
  }
  const [, x] = cv(M, M)
  x.drawImage(src, 0, 0, sw, sh, 0, 0, M, M)
  const d = x.getImageData(0, 0, M, M).data, g = new Float32Array(N * N), k = M / N
  for (let y = 0; y < M; y++) for (let i = 0; i < M; i++) { const o = (y * M + i) * 4; g[((y / k) | 0) * N + ((i / k) | 0)] += (d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114) / (k * k) }
  full.close?.()
  return { w, h, g }
}
// 두 지문이 얼마나 같은가: 전체 밝기 무늬와 이웃 칸 차이(윤곽) 둘 다 본다. 1 = 똑같음
const corr = (a, b) => {
  const n = a.length; let ma = 0, mb = 0
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i] }
  ma /= n; mb /= n
  let ab = 0, aa = 0, bb = 0
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0
}
const edges = (g) => { const o = []; for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const i = y * N + x; o.push(g[i + 1] - g[i], g[i + N] - g[i]) } return o }
export const sameness = (p, q) => Math.min(corr(p.g, q.g), corr(edges(p.g), edges(q.g)) + 0.05)
export const SAME_PHOTO = 0.96
// 가로세로 비율이 다르면 내려받지도 않는다 (요청 수를 크게 줄인다)
export const ratioOk = (p, c) => Math.abs(Math.log((p.w / p.h) / (c.w / c.h))) < 0.025

let direct = true
const blobOf = async (url) => {
  if (direct || !/firebasestorage/.test(url)) { try { return await get(url, { as: 'blob', tries: 1 }) } catch (e) { if (e.status === 404) throw e; if (/firebasestorage/.test(url)) direct = false } }
  return get(`/api/img?u=${encodeURIComponent(url)}`, { as: 'blob' })
}

export const findSource = async (photo, a, city, match) => {
  const mine = await print(await blobOf(photo.url)), seen = new Set(); let best = null
  for (const tier of tiers(a, city, match)) {
    const cands = (await tier()).filter(c => !seen.has(c.title) && seen.add(c.title) && ratioOk(mine, c))
    await pool(cands, 4, async (c) => {
      if (best?.score >= 0.985) return
      let s; try { s = sameness(mine, await print(await blobOf(c.thumb))) } catch { return }
      if (!best || s > best.score) best = { ...c, score: +s.toFixed(3) }
    })
    if (best?.score >= SAME_PHOTO) break
  }
  const ok = best?.score >= SAME_PHOTO && best.license
  return ok ? { found: true, source: 'wikimedia', title: best.title, license: best.license, licenseUrl: best.licenseUrl, author: best.author, sourceUrl: best.page, score: best.score }
    : { found: false, score: best?.score || 0 }
}

export const runPhotos = async ({ cities, names, done, onItem, stop }) => {
  const jobs = [], seen = new Set()
  for (const c of cities) for (const a of c.list) for (const p of a.photos) if (p.url && !p.license && !done[p.url] && !seen.has(p.url)) { seen.add(p.url); jobs.push([p, a, c]) }
  await pool(jobs, 3, async ([p, a, c]) => {
    try { done[p.url] = await findSource(p, a, c, names[a.id]) } catch (e) { onItem(p, a, c, null, e); return }
    onItem(p, a, c, done[p.url])
  }, stop)
}
export const photoReport = (cities, done) => {
  const r = { total: 0, already: 0, found: 0, notFound: 0 }, seen = new Set()
  for (const c of cities) for (const a of c.list) for (const p of a.photos) {
    if (seen.has(p.url)) continue
    seen.add(p.url); r.total++
    if (p.license) r.already++; else if (done[p.url]) r[done[p.url].found ? 'found' : 'notFound']++
  }
  return r
}
