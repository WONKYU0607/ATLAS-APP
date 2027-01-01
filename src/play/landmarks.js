import * as T from 'three'
import { loft, limb, mat, add, canvasTex } from './util.js'
// 알아볼 수 있게 따로 만든 명소. minH: 지도 건물 중 이 높이 이상이면 빼고 그 자리에 세운다
export const MARKS = [{ id: 'lotte', lat: 37.5126, lng: 127.1026, r: 130, minH: 180, half: 33 }]
export function buildMark(id) { const g = new T.Group()
  if (id === 'lotte') { const H = 555, tex = canvasTex(256, 256, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#b9cfdb'); q.addColorStop(1, '#a9c0ce'); c.fillStyle = q; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(60,92,112,.55)'; c.fillRect(0, i * 32 + 20, w, 9); c.fillStyle = 'rgba(245,250,252,.5)'; c.fillRect(0, i * 32, w, 3) } for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(240,246,248,.85)'; c.fillRect(i * 32, 0, 5, h) } }, [14, 21])
    const M = new T.MeshStandardMaterial({ map: tex, roughness: .22, metalness: .45, side: T.DoubleSide }), W = mat(0xeef2f3, { roughness: .4 }), D = new T.MeshStandardMaterial({ color: 0x35505f, roughness: .15, metalness: .5 })
    const w = (y) => { const t = y / H; return 34 * (1 - .18 * t - .50 * t * t) }
    const st = []; for (let y = 0; y <= 490; y += 35) st.push([y, -w(y), w(y), w(y), 0]); add(g, loft(st, 4.2, { up: 1, N: 40, M: 48 }), M)
    for (const s of [1, -1]) { add(g, limb(Array.from({ length: 12 }, (_, i) => { const y = i / 11 * 486; return [0, y, s * (w(y) + .1)] }), [3.2, 2.6, 1.6], { open: 1, sz: .35, n: 40 }), D)
      // 꼭대기: 둘로 갈라진 왕관
      add(g, loft([[486, 1.6, w(486), w(486), 0], [505, 3, w(505) + .4, w(505), 0], [525, 4.6, w(525) + .2, w(525) * .86, 0], [543, 6.4, w(543) - .6, w(543) * .6, 0], [H, 8, w(H) - 1.2, w(H) * .3, 0]], 3.6, { up: 1, N: 30, M: 36 }).rotateY(s > 0 ? 0 : Math.PI), M) }
    for (const y of [500, 515]) add(g, new T.CylinderGeometry(w(y) * .8, w(y) * .8, 1.2, 24), W, 0, y, 0) }
  return g }
