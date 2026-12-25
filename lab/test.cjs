const assert=require('node:assert/strict')
const {parse,run,zones,plans}=require('./model')
const example='Close the Brooklyn Bridge at 8am for six hours and shut the L train until noon.'
const {events}=parse(example)
assert.deepEqual(events.map(e=>[e.kind,e.start,e.end]),[['Bridge',8,14],['L',8,12]])
assert.equal(parse('close JFK and stop the F train and power outage at 26pm').skipped.length,3)
assert.equal(parse('add 20,000 homes in Queens').events[0].amount,20000)
assert.equal(parse('blackout at 9pm until 2am').events[0].end,26)
assert.equal(new Set(zones.map(z=>z.id)).size,59)
const baseline=run([])
assert.deepEqual(baseline,run(events,0))
assert.deepEqual(run(events),run(events))
function check({frames},isolated=false){
 assert.equal(frames.length,72)
 for(const {rows,links} of frames){
  assert.equal(rows.length,59)
  for(const r of rows){
   assert(Math.abs(r.served+r.missed-r.trips)<1e-6)
   assert(Math.abs(r.delivered+r.freight-r.loads)<1e-6)
   assert(r.off>=0&&r.off<=1)
   if(isolated)assert.equal(r.served+r.delivered,0)
  }
  for(const l of Object.values(links))assert(l.used<=l.cap+1e-6)
 }
}
check(run([],1,1,true),true)
const stress=parse('storm in Queens and blackout in Bronx and add 50000 jobs in Brooklyn and 30000 homes in Staten Island and crowd in Manhattan and transit shutdown').events
assert.equal(stress.length,6)
assert(run(stress).frames[14].rows.some(r=>r.off))
assert(run(stress).frames[24].rows.every(r=>!r.off))
const start=performance.now()
for(const [i,name] of plans.entries()){
 check(run(stress,i,1.2))
 const out=run(events,i)
 check(out)
 console.log(name,Object.fromEntries(Object.entries(out.total).map(([k,v])=>[k,Math.round(v)])))
}
console.log('10 runs incl. invariant checks, ms',Math.round(performance.now()-start))
