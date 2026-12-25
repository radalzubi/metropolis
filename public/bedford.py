"""Check OD coverage against all destinations and the hourly station series."""
import datetime as dt
from statistics import mean
from data import soda

def coverage(od):
    all_trips = soda('bedford-all', 'jsu2-fbtj',
        "year=2024 AND month=5 AND day_of_week in ('Tuesday','Wednesday','Thursday') AND hour_of_day between 8 and 14 AND origin_station_complex_id='120'",
        'day_of_week,hour_of_day,sum(estimated_average_ridership) as all_destinations',
        'day_of_week,hour_of_day','day_of_week,hour_of_day')
    entries = soda('bedford-entries','wujg-7c2s',
        "station_complex_id='120' AND transit_timestamp >= '2024-05-01T00:00:00' AND transit_timestamp < '2024-06-01T00:00:00'",
        'transit_timestamp,station_complex,sum(ridership) as n','transit_timestamp,station_complex','transit_timestamp')
    series={dt.datetime.fromisoformat(r['transit_timestamp']):float(r['n']) for r in entries}
    assert len(series)==len(entries)
    assert all('Bedford Av' in r['station_complex'] for r in entries)
    def group(rows,key):
        cells={(r['day_of_week'],int(r['hour_of_day'])):float(r[key]) for r in rows}
        assert len(cells)==len(rows)==21
        return cells
    total=group(all_trips,'all_destinations')
    paired=group(od,'n')
    chart=[]
    for weekday,name in enumerate(('Tuesday','Wednesday','Thursday'),1):
        for h in range(8,15):
            sample=[dt.datetime(2024,5,d,h) for d in range(1,32) if dt.date(2024,5,d).weekday()==weekday]
            station=mean(series[t] for t in sample)
            assert 0<paired[name,h]<=total[name,h]
            chart.append([name,h,total[name,h],round(station,3)])
    values=[sum(paired.values())/3,sum(total.values())/3,sum(r[3] for r in chart)/3]
    print('Union Sq, all destinations, station entries',values)
    return chart
