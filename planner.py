"""Finite-action, common-random-number planning for the fictional 08:00 shift.

A loop is a FIFO sequence. Given each departure we board a contiguous slice,
so a Python integer can encode all on-time riders exactly. Counterfactual
attribution uses the same order, regardless of which buses run.
"""

from __future__ import annotations

import bisect
import hashlib
import json
import random
from dataclasses import asdict, dataclass, replace
from functools import lru_cache
from statistics import mean
from engine import (
    Rider,
    Extra,
    LOOPS,
    REGULAR,
    SLOTS,
    TRAVEL,
    OVERFLOW_PENALTY,
    DEADLINE,
    clock,
    cohort,
)

BUILD = "dispatch.2"
TRAIN = tuple(range(1000, 1032))
HOLD = tuple(range(1100, 1132))
SHOCK = tuple(range(1300, 1332))
FRESH = tuple(range(2100, 2132))
SURGE = tuple(range(2300, 2332))
SAMPLES = HOLD + SHOCK + FRESH + SURGE


@dataclass(frozen=True)
class Rules:
    capacity: int = 22
    delay: int = 9
    minutes: int = 32  # reserved one-way vehicle and staffed time
    lead: int = 6
    now: int = 15
    allow: str = "both"
    driver: bool = True
    accessible: bool = True

    def __post_init__(self):
        for name, lo, hi in [
            ("capacity", 1, 100),
            ("delay", 0, 25),
            ("minutes", 0, 60),
            ("lead", 0, 20),
            ("now", 15, 70),
        ]:
            if (
                type(getattr(self, name)) is not int
                or not lo <= getattr(self, name) <= hi
            ):
                raise ValueError(f"{name} must be a whole number from {lo} to {hi}")
        if (
            self.allow not in ("both", *LOOPS, "none")
            or type(self.driver) is not bool
            or type(self.accessible) is not bool
        ):
            raise ValueError("Invalid operator constraints")

    def choices(self):
        if not self.driver or not self.accessible:
            return (None,)
        # Reserve nominal drive + three minutes. Realized time may exceed the buffer.
        return (
            None,
            *(
                Extra(loop, t)
                for loop in LOOPS
                for t in SLOTS
                if self.allow in ("both", loop)
                and t >= self.now + self.lead
                and t > self.now
                and TRAVEL[loop] + OVERFLOW_PENALTY + 3 <= self.minutes
            ),
        )


@dataclass(frozen=True)
class World:
    people: tuple[Rider, ...]
    traffic: tuple[int, int] = (0, 0)
    overrun: int = 0

    def runtime(self, loop, spare):
        return (
            TRAVEL[loop]
            + self.traffic[LOOPS.index(loop)]
            + (OVERFLOW_PENALTY + self.overrun if spare else 0)
        )


def world(seed, rules, variable=False, shock=False, overrun=0):
    people = cohort(seed, rules.delay)
    if not variable:
        return World(tuple(people), overrun=overrun)
    rng = random.Random(82193 + seed)
    rates = [rng.uniform(0.85, 1.15) + (0.28 if shock else 0) for _ in LOOPS]
    sample = []
    for p in people:
        rate = rates[LOOPS.index(p.loop)]
        # Retain or add at most one rider per anchor, independently within a shift.
        if rng.random() < min(rate, 1):
            sample.append(p)
        if rate > 1 and rng.random() < rate - 1:
            sample.append(
                replace(
                    p,
                    id="X" + p.id[1:],
                    tie=rng.random(),
                    scheduled=p.scheduled + rng.randint(-1, 1),
                )
            )
    delays = tuple(rng.choice((-1, 0, 0, 0, 1, 2)) + (2 if shock else 0) for _ in LOOPS)
    extra = rng.choice((0, 0, 0, 1, 2, 3)) if not shock else rng.randint(5, 9)
    return World(tuple(sample), delays, extra)


def timetable(loop, action):
    schedule = [(t, False) for t in REGULAR]
    if action and loop == action.loop:
        bisect.insort(schedule, (action.depart, True))
    return schedule


