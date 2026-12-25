# Noon crossing v1 · a scheduled corridor

This model answers a different question from the [59-district assignment](../CITY.md). The city experiment compares policies over 72 hours with paths reserved at departure. This corridor follows one synthetic traveler, exact departures and one transfer. Neither result is passed into the other. The isolated counterfactual is an L suspension from 08:00 until noon. It excludes the bridge closure, roadway changes and the city's bus response.

## Frozen public inputs

Run `python3 -B public/corridor.py /tmp/nyc-inputs` from this repo with Python 3.11+, curl and Shapely 2.2. Repeating with the populated directory works offline. Changing a mutable feed can change the output. The [frozen extract](../lab/timetable.js) contains all rows the browser needs. Use Git history for this edition.

- [MTA 2024 subway origin and destination estimates](https://data.ny.gov/d/jsu2-fbtj) from May, Tuesday through Thursday, 08 through 14, Bedford Avenue complex 120 to Union Square complex 602. Average three weekday estimates for each hour, round once, and place arrivals at equal subinterval midpoints. Totals are 337, 295, 134, 114, 90, 87, 84. These are estimated journeys to the complex, not measured L ridership or passenger identities. Query SHA-256 `baf1fe65c4ffa4ef3627d3ad776dee6fc0b300b0721a97eaff484698d8ab250e`.
- [MTA subway GTFS](https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip) downloaded 2026-12-25 UTC, SHA-256 `acb122715bd90aeacf61f4559722ccf0b7de9c63317200a6dd7480246488f1e6`. Use regular Weekday service, 2026-11-01 to 2027-05-15, excluding special calendars by design. This is a generic weekday scenario mixing vintages. No claim about actual holiday operation. Use northbound scheduled departure and arrival pairs between 08:00 and 18:00, 149 L, 78 M and 162 local-segment 6 departures including 45 labeled 6X. GTFS transfer D21 → 637 is 180 s. One representative shape per line, clipped to stops and simplified to 7 m. No inference of train speed between stops.
- [NYC OTI hydrography](https://services6.arcgis.com/yG5s3afENB5iO9fj/ArcGIS/rest/services/Hydrography_2022/FeatureServer/8), SHA-256 `bdb84b8f441719923efd8ace2b9f0380585367199aaf5f13893a68011ef4612b`. Coordinates are local metres as in [the skyline](GEOMETRY.md).

## Assumptions and invariants

Six minutes to Bedford, eleven to Marcy, four from Union Square to work. Home and office are illustrative. The baseline sends everyone via the L. During suspension every third traveler who would reach Bedford before noon diverts to the M and 6, except the selected traveler whose route is the decision. Background choices and departure times remain fixed between the two shock runs. Per departure, 14 L, 12 M and 8 local 6 places are assumed available to this single origin–destination group. They represent residual places after other demand, not the size or measured occupancy of a train. No skip-stop service, loading feedback, crowd safety or downstream capacity prediction.

Schedules and arrivals are integer seconds. Queue order is ready time then synthetic ID. A place on the next line is unavailable until physical arrival and completion of the transfer walk. Boarding is permitted at the exact deadline. Otherwise the trip expires at that time. The limit is per platform. A passenger who expires disappears from the queue and remains in the accounting, with no assumed arrival time. Service is canceled on [08:00,12:00). At first resumption 121 are waiting, 14 board and 107 remain. Recovery depends on the residual places. Service volume and outcomes are scenario outputs only.

[Tests](../lab/corridor.test.cjs) run with `node lab/corridor.test.cjs`. An independent one-second scanner checks 300 randomized schedules. Two tiny networks exercise FIFO ties, deadlines, closed departures, missed connections and boarding later trains. The full run checks a state partition every minute, event continuity and one boarding record per ride. An unused seat expires with its train.

## Version history

[Preliminary timetable v0](https://github.com/radalzubi/metropolis/tree/3f18f8095b38b4637ce41e87597b9ae883c8faea/lab) used 117 trains labeled 6. Review against all stop pairs added 45 trains labeled 6X that also serve this segment. The default noon trip is unchanged. With a 13:00 reopening 19 arrival times change and total queue time falls by 4,560 seconds. At the deadline, the count left after departure now excludes same-instant timeouts. The independent tests cover this distinction.

## Replay trip 854

[Open the timed experiment](../lab/trip.html). The synthetic rider leaves home at 11:40:03. Without the closure the rider reaches work at 11:59:30. The first train back at 12:02:30 has 14 modeled places. Trip 854 is 100th in line. The rider boards at 12:37 and reaches work at 12:47. Moving that one rider to the M and 6 produces a 12:17:30 arrival and brings ten other arrivals forward. No one else changes route.

Set the maximum wait to 30 minutes. Arrival on the L also becomes 12:17:30, but 552 people time out rather than 470. Reducing the limit to 15 minutes makes the featured rider time out. A conditional arrival statistic can improve while additional travelers are left behind.

Run `python3 trip_browser.py` with the static lab served on port 8234. It checks the default boarding, transfer, alternative, limit, share link, and city return at four widths. The departure dots refer to that train's scheduled departure, while the accounting section describes the exact scrubbed second.

## Who gets the place?

Compare two runs with the same queue rules and person IDs. In the default run, 854 changing route **at home** lets 874 board the 12:37 L. That frees 874’s 12:42 place for 890, and so on through 1002. Ten other riders arrive five minutes earlier each. The change affects 13 departure manifests, including the M and 6. No one gains a second arrival. The replay shows every changed manifest, including any newly empty place. Timed-out riders are counted separately from time gains. The test reconstructs all changed boardings from passenger logs for 15 capacity and patience combinations.

## Noon decision v2

[Start on the platform](https://radalzubi.github.io/radalzubi/metropolis/trip.html#decision=noon&via=M). Links without a decision time still compare choices made at home. In v2, walk to Bedford and wait 13 minutes 57 seconds. Both plans now share every canceled service through 11:57:30. At noon, rider 854 is 104th in the live queue. That becomes 100th at the next departure as people reach their wait limits. The ticket shows the departure snapshot separately from the clock.

The redirect event removes the rider from the queue before departures at that second. It cannot bring someone back from a train or a timeout. Patience resets on reaching each new platform. An illustrative 18-minute walk between stations about 997 m apart puts the rider at Marcy at 12:18. The walk is an assumption. It includes street and station access. The map line shows direction only.

| Walk from Bedford | M | 6 at Bleecker | Arrival at work | Against staying |
|---|---|---|---|---|
| 18 min | 12:19:30 | 12:34:30 | 12:41:30 | 5m30s earlier |
| 19m30s | 12:19:30 | 12:34:30 | 12:41:30 | 5m30s earlier |
| 19m31s | 12:27:30 | 12:46:30 | 12:53:30 | 6m30s later |

One second changes the connection because the simulator permits boarding at the exact departure second. This sharp boundary tests the model. Actual dwell, walking and service times vary. Default residual capacity and patience only. At 17 places on the L, staying already wins over the 18-minute walk.

### Position between stops

The bundled timetable retains intermediate arrival and departure offsets for all 389 departures. The 12:19:30 M, for example, reaches Delancey St–Essex St at 12:26:30 and stays there until 12:27:30. The marker now holds there during the stop. The generator projects station points onto a simplified GTFS shape for each line and interpolates distance between successive calls. This affects display only. Movement between calls is a schematic estimate. The same route may use more than one shape in the feed. The test checks progression every simulated second and both edges of each dwell.

### Does averaging demand hide a reversal?

[Open the platform replay at 17 places](https://radalzubi.github.io/radalzubi/metropolis/trip.html#decision=noon&via=M&seats=17). Walk time is 18 minutes. The average-day model now favors waiting. Rerun it on each separate May 2024 MTA weekday profile to see the exception.

| Profile | Trips | Stay at Bedford | Leave at noon |
|---|---:|---|---|
| Tuesday | 1,144 | 12:37:00 | 12:41:30 |
| Wednesday | 1,169 | 12:42:00 | 12:41:30 |
| Thursday | 1,114 | 12:37:00 | 12:41:30 |

Each profile uses seven hourly estimates from the same public OD extract. Round each weekday-hour once. Replace the first synthetic start at or after 11:40:03 with a start at exactly 11:40:03. This retains the rounded count. IDs and who falls into every third diverted traveler may vary with the cohort. The rider, walk, patience, timetable and residual capacity assumptions are otherwise matched. The profile table recomputes under the same slider and wait-limit choices as the main comparison. Its rows describe three weekday averages, not a sample of individual days. Wednesday’s 30-second advantage is smaller than plausible variation in the transfer walk.

An independent check reconstructs the passenger’s direct-route rank from the raw weekday rows. It skips every third person ahead, advances the front of the line for departures and expirations, and checks arrival times against the full model across 18 weekday/capacity combinations.

### Denominator check

What fraction of trips does this experiment model? For 08:00 through 14:59, sum the same seven hourly May 2024 estimates for each weekday and give Tuesday, Wednesday and Thursday equal weight. The OD pair accounts for 1,141.40 of 11,501.92 estimated trips originating at Bedford across all destinations and directions (9.92%). The simulation rounds hourly volumes to people. Do not multiply a corridor result by ten to obtain station demand.

[The denominator script](bedford.py) also aggregates [MTA hourly entries](https://data.ny.gov/d/wujg-7c2s) across fare media for the same hours at Bedford complex 120. It requires all 98 weekday-hour readings, averages within each weekday and hour, and then weights the three weekdays equally. The resulting 11,480.52 entries are about 21 below the OD estimate. These related datasets are a consistency check. They do not count people already aboard, supply directional train loads, establish residual capacity or validate the closure simulation.

The timetable generator includes these checks. SHA-256 for the two unmodified public responses downloaded December 25, 2026 UTC, in the cache directory:

- `bedford-all` — `ba827aa304280d6374d255ba58c8083ba6c58a77456743ce42baaea7fb8ef8f3`
- `bedford-entries` — `100c417e31451e919d72a84e9ec8593075ed3910e187f3270b5fb4a8b90f3bae`

## Platform bulletin v1 · who should get the shortcut?

[Open the bulletin](https://radalzubi.github.io/radalzubi/metropolis/advice.html). Return from this separate experiment to the original trip via the upper-left link. Start with v2’s base timetable, 14 L places, 90 minutes of patience per platform, an 18-minute walk to Marcy and the averaged departure profile. Of the 1,141 riders, 121 are waiting for the L at noon. Simulate offering the walk to the last *k* people in that queue. All accept, and all start walking together. Their simultaneous arrival at the M is resolved by ID. Future L arrivals get no message.

| Told | 854 at work | Earlier | Later | Newly finished | Minutes saved among common finishers |
|---|---|---:|---:|---:|---:|
| None | 12:47:00 | 0 | 0 | 0 | 0 |
| 854 alone (separate comparison) | 12:41:30 | 11 | 0 | 0 | 55.5 |
| Last 12 | 12:47:00 | 112 | 0 | 0 | 575 |
| Last 41 | 12:57:30 | 116 | 41 | 0 | 1,060.5 |
| All 121 | 13:49:30 | 116 | 117 | 4 | −3,664.5 |

Last 41 maximizes time saved among these back-of-queue policies with **identical finishers**. Those told lose 419.5 minutes in total. Others gain 1,480. If no one may arrive later, 12 is best. These are conditional optima, with no search over arbitrary subsets. Four additional completions make the all-rider case incomparable on this objective. Without a value of time for missed trips, its minute balance only describes common finishers.

Drag from 29 recipients to 30. Rider 854 falls from the 12th place to 13th at Marcy, misses the 12:19:30 M and reaches work at 12:53:30 instead of 12:45:30. The sharp boundary depends on the deterministic walk and tie order. This is a congestion experiment, not routing guidance.

Run `python3 -B public/check_advice.py` from the repository root. The Python implementation assigns people to scheduled seats one line at a time using binary search. It recomputes all 122 cases from OD cells and the timetable and checks seven outputs per policy against [the browser implementation](../lab/advice.js). Run `python3 advice_browser.py` against the lab on 8234 to test selection, keyboard, manifest, share and return.

### Is the result just a tie-break?

The [41-recipient case](https://radalzubi.github.io/radalzubi/metropolis/advice.html#last=41) has 41 later arrivals under the default tie order. By 12:52 all 41 recipients originally reached work. After switching, just 12 of their arrival slots are that early. No reassignment of the same slots can leave fewer than 29 late. The twelve-recipient case has zero later arrivals even in its worst reassignment.

For each recipient, treat the original arrival as a deadline. A person previously timed out has no finite deadline. For each deadline, count how many people were due by then and subtract the number of available arrival slots through that second. The largest positive deficit is a lower bound on lateness. Sorting both lists and assigning each earliest slot to the earliest deadline it can meet attains that bound. An earlier slot can always replace a later one without harming the earlier deadline. For the opposite extreme, pair each slot with the earliest remaining deadline it strictly misses if there is one. [Independent tests](../lab/advice.test.cjs) check both extrema against maximum bipartite matching for 500 generated cases and all 122 policies.

This is a relaxation. It permits trading complete arrival times, even between people who would have made different connections. It keeps the same slots, including every recipient finishing the advised trip. It cannot establish a guaranteed policy under variable walks, missed connections or partial participation.
