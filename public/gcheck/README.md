# G closure test with a second holdout

**The transfer assumption failed again.** The six new mornings averaged 2,128 entries at Bedford–Nostrand. Adjusting for the usual summer change predicted 2,239. Adding the proposed shuttle transfers raised the prediction to 2,693 and increased the terminal miss by 454 entries.

We knew the [original July result](../README.md) when designing this extension. We wrote [the plan](PLAN.md) and computed [the forecasts](predictions.json) before requesting the late phase 2 outcome counts. The recorded SHA-256 for those predictions is `5be414447de7a1ad70ee44312dc55c82ab98d2ee7b077da563442e8258f5c3a9`. This retrospective design has no independent registration or historical proof of data availability. Its tests enforce observation-date cutoffs, and today's MTA snapshots may contain corrections. No model was fitted to either evaluation window.

## Six additional mornings

The [MTA work map](https://www.mta.info/map/34261) puts phase 2 between July 5 and August 12, 2024. The B98 replaced G service between Court Square and Bedford–Nostrand. We use [hourly station entries](https://data.ny.gov/d/wujg-7c2s) from 07, 08 and 09 in local New York time on two Tuesday–Thursday blocks per period. Values below are entries per morning, averaged over six days. The primary target is station complex 289. Signed error is forecast minus observed. Mean absolute error (MAE) is the equal-weight mean of absolute errors in seven station-level averages.

| 2024 trial | Baseline | Evaluation | Terminal observed |
| --- | --- | --- | ---: |
| Fresh holdout | June 4–6, 11–13 | July 30–August 1, August 6–8 | 2,127.7 |
| Known prior test | June 4–6, 11–13 | July 16–18, 23–25 | 2,208.8 |
| Sham closure | May 7–9, 14–16 | June 4–6, 11–13 | 2,489.3 |

| Rule | Fresh terminal forecast | Fresh terminal error | Fresh MAE | Known MAE | Sham MAE |
| --- | ---: | ---: | ---: | ---: | ---: |
| Unchanged | 2,489.3 | +361.7 | 497.5 | 452.8 | 91.6 |
| Transfer only | 3,008.6 | +880.9 | 571.7 | 527.0 | 169.6 |
| Station seasonality | 2,238.9 | +111.2 | 307.4 | 393.3 | 170.1 |
| Station seasonality + transfer | 2,693.2 | +565.6 | 372.3 | 461.9 | 240.5 |
| Comparison stops | 2,268.6 | +140.9 | 509.3 | 554.6 | 153.6 |
| Comparison stops + transfer | 2,741.8 | +614.1 | 576.9 | 622.9 | 217.6 |

The seasonal transfer model beats unchanged levels in the fresh network comparison but loses to seasonality alone. The transfer rule changes only one of the seven forecasts. Even the seasonal baseline underpredicts Court Square by 725 entries and overpredicts Classon by 388. Demand changes elsewhere remain unexplained. In the sham period the unchanged rule beats every alternative on network MAE. At the terminal, seasonality misses by 7 and adding the fictitious shuttle misses by 499.

## How the forecasts work

1. Start with the 2024 baseline at each of 13 complexes. Keep the level unchanged, multiply by that station's historical evaluation-to-baseline ratio, or multiply by a common historical ratio from eight geographically separate southern Brooklyn stops. Shift both date ranges back 52 weeks to align weekdays in 2023. The comparison ratio uses pooled entries across Bay Ridge Av through Bay Ridge–95 St on the R (36–39) and Kings Highway through Sheepshead Bay on the B/Q corridor (51–54).
2. For each baseline, test the original all-transfer hypothesis separately. Compute the [May 2024 OD share](https://data.ny.gov/d/jsu2-fbtj) at each of the six suspended G-only origins (282, 283, 284, 286, 287, 288) headed to destinations 289, 290, 291, 292 or 175. Sum estimated average ridership across Tuesday–Thursday 07–09 hours in numerator and denominator. Multiply each origin's forecast by its share and add the sum only at 289. The hypothesis counts even riders terminating there as re-entering. Actual riders may have walked, changed routes, stayed on buses or skipped trips.
3. Compare all six rules at 289, 290, 291, 292, 606, 629 and 120. All seven have 18/18 hours in every scored window. A missing hour removes a station from that evaluation, and a missing primary outcome stops scoring. Incomplete training periods also stop the build. Missing entries at suspended complexes never become observed zeros.
4. Forecast inputs end June 13, 2024 for both July tests and May 31 for the sham. The latter uses the May OD table to hypothesize a June interruption before phase 1. Entries identify station access, never individual transfers, train loads or causal impacts. This experiment checks a specific spillover assumption independently of the five-borough simulator.

## Robustness and uncertainty

- Moving the historical evaluation dates one week earlier or later while keeping the baseline fixed gives a fresh seasonal transfer forecast range of 2,628–2,777. The fresh terminal observation remains lower. This checks weekday alignment sensitivity. It does not adjust for all summer, holiday, service or weather differences.
- Resample two baseline weeks and two evaluation weeks separately with replacement, enumerating all 16 ordered combinations. Keep 2023 factors and May OD shares fixed. Fresh seasonal transfer error spans +528 to +603 entries. Only two distinct weeks per side are available. This is a sensitivity range without calibrated probability coverage. The data cannot establish population-level uncertainty.
- As a separate diagnostic, contemporaneous comparison entries fell 8.2%. Applying that trend to June would leave the fresh terminal 157 entries below trend. Before the shutdown, the analogous sham gap was **117 above** trend. The pre-period mismatch and potential interference undermine a causal interpretation. The concurrent comparison never enters a forecast.

## Reproduce

From this directory, Python 3.11+ suffices for the frozen analysis. [pre.json](pre.json) stores hourly vectors in 07, 08, 09 order by date and station plus south and total OD weights. [outcomes.json](outcomes.json) contains the two scored windows. [results.json](results.json) preserves unrounded estimates and diagnostics.

```sh
python3 -B test_gcheck.py
python3 -B evaluate.py freeze
python3 -B evaluate.py score
python3 -B embed.py
```

The tests check file fingerprints, direct sums, forecast immutability under outcome replacement, forbidden future reads, blackout dates, missing-hour behavior, damaged inputs, sensitivity bounds and exact regeneration of the embedded script. The snapshot hashes bind the contents of this edition without authenticating the time of creation.

In a separate checkout with curl, rebuild from NY Open Data using these commands. Downloads are cached under the ignored `.cache/` directory. The optional second argument to `extract.py` is a read-only cache from [the original pipeline](../data.py). It supplies the original June and July cross-checks and May OD table if available. The API can revise history. Investigate snapshot mismatches before changing expected results.

```sh
python3 -B extract.py pre
python3 -B evaluate.py freeze
python3 -B extract.py outcomes
python3 -B evaluate.py score
python3 -B embed.py
python3 -B test_gcheck.py
```

For the browser, copy [gcheck.js](gcheck.js) alongside the other lab scripts. Include `<script src="gcheck.js"></script>` after `checks.js`. It appends to `#field` with no network requests. Edit [view.js](view.js) and regenerate with [embed.py](embed.py). With Playwright and Chromium available, run `node check.cjs` to test the embedded component in the lab at 320, 390, 1024 and 1440 pixels. Use `CHROME_BIN` for a system browser.
