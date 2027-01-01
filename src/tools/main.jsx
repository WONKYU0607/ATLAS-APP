import React, { useState, useEffect, useRef, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { load, save, download } from './store'
import { runBackup, report } from './backup'
import { runNames, nameReport, redoList, translateList, engCheckList } from './names'
import { runPhotos, photoReport } from './photos'
import { NE_URL, prepCountries, checkData } from './check'
import { runLocate, locReport, needEnglish } from './locate'
import { REMOVE, planRemove, applyRemove, FIX, planFix, applyFix } from './remove'
import { io } from './write'
import { planFood, applyFood } from './food'
import { planTr, sampleTr, applyTr, costOf } from './translate'
import { loadReady, planReady, applyReady } from './ready'

// ?cities=파리,쾰른 을 붙이면 그 도시만 시험한다(전체 결과와 따로 저장)
const only = new URLSearchParams(location.search).get('cities')?.split(',').map(s => s.trim()).filter(Boolean) || null
const K = (k) => (only ? `test:${only.join(',')}:${k}` : k)
const day = () => new Date().toISOString().slice(0, 10)
const n = (x) => (x ?? 0).toLocaleString()

const css = `
*{box-sizing:border-box}body{margin:0;background:#f6f2ec;color:#26211b;font:15px/1.6 system-ui,'Malgun Gothic',sans-serif;word-break:keep-all}
main{max-width:760px;margin:0 auto;padding:32px 18px 80px}h1{font-size:22px;margin:0 0 4px}.sub{color:#75695a;margin:0 0 24px}
section{background:#fff;border:1px solid #e4dbcf;border-radius:12px;padding:20px;margin-bottom:16px}h2{font-size:17px;margin:0 0 4px}
p{margin:0 0 12px}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}button{font:inherit;font-weight:600;padding:9px 16px;border-radius:8px;border:1px solid #c8856a;background:#c8856a;color:#fff;cursor:pointer}
button.alt{background:#fff;color:#8a543c}button:disabled{opacity:.45;cursor:default}button:focus-visible,summary:focus-visible{outline:3px solid #2b6cb0;outline-offset:2px}
.bar{height:8px;border-radius:4px;background:#ece4d9;overflow:hidden;margin:12px 0 6px}.bar i{display:block;height:100%;background:#c8856a}
table{border-collapse:collapse;width:100%;margin:12px 0 4px}td{border-top:1px solid #eee5da;padding:6px 4px}td:last-child{text-align:right;font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap}
details{margin-top:6px}summary{cursor:pointer;color:#8a543c}pre{white-space:pre-wrap;word-break:break-word;max-height:260px;overflow:auto;background:#faf7f3;border-radius:8px;padding:10px;font:13px/1.6 inherit;margin:6px 0}.err{color:#b42318}.state{color:#75695a;font-size:14px;margin-top:8px}`

const Rows = ({ rows }) => <table><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody></table>
const NamesText = ({ cities, names }) => {
  const seen = new Set(), rows = []
  for (const c of cities) for (const a of c.list) { if (seen.has(a.id)) continue; seen.add(a.id); const x = names[a.id]; if (!x) continue; rows.push([c.city, a.id, x.level || '-', x.ko || '', x.qid || '', (a.name || '').slice(0, 60)].join('\t')) }
  return <details><summary>이름 결과 전체 (글) {rows.length.toLocaleString()}</summary><pre data-names-text>{rows.join('\n')}</pre></details>
}
const TrText = ({ list }) => <details><summary>번역할 이름 {list.rows.length.toLocaleString()} · 목록 {list.sig}</summary>
  <pre data-tr-text>{list.rows.map((r, i) => [i + 1, r.eng, r.local, r.cand ? '후보:' + r.cand : '', r.city].join('\t')).join('\n')}</pre></details>
const EngText = ({ list }) => <details><summary>영어 이름 확인할 곳 {list.rows.length.toLocaleString()} · 목록 {list.sig}</summary>
  <pre data-eng-text>{list.rows.map(r => [r.i, r.name, r.city, r.country, r.at, r.cand ? '후보:' + r.cand : ''].join('\t')).join('\n')}</pre></details>
const CheckText = ({ res }) => <details><summary>걸린 곳 전체 (글) {res.rows.length.toLocaleString()}</summary>
  <pre data-check-text>{res.rows.map(r => [r.kind, r.city, r.country, r.name, r.detail, r.at, r.id].join('\t')).join('\n')}</pre></details>
const LocText = ({ res }) => <details><summary>다시 볼 곳 전체 (글) {res.rows.length.toLocaleString()}</summary>
  <pre data-loc-text>{res.rows.map(r => [r.s === 'far' ? '다른 곳' : '못 찾음', r.cities, r.country, r.name, r.en, r.at, r.rev, r.far, r.weak, r.id].join('\t')).join('\n')}</pre></details>
const RM_STATE = { todo: '앱 목록에 보임', done: '빠짐', missing: '저장된 목록에 없음' }
const FOOD_STATE = { todo: '서버에 비어 있음', done: '채움', has: '서버에 이미 있음 (건드리지 않음)', missing: '서버 문서 없음' }
const TR_STATE = { todo: '옮기기 전', done: '옮김', has: '이미 옮김 (건드리지 않음)', missing: '서버 문서 없음' }
const RD_STATE = { todo: '올리기 전', done: '올림', has: '이미 올라가 있음', changed: '서버 글이 바뀜 (건드리지 않음)', missing: '서버 문서 없음' }
const usd = (v) => `약 $${v.toFixed(v < 1 ? 3 : 2)}`
// 사이트의 AI 중계(/api/chat)에 한 번 물음 → { text, usage, error }
const ask = async (prompt) => { const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) }); return r.json() }
const FIX_STATE = { todo: '고치기 전', done: '고침', changed: '확인 뒤 바뀜 (건드리지 않음)', missing: '저장된 목록에 없음' }
const NeedEnText = ({ rows }) => <details><summary>영어 이름이 없는 외국 관광지 (글) {rows.length.toLocaleString()}</summary>
  <pre data-need-en>{rows.map((r, i) => [i + 1, r.name, r.city, r.country, r.at].join('\t')).join('\n')}</pre></details>
