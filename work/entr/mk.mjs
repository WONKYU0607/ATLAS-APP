import fs from 'fs'
import { judge, fixKo, srcOf, hashOf, planReady, applyReady } from './e.mjs'
const { src, cities } = JSON.parse(fs.readFileSync('/home/claude/t/pre.json')), H = JSON.parse(fs.readFileSync('/home/claude/atlas-app/work/entr/hashes.json'))
const out = {}; let mism = 0
for (const [k, c] of Object.entries(cities)) {
  const s = src[k], o = {}
  const d = { desc: s.desc, food: s.food || undefined }
  const h0 = hashOf(srcOf(d)), h1 = hashOf(srcOf({ ...d, ...fixKo(d, c.ko) }))
  if (c.srv) { if (s.desc) o.dh = [...new Set([hashOf({ desc: s.desc.trim() }), hashOf({ desc: (c.ko?.d || s.desc).trim() })])] }
  else { if (H[k] && H[k] !== h0) mism++; o.h = [...new Set([h0, h1])] }
  if (c.srv && s.food) throw k
  if (!c.srv && c.ko && h0 === h1) console.log('ko no change', k)
  out[k] = { ...o, ...(c.n ? { n: c.n } : {}), ...(c.d ? { d: c.d } : {}), ...(c.f ? { f: c.f } : {}), ...(c.ko ? { ko: c.ko } : {}) }
}
fs.mkdirSync('/home/claude/app-main/public/tools-data', { recursive: true })
fs.writeFileSync('/home/claude/app-main/public/tools-data/city-en.json', JSON.stringify(out))
console.log(Object.keys(out).length, 'hash mismatch', mism, 'nofood', Object.values(out).filter(x => !x.f).length, 'nodesc', Object.values(out).filter(x => !x.d).length)
// fake server
const mem = {}
for (const [k, s] of Object.entries(src)) { const i = k.indexOf('/'); mem[`countries/${k.slice(0, i)}/cities/${k.slice(i + 1)}`] = { name: k, attractionCount: 3, desc: s.desc, food: s.food || { intro: '소개', dishes: Array.from({ length: out[k].n }, (_, j) => ({ name: '요리' + j, desc: '설명' + j })) } } }
const keep = structuredClone(mem)
mem['countries/France/cities/리옹'] && (mem['countries/France/cities/리옹'].desc += ' 수정')
let w = 0
const io = { get: async p => structuredClone(mem[p] ?? null), update: async (p, f) => { w++; if (w === 5) throw new Error('끊김'); Object.assign(mem[p], structuredClone(f)) } }
const cnt = r => r.reduce((a, x) => (a[x.state] = (a[x.state] || 0) + 1, a), {})
let pl = await planReady(out, io.get); console.log('plan', cnt(pl), 'ko', pl.filter(x => x.ko).length)
let a = await applyReady(pl.filter(x => x.state === 'todo'), out, io); console.log('apply', cnt(a.after), a.failed)
pl = await planReady(out, io.get); console.log('plan2', cnt(pl))
a = await applyReady(pl.filter(x => x.state === 'todo'), out, io); console.log(cnt(a.after)); pl = await planReady(out, io.get); console.log('plan3', cnt(pl), pl.filter(x => x.state === 'changed').map(x => x.k))
let extra = new Set(), cntbad = 0
for (const p in mem) { for (const f in mem[p]) if (!(f in keep[p])) extra.add(f); if (mem[p].food.dishes.length !== keep[p].food.dishes.length || mem[p].name !== keep[p].name) cntbad++; if (mem[p].foodEn && mem[p].foodEn.dishes.length !== mem[p].food.dishes.length) cntbad++ }
console.log('added', [...extra], 'bad', cntbad)
