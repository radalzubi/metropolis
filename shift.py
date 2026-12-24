"""Render a compact, printable recommendation for a hypothetical operator."""

from __future__ import annotations

import argparse
from statistics import mean
from planner import Rules, plan, world, HOLD, LOOPS, replay, clock


def report(cost_low=None, cost_high=None):
    if cost_low is None and cost_high is None:
        cost = "No price supplied. Obtain the incremental shift quote before committing."
    else:
        if (
            any(type(v) is not int or not 0 <= v <= 1000000 for v in (cost_low, cost_high))
            or cost_high < cost_low
        ):
            raise ValueError("Supply both ends of an incremental USD cost range")
        cost = f"Operator assumption of ${cost_low:,}–${cost_high:,} for the extra trip. No value of time assumed."
    rules = Rules()
    action, results = plan(rules)
    held, shock = results["held"], results["shock"]
    m = held["means"]
    groups = {l: dict(riders=0, saved=0, harmed=0) for l in LOOPS}
    for seed in HOLD:
        w = world(seed, rules, True)
        before, after = [replay(w, rules.capacity, a)["riders"] for a in (None, action)]
        for k, r in before.items():
            bucket = groups[r["loop"]]
            bucket["riders"] += 1
            bucket["saved"] += not r["on"] and after[k]["on"]
            bucket["harmed"] += r["on"] and not after[k]["on"]
    rows = "".join(
        f"<tr><td>{k}</td><td>{v['riders']:,}</td><td>{v['saved']:,}</td><td>{v['harmed']:,}</td></tr>"
        for k, v in groups.items()
    )
    net = mean(r["fixed"] - r["normal"] for r in held["rows"])
    shock_net = mean(r["fixed"] - r["normal"] for r in shock["rows"])
    return f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Metropolis · Sample shift decision</title>
<link rel="stylesheet" href="shift.css">
<main>
<header>METROPOLIS &nbsp; / &nbsp; OPERATIONS &nbsp; 01 <span>SYNTHETIC REPLAY</span></header>
<div class="label">Brooklyn Navy Yard &nbsp; · &nbsp; Weekday &nbsp; · &nbsp; 08:00 deadline</div>
<h1>Test {action.loop} at {clock(action.depart)}.</h1>
<p>In a hypothetical York St bypass, split the 07:30–07:40 gap with one accessible spare.
Reserve a driver for 32 minutes from pickup. Keep the other loop unchanged.</p>
<section><div><strong>+{net:.2f}</strong>on time per shift</div><div><strong>{m["normal"]:.2f} → {m["fixed"]:.2f}</strong>regular → with spare</div><div><strong>{m["fixed"] - m["simple"]:+.2f}</strong>vs. midpoint rule</div></section>
<h2>Who gains across 32 held-out shifts?</h2>
<table><thead><tr><th>Pickup</th><th>Rider observations</th><th>Newly on time</th><th>Newly late</th></tr></thead><tbody>{rows}</tbody></table>
<p>The fixed plan tied the simple midpoint rule on {held["ties"]} of 32 shifts. The extra bus explains the gain.
A planner with perfect foresight reached {m["hindsight"]:.2f} on time per shift. That score cannot be promised.</p>
<h2>When to hold the spare</h2>
<p>Under heavier demand, two more minutes on both loops and 5–9 extra minutes on the spare, the net gain fell to
{shock_net:+.2f}. The plan did worse than regular service on {shock["lower_than_base"]} of 32 shifts and made
{shock["means"]["harmed"]:.2f} riders late on average. Recheck the drive time, access and staffing before any pilot.</p>
<p><b>Incremental cost</b> · {cost}</p>
<h2>What the operator should verify</h2>
<p>Replay one approved disruption with anonymized arrival counts, vehicle logs, wheelchair access and actual staffed minutes.
Compare a frozen plan with both the original day and an equal-resource alternative. Review newly late riders individually.</p>
<footer>Simulated only. No current timetable or operator affiliation. One boarding stop per loop, 22 seats,
first bus with room, 9-minute detour for affected walkers, 13/17 min regular and 6 min longer for a spare before traffic.
Dispatch at 07:15 with 6 min notice. Training 1000–1031 · held out 1100–1131 · surge 1300–1331.
Reproduce with python3 -B shift.py.</footer></main></html>"""


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--usd", nargs=2, type=int, metavar=("LOW", "HIGH"))
    args = cli.parse_args()
    print(report(*(args.usd or [])))
