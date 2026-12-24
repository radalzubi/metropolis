"""A fully synthetic last-mile shift. Times are minutes after 07:00 local."""
from __future__ import annotations

import argparse
from collections import deque
from dataclasses import dataclass
import json
import random
from typing import Sequence


LOOPS = ("DUMBO", "Atlantic Terminal")
REGULAR = tuple(range(20, 71, 10))
SLOTS = tuple(t for t in range(21, 50) if t not in REGULAR)
DEADLINE = 60
TRAVEL = {"DUMBO": 13, "Atlantic Terminal": 17}
OVERFLOW_PENALTY = 6


def clock(t: int) -> str:
    return f"{7 + t // 60:02d}:{t % 60:02d}"


@dataclass(frozen=True)
class Rider:
    id: str
    loop: str
    scheduled: int
    delay: int
    tie: float

    @property
    def ready(self) -> int:
        return self.scheduled + self.delay


@dataclass(frozen=True)
class Extra:
    loop: str
    depart: int


def cohort(seed: int, delay: int) -> list[Rider]:
    """Generate once. Every policy sees the same people and tie order."""
    rng = random.Random(seed)
    riders = []
    # Arrival waves at two representative pickup points, before disruption.
    for loop, waves in (
        (LOOPS[0], ((16, 17), (24, 25), (31, 26), (38, 14))),
        (LOOPS[1], ((16, 22), (25, 21), (34, 22), (40, 9))),
    ):
        for time, size in waves:
            for _ in range(size):
                scheduled = time + rng.randint(-2, 2)
                # Some DUMBO-bound riders walk to an alternative pickup.
                affected = loop == LOOPS[0] and rng.random() < 0.72
                riders.append(Rider(f"R{len(riders)+1:03d}", loop, scheduled,
                                    delay if affected else 0, rng.random()))
    return riders


def simulate(riders: Sequence[Rider], capacity: int, extra: Extra | None = None,
             *, spare_overrun: int = 0) -> dict:
    """Board the first available trip, first ready first served. No clairvoyance."""
    if type(spare_overrun) is not int or not 0 <= spare_overrun <= 60:
        raise ValueError("extra drive time must be 0–60 whole minutes")
    if capacity < 1:
        raise ValueError("capacity must be positive")
    if extra and (extra.loop not in LOOPS or extra.depart not in SLOTS):
        raise ValueError("extra must use a listed loop and available departure slot")
    if len({r.id for r in riders}) != len(riders) or any(r.loop not in LOOPS for r in riders):
        raise ValueError("check rider ids and loops")
    results = {}
    for loop in LOOPS:
        queue = deque(sorted((r for r in riders if r.loop == loop),
                             key=lambda r: (r.ready, r.tie, r.id)))
        schedule = [(t, False) for t in REGULAR]
        if extra and extra.loop == loop:
            schedule.append((extra.depart, True))
        for depart, spare in sorted(schedule):
            arrival = depart + TRAVEL[loop] + (OVERFLOW_PENALTY + spare_overrun if spare else 0)
            for _ in range(capacity):
                if not queue or queue[0].ready > depart:
                    break
                rider = queue.popleft()
                results[rider.id] = dict(
                    trip="spare" if spare else "regular", depart=clock(depart),
                    wait_minutes=depart-rider.ready, arrival=clock(arrival),
                    on_time=arrival <= DEADLINE)
        for rider in queue:
            results[rider.id] = dict(trip=None, depart=None, wait_minutes=None,
                                     arrival=None, on_time=False)
    return results


def summarize(base: dict, result: dict, extra: Extra | None) -> dict:
    if base.keys() != result.keys():
        raise ValueError("paired runs must contain the same riders")
    on_time = sum(r["on_time"] for r in result.values())
    return dict(
        loop=extra.loop if extra else None,
        departure=clock(extra.depart) if extra else None,
        on_time=on_time,
        late=len(result)-on_time,
        unserved=sum(r["trip"] is None for r in result.values()),
        saved=sum(not base[k]["on_time"] and v["on_time"] for k, v in result.items()),
        harmed=sum(base[k]["on_time"] and not v["on_time"] for k, v in result.items()),
    )


def run(seed=7, capacity=22, delay=9, rider=None) -> dict:
    if not 0 <= delay <= 60 or not 1 <= capacity <= 100:
        raise ValueError("use delay 0–60 minutes and capacity 1–100")
    people = cohort(seed, delay)
    by_id = {r.id: r for r in people}
    if rider is not None and rider not in by_id:
        raise ValueError(f"unknown rider, select R001 through R{len(people):03d}")
    base = simulate(people, capacity)
    baseline = summarize(base, base, None)
    candidates = [Extra(loop, slot) for loop in LOOPS for slot in SLOTS]
    plans = [(summarize(base, simulate(people, capacity, p), p), p) for p in candidates]
    # Keep the no-extra alternative on a tie, then the earlier departure.
    def rank(item):
        row, p = item
        return (-row["on_time"], row["harmed"], p is not None,
                p.depart if p else 0, p.loop if p else "")
    plans.sort(key=rank)
    best, opt = min([(baseline, None), *plans], key=rank)
    result = simulate(people, capacity, opt)
    saved_ids = [k for k in by_id if result[k]["on_time"] and not base[k]["on_time"]]
    harmed_ids = [k for k in by_id if not result[k]["on_time"] and base[k]["on_time"]]
    k = rider if rider is not None else next(iter(saved_ids + harmed_ids), people[0].id)
    person = by_id[k]
    return dict(
        scenario=dict(
            synthetic=True, name="Brooklyn Navy Yard • hypothetical York Street service disruption",
            seed=seed, riders=len(people), capacity=capacity, deadline=clock(DEADLINE),
            disrupted_walk_delay_minutes=delay, regular_departures=[clock(t) for t in REGULAR],
            regular_minutes=TRAVEL.copy(), spare_extra_minutes=OVERFLOW_PENALTY,
            objective="Maximize arrivals by 08:00, then minimize newly late riders.",
            late_includes_unserved=True,
            decision_context="Best on this synthetic manifest, not a forecast.",
        ),
        baseline=baseline, best=best, plans=[p[0] for p in plans],
        saved_ids=saved_ids, harmed_ids=harmed_ids,
        trace=dict(rider=k, loop=person.loop, scheduled_pickup_arrival=clock(person.scheduled),
                   disruption_minutes=person.delay, ready_at=clock(person.ready),
                   baseline=base[k], best=result[k]),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--capacity", type=int, default=22, help="seats per bus, 1 to 100")
    parser.add_argument("--delay", type=int, default=9, help="extra walk, 0 to 60 minutes")
    parser.add_argument("--rider", help="rider to trace, e.g. R001")
    args = parser.parse_args()
    try:
        print(json.dumps(run(**vars(args)), indent=2, ensure_ascii=False))
    except ValueError as error:
        parser.error(str(error))
