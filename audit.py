"""Auditable timing and matched-seed equivalence. No network, model or files needed."""

from __future__ import annotations

import cProfile
from hashlib import sha256
import json
import math
import platform
import pstats
import resource
from statistics import median
from time import perf_counter_ns

from engine import Extra, LOOPS, simulate, summarize
from planner import BUILD, Rules, Batch, plan, scenario, world


def legacy(w, rules):
    before = simulate(w.people, rules.capacity)
    out = []
    for a in rules.choices():
        r = simulate(w.people, rules.capacity, a, spare_overrun=w.overrun)
        s = summarize(before, r, a)
        out.append((s["on_time"], s["saved"], s["harmed"]))
    return out


def masks(w, rules):
    b = Batch(w, rules.capacity)
    return [b.score(a) for a in rules.choices()]


def distribution(values):
    return dict(
        n=len(values),
        median_us=median(values),
        p95_us=sorted(values)[math.ceil(0.95 * len(values)) - 1],
        samples_us=values,
    )


def measure(fn, *args, **kwargs):
    start = perf_counter_ns()
    value = fn(*args, **kwargs)
    return value, (perf_counter_ns() - start) / 1000


def profile(fn, w, rules):
    profiler = cProfile.Profile()
    profiler.runcall(fn, w, rules)
    stats = pstats.Stats(profiler).stats
    return [
        dict(function=key[2], calls=row[1], exclusive_us=round(1e6 * row[2], 2))
        for key, row in sorted(stats.items(), key=lambda pair: -pair[1][2])[:6]
    ]


def audit():
    rules = Rules()
    slow = []
    fast = []
    matched = []
    profiles = {f.__name__: profile(f, world(7, rules), rules) for f in (legacy, masks)}
    for seed in (0, 1, 7, 19, 91):
        for seats in (1, 22, 100):
            for walk in (0, 9, 18):
                for late in (0, 7):
                    r = Rules(capacity=seats, delay=walk)
                    w = world(seed, r, overrun=late)
                    if len(matched) % 2:
                        result, t = measure(masks, w, r)
                        base, b = measure(legacy, w, r)
                    else:
                        base, b = measure(legacy, w, r)
                        result, t = measure(masks, w, r)
                    if result != base:
                        raise RuntimeError((seed, seats, walk, late))
                    digest = sha256(json.dumps(result).encode()).hexdigest()
                    matched.append(
                        dict(
                            seed=seed,
                            seats=seats,
                            walk=walk,
                            late=late,
                            matches=len(result),
                            scores_sha256=digest,
                        )
                    )
                    slow.append(b)
                    fast.append(t)
    warm = []
    cold = []
    user = Extra(LOOPS[0], 33)
    for seed in range(24):
        plan.cache_clear()
        first, c = measure(scenario, rules, seed, 0, user)
        second, h = measure(scenario, rules, seed, 0, user)
        if first != second:
            raise RuntimeError("Plan cache changed the run")
        cold.append(c)
        warm.append(h)
    chosen, prospective = plan(rules)
    examples = {}
    for name, seed, r, a, sample in [
        ("missed", 7, rules, user, False),
        ("harm", 7, rules, Extra(LOOPS[1], 39), False),
        ("quiet", 7, Rules(capacity=100, delay=0), None, False),
        ("surge", 1315, rules, chosen, True),
    ]:
        result = scenario(r, seed, 0, a, sample=sample)
        item = {
            k: result[k]
            for k in (
                "id",
                "config",
                "baseline",
                "user",
                "fixed",
                "best",
                "changes",
                "sensitivity",
            )
        }
        item["R021"] = {k: result[k]["riders"].get("R021") for k in ("base", "branch")}
        examples[name] = item
    if [examples[v]["user"]["on"] for v in ("missed", "harm", "quiet")] != [133, 96, 154]:
        raise RuntimeError("Reference case drift")
    return dict(
        build=BUILD,
        python=platform.python_version(),
        system=platform.system(),
        machine=platform.machine(),
        peak_process_rss_bytes=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        * (1 if platform.system() == "Darwin" else 1024),
        workload="90 paired synthetic shifts. Generate once, alternate timing order. Score all 55 options, no serialization.",
        matched_actions=sum(x["matches"] for x in matched),
        paired=matched,
        reference=distribution(slow),
        masks=distribution(fast),
        ratio_of_medians=median(slow) / median(fast),
        profile=profiles,
        full_races=dict(seeds=list(range(24)), cold=distribution(cold), warm=distribution(warm)),
        examples=examples,
        prospective=prospective,
    )


if __name__ == "__main__":
    print(json.dumps(audit(), indent=2))
