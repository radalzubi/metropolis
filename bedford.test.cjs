const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { compare, csv } = require('./bedford.cjs');
const cli = (...args) => spawnSync(process.execPath, [join(__dirname, 'bedford.cjs'), ...args],
  { cwd: __dirname + '/lab', encoding: 'utf8' });

test('the one-command report reproduces the queue and paired results', () => {
  const output = cli();
  assert.equal(output.status, 0, output.stderr);
  const result = JSON.parse(output.stdout);
  assert.deepEqual(result.selectedRider, { id: 854, fromArrival: '12:47:00',
    toArrival: '12:17:30', secondsSaved: 1770, outcome: 'earlier' });
  assert.equal(result.from.riderNoonRank, 104);
  assert.deepEqual(result.from.firstDeparture, { time:'12:02:30', ready:121, places:14,
    boarded:14, left:107, timeoutsSinceNoon:4, riderRankBeforeBoarding:100 });
  assert.deepEqual(result.counts, { earlier:151, later:0, unchanged:438,
    newlyArrived:0, newlyTimedOut:82, bothTimedOut:470 });
});

test('every CSV rider is unique and absent trips get blank clocks and savings', () => {
  const result = cli('--csv');
  assert.equal(result.status, 0, result.stderr);
  const [header, ...lines] = result.stdout.trim().split('\n');
  assert.equal(header.split(',').length, 8);
  assert.equal(lines.length, 1141);
  const ids = new Set();
  for (const line of lines) {
    const [id, , , , before, after, savings] = line.split(',');
    ids.add(id);
    assert.equal(savings === '', !before || !after);
  }
  assert.equal(ids.size, 1141);
  assert.ok(lines.includes('854,14,90,30,12:47:00,12:17:30,1770,earlier'));
});

test('reversing the comparison reverses changes without treating a timeout as an arrival', () => {
  const forward = compare({ to:15 });
  const reverse = compare({ from:15, to:90 });
  assert.equal(forward.summary.selectedRider.secondsSaved, null);
  assert.equal(forward.summary.to.riderArrival, null);
  assert.equal(forward.summary.to.firstDeparture.riderRankBeforeBoarding, null);
  assert.match(csv(forward), /854,14,90,15,12:47:00,,,newlyTimedOut/);
  assert.equal(reverse.summary.counts.newlyArrived, forward.summary.counts.newlyTimedOut);
  assert.equal(reverse.summary.counts.later, forward.summary.counts.earlier);
});

test('cohorts and arrival counts reconcile at every wait limit and both capacity bounds', () => {
  for (const seats of [8,36]) for (const to of [15,30,45,90,120]) {
    const { summary: s } = compare({ seats, to });
    const c = s.counts;
    assert.equal(Object.values(c).reduce((sum, n) => sum + n), s.riders);
    assert.equal(s.to.arrived - s.from.arrived, c.newlyArrived - c.newlyTimedOut);
    assert.equal(s.to.timedOut, c.newlyTimedOut + c.bothTimedOut);
    if (to === 90) assert.equal(c.unchanged + c.bothTimedOut, s.riders);
  }
});

test('reject invalid settings before writing a partial export', () => {
  const result = cli('--csv', '--seats', '7');
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.throws(() => compare({ from:1 }));
  assert.throws(() => compare({ seats:14.5 }));
});
