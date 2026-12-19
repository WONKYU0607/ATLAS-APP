// Firestore 읽기 전용 (REST). 이 파일에는 쓰기·삭제 기능이 없다
import { get } from './net'

const ROOT = 'projects/atlas-travel-7a977/databases/(default)/documents'
const BASE = `https://firestore.googleapis.com/v1/${ROOT}`
const enc = (p) => p.split('/').map(encodeURIComponent).join('/')

export const decode = (v) => {
  if (!v) return null
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return Number(v.doubleValue)
  if ('booleanValue' in v) return v.booleanValue
  if ('timestampValue' in v) return v.timestampValue
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode)
  if ('mapValue' in v) return fields(v.mapValue.fields)
  return null
}
const fields = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, decode(v)]))
const toDoc = (d) => ({ path: d.name.split('/documents/')[1], id: decodeURIComponent(d.name.split('/').pop()), data: d.fields ? fields(d.fields) : null })

export const reads = { n: 0 }   // 읽기 횟수 (요금 확인용)

export const getDoc = async (path) => {
  reads.n++
  try { return toDoc(await get(`${BASE}/${enc(path)}`)) } catch (e) { if (e.status === 404) return null; throw e }
}

// 모음 전체를 쪽 단위로. missing: 문서는 없고 하위 모음만 있는 것까지 (예: countries/프랑스)
export const listAll = async (path, { pageSize = 300, missing = false, onPage } = {}) => {
  const out = []
  let token = ''
  do {
    const d = await get(`${BASE}/${enc(path)}?pageSize=${pageSize}${missing ? '&showMissing=true' : ''}${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`)
    const docs = (d.documents || []).map(toDoc)
    reads.n += Math.max(1, docs.length)
    out.push(...docs)
    onPage?.(out.length)
    token = d.nextPageToken || ''
  } while (token)
  return out
}
