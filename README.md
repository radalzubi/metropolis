# Metropolis

[Watch the transit simulation · 0:42](https://radalzubi.github.io/radalzubi/previews/?project=metropolis) · [Compare the rides](https://radalzubi.github.io/radalzubi/metropolis/trip.html) · [All projects](https://radalzubi.github.io/radalzubi/)

[The queue at Bedford Avenue](https://radalzubi.github.io/radalzubi/metropolis/trip.html) follows rider 854 through a simulated L suspension. Four riders ahead time out between noon and 12:02:30. At departure 121 people compete for 14 places. Shortening the wait limit from 90 to 30 minutes gets this rider to work 29½ minutes earlier while 82 more trips end without arrival.

[![The Bedford queue, showing rider 854’s position, available seats and boarding time](docs/bedford-departures.jpg)](https://radalzubi.github.io/radalzubi/metropolis/trip.html)

*Simulated departures with a 90-minute wait limit. Select the image to compare the same rider under a shorter limit.*

[Queue logic](lab/corridor.js) · [Departure ledger](lab/ledger.js) · [Independent boarding and timeout checks](lab/ledger.test.cjs) · [Assumptions](public/CORRIDOR.md)

## Who gains from a shorter wait limit?

I paired all 1,141 simulated riders by ID and departure from home. With 14 spare places per L train, changing the limit from 90 to 30 minutes gives this breakdown.

| Outcome | Riders |
| --- | ---: |
| Arrive earlier, including rider 854 | 151 |
| Arrive at the same time | 438 |
| Time out only under the shorter limit | 82 |
| Time out under both limits | 470 |

Nobody arrives later or newly reaches work in this run. The shorter queue comes at a cost to the riders who stop waiting.

Run the [comparison](bedford.cjs) from a checkout with Node 20 or newer. The first command prints the queue, arrival times and totals as JSON. The second gives one row per rider.

```sh
node bedford.cjs
node bedford.cjs --from 90 --to 30 --seats 14 --csv > riders.csv
```

Try `--to 15` and rider 854 times out. Arrival time and seconds saved stay blank in the CSV whenever the corresponding trip or comparison is missing. [Tests](bedford.test.cjs) reconcile the paired outcomes with the simulation totals across five wait limits and both capacity bounds.

## Separate citywide model

[Close the bridge at 8 am](https://radalzubi.github.io/radalzubi/metropolis/index.html#scenario=Close+the+Brooklyn+Bridge+at+8am+for+six+hours&hour=8&plan=1&district=302) and select **Also suspend the L**. With the L running, the lane costs riders 1,166 passenger hours. Without the L, it saves 13,030. More riders use the extra transit capacity, while trucks have less road space.

These are three-day simulations at 100% demand compared with the same closures without a new lane. [How the hours are counted](lab/model.js) · [Check both results](lab/decision.test.cjs) · [Change the scenario](https://radalzubi.github.io/radalzubi/metropolis/index.html)

[Follow one commuter at noon](https://radalzubi.github.io/radalzubi/metropolis/trip.html). At noon the rider is 104th and at departure 100th. [Try the shortcut](https://radalzubi.github.io/radalzubi/metropolis/trip.html#decision=noon&via=M), then tell the crowd and see who misses the train. [Timetable assumptions](public/CORRIDOR.md)

[![Verify](https://github.com/radalzubi/metropolis/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/radalzubi/metropolis/actions/workflows/check.yml)

**[Open the original Metropolis demo](https://rad-alzubi.snugcactus.chatgpt.site/metropolis/)**

The browser replays two fixed challenges. For a different arrival pattern, [test six scheduled NYC Ferry calls](EXTERNAL.md) against 72 simulated shifts.

**One spare bus. An 8 a.m. shift. Can you beat the planner?** A hypothetical F train bypass at York Street leaves 156 people competing for shuttle seats. Decide where to send the spare, then follow a rider who misses it and still arrives ten minutes earlier.

[One-minute walkthrough](#one-minute-walkthrough) · [Operator memo](Shift_recommendation.pdf) · [Paired measurements](checks/measurement.json) · [Past-disruption pilot](PILOT.md)

![A spare bus at 07:33 in DUMBO. The map shows both shuttle loops and their current queues.](docs/desktop.jpg)

[Phone layout](docs/mobile.jpg) · [Browser checks](#browser-checks)

*The [map at 07:41](checks/shift.png) shows R021 riding a regular DUMBO bus behind the spare. Station anchors are historical. Trips and riders are fictional.*

## Run locally

Use Python 3.10+ with a system time-zone database on macOS or Linux. No installation, account, model, map key or network access is required.

```sh
python3 -B app.py
```

Open [Metropolis on this computer](http://127.0.0.1:8712/). Stop with Control-C. The server listens on loopback only, restricts the origin, serves a fixed web directory and accepts bounded JSON. It retains short-lived sessions and a bounded cache of synthetic results. Downloads stay on disk. There is no live dispatch.

For a single-file demo, run `python3 -B portable.py > Metropolis.html` and open it in a current browser with gzip stream support. It includes 258 shift packets and all 14,190 decisions. The offline file reconstructs individual timelines from actual boarding lists. The server adds custom shifts, editable operating constraints, clock forks and the printable memo.

## One-minute walkthrough

1. **0–15 s** · Leave DUMBO at 07:33. Choose **Lock in & race**. The extra bus lifts on-time arrivals from 111 to 133. The planner was trained on other shifts. Hindsight knows the entire manifest.
2. **15–30 s** · Follow **R021**. They enter the queue at 07:35, two minutes after the spare leaves. It cleared enough seats for them to board at 07:40 instead of 07:50. Their arrival moves from 08:03 to 07:53. Click either time to move the map.
3. **30–40 s** · Try **Atlantic 07:39**. Seven people make the deadline and 22 lose it. Inspect a newly late passenger. The slower spare departed before the regular service and riders accepted the first seat.
4. **40–55 s** · Open **Stress test**. Move the spare delay limit from zero to nine minutes. Compare the same additional 64 shifts for every plan. Try the new choice and open surge 1315 in the original stress table to see where the original planner hurts.
5. **55–60 s** · Choose **Try challenge 02**. The best score with 100 seats and no bypass is 154 either way. The tie-break keeps the spare parked.

Tab selects controls. Arrow keys move both time sliders. Space toggles a focused button. Reduced motion suppresses autoplay. **Fork here** starts from regular service at the selected minute and enforces notice before a new departure. Save a replay and run `python3 -B verify_replay.py /path/to/shift.json` to regenerate the entire event record. Replay IDs identify simulation configurations, not people.

## What is being optimized?

Each stop has six fixed departures between 07:20 and 08:10. The extra trip may leave between 07:21 and 07:49, excluding regular slots. This yields 54 possible placements plus no action. A feasible trip needs an authorized pickup, accessible vehicle, driver, notice and one-way duty time. Regular trips take 13 or 17 minutes. Add six for the spare and reserve at least three for uncertainty. A realized trip can overrun. The model omits deadheading, return trips, fleet rotation, rerouting and adaptive passenger choices.

Riders queue by ready time, seeded tie order and ID. The first vehicle with room wins. Boarding at the exact departure minute is allowed. Arriving at 08:00 counts as on time. Unserved riders are late. Optimize the total on time, then minimize newly late riders, prefer no action, then earlier departure and alphabetical loop. Every alternative shares a manifest and traffic draw.

**Why the bitset works.** Each departure serves one contiguous interval of the sorted queue. A binary search finds everyone ready. Capacity caps the interval. Its bits are set only when arrival meets the cutoff. Even a late trip advances the queue head. Two bit differences give the exact people saved and harmed. The other loop stays unchanged. The slower event simulator still produces the audit trail and tests the fast scorer independently.

### What changed after the first experiment

The [starting experiment](REFERENCE.md) selected 07:41 by assuming every drive took exactly 19 minutes. One extra minute erased the entire average gain on the original stress split. The new planner learns on 32 variable shifts. For each loop the demand rate is drawn uniformly from 0.85–1.15, with independent thinning or at most one clone per anchor. Road shocks are drawn from −1, 0, 0, 0, 1, 2 minutes. Spare delays come from 0, 0, 0, 1, 2, 3. The second stream uses 82193 plus the shift seed. Surges add 0.28 to the rates and two minutes to the road shocks, with a spare delay of five to nine minutes.

| Mean riders on time | Regular | Midpoint | Frozen planner | Hindsight |
| --- | ---: | ---: | ---: | ---: |
| Fresh 1100–1131 | 111.906 | 128.500 | 128.500 | 129.781 |
| Surge 1300–1331 | 111.531 | 112.031 | 112.031 | 128.406 |

The selected 07:35 departure **tied the midpoint rule on all 32 fresh days**. The bus explains the gain. On surge 1315 it made 22 riders newly late and helped 19, moving the total from 113 to 110. Surge 1316 also lost three. Inspect the raw paired rows before adopting a policy.

| Replay | Configuration | What to inspect |
| --- | --- | --- |
| `f87de84a3a53` | DUMBO 07:33 | Missing the spare still helps |
| `4b2fe81e1c8d` | Atlantic 07:39 | 22 newly late |
| `30aa9b492df4` | Quiet, no action | Spare cannot improve the cutoff |
| `26f25d665031` | Surge 1315 | Positive average hides a negative day |

### How much delay to allow

[protection.py](protection.py) freezes one plan per allowance from 0–12 on training seeds 1000–1031. For a fixed boarding order, increasing the spare's drive time can only decrease or preserve the number on time. Evaluating its longest allowed drive therefore solves the worst case for that specific uncertainty. Staffing must cover the nominal drive plus the larger of three minutes or the allowance plus two minutes of training traffic. Other shocks can still exceed this budget.

The [second evaluation](checks/coverage.json) keeps realized traffic and demand fixed across slider settings. It uses two further, disjoint synthetic panels. Values below are mean changes against regular service.

| Allowance | Frozen choice | Fresh 2100–2131 | Surge 2300–2331 | Newly late per surge |
| --- | --- | ---: | ---: | ---: |
| 0 min | DUMBO 07:35 | +15.72 | +0.69 | 21.31 |
| 6 min | DUMBO 07:33 | +14.63 | +4.78 | 16.31 |
| 9 min | DUMBO 07:32 | +11.78 | +10.13 | 8.25 |
| 12 min | Park | 0 | 0 | 0 |

Leaving three minutes earlier trades fresh-day gains for fewer late riders during surges. Picking the most attractive row after seeing these panels would require another test. These shifts are synthetic, with no observed passenger counts or estimate of how often a surge occurs.

## Reproduce

```sh
python3 -B -S -m unittest discover -q && python3 -B -S audit.py
```

The audit alternates timing order across 90 shared shifts, 55 actions each. The [recorded run](checks/measurement.json) on Darwin arm64 with Python 3.14.3 matched **4,950 of 4,950** reference scores. Median scoring time for all choices fell from 6.708 ms to 0.093 ms, with p95 from 6.914 ms to 0.102 ms. Scoring excludes rendering and serialization. Process peak RSS was 26,574,848 bytes. The profiler caught per-passenger time formatting in the scoring loop. Keeping rich formatting in replay eliminated that work.

Run `python3 -B protection.py` for all 64 × 55 per-action outcomes. Run `python3 -B pilot.py` to reconcile a sample aggregate day. The test suite independently checks 432 aggregate counterfactuals against individual timelines. Optional `node test_dom.cjs` uses jsdom 25.0.1 and @napi-rs/canvas 0.1.100. Set DOM_AXE=1 with axe-core 4.14.1 to check DOM semantics. These tests do not measure native layout, contrast or touch behavior.

## Data and attribution

- The [2025 Brooklyn Navy Yard shuttle RFP](https://www.brooklynnavyyard.org/wp-content/uploads/2025/02/FINAL-SHUTTLE-BUS-RFP.pdf) motivates the two-loop problem. No current schedule, affiliation or recommendation to dispatch is implied.
- The north-up illustration places York St, High St, Jay St and Atlantic Terminal from a [historical MTA GTFS station snapshot](https://github.com/jrkinley/mta-rag-chat/blob/main/gtfs-reference/stops.txt). [US Census geography](https://www2.census.gov/geo/maps/dc10map/GUBlock/st36_ny/county/c36047_kings/DC10BLK_C36047_A01.pdf) informed the original generalized street drawing. The map linearly interpolates event times along illustrative paths. It cannot provide directions or certify access.
- [MTA data](https://www.mta.info/developers), [feed terms](https://www.mta.info/developers/terms-and-conditions) and the [GTFS specification](https://gtfs.org/documentation/schedule/reference/) govern separate schedule checks. See [the pilot guide](PILOT.md) before acquiring data. No raw agency feed ships here.

## Browser checks

Chrome locks a shift, downloads the result and rebuilds every event. It then checks the 22 newly late riders, an adverse surge replay and the no-gain challenge.

Run `python3 -B -S browser_check.py` in an isolated checkout with Chrome and a matching ChromeDriver on your path. Stop any previous instance first. The test starts its own loopback process, checks 1440 and 390 pixel viewports and saves captures under `dist/browser/`. A phone viewport in headless Chrome does not establish physical device compatibility.

The same flow runs again from `dist/Metropolis.html` with Chrome offline. The [Verify workflow](https://github.com/radalzubi/metropolis/actions/workflows/check.yml) keeps this self-contained file as a downloadable artifact for 14 days after a passing run. Alternatively, build it locally with `python3 -B portable.py > Metropolis.html`.
