from dataclasses import FrozenInstanceError
import unittest
from unittest.mock import patch

from engine import Extra, cohort
from holdout import fit, evaluate, paired


class HoldoutTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.plan = fit(range(20))
        cls.report = evaluate(cls.plan, range(20, 40))

    def test_measured_default(self):
        self.assertEqual(self.plan.trip, Extra("DUMBO", 41))
        self.assertEqual(self.report["mean_on_time_per_shift"],
                         dict(baseline=112.15, naive=130.1, selected=132.75))
        self.assertEqual(self.report["paired_on_time_changes"]
                         ["selected_minus_naive"]["mean_change"], 2.65)

    def test_freeze_and_reject_leakage(self):
        with self.assertRaises(FrozenInstanceError):
            self.plan.trip = None
        with self.assertRaises(FrozenInstanceError):
            self.plan.trip.depart = 30
        for seeds in ([19, 22], [22, 22], []):
            with self.assertRaises(ValueError):
                evaluate(self.plan, seeds)
        with self.assertRaises(ValueError):
            fit([0, 0, 2])

    def test_only_training_seeds_visible_at_selection(self):
        with patch("holdout.cohort", wraps=cohort) as tracked:
            selected = fit([102, 103])
            self.assertEqual([call.args[0] for call in tracked.call_args_list], [102, 103])
            tracked.reset_mock()
            with patch("holdout.fit", side_effect=AssertionError("forbidden refit")):
                a = evaluate(selected, [104, 105])
                self.assertEqual([call.args[0] for call in tracked.call_args_list], [104, 105])
                b = evaluate(selected, [95, 96])
                self.assertEqual(a["actions"], b["actions"])

    def test_paired_accounting(self):
        totals = self.report["held_out_rider_totals_by_loop"]
        for key in ("riders", "naive", "baseline", "selected"):
            self.assertEqual(sum(bucket[key] for bucket in totals.values()),
                             sum(row[key] for row in self.report["shifts"]))
        for bucket in totals.values():
            self.assertEqual(bucket["selected"]-bucket["baseline"],
                             bucket["saved"]-bucket["harmed"])
        self.assertEqual(totals["Atlantic Terminal"]["saved"], 0)
        self.assertEqual(totals["DUMBO"]["saved"], 412)
        for comparison in self.report["paired_on_time_changes"].values():
            self.assertEqual(comparison["wins"]+comparison["ties"]+comparison["losses"], 20)

    def test_signed_changes(self):
        r = paired([0, 1, 2, -11])
        self.assertEqual((r["wins"], r["ties"], r["losses"], r["mean_change"]),
                         (2, 1, 1, -2))


if __name__ == "__main__":
    unittest.main()
