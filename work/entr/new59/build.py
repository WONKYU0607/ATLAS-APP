import re,json,sys
T={};cur=None
for f in('a.txt','b.txt'):
  for l in open('/home/claude/t/new/'+f):
    l=l.rstrip('\n')
    if not l:continue
    if l[0]=='#': cur=T[l[1:]]={'x':[]};continue
    if l[:2] in('D ','I '):
      ko,en=l[2:].split('||');cur[l[0]]=(ko.strip(),en.strip())
    else:
      assert l[0]=='*',l
      a=[z.strip() for z in l[1:].split('||')];assert len(a)==4,l
      cur['x'].append(a)
H=re.compile('[\uac00-\ud7a3\u3131-\u318e]');odd=re.compile('[^\x00-\x7f\u00c0-\u024f\uac00-\ud7a3]')
for k,v in T.items():
  en=[v['D'][1],v['I'][1]]+[z for a in v['x'] for z in(a[1],a[3])];ko=[v['D'][0],v['I'][0]]+[a[2] for a in v['x']]
  for e in en: assert not H.search(e),(k,e)
  for e in ko: assert H.search(e),(k,e)
  for e in en+ko+[a[0] for a in v['x']]:
    if odd.search(e): print('odd',k,odd.findall(e),e[:60])
  if len(v['x'])<2 : print('few',k)
json.dump(T,open('/home/claude/t/new/new.json','w'),ensure_ascii=False)
print(len(T))
