// 진행 상황 저장 (IndexedDB). 앱이 쓰는 localStorage 는 거의 차 있어서 쓰지 않는다
const open = () => new Promise((ok, no) => {
  const q = indexedDB.open('atlas-tools', 1)
  q.onupgradeneeded = () => q.result.createObjectStore('kv')
  q.onsuccess = () => ok(q.result)
  q.onerror = () => no(q.error)
})
let db
const run = async (mode, fn) => {
  db ||= await open()
  return new Promise((ok, no) => {
    const tx = db.transaction('kv', mode), q = fn(tx.objectStore('kv'))
    tx.oncomplete = () => ok(q.result)
    tx.onerror = tx.onabort = () => no(tx.error)
  })
}
export const load = (key) => run('readonly', s => s.get(key))
export const save = (key, val) => run('readwrite', s => s.put(val, key))

export const download = (parts, name) => {
  const url = URL.createObjectURL(new Blob(parts, { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
