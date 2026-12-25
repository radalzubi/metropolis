"""Offline public snapshot checks. Run directly from any working directory."""
from copy import deepcopy
from datetime import date
from hashlib import sha256
from itertools import chain
from unittest import TestCase, main

from embed import build
from evaluate import (BASE, CASES, CONTROLS, METHODS, ORIGINS, TARGETS, days,
                      freeze, load, predict, report, score)


class GCheck(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pre = load('pre.json')
        cls.locked = load('predictions.json')
        cls.post = load('outcomes.json')
        cls.results = load('results.json')

    def test_fixed_snapshots(self):
        hashes = {
            'PLAN.md':'f8d70dd78eafeb37e6d1643a7e1973a1bb4bdc10ef5437e26ac43ea630d1d34c',
            'pre.json':'cfeb4cb05d64a8bf4da8725a520fa559f5a30ab22be1c0107b444fb4829c7b6d',
            'predictions.json':'5be414447de7a1ad70ee44312dc55c82ab98d2ee7b077da563442e8258f5c3a9',
            'outcomes.json':'5943a90f86d1afc039e7b32e1d09a3cdeed174bb4221796216ab8aeaeed9d6d2'
        }
        for name, digest in hashes.items():
            body = (BASE/name).read_bytes().replace(b'\r\n',b'\n')
            self.assertEqual(sha256(body).hexdigest(),digest,name)

    def test_rebuild(self):
        self.assertEqual(freeze(self.pre), self.locked)
        self.assertEqual(report(self.pre,self.locked,self.post),self.results)
        self.assertEqual(build(),(BASE/'gcheck.js').read_text())

    def test_days(self):
        self.assertFalse(set(self.pre['hours']) & set(self.post))
        self.assertEqual(set(self.post),set(days('known')+days('fresh')))
        for window in ['may','june','known','fresh']:
            for lag in (0,51,52,53):
                self.assertEqual([date.fromisoformat(d).weekday() for d in days(window,lag)], [1,2,3]*2)
        self.assertLess(max(days('june')),'2024-06-28')
        self.assertLess(max(days('known')),min(days('fresh')))
        self.assertLess(max(days('fresh')),'2024-08-12')
        self.assertFalse(set(CONTROLS) & set(TARGETS+ORIGINS))

    def test_all_heldout_counts_can_change(self):
        swapped = deepcopy(self.post)
        for readings in swapped.values():
            for station in readings:
                readings[station]=[9999,9999,9999]
        rerun = report(self.pre,self.locked,swapped)
        for case in ('fresh','known'):
            self.assertNotEqual(rerun[case]['observed'], self.results[case]['observed'])
            for m in METHODS:
                self.assertEqual(rerun[case]['models'][m]['estimate'],
                                 self.results[case]['models'][m]['estimate'])

    def test_cutoff_enforced_before_read(self):
        for case in CASES:
            cutoff = '2024-05-31' if case=='placebo' else '2024-06-13'
            class Guard(dict):
                def __getitem__(self,day):
                    if day>cutoff:
                        raise AssertionError('Future date read')
                    return super().__getitem__(day)
            data = dict(self.pre,hours=Guard({**self.pre['hours'],**self.post}))
            for lag in (51,52,53):
                self.assertEqual(predict(data,case,lag),self.locked[case][str(lag)])

    def test_missing_hour(self):
        partial = deepcopy(self.post)
        partial[days('fresh')[0]]['606'][0] = None
        r = score(self.pre,self.locked,partial,'fresh')
        self.assertNotIn('606',r['observed'])
        self.assertEqual(r['n'],6)
        partial[days('fresh')[0]]['36'][0] = None
        self.assertIsNone(score(self.pre,self.locked,partial,'fresh')['controlRatio'])
        partial[days('fresh')[0]]['289'][1] = None
        with self.assertRaises(ValueError):
            score(self.pre,self.locked,partial,'fresh')

    def test_bad_weights_and_training(self):
        damaged = deepcopy(self.pre)
        damaged['od']['282'] = ['2','1']
        with self.assertRaises(ValueError):
            predict(damaged,'known')
        damaged = deepcopy(self.pre)
        damaged['hours'][days('june')[2]]['120'][2] = None
        with self.assertRaises(ValueError):
            predict(damaged,'fresh')
        damaged['hours'][days('june')[2]]['120'][2] = 1
        with self.assertRaises(ValueError):
            report(damaged,self.locked,self.post)

    def test_reproduces_original_and_terminal(self):
        def total(data,dates):
            return sum(chain.from_iterable(data[d]['289'] for d in dates))
        self.assertEqual(total(self.pre['hours'],days('june')),14936)
        self.assertEqual(total(self.post,days('known')),13253)
        self.assertEqual(total(self.post,days('fresh')),12766)
        self.assertAlmostEqual(self.locked['known']['52']['transfer']['289'],3008.57,2)
        for case in CASES:
            for lag in ('51','52','53'):
                estimates = self.locked[case][lag]
                for a,b in zip(METHODS[::2],METHODS[1::2],strict=True):
                    affected = [k for k,x in estimates[a].items() if estimates[b][k]!=x]
                    self.assertEqual(affected,['289'])

    def test_scores_and_sensitivity(self):
        for case, summary in self.results.items():
            self.assertEqual(summary['n'],7)
            for method, stats in summary['models'].items():
                for key, bounds in [('signedError','weekRange'),('estimate','calendarRange')]:
                    self.assertLessEqual(stats[bounds][0], stats[key])
                    self.assertLessEqual(stats[key], stats[bounds][1])
                forecast=self.locked[case]['52'][method]
                total=sum(abs(forecast[k]-x) for k,x in summary['observed'].items())
                self.assertAlmostEqual(stats['mae'],total/7)
        self.assertEqual(round(self.results['fresh']['models']['seasonTransfer']['mae']),372)
        self.assertEqual(round(self.results['fresh']['models']['season']['mae']),307)
        self.assertEqual(round(self.results['fresh']['models']['unchanged']['mae']),498)


if __name__ == '__main__':
    main()
