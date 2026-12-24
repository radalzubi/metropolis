"""Check a frozen dispatch decision under a one-minute delay and beyond."""
import json
from holdout import evaluate, fit, plan_info, NAIVE


def stress():
    # Only extra drive time changes. Queue order and departures stay fixed.
    # More drive time therefore never helps, so +3 is worst over [0,3].
    train, test = range(20), range(200, 220)
    fast = fit(train)
    buffer = fit(train, planning_overrun=3)
    rows = []
    for extra in (0, 1, 2, 3, 4, 7):
        a = evaluate(fast, test, spare_overrun=extra)
        b = evaluate(buffer, test, spare_overrun=extra)
        ar = a["mean_on_time_per_shift"]
        br = b["mean_on_time_per_shift"]
        rows.append(dict(extra_minutes=extra, no_spare=ar["baseline"], simple=ar["naive"],
                         nominal=ar["selected"], buffered=br["selected"]))
    return dict(synthetic=True, metric="Mean riders on time out of 156 per synthetic shift",
                training_seeds=list(train), evaluation_seeds=list(test),
                conditions="Only the extra shuttle takes longer. All passengers board FIFO.",
                plans=dict(simple=plan_info(NAIVE), nominal=plan_info(fast.trip),
                           buffered=plan_info(buffer.trip)), outcomes=rows)


if __name__ == "__main__":
    print(json.dumps(stress(),indent=2))
