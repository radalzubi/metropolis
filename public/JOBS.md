# Where do new workers come from?

**The six hubs are catchment proxies.** A job added in a community district changes its workplace stock and freight generation there. The induced commutes start at modeled home districts and go to the affected workplace's routing hub. This does not identify the actual employer, workers or last leg.

Try **Add 50,000 jobs in Midtown** at 100% demand. The synthetic response is 40,000 more one-way journeys per complete day. At 08:00 the hourly share is 22%, giving 8,800 new trips across the 59 origins. About 159 start in CD 105 itself and 224 in CD 302. CD 105 gains all 50,000 workplace jobs and 418 extra loads at 08:00. Removing 50,000 jobs reverses these demand changes. The district's existing residents still travel to other destinations.

## Assignment

1. [The 2022 LODES matrix](od.json) records 2,782,477 primary job links inside NYC. [Aggregation](aggregate.py) combines workplace columns into six catchments. Manhattan 101–103 route to 101, other Manhattan workplaces to 105. Bronx, Brooklyn, Queens and Staten Island use hubs 201, 302, 407 and 502 respectively.
2. The workplace stock is borough BLS employment allocated by LODES workplace totals. District-specific events affect one stock. Broader additions split evenly across selected districts and broader removals split proportionally to their initial covered employment. Overlapping events net at each workplace and the stock cannot go below zero.
3. For each active hour, apply the illustrative 0.8 daily journeys per net job. A district cannot lose more commutes than its original NYC-only LODES workplace total. Sum these journey changes by workplace hub. A home's weight for a hub equals its baseline journeys to that hub divided by all journeys into that hub. For hub 105 this denominator is 1,047,720.
4. Multiply the hub change by that inbound weight, the hourly share and the commuter demand multiplier. Apply the change to that specific origin–hub cohort before mode choice. When housing losses already deplete a cohort, stop at zero resident trips and leave the crowd component intact. Do not reallocate the shortfall. Existing queue retries retain their original routes. Jobs and homes can independently add demand. There is no household matching.
5. The [hourly model](../lab/model.js) exposes `zone.jobHub`, `group.inboundWeight` and signed `row.jobTrips` by home origin. Local freight uses 0.038 loads per job per day and unchanged outbound weights. Neither this conversion nor the commuter response was estimated from an observed opening or layoff. The different BLS and LODES populations, fixed hub shares and omitted commuters from outside NYC limit interpretation.

Run `node lab/test.cjs` from the repository root. [Tests](../lab/test.cjs) inspect every origin–hub cohort before dispatch, check both signs, employment and journey caps, proportional borough losses, overlapping housing and crowd events, and scaled daily totals.
