# Metropolis · 72-hour NYC lab

Open [lab/index.html](lab/index.html) in a browser or serve with `python3 -m http.server 8100 --directory lab --bind 127.0.0.1`. All calculations and assets are local. The original shuttle planner remains available via `python3 -B app.py`. The profile distribution bundles its portable edition.

## Evidence and transformations

* [NYC Department of City Planning, Community Districts](https://data.cityofnewyork.us/resource/5crt-au7u.geojson) downloaded 2026-12-25 UTC, SHA-256 `69b82cfa7c8fcc640b8f86a43cdf2fd4d8f20e874f9c8ee18bb139f761b94226`. Run `python3 boundaries.py download.geojson` with Shapely 2. Exclude 12 special areas, simplify by 0.00065 degrees and omit tiny polygons. The SVG uses an approximate local equirectangular projection. The feed can change.
* [BLS QCEW New York Table 2](https://www.bls.gov/regions/northeast/news-release/countyemploymentandwages_newyork.htm), preliminary June 2026 covered jobs in New York, Bronx, Kings, Queens and Richmond counties are 2,543,175 / 360,872 / 935,266 / 756,774 / 139,599. Freeze these values because the release URL rolls forward. Allocate equally within each borough.
* [NYC Comptroller, The Impact of Hybrid Work on Commuters and NYC Sales Tax](https://comptroller.nyc.gov/reports/the-impact-of-hybrid-work-on-commuters-and-nyc-sales-tax/) estimates 3.7 million people live and work in NYC from ACS. Use this historical stock as a daily one-way trip scale. Exclude commuters from outside the city. This mixes vintages and assumes attendance.

## Assumptions you can challenge

All flow parameters and prices are synthetic. Each day repeats a normalized hourly profile. Distribute 55% of trips equally, 45% by job share. Added homes induce 1.2 trips each and jobs 0.8. Crowds spread across event hours. Growth represents an occupied development on day one. Housing prices, construction and relocation are outside the horizon.

### Assignment and accounting

[Network](lab/network.js) uses shared unsimplified boundaries longer than 0.0002 degrees inside a borough, then adds explicit schematic crossing links. The 214 undirected modal edges include proxies for bus/ferry connections. This is geographic connectivity, not a street or GTFS graph. Every district sends a synthetic inbound cohort toward Midtown (105) or Lower Manhattan (101). CD 105 itself targets 101. Job changes modify local trip generation and freight, not a calibrated origin-destination matrix. Midtown maps to CD 105, a proxy that does not cover every definition of Midtown. Unsupported places with “in” are skipped. Growth requires explicit scope.

Local minutes equal three plus projected distance in pixels divided by seven for road or nine for transit, rounded. Crossing times are explicit assumptions. Dijkstra finds a primary path. Removing individual primary edges yields a cheapest detour and an alternative avoiding the first interborough crossing if available. Cars and transit riders try their own mode first, then the other with a nine-minute penalty. Trucks avoid the Brooklyn Bridge and stay on roads.

[Hourly model](lab/model.js) assigns 40% road, 60% transit and 0.038 truck loads per job daily. A truck uses one slot. Each edge starts at 106% of reference peak primary demand plus 1,200 slots. Allocate each cohort in proportion to the most restrictive residual capacity on its path and deduct the admitted amount from every link. Try the next path on residual space. This conservative heuristic can leave unused slots. Trips reserve the whole path in the departure hour even if longer than 60 minutes.

Each hour by origin and separately for freight, arrivals + prior queue = served + expired + next queue. Waiters get one priority retry. Remaining backlog at hour 72 counts as missed. Travel burden adds positive detour time, one hour per wait and one per missed trip. This is a penalty metric, not a measured personal loss. The pinned representative follows the largest admitted path among new car requests at that hour. The map draws the representative and selected crossing groups, with width indicating utilization. Values belong to origins.

A power event takes out 80% of local capacity in the power layer. A storm causes 22% power loss plus 45% endpoint capacity reduction and 13.5 minutes of origin delay. Endpoint outages reduce transit capacity directly and road capacity by one quarter as much. Recovery restores 15 percentage points hourly. Backup power limits exposure to 35% of the original and restores 40 points hourly. Offline job-hours measure workplace exposure even overnight. Bus lanes cut road slots by 15% and add 32% transit slots. Freight priority assigns trucks before passenger flows within each age band. Bus, backup and priority responses cost $42,000, $65,000 and $8,000 per active or recovery hour respectively.

Use separate clauses and whole hours. A named route means closure. The parser uses one match per clause, can ignore modifiers and defaults missing quantities to 10,000. Check the displayed interpretation. No causal inference or operational recommendation.

### Reproduce

Run `node lab/test.cjs` with Node 22+. A four-node diamond routes 4 of 10 via the shortest path and 3 by detour, clearing the other 3 on retry. Tests also cover conservation, disconnection, capacity, baseline identity, scope, deterministic replay and return to baseline after temporary shocks. The bridge and L example gives 24,198 missed trips under shock and 61,149 with bus lanes. Bus lanes save 9,768 burden hours at 100% demand but add 4,238 at 95%. Truck waits rise from 11,230 to 15,442 at 100%.

For browser checks serve lab on port 8234 and run `python3 city_browser.py` with Playwright and Chromium. Local Chromium at 1024 px took median 72.2 ms before (83a337c) and 71.7 ms after network assignment and the feeder control for seven warm synchronous storm reruns after the same four-width sequence. Excludes paint. No speedup inferred. The test also touches presets, activates Run by keyboard, restores a link, checks the brief and verifies 320/390/1024/1440 layouts with reduced motion. Raw timing depends on host load.

### How long does it take to reach the corridor?

The pinned trip accepts 0–4 extra miles of bus access. [NYC Comptroller, The Other Transit Crisis](https://comptroller.nyc.gov/reports/the-other-transit-crisis-how-to-improve-the-nyc-bus-system/) reports historical local speeds of 5.5, 6.5, 6.3, 8.1 and 11.4 mph in Manhattan, Bronx, Brooklyn, Queens and Staten Island respectively. Compute 60 × miles / mph before the selected path. This optional feeder does not reassign network flows or assume an observed bus stop. It excludes waiting and transfers.
