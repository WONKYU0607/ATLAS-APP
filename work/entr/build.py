import json,glob,os,subprocess
W='/home/claude/atlas-app/work/entr';os.chdir(W)
src={x['k']:x for x in json.load(open('src.json'))}; need={x['k'] for x in json.load(open('need_server.json'))}
P=json.load(open('/home/claude/t/ko.json'));json.dump(P,open('ko.json','w'),ensure_ascii=False,indent=0)
O={}
for p in sorted(glob.glob('out/*.jsonl')):
    for l in open(p):
        if l.strip(): o=json.loads(l);O[o['k']]=o
C={}
for k,s in src.items():
    o=O[k]; c={}
    if o.get('d'): c['d']=o['d']
    if o.get('f'): c['f']={'intro':o['f']['i'],'dishes':[{'name':a,'desc':b} for a,b in o['f']['x']]}; c['n']=len(o['f']['x'])
    if k in P: c['ko']=P[k]
    if k in need: c['srv']=1
    C[k]=c
json.dump({'src':{k:{'desc':s['desc'],'food':s['food']} for k,s in src.items()},'cities':C},open('/home/claude/t/pre.json','w'),ensure_ascii=False)
