"""Select one synthetic spare-trip schedule on training seeds. Evaluate it unchanged."""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import json
from statistics import mean, median, stdev

from engine import Extra, LOOPS, SLOTS, clock, cohort, simulate, summarize


@dataclass(frozen=True)
class FixedPlan:
    trip: Extra | None
    capacity: int
    delay: int
    training_seeds: tuple[int, ...]
    planning_overrun: int = 0


# Chosen before evaluation. Split the regular 07:30–07:40 gap on the disrupted loop.
NAIVE = Extra(LOOPS[0], 35)


def unique_seeds(seeds):
    result = tuple(seeds)
    if len(result) < 2 or len(set(result)) != len(result):
        raise ValueError("use at least two distinct seeds with no duplicates")
    return result


def fit(seeds, capacity=22, delay=9, *, planning_overrun=0) -> FixedPlan:
    train = unique_seeds(seeds)
    if not 1 <= capacity <= 100 or not 0 <= delay <= 60:
        raise ValueError("capacity must be 1–100 and delay 0–60")
    candidates = [None] + [Extra(loop, t) for loop in LOOPS for t in SLOTS]
    scores = {plan: [0, 0] for plan in candidates}
    for seed in train:
        people = cohort(seed, delay)
        baseline = simulate(people, capacity)
        for plan in candidates:
            results = simulate(people, capacity, plan, spare_overrun=planning_overrun)
            metrics = summarize(baseline, results, plan)
            scores[plan][0] += metrics["on_time"]
            scores[plan][1] += metrics["harmed"]

    def rank(plan):
        on_time, harmed = scores[plan]
        return (-on_time, harmed, plan is not None, plan.depart if plan else 0,
                plan.loop if plan else "")

    return FixedPlan(min(candidates, key=rank), capacity, delay, train, planning_overrun)


def paired(deltas):
    return dict(n=len(deltas), mean_change=round(mean(deltas), 3),
                median_change=median(deltas), min_change=min(deltas),
                max_change=max(deltas), sample_sd=round(stdev(deltas), 3),
                wins=sum(d > 0 for d in deltas), ties=deltas.count(0),
                losses=sum(d < 0 for d in deltas))


def plan_info(extra):
    if extra is None:
        return None
    return {"loop": extra.loop, "departure": clock(extra.depart)}


def evaluate(plan: FixedPlan, seeds, *, spare_overrun=0) -> dict:
    held = unique_seeds(seeds)
    if set(held).intersection(plan.training_seeds):
        raise ValueError("held-out and training seeds must be disjoint")
    actions = {"baseline": None, "naive": NAIVE, "selected": plan.trip}
    rows = []
    groups = {loop: dict(riders=0, saved=0, harmed=0, baseline=0, selected=0, naive=0)
              for loop in LOOPS}
    for seed in held:
        people = cohort(seed, plan.delay)
        result = {name: simulate(people, plan.capacity, action, spare_overrun=spare_overrun)
                  for name, action in actions.items()}
        for person in people:
            bucket = groups[person.loop]
            bucket["riders"] += 1
            outcomes = {key: runs[person.id]["on_time"] for key, runs in result.items()}
            for key, value in outcomes.items():
                bucket[key] += value
            bucket["saved"] += outcomes["selected"] and not outcomes["baseline"]
            bucket["harmed"] += outcomes["baseline"] and not outcomes["selected"]
        row = {key: sum(r["on_time"] for r in runs.values())
               for key, runs in result.items()}
        rows.append(dict(seed=seed, riders=len(people), **row))

    return dict(
        synthetic=True,
        interpretation="Synthetic shifts from one generator. No observed passenger data.",
        training_seeds=list(plan.training_seeds), held_out_seeds=list(held),
        capacity=plan.capacity, delay=plan.delay,
        planning_overrun=plan.planning_overrun, observed_overrun=spare_overrun,
        actions={name: plan_info(trip) for name, trip in actions.items()},
        mean_on_time_per_shift={name: round(mean(r[name] for r in rows), 3)
                                for name in actions},
        paired_on_time_changes={
            "selected_minus_"+name: paired([r["selected"]-r[name] for r in rows])
            for name in ("baseline", "naive")
        },
        held_out_rider_totals_by_loop=groups, shifts=rows,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capacity", type=int, default=22)
    parser.add_argument("--delay", type=int, default=9)
    parser.add_argument("--train-start", type=int, default=0)
    parser.add_argument("--test-start", type=int, default=20)
    parser.add_argument("--count", type=int, default=20,
                        help="number of synthetic shifts per split, 2 to 500")
    args = parser.parse_args()
    if not 2 <= args.count <= 500:
        parser.error("use between 2 and 500 shifts per split")
    train = range(args.train_start, args.train_start+args.count)
    test = range(args.test_start, args.test_start+args.count)
    if set(train).intersection(test):
        parser.error("held-out and training seeds must be disjoint")
    try:
        frozen = fit(train, args.capacity, args.delay)
        print(json.dumps(evaluate(frozen, test), indent=2, ensure_ascii=False))
    except ValueError as error:
        parser.error(str(error))
