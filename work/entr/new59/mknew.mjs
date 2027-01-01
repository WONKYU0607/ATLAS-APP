import fs from 'fs'
import { COUNTRY_CITIES } from '/home/claude/app-main/src/data/countryCities.js'
const F='/home/claude/app-main/public/tools-data/city-en.json', data=JSON.parse(fs.readFileSync(F)), T=JSON.parse(fs.readFileSync('/home/claude/t/new/new.json'))
for (const k in data) if (data[k].new) delete data[k]
const pre=JSON.parse(fs.readFileSync('/home/claude/t/pre.json'))
const keys=c=>Object.entries(COUNTRY_CITIES).filter(([,v])=>v.some(x=>x.name===c)).map(x=>x[0])
const have=new Set(Object.keys(data)), miss=[]
for (const [ct,v] of Object.entries(COUNTRY_CITIES)) for (const c of v) if (!have.has(ct+'/'+c.name)) miss.push(ct+'/'+c.name)
const byCity={}
for (const k in T){const c=k.slice(k.indexOf('/')+1),t=T[k];byCity[c]={d:t.D[1],f:{intro:t.I[1],dishes:t.x.map(a=>({name:a[1],desc:a[3]}))},n:t.x.length,new:{name:c,desc:t.D[0],food:{intro:t.I[0],dishes:t.x.map(a=>({name:a[0],desc:a[2]}))}}}}
const mostar={intro:"모스타르의 음식 문화는 오스만 제국의 오랜 영향과 발칸 지역의 풍부한 식재료가 어우러져 풍성하고 다채로운 맛을 자랑합니다. 이곳의 음식은 단순하지만 정성이 담겨 있으며, 지역 주민들의 삶과 역사를 고스란히 담고 있습니다.",dishes:[["체바피 (Ćevapi)","체바피는 다진 소고기와 양고기를 섞어 만든 작은 소시지로, 발칸 지역 전역에서 사랑받는 대표적인 음식입니다. 오스만 제국 시대부터 전해 내려온 전통적인 조리법으로, 숯불에 구워내 풍미를 더합니다. 빵과 함께 곁들여 먹으며, 양파와 함께 먹으면 그 맛이 더욱 풍부해집니다. 부드러우면서도 육즙이 풍부하고, 숯불 향이 은은하게 배어나는 것이 특징입니다."],["보스니아 팟 (Bosanski Lonac)","보스니아 팟은 다양한 종류의 고기와 채소를 오랜 시간 뭉근하게 끓여 만든 스튜입니다. 각 가정마다 조금씩 다른 재료를 사용하여 개성을 더합니다. 풍부한 육수와 부드럽게 익은 고기, 채소의 조화가 일품이며, 깊고 진한 맛이 특징입니다. 든든하고 영양가가 높아 추운 날씨에 특히 인기가 많습니다."],["부렉 (Burek)","부렉은 얇은 페이스트리 반죽에 다진 고기를 채워 구운 파이입니다. 치즈나 시금치를 넣은 것은 따로 부르는 이름이 있습니다. 오스만 제국 시대부터 전해 내려온 전통적인 음식으로, 아침 식사나 간식으로 즐겨 먹습니다. 바삭한 페이스트리와 속 재료의 조화가 뛰어나며, 고소하고 풍부한 맛이 특징입니다."]].map(([name,desc])=>({name,desc}))}
for (const k of ['Dominican Rep./푼타카나','Bosnia and Herz./사라예보','Bosnia and Herz./모스타르']){const c=k.slice(k.indexOf('/')+1),s=pre.src[k],e=data[k];if(e.ko)throw k;const fd=s.food||mostar;byCity[c]={d:e.d,f:e.f,n:e.n,new:{name:c,desc:s.desc,food:{intro:fd.intro,dishes:fd.dishes.map(x=>({name:x.name,desc:x.desc}))}}};if(fd.dishes.length!==e.n)throw 'n '+k}
let n=0;for(const k of miss){const c=k.slice(k.indexOf('/')+1);if(!byCity[c])throw 'no text '+k;data[k]=byCity[c];n++}
for(const c in byCity)for(const ct of keys(c))if(!data[ct+'/'+c])throw 'left '+ct+c
for(const k in T)if(!data[k]?.new)throw 'bad key '+k
fs.writeFileSync(F,JSON.stringify(data));console.log('new',n,'total',Object.keys(data).length)
