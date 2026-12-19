// 사진 대조용 중계: 브라우저는 다른 사이트 사진의 픽셀을 직접 못 읽어서 서버가 대신 받아 준다
// 우리 사진 저장소(관광지 사진)와 위키미디어 사진만 허용
const OK = [
  /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/atlas-travel-7a977\.firebasestorage\.app\/o\/attractions%2F[^?#]+(\?[^#]*)?$/,
  /^https:\/\/upload\.wikimedia\.org\/wikipedia\/[^?#]+$/,
]
export default async function handler(req, res) {
  const u = String(req.query.u || '')
  if (req.method !== 'GET' || !OK.some(re => re.test(u))) return res.status(400).json({ error: 'not allowed' })
  try {
    const r = await fetch(u, { redirect: 'error', headers: { 'User-Agent': 'ATLAS-photo-credit-check/1.0 (https://atlas-app-kappa.vercel.app)' } })
    const type = r.headers.get('content-type') || ''
    if (!r.ok) return res.status(r.status === 429 ? 429 : r.status === 404 ? 404 : 502).json({ error: `upstream ${r.status}` })
    if (!/^image\//.test(type)) return res.status(415).json({ error: 'not an image' })
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length > 4_000_000) return res.status(413).json({ error: 'too large' })
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).send(buf)
  } catch { return res.status(502).json({ error: 'fetch failed' }) }
}
