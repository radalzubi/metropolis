"""Build small DOT calibration and MTA out-of-window station checks from the public APIs."""
from data import cache, fetch, subway
from urllib.parse import urlencode
from collections import defaultdict
from datetime import datetime
from statistics import mean
from pathlib import Path
import json, sys

def dot(rows):
    groups=defaultdict(dict)
    for row in rows:
        if row['street']!='BROOKLYN BRIDGE' or row['yr']!='2025':continue
        assert row['m']=='11'
        key=(int(row['d']),int(row['hh']))
        slot=(row['direction'],int(row['mm']))
        assert slot not in groups[key]
        groups[key][slot]=int(row['vol'])
    def daily(day):
        assert all(len(groups[day,h])==8 for h in range(24))
        return [sum(groups[day,h].values()) for h in range(24)]
    train=[daily(5),daily(6)]
    fitted=[mean(x) for x in zip(*train)]
    # Peak carried volume is an operating proxy, not engineering capacity.
    return {'november':train,'hourly':fitted,'cap':max(map(max,train)),'holdout':daily(18)}

def forecast(rows,flows):
    # Given a forced transfer, assume a rider headed for a southern G station
    # enters at the replacement bus terminus. Other journeys are left outside
    # this speculative recapture calculation.
    total=defaultdict(float)
    south=defaultdict(float)
    for x in flows:
        k=int(x['origin_station_complex_id'])
        n=float(x['n'])
        total[k]+=n
        if int(x['destination_station_complex_id']) in [289,290,291,292,175]: south[k]+=n
    train=defaultdict(dict)
    for x in rows:
        t=datetime.fromisoformat(x['transit_timestamp'])
        assert t.year==2024 and t.month==6 and t.weekday() in (1,2,3)
        train[int(x['station_complex_id'])][t.day,t.hour]=float(x['n'])
    assert len(train)==13 and all(len(v)==18 for v in train.values())
    result={}
    for k in train:
        expected=sum(train[k].values())/6
        if k==289:
            expected+=sum(sum(train[j].values())/6*south[j]/total[j] for j in (282,283,284,286,287,288))
        if k in (282,283,284,286,287,288):expected=0
        result[k]=[sum(train[k].values())/6,expected]
    return result

def score(rows,od):
    train=[x for x in rows if x['transit_timestamp']<'2024-07']
    model=forecast(train,od)
    result=[]
    for k,(base,pred) in model.items():
        test=[x for x in rows if int(x['station_complex_id'])==k and x['transit_timestamp']>='2024-07']
        times={datetime.fromisoformat(x['transit_timestamp']) for x in test}
        assert all(t.year==2024 and t.month==7 and t.weekday() in (1,2,3) and t.hour in (7,8,9) for t in times)
        assert len(times)==len(test)
        label=next(x['station_complex'] for x in train if int(x['station_complex_id'])==k)
        result.append([k,label,round(base,2),round(pred,2),round(sum(float(x['n']) for x in test)/6,2) if len(times)==18 else None,len(times)])
    return result

def export(data):
    Path('lab/evidence.js').write_text('const evidence='+json.dumps(data,separators=(',',':'))+';\nif(typeof module!=="undefined")module.exports=evidence;\n')
if __name__=='__main__':
    args={'$where':"upper(street) in ('BROOKLYN BRIDGE','MANHATTAN BRIDGE','WILLIAMSBURG BRIDGE','QUEENSBORO BRIDGE','ED KOCH QUEENSBORO BRIDGE')",'$select':'street,yr,m,d,hh,mm,vol,segmentid,direction','$limit':40000,'$order':'street,yr,m,d,hh,mm,direction,segmentid'}
    rows=json.loads(fetch('counts','https://data.cityofnewyork.us/resource/7ym2-wayt.json?'+urlencode(args)).read_text())
    counts=dot(rows)
    mta,od=subway()
    g=score(mta,od)
    # A changed holdout may never affect the prediction or fitted ceiling.
    assert [x[:4] for x in g]==[x[:4] for x in score([dict(x,n='99999') if x['transit_timestamp']>='2024-07' else x for x in mta],od)]
    altered=dot([dict(x,vol='99999') if x['d']=='18' else x for x in rows])
    assert all(altered[k]==counts[k] for k in ('cap','hourly'))
    print('DOT',sum(counts['hourly']),sum(counts['holdout']),counts['cap'],mean(abs(a-b) for a,b in zip(counts['hourly'],counts['holdout'])))
    print('G',g)
    export({'bridge':counts,'g':g})
