// 데이터 정리 페이지 src/tools/translate.js의 srcOf·hashOf와 똑같이 계산 (올리기 도구가 원문이 그대로인지 확인하는 지문)
// 사용: node hash.mjs → src.json의 도시마다 지문을 hashes.json에 씀 (음식 글이 백업에 없는 곳은 빼고)
import fs from 'fs'
const HANGUL = /[\uAC00-\uD7A3\u3131-\u318E]/
const hasKo = (v) => HANGUL.test(typeof v === 'string' ? v : JSON.stringify(v ?? ''))
const validFood = (f) => !!f && Array.isArray(f.dishes) && f.dishes.length > 0 && f.dishes.every(d => d && d.name && d.desc)
const srcOf = (d) => {
  const s = {}
  if (typeof d?.desc === 'string' && d.desc.trim() && hasKo(d.desc)) s.desc = d.desc.trim()
  if (validFood(d?.food) && hasKo(d.food)) s.food = { intro: d.food.intro || '', dishes: d.food.dishes.map(x => ({ name: x.name, desc: x.desc })) }
  return s.desc || s.food ? s : null
}
const hashOf = (s) => { let h = 0x811c9dc5; for (const ch of JSON.stringify(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0 } return h.toString(36) }
const rows = JSON.parse(fs.readFileSync('src.json', 'utf8')), out = {}
for (const r of rows) { if (!r.food) continue; const s = srcOf(r); if (s) out[r.k] = hashOf(s) }
fs.writeFileSync('hashes.json', JSON.stringify(out))
console.log('hashes', Object.keys(out).length)
