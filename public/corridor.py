"""Build the timed corridor from public MTA snapshots. Run from repo root."""
import csv, io, json, zipfile, math
from pathlib import Path
from data import fetch, soda
from bedford import coverage

# May avoids June/July windows in the G-line check. OD estimates, not turnstile counts.
od=soda('bedford-noon','jsu2-fbtj',
    "year=2024 AND month=5 AND day_of_week in ('Tuesday','Wednesday','Thursday') AND hour_of_day between 8 and 14 AND origin_station_complex_id='120' AND destination_station_complex_id='602'",
    'hour_of_day,day_of_week,sum(estimated_average_ridership) as n','hour_of_day,day_of_week')
assert len(od)==21
from collections import defaultdict
from shapely import box, get_parts, union_all, LineString,Point
from shapely.geometry import shape
from shapely.affinity import affine_transform
from urllib.parse import urlencode
from hashlib import sha256
archive=fetch('subway.zip','https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip')
if sha256(archive.read_bytes()).hexdigest()!='acb122715bd90aeacf61f4559722ccf0b7de9c63317200a6dd7480246488f1e6':
    raise ValueError('The MTA feed has rolled. Use the frozen timetable.js or review a new edition.')
feed=zipfile.ZipFile(archive)
def rows(table):
    return csv.DictReader(io.TextIOWrapper(feed.open(table+'.txt'),encoding='utf-8-sig'))
def seconds(s):
    h,m,s=map(int,s.split(':'))
    return h*3600+m*60+s
def xy(lon,lat):
    return [round((float(lon)+74)*84400),round((float(lat)-40.705)*111100)]
def compact(line):
    return [[round(x),round(y)] for x,y,*_ in line.coords]
legs={'L':['L08N','L06N','L05N','L03N'],'M':['M16N','M18N','D21N'],'6':['637N','636N','635N']}
# Only through trips. M trains may serve Bowery and Grand St via other services.
trip={}
for r in rows('trips'):
    # The 6X runs express in the Bronx but serves this same local segment.
    if r['route_id']=='6X':
        r['route_id']='6'
    if r['service_id']=='Weekday' and r['route_id'] in legs:
        trip[r['trip_id']]=r
stops={r['stop_id']:[r['stop_name'],*xy(r['stop_lon'],r['stop_lat'])] for r in rows('stops') if r['stop_id'] in sum(legs.values(),[])}
times=defaultdict(dict)
for r in rows('stop_times'):
    if r['trip_id'] in trip and r['stop_id'] in stops:
        times[r['trip_id']][r['stop_id']]=[seconds(r['arrival_time']),seconds(r['departure_time'])]
sched={k:[] for k in legs}
shapes=defaultdict(set)
calls=defaultdict(dict)
for key,t in times.items():
    route=trip[key]['route_id']
    first,*_,end=legs[route]
    if first not in t or end not in t or not 8*3600<=t[first][1]<18*3600:continue
    sched[route].append([t[first][1],t[end][0]])
    # A compact stop profile stores seconds after leaving the origin.
    # Keep dwell and running time separate even on the same track.
    start=t[first][1]
    assert start not in calls[route]
    offsets=[clock-start for stop in legs[route][1:-1] for clock in t[stop]]
    assert sorted([0,*offsets,t[end][0]-start])==[0,*offsets,t[end][0]-start]
    calls[route][start]=offsets
    shapes[route].add(trip[key]['shape_id'])
for k in legs:
    sched[k].sort()
    print(k,len(sched[k]),shapes[k],sched[k][:2])
    assert shapes[k]
lines=defaultdict(list)
for r in rows('shapes'):
    if r['shape_id'] in set.union(*shapes.values()):
        lines[r['shape_id']].append((int(r['shape_pt_sequence']),xy(r['shape_pt_lon'],r['shape_pt_lat'])))
routes={}
progress={}
for k,st in legs.items():
    line=[p for _,p in sorted(lines[min(shapes[k])])]
    def nearest(stop):
        return min(range(len(line)),key=lambda i:math.dist(line[i],stops[stop][1:]))
    a,b=nearest(st[0]),nearest(st[-1])
    assert a<b
    poly=LineString(line[a:b+1]).simplify(7)
    routes[k]=compact(poly)
    progress[k]=[0]+[round(poly.project(Point(stops[s][1:]),normalized=True),5) for s in st[1:-1]]+[1]
    assert sorted(progress[k])==progress[k]
    print(k,[(s,int(Point(stops[s][1:]).distance(poly))) for s in st])
    assert all(Point(stops[s][1:]).distance(poly)<120 for s in st)
walk=next(int(r['min_transfer_time']) for r in rows('transfers') if r['from_stop_id']=='D21' and r['to_stop_id']=='637')
args={'where':'1=1','geometry':'-74.010,40.700,-73.941,40.742','geometryType':'esriGeometryEnvelope','inSR':4326,'outSR':4326,'spatialRel':'esriSpatialRelIntersects','outFields':'*','f':'geojson'}
url='https://services6.arcgis.com/yG5s3afENB5iO9fj/ArcGIS/rest/services/Hydrography_2022/FeatureServer/8/query?'+urlencode(args)
hydro=json.loads(fetch('corridor-hydro',url).read_text())
assert not hydro.get('exceededTransferLimit')
water=union_all([affine_transform(shape(f['geometry']),[84400,0,0,111100,74*84400,-40.705*111100]) for f in hydro['features']])
shore=[compact(p.simplify(10).exterior) for p in get_parts(box(-600,-400,4700,4000).difference(water)) if p.area>40000]
demand=[round(sum(float(r['n']) for r in od if int(r['hour_of_day'])==h)/3) for h in range(8,15)]
profiles={k:[calls[k][dep] for dep,arr in trains] for k,trains in sched.items()}
data=dict(coverage=coverage(od),profiles=profiles,progress=progress,calendar=next(r for r in rows('calendar') if r['service_id']=='Weekday'),demand=demand,days=od,walk=walk,stops=stops,legs=legs,sched=sched,routes=routes,shore=shore)
Path('lab/timetable.js').write_text('const Timetable='+json.dumps(data,separators=(',',':'))+'\nif(typeof module!=="undefined")module.exports=Timetable\n')