def order(p):
    return p.ready, p.tie, p.id


class Batch:
    """Exact scores for this world. The unaffected loop never needs rescoring."""

    def __init__(self, w, seats):
        self.w = w
        self.seats = seats
        self.ready = {
            loop: sorted(p.ready for p in w.people if p.loop == loop) for loop in LOOPS
        }
        self.base = {loop: self.mask(loop, None) for loop in LOOPS}
        self.total = sum(b.bit_count() for b in self.base.values())

    def mask(self, loop, action):
        # Indices are FIFO positions. A late spare can precede an on-time regular.
        count = bits = 0
        times = self.ready[loop]
        for depart, spare in timetable(loop, action):
            if depart > DEADLINE:
                break
            end = min(count + self.seats, bisect.bisect_right(times, depart))
            if depart + self.w.runtime(loop, spare) <= DEADLINE:
                bits |= (1 << end) - (1 << count)
            count = end
        return bits

    def score(self, action):
        if action is None:
            return self.total, 0, 0
        old = self.base[action.loop]
        new = self.mask(action.loop, action)
        saved = (new & ~old).bit_count()
        harmed = (old & ~new).bit_count()
        return self.total + saved - harmed, saved, harmed


def rank(a, scores):
    n, _, harmed = scores[a]
    return -n, harmed, a is not None, a.depart if a else 0, a.loop if a else ""


def record(action, score=None):
    row = dict(
        loop=action.loop if action else None, depart=action.depart if action else None
    )
    if score is not None:
        row.update(on=score[0], saved=score[1], harmed=score[2])
    return row


def best(scores):
    return min(scores, key=lambda a: rank(a, scores))


def fit(rules, seeds=TRAIN):
    if len(set(seeds)) < 2 or len(set(seeds)) != len(seeds):
        raise ValueError("Use distinct training seeds")
    total = {a: [0, 0, 0] for a in rules.choices()}
    for seed in seeds:
        b = Batch(world(seed, rules, True), rules.capacity)
        for a, row in total.items():
            n, won, lost = b.score(a)
            row[0] += n
            row[1] += won
            row[2] += lost
    return best(total)


def heuristic(rules):
    return min(
        rules.choices()[1:],
        key=lambda a: (a.loop != LOOPS[0], abs(35 - a.depart), a.depart),
        default=None,
    )


def evaluate(rules, selected, seeds, *, training=TRAIN, shock=False):
    if (
        len(seeds) < 2
        or len(set(seeds)) != len(seeds)
        or set(training).intersection(seeds)
        or selected not in rules.choices()
    ):
        raise ValueError("Need a feasible frozen action and distinct unseen seeds")
    simple = heuristic(rules)
    rows = []
    for seed in seeds:
        w = world(seed, rules, True, shock)
        batch = Batch(w, rules.capacity)
        scores = {a: batch.score(a) for a in rules.choices()}
        oracle = best(scores)
        ride = w.runtime(selected.loop, True) if selected else 0
        rows.append(
            dict(
                seed=seed,
                demand=len(w.people),
                traffic=w.traffic,
                overrun=w.overrun,
                normal=scores[None][0],
                simple=scores[simple][0],
                fixed=scores[selected][0],
                hindsight=scores[oracle][0],
                best=record(oracle),
                harmed=scores[selected][2],
                saved=scores[selected][1],
                overtime=max(0, ride - rules.minutes),
            )
        )
    means = {
        k: round(mean(r[k] for r in rows), 3)
        for k in ("demand", "normal", "simple", "fixed", "hindsight", "harmed", "saved")
    }
    delta = [r["fixed"] - r["simple"] for r in rows]
    return dict(
        shock=shock,
        rows=rows,
        means=means,
        wins=sum(d > 0 for d in delta),
        losses=sum(d < 0 for d in delta),
        ties=delta.count(0),
        worst=min(delta),
        late_shifts=sum(r["overtime"] > 0 for r in rows),
        lower_than_base=sum(r["fixed"] < r["normal"] for r in rows),
    )


