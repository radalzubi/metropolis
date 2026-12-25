"""Compile the reviewed small results into one browser script, with no fetch."""
import json
from evaluate import BASE, load, report


def build():
    data = report(load('pre.json'), load('predictions.json'), load('outcomes.json'))
    if data != load('results.json'):
        raise ValueError('Run evaluate.py score after reviewing the snapshots')
    template = (BASE / 'view.js').read_text()
    return template.replace('/* RESULTS */null',json.dumps(data, separators=(',',':')))


if __name__ == '__main__':
    (BASE / 'gcheck.js').write_text(build())
