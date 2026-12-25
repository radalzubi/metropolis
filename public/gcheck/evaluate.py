"""Freeze historical forecasts independently from outcomes, then score them."""
import json
import sys
from itertools import product
from math import fsum
from statistics import mean
from extract import BASE, TARGETS, ORIGINS, CONTROLS, days, write

TERMINAL = 289
CASES = {'fresh': ('june', 'fresh'), 'known': ('june', 'known'), 'placebo': ('may', 'june')}
METHODS = ('unchanged', 'transfer', 'season', 'seasonTransfer', 'controls', 'controlsTransfer')
BOTH = (0, 1)
PAIRS = tuple(product((0, 1), repeat=2))


def load(name):
    return json.loads((BASE / name).read_text())


def period(hours, dates, stations, weeks=BOTH, strict=True):
    if len(dates) != 6 or len(set(dates)) != 6:
        raise ValueError('Expected six distinct mornings')
    result = {}
    for station in stations:
        observations = [n for day in dates for n in hours[day][str(station)]]
        if len(observations) != 18 or any(type(n) is not int or n < 0 for n in observations):
            if strict:
                raise ValueError(f'Incomplete or invalid data at station {station}')
            continue
        result[station] = sum(sum(observations[9*w:9*w+9]) for w in weeks) / (3*len(weeks))
    return result


def predict(pre, case, lag=52, weeks=BOTH):
    base, test = CASES[case]
    # Gate by observation date before loading any counts. The May OD file is
    # used only after May ends, including when simulating a sham June outage.
    cutoff = '2024-05-31' if case == 'placebo' else '2024-06-13'
    past = {d: pre['hours'][d] for d in pre['hours'] if d <= cutoff}
    stations = TARGETS + ORIGINS + CONTROLS
    level = period(past, days(base), stations, weeks)
    then = period(past, days(base, 52), stations)
    later = period(past, days(test, lag), stations)
    if any(n <= 0 for n in then.values()):
        raise ValueError('No historical support')
    pooled = fsum(later[k] for k in CONTROLS) / fsum(then[k] for k in CONTROLS)
    seasonal = {k: level[k]*later[k]/then[k] for k in stations}
    shares = {}
    for origin in ORIGINS:
        south, total = map(float, pre['od'][str(origin)])
        if not 0 <= south <= total or not total > 0:
            raise ValueError('Invalid OD inputs')
        shares[origin] = south / total
    original_flow = fsum(level[k]*shares[k] for k in ORIGINS)
    adjusted_flow = fsum(seasonal[k]*shares[k] for k in ORIGINS)
    models = {m:{} for m in METHODS}
    for k in TARGETS:
        initial = level[k]
        transfer = initial + (original_flow if k == TERMINAL else 0)
        estimates = (initial, transfer, seasonal[k],
                     seasonal[k] + (adjusted_flow if k == TERMINAL else 0),
                     initial*pooled, transfer*pooled)
        for method, estimate in zip(METHODS, estimates, strict=True):
            models[method][str(k)] = estimate
    return models


def freeze(pre):
    return {case: {str(lag):predict(pre,case,lag) for lag in (51,52,53)} for case in CASES}


def mae(model, actual):
    return mean(abs(model[str(k)] - v) for k, v in actual.items())


def score(pre, locked, outcomes, case):
    base, test = CASES[case]
    post = pre['hours'] if case == 'placebo' else outcomes
    actual = period(post, days(test), TARGETS, strict=False)
    if TERMINAL not in actual:
        raise ValueError('Missing primary outcome')
    models = locked[case]['52']
    ctrl_pre = period(pre['hours'], days(base), CONTROLS)
    ctrl_post = period(post, days(test), CONTROLS, strict=False)
    # Concurrent control changes are diagnostics only. Never feed them back.
    ratio = fsum(ctrl_post.values())/fsum(ctrl_pre.values()) if len(ctrl_post)==len(CONTROLS) else None
    key = str(TERMINAL)
    def terminal(pre_weeks,post_weeks):
        observed = period(post,days(test),(TERMINAL,),post_weeks)[TERMINAL]
        model = predict(pre,case,weeks=pre_weeks)
        return {m: model[m][key]-observed for m in METHODS}
    blocks = [terminal(a,b) for a,b in product(PAIRS,repeat=2)]
    summaries = {}
    for m, estimates in models.items():
        errors = [s[m] for s in blocks]
        calendar = [locked[case][str(lag)][m][key] for lag in (51,52,53)]
        summaries[m] = {
            'estimate':estimates[key], 'signedError':estimates[key]-actual[TERMINAL],
            'absoluteError':abs(estimates[key]-actual[TERMINAL]),
            'mae':mae(estimates,actual), 'weekRange':[min(errors),max(errors)],
            'calendarRange':[min(calendar),max(calendar)]
        }
    base_level = models['unchanged'][key]
    return {
        'dates':days(test), 'baseline':days(base), 'n':len(actual),
        'observed':{str(k):v for k,v in actual.items()},
        'controlRatio':ratio,
        'netOfControls':actual[TERMINAL]-base_level*ratio if ratio is not None else None,
        'models':summaries
    }


def report(pre,locked,outcomes):
    if freeze(pre)!=locked:
        raise ValueError('Locked predictions differ. Review inputs before scoring.')
    return {name:score(pre,locked,outcomes,name) for name in CASES}


if __name__=='__main__':
    data = load('pre.json')
    if sys.argv[1]=='freeze':
        write('predictions.json',freeze(data))
    elif sys.argv[1]=='score':
        results = report(data, load('predictions.json'), load('outcomes.json'))
        write('results.json',results)
        for case, r in results.items():
            print(case,r['observed'],r['controlRatio'],r['netOfControls'])
            for method, line in r['models'].items():
                print(method,line)
    else:
        raise ValueError('Use freeze or score')
