"""Reduce full Census matrix to borough hubs while retaining each origin's borough shares."""
from pathlib import Path
import json
data=json.loads(Path('public/od.json').read_text())
ids=data['ids']
rows=data['matrix']
total=[sum(c) for c in zip(*rows)]
hubs={b:max((k for k in ids if k//100==b),key=lambda k:total[ids.index(k)]) for b in range(1,6)}
work={}
for i,id in enumerate(ids):
    dest={}
    for k,n in zip(ids,rows[i]):
        h=101 if k in (101,102,103) else hubs[k//100]
        dest[h]=dest.get(h,0)+n
    work[id]=[total[i],dest]
assert sum(sum(v[1].values()) for v in work.values())==sum(total)
Path('lab/jobs.js').write_text('const commute='+json.dumps(work,separators=(',',':'))+';\nif(typeof module!=="undefined")module.exports=commute;\n')
