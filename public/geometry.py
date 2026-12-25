"""Compile NYC Open Data and OTI geometry to a local-metre, script-loadable scene."""
import json
from urllib.parse import urlencode
from pathlib import Path
from shapely import box, Point, LineString, union_all, get_parts, normalize, constrained_delaunay_triangles
from shapely.geometry import shape
from shapely.affinity import affine_transform
from shapely.geometry.polygon import orient
from data import fetch

def local(geo):
    return affine_transform(shape(geo),[84400,0,0,111100,74*84400,-40.705*111100])
def coords(line):
    return [round(q) for pt in line.coords for q in pt[:2]]
def ring(p):
    return coords(orient(p).exterior)[:-2]

def layer(name,index):
    args={'where':'1=1','geometry':'-74.022,40.695,-73.989,40.726','geometryType':'esriGeometryEnvelope','inSR':4326,'outSR':4326,'spatialRel':'esriSpatialRelIntersects','outFields':'*','f':'geojson'}
    url=f'https://services6.arcgis.com/yG5s3afENB5iO9fj/ArcGIS/rest/services/{name}/FeatureServer/{index}/query?'+urlencode(args)
    data=json.loads(fetch(name,url).read_text())
    assert data.get('features') and not data.get('exceededTransferLimit')
    return [(f['properties'],local(f['geometry'])) for f in sorted(data['features'],key=lambda f:f['id'])]

args={'$where':'within_box(the_geom,40.724,-74.021,40.697,-73.992)','$limit':20000,'$order':'doitt_id','$select':'the_geom,bin,height_roof,ground_elevation,doitt_id,feature_code'}
buildings=json.loads(fetch('blocks','https://data.cityofnewyork.us/resource/5zhs-2jue.json?'+urlencode(args)).read_text())
assert 1000<len(buildings)<20000
bounds=box(-1760,-850,940,2060)
water=union_all([g for _,g in layer('Hydrography_2022',8)])
land=next(p for p in get_parts(bounds.difference(water)) if p.contains(Point(-1112,890))).simplify(4)
bank=[coords(p.simplify(2)) for _,g in layer('Shoreline_2022',21) for p in get_parts(g.intersection(bounds)) if p.length>12 and p.distance(land)<10]
structures=[g for _,g in layer('Hydro_Structure_2022',7)]
# Illustrative 8 m beam. Check the full hull sweep plus extra clearance
# against the complete structure layer before simplifying for the renderer.
sweep=LineString([(-90,-530),(650,210)]).buffer(10)
assert water.contains(sweep) and not any(sweep.intersects(g) for g in structures)
piers=[ring(p.simplify(1.4)) for g in structures for p in get_parts(g.intersection(bounds)) if p.area>120 and p.distance(land)<120]
bridge=next(g for f,g in layer('Transport_Structure_2022',25) if f['NAME']=='Brooklyn Bridge')
# Midpoints of widened stone bases, rounded to a metre against OTI deck polygon.
towers=[[139,250],[477,-97]]
assert all(bridge.contains(Point(*p)) for p in towers)
mesh=[]
missing=0
for f in buildings:
    if str(f.get('feature_code'))=='1003':continue
    if not f.get('height_roof') or not f.get('the_geom'):
        missing+=1
        continue
    h=round(float(f['height_roof'])*.3048)
    z=round(float(f.get('ground_elevation') or 0)*.3048)
    for p in get_parts(local(f['the_geom'])):
        x,y=p.centroid.coords[0]
        if x>520 or y< -750 or y>1750 or h<9 or p.area<80:continue
        if not land.buffer(6).contains(p.centroid):continue
        # Thin the distant, low-rise fabric hidden behind the financial district.
        if (y>1000 or x<-1150) and h<42:continue
        if h<22 and p.area<300:continue
        poly=p.simplify(2 if h>80 else 3.5)
        loop=ring(poly)
        if len(loop)<6:continue
        mesh.append([int(f['doitt_id']),z,h,*loop])
mesh.sort()
assert len([r for r in mesh if r[0]==1114961])==1
ground=[ring(t) for t in get_parts(constrained_delaunay_triangles(land))]
scene=dict(blocks=mesh,bank=bank,piers=piers,ground=ground,towers=towers)
out=Path('lab/harbor.js')
out.write_text('window.NYHarbor='+json.dumps(scene,separators=(',',':'))+';\n')
print('buildings',len(mesh),'tri',len(ground),'piers',len(piers),'omitted missing',missing,'bytes',out.stat().st_size)
