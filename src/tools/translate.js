// 8번: 서버(추출 데이터)에 저장된 한국어 도시 소개·음식 글을 영어로 옮겨 같은 문서의 descEn·foodEn 칸에 저장
// 앱은 영어 화면에서 descEn·foodEn을 읽는다(없으면 예전처럼 공용 캐시 → AI 생성).
// enSrc = 옮긴 원문(한국어)의 지문. 원문이 나중에 바뀌면 지문이 달라져 다시 옮길 대상이 된다.
import { COUNTRY_CITIES } from '../data/countryCities'
import { CITY_I18N } from '../data/translations'
import { validFood } from './food'
import { pool } from './net'

export const PRICE = { in: 0.10, out: 0.40 }            // gemini-2.5-flash-lite, 100만 토큰당 달러 (api/chat.js 모델)
const HANGUL = /[\uAC00-\uD7A3\u3131-\u318E]/
export const hasKo = (v) => HANGUL.test(typeof v === 'string' ? v : JSON.stringify(v ?? ''))
const path = (country, city) => `countries/${country}/cities/${city}`
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

// AI 요청 간격 맞추기: 지금 키는 무료 등급이라 분당 10회까지만 받음(넘으면 "Quota exceeded ... free_tier ... retry in Ns").
// 요청 시작 간격을 gapMs 이상 벌리고, 한도 오류면 안내된 시간만큼 기다렸다 다시 보냄(실패로 안 셈).
// 하루 한도 오류면 daily 표시를 단 오류를 던져 전체를 멈추게 함 — 다음 날 다시 누르면 남은 곳만 함
export function makeAsk(raw, { gapMs = 6500, onWait = () => {} } = {}) {
  let next = 0, dead = null                           // dead: 하루 한도에 걸린 뒤엔 줄 서 있던 요청도 보내지 않음
  return async (prompt) => {
    for (let q = 0; q < 6; q++) {
      if (dead) throw dead
      const now = Date.now(), at = Math.max(now, next); next = at + gapMs
      if (at > now) await sleep(at - now)
      if (dead) throw dead
      const res = await raw(prompt)
      const err = String(res?.error || '')
      if (res?.code === 429 || /quota|rate.?limit|RESOURCE_EXHAUSTED/i.test(err)) {
        if (/per.?day/i.test(err)) throw (dead = Object.assign(new Error('오늘 AI 사용량 한도를 다 썼습니다'), { daily: true }))
        const sec = Number((err.match(/retry in ([\d.]+)\s*s/i) || [])[1]) || 60
        onWait(sec, /free.?tier/i.test(err))
        next = Math.max(next, Date.now() + sec * 1000 + 1000)
        continue
      }
      return res
    }
    throw new Error('AI 사용량 제한이 풀리지 않습니다')
  }
}
const enName = (city) => CITY_I18N[city]?.[0] || city.replace(/\([^()]*\)$/, '')

