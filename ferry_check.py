"""Stress DUMBO with published NYC Ferry call times and invented transfer demand."""
from collections import Counter
from datetime import date
from hashlib import sha256
from itertools import product
import json

from engine import Extra, REGULAR, Rider, clock, simulate, summarize
from planner import Batch, Rules, World, best
from schedule import Call, Snapshot, connection

# All Fall 2025 weekday DUMBO calls in [07:00, 08:00), both directions.
# Source, assumptions and interpretation in EXTERNAL.md.
CALLS = (9, 13, 33, 35, 53, 56)
RULES = Rules(allow="DUMBO", capacity=22)
WALKS = (3, 5, 7, 9, 11, 13)
LOADS = (8, 16, 24, 32)
DELAYS = (0, 3, 6)
SPARES = (33, 35, 39)


def transfer_check():
    calls = tuple(Call(f"call-{m}", "DUMBO", 1, "East River", clock(m)+":00", None)
                  for m in CALLS)
    panel = Snapshot(date(2025, 9, 9), sha256(bytes(CALLS)).hexdigest(), calls)
    departures = (*REGULAR, *(a.depart for a in RULES.choices() if a))
    comparisons = 0
    for (minute, call), walk, departure in product(zip(CALLS, calls), WALKS, departures):
        actual = connection(panel, call, clock(departure)+":00", 60*walk)
        if actual != (minute + walk <= departure):
            raise ValueError(f"Transfer mismatch at {minute}, {walk}, {departure}")
        comparisons += 1
    return comparisons


def score_panel(walk, load, delay):
    people = tuple(Rider(f"{m}-{n}", "DUMBO", m, walk, n/load)
                   for m in CALLS for n in range(load))
    fast = Batch(World(people, overrun=delay), RULES.capacity)
    baseline = simulate(people, RULES.capacity)
    scores = {}
    for choice in RULES.choices():
        result = simulate(people, RULES.capacity, choice, spare_overrun=delay)
        reference = summarize(baseline, result, choice)
        expected = (reference["on_time"], reference["saved"], reference["harmed"])
        scores[choice] = fast.score(choice)
        if scores[choice] != expected:
            raise ValueError(f"Score mismatch at {walk}, {load}, {delay}, {choice}")
    return scores


def evaluate():
    winners = Counter()
    delta = {m: Counter(better=0, tied=0, worse=0) for m in SPARES}
    example = {}
    comparisons = 0
    for walk, load, delay in product(WALKS, LOADS, DELAYS):
        scores = score_panel(walk, load, delay)
        if walk == 3 and load == 16:
            example[delay] = {"regular": scores[None][0],
                              "on_saved_harmed": scores[Extra("DUMBO", 39)]}
        comparisons += len(scores)
        winner = best(scores)
        winners[clock(winner.depart) if winner else "park"] += 1
        for m in SPARES:
            _, gained, lost = scores[Extra("DUMBO", m)]
            delta[m]["better" if gained > lost else "worse" if gained < lost else "tied"] += 1
    return {"0739_example_by_delay": example,
            "transfer_checks": transfer_check(), "scenarios": sum(winners.values()),
            "action_checks": comparisons, "hindsight_tiebreak": winners,
            "compared_to_regular_service": {clock(m): counts for m, counts in delta.items()}}


if __name__ == "__main__":
    print(json.dumps(evaluate(), indent=2, sort_keys=True))
