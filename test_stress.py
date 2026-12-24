import unittest
from engine import simulate, cohort, Extra
from stress import stress


class StressTests(unittest.TestCase):
    def test_window(self):
        run = stress()
        self.assertFalse(set(run["training_seeds"]) & set(run["evaluation_seeds"]))
        self.assertEqual(run["plans"]["buffered"], run["plans"]["simple"])
        before, late = run["outcomes"][:2]
        self.assertEqual((before["nominal"], late["nominal"]), (132.6, 112.6))
        self.assertEqual(late["no_spare"], late["nominal"])
        self.assertEqual(before["buffered"], late["buffered"])
        for a, b in zip(run["outcomes"], run["outcomes"][1:]):
            for label in ("nominal", "buffered"):
                self.assertGreaterEqual(a[label], b[label])

    def test_perturb_only_spare(self):
        riders = cohort(7,9)
        choice = Extra("DUMBO",41)
        base = simulate(riders,22,choice)
        other = simulate(riders,22,choice,spare_overrun=1)
        for k,p in base.items():
            if p["trip"] == "spare":
                self.assertTrue(p["on_time"])
                self.assertFalse(other[k]["on_time"])
                self.assertEqual(p["depart"],other[k]["depart"])
            else:
                self.assertEqual(p,other[k])

    def test_bad_overrun(self):
        for x in (-1,61,0.5,True):
            with self.assertRaises(ValueError):
                simulate([],5,spare_overrun=x)
