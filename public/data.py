"""Download public input snapshots and build small travel tables, no keys."""
import csv, gzip, json, sys, hashlib, subprocess
from pathlib import Path
from collections import Counter
from urllib.parse import urlencode

cache=Path(sys.argv[1])
cache.mkdir(exist_ok=True)
def fetch(name,url):
    f=cache/name
    if not f.exists():
        tmp=f.with_suffix('.part')
        subprocess.run(['curl','--retry','3','-fsSL',url,'-o',str(tmp)],check=True)
        tmp.rename(f)
    print(name,hashlib.sha256(f.read_bytes()).hexdigest(),flush=True)
    return f
def soda(name,dataset,where,select,group,order=None,domain='data.ny.gov'):
    args={'$where':where,'$select':select,'$limit':40000,'$group':group,'$order':order or group}
    url=f'https://{domain}/resource/{dataset}.json?'+urlencode(args)
    rows=json.loads(fetch(name,url).read_text())
    assert 0<len(rows)<40000
    return rows

def subway():
    # 6 training and 6 evaluation days. No reuse of evaluation records for fitting.
    ids="('282','283','284','286','287','288','289','290','291','292','606','629','120')"
    out=[]
    for month,days in [(6,[4,5,6,11,12,13]),(7,[16,17,18,23,24,25])]:
        clocks=','.join(f"'2024-{month:02}-{d:02}T0{h}:00:00'" for d in days for h in [7,8,9])
        out+=soda('entries'+str(month),'wujg-7c2s',f'transit_timestamp in ({clocks}) AND station_complex_id in {ids}',
            'station_complex_id,station_complex,transit_timestamp,sum(ridership) as n','station_complex_id,station_complex,transit_timestamp')
    od=soda('subway-od','jsu2-fbtj',f"year=2024 AND month=5 AND day_of_week in ('Tuesday','Wednesday','Thursday') AND hour_of_day in (7,8,9) AND origin_station_complex_id in {ids}",
       'origin_station_complex_id, destination_station_complex_id, sum(estimated_average_ridership) as n','origin_station_complex_id,destination_station_complex_id')
    return out,od

def lodes():
    from shapely.geometry import shape, Point
    from shapely.strtree import STRtree
    from shapely import points
    import numpy as np
    d=json.loads(fetch('districts','https://data.cityofnewyork.us/resource/5crt-au7u.geojson').read_text())
    geos={int(f['properties']['boro_cd']):shape(f['geometry']) for f in d['features'] if int(f['properties']['boro_cd'])%100<=18}
    prefix='https://lehd.ces.census.gov/data/lodes/LODES8/ny/'
    keys={'36061':1,'36005':2,'36047':3,'36081':4,'36085':5}
    blocks={}
    coords={i:[] for i in range(1,6)}
    for row in csv.DictReader(gzip.open(fetch('x.gz',prefix+'ny_xwalk.csv.gz'),'rt')):
        if row['cty'] in keys:coords[keys[row['cty']]].append((row['tabblk2020'],float(row['blklondd']),float(row['blklatdd'])))
    for b,coords_b in coords.items():
        ids=sorted(k for k in geos if k//100==b)
        idx=STRtree([geos[i] for i in ids])
        codes,x,y=zip(*coords_b)
        nearest=idx.nearest(points(x,y))
        blocks.update(zip(codes,[ids[i] for i in nearest]))
    table=Counter()
    with gzip.open(fetch('od.gz',prefix+'od/ny_od_main_JT01_2022.csv.gz'),'rt') as f:
        next(f)
        for row in f:
            w,h,n,_=row.split(',',3)
            if h in blocks and w in blocks:table[blocks[h],blocks[w]]+=int(n)
    ids=sorted(geos)
    matrix=[[table[i,j] for j in ids] for i in ids]
    boroughs=[[sum(n for (i,j),n in table.items() if i//100==a and j//100==b) for b in range(1,6)] for a in range(1,6)]
    print('workers',sum(table.values()),boroughs)
    print('hubs',[(b,sorted([(sum(table[i,j] for i in ids),j) for j in ids if j//100==b],reverse=True)[:4]) for b in range(1,6)])
    Path('public/od.json').write_text(json.dumps({'ids':ids,'matrix':matrix,'boroughs':boroughs})+'\n')
if __name__=='__main__':
    if 'od' in sys.argv:lodes()
    if 'mta' in sys.argv:subway()
