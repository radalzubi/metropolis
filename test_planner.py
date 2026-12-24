import unittest
from unittest.mock import patch
from app import dispatch
from engine import simulate, summarize
from planner import (
    Batch,
    Rules,
    TRAIN,
    HOLD,
    SHOCK,
    Extra,
    LOOPS,
    evaluate,
    heuristic,
    world,
    fit,
    plan,
    replay,
    scenario,
)


class PlannerTest(unittest.TestCase):
    def test_independent_reference(self):
        for seed, seats, delay, overrun in [
            (7, 22, 9, 0),
            (19, 18, 12, 3),
            (3, 1, 0, 7),
            (8, 100, 0, 0),
        ]:
            rules = Rules(capacity=seats, delay=delay)
            w = world(seed, rules, overrun=overrun)
            batch = Batch(w, seats)
            base = simulate(w.people, seats)
            for a in rules.choices():
                result = simulate(w.people, seats, a, spare_overrun=overrun)
                row = summarize(base, result, a)
                self.assertEqual(batch.score(a), (row["on_time"], row["saved"], row["harmed"]))
                timeline = replay(w, seats, a)
                self.assertEqual(
                    {k: r["on"] for k, r in timeline["riders"].items()},
                    {k: r["on_time"] for k, r in result.items()},
                )

    def test_trace_and_snapshots(self):
        for seed in (1, 7, 88):
            rules = Rules(now=32, lead=2)
            for a in rules.choices():
                w = world(seed, rules, True)
                left, right = [replay(w, rules.capacity, act) for act in (None, a)]
                self.assertEqual(
                    *[[t for t in r["trips"] if t["depart"] <= rules.now] for r in (left, right)]
                )
                on = 0
                seen = set()
                for t in right["trips"]:
                    self.assertTrue(seen.isdisjoint(t["board"]))
                    self.assertEqual(t["left"] + len(t["board"]), t["before"])
                    self.assertLessEqual(len(t["board"]), rules.capacity)
                    seen.update(t["board"])
                    for key in t["board"]:
                        r = right["riders"][key]
                        self.assertEqual(r["ready"], r["walk"] + r["transfer"])
                        self.assertLessEqual(r["ready"], t["depart"])
                        self.assertEqual(r["trip"], t["id"])
                        on += r["on"]
                self.assertEqual(on, Batch(w, rules.capacity).score(a)[0])

    def test_rules(self):
        self.assertEqual(len(Rules().choices()), 55)
        for changes in (
            {"driver": False},
            {"accessible": False},
            {"now": 49},
            {"minutes": 21},
            {"allow": "none"},
        ):
            self.assertEqual(Rules(**changes).choices(), (None,))
        self.assertEqual(len(Rules(minutes=22).choices()), 28)
        self.assertEqual(heuristic(Rules(allow=LOOPS[1])), Extra(LOOPS[1], 35))
        self.assertTrue(all(not a or a.depart > 38 for a in Rules(now=38, lead=0).choices()))
        for r in (
            {"lead": True},
            {"capacity": 0},
            {"allow": "any"},
            {"driver": 1},
            {"minutes": 61},
        ):
            with self.assertRaises(ValueError):
                Rules(**r)

    def test_freeze_and_shock(self):
        rules = Rules()
        with patch("planner.world", wraps=world) as tracked:
            a = fit(rules)
            self.assertEqual([c.args[0] for c in tracked.call_args_list], list(TRAIN))
        with patch("planner.fit", side_effect=AssertionError):
            r = evaluate(rules, a, HOLD)
            s = evaluate(rules, a, SHOCK, shock=True)
        self.assertGreater(s["means"]["demand"], r["means"]["demand"])
        for row in r["rows"] + s["rows"]:
            self.assertGreaterEqual(
                row["hindsight"], max(row["normal"], row["fixed"], row["simple"])
            )
            self.assertEqual(row["fixed"] - row["normal"], row["saved"] - row["harmed"])
        for invalid in (TRAIN, (42, 42), ()):
            with self.assertRaises(ValueError):
                evaluate(rules, a, invalid)

    def test_reveal_and_validation(self):
        p = dispatch("/api/preview", {}, "a")
        self.assertEqual(set(p), {"config", "base", "options"})
        self.assertEqual(set(p["options"][1]), {"loop", "depart"})
        for bad in (
            {"seed": True},
            {"action": {"loop": "DUMBO", "depart": 30}},
            {"overrun": -1},
            {"action": {"loop": None, "depart": 12}},
            {"rules": {"accessible": False}, "action": {"loop": "DUMBO", "depart": 33}},
            {"url": "https://example.invalid/"},
        ):
            with self.assertRaises(ValueError):
                dispatch("/api/race", bad, "a")

    def test_reference_outcomes(self):
        d = scenario(Rules(), 7, 0, Extra(LOOPS[0], 33))
        self.assertEqual(
            (d["baseline"]["on"], d["user"]["on"], d["best"]["depart"]), (111, 133, 33)
        )
        self.assertEqual(
            [d[mode]["riders"]["R021"]["arrive"] for mode in ("base", "branch")], [63, 53]
        )
        a = scenario(Rules(), 7, 0, Extra(LOOPS[1], 39))
        self.assertEqual((a["user"]["saved"], a["user"]["harmed"]), (7, 22))
        q = scenario(Rules(delay=0, capacity=100), 7, 0, None)
        self.assertIsNone(q["best"]["loop"])
        self.assertEqual(q["best"]["on"], 154)

    def test_every_held_shift_opens_with_identical_events(self):
        import json
        from verify_replay import verify

        selected, reports = plan(Rules())
        for kind in ("held", "shock"):
            for row in reports[kind]["rows"]:
                data = {"seed": row["seed"], "action": reports["policy"]}
                result = dispatch("/api/sample", data, "independent")
                self.assertEqual(result["fixed"]["on"], row["fixed"])
                self.assertEqual(len(result["branch"]["riders"]), row["demand"])
                self.assertEqual(len(result["changes"]["harmed"]), row["harmed"])
                self.assertEqual(result["best"]["on"], row["hindsight"])
                self.assertEqual(result["id"], verify(json.dumps(result).encode()))
        result["branch"]["trips"][0]["left"] += 1
        with self.assertRaises(ValueError):
            verify(json.dumps(result).encode())
        with self.assertRaises(ValueError):
            dispatch("/api/sample", dict(seed=1300, overrun=0), "session")
        with self.assertRaises(ValueError):
            dispatch("/api/sample", dict(seed=1000), "session")

    def test_sample_memo_reproducible(self):
        from pathlib import Path
        from shift import report

        self.assertEqual(
            (Path(__file__).parent / "web/shift.html").read_text().strip(), report().strip()
        )
        self.assertIn("$25–$55", report(25, 55))
        with self.assertRaises(ValueError):
            report(-2, 11)
