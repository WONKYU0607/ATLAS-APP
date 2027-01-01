// 8번 '준비된 글 올리기': 미리 번역·검토해 둔 영어 글(descEn·foodEn)과 바로잡은 한국어 글(desc·food)을 도시 문서에 씀. AI를 부르지 않음
// 자료: public/tools-data/city-en.json  { 나라/도시: { h:[고치기 전 지문, 고친 뒤 지문], dh(백업에 음식 글이 없던 곳: 소개글 지문), n: 요리 수, d, f, ko } }
// new 가 있는 도시는 서버에 글이 없던 곳: 한국어·영어 글을 통째로 새로 넣음
// 지금 서버의 한국어가 번역할 때 본 글(또는 이미 고친 글)과 같을 때만 쓰고, 다르면 건드리지 않고 알려 준다
import { srcOf, hashOf, isDone } from './translate'
import { pool } from './net'

const pathOf = (k) => { const i = k.indexOf('/'); return `countries/${k.slice(0, i)}/cities/${k.slice(i + 1)}` }
export const loadReady = async () => { const r = await fetch('/tools-data/city-en.json', { cache: 'no-store' }); if (!r.ok) throw new Error(`준비된 글을 못 읽음 (HTTP ${r.status})`); return r.json() }

// 현지어 글자(한자·가나·키릴·그리스·태국·아랍 문자 등)는 글에서 뺀다 (2027-01-01 결정): 괄호 안은 현지어가 든 토막만 빼고, 남는 게 없으면 괄호째 뺌
export const LOCAL = /[\u0370-\u052F\u0530-\u06FF\u0900-\u10FF\u1200-\u139F\u1780-\u17FF\u3005\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]/
export const noLocal = (t) => !t || !LOCAL.test(t) ? t : t.replace(/\s*\(([^()]*)\)/g, (all, inner) => {
  if (!LOCAL.test(inner)) return all
  const keep = inner.split(',').map(x => x.trim()).filter(x => x && !LOCAL.test(x)).join(', ')
  return keep ? `${/^\s/.test(all) ? ' ' : ''}(${keep})` : ''
})
const cleanFood = (f) => ({ ...f, intro: noLocal(f.intro), dishes: f.dishes.map(x => ({ ...x, name: noLocal(x.name), desc: noLocal(x.desc) })) })

// 바로잡은 한국어를 얹은 글. 고칠 칸만 바꾸고 나머지 칸은 그대로 둠
export function fixKo(d, ko) {
  const out = {}
  ko = ko || {}
  if (ko.d) out.desc = ko.d
  if ((ko.i || ko.x) && d.food?.dishes) out.food = {
    ...d.food, ...(ko.i ? { intro: ko.i } : {}),
    dishes: d.food.dishes.map((x, i) => { const p = ko.x?.[i]; return p ? { ...x, ...(p[0] ? { name: p[0] } : {}), ...(p[1] ? { desc: p[1] } : {}) } : x }),
  }
  const desc = out.desc ?? d.desc, food = out.food ?? d.food
  if (typeof desc === 'string' && LOCAL.test(desc)) out.desc = noLocal(desc)
  if (food?.dishes && LOCAL.test(JSON.stringify(food))) out.food = cleanFood(food)
  return out
}
const same = (a, b) => { const c = (f) => f && JSON.stringify([f.intro || '', f.dishes?.map(x => [x.name, x.desc])]); return c(a) === c(b) }

// 이 문서에 무엇을 써야 하는지: { state: 'has' | 'todo' | 'changed' | 'missing', fields }
export function judge(d, c) {
  if (c.new) {
    const fields = { desc: c.new.desc, food: c.new.food, descEn: c.d, foodEn: c.f }; fields.enSrc = hashOf(srcOf(fields))
    if (!d) return { state: 'todo', create: true, old: null, fields: { name: c.new.name, ...fields } }
    if (!d.desc && !d.food) return { state: 'todo', create: true, old: null, fields }
    const src = srcOf(d); if (!src || hashOf(src) !== fields.enSrc) return { state: 'changed' }
    return isDone(d, src) && d.descEn === c.d && same(d.foodEn, c.f) ? { state: 'has' }
      : { state: 'todo', fields: { descEn: c.d, foodEn: c.f, enSrc: fields.enSrc }, old: { descEn: d.descEn ?? null, foodEn: d.foodEn ?? null, enSrc: d.enSrc ?? null } }
  }
  if (!d) return { state: 'missing' }
  const src = srcOf(d); if (!src) return { state: 'changed' }
  const known = c.h ? c.h.includes(hashOf(src)) : (!c.dh || c.dh.includes(hashOf({ desc: src.desc }))) && src.food?.dishes.length === c.n
  if (!known || !!src.desc !== !!c.d || !!src.food !== !!c.f) return { state: 'changed' }
  const ko = fixKo(d, c.ko), next = srcOf({ ...d, ...ko })
  const en = { ...(c.d ? { descEn: c.d } : {}), ...(c.f ? { foodEn: c.f } : {}) }
  const fields = { ...ko, ...en, enSrc: hashOf(next) }
  const has = hashOf(src) === fields.enSrc && isDone(d, src) && (!c.d || d.descEn === c.d) && (!c.f || same(d.foodEn, c.f))
  const left = LOCAL.test(JSON.stringify([next, en]))   // 괄호 밖에 현지어가 남는 곳
  return has ? { state: 'has', left } : { left, state: 'todo', fields, ko: hashOf(src) !== fields.enSrc, old: { desc: d.desc ?? null, food: d.food ?? null, descEn: d.descEn ?? null, foodEn: d.foodEn ?? null, enSrc: d.enSrc ?? null } }
}

export async function planReady(data, get, onProgress = () => {}, size = 8) {
  const keys = Object.keys(data), rows = new Map(); let n = 0
  await pool(keys, size, async (k) => { rows.set(k, { k, ...judge(await get(pathOf(k)), data[k]) }); onProgress(++n, keys.length) })
  return keys.map(k => rows.get(k))
}

// 쓰기 직전에 다시 읽어 확인하고, 쓴 뒤 다시 읽어 그대로 들어갔는지 확인
export async function applyReady(rows, data, io, { size = 4, stop = () => false, onProgress = () => {} } = {}) {
  const after = new Map(), failed = []; let n = 0
  await pool(rows, size, async (r) => {
    try {
      const j = judge(await io.get(pathOf(r.k)), data[r.k])
      if (j.state !== 'todo') { after.set(r.k, { k: r.k, ...j }); return }
      await (j.create ? io.create : io.update)(pathOf(r.k), j.fields)
      const ok = judge(await io.get(pathOf(r.k)), data[r.k]).state === 'has'
      if (!ok) failed.push(`${r.k}: 다시 읽었더니 다름`)
      after.set(r.k, { ...r, state: ok ? 'done' : 'todo' })
    } catch (e) { failed.push(`${r.k}: ${e.message || e}`) }
    finally { onProgress(++n, rows.length) }
  }, stop)
  return { after: rows.map(r => after.get(r.k) || r), failed }
}
