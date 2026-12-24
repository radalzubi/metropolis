# What if riders arrive in ferry-sized waves?

At 07:39 the spare looks useful. On one simulated morning it gets **64 people to work on time instead of 54**. Add three minutes to its drive and only **42** make it. Ten still benefit, but 22 now arrive late. The first bus with a free seat was a slower one.

[NYC Ferry’s fall 2025 East River weekday timetable](https://images.ferry.nyc/wp-content/uploads/2025/08/22123003/090825_FallSchedule_ER.pdf#page=1) supplies the six scheduled DUMBO calls between 07:00 and 07:59, across both directions. Those are the only observed inputs from the timetable. Every rider, walk, shuttle and outcome here is simulated.

## Reproduce

Run this independent scenario from the project root.

```sh
python3 -B -S ferry_check.py
```

The [replay](ferry_check.py) uses Tuesday, September 9, 2025. The calls occur at 07:09, 07:13, 07:33, 07:35, 07:53 and 07:56. Each call contributes the same hypothetical number of riders. No riders start in the queue or arrive from Atlantic Terminal. Each bus has 22 seats. The original FIFO rule and 08:00 cutoff apply.

The grid combines walks of 3, 5, 7, 9, 11 or 13 minutes, loads of 8, 16, 24 or 32 riders per ferry, and 0, 3 or 6 extra minutes of road delay on the spare. The example above uses a three-minute walk and 16 per ferry. A 19-minute drive from 07:39 ends at 07:58. A 22-minute drive ends at 08:01.

| Spare from DUMBO | More on time | Same total | Fewer on time |
| --- | ---: | ---: | ---: |
| 07:33 | 24 | 48 | 0 |
| 07:35 | 24 | 48 | 0 |
| 07:39 | 10 | 40 | 22 |

Each row compares the same 72 scenarios to regular service. Ties can hide turnover. For example, with a three-minute walk, 24 riders per call and three extra minutes of road delay, the 07:39 trip helps 22 and hurts 22.

## What the checks establish

- All **1,188** transfer decisions matched direct minute arithmetic across the six calls, six walks and 33 possible regular or spare departures. The schedule helper takes endpoint times directly. No GTFS import was involved.
- The bitset planner agreed with the event queue on all **2,016** action comparisons, covering 27 possible spare departures and parking in each scenario. Each comparison checks the on-time, helped and harmed counts.
- The scenarios have equal weight by construction. No passenger sampling, service reliability or walk-time study was conducted. The exercise tests sensitivity to a different timing pattern and consistency of two implementations. It cannot establish benefits for real commuters.
