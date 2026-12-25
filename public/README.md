# Public measurements and where they fail

Run the following from the repository root with Python 3.11+, Shapely 2.2, NumPy and curl. The directory argument is a local download cache, initially empty. Keep it to reproduce the same vintage. The APIs can revise historical data. Small derived tables and the complete 59 × 59 primary-job matrix are checked in.

```
python -B public/data.py ../counts od mta
python -B public/evidence.py ../counts
```

## Held-out station test

[MTA's phase 2 map](https://www.mta.info/map/34261) specifies no G service Court Sq to Bedford–Nostrand July 5 to August 12, 2024. B98 buses ran the suspended segment. [MTA hourly entries](https://data.ny.gov/d/wujg-7c2s) are summed across media and fares at 07, 08 and 09 New York time on June 4–6 and 11–13 for the baseline, then July 16–18 and 23–25 for comparison. These are matched weekdays outside holiday weeks. The estimate uses [May 2024 MTA subway OD averages](https://data.ny.gov/d/jsu2-fbtj) for Tuesday through Thursday at the same hours. Station entries measure neither train loads nor individual transfers.

The simple transfer hypothesis assigns suspended G-only origins headed to Bedford–Nostrand, Classon, Clinton–Washington, Fulton or Hoyt–Schermerhorn to enter at the shuttle terminus. Multiply June origin entries by the May OD share to these five destinations. Hold the rest of the open complexes unchanged. This assumption even assigns riders destined for the terminus a subway entry they might not need. It omits riders finding a different train, walking or skipping travel. No parameters tuned to July. Retrospective exploratory test, not pre-registered. The summer calendar and other services are uncontrolled.

The sign at Bedford–Nostrand was wrong. June 2,489 daily entries became 2,209 in July versus 3,009 predicted. Court Square rose despite an unchanged prediction. Missing rows at six closed stations are not zero-filled. Only seven stations have all 18 evaluation hours. See the in-browser table and its mean absolute errors. This checks a specific proxy, not network-wide rerouting.

## Bridge counts

[NYC DOT 15-minute counts](https://data.cityofnewyork.us/d/7ym2-wayt), Brooklyn Bridge NB and SB on November 5 and 6, 2025, segments 9014216 and 9014212. Require both directions and four quarters for each hour. Two-day mean is 105,585 vehicles, compared with [DOT's 2024 annual daily average](https://www.nyc.gov/html/dot/html/infrastructure/brooklyn-bridge.shtml) of 103,051. These populations differ. Peak observed throughput 5,845 vehicles per hour is an operating proxy and lower bound on potential capacity, not rated saturation flow. Frozen mean profile vs November 18 gives 103,557 observed and 210 vehicles/hour MAE. Changing the held-out data must not change any predictions.

## Workflows

[US Census LEHD LODES8](https://lehd.ces.census.gov/data/lodes/LODES8/ny/) 2022 JT01 primary jobs in NY with both endpoints in NYC. The 2020 block crosswalk coordinates are assigned to nearest [NYC Planning CD](https://data.cityofnewyork.us/d/5crt-au7u) in the same county before aggregation. Each pair is weighted by S000. The result has 2,782,477 primary jobs. These disclosure-protected modeled job links do not measure travel, mode or attendance. 2026 download vintage. This table is independent of the 2024 station experiment.

Run `python public/aggregate.py` after building the OD table. Each row of lab/jobs.js contains total inbound workers and outbound workers by destination hub. The [archived case](../lab/previous.html) is regenerated from the prior public commit by public/previous.py. Its historic ranking is retained separately to avoid implying that calibrating a model must preserve a headline.