@lru_cache(maxsize=24)
def plan(rules):
    chosen = fit(rules)
    return chosen, dict(
        policy=record(chosen),
        heuristic=record(heuristic(rules)),
        seeds=TRAIN,
        held=evaluate(rules, chosen, HOLD),
        shock=evaluate(rules, chosen, SHOCK, shock=True),
    )


def replay(w, seats, action):
    trips, riders = [], {}
    for idx, loop in enumerate(LOOPS):
        line = sorted((p for p in w.people if p.loop == loop), key=order)
        times = [p.ready for p in line]
        for pos, p in enumerate(line):
            riders[p.id] = dict(
                pos=pos,
                loop=loop,
                ready=p.ready,
                walk=3 + p.delay,
                transfer=p.scheduled - 3,
                delay=p.delay,
                trip=None,
                depart=None,
                arrive=None,
                on=False,
            )
        head = 0
        for depart, spare in timetable(loop, action):
            available = bisect.bisect_right(times, depart)
            end = min(head + seats, available)
            t = f"{'D' if idx == 0 else 'A'}-{clock(depart)}-{'extra' if spare else 'regular'}"
            arrive = depart + w.runtime(loop, spare)
            ids = [p.id for p in line[head:end]]
            for rid in ids:
                riders[rid].update(
                    trip=t, depart=depart, arrive=arrive, on=arrive <= DEADLINE
                )
            trips.append(
                dict(
                    id=t,
                    loop=loop,
                    depart=depart,
                    spare=spare,
                    arrive=arrive,
                    before=available - head,
                    board=ids,
                    left=available - end,
                )
            )
            head = end
    trips.sort(key=lambda t: (t["depart"], t["id"]))
    return dict(trips=trips, riders=riders)


def scenario(rules, seed, overrun, action, *, sample=False):
    if action not in rules.choices():
        raise ValueError("That departure violates your operating limits")
    if sample and seed not in SAMPLES:
        raise ValueError("Choose a test shift")
    w = world(
        seed,
        rules,
        variable=sample,
        shock=sample and seed in (SHOCK + SURGE),
        overrun=overrun,
    )
    batch = Batch(w, rules.capacity)
    scores = {a: batch.score(a) for a in rules.choices()}
    picked, risk = plan(rules)
    oracle = best(scores)
    base = replay(w, rules.capacity, None)
    branch = replay(w, rules.capacity, action)
    changes = {k: [] for k in ("saved", "harmed", "earlier", "later", "same")}
    for key, r in branch["riders"].items():
        b = base["riders"][key]
        new, old = r["arrive"] or 999, b["arrive"] or 999
        group = (
            ("saved" if r["on"] else "harmed")
            if r["on"] != b["on"]
            else ("earlier" if new < old else "later" if new > old else "same")
        )
        changes[group].append(key)
    sensitivity = []
    for minutes in (0, 1, 2, 3, 4, 7, 10):
        b = Batch(replace(w, overrun=minutes), rules.capacity)
        sensitivity.append(
            dict(
                extra=minutes,
                yours=b.score(action)[0],
                fixed=b.score(picked)[0],
                simple=b.score(heuristic(rules))[0],
                nominal=b.score(Extra(LOOPS[0], 41))[0]
                if Extra(LOOPS[0], 41) in scores
                else None,
            )
        )
    config = dict(
        rules=asdict(rules),
        seed=seed,
        overrun=w.overrun,
        traffic=w.traffic,
        sample=sample,
        action=record(action),
        build=BUILD,
    )
    uid = hashlib.sha256(json.dumps(config, sort_keys=True).encode()).hexdigest()[:12]
    return dict(
        config=config,
        id=uid,
        base=base,
        branch=branch,
        changes=changes,
        prospective=risk,
        baseline=record(None, scores[None]),
        user=record(action, scores[action]),
        fixed=record(picked, scores[picked]),
        best=record(oracle, scores[oracle]),
        options=[record(a, scores[a]) for a in scores],
        sensitivity=sensitivity,
    )
