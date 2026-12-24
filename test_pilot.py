"""A separately derived aggregate day must agree with every individual event replay."""

import json
import unittest
from pathlib import Path

from engine import Extra, LOOPS, cohort, simulate, summarize
from pilot import replay, SAMPLE, LIMIT, read
from planner import Rules, record


class PastShift(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(SAMPLE.read_bytes())

    def run_day(self, approved=False):
        return replay(json.dumps(self.data).encode(), approved)

    def test_individual_equivalence(self):
        people = cohort(7, 9)
        base = simulate(people, 22)
        n = 0
        for action in Rules().choices()[1:]:
            self.data["proposal"] = record(action)
            for extra, result in enumerate(self.run_day()["proposal"]["outcomes"]):
                after = simulate(people, 22, action, spare_overrun=extra)
                reference = summarize(base, after, action)
                self.assertEqual(
                    [result["on"], result["saved"], result["harmed"]],
                    [reference[k] for k in ("on_time", "saved", "harmed")],
                )
                n += 1
        self.assertEqual(n, 432)

    def test_one_minute_cliff_and_redaction(self):
        result = replay(read(SAMPLE))
        self.assertEqual(
            result,
            json.loads((Path(__file__).parent / "checks/pilot.json").read_text()),
        )
        self.assertEqual(result["baseline"]["on"], 111)
        self.assertEqual(
            [row["on"] for row in result["proposal"]["outcomes"][:2]], [133, 111]
        )
        self.assertEqual(result["midpoint"]["outcomes"][1]["on"], 133)
        self.assertNotIn("regular", json.dumps(result))
        self.assertEqual(result["origin"], "synthetic")

    def test_approval_and_reconciliation(self):
        self.data["origin"] = "operator_approved"
        with self.assertRaises(ValueError):
            self.run_day()
        self.assertEqual(self.run_day(True)["baseline"]["on"], 111)
        self.data["routes"][LOOPS[1]]["regular"][0][3] -= 1
        with self.assertRaisesRegex(ValueError, "mismatch"):
            self.run_day(True)

    def test_reject_private_and_malformed_payloads(self):
        for key, value in [
            ("names", ["example"]),
            ("schema", "shift.v2"),
            ("proposal", record(Extra(LOOPS[0], 25.0))),
        ]:
            with self.assertRaises(ValueError):
                replay(json.dumps(self.data | {key: value}).encode())
        for value in [
            b'{"x":0,"x":1}',
            b"x" * (LIMIT + 1),
            b"[]",
            b'{"data":Infinity}',
        ]:
            with self.assertRaises(ValueError):
                replay(value)
        for field, value in [
            ("ready", [[22, 1], [22, 2]]),
            ("ready", [[5, True]]),
            ("ready", [[5, 5000], [6, 1]]),
            ("regular", [[30, 29, 2, 1]]),
            ("regular", [[41, 49, 22, 22]]),
            ("spare_minutes", [20, 19]),
            ("spare_minutes", [1, 50000]),
        ]:
            self.setUp()
            self.data["routes"][LOOPS[0]][field] = value
            with self.assertRaises(ValueError):
                self.run_day()

    def test_new_departures_and_duty_overrun(self):
        # Same load profile, intentionally changed first arrival and duty budget.
        self.data["routes"][LOOPS[0]]["regular"][0][1] = 61
        self.data["limits"]["minutes"] = 22
        outcome = self.run_day()
        self.assertLess(outcome["baseline"]["on"], 111)
        self.assertEqual(outcome["proposal"]["outcomes"][-1]["duty_overrun"], 4)
        self.data["limits"]["accessible"] = False
        with self.assertRaises(ValueError):
            self.run_day()

    def test_actual_reserve_and_departures_override_illustration(self):
        route = self.data["routes"]["DUMBO"]
        self.data["limits"]["minutes"] = 22
        route["spare_minutes"] = [23, 29]
        with self.assertRaises(ValueError):
            self.run_day()
        route["spare_minutes"] = [16, 18]
        self.data["limits"]["minutes"] = 21
        self.assertEqual(self.run_day()["proposal"]["depart"], 41)
        # A regular at 35 moves the comparator to the earlier equidistant slot.
        route["regular"] = [[35, 50, 1, 1], [39, 52, 1, 1]]
        self.data["proposal"]["depart"] = 40
        out = self.run_day()
        self.assertEqual(out["proposal"]["depart"], 40)
        self.assertEqual(out["midpoint"]["depart"], 34)
        self.data["proposal"]["depart"] = 35
        with self.assertRaisesRegex(ValueError, "overlaps"):
            self.run_day()
