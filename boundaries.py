"""Rebuild the static SVG paths from a local NYC Planning GeoJSON download."""
import json, sys, hashlib
from pathlib import Path
from shapely.geometry import shape

raw = Path(sys.argv[1]).read_bytes()
print(hashlib.sha256(raw).hexdigest())
def point(x,y):
    return [round((x+74.27)*1140,1),round((40.93-y)*1500,1)]
rows=[]
for f in json.loads(raw)['features']:
    code=int(f['properties']['boro_cd'])
    if code%100 > 18: continue
    g=shape(f['geometry']).simplify(.00065)
    rings=[r for p in getattr(g,"geoms",[g]) if p.area>0.000002 for r in [p.exterior,*p.interiors]]
    path=''.join('M'+' '.join('%g,%g'%tuple(point(x,y)) for x,y in list(r.coords)[:-1])+'Z' for r in rings)
    rows.append([code,*point(*g.representative_point().coords[0]),path])
assert len(rows)==59
Path('lab/districts.js').write_text('const districts='+json.dumps(sorted(rows))+';\nif(typeof module!=="undefined") module.exports=districts;\n')

# Adjacency before simplification. Restrict inter-borough movement to named links.
shapes={int(f['properties']['boro_cd']):shape(f['geometry']) for f in json.loads(raw)['features']}
edges=[]
for a,*_ in sorted(rows):
    for b,*_ in sorted(rows):
        if a<b and a//100==b//100 and shapes[a].boundary.intersection(shapes[b].boundary).length>.0002:
            edges.append([a,b])
Path('lab/neighbors.js').write_text('const neighbors='+json.dumps(edges)+';\nif(typeof module!=="undefined") module.exports=neighbors;\n')
