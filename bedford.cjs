// Reuse the interactive corridor simulation and its pre-boarding ledger.
// A passenger who times out has no arrival time and no minutes saved.
const { parseArgs } = require('node:util');
const corridor = require('./lab/corridor');
const ledger = require('./lab/ledger');

const usage = `node bedford.cjs [--from 90] [--to 30] [--seats 14] [--csv]

Compare the same simulated riders under two wait limits in minutes.
Limits: 15, 30, 45, 90, 120. Spare L places per train: 8 through 36.
Default output is a JSON summary. --csv exports one row per rider.
Clocks use local HH:MM:SS. Positive seconds_saved means an earlier arrival.`;

function summarize(run, minutes) {
  const first = ledger.departures(run, 'L', corridor.noon)[0];
  return {
    waitMinutes: minutes, arrived: run.arrived, timedOut: run.expired,
    riderArrival: run.pin.finish === undefined ? null : corridor.fmt(run.pin.finish),
    riderNoonRank: ledger.rank(ledger.queues(run, 'L'), run.pin.id, corridor.noon),
    firstDeparture: {
      time: corridor.fmt(first.time), ready: first.ready, places: first.places,
      boarded: first.boarded, left: first.left, timeoutsSinceNoon: first.exits,
      riderRankBeforeBoarding: first.rank,
    },
  };
}

function compare({ from = 90, to = 30, seats = 14 } = {}) {
  if (![from, to].every(n => [15, 30, 45, 90, 120].includes(n)))
    throw Error('Choose a wait limit from the simulation');
  if (!Number.isInteger(seats) || seats < 8 || seats > 36) throw Error('Invalid seat count');

  const before = corridor.compare({ limit: from, slots: seats }).wait;
  const after = corridor.compare({ limit: to, slots: seats }).wait;
  const matched = new Map(after.riders.map(r => [r.id, r]));
  if (matched.size !== after.riders.length || matched.size !== before.riders.length)
    throw Error('Different rider cohorts');

  const counts = { earlier: 0, later: 0, unchanged: 0, newlyArrived: 0, newlyTimedOut: 0, bothTimedOut: 0 };
  const rows = before.riders.map(rider => {
    const other = matched.get(rider.id);
    if (!other || rider.start !== other.start) throw Error('Unmatched trip');
    matched.delete(rider.id);
    const a = rider.finish, b = other.finish;
    const secondsSaved = a === undefined || b === undefined ? null : a - b;
    let outcome;
    if (a === undefined) outcome = b === undefined ? 'bothTimedOut' : 'newlyArrived';
    else if (b === undefined) outcome = 'newlyTimedOut';
    else outcome = a > b ? 'earlier' : a < b ? 'later' : 'unchanged';
    counts[outcome]++;
    return { id: rider.id, fromArrival: a === undefined ? null : corridor.fmt(a),
      toArrival: b === undefined ? null : corridor.fmt(b), secondsSaved, outcome };
  });
  const summary = {
    model: 'simulated Bedford L suspension', seats, riders: rows.length,
    from: summarize(before, from), to: summarize(after, to),
    selectedRider: rows.find(r => r.id === before.pin.id), counts,
  };
  return { summary, rows };
}

function csv({ summary, rows }) {
  const header = 'rider_id,spare_places,from_minutes,to_minutes,from_arrival,to_arrival,seconds_saved,outcome';
  return [header, ...rows.map(r => [r.id, summary.seats, summary.from.waitMinutes,
    summary.to.waitMinutes, r.fromArrival, r.toArrival, r.secondsSaved, r.outcome].join(','))].join('\n');
}

if (require.main === module) {
  try {
    const { values } = parseArgs({ options: {
      from: { type: 'string', default: '90' }, to: { type: 'string', default: '30' },
      seats: { type: 'string', default: '14' }, csv: { type: 'boolean' }, help: { type: 'boolean' },
    } });
    if (values.help) console.log(usage);
    else {
      const result = compare({ from: Number(values.from), to: Number(values.to), seats: Number(values.seats) });
      console.log(values.csv ? csv(result) : JSON.stringify(result.summary, null, 2));
    }
  } catch (error) { console.error(error.message + '\n' + usage); process.exitCode = 2; }
}
module.exports = { compare, csv };
