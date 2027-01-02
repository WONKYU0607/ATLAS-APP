// 도시마다 다른 거리 모습: 차종·차 색, 길 종류별 교통량, 보행자 수와 옷차림
const mixOf = (l) => { let s = 0; const c = l.map(([v, w]) => [v, s += w]); return (r) => c.find(q => r * s <= q[1])[0] }
// car·walk: 도시 전체 보정값. 서울은 걷는 사람이 많고, 로스앤젤레스는 차가 많고 걷는 사람은 관광지·바닷가에 몰린다
export const LIFE = {
  kr: { car: 1.05, walk: 1.1, kind: mixOf([['sedan', 33], ['suv', 30], ['compact', 11], ['taxi', 10], ['porter', 8], ['van', 6], ['bus', 5], ['box', 2]]), paint: mixOf([[0xe9e9e6, 34], [0x111316, 21], [0x8d9296, 17], [0x54595d, 12], [0xc3c6c8, 5], [0x1c2c48, 4], [0x6d1512, 3], [0x3a4a3c, 2], [0xb7ab95, 2]]), taxi: [0xcf6a24, 0xcf6a24, 0xb9bdc0, 0xe6e6e2], bus: [0x2359a8, 0x2359a8, 0x3b8542, 0xb02a22], truck: [0x2a59a0, 0xe4e4e0, 0xe4e4e0], box: [0xe4e4e0, 0x2a59a0] },
  us: { car: 1.15, walk: .42, kind: mixOf([['suv', 34], ['sedan', 30], ['pickup', 18], ['van', 7], ['compact', 5], ['box', 3], ['bus', 2], ['taxi', 1]]), paint: mixOf([[0xe6e6e3, 26], [0x101214, 23], [0x8a8f93, 17], [0x4f5458, 13], [0x1d3a68, 8], [0x8e1a14, 8], [0xb9a98a, 3], [0x2f4a3a, 2]]), taxi: [0xd9a514], bus: [0xd05a1e, 0xd05a1e, 0xc9ccce], truck: [0xe4e4e0], box: [0xe4e4e0, 0xd9a514] } }
LIFE.eu = { ...LIFE.us, car: .8, walk: 1 }
// 차로 1km 에 있는 차 (길 등급별), 보도 1km 에 있는 사람
const CARS = { 6: 20, 5: 19, 4: 15, 3: 9, 2: 3.2 }, WALK = { 6: 0, 5: 62, 4: 62, 3: 50, 2: 26 }
export const carsOn = (e) => e.len / 1000 * Math.max(1, Math.round(e.h / 3.2)) * (e.ow ? 1 : 2) * (CARS[e.g] || 0)
export const walkOn = (e) => e.sw >= 1.2 && !e.br ? e.len / 1000 * 2 * (WALK[e.g] || 0) : 0
// 리뷰가 많은 관광지일수록 붐빈다 (천 개 = 한산, 십만 개 = 가득)
export const fame = (p) => p.n ? Math.max(.12, Math.min(1, (Math.log10(p.n) - 3) / 2)) : .25