const List = ({ title, items }) => items.length ? <details><summary>{title} {n(items.length)}</summary><pre>{items.join('\n')}</pre></details> : null
const Bar = ({ done, total }) => <div className="bar" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}><i style={{ width: `${total ? Math.min(100, done / total * 100) : 0}%` }} /></div>

function App() {
  const [cities, setCities] = useState(null), [meta, setMeta] = useState(null)
  const [names, setNames] = useState({}), [photos, setPhotos] = useState({}), [chk, setChk] = useState(null), [loc, setLoc] = useState({})
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState(''), [errs, setErrs] = useState([]), [log, setLog] = useState([])
  const [, tick] = useState(0)
  const stop = useRef(false), lock = useRef(null)
  const [user, setUser] = useState(undefined), [rm, setRm] = useState(null), [fx, setFx] = useState(null), [rmMsg, setRmMsg] = useState('')
  const [fd, setFd] = useState(null), [fdMsg, setFdMsg] = useState('')
  const [tr, setTr] = useState(null), [trMsg, setTrMsg] = useState(''), [trSample, setTrSample] = useState(null), [trProg, setTrProg] = useState(null)
  const [rd, setRd] = useState(null), [rdMsg, setRdMsg] = useState(''), [rdProg, setRdProg] = useState(null)
  useEffect(() => io.onLogin(u => setUser(u || null)), [])

  useEffect(() => { (async () => {
    navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {})
    setCities(await load(K('clean')) || null); setMeta(await load(K('meta')) || null); setNames(await load(K('names')) || {}); setPhotos(await load(K('photos')) || {}); setChk(await load(K('check')) || null); setLoc(await load(K('loc')) || {})
  })().catch(e => setMsg('저장된 진행 상황을 못 읽었습니다: ' + e.message)) }, [])
  useEffect(() => { const f = (e) => { if (busy) e.preventDefault() }; addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f) }, [busy])

  const work = async (name, fn) => {
    setBusy(name); setMsg(''); setErrs([]); setLog([]); stop.current = false
    const relock = async () => { try { if (document.visibilityState === 'visible') lock.current = await navigator.wakeLock?.request('screen') } catch {} }
    await relock()                                                                     // 화면 꺼짐 방지 (탭을 다시 보면 다시 건다)
    document.addEventListener('visibilitychange', relock)
    try { await fn() } catch (e) { setMsg('멈췄습니다: ' + (e.message || e)) }
    document.removeEventListener('visibilitychange', relock)
    lock.current?.release?.().catch?.(() => {}); setBusy('')
  }
  // 각 단계는 따로 눌러도 되고, 전체 검사가 차례로 부르기도 한다
  const doBackup = async () => {
    const r = await runBackup({ only, onStep: setMsg, stop: () => stop.current })
    if (!r) { setMsg('멈췄습니다. 다시 누르면 처음부터 읽습니다.'); return null }
    const m = { at: r.raw.madeAt, reads: r.raw.reads, oldCitiesSkipped: r.raw.oldCitiesSkipped || '' }
    await save(K('clean'), r.clean); await save(K('meta'), m)
    // 한 덩어리 문자열은 너무 커질 수 있어 조각으로 나눠 파일을 만든다
    const { cityCache, countries, ...rest } = r.raw, parts = ['{"rest":', JSON.stringify(rest)]
    for (const [k, o] of [['cityCache', cityCache], ['countries', countries]]) { parts.push(`,"${k}":{`); Object.entries(o).forEach(([id, v], i) => parts.push((i ? ',' : '') + JSON.stringify(id) + ':' + JSON.stringify(v))); parts.push('}') }
    parts.push('}')
    download(parts, `atlas-backup-${only ? 'test-' : ''}${day()}.json`)
    setCities(r.clean); setMeta(m); setMsg('백업 파일을 저장했습니다. 이 파일은 지우지 말고 보관하세요.')
    return { clean: r.clean, meta: m }
  }
  const backup = () => work('backup', doBackup)
  // 25개마다 저장 → 탭을 닫아도 이어서 한다
  const doRun = async (name, run, key, data, set, args, cs) => {
    const done = { ...data }; let c = 0, fails = 0
    await run({ cities: cs, done, ...args, stop: () => stop.current, onItem: (...x) => {
      const err = x[x.length - 1] instanceof Error ? x[x.length - 1] : null
      if (err) { fails++; setErrs(e => [...e.slice(-49), `${x.map(v => v?.name || v?.city).filter(Boolean).join(' · ')}: ${err.message}`]) }
      if (name === 'names' && !err) setLog(l => [`${x[1].city} · ${x[0].name} → ${x[2].ko || '(없음)'}${x[2].level === 'check' ? ' (확인 필요)' : ''}`, ...l.slice(0, 199)])
      if (++c % 25 === 0) { save(K(key), { ...done }); set({ ...done }) } else if (c % 5 === 0) tick(v => v + 1)
    } })
    await save(K(key), done); set(done)
    setMsg(stop.current ? '멈췄습니다. 다시 누르면 이어서 합니다.' : fails ? `${fails}건은 연결 문제로 못 했습니다. 다시 누르면 그것만 합니다.` : '끝났습니다.')
    return done
  }
  const runner = (name, run, key, data, set, args) => () => work(name, () => doRun(name, run, key, data, set, args, cities))
  // 보완 전 결과 중 다시 찾을 것만 지우고 다시 찾는다. 보완 전 결과는 names1에 그대로 남긴다
  const redo = useMemo(() => (cities ? redoList(cities, names) : []), [cities, names])
  const runRedo = async () => {
    if (!(await load(K('names1')))) await save(K('names1'), names)
    const d = { ...names }; redo.forEach(id => { delete d[id] })
    await save(K('names'), d); setNames(d)
    runner('names', runNames, 'names', d, setNames, {})()
  }
  const doCheck = async (cs, m) => {
    setMsg('나라 경계를 받는 중')
    const res = await fetch(NE_URL); if (!res.ok) throw new Error(`나라 경계를 못 받았습니다 (${res.status})`)
    const r = { ...checkData(cs, prepCountries(await res.json())), at: new Date().toISOString(), backupAt: m?.at || '' }
    await save(K('check'), r); setChk(r); setMsg('끝났습니다.')
    return r
  }
  const check = () => work('check', () => doCheck(cities, meta))

  // 0. 한 번에 전체 검사: 백업(이미 했으면 건너뜀) → 이름 찾기 → 데이터 오류 검사 → 위치 확인 → 검사 결과 파일 저장
  // 멈추거나 끊겼다가 다시 누르면 끝난 것은 건너뛰고 이어서 한다
  const [phase, setPhase] = useState('')
  const checkFile = (m, c, l) => download([JSON.stringify({ madeAt: new Date().toISOString(), backupAt: m?.at || '', counts: { check: c?.count, checked: c?.checked, loc: l && { total: l.total, wiki: l.wiki, osm: l.osm, far: l.far, none: l.none, left: l.left } }, noBorder: c?.noBorder || [], check: c?.rows || [], loc: l?.rows || [] })], `atlas-check-${only ? 'test-' : ''}${day()}.json`)
  const all = () => work('all', async () => {
    let cs = cities || await load(K('clean')), m = meta || await load(K('meta'))
    if (!cs) { setPhase('1/4 백업 (Firebase 읽기)'); const b = await doBackup(); if (!b) return; cs = b.clean; m = b.meta }
    if (stop.current) return
    setPhase('2/4 한국어 이름 찾기 (위키데이터)')
    const nm = await doRun('names', runNames, 'names', await load(K('names')) || {}, setNames, {}, cs)
    if (stop.current) return
    setPhase('3/4 데이터 오류 검사')
    const c = await doCheck(cs, m)
    setPhase('4/4 위치 확인 (오픈스트리트맵, 1초에 1건)')
    const lc = await doRun('loc', runLocate, 'loc', await load(K('loc')) || {}, setLoc, { names: nm, onStep: setMsg }, cs)
    if (stop.current) { setPhase(''); return }
    const l = locReport(cs, nm, lc)
    if (l.left) { setMsg(`위치 확인을 못 한 곳이 ${l.left.toLocaleString()}곳 남았습니다. 다시 누르면 그것만 합니다.`); return }
    checkFile(m, c, l)
    setPhase('끝'); setMsg('다 끝났습니다. 검사 결과 파일(atlas-check-날짜.json)을 저장했습니다. 이 파일을 Claude 대화에 올려 주세요.')
  })
  const result = () => download([JSON.stringify({ madeAt: new Date().toISOString(), backupAt: meta?.at, report: rep, nameReport: nr, photoReport: pr, locReport: lr, cities, names, photos, loc })], `atlas-result-${only ? 'test-' : ''}${day()}.json`)

  const lr = useMemo(() => (cities && Object.keys(names).length ? locReport(cities, names, loc) : null), [cities, names, loc])
  const rep = cities && report(cities), nr = cities && nameReport(cities, names), pr = cities && photoReport(cities, photos)
  const nDone = nr ? nr.sure + nr.check + nr.itemOnly + nr.none : 0, pAll = pr ? pr.total - pr.already : 0, pDone = pr ? pr.found + pr.notFound : 0
  // 6번: 하기 전에 지금 데이터로 다시 확인하고, 할 것만 한 뒤 다시 읽어 결과를 보여 준다
  const remove = () => work('remove', async () => {
    const say = setRmMsg
    try {
      say('지금 저장된 목록을 읽는 중')
      const plan = await planRemove(), fplan = await planFix()
      setRm(plan); setFx(fplan)
      const todo = plan.filter(r => r.state === 'todo'), ftodo = fplan.filter(r => r.state === 'todo')
      if (!todo.length && !ftodo.length) return say('할 것이 없습니다 (이미 했거나 저장된 목록에 없음).')
      const lines = [...todo.map(r => `빼기: ${r.city} · ${r.name}`), ...ftodo.map(r => `좌표: ${r.city} · ${r.name}`)]
      if (!confirm(`앱 데이터를 바꿉니다. 빼는 곳은 그 도시 목록에서만 빠집니다.\n\n${lines.join('\n')}`)) return say('취소했습니다.')
      say('바꾸는 중')
      const r1 = await applyRemove(todo, io.exclude), r2 = await applyFix(ftodo, io)
      setRm(plan.map(r => r1.after.find(a => a.id === r.id && a.city === r.city) || r))
      setFx(fplan.map(r => r2.after.find(a => a.id === r.id) || r))
      // 이 브라우저에 남은 앱의 관광지 목록 사본을 지워, 앱에서도 고친 좌표를 다시 받게 한다
      for (const f of r2.after.filter(f => f.state === 'done')) for (const lg of ['ko', 'en', 'ja', 'zh']) try { localStorage.removeItem(`hotspots_${f.city}_${lg}`) } catch {}
      const left = r1.after.filter(r => r.state === 'todo').length + r2.after.filter(r => r.state !== 'done').length
      say(r1.failed.length || r2.failed.length || left ? `하지 못한 곳이 있습니다 (${left}곳). 앱에 로그인돼 있는지 확인하고 다시 누르세요.${r2.failed.length ? ' ' + r2.failed.join(' / ') : ''}` : `${todo.length}곳을 빼고 ${ftodo.length}곳의 좌표를 고쳤습니다. 다시 읽어 확인했습니다.`)
    } catch (e) { say('멈췄습니다: ' + (e.message || e)) }
  })
  // 7번: 이 브라우저에 남은 음식 글로 서버의 빈 음식 칸만 채운다 (이미 있는 글은 안 건드림)
  const fillFood = () => work('food', async () => {
    const say = setFdMsg
    try {
      say('이 브라우저의 음식 글과 서버를 대조하는 중')
      const plan = await planFood(io.get)
      setFd(plan)
      const todo = plan.filter(r => r.state === 'todo')
      if (!plan.length) return say('이 브라우저에 남은 음식 글이 없습니다. 데이터 작업을 하던 크롬에서 눌러 보세요.')
      if (!todo.length) return say(`이 브라우저의 음식 글 ${plan.length}곳은 서버에 이미 다 있습니다.`)
      if (!confirm(`서버의 빈 음식 칸 ${todo.length}곳을 이 브라우저에 남은 글로 채웁니다.\n\n${todo.map(r => r.city).join(', ')}`)) return say('취소했습니다.')
      say('채우는 중')
      const r = await applyFood(todo, io)
      setFd(plan.map(x => r.after.find(a => a.country === x.country && a.city === x.city) || x))
      const done = r.after.filter(x => x.state === 'done').length, left = r.after.filter(x => x.state === 'todo').length
      say(r.failed.length || left ? `채우지 못한 곳이 있습니다 (${left}곳). 앱에 로그인돼 있는지 확인하고 다시 누르세요.${r.failed.length ? ' ' + r.failed.join(' / ') : ''}` : `${done}곳을 채웠습니다.`)
    } catch (e) { say('멈췄습니다: ' + (e.message || e)) }
  })
  // 8번: 미리 준비한 영어 글과 바로잡은 한국어 글 올리기 (AI 없음)
  const putReady = (look) => work(look ? 'look' : 'ready', async () => {
    const say = setRdMsg
    try {
      say('서버의 글을 읽는 중')
      const data = await loadReady()
      const plan = await planReady(data, io.get, (d, t) => setRdProg({ done: d, total: t }))
      setRdProg(null); setRd(plan)
      const todo = plan.filter(r => r.state === 'todo'), skip = plan.filter(r => r.state === 'changed' || r.state === 'missing').length
      const tail = skip ? ` 서버 글이 바뀌었거나 문서가 없는 ${skip}곳은 건드리지 않았습니다.` : ''
      if (!todo.length) return say(`올릴 글이 없습니다.${tail}`)
      if (look) return say(`올릴 수 있는 곳 ${n(todo.length)}곳, 그중 한국어 글도 바로잡는 곳 ${n(todo.filter(r => r.ko).length)}곳. 아직 저장하지 않았습니다.${tail}`)
      if (!confirm(`${n(todo.length)}곳에 영어 글을 올리고, 그중 ${n(todo.filter(r => r.ko).length)}곳은 한국어 글도 바로잡습니다. AI 비용은 없습니다.\n\n바꾸기 전 글은 파일로 먼저 저장됩니다.`)) return say('취소했습니다.')
      download([JSON.stringify(Object.fromEntries(todo.map(r => [r.k, r.old])))], `atlas-글-바꾸기전-${day()}.json`)
      say('올리는 중')
      const r = await applyReady(todo, data, io, { stop: () => stop.current, onProgress: (d, t) => setRdProg({ done: d, total: t }) })
      const m = new Map(r.after.map(x => [x.k, x]))
      setRd(plan.map(x => m.get(x.k) || x))
      const done = r.after.filter(x => x.state === 'done').length, left = r.after.filter(x => x.state === 'todo').length
      say(stop.current ? `멈췄습니다. ${n(done)}곳 올림. 다시 누르면 남은 곳만 합니다.`
        : left ? `${n(done)}곳 올림, 못 올린 곳 ${n(left)}곳. 다시 누르면 못 올린 곳만 합니다. ${r.failed.slice(0, 10).join(' / ')}`
        : `${n(done)}곳을 올렸습니다. 다시 읽어 확인했습니다.${tail}`)
    } catch (e) { say('멈췄습니다: ' + (e.message || e)) }
    finally { setRdProg(null) }
  })
  // 8번: 서버에 저장된 한국어 소개·음식 글을 영어로 옮겨 descEn·foodEn 칸에 저장
  const trPlan = async (say) => {
    say('서버의 소개·음식 글을 읽는 중')
    const plan = await planTr(io.get, 8, (d, t) => setTrProg({ done: d, total: t }))
    setTrProg(null); setTr(plan); return plan
  }
  const trTest = () => work('trtest', async () => {
    const say = setTrMsg
    try {
      const plan = await trPlan(say)
      if (!plan.some(r => r.state === 'todo')) return say(`옮길 글이 없습니다. (${plan.length}곳 모두 옮김)`)
      say('20곳을 시험으로 옮기는 중 (저장 안 함)')
      const s = await sampleTr(plan, ask, 20)
      setTrSample(s)
      say(`시험 ${s.out.length}곳 중 ${s.ok}곳 성공 · 토큰 입력 ${n(s.use.in)} / 출력 ${n(s.use.out)} (호출 ${s.use.calls}번) · 시험 비용 ${usd(costOf(s.use))} · 남은 ${n(s.todo)}곳 전체 어림 ${usd(s.total)}`)
    } catch (e) { say('멈췄습니다: ' + (e.message || e)) }
  })
  const trAll = () => work('trall', async () => {
    const say = setTrMsg
    try {
      const plan = await trPlan(say)
      const todo = plan.filter(r => r.state === 'todo')
      if (!todo.length) return say(`옮길 글이 없습니다. (${plan.length}곳 모두 옮김)`)
      const est = trSample?.per ? `\n\n시험으로 잰 어림 비용: ${usd(trSample.per * todo.length)}` : ''
      if (!confirm(`${todo.length}곳의 소개·음식 글을 AI(Gemini)로 영어로 옮겨 저장합니다. AI 비용이 듭니다.${est}`)) return say('취소했습니다.')
      say('옮기는 중')
      const r = await applyTr(todo, io, ask, { stop: () => stop.current, onProgress: (d, t, u) => setTrProg({ done: d, total: t, use: u }) })
      setTr(plan.map(x => r.after.find(a => a.country === x.country && a.city === x.city) || x))
      const done = r.after.filter(x => x.state === 'done').length, left = r.after.filter(x => x.state === 'todo').length
      const cost = `토큰 입력 ${n(r.use.in)} / 출력 ${n(r.use.out)} · 든 비용 ${usd(costOf(r.use))}`
      say(stop.current ? `멈췄습니다. ${done}곳 옮김 · ${cost}. 다시 누르면 남은 곳만 합니다.`
        : r.failed.length || left ? `${done}곳 옮김, 못 한 곳 ${left}곳 · ${cost}. 다시 누르면 못 한 곳만 합니다.${r.failed.length ? ' ' + r.failed.slice(0, 10).join(' / ') : ''}` : `${done}곳을 옮겨 저장했습니다. 다시 읽어 확인했습니다. · ${cost}`)
    } catch (e) { say('멈췄습니다: ' + (e.message || e)) }
  })
  const Stop = <button className="alt" onClick={() => { stop.current = true; setMsg('지금 하던 것까지만 하고 멈춥니다.') }}>멈추기</button>
  const State = ({ id }) => busy === id || (!busy && msg) ? <div className="state" role="status">{busy === id || !busy ? msg : ''}</div> : null

  return <main>
    <style>{css}</style>
    <h1>ATLAS 데이터 정리</h1>
    <p className="sub">저장된 데이터를 읽기만 하고, 결과는 파일로 받습니다. 앱 데이터는 6·7·8번에서만 바뀝니다.{only ? ` 시험 중: ${only.join(', ')}` : ''}</p>

    <section><h2>0. 한 번에 전체 검사</h2>
      <p>1번 백업(이미 했으면 건너뜀) → 2번 한국어 이름 찾기 → 4번 데이터 오류 검사 → 5번 위치 확인을 차례로 하고, 끝나면 검사 결과 파일을 저장합니다. 몇 시간 걸립니다. 이 탭을 화면에 띄워 둔 채 두세요(최소화하거나 PC가 잠들면 멈춥니다). 멈췄다가 다시 누르면 끝난 것은 건너뛰고 이어서 합니다. 데이터는 바꾸지 않습니다.</p>
      <div className="row">{busy === 'all' ? Stop : <button disabled={!!busy || !!(lr && !lr.left && chk)} onClick={all}>{lr && !lr.left && chk ? '다 끝났습니다' : cities ? '이어서 전체 검사하기' : '전체 검사 시작'}</button>}
        {!busy && chk && lr && !lr.left && <button className="alt" onClick={() => checkFile(meta, chk, lr)}>검사 결과 파일 저장</button>}</div>
      {(busy === 'all' || phase) && <div className="state" role="status">{[phase, msg].filter(Boolean).join(' · ')}</div>}
    </section>

    <section><h2>1. 전체 백업과 검사</h2>
      <p>Firebase에 있는 도시, 관광지, 사진 기록을 모두 읽어 백업 파일로 저장하고, 빠진 곳을 찾습니다.</p>
      <div className="row">{busy === 'backup' ? Stop : <button disabled={!!busy} onClick={backup}>{cities ? '다시 백업하기' : '백업 시작'}</button>}</div>
      {busy === 'backup' && <State id="backup" />}
      {rep && <><Rows rows={[['도시 (이름만 남긴 수도 제외)', n(rep.cities)], ['이름만 남긴 수도', n(rep.nameOnly)], ['목록이 빈 도시', n(rep.empty.length)], ['관광지', n(rep.attractions)], ['사진이 없는 관광지', n(rep.noPhoto.length)], ['사진', n(rep.photos)], ['출처가 적힌 사진', n(rep.licensed)], ['출처가 없는 사진', n(rep.unlicensed)], ['목록에는 없는데 기록에 남은 관광지', n(rep.leftover)], ['좌표가 없는 관광지', n(rep.noCoord)], ['소개글이 없는 도시', n(rep.noDesc.length)], ['관광지 이름의 글자', Object.entries(rep.scripts).map(([k, v]) => `${k} ${n(v)}`).join(', ') || '없음'], ['Firestore 읽기', `${n(meta?.reads)}회`]]} />
        <List title="목록이 빈 도시" items={rep.empty} /><List title="사진이 없는 관광지" items={rep.noPhoto} /><List title="소개글이 없는 도시" items={rep.noDesc} /><List title="한국어가 아닌 언어로 모은 도시" items={rep.otherLang} /></>}
    </section>

    <section><h2>2. 한국어 이름 찾기</h2>
      <p>번역하지 않고, 좌표와 이름이 둘 다 맞는 위키데이터 항목에서 한국에서 쓰는 이름을 가져옵니다.</p>
      <div className="row">{busy === 'names' ? Stop : <button disabled={!!busy || !cities || (nr && nDone >= nr.total)} onClick={runner('names', runNames, 'names', names, setNames, {})}>{nr && nDone && nDone >= nr.total ? '다 찾았습니다' : nDone ? '이어서 찾기' : '이름 찾기 시작'}</button>}</div>
      {nr && (nDone > 0 || busy === 'names') && <><Bar done={nDone} total={nr.total} /><div className="state">{n(nDone)} / {n(nr.total)}</div>
        <Rows rows={[['한국어 이름 확실', n(nr.sure)], ['찾았지만 확인 필요', n(nr.check)], ['같은 곳은 찾았지만 한국어 이름 없음', n(nr.itemOnly)], ['못 찾음', n(nr.none)]]} /></>}
      {!busy && redo.length > 0 && <div className="row" style={{ marginTop: 10 }}><button className="alt" onClick={runRedo}>보완해서 다시 찾기 ({n(redo.length)}곳)</button></div>}
      {log.length > 0 && <details open={!!only}><summary>방금 찾은 이름</summary><pre>{log.join('\n')}</pre></details>}
      {cities && !busy && nDone > 0 && <NamesText cities={cities} names={names} />}
      {cities && !busy && nr && nDone >= nr.total && !redo.length && <><TrText list={translateList(cities, names)} /><EngText list={engCheckList(cities, names)} /></>}
      {busy === 'names' && <State id="names" />}
    </section>

    <section><h2>3. 사진 출처 찾기</h2>
      <p>출처가 없는 사진을 위키미디어 사진과 직접 대조합니다. 같은 사진일 때만 작가와 라이선스를 기록합니다. 2번을 먼저 끝내면 더 많이 찾습니다.</p>
      <div className="row">{busy === 'photos' ? Stop : <button disabled={!!busy || !cities || (pr && pDone >= pAll)} onClick={runner('photos', runPhotos, 'photos', photos, setPhotos, { names })}>{pr && pDone && pDone >= pAll ? '다 찾았습니다' : pDone ? '이어서 찾기' : '출처 찾기 시작'}</button>}</div>
      {pr && (pDone > 0 || busy === 'photos') && <><Bar done={pDone} total={pAll} /><div className="state">{n(pDone)} / {n(pAll)}</div>
        <Rows rows={[['위키미디어 사진으로 확인', n(pr.found)], ['못 찾음 (표시하지 않음)', n(pr.notFound)], ['원래 출처가 있던 사진', n(pr.already)]]} /></>}
      {busy === 'photos' && <State id="photos" />}
    </section>

    <section><h2>4. 데이터 오류 검사</h2>
      <p>관광지 좌표가 소속 도시에서 너무 멀거나 다른 나라 안에 있는 곳, 같은 장소가 두 번 들어간 곳, 숙소·가게처럼 관광지가 아닐 수 있는 곳을 찾습니다. 1번 백업 데이터로 검사하고, 데이터는 바꾸지 않습니다.</p>
      <div className="row"><button disabled={!!busy || !cities} onClick={check}>{chk ? '다시 검사하기' : '검사하기'}</button></div>
      {busy === 'check' && <State id="check" />}
      {chk && <><Rows rows={[['검사한 관광지', n(chk.checked)], ...Object.entries(chk.count).map(([k, v]) => [k, n(v)])]} />
        {chk.noBorder.length > 0 && <p className="state">나라 경계 자료에 없는 나라(작은 나라)는 다른 나라 검사를 건너뜀: {chk.noBorder.join(', ')}</p>}
        <CheckText res={chk} /></>}
    </section>

    <section><h2>5. 위치 확인</h2>
      <p>관광지마다 저장된 좌표가 그곳의 실제 위치가 맞는지 다른 자료와 한 곳씩 대조합니다. 2번에서 위키데이터의 이름과 좌표가 둘 다 맞았던 곳은 확인된 것으로 보고, 나머지는 오픈스트리트맵 지명 검색으로 좌표 근처에 같은 이름이 있는지 봅니다. 근처에 없으면 나라 전체에서 찾아 보고, 저장된 좌표의 주소를 받아 둡니다. 오픈스트리트맵은 1초에 1건만 물을 수 있어 몇 시간 걸립니다. 멈췄다가 이어서 할 수 있고, 데이터는 바꾸지 않습니다.</p>
      <div className="row">{busy === 'loc' ? Stop : <button disabled={!!busy || !lr || !lr.left} onClick={runner('loc', runLocate, 'loc', loc, setLoc, { names, onStep: setMsg })}>{lr && !lr.left ? '다 확인했습니다' : lr && lr.total - lr.left > lr.wiki ? '이어서 확인하기' : '위치 확인 시작'}</button>}</div>
      {busy === 'loc' && <State id="loc" />}
      {lr && <><Bar done={lr.total - lr.left} total={lr.total} /><div className="state">{n(lr.total - lr.left)} / {n(lr.total)}</div>
        <Rows rows={[['확인할 관광지', n(lr.total)], ['위키데이터로 확인', n(lr.wiki)], ['오픈스트리트맵으로 확인', n(lr.osm)], ['다른 곳에 같은 이름이 있음', n(lr.far)], ['못 찾음', n(lr.none)], ['남은 곳', n(lr.left)]]} />
        {lr.rows.length > 0 && !busy && <LocText res={lr} />}
        {!busy && <NeedEnText rows={needEnglish(cities, names)} />}
        <p className="state">지명 자료: © OpenStreetMap contributors, 위키데이터</p></>}
    </section>

    <section><h2>6. 확인된 관광지 빼기·좌표 고치기</h2>
      <p>위치 확인 뒤 정한 대로, 빼기로 한 곳(좌표가 엉뚱한 곳, 같은 곳이 두 번 든 곳의 한쪽, 옮겨 간 곳, 숙소·행사장, 투어 업체)은 앱의 영구 제외 버튼과 똑같이 그 도시 목록에서만 빼고, 좌표가 관광지 본체가 아닌 곳은 좌표를 고칩니다. 다른 도시 목록과 사진은 그대로입니다. 이미 한 것은 건너뜁니다. 이 단계만 앱 데이터를 바꾸며, 앱에 로그인한 크롬에서만 됩니다.</p>
      <h3 style={{ fontSize: 15, margin: '12px 0 0' }}>빼기 {REMOVE.length}곳</h3>
      <table><tbody>{(rm || REMOVE).map(r => <tr key={r.city + r.id}><td>{r.city} · {r.name}<div className="state" style={{ margin: 0 }}>{r.why}</div></td><td>{r.state ? RM_STATE[r.state] : ''}</td></tr>)}</tbody></table>
      <h3 style={{ fontSize: 15, margin: '12px 0 0' }}>좌표 고치기 {FIX.length}곳</h3>
      <table><tbody>{(fx || FIX).map(r => <tr key={r.id}><td>{r.city} · {r.name}<div className="state" style={{ margin: 0 }}>{r.why}<br />{r.from.join(', ')} → {r.to.join(', ')}</div></td><td>{r.state ? FIX_STATE[r.state] : ''}</td></tr>)}</tbody></table>
      <div className="row"><button disabled={!!busy || !user} onClick={remove}>{`빼기 ${REMOVE.length}곳 · 좌표 ${FIX.length}곳 고치기`}</button>
        <span className="state" style={{ margin: 0 }}>{user === undefined ? '로그인 확인 중' : user ? `로그인: ${user.email || '로그인됨'}` : '로그인 안 됨 — 같은 크롬에서 앱에 로그인한 뒤 이 페이지를 새로 고치세요'}</span></div>
      {rmMsg && <div className="state" role="status">{rmMsg}</div>}
    </section>

    <section><h2>7. 비어 있는 음식 글 채우기</h2>
      <p>데이터 작업을 하던 크롬에서 누르세요. 앱은 도시를 열 때 음식 글을 미리 만들어 그 브라우저에만 저장했고, '추출'은 음식 탭을 열어 둔 글만 서버에 올려서, 음식 탭을 안 열고 추출한 도시는 서버 음식 칸이 비어 있습니다. 이 브라우저에 남은 글 중 서버 음식 칸이 빈 도시 것만 올리고, 이미 있는 글은 건드리지 않습니다. 새로 만들지 않으므로 AI 비용은 없습니다.</p>
      <div className="row"><button disabled={!!busy || !user} onClick={fillFood}>이 브라우저에서 찾아 채우기</button>
        <span className="state" style={{ margin: 0 }}>{user === undefined ? '로그인 확인 중' : user ? `로그인: ${user.email || '로그인됨'}` : '로그인 안 됨 — 같은 크롬에서 앱에 로그인한 뒤 이 페이지를 새로 고치세요'}</span></div>
      {fdMsg && <div className="state" role="status">{fdMsg}</div>}
      {fd && fd.length > 0 && <table><tbody>{fd.map(r => <tr key={r.country + r.city}><td>{r.city}</td><td>{FOOD_STATE[r.state] || ''}</td></tr>)}</tbody></table>}
    </section>

    <section><h2>8. 소개·음식 글 영어로 옮기기</h2>
      <p>미리 번역하고 검토해 둔 영어 글을 올리고, 틀린 한국어 글도 함께 바로잡습니다. AI를 부르지 않으므로 비용이 없습니다. 서버의 한국어 글이 번역할 때와 달라진 도시는 건드리지 않습니다.</p>
      <div className="row">{busy === 'ready' ? Stop : <button disabled={!!busy || !user} onClick={() => putReady()}>준비된 글 올리기 (AI 없음)</button>}
        <button className="alt" disabled={!!busy} onClick={() => putReady(true)}>확인만 (저장 안 함)</button>
        <span className="state" style={{ margin: 0 }}>{user === undefined ? '로그인 확인 중' : user ? `로그인: ${user.email || '로그인됨'}` : '로그인 안 됨 — 같은 크롬에서 앱에 로그인한 뒤 이 페이지를 새로 고치세요'}</span></div>
      {rdProg && <><Bar done={rdProg.done} total={rdProg.total} /><div className="state">{n(rdProg.done)} / {n(rdProg.total)}</div></>}
      {rdMsg && <div className="state" role="status" data-ready-msg>{rdMsg}</div>}
      {rd && <Rows rows={Object.keys(RD_STATE).map(s => [RD_STATE[s], n(rd.filter(r => r.state === s).length)])} />}
      {rd && <List title="건드리지 않은 곳" items={rd.filter(r => r.state === 'changed' || r.state === 'missing').map(r => `${r.k} — ${RD_STATE[r.state]}`)} />}
      <p style={{ marginTop: 20 }}><b>AI로 옮기기</b> — 위에서 올린 뒤에도 남은 글이 있을 때만 쓰세요.</p>
      <p>서버에 저장된 한국어 도시 소개·음식 글을 AI(Gemini)로 영어로 옮겨 같은 도시 문서에 따로 저장합니다(한국어 글은 그대로). 영어 화면은 이 글을 보여 줍니다. 먼저 시험(20곳, 저장 안 함)으로 비용과 번역을 확인한 뒤 전체를 누르세요. 전체는 AI 비용이 들고, 멈췄다가 다시 누르면 남은 곳만 합니다. 나중에 한국어 글을 고치면 그 도시는 다시 옮길 대상이 됩니다.</p>
      <div className="row"><button className="alt" disabled={!!busy} onClick={trTest}>시험 20곳 (저장 안 함)</button>
        {busy === 'trall' ? Stop : <button disabled={!!busy || !user} onClick={trAll}>전체 옮겨 저장</button>}
        <span className="state" style={{ margin: 0 }}>{user === undefined ? '로그인 확인 중' : user ? `로그인: ${user.email || '로그인됨'}` : '전체는 로그인해야 합니다 — 같은 크롬에서 앱에 로그인한 뒤 새로 고치세요'}</span></div>
      {trProg && <><Bar done={trProg.done} total={trProg.total} /><div className="state">{n(trProg.done)} / {n(trProg.total)}{trProg.use ? ` · 지금까지 ${usd(costOf(trProg.use))}` : ''}</div></>}
      {trMsg && <div className="state" role="status">{trMsg}</div>}
      {tr && <Rows rows={[['옮길 곳', n(tr.filter(r => r.state === 'todo').length)], ['옮긴 곳', n(tr.filter(r => r.state === 'done' || r.state === 'has').length)]]} />}
      {trSample && <details><summary>시험 결과 {trSample.out.length}곳</summary><pre data-tr-sample>{trSample.out.map(({ r, t, err }) => [`■ ${r.city} (${r.country})`, err ? '실패: ' + err : [
        r.src.desc && `[소개] ${r.src.desc}\n→ ${t.descEn}`,
        r.src.food && `[음식] ${r.src.food.intro}\n→ ${t.foodEn.intro}\n` + r.src.food.dishes.map((d, i) => `  - ${d.name} → ${t.foodEn.dishes[i].name}\n    ${t.foodEn.dishes[i].desc}`).join('\n')].filter(Boolean).join('\n')].join('\n')).join('\n\n')}</pre></details>}
      {tr && tr.some(r => r.state === 'todo' || r.state === 'done') && <details><summary>도시별 상태</summary><table><tbody>{tr.filter(r => r.state !== 'has').map(r => <tr key={r.country + r.city}><td>{r.city}</td><td>{TR_STATE[r.state] || ''}</td></tr>)}</tbody></table></details>}
    </section>

    <section><h2>결과 파일</h2>
      <p>중간에 저장해도 됩니다. 이 파일을 Claude 대화에 올리면 됩니다.</p>
      <div className="row"><button disabled={!cities} onClick={result}>결과 파일 저장</button></div>
      {!busy && <State id="" />}
      {errs.length > 0 && <details><summary className="err">연결 문제 {errs.length}</summary><pre>{errs.join('\n')}</pre></details>}
    </section>
  </main>
}
createRoot(document.getElementById('root')).render(<App />)
