// 8번에서 쓰는 도우미: 서버의 한국어 소개·음식 글을 뽑고, 그 지문으로 영어 글(descEn·foodEn)이 맞는지 확인
// enSrc = 옮긴 원문(한국어)의 지문. 원문이 나중에 바뀌면 지문이 달라진다.
import { validFood } from './food'

const HANGUL = /[\uAC00-\uD7A3\u3131-\u318E]/
export const hasKo = (v) => HANGUL.test(typeof v === 'string' ? v : JSON.stringify(v ?? ''))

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
