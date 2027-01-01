import fs from 'fs'
import { fixKo, srcOf, hashOf, noLocal, LOCAL, judge, planReady, applyReady } from './bb.mjs'
const F='/home/claude/app-main/public/tools-data/city-en.json',R=JSON.parse(fs.readFileSync('before.json')),pre=JSON.parse(fs.readFileSync('/home/claude/t/pre.json')).src
const X={'Andorra/안도라라벨랴':{2:['에스쿠델라 (Escudella)']},'Iran/야즈드':{2:['숄리 (Shooli)']},'Japan/시즈오카':{0:['시즈오카 오뎅'],1:['사쿠라 새우'],2:['장어'],3:['시즈오카 차'],4:['지역 술']}}
const sub=(k,i,a,b)=>{const c=R[k],d=(c.ko?.x?.[i]?.[1])||pre[k].food.dishes[i].desc;if(!d.includes(a))throw k+a;X[k]={...X[k],[i]:[c.ko?.x?.[i]?.[0]||null,d.replace(a,b)]}}
const idx=(k,a)=>pre[k].food.dishes.findIndex((d,i)=>(R[k].ko?.x?.[i]?.[1]||d.desc).includes(a))
sub('Taiwan/타이난',0,'홍이성(洪芋頭)이 작은 수레에서 팔기','홍위터우가 멜대에 지고 다니며 팔기')
for(const k of ['China/베이징','Peru/리마'])sub(k,idx(k,'국주(國酒)'),'국주(國酒)','국민 술')
const old={};let koN=0,enN=0;const diff=[]
for(const[k,c]of Object.entries(R)){if(c.new)continue
  const d={desc:pre[k].desc,food:pre[k].food||undefined};const cur={...d};const k0=c.ko
  if(k0?.d)cur.desc=k0.d;if(d.food&&(k0?.i||k0?.x))cur.food={...d.food,...(k0.i?{intro:k0.i}:{}),dishes:d.food.dishes.map((x,i)=>{const p=k0.x?.[i];return p?{name:p[0]||x.name,desc:p[1]||x.desc}:x})}
  const curEn={d:c.d,f:structuredClone(c.f)};old[k]={cur,curEn}
  if(c.h&&!c.h.includes(hashOf(srcOf(cur))))throw 'hash '+k
  if(X[k]){c.ko={...(c.ko||{}),x:{...(c.ko?.x||{})}};for(const i in X[k]){const p=c.ko.x[i]||[];c.ko.x[i]=[X[k][i][0]||p[0]||null,X[k][i][1]||p[1]||null]}}
  const next={...cur,...fixKo(cur,c.ko)}
  if(c.h)c.h=[...new Set([...c.h,hashOf(srcOf(next))])];if(c.dh)c.dh=[...new Set([...c.dh,hashOf({desc:next.desc.trim()})])]
  if(JSON.stringify(next)!==JSON.stringify(cur))koN++
  if(c.d)c.d=noLocal(c.d);if(c.f)c.f={intro:noLocal(c.f.intro),dishes:c.f.dishes.map(x=>({name:noLocal(x.name),desc:noLocal(x.desc)}))}
  if(JSON.stringify([c.d,c.f])!==JSON.stringify([curEn.d,curEn.f]))enN++
  const T=(a,b)=>{if(a!==b)diff.push([k,a,b])};if(next.food){T(cur.food.intro,next.food.intro);next.food.dishes.forEach((x,i)=>{T(cur.food.dishes[i].name,x.name);T(cur.food.dishes[i].desc,x.desc)})}T(cur.desc,next.desc)
  if(c.f){T(curEn.f.intro,c.f.intro);c.f.dishes.forEach((x,i)=>{T(curEn.f.dishes[i].name,x.name);T(curEn.f.dishes[i].desc,x.desc)})}
  for(const t of[JSON.stringify(next),c.d,JSON.stringify(c.f)])if(LOCAL.test(t||''))console.log('LEFT',k,t.match(new RegExp('.{20}'+LOCAL.source+'+'))?.[0])
  for(const fd of[next.food,c.f])if(fd){const nn=fd.dishes.map(x=>x.name);if(new Set(nn).size<nn.length||nn.some(x=>!x.trim()||x.length<1))console.log('이름 겹침/빔',k,nn);}
}
fs.writeFileSync(F,JSON.stringify(R));console.log('ko도시',koN,'en도시',enN,'바뀐 칸',diff.length)
fs.writeFileSync('diff.txt',diff.map(x=>x.join(' | ')).join('\n'))
for(const[,a,b]of diff)if(/ {2}|\s[,.)]|\(\s|\(\)|''|""/.test(b)&&!/ {2}|\s[,.)]|\(\s|\(\)|''|""/.test(a))console.log('이상',b.slice(0,120))
// 가짜 서버: 지금 서버 상태에서 올리기
const mem={};const P=k=>{const i=k.indexOf('/');return`countries/${k.slice(0,i)}/cities/${k.slice(i+1)}`}
for(const[k,c]of Object.entries(R)){if(c.new){mem[P(k)]={name:c.new.name,desc:c.new.desc,food:c.new.food,descEn:c.d,foodEn:c.f};mem[P(k)].enSrc=hashOf(srcOf(mem[P(k)]));continue}
  const o=old[k],m={name:k,extra:1,desc:o.cur.desc,food:o.cur.food||{intro:'소개',dishes:Array.from({length:c.n||1},(_,i)=>({name:'요리'+i+(i%2?' (Борщ)':''),desc:'설명(宇治) 글'}))}};if(c.n==null&&!o.cur.food)delete m.food
  if(o.curEn.d)m.descEn=o.curEn.d;if(o.curEn.f)m.foodEn=o.curEn.f;m.enSrc=hashOf(srcOf(m));mem[P(k)]=m}
const io={get:async p=>structuredClone(mem[p]??null),update:async(p,f)=>Object.assign(mem[p],structuredClone(f)),create:async()=>{throw'create'}}
const cnt=r=>r.reduce((a,x)=>(a[x.state]=(a[x.state]||0)+1,a),{})
let pl=await planReady(R,io.get);console.log(cnt(pl),'ko',pl.filter(x=>x.ko).length,'left',pl.filter(x=>x.left).map(x=>x.k));const a=await applyReady(pl.filter(x=>x.state==='todo'),R,io);console.log(cnt(a.after),a.failed.slice(0,3));pl=await planReady(R,io.get);console.log(cnt(pl),'서버에 남은 현지어',Object.values(mem).filter(m=>LOCAL.test(JSON.stringify(m))).length,'extra',Object.values(mem).filter(m=>m.extra).length)
