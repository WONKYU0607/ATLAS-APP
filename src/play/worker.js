import { buildTile, transfers } from './gen.js'
const wait = (ms) => new Promise(r => setTimeout(r, ms))
let dem = null
self.onmessage = async ({ data: m }) => {
  if (m.dem) { dem = m.dem; return }
  const url = m.url.replace('{z}', m.Z).replace('{x}', m.X).replace('{y}', m.Y)
  let buf = null, err = ''
  for (let i = 0; i < 4 && buf === null; i++) {
    try { const r = await fetch(url); if (r.status === 404 || r.status === 204) buf = new ArrayBuffer(0); else if (!r.ok) throw new Error('HTTP ' + r.status); else buf = await r.arrayBuffer() } catch (e) { err = String(e.message || e); await wait(600 * (i + 1)) }
  }
  if (buf === null) return self.postMessage({ id: m.id, err })
  try { const t = performance.now(), o = buildTile(buf, m.Z, m.X, m.Y, m.origin, m.style, m.marks, dem); o.stat.ms = Math.round(performance.now() - t); o.stat.kb = Math.round(buf.byteLength / 1024); self.postMessage({ id: m.id, o }, transfers(o)) } catch (e) { self.postMessage({ id: m.id, err: String(e.stack || e) }) }
}
