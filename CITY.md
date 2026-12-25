# Metropolis · 72-hour NYC lab

Open [lab/index.html](lab/index.html) in a browser or serve with `python3 -m http.server 8100 --directory lab --bind 127.0.0.1`. All calculations and assets are local. The original shuttle planner remains available via `python3 -B app.py`. The profile distribution bundles its portable edition.

## Evidence and transformations

* [NYC Department of City Planning, Community Districts](https://data.cityofnewyork.us/resource/5crt-au7u.geojson) downloaded 2026-12-25 UTC, SHA-256 `69b82cfa7c8fcc640b8f86a43cdf2fd4d8f20e874f9c8ee18bb139f761b94226`. Run `python3 boundaries.py download.geojson` with Shapely 2. Exclude 12 special areas, simplify by 0.00065 degrees and omit tiny polygons. The SVG uses an approximate local equirectangular projection. The feed can change.
* [BLS QCEW New York Table 2](https://www.bls.gov/regions/northeast/news-release/countyemploymentandwages_newyork.htm), preliminary June 2026 covered jobs in New York, Bronx, Kings, Queens and Richmond counties are 2,543,175 / 360,872 / 935,266 / 756,774 / 139,599. Freeze these values because the release URL rolls forward. Allocate equally within each borough.
* [NYC Comptroller, The Impact of Hybrid Work on Commuters and NYC Sales Tax](https://comptroller.nyc.gov/reports/the-impact-of-hybrid-work-on-commuters-and-nyc-sales-tax/) estimates 3.7 million people live and work in NYC from ACS. Use this historical stock as a daily one-way trip scale. Exclude commuters from outside the city. This mixes vintages and assumes attendance.

## Assumptions you can challenge

All flow parameters and prices are synthetic. Each day repeats a normalized hourly profile. Distribute 55% of trips equally, 45% by job share. Added homes induce 1.2 trips each and jobs 0.8. Crowds spread across event hours. Growth represents an occupied development on day one. Housing prices, construction and relocation are outside the horizon.

[Model](lab/model.js) assigns 40% road, 60% transit plus 0.038 truck loads per job per day. A truck uses one slot. Each corridor has 108% of a reference peak (35% car plus 5% freight on primary road, 60% transit). The 12 shared pools approximate crossing choices, without street routing, OD observations or schedules. A closure removes one pool. Individual origin groups try same-mode alternatives before switching. Trucks remain on roads. Each round proportionally rations residual capacity. Brooklyn and Queens compete for shared slots, so decisions can harm neighbors. Missed trips and loads expire each hour. Lines show pool utilization by width, connecting representative points. Map values belong to origins. 

Power loss starts at 80%, a storm causes 22% loss plus 45% reduction in endpoint capacity and 13.5 minutes travel delay. Endpoint power loss scales transit capacity directly and road capacity by a quarter as much. Recovery restores 15 percentage points hourly. Backup power limits effective exposure to 35% of the original and restores 40 points hourly. Offline job-hours proxy workplace exposure even overnight. Only corridors with affected endpoints lose capacity. CD-specific shocks elsewhere may only affect local exposure or delay. Response costs are $42,000, $65,000 and $8,000 per active or recovery hour respectively. Backup power can be wasted on closures.

Use separate clauses, whole hours and the vocabulary shown in the UI. A named route means closure. The parser uses one match per clause, may ignore modifiers and defaults quantities to 10,000. Check the parsed list before interpreting results. No causal inference or operational recommendation.

## Reproduce

Run `node lab/test.cjs` with Node 22+. It prints the five-plan benchmark and elapsed time for ten checked runs. The bridge and L example yields 98,893 missed trips under shock versus 65,187 with bus lanes. Lost loads rise from 9,230 to 14,367. These are illustrative outputs. Invariants include per-hour capacity, person and load balance, disconnection, recovery, identity, malformed times and deterministic replay.
