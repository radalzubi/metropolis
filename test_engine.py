import unittest
from collections import Counter

from engine import Extra, LOOPS, Rider, SLOTS, cohort, run, simulate


class DispatchTest(unittest.TestCase):
    def test_repeatable_and_sorted(self):
        first = run()
        self.assertEqual(first, run())
        plans = first["plans"]
        self.assertEqual(len(plans), len(SLOTS) * len(LOOPS))
        self.assertEqual(len({(r["loop"], r["departure"]) for r in plans}), len(plans))
        self.assertEqual(first["best"]["on_time"], max(r["on_time"] for r in plans))
        self.assertTrue(first["scenario"]["synthetic"])

    def test_queue_relief(self):
        a = run(rider="R021")
        self.assertEqual(a["baseline"]["on_time"], 111)
        self.assertEqual(a["best"]["on_time"], 133)
        self.assertEqual(a["best"]["departure"], "07:33")
        self.assertEqual(a["trace"]["ready_at"], "07:35")
        self.assertEqual(a["trace"]["best"]["trip"], "regular")
        self.assertEqual(a["trace"]["best"]["arrival"], "07:53")
        self.assertEqual(a["trace"]["baseline"]["arrival"], "08:03")

    def test_same_manifest_across_actions(self):
        a = run(capacity=12)
        for row in a["plans"]:
            self.assertEqual(row["on_time"]+row["late"], a["scenario"]["riders"])
            self.assertEqual(row["on_time"]-a["baseline"]["on_time"],
                             row["saved"]-row["harmed"])
            self.assertLessEqual(row["unserved"], row["late"])

    def test_slower_spare_can_harm(self):
        row = next(r for r in run()["plans"] if r["loop"] == LOOPS[1] and r["departure"] == "07:39")
        self.assertEqual((row["saved"], row["harmed"]), (7, 22))

    def test_no_extra_if_tied(self):
        self.assertIsNone(run(capacity=100, delay=0)["best"]["loop"])

    def test_fifo_and_capacity(self):
        riders = cohort(57, 8)
        opt = Extra(LOOPS[0], 29)
        r = simulate(riders, 13, opt)
        self.assertEqual(r, simulate(riders[::-1], 13, opt))
        self.assertEqual(len(r), len(riders))
        seats = Counter((p.loop, r[p.id]["depart"]) for p in riders
                        if r[p.id]["trip"] is not None)
        self.assertLessEqual(max(seats.values()), 13)
        self.assertTrue(all(v["wait_minutes"] is None or v["wait_minutes"] >= 0
                            for v in r.values()))

    def test_exact_cutoff_inclusive_and_tie(self):
        z = [Rider("B", LOOPS[0], 41, 0, .1), Rider("A", LOOPS[0], 41, 0, .1)]
        result = simulate(z, 1, Extra(LOOPS[0], 41))
        self.assertTrue(result["A"]["on_time"])
        self.assertEqual(result["A"]["arrival"], "08:00")
        self.assertFalse(result["B"]["on_time"])

    def test_changes_and_bad_inputs(self):
        self.assertNotEqual(run()["baseline"], run(delay=0)["baseline"])
        for kwargs in (dict(capacity=0), dict(delay=-2), dict(rider="R998")):
            with self.assertRaises(ValueError):
                run(**kwargs)
        with self.assertRaises(ValueError):
            simulate([], 5, Extra("DUMBO", 30))


if __name__ == "__main__":
    unittest.main()
