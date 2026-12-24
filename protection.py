"""How does a bound on the spare's unplanned delay change a decision?

The choice for each bound is frozen on TRAIN before the two evaluation panels.
Changing the bound never alters the future shifts or their realized travel times.
"""

from dataclasses import replace
from functools import lru_cache
import json
from engine import LOOPS, TRAVEL, OVERFLOW_PENALTY
from planner import (
    Batch,
    Rules,
    TRAIN,
    HOLD,
    SHOCK,
    FRESH,
    SURGE,
    best,
    heuristic,
    plan,
    record,
    world,
)

BOUNDS = range(13)
TRAFFIC_LIMIT = 2


def eligible(rules, cap):
    """Nominal drive, at least three minutes of padding and the stated traffic bound."""
    if type(cap) is not int or cap not in BOUNDS:
        raise ValueError("Choose zero through twelve spare delay minutes")
    reserve = max(3, TRAFFIC_LIMIT + cap)
    return tuple(
        a
        for a in rules.choices()
        if not a or TRAVEL[a.loop] + OVERFLOW_PENALTY + reserve <= rules.minutes
    )


def optimize(rules):
    # One extra vehicle only. With fixed FIFO order the spare either meets the
    # deadline or misses it. Stretching its drive cannot improve any deadline
    # crossing and never affects another boarding. The maximum is the worst case.
    worlds = tuple(world(seed, rules, True) for seed in TRAIN)
    frontier = []
    for cap in BOUNDS:
        totals = {a: [0, 0, 0] for a in eligible(rules, cap)}
        for w in worlds:
            batch = Batch(replace(w, overrun=cap), rules.capacity)
            for a, total in totals.items():
                n, saved, harmed = batch.score(a)
                total[0] += n
                total[1] += saved
                total[2] += harmed
        chosen = best(totals)
        frontier.append((chosen, totals[chosen][0], totals[chosen][2]))
    return frontier


def panel(rules, actions, seeds, shock):
    """Preserve pairs across decisions, along with real counts behind each mean."""
    rows = []
    for seed in seeds:
        w = world(seed, rules, True, shock)
        batch = Batch(w, rules.capacity)
        scores = [batch.score(a) for a in actions]
        rows.append(
            dict(
                seed=seed,
                traffic=w.traffic,
                overrun=w.overrun,
                riders=len(w.people),
                scores=scores,
            )
        )
    return rows


def summarize(rows, index, action, rules):
    over_budget = []
    if action:
        loop = action.loop
        for r in rows:
            minutes = (
                TRAVEL[loop]
                + OVERFLOW_PENALTY
                + r["traffic"][LOOPS.index(loop)]
                + r["overrun"]
            )
            if minutes > rules.minutes:
                over_budget.append(r["seed"])
    pairs = [
        (r["scores"][index][0] - r["scores"][0][0], r["scores"][index][2], r["seed"])
        for r in rows
    ]
    n = len(pairs)
    worst = min(pairs, key=lambda p: (p[0], -p[1], p[2]))
    return dict(
        net=sum(p[0] for p in pairs) / n,
        harmed=sum(p[1] for p in pairs) / n,
        losses=sum(p[0] < 0 for p in pairs),
        over_budget=over_budget,
        worst=worst[0],
        seed=worst[2],
    )


def study(rules):
    if (
        set(FRESH + SURGE).intersection(TRAIN + HOLD + SHOCK)
        or len(set(FRESH + SURGE)) != 64
    ):
        raise RuntimeError("Overlapping shift panels")
    actions = rules.choices()
    frozen = plan(rules)[0]
    frontier = optimize(rules)
    raw = dict(
        fresh=panel(rules, actions, FRESH, False),
        surge=panel(rules, actions, SURGE, True),
    )
    outputs = []
    for i, a in enumerate(actions):
        outputs.append(
            dict(
                **record(a),
                **{k: summarize(rows, i, a, rules) for k, rows in raw.items()},
            )
        )
    caps = [
        dict(cap=i, index=actions.index(a), train_total=total, train_harmed=harmed)
        for i, (a, total, harmed) in enumerate(frontier)
    ]
    return dict(
        schema="coverage.v1",
        rules=vars(rules),
        train=TRAIN,
        road_max=TRAFFIC_LIMIT,
        frozen=actions.index(frozen),
        simple=actions.index(heuristic(rules)),
        bounds=caps,
        actions=outputs,
        columns=["on", "saved", "harmed"],
        panels=raw,
    )


@lru_cache(maxsize=20)
def compact(rules):
    return {k: v for k, v in study(rules).items() if k != "panels"}


if __name__ == "__main__":
    print(json.dumps(study(Rules()), separators=(",", ":")))
