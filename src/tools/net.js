// 공통 네트워크: 재시도 + 동시 실행 수 제한
// cache:'no-store' 는 서비스워커(public/sw.js)가 이 페이지의 대량 요청을 폰·PC에 쌓아 두지 않게 하는 표시이기도 하다
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

export const get = async (url, { as = 'json', tries = 5, init = {} } = {}) => {
  let last
  for (let i = 0; i < tries; i++) {
    let r
    try { r = await fetch(url, { cache: 'no-store', ...init }) }
    catch (e) { last = e; await sleep(800 * 2 ** i); continue }           // 연결 끊김
    if (r.ok) return as === 'json' ? r.json() : r.blob()
    last = Object.assign(new Error(`HTTP ${r.status}`), { status: r.status })
    if (r.status !== 429 && r.status < 500) throw last                    // 404·403 은 다시 해도 같다
    await sleep(Math.max(Number(r.headers.get('retry-after')) * 1000 || 0, 1000 * 2 ** i))
  }
  throw last
}

// items 를 size 개씩 동시에 처리. stop() 이 true 면 새로 시작하지 않는다
export const pool = async (items, size, work, stop = () => false) => {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length && !stop()) { const n = i++; await work(items[n], n) }
  }))
}
