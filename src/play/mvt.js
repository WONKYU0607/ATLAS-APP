// 벡터 지도 조각(MVT) 읽기 — 필요한 층만
const td = new TextDecoder()
export function readTile(buf, want) {
  const b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let p = 0
  const vi = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128 } while (c > 127); return r }
  const skip = (w) => { if (w === 0) vi(); else if (w === 1) p += 8; else if (w === 2) { const n = vi(); p += n } else if (w === 5) p += 4; else throw new Error('bad tile') }
  const out = {}
  while (p < b.length) {
    const t = vi()
    if (t !== 26) { skip(t & 7); continue }
    const end = vi() + p; let name = '', extent = 4096; const keys = [], vals = [], feats = []
    while (p < end) {
      const f = vi(), n = f >> 3, w = f & 7
      if (n === 1) { const l = vi(); name = td.decode(b.subarray(p, p + l)); p += l }
      else if (n === 2) { const l = vi(); feats.push([p, p + l]); p += l }
      else if (n === 3) { const l = vi(); keys.push(td.decode(b.subarray(p, p + l))); p += l }
      else if (n === 4) {
        const e = vi() + p; let v = null
        while (p < e) { const g = vi(), k = g >> 3
          if (k === 1) { const l = vi(); v = td.decode(b.subarray(p, p + l)); p += l }
          else if (k === 2) { v = dv.getFloat32(p, true); p += 4 } else if (k === 3) { v = dv.getFloat64(p, true); p += 8 }
          else if (k === 4 || k === 5) v = vi(); else if (k === 6) { const q = vi(); v = q % 2 ? -(q + 1) / 2 : q / 2 } else if (k === 7) v = !!vi(); else skip(g & 7) }
        vals.push(v)
      } else if (n === 5) extent = vi(); else skip(w)
    }
    if (want.includes(name)) out[name] = { extent, list: feats.map(([s, e]) => {
      const o = { type: 0, tags: {}, geom: [] }; p = s
      while (p < e) { const f = vi(), n = f >> 3
        if (n === 2) { const q = vi() + p; while (p < q) { const k = vi(), v = vi(); o.tags[keys[k]] = vals[v] } }
        else if (n === 3) o.type = vi()
        else if (n === 4) { const q = vi() + p; let x = 0, y = 0, cur = null
          while (p < q) { const c = vi(), id = c & 7; let k = c >> 3
            if (id === 7) { if (cur) cur.closed = true; continue }
            while (k--) { const dx = vi(), dy = vi(); x += dx % 2 ? -(dx + 1) / 2 : dx / 2; y += dy % 2 ? -(dy + 1) / 2 : dy / 2; if (id === 1) { cur = [[x, y]]; o.geom.push(cur) } else cur.push([x, y]) } } }
        else skip(f & 7) }
      return o }) }
    p = end
  }
  return out
}
