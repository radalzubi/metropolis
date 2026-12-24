# What If NYC? One bus before 8 a.m.

A hypothetical disruption near York Street delays part of a morning shift. Two shuttle loops serve a workplace. Where and when should a planner add a single trip?

**Every person, trip time, seat count, delay and outcome is synthetic.** The Brooklyn Navy Yard inspired the names. This experiment makes no service recommendations and has no connection to the operator.

## Run locally

Use Python 3.10+ from this directory. No network, credentials or external packages are required.

```sh
python engine.py
python engine.py --seed 19 --capacity 18 --delay 12 --rider R045
python engine.py --delay 0
python -m unittest -v
```

The JSON contains all candidate scores, the no-extra-trip baseline, the selected option, IDs moving across the deadline and a rider's paired trip record. Use `--rider R001` through `R156` to inspect an individual rider, or omit it for the first changed outcome. Change `--capacity` (1–100 seats on every bus), `--delay` (0–60 extra minutes for the affected cohort) or `--seed` (an integer). Compare disruptions by changing delay with a fixed seed.

## A result worth checking

With seed 7 the spare trip leaves DUMBO at 07:33. Rider R021 reaches the stop two minutes later and still benefits. Clearing people ahead of them lets them board the 07:40 regular bus instead of the 07:50. Their modeled arrival changes from 08:03 to 07:53. The spare trip improves total on-time arrivals from 111 to 133 out of 156 in this scenario.

An extra trip can also make things worse. Try locating Atlantic Terminal at 07:39 in the ranked plans. Seven riders become on time and 22 become late. The spare takes a longer route and people board the first available vehicle. They cannot see the vehicle behind them. Test whether that boarding assumption holds before drawing conclusions about actual behavior.

## How it works

- Generate the same eight arrival waves once per seed. Each rider has a fixed tie order. In this model, each DUMBO rider has a 72% chance of taking the longer walk.
- Each loop represents one aggregate boarding point. Six regular buses on each loop depart every ten minutes from 07:20 to 08:10. Regular trips take 13 and 17 minutes. A spare takes six extra minutes for assumed additional stops. Each vehicle serves a single trip.
- Try all 54 spare departures between 07:21 and 07:49 excluding regular departure minutes. Also allow no action. Everyone boards the first bus with room in queue order. Being ready exactly at departure counts. Arrivals through 08:00 count as on time. Late includes everyone still waiting after the last modeled trip.
- Maximize on-time arrivals, then minimize newly late riders. Resolve ties by preferring no extra trip, then earlier times and alphabetical loop order. Saved and harmed count deadline crossings, not smaller changes in travel time.
- The optimizer knows the whole hypothetical manifest. This is a hindsight comparison over a finite decision set. It has no live traffic, cost, driver scheduling, pedestrian network, rerouting or future uncertainty. For prospective use, choose a departure on training scenarios and evaluate on separate hidden seeds with operator-approved empirical data.

## References

- [Brooklyn Navy Yard 2025 shuttle RFP, pages 5, 7 and 9](https://www.brooklynnavyyard.org/wp-content/uploads/2025/02/FINAL-SHUTTLE-BUS-RFP.pdf) describes two shuttle loops and an operations planning process. The RFP is historical.
- [MTA schedules and service alerts](https://www.mta.info/developers) could supply timetable changes for a later version. The supplemented schedule omits some changes.
- [MTA subway origin-destination estimates](https://data.ny.gov/Transportation/MTA-Subway-Origin-Destination-Ridership-Estimate-2/y2qv-fytt) describe aggregated ridership. They do not establish which people commute to this workplace.

The program does not ingest any of these data sources.

## Can one departure work on shifts we haven't seen?

```sh
python holdout.py
python holdout.py --train-start 100 --test-start 130 --count 30 --delay 12 --capacity 18
python -m unittest -v test_holdout
```

The default run fits one fixed departure on 20 synthetic manifests (seeds 0–19). The frozen schedule competes on another 20 manifests (seeds 20–39) against two alternatives. Each policy faces exactly the same riders in each shift. The naive spare leaves at 07:35, halfway between the 07:30 and 07:40 departures on the affected DUMBO loop. It has the same capacity and route duration as the selected spare.

| Policy | Mean on time out of 156 |
| --- | ---: |
| Regular service only | 112.15 |
| Spare at DUMBO at 07:35 | 130.10 |
| Training-selected spare at DUMBO at 07:41 | 132.75 |

On that split, changing the timing of the same spare added an average of **2.65** on-time arrivals per shift. The selected plan beat 07:35 in 18 shifts and tied twice. The larger 20.60 improvement over regular service includes the extra vehicle. The JSON includes every paired outcome, sample standard deviations and total counts for each pickup group. The DUMBO cohort accounts for all gains over regular service. The 1,480 Atlantic Terminal rider observations saw no change.

The seed split measures generalization to new draws from the same small synthetic generator. Every shift has the same total demand and timetable. In particular, 07:41 is the last feasible DUMBO spare departure under the fixed travel-time assumption. Actual traffic could easily erase that advantage. A real pilot would need independent days with measured demand, travel-time variation and operator cost. Do not tune on the reported holdout and then call it unseen.

## The one-minute stress test

Run `python3 stress.py`. A new set of 20 synthetic shifts (seeds 200–219) compares two plans fixed on the same training shifts (seeds 0–19). One optimizes for the stated travel time. The other assumes the spare could take up to three extra minutes. Given fixed boarding order and departure times, additional drive time can only hurt. Planning for the upper end of the interval maximizes the training mean in that worst case.

The nominal solution leaves at 07:41 and reaches the workplace exactly at the inclusive 08:00 cutoff. Just one more minute takes its mean from 132.60 riders on time to 112.60. The plan with a margin leaves at 07:35 and stays at 128.95 in both conditions. That is also the simple fixed heuristic. Seven extra minutes defeat that earlier trip too. Because riders board the first available vehicle, some incur more delay than if they had waited. This is a consequence of the modeled boarding behavior, common deadline and fixed remaining travel time. Test those assumptions before recommending a service change.
