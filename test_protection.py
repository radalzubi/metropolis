"""Independent event-by-event oracle for the robust choice and paired panels."""

from dataclasses import replace
from pathlib import Path
import json
import unittest

from app import dispatch
from engine import Extra
from planner import Rules, world, replay, best, TRAIN
from protection import BOUNDS, FRESH, SURGE, eligible, study, optimize


def manual(w, seats, action):
    def timely(a):
        events = replay(w, seats, a)["riders"]
        return {r for r, entry in events.items() if entry["on"]}

    base, other = timely(None), timely(action)
    return len(other), len(other - base), len(base - other)


class ProtectionTest(unittest.TestCase):
    def test_ceiling_attains_worst_result(self):
        # Include a late spare that leaves ahead of a faster regular trip.
        for seed in [1001, 1022, 1030]:
            rules = Rules()
            w = world(seed, rules, True)
            for act in [Extra("DUMBO", 33), Extra("Atlantic Terminal", 39), None]:
                outcomes = [
                    manual(replace(w, overrun=i), rules.capacity, act) for i in BOUNDS
                ]
                for i in BOUNDS:
                    self.assertEqual(
                        outcomes[i][0], min(r[0] for r in outcomes[: i + 1])
                    )
                    self.assertEqual(
                        outcomes[i][2], max(r[2] for r in outcomes[: i + 1])
                    )

    def test_reserve_and_tie(self):
        rules = Rules()
        self.assertEqual(len(eligible(rules, 0)), 55)
        self.assertEqual(len(eligible(rules, 9)), 28)
        self.assertEqual(eligible(rules, 12), (None,))
        self.assertEqual(eligible(Rules(now=49), 0), (None,))
        for bad in [True, 0.1, -1, 13]:
            with self.assertRaises(ValueError):
                eligible(rules, bad)
        for limits in [
            Rules(driver=False),
            Rules(accessible=False),
            Rules(capacity=100, delay=0),
        ]:
            self.assertTrue(all(a is None for a, _, _ in optimize(limits)))

    def test_aggregate_choice_against_independent_boarding(self):
        rules = Rules(now=29, lead=8, allow="DUMBO", capacity=18)
        choices = optimize(rules)
        for cap in [0, 6, 12]:
            counts = {a: [0, 0, 0] for a in eligible(rules, cap)}
            for seed in TRAIN:
                w = replace(world(seed, rules, True), overrun=cap)
                for action in counts:
                    scores = manual(w, rules.capacity, action)
                    counts[action] = [
                        a + b for a, b in zip(counts[action], scores, strict=True)
                    ]
            a = best(counts)
            self.assertEqual((a, counts[a][0], counts[a][2]), choices[cap])

    def test_pair_preservation_and_checked_in_outcomes(self):
        data = json.loads((Path(__file__).parent / "checks/coverage.json").read_bytes())
        computed = study(Rules())
        self.assertEqual(data, json.loads(json.dumps(computed)))
        self.assertEqual(set(data["panels"]), {"fresh", "surge"})
        for label, keys in [("fresh", FRESH), ("surge", SURGE)]:
            self.assertEqual([r["seed"] for r in data["panels"][label]], list(keys))
            for row in data["panels"][label]:
                w = world(row["seed"], Rules(), True, label == "surge")
                for i in {
                    data["frozen"],
                    data["simple"],
                    data["bounds"][9]["index"],
                    0,
                }:
                    a = Rules().choices()[i]
                    self.assertEqual(tuple(row["scores"][i]), manual(w, 22, a))
        self.assertEqual(data["actions"][data["bounds"][9]["index"]]["depart"], 32)

    def test_request_scope(self):
        result = dispatch("/api/coverage", {"rules": {"lead": 20, "now": 45}}, "x")
        self.assertEqual(len(result["actions"]), 1)
        self.assertNotIn("panels", result)
        for payload in [
            {"rules": []},
            {"rules": {"driver": 1}},
            {"rules": {}, "seed": 1},
            {"rules": {"now": 7}},
        ]:
            with self.assertRaises(ValueError):
                dispatch("/api/coverage", payload, "x")

    def test_duty_and_every_new_shift_replay(self):
        rules = Rules(minutes=30)
        data = study(rules)
        index = data["bounds"][9]["index"]
        result = data["actions"][index]
        self.assertEqual(result["surge"]["over_budget"], [2301, 2310, 2323, 2331])
        for label, rows in data["panels"].items():
            for row in rows:
                r = dispatch(
                    "/api/sample",
                    dict(
                        rules=vars(rules),
                        seed=row["seed"],
                        action={"loop": result["loop"], "depart": result["depart"]},
                    ),
                    "audit",
                )
                self.assertEqual(
                    [r["user"][field] for field in data["columns"]],
                    list(row["scores"][index]),
                )
                spare = next(t for t in r["branch"]["trips"] if t["spare"])
                self.assertEqual(
                    spare["arrive"] - spare["depart"] > rules.minutes,
                    row["seed"] in result[label]["over_budget"],
                )
