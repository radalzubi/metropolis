"""Collect public MTA counts in two passes, without API keys or Python packages."""
from collections import defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from urllib.parse import urlencode

BASE = Path(__file__).resolve().parent
CACHE = BASE / '.cache'
ORIGINS = (282, 283, 284, 286, 287, 288)
TARGETS = (289, 290, 291, 292, 606, 629, 120)
CONTROLS = (36, 37, 38, 39, 51, 52, 53, 54)
SOUTH = (289, 290, 291, 292, 175)
ALL = TARGETS + ORIGINS + CONTROLS
WINDOWS = {'may': '2024-05-07', 'june': '2024-06-04',
           'known': '2024-07-16', 'fresh': '2024-07-30'}


def days(name, lag=0):
    first = date.fromisoformat(WINDOWS[name]) - timedelta(weeks=lag)
    return [(first + timedelta(days=i)).isoformat() for i in (0, 1, 2, 7, 8, 9)]


def api(cache, key, where, group, column, dataset='wujg-7c2s'):
    args = {'$where': where, '$select': group + ',sum(' + column + ') as n',
            '$limit': 40000, '$group': group, '$order': group}
    url = f'https://data.ny.gov/resource/{dataset}.json?' + urlencode(args)
    CACHE.mkdir(exist_ok=True)
    file = cache / key
    if not file.exists():
        file = CACHE / key
    if not file.exists():
        part = file.with_suffix('.part')
        subprocess.run(['curl', '-fsSL', '--retry', '3', '--max-time', '90', url,
                        '-o', str(part)], check=True)
        part.rename(file)
    data = json.loads(file.read_text())
    if not 0 < len(data) < 40000:
        raise ValueError(f'Empty or truncated data for {key}')
    print(key, len(data), sha256(file.read_bytes()).hexdigest(), flush=True)
    return data


def identifiers(ids):
    return '(' + ','.join(f"'{k}'" for k in sorted(ids)) + ')'


def od_shares(cache):
    rows = api(cache, 'subway-od',
               "year=2024 AND month=5 AND day_of_week in ('Tuesday','Wednesday','Thursday') "
               "AND hour_of_day in (7,8,9) AND origin_station_complex_id in "
               + identifiers(TARGETS + ORIGINS),
               'origin_station_complex_id,destination_station_complex_id',
               'estimated_average_ridership', 'jsu2-fbtj')
    totals = defaultdict(Decimal)
    south = defaultdict(Decimal)
    seen = set()
    for row in rows:
        origin = int(row['origin_station_complex_id'])
        dest = int(row['destination_station_complex_id'])
        if (origin, dest) in seen or Decimal(row['n']) < 0:
            raise ValueError('Duplicate pair or negative weight')
        seen.add((origin, dest))
        totals[origin] += Decimal(row['n'])
        if dest in SOUTH:
            south[origin] += Decimal(row['n'])
    return {str(k): [str(south[k]), str(totals[k])] for k in ORIGINS}


def counts(cache, key, period, ids):
    stamps = ','.join(f"'{d}T0{h}:00:00'" for d in period for h in (7, 8, 9))
    rows = api(cache, key, 'transit_timestamp in (' + stamps +
               ') AND station_complex_id in ' + identifiers(ids),
               'station_complex_id,station_complex,transit_timestamp', 'ridership')
    seen = defaultdict(dict)
    labels = {}
    for row in rows:
        station = int(row['station_complex_id'])
        t = datetime.fromisoformat(row['transit_timestamp'])
        day = t.date().isoformat()
        key = (day, str(station))
        n = Decimal(row['n'])
        if (day not in period or station not in ids or t.hour not in (7, 8, 9) or
                t.minute or t.second or t.microsecond or t.hour in seen[key] or
                n < 0 or not n.is_finite() or int(n) != n):
            raise ValueError(f'Invalid or duplicate reading {station} {t}')
        seen[key][t.hour] = int(n)
        labels[str(station)] = row['station_complex']
    result = {}
    for day in period:
        result[day] = {}
        for k in ids:
            values = seen[day, str(k)]
            result[day][str(k)] = [values.get(h) for h in (7, 8, 9)]
            if len(values) < 3:
                print('Incomplete', day, k, values)
    return result, labels


def write(name, data):
    dest = BASE / name
    dest.write_text(json.dumps(data, sort_keys=True, separators=(',', ':'))+'\n')
    print(dest.name, sha256(dest.read_bytes()).hexdigest())


def training(cache):
    out = {}
    labels = {}
    for window in ('may', 'june', 'known', 'fresh'):
        lags = [52] if window == 'may' else [51, 52, 53]
        periods = sorted(set(day for lag in lags for day in days(window, lag)))
        for i in range(0, len(periods), 6):
            rows, _ = counts(cache, 'hist-' + window + str(i), periods[i:i+6], ALL)
            for day, values in rows.items():
                if day in out and out[day] != values:
                    raise ValueError(f'Conflicting snapshots for {day}')
                out[day] = values
    for window in ('may', 'june'):
        rows, names = counts(cache, 'base-'+window, days(window), ALL)
        out.update(rows)
        labels.update(names)
    # The original June snapshot is an independent join check.
    june, _ = counts(cache, 'entries6', days('june'), TARGETS + ORIGINS)
    for day, stations in june.items():
        if any(out[day][key] != hours for key, hours in stations.items()):
            raise ValueError('June data changed between requests')
    write('pre.json', {'hours': out, 'od': od_shares(cache), 'stations': labels})


def outcomes(cache):
    if not (BASE / 'predictions.json').exists():
        raise ValueError('Freeze the predictions first')
    fresh, _ = counts(cache, 'phase2-late', days('fresh'), TARGETS + CONTROLS)
    known, _ = counts(cache, 'phase2-known', days('known'), TARGETS + CONTROLS)
    july, _ = counts(cache, 'entries7', days('known'), TARGETS + ORIGINS)
    for day in july:
        if any(known[day][str(k)] != july[day][str(k)] for k in TARGETS):
            raise ValueError('July data changed between requests')
    write('outcomes.json', {**known, **fresh})


if __name__ == '__main__':
    command = {'pre': training, 'outcomes': outcomes}[sys.argv[1]]
    command(Path(sys.argv[2]) if len(sys.argv)>2 else CACHE)
