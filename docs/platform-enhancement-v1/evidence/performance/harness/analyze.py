import json,statistics as st,collections
rows=[json.loads(l) for l in open('matrix.jsonl')]
g=collections.defaultdict(list)
for r in rows: g[(r['W']+'x'+r['H'],r['mode'],r['cpu'],r['net'],r['label'])].append(r)
def fmt(v,d=0):
    return "—" if v is None else f"{v:.{d}f}"
def med(xs):
    xs=[x for x in xs if x is not None]; return st.median(xs) if xs else None
keys=sorted({k[:4] for k in g})
print("config | build | n | FCP | LCP | N visible | opening done | CLS | forced style/layout ms | LoAF script ms | long tasks (ms) | frame p50/p95 | N image req start")
for k in keys:
  for b in ['base','new']:
    rs=g.get(k+(b,),[])
    if not rs: continue
    f=lambda key: med([r[key] for r in rs])
    print(f"{k[0]} {k[1]} cpu{k[2]} net:{k[3]} | {b} | {len(rs)} | {fmt(f('fcp'))} | {fmt(f('lcp'))} | {fmt(f('nStart'))} | {fmt(f('settled'))} | {max(r['cls'] for r in rs):.4f} | {fmt(f('loafForced'))} | {fmt(f('loafScript'))} | {fmt(f('longTasks'))} ({fmt(f('longTaskMs'))}) | {fmt(f('frameP50'),1)}/{fmt(f('frameP95'),1)} | {fmt(f('iconStart'))}")
