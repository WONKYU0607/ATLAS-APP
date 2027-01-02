// 그래픽 카드에 맞춰 그리는 방식을 정한다. 내장 그래픽은 후처리 없이 화면에 바로 그린다 (화면 전체를 여러 번 읽고 쓰는 일이 가장 느리다)
import * as T from 'three'
const name = (() => { try { const g = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n } catch { return '' } })()
const ask = new URLSearchParams(location.search).get('gfx'), strong = /RTX|GTX 1[06][6-9]0|GTX 10[78]0|Radeon RX|Apple M\d/i.test(name)
export const GPU = name, FULL = ask ? ask === 'full' : strong, LITE = !FULL
// 셰이더에서 쓰는 표시
export const DEF = LITE ? '\n#define LITE\n' : ''
// 안개를 색 변환보다 먼저 섞는다. 화면에 바로 그릴 때와 후처리를 거칠 때의 색이 같아진다
for (const k of Object.keys(T.ShaderLib)) { const s = T.ShaderLib[k]; if (!s.fragmentShader?.includes('#include <tonemapping_fragment>') || !s.fragmentShader.includes('#include <fog_fragment>')) continue; s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '#include <fog_fragment>\n#include <tonemapping_fragment>') }
// 색 변환: 거듭제곱 계산을 줄인 같은 색감. 결과가 이미 화면용 값이라 뒤따르는 sRGB 변환을 건너뛴다 (AgX 뒤에 대비와 색을 조금 되살린 것)
const mul = (a, b) => { const o = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]); return o }, m3 = (a) => `mat3(${a.map(v => v.toFixed(7)).join()})`
const IN = mul([.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859], [.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956])
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping(vec3 color){vec3 c=${m3(IN)}*(color*toneMappingExposure);c=clamp(log2(max(c,1e-10))*.0606061+.7559957,0.,1.);c=agxDefaultContrastApprox(c);c=max(vec3(0.),${m3([1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405])}*c);c=sqrt(clamp(LINEAR_REC2020_TO_LINEAR_SRGB*(c*c),0.,1.));float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.20);c=mix(c,c*c*(3.-2.*c),.48);c*=mix(vec3(.975,1.,1.04),vec3(1.03,1.,.965),smoothstep(0.,.9,l));return clamp(c,0.,1.);}`)
T.ShaderChunk.colorspace_fragment = `#ifndef TONE_MAPPING\n${T.ShaderChunk.colorspace_fragment}\n#endif`
// 그림자 가장자리: 내장 그래픽에서는 점을 돌려 가며 다섯 번 읽는 대신 두 번만 읽는다 (한 번에 이웃 네 점을 섞어 읽으므로 가장자리는 여전히 부드럽다)
if (LITE) { const k = T.ShaderChunk.shadowmap_pars_fragment, a = k.indexOf('float phi = interleaved'), b = k.indexOf(') * 0.2;', a); if (a > 0 && b > 0) T.ShaderChunk.shadowmap_pars_fragment = k.slice(0, a) + 'vec2 o2 = vec2( .42, .31 ) * radius; shadow = ( texture( shadowMap, vec3( shadowCoord.xy + o2, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - o2, shadowCoord.z ) ) ) * .5;' + k.slice(b + 8) }
// 하늘에서 오는 그늘 빛은 미리 구워 둔 값(LightProbe)만 쓴다. 기본값은 모든 점에서 하늘 사진을 여러 번 읽어 같은 빛을 또 구하므로 몹시 느리다
T.ShaderChunk.lights_fragment_maps = T.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
