"""Independent aggregation check against the full public-data matrix."""
import json
from pathlib import Path
import unittest

class TripTable(unittest.TestCase):
    def test_shares(self):
        root=Path(__file__).parent
        src=json.loads((root/'public/od.json').read_text())
        rows=json.loads((root/'lab/jobs.js').read_text().split('=',1)[1].split(';')[0])
        self.assertEqual(len(rows),59)
        for i,code in enumerate(src['ids']):
            jobs,flows=rows[str(code)]
            self.assertEqual(jobs,sum(r[i] for r in src['matrix']))
            for b in range(1,6):
                actual=sum(n for hub,n in flows.items() if int(hub)//100==b)
                target=sum(n for j,n in zip(src['ids'],src['matrix'][i]) if j//100==b)
                self.assertEqual(actual,target)
