// 관광지 이름(한국어·영어) — place_id → 이름. 언어별 파일을 처음 필요할 때 한 번만 받는다(빌드 시 해시가 붙어 브라우저에 캐시됨).
// 한국어 파일: 구글 이름이 한글이 아닌 곳의 한국어 이름. 영어 파일: 웹·위키로 확인한 실제 영어 이름 + 영어 주소.
// 파일에 없으면 '' → 화면은 원래 구글 이름을 쓴다.
import koUrl from './data/placeNames/ko.json?url'   // 빌드 때 해시 붙은 파일로 나감(내용 바뀔 때만 새로 받음)
import enUrl from './data/placeNames/en.json?url'
import enAddrUrl from './data/placeNames/en-addr.json?url'   // 영어 화면용 주소(저장 주소에 한글·한자가 섞인 곳만)
const fetchJson = (url) => fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json() })
const loaders = {
  ko: () => fetchJson(koUrl).then(names => ({ names, addr: {} })),
  en: () => Promise.all([fetchJson(enUrl), fetchJson(enAddrUrl)]).then(([names, addr]) => ({ names, addr })),
}
const maps = {}      // lang → { place_id: name }
const addrMaps = {}  // lang → { place_id: address }
const state = {}     // lang → 'loading' | 'ok' | 'fail'
const pending = {}

export const namesLang = (lang) => (lang === 'ko' ? 'ko' : 'en')

export function loadPlaceNames(lang) {
  const l = namesLang(lang)
  if (maps[l]) return Promise.resolve(true)
  if (!pending[l]) {
    state[l] = 'loading'
    pending[l] = loaders[l]()
      .then(m => { maps[l] = m.names || {}; addrMaps[l] = m.addr || {}; state[l] = 'ok'; return true })
      .catch(() => { state[l] = 'fail'; delete pending[l]; return false })
  }
  return pending[l]
}

// 'ok' | 'fail' 이면 끝난 것(실패해도 원래 이름으로 보여주면 됨)
export const placeNamesDone = (lang) => { const s = state[namesLang(lang)]; return s === 'ok' || s === 'fail' }

export function placeName(placeId, lang) {
  if (!placeId) return ''
  const m = maps[namesLang(lang)]
  return (m && m[placeId]) || ''
}

// 영어 화면용 주소: 없으면 '' → 저장된 주소를 그대로 씀(한국어 화면은 항상 '')
export function placeAddr(placeId, lang) {
  if (!placeId) return ''
  const m = addrMaps[namesLang(lang)]
  return (m && m[placeId]) || ''
}
