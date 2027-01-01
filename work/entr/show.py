# 사용: python3 show.py 0 10  → 아직 안 옮긴 곳(out/*.jsonl에 없는 곳) 중 백업에 원문이 다 있는 곳을 순서대로 10곳 보여 줌
# (음식 글이 백업에 없는 77곳은 need_server.json — 서버에서 읽어 와야 함)
import json, sys, glob
rows = json.load(open('src.json'))
done = {json.loads(l)['k'] for f in glob.glob('out/*.jsonl') for l in open(f, encoding='utf-8') if l.strip()}
todo = [r for r in rows if r['food'] or r['desc']]
need = {r['k'] for r in rows if not r['food'] and r['k'].split('/',1)[1] not in ('아말피','야마가타','포트모르즈비')}
order = [r for r in todo if r['k'] not in need and r['k'] not in done]
s, n = int(sys.argv[1]), int(sys.argv[2])
for r in order[s:s+n]:
    print(f"## {r['k']} | {r['en']}")
    if r['desc']: print('D:', r['desc'])
    if r['food']:
        print('I:', r['food']['intro'])
        for i, x in enumerate(r['food']['dishes'], 1): print(f"{i}. {x['name']} :: {x['desc']}")
if s == 0: print('남은 곳(백업 원문)', len(order), '/ 서버에서 읽을 곳', len([k for k in need if k not in done]), file=sys.stderr)
