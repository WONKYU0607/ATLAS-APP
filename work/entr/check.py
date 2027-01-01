# 번역 파일 검사: 원문과 칸 맞춤, 한국어 없음, 요리 개수
import json, re, glob, sys
H = re.compile(r'[\uAC00-\uD7A3\u3131-\u318E]')
rows = {r['k']: r for r in json.load(open('src.json'))}
out, bad = {}, []
for fn in sorted(glob.glob('out/*.jsonl')):
    for ln, line in enumerate(open(fn, encoding='utf-8'), 1):
        line = line.strip()
        if not line: continue
        try: e = json.loads(line)
        except Exception as ex: bad.append(f'{fn}:{ln} JSON {ex}'); continue
        k = e['k']; r = rows.get(k)
        if not r: bad.append(f'{fn}:{ln} 모르는 도시 {k}'); continue
        if r['desc'] and not (e.get('d') or '').strip(): bad.append(f'{k} 소개 없음')
        if not r['desc'] and e.get('d'): bad.append(f'{k} 원문에 없는 소개')
        nf = len(r['food']['dishes']) if r['food'] else e.get('n')
        if e.get('f'):
            if not e['f'].get('i', '').strip() and (not r['food'] or r['food']['intro']): bad.append(f'{k} 음식 소개 없음')
            if nf is not None and len(e['f']['x']) != nf: bad.append(f'{k} 요리 {len(e["f"]["x"])}/{nf}')
            if any(not a.strip() or not b.strip() for a, b in e['f']['x']): bad.append(f'{k} 빈 요리 칸')
        elif r['food'] and not e.get('sf'): bad.append(f'{k} 음식 없음')
        if H.search(json.dumps(e.get('d'), ensure_ascii=False) + json.dumps(e.get('f'), ensure_ascii=False)): bad.append(f'{k} 한국어 섞임')
        if k in out: bad.append(f'{k} 두 번')
        out[k] = e
print('done', len(out), 'bad', len(bad)); print('\n'.join(bad[:40]))