// 옮길 원문: 한국어가 든 소개글·음식 글만
export const srcOf = (d) => {
  const s = {}
  if (typeof d?.desc === 'string' && d.desc.trim() && hasKo(d.desc)) s.desc = d.desc.trim()
  if (validFood(d?.food) && hasKo(d.food)) s.food = { intro: d.food.intro || '', dishes: d.food.dishes.map(x => ({ name: x.name, desc: x.desc })) }
  return s.desc || s.food ? s : null
}
// 원문 지문 (FNV-1a 32비트)
export const hashOf = (s) => {
  let h = 0x811c9dc5
  for (const ch of JSON.stringify(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(36)
}
const okFood = (f, src) => validFood(f) && f.dishes.length === src.dishes.length && (!src.intro || !!f.intro)
export const isDone = (d, src) => d.enSrc === hashOf(src) && (!src.desc || (typeof d.descEn === 'string' && !!d.descEn && !hasKo(d.descEn))) && (!src.food || (okFood(d.foodEn, src.food) && !hasKo(d.foodEn)))

// 지금 서버 상태: 도시 목록(나라 별칭 포함) 기준으로 서버 문서가 있는 곳만, 같은 문서는 한 번
export async function planTr(get, size = 8, onProgress = () => {}) {
  const seen = new Set(), items = []
  for (const [country, cities] of Object.entries(COUNTRY_CITIES)) for (const c of cities) {
    const p = path(country, c.name); if (seen.has(p)) continue; seen.add(p); items.push({ country, city: c.name })
  }
  const rows = []; let n = 0
  await pool(items, size, async (x) => {
    const d = await get(path(x.country, x.city)); onProgress(++n, items.length)
    if (!d) return
    const src = srcOf(d); if (!src) return
    rows.push({ ...x, src, state: isDone(d, src) ? 'has' : 'todo' })
  })
  const order = new Map(items.map((x, i) => [x.country + '/' + x.city, i]))
  return rows.sort((a, b) => order.get(a.country + '/' + a.city) - order.get(b.country + '/' + b.city))
}

export const promptOf = (r) => `Translate this Korean travel-app text about ${enName(r.city)} (${r.country}) into natural, fluent English for the English version of the same app.
Rules:
- Keep the meaning and every fact. Do not add, remove or invent anything.
- Dish and drink names: use the name English speakers actually use for that dish, usually its original name written in Latin letters (e.g. "Bouillabaisse", "Pho", "Pierogi", "Kaiseki"), not a word-for-word translation of the Korean. If the Korean name has the original-language name in brackets, you may keep a non-Korean original script in brackets (e.g. "Kaiseki (懐石料理)"). Use an English description only for generic items that have no proper name.
- Place, city and people names in their usual English spelling.
- Keep the same number of dishes, in the same order.
- The output must contain no Korean characters at all.
Return ONLY valid JSON (no markdown, no code fences) with exactly these keys: ${[r.src.desc && '"desc"', r.src.food && '"food" as {"intro":"...","dishes":[{"name":"...","desc":"..."}]}'].filter(Boolean).join(' and ')}.
Korean input:
${JSON.stringify(r.src)}`

// AI 답을 검사: JSON, 필요한 칸이 다 있음, 요리 개수 같음, 한국어 없음
export function parseTr(text, src) {
  const t = String(text || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim()
  let j; try { j = JSON.parse(t) } catch { throw new Error('JSON 아님') }
  const out = {}
  if (src.desc) {
    if (typeof j.desc !== 'string' || !j.desc.trim()) throw new Error('소개글 없음')
    out.descEn = j.desc.trim().replace(/^["']+|["']+$/g, '').trim()
  }
  if (src.food) {
    const f = j.food
    const dishes = Array.isArray(f?.dishes) ? f.dishes.map(x => ({ name: String(x?.name || '').trim(), desc: String(x?.desc || '').trim() })) : []
    const fe = { intro: String(f?.intro || '').trim(), dishes }
    if (!okFood(fe, src.food)) throw new Error(`음식 글 모양이 다름 (요리 ${dishes.length}/${src.food.dishes.length})`)
    out.foodEn = fe
  }
  if (hasKo(out)) throw new Error('한국어가 섞임')
  return out
}

// ask(prompt) → { text, usage: { promptTokenCount, candidatesTokenCount } }. 답이 틀리면 두 번 더 물음
export async function translateOne(r, ask, tries = 3) {
  const use = { in: 0, out: 0, calls: 0 }; let last
  for (let i = 0; i < tries; i++) {
    let res
    try { res = await ask(promptOf(r)) } catch (e) { throw Object.assign(e, { use }) }
    use.calls++; use.in += res?.usage?.promptTokenCount || 0; use.out += (res?.usage?.candidatesTokenCount || 0) + (res?.usage?.thoughtsTokenCount || 0)
    if (res?.error) { last = new Error(res.error); continue }
    try { return { ...parseTr(res.text, r.src), use } } catch (e) { last = e }
  }
  throw Object.assign(last || new Error('실패'), { use })
}

export const costOf = (u) => (u.in * PRICE.in + u.out * PRICE.out) / 1e6

// 시험: 나라가 고루 섞이게 n곳을 골라 옮겨 보기만 함(저장 안 함). 토큰을 재서 전체 비용을 어림
export async function sampleTr(rows, ask, n = 20) {
  const todo = rows.filter(r => r.state === 'todo')
  const step = Math.max(1, Math.floor(todo.length / n)), pick = []
  for (let i = 0; i < todo.length && pick.length < n; i += step) pick.push(todo[i])
  const out = [], use = { in: 0, out: 0, calls: 0 }; let daily = false
  await pool(pick, 4, async (r) => {
    try { const t = await translateOne(r, ask); add(use, t.use); out.push({ r, t }) }
    catch (e) { if (e.use) add(use, e.use); if (e.daily) daily = true; out.push({ r, err: e.message || String(e) }) }
  }, () => daily)
  const ok = out.filter(x => x.t).length
  const per = ok ? costOf(use) / ok : 0              // 성공한 곳 기준 한 곳당 비용 (실패한 요청은 토큰 수가 안 옴)
  return { out: pick.map(r => out.find(x => x.r === r) || { r, err: '하지 않음 (멈춤)' }), use, ok, per, total: per * todo.length, todo: todo.length, daily }
}
const add = (a, b) => { a.in += b.in; a.out += b.out; a.calls += b.calls }

// 전체: 쓰기 직전에 다시 읽어 원문이 그대로이고 아직 안 옮긴 곳만 descEn·foodEn·enSrc 칸만 씀. 쓴 뒤 다시 읽어 확인
export async function applyTr(rows, io, ask, { size = 4, stop = () => false, onProgress = () => {} } = {}) {
  const after = new Map(), failed = [], use = { in: 0, out: 0, calls: 0 }; let n = 0, daily = false
  await pool(rows, size, async (r) => {
    const k = r.country + '/' + r.city
    try {
      const d = await io.get(path(r.country, r.city))
      const src = d && srcOf(d)
      if (!src) { after.set(k, { ...r, state: 'missing' }); return }
      if (isDone(d, src)) { after.set(k, { ...r, state: 'has' }); return }
      const x = { ...r, src }
      const t = await translateOne(x, ask); add(use, t.use)
      const fields = { enSrc: hashOf(src) }
      if (t.descEn) fields.descEn = t.descEn
      if (t.foodEn) fields.foodEn = t.foodEn
      await io.update(path(r.country, r.city), fields)
      const d2 = await io.get(path(r.country, r.city))
      after.set(k, { ...x, state: d2 && isDone(d2, src) ? 'done' : 'todo' })
    } catch (e) {
      if (e.use) add(use, e.use)
      if (e.daily) daily = true; else failed.push(`${r.city}: ${e.message || e}`)
      after.set(k, { ...r, state: 'todo' })
    }
    finally { onProgress(++n, rows.length, use) }
  }, () => stop() || daily)
  return { after: rows.map(r => after.get(r.country + '/' + r.city) || r), failed, use, daily }
}
