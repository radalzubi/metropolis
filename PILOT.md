# One past disruption

**Decision to test** · Would the operator pay for another replay before changing the next timetable?

The [one-page sample](Shift_recommendation.pdf) is a frozen synthetic illustration. The separate pilot command reconstructs an aggregate shift, checks recorded loads against FIFO boarding, and compares a preselected departure against the existing schedule and an equal-resource midpoint rule. It never sends a dispatch.

## Start with the supplied synthetic day

```sh
python3 -B pilot.py
```

Inspect the [input](checks/disruption.json) and [result](checks/pilot.json). With departure at 07:41, a 19-minute ride raises on-time arrivals from 111 to 133. A 20-minute ride loses that gain. The 07:35 comparator still reaches 133 at 20 minutes. At 26 minutes the comparator saves 22 and harms 22. Net zero conceals a real distributional effect in the model.

## When an operator agrees

Use a single past day with the operator's permission and two approved pickup groups. Have dispatch specify the alternative and plausible drive range before revealing observed loads. Obtain a staffing quote and an independent record of the decision they made. Confirm that the 08:00 cutoff and a common per-loop queue are appropriate. If several locations, priority boarding, abandonment, substitutions or timing uncertainty invalidate that assumption, stop the comparison.

Use a copy of the sample outside the repository. Set origin to `operator_approved`. Never include names, identifiers, coordinates, or account data. Keep all files in the operator's approved location. Permission is self-attested at the command line. The tool performs no independent authentication.

| Field | Meaning |
| --- | --- |
| `schema` | `shift.v1` |
| `limits` | Spare seats, one-way duty minutes, notice, decision minute, authorized pickups, driver and accessibility flags |
| `proposal` | Loop and departure minute between 21 and 49 |
| `routes` | Two keys, DUMBO and Atlantic Terminal |
| `ready` | Increasing [minute after 07:00, new queue arrivals] rows. Maximum 5,000 people per group |
| `regular` | Increasing [departure minute, arrival minute, capacity, recorded boardings] rows. Up to 50 trips per group |
| `spare_minutes` | Inclusive [low, high] estimates for the extra trip on that loop, one to 120 minutes |

The importer rejects additional fields, duplicate times, contradictory values, oversize inputs, occupied slots and infeasible service. The reserve is the lower drive estimate plus three minutes. Longer outcomes can exceed the duty budget and remain visible. It builds ranks from arrival counts, never guesses individuals. The midpoint rule takes the feasible DUMBO slot nearest 07:35, then tries Atlantic. The equal-resource alternative always uses the same vehicle and notice.

```sh
python3 -B pilot.py /path/to/approved-day.json --approved
```

A mismatched regular load aborts the comparison before counterfactual scoring. Reconcile the count with dispatch. The receipt carries a SHA-256 digest of the exact input and aggregate outcomes. No local file is created unless the operator redirects stdout. Redact, retain and delete supporting records under the operator's procedure.

## Operator memo and schedule checks

`python3 -B shift.py` reproduces the synthetic HTML memo. If the operator supplies a range, use `python3 -B shift.py --usd LOW HIGH` with nonnegative whole-dollar values. Keep `web/shift.css` alongside the saved HTML outside the published web directory. `python3 -B make_pdf.py` builds a fresh sample in an empty output directory with ReportLab 4.4.10. Neither command turns the separate historical replay into an observed improvement.

Treat the timetable as a separate input. The [GTFS adapter](schedule.py) projects F18, A40, D24, R31 and 235 plus child stops for one New York service day. Use licensed, local, static subway feeds with the actual covered day.

```sh
python3 -B schedule.py YYYY-MM-DD earlier.zip later.zip
```

Compare calls by trip and stop sequence. A renumbered trip can appear as removals and additions. A diff alone cannot prove a real-world cancellation. Service-day time is local noon minus twelve elapsed hours plus the timetable offset. The transfer checker respects cancellations, drop-off permission and step-free route and vehicle evidence. Unknown access cannot satisfy a step-free request. Partial or unsupported schedules, including nonempty frequency-based service, fail closed. This adapter cannot turn a timetable into a demand estimate.

The optional `fetch_schedule.py` is an independent read-only process. Review [MTA terms](https://www.mta.info/developers/terms-and-conditions) first. If authorized, select `regular` or `supplemented`, a covered date and `--accept-mta-terms`. It allows only the two fixed HTTPS feed paths and rejects redirects. Archives stay under `private/gtfs` with content-derived names. No live fetch or redistribution is part of this release.

## What makes the pilot worth repeating

[Remix](https://ridewithvia.com/products/remix/planning) already addresses transit planning. The narrow question here is whether a dispatcher values a defensible answer about an individual shift. Record their planning time, mismatch count, feasible alternative, newly late cohorts, overtime risk, cost range and the circumstances that would reverse the choice. Seek a paid replay of the next timetable change only after the operator confirms that the counterfactual would have affected a decision. If the midpoint rule gives the same answer without the review, test the value of explaining the risk before pursuing a planner sale.

No operator data, commercial commitment, or live service result is represented here.
