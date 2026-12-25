#!/usr/bin/env python3
"""Run python3 public/check_advice.py from the Metropolis root with Node installed.

Independent reference for the default noon advice experiment. Only the raw
hourly estimates, transfer time and scheduled train times come from the feed.
Assign passengers to seats in arrival order on one line at a time, without
using the JavaScript engine's event queue, traveler logs or policy summaries.
"""
from bisect import bisect_left
from decimal import Decimal, ROUND_HALF_UP
import json
from pathlib import Path
import subprocess


ROOT = Path(__file__).resolve().parents[1]
NOON = 12 * 3600
PATIENCE = 90 * 60
BEDFORD_ACCESS = 6 * 60
MARCY_ACCESS = 11 * 60
NOON_WALK = 18 * 60
EXIT = 4 * 60
PLACES = {"L": 14, "M": 12, "6": 8}


def read_feed():
    # Read the JSON payload as data. Do not run the browser module in Python.
    script = (ROOT / "lab/timetable.js").read_text(encoding="utf-8")
    payload = script.split("const Timetable=", 1)[1].lstrip()
    return json.JSONDecoder().raw_decode(payload)[0]


def entries(days):
    """Calculate the hourly mean before rounding. Number people chronologically."""
    ready = {}
    for hour in range(8, 15):
        rows = [row for row in days if int(row["hour_of_day"]) == hour]
        if sorted(row["day_of_week"] for row in rows) != ["Thursday", "Tuesday", "Wednesday"]:
            raise ValueError(f"Missing or duplicate weekday at {hour}")
        mean = sum(Decimal(str(row["n"])) for row in rows) / len(rows)
        count = int(mean.to_integral_value(rounding=ROUND_HALF_UP))
        for i in range(count):
            ready[len(ready) + 1] = hour * 3600 + (2 * i + 1) * 1800 // count
    return ready


def seat_index(schedule):
    """Expand each scheduled train into its available places in departure order."""
    seats = {}
    for line, capacity in PLACES.items():
        slots = [(dep, arr) for dep, arr in sorted(schedule[line])
                 if line != "L" or dep >= NOON for _ in range(capacity)]
        seats[line] = tuple(zip(*slots))
    return seats


def assign(seats, ready):
    """Give each rider the earliest unused seat. An expiry consumes no seat."""
    departures, arrivals = seats
    cursor = 0
    result = {}
    for t, rider in sorted((time, rider) for rider, time in ready.items()):
        cursor = bisect_left(departures, t, cursor)
        if cursor < len(departures) and departures[cursor] <= t + PATIENCE:
            result[rider] = arrivals[cursor]
            cursor += 1
    return result


def summarize(base, arrival, advised, pin):
    common = base.keys() & arrival.keys()
    earlier = {i for i in common if arrival[i] < base[i]}
    later = {i for i in common if arrival[i] > base[i]}
    return dict(
        earlier=len(earlier), later=len(later),
        rescued=len(arrival.keys() - base.keys()),
        failed=len(base.keys() - arrival.keys()),
        seconds=sum(base[i] - arrival[i] for i in common),
        pin=arrival.get(pin), advisedLater=len(later & advised),
    )


def reference(feed):
    ready = entries(feed["days"])
    pin = next(i for i, t in ready.items() if t - BEDFORD_ACCESS >= 11 * 3600 + 40 * 60)
    # Every third affected traveler already took the M from home. Nobody
    # boards the L before noon. Use the half-open platform occupancy interval.
    diverted = {i: t - BEDFORD_ACCESS + MARCY_ACCESS for i, t in ready.items()
                if i != pin and i % 3 == 0 and t < NOON}
    direct = {i: t for i, t in ready.items() if i not in diverted}
    queue = sorted((t, i) for i, t in direct.items() if t <= NOON < t + PATIENCE)
    seats = seat_index(feed["sched"])

    def finish(advised):
        ride_l = assign(seats["L"], {i: t for i, t in direct.items() if i not in advised})
        via_m = diverted.copy()
        via_m.update(dict.fromkeys(advised, NOON + NOON_WALK))
        ride_m = assign(seats["M"], via_m)
        ride_6 = assign(seats["6"], {i: t + feed["walk"] for i, t in ride_m.items()})
        return {i: t + EXIT for route in (ride_l, ride_6) for i, t in route.items()}

    advised = set()
    base = finish(advised)
    summaries = [summarize(base, base, advised, pin)]
    for _, rider in reversed(queue):
        advised.add(rider)
        summaries.append(summarize(base, finish(advised), advised, pin))
    return summaries


def check_reference(rows):
    # Frozen default checks catch common input changes even if both solvers agree.
    assert len(rows) == 122
    assert rows[0]["pin"] == 46020
    assert rows[18]["pin"] == 45690
    assert rows[29]["pin"] == 45930
    assert rows[30]["pin"] == 46410
    assert rows[-1] == dict(earlier=116, later=117, rescued=4, failed=0,
                            seconds=-219870, pin=49770, advisedLater=117)
    best = max(range(len(rows)), key=lambda k: rows[k]["seconds"])
    assert best == 41 and rows[best]["seconds"] == 63630
    safe = [r for r in rows if not r["later"] and not r["failed"]]
    assert max(r["seconds"] for r in safe) == rows[12]["seconds"] == 34500


def main():
    expected = reference(read_feed())
    check_reference(expected)
    program = """
const advice = require('./lab/advice')
const [count, fields] = JSON.parse(process.argv[1])
const rows = Array.from({length: count}, (_, k) => {
  const run = advice.evaluate(k)
  return Object.fromEntries(fields.map(key => [key, run[key]]))
})
process.stdout.write(JSON.stringify(rows))
"""
    args = json.dumps([len(expected), list(expected[0])])
    actual = json.loads(subprocess.check_output(["node", "-e", program, args], cwd=ROOT))
    if len(actual) != len(expected):
        raise AssertionError(f"Expected {len(expected)} policies, got {len(actual)}")
    for k, (want, got) in enumerate(zip(expected, actual)):
        for key, value in want.items():
            if key not in got or type(got[key]) is not type(value) or got[key] != value:
                raise AssertionError(f"k={k} {key}: expected {value}, got {got.get(key, 'missing')}")
    print(f"{len(expected)} noon advice policies matched the independent seat assignment "
          f"on all {len(expected[0])} fields.")


if __name__ == "__main__":
    main()
