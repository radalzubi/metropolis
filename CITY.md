# Metropolis · 72-hour NYC lab

Open [lab/index.html](lab/index.html) in a browser or serve with `python3 -m http.server 8100 --directory lab --bind 127.0.0.1`. All calculations and assets are local. The original shuttle planner remains available via `python3 -B app.py`. The profile distribution bundles its portable edition.

## Evidence and transformations

* [NYC Department of City Planning, Community Districts](https://data.cityofnewyork.us/resource/5crt-au7u.geojson) downloaded 2026-12-25 UTC, SHA-256 `69b82cfa7c8fcc640b8f86a43cdf2fd4d8f20e874f9c8ee18bb139f761b94226`. Run `python3 boundaries.py download.geojson` with Shapely 2. Exclude 12 special areas, simplify by 0.00065 degrees and omit tiny polygons. The SVG uses an approximate local equirectangular projection. The feed can change.
* [BLS QCEW New York Table 2](https://www.bls.gov/regions/northeast/news-release/countyemploymentandwages_newyork.htm), preliminary June 2026 covered jobs in New York, Bronx, Kings, Queens and Richmond counties are 2,543,175 / 360,872 / 935,266 / 756,774 / 139,599. Freeze these values because the release URL rolls forward. Allocate within boroughs in proportion to workplace totals from Census LODES.
* [NYC Comptroller, The Impact of Hybrid Work on Commuters and NYC Sales Tax](https://comptroller.nyc.gov/reports/the-impact-of-hybrid-work-on-commuters-and-nyc-sales-tax/) estimates 3.7 million people live and work in NYC from ACS. This was the original scale. The [archived model](lab/previous.html) remains runnable. The new [Census and DOT inputs](public/README.md) supply daily trip and bridge scales. Exclude commuters from outside the city. This mixes vintages and assumes attendance.

## Assumptions you can challenge

Assume one outbound journey per LODES primary job and a repeated synthetic hourly profile. Added homes induce 1.2 trips each and jobs 0.8. Crowds spread across event hours. Growth represents an occupied development on day one. Housing prices, construction and relocation are outside the horizon.

### Assignment and accounting

[Network](lab/network.js) uses shared unsimplified boundaries longer than 0.0002 degrees inside a borough, then adds explicit schematic crossing links. The 214 undirected modal edges include proxies for bus/ferry connections. This is geographic connectivity, not a street or GTFS graph. Each of 59 origins sends cohorts to six hubs. Group Manhattan 101–103 jobs into 101 and the remaining Manhattan jobs into 105. Use the highest workplace total in each other borough (201, 302, 407, 502). Same-hub flows use twelve additional modal self-links, each taking ten minutes. This preserves borough shares and approximates the last leg. [Job changes](public/JOBS.md) modify workplace employment and freight locally. New commuters follow the inbound home shares of that workplace’s hub. Midtown maps to CD 105, a proxy that does not cover every definition of Midtown. Unsupported places with “in” are skipped. Growth requires explicit scope.

Local minutes equal three plus projected distance in pixels divided by seven for road or nine for transit, rounded. Crossing times are explicit assumptions. Dijkstra finds a primary path. Keep up to two fastest distinct detours found by removing the first edge, last edge or first interborough crossing. This can exclude a longer crossing alternative. Cars and transit riders try their own mode first, then the other with a nine-minute penalty. Trucks avoid the Brooklyn Bridge and stay on roads.

[Hourly model](lab/model.js) assigns 40% road, 60% transit and 0.038 truck loads per job daily. A truck uses one slot. On Brooklyn Bridge use DOT’s maximum complete training hour × 1.2 people per car as a proxy ceiling. Scale primary road preference within that catchment to the hour’s mean count × 1.2 divided by employed catchment demand, capped at 40%. This treats vehicles as commuter equivalents. Undercoverage is possible, especially overnight. Each other edge starts at 106% of reference peak primary demand plus 1,200 slots. Allocate each cohort in proportion to the most restrictive residual capacity on its path and deduct the admitted amount from every link. Try the next path on residual space. This conservative heuristic can leave unused slots. Trips reserve the whole path in the departure hour even if longer than 60 minutes.

Each hour by origin and separately for freight, arrivals + prior queue = served + expired + next queue. Waiters get one priority retry. Remaining backlog at hour 72 counts as missed. Travel burden adds positive detour time, one hour per wait and one per missed trip. This is a penalty metric, not a measured personal loss. The pinned representative follows the largest admitted path among new car requests at that hour. The map draws the representative and selected crossing groups, with width indicating utilization. Values belong to origins.

A power event takes out 80% of local capacity in the power layer. A storm causes 22% power loss plus 45% endpoint capacity reduction and 13.5 minutes of origin delay. Endpoint outages reduce transit capacity directly and road capacity by one quarter as much. Recovery restores 15 percentage points hourly. Backup power limits exposure to 35% of the original and restores 40 points hourly. Offline job-hours measure workplace exposure even overnight. Bus lanes cut road slots by 15% and add 32% transit slots. Freight priority assigns trucks before passenger flows within each age band. Bus, backup and priority responses cost $42,000, $65,000 and $8,000 per active or recovery hour respectively.

Use separate clauses and whole hours. A named route means closure. The parser uses one match per clause, can ignore modifiers and defaults missing quantities to 10,000. Check the displayed interpretation. No causal inference or operational recommendation.

### Reproduce

Run `node lab/test.cjs` with Node 22+. A four-node diamond routes 4 of 10 via the shortest path and 3 by detour, clearing the other 3 on retry. Tests also cover conservation, disconnection, capacity, baseline identity, scope, deterministic replay and return to baseline after temporary shocks. The old bridge and L ranking switched at 95% demand. After the OD change, lanes reduce burden at both 100% and 95% by 13,030 and 8,998 hours respectively. With 100% demand, shock alone reroutes 151,262 trips. Lanes add 1,200 truck waits. Both plans clear all passenger queues without expiry. Choose the separate 120% Brooklyn power + L challenge. Bus lanes save hours at a one-hour miss penalty but lose at three hours. The ranking changes without redispatch. The valuation updates total hours by (new penalty − 1) × missed trips.

For browser checks serve lab on port 8234 and run `python3 city_browser.py` with Playwright and Chromium. On the archived release, local Chromium at 1024 px took median 72.2 ms before (83a337c) and 71.7 ms after network assignment and the feeder control for seven warm synchronous storm reruns after the same four-width sequence. Excludes paint. No speedup inferred. The test also touches presets, activates Run by keyboard, restores a link, checks the brief and verifies 320/390/1024/1440 layouts with reduced motion. Raw timing depends on host load.

### How long does it take to reach the corridor?

The pinned trip accepts 0–4 extra miles of bus access. [NYC Comptroller, The Other Transit Crisis](https://comptroller.nyc.gov/reports/the-other-transit-crisis-how-to-improve-the-nyc-bus-system/) reports historical local speeds of 5.5, 6.5, 6.3, 8.1 and 11.4 mph in Manhattan, Bronx, Brooklyn, Queens and Staten Island respectively. Compute 60 × miles / mph before the selected path. This optional feeder does not reassign network flows or assume an observed bus stop. It excludes waiting and transfers.

## Why the recommendation reverses

The [paired decision](lab/decision.js) uses a common baseline. Only the L event changes. The case switch recognizes a standard 08:00–14:00 bridge closure and an 08:00–12:00 L suspension. Custom shocks keep the editor and their own ranking. The map and route follow the selected plan and clock. The recommendation compares passenger burden over the full run, even after reopening. Dollar costs, freight and lost work stay separate.

The [allocator](lab/network.js) records a fresh CD 301 → 105 rail cohort before mutating capacity in each pass. A blocked path contributes no request. A feasible path admits the minimum ratio of remaining space to current requests along it, capped at one. Previous-hour retries run first. At 08:00 and 100% demand the L closure sends 4,471 riders via 103. Link 103–105 has 2,381 slots left against 16,427 requests. With the transit allocation it has 9,440. Admissions rise from 648 to 2,570. This illustrates one mechanism in the aggregate ranking. It cannot attribute all citywide changes to one edge. Without the L closure the direct route fits the group, and reduced road capacity induces extra mode changes elsewhere. No actual bus-lane intervention was measured.

Run `node lab/decision.test.cjs` for four demand levels and 400 seeded randomized networks compared against a separately implemented allocation reference.

### Replaying the paired case

The browser keeps one pair of compatible scenarios in memory. Both share the same baseline and demand. The comparison initially runs only shock and bus lanes on the other side. Selecting it fills in the remaining plans once. Changing demand, changing the bridge closure or entering a custom case discards the pair. Keep all returned frames read-only, including recovery frames shared with baseline.

Run `node lab/decision.test.cjs` to compare every selected frame against fresh runs. With local Chromium, Playwright and git history, `python3 toggle_browser.py` compares four alternating runs per revision against `8571c6d` at 390 px. The first click and eight subsequent changes per visit measure synchronous event handling through DOM update. These exclude the next paint and network time.

The baseline repeats its departure profile every 24 hours. Only quiet hours can share frames between days, with no active event, residual outage or entering/leaving queue. Plan 1 with empty events recomputes the same case independently. The tests compare all frames and totals from 75% to 200% demand with and without connected edges, including the last hour when any new shortfall expires.
