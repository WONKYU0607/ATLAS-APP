// 땅 높이: 도시에 들어갈 때 주변 약 23km 를 한 번만 받아 다듬어 쓴다 (화면·충돌·지도 계산이 모두 같은 값을 쓴다)
const C = 40075016.686, K = 3, PX = 256
const merc = (lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2
export const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
// 가까운 곳은 촘촘한 지도, 그 바깥 약 90km 까지는 성긴 지도
export async function loadDem(o, url = DEM_URL) { const [d, f] = await Promise.all([part(o, url, 12), part(o, url, 10)]); if (!d.ok) return f; if (f.ok) d.far = f; return d }
async function part(o, url, Z) {
  const S = 2 ** Z, mx = o.lng / 360 + .5, my = merc(o.lat), k = C * Math.cos(o.lat * Math.PI / 180), tx = Math.floor(mx * S) - 1, ty = Math.floor(my * S) - 1, N = PX * K
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); let ok = 0
  await Promise.all(Array.from({ length: K * K }, async (_, i) => { const a = i % K, b = Math.floor(i / K); for (let n = 0; n < 3; n++) { try { const r = await fetch(url.replace('{z}', Z).replace('{x}', ((tx + a) % S + S) % S).replace('{y}', ty + b)); if (!r.ok) throw 0; const m = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); g.drawImage(m, a * PX, b * PX); ok++; return } catch { await new Promise(q => setTimeout(q, 400)) } } }))
  const st = k / S / PX, d = { N, st, x0: (tx / S - mx) * k, z0: (ty / S - my) * k, h: new Float32Array(N * N), m: new Float32Array(N * N), ok }
  if (ok < K * K) { if (!ok) return d }
  const p = g.getImageData(0, 0, N, N).data; let h = new Float32Array(N * N); for (let i = 0; i < N * N; i++) { const v = p[i * 4 + 3] ? p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768 : 0; h[i] = v < -400 ? 0 : v }
  // 위성 높이에는 건물 높이가 섞여 있어서, 좁게 솟은 것을 깎고 부드럽게 만든다
  const pass = (s, r, f) => { const t = new Float32Array(N * N), u = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = s[y * N + x]; for (let q = -r; q <= r; q++) v = f(v, s[y * N + Math.max(0, Math.min(N - 1, x + q))]); t[y * N + x] = v } for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = t[y * N + x]; for (let q = -r; q <= r; q++) v = f(v, t[Math.max(0, Math.min(N - 1, y + q)) * N + x]); u[y * N + x] = v } return u }
  const blur = (s, w) => { const r = w.length - 1, go = (a, dx, dy) => { const t = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, c = 0; for (let q = -r; q <= r; q++) { const e = w[Math.abs(q)]; v += e * a[Math.max(0, Math.min(N - 1, y + q * dy)) * N + Math.max(0, Math.min(N - 1, x + q * dx))]; c += e } t[y * N + x] = v / c } return t }; return go(go(s, 1, 0), 0, 1) }
  const open = pass(pass(h, 2, Math.min), 2, Math.max); const top = pass(open, 4, Math.max), low = pass(open, 4, Math.min); // 산에서는 봉우리를 깎지 않는다
  for (let i = 0; i < N * N; i++) { const k = Math.min(1, Math.max(0, (top[i] - low[i] - 45) / 45)); open[i] += (h[i] - open[i]) * k * k * (3 - 2 * k) }
  h = blur(open, Z > 11 ? [1, .75, .32, .08] : [1, .3]); d.h = h; d.m = blur(pass(h, 4, Math.max), [1, .9, .7, .45, .2]); return d
}
// 부드러운 곡면 보간 (이차 B-스플라인)
export function sampler(d, key = 'h') { const a = one(d, key); if (!d.far) return a; const b = one(d.far, key), { N, st, x0, z0 } = d, E = 16; return (x, z) => { const u = (x - x0) / st, v = (z - z0) / st, e = (Math.min(u, v, N - u, N - v) - 3) / E; return e >= 1 ? a(x, z) : e <= 0 ? b(x, z) : a(x, z) * e + b(x, z) * (1 - e) } }
function one(d, key) { const { N, st, x0, z0 } = d, h = d[key]; return (x, z) => { const u = (x - x0) / st - .5, v = (z - z0) / st - .5, i = Math.round(u), j = Math.round(v), a = u - i, b = v - j; if (i < 1 || j < 1 || i > N - 2 || j > N - 2) return h[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))]; const a0 = .5 * (.5 - a) * (.5 - a), a1 = .75 - a * a, a2 = .5 * (.5 + a) * (.5 + a), b0 = .5 * (.5 - b) * (.5 - b), b1 = .75 - b * b, b2 = .5 * (.5 + b) * (.5 + b), q = j * N + i; return b0 * (a0 * h[q - N - 1] + a1 * h[q - N] + a2 * h[q - N + 1]) + b1 * (a0 * h[q - 1] + a1 * h[q] + a2 * h[q + 1]) + b2 * (a0 * h[q + N - 1] + a1 * h[q + N] + a2 * h[q + N + 1]) } }
