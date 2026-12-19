// 비자 정보 만들기: 공개 자료(TravelRequirements.info Entry Requirements Dataset, CC BY 4.0) → public/visa.json
// 갱신할 때: git clone https://github.com/travel-requirements/entry-requirements <폴더>  →  node scripts/make-visa.mjs <폴더> <자료날짜 YYYY-MM-DD>
import fs from 'node:fs'
import path from 'node:path'

const [src, asOf] = process.argv.slice(2)
if (!src || !/^\d{4}-\d\d-\d\d$/.test(asOf || '')) { console.error('사용법: node scripts/make-visa.mjs <자료 폴더> <YYYY-MM-DD>'); process.exit(1) }

// 화면 문구는 src/visa.js 의 LABEL 과 짝. unconfirmed(미확인)는 넣지 않는다 → 앱에서 칸이 안 나온다
const CODE = {
  'visa-free': 'f', 'freedom-of-movement': 'f', 'visa-on-arrival': 'a', 'eta': 't', 'evisa': 'e',
  'visa-required': 'r', 'embassy-visa': 'm', 'travel-permit': 'p', 'banned': 'b',
}
const MONTH = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 }
const iso = (d, m, y) => `${y}-${String(MONTH[m.toLowerCase()]).padStart(2, '0')}-${String(d).padStart(2, '0')}`

// 설명 글에서 "언제까지"를 뽑는다. 나라마다 기한이 다른 중국만 따로 적는다
const untilOf = (dest, pass, notes) => {
  if (!notes) return null
  if (dest === 'CN' && /no end date for Brunei/.test(notes)) return pass === 'BN' ? null : pass === 'RU' ? '2027-12-31' : '2026-12-31'
  const D = '(\\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December),? (20\\d\\d)'
  const A = '(January|February|March|April|May|June|July|August|September|October|November|December) (\\d{1,2}),? (20\\d\\d)'
  let m = notes.match(new RegExp(`(?:until|through|to) ${D}`, 'i'))
  if (m) return iso(m[1], m[2], m[3])
  m = notes.match(new RegExp(`(?:until|through|to) ${A}`, 'i'))
  return m ? iso(m[2], m[1], m[3]) : null
}

const dir = path.join(src, 'destinations')
const recs = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
const dest = recs.map(r => r.iso2).sort()
const byIso = Object.fromEntries(recs.map(r => [r.iso2, r]))
const passes = JSON.parse(fs.readFileSync(path.join(src, 'passports.json'), 'utf8'))
const passList = (Array.isArray(passes) ? passes : passes.passports || Object.values(passes).find(Array.isArray)).map(p => p.iso2 || p.code).filter(Boolean).sort()

const rows = {}, until = {}
let n = 0, skipped = 0
for (const p of passList) {
  rows[p] = dest.map(d => {
    if (d === p) return ''
    const v = byIso[d].visaPolicy.byPassport[p]
    const c = v && CODE[v.requirement]
    if (!c) { skipped++; return '' }
    n++
    const u = untilOf(d, p, v.notes)
    if (u) until[`${p}-${d}`] = u
    return c + (v.maxStayDays || '')
  }).join(',')
}
// 나라별 공식 안내 주소(정부 사이트만)
const official = {}
for (const d of dest) { const s = byIso[d].visaPolicy.defaultSource; if (s?.type === 'government' && /^https?:/.test(s.url || '')) official[d] = s.url }

fs.writeFileSync('public/visa.json', JSON.stringify({ asOf, dest, rows, until, official }))
console.log(`여권 ${passList.length} × 나라 ${dest.length} · 넣음 ${n} · 미확인이라 뺌 ${skipped} · 기한 있음 ${Object.keys(until).length} · 공식 주소 ${Object.keys(official).length}`)
console.log(Object.entries(until).filter(([k]) => k.startsWith('KR-')))
console.log([...new Set(Object.entries(until).map(([k, v]) => k.slice(3) + ' ' + v))].join(' | '))
