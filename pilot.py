"""Local aggregate shift replay. Never accepts names, account IDs, coordinates or URLs."""

from bisect import bisect_right
from hashlib import sha256
from pathlib import Path
import argparse
import json

from engine import LOOPS, Extra, DEADLINE, clock
from local_server import decode
from planner import Rules, record

SAMPLE = Path(__file__).resolve().parent / "checks" / "disruption.json"
LIMIT = 65536


def exact(obj, keys):
    if type(obj) is not dict or set(obj) != set(keys.split()):
        raise ValueError("Unexpected fields. Use aggregate shift.v1 data only.")


def integer(x, lo, hi):
    if type(x) is not int or not lo <= x <= hi:
        raise ValueError(f"Expected whole number between {lo} and {hi}")
    return x


def series(rows, maximum):
    if type(rows) is not list or not 1 <= len(rows) <= maximum:
        raise ValueError("Missing or oversized time series")
    latest = -1
    for row in rows:
        if type(row) is not list or not row:
            raise ValueError("Malformed aggregate record")
        latest = integer(row[0], latest + 1, 100)
        yield row


def validate(source):
    """Every stop has its own ready counts and observed trip checksums."""
    exact(source, "schema origin limits proposal routes")
    if source["schema"] != "shift.v1" or source["origin"] not in (
        "synthetic",
        "operator_approved",
    ):
        raise ValueError("Specify a permitted source")
    exact(source["limits"], "capacity minutes lead now allow driver accessible")
    rules = Rules(**source["limits"])
    exact(source["proposal"], "loop depart")
    integer(source["proposal"]["depart"], 21, 49)
    chosen = Extra(**source["proposal"])
    routes = source["routes"]
    if type(routes) is not dict or set(routes) != set(LOOPS):
        raise ValueError("Need both pickup groups")
    checked = {}
    candidates = []
    for loop in LOOPS:
        data = routes[loop]
        exact(data, "ready regular spare_minutes")
        ready = []
        for row in series(data["ready"], 101):
            if len(row) != 2:
                raise ValueError("Expected [minute, newly ready]")
            n = integer(row[1], 1, 5000)
            if len(ready) + n > 5000:
                raise ValueError("Maximum of 5000 riders per loop")
            ready.extend([row[0]] * n)
        trips = []
        for row in series(data["regular"], 50):
            if len(row) != 4:
                raise ValueError("Expected [depart, arrive, capacity, boarded]")
            t, arr, seats, load = row
            integer(arr, t + 1, t + 120)
            integer(seats, 1, 100)
            integer(load, 0, seats)
            trips.append(tuple(row))
        bounds = data["spare_minutes"]
        if type(bounds) is not list or len(bounds) != 2:
            raise ValueError("Provide low and high spare durations")
        lo = integer(bounds[0], 1, 120)
        hi = integer(bounds[1], lo, 120)
        checked[loop] = (ready, trips, (lo, hi))
        # A logged departure supersedes the illustrative regular timetable.
        busy = {t[0] for t in trips}
        if (
            rules.driver
            and rules.accessible
            and rules.allow in ("both", loop)
            and lo + 3 <= rules.minutes
        ):
            candidates.extend(
                Extra(loop, t)
                for t in range(21, 50)
                if t not in busy and t >= rules.now + rules.lead and t > rules.now
            )
    if chosen not in candidates:
        raise ValueError(
            "Proposed departure violates operator limits or overlaps a regular trip"
        )
    simple = min(
        candidates, key=lambda a: (a.loop != LOOPS[0], abs(35 - a.depart), a.depart)
    )
    return rules, chosen, simple, checked


def board(ready, trips, spare=None):
    # Rank, not identity, pairs the same FIFO position across counterfactual runs.
    rank = on = 0
    for depart, arrive, capacity, actual in (
        trips if spare is None else sorted([*trips, spare])
    ):
        end = min(rank + capacity, bisect_right(ready, depart))
        if spare is None and end - rank != actual:
            raise ValueError(
                "Baseline load mismatch at "
                + clock(depart)
                + ". Resolve before comparing."
            )
        if arrive <= DEADLINE:
            on |= (1 << end) - (1 << rank)
        rank = end
    return on, len(ready) - rank


def replay(raw, approved=False):
    if not 0 < len(raw) <= LIMIT:
        raise ValueError("Provide at most 64 KiB of aggregate input")
    source = decode(raw)
    if source.get("origin") == "operator_approved" and approved is not True:
        raise ValueError("Confirm permission to replay this redacted historical day")
    rules, chosen, simple, groups = validate(source)
    original = {loop: board(ready, trips) for loop, (ready, trips, _) in groups.items()}
    total = sum(x.bit_count() for x, _ in original.values())

    def project(action):
        ready, trips, (lo, hi) = groups[action.loop]
        old = original[action.loop][0]
        outputs = []
        for run in range(lo, hi + 1):
            new, waiting = board(
                ready, trips, (action.depart, action.depart + run, rules.capacity, None)
            )
            saved = (new & ~old).bit_count()
            harmed = (old & ~new).bit_count()
            outputs.append(
                dict(
                    minutes=run,
                    on=total + saved - harmed,
                    net=saved - harmed,
                    saved=saved,
                    harmed=harmed,
                    unserved_on_loop=waiting,
                    duty_overrun=max(0, run - rules.minutes),
                )
            )
        return dict(**record(action), outcomes=outputs)

    return dict(
        schema="replay.v1",
        origin=source["origin"],
        input_sha256=sha256(raw).hexdigest(),
        baseline=dict(
            on=total,
            groups={
                loop: dict(
                    ready=len(groups[loop][0]), on=mask.bit_count(), unserved=unserved
                )
                for loop, (mask, unserved) in original.items()
            },
        ),
        proposal=project(chosen),
        midpoint=project(simple),
        note="Aggregate FIFO model. Regular loads reconciled. Replayed spare outcomes are estimates. No dispatch.",
    )


def read(path):
    if not path.is_file() or path.is_symlink():
        raise ValueError("Expected a regular local JSON file")
    with path.open("rb") as f:
        return f.read(LIMIT + 1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, nargs="?", default=SAMPLE)
    parser.add_argument(
        "--approved",
        action="store_true",
        help="Confirm operator permission for a redacted historical replay",
    )
    args = parser.parse_args()
    try:
        print(json.dumps(replay(read(args.file), args.approved), indent=2))
    except (ValueError, OSError, RecursionError, UnicodeError) as e:
        parser.error(
            str(e)
            if type(e) is ValueError
            else "Unreadable shift. Check the input and its format."
        )
