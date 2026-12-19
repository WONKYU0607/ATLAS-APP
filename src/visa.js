// ── 비자 정보: 여권 나라 → 가려는 나라 ──
// 자료: public/visa.json (TravelRequirements.info, CC BY 4.0). 만드는 법은 scripts/make-visa.mjs
// 미확인인 나라와 기한이 지난 정보는 null → 화면에 칸이 안 나온다
import { useState, useEffect } from 'react'

let cache = null
const loadVisa = () => (cache ||= fetch('/visa.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json() }).catch(() => { cache = null; return null }))

const LABEL = {
  f: ['무비자', 'Visa-free'],
  a: ['도착 비자', 'Visa on arrival'],
  t: ['전자여행허가(ETA) 필요', 'Travel authorisation (ETA) required'],
  e: ['전자비자(e-비자) 필요', 'e-Visa required'],
  r: ['비자 필요', 'Visa required'],
  m: ['비자 필요 (대사관 신청)', 'Visa required (apply at embassy)'],
  p: ['여행 허가 필요', 'Travel permit required'],
  b: ['입국 제한', 'Entry not permitted'],
}

// today: 'YYYY-MM-DD' (그 나라 기한 비교용)
export const visaOf = (data, passport, dest, today) => {
  if (!data || !passport || !dest || passport === dest) return null
  const v = (data.rows[passport] || '').split(',')[data.dest.indexOf(dest)]
  if (!v) return null
  const until = data.until[`${passport}-${dest}`] || null
  if (until && until < today) return null
  return { code: v[0], days: Number(v.slice(1)) || 0, until, asOf: data.asOf, official: data.official[dest] || null }
}

export const visaText = (v, lang) => {
  const ko = lang === 'ko'
  const days = v.days ? (ko ? ` · 최대 ${v.days}일` : ` · up to ${v.days} days`) : ''
  const until = v.until ? (ko ? ` (${v.until.replace(/-0?/g, '.')}까지)` : ` (until ${v.until})`) : ''
  return LABEL[v.code][ko ? 0 : 1] + days + until
}

export const useVisa = (passport, dest) => {
  const [data, setData] = useState(null)
  useEffect(() => { let on = true; loadVisa().then(d => { if (on) setData(d) }); return () => { on = false } }, [])
  const n = new Date()
  const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
  return visaOf(data, passport, dest, today)
}
