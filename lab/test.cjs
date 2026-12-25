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
 for(const {rows,links,minSpace} of frames){
  assert.equal(rows.length,59)
  assert(minSpace>=-1e-6)
  for(const r of rows){
   assert(Math.abs(r.served+r.missed+r.wait-r.trips-r.carry)<1e-6)
   assert(Math.abs(r.delivered+r.freight+r.truckWait-r.loads-r.truckCarry)<1e-6)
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

// Diamond network. 10 requests must cross a bottleneck of 4, then 3 on the
// detour. Exactly 3 remain for next hour. Equal batches share each path.
const Net=require('./network')
const tiny=new Map([1,2,3,4].map(id=>[id,{out:[]}]))
const roads=[[1,2,2],[2,4,3],[1,3,4],[3,4,5]].map(([a,b,mins],num)=>{
 const edge={a,b,mins,num}
 tiny.get(a).out.push(edge);tiny.get(b).out.push(edge)
 return edge
})
const direct=Net.shortest(tiny,1,4,()=>true),detour=Net.shortest(tiny,1,4,e=>e.num!==0)
assert.equal(direct.time,5)
assert.equal(detour.time,9)
assert.equal(Net.shortest(tiny,1,4,()=>false),undefined)
const batch=[0,1].map(()=>({n:5,paths:[direct,detour]}))
const space=[8,4,3,7]
Net.allocate(batch,space,()=>{})
assert.deepEqual(space,[4,0,0,4])
assert.deepEqual(batch.map(f=>f.n),[1.5,1.5])
Net.allocate(batch,[8,4,3,7],()=>{})
assert.deepEqual(batch.map(f=>f.n),[0,0])
const mid=parse('50,000 jobs in Midtown')
assert.equal(mid.events[0].id,105)
const changed=run(mid.events).frames[8].rows.filter((r,i)=>r.jobs!==baseline.frames[8].rows[i].jobs)
assert.deepEqual(changed.map(r=>r.id),[105])
assert.equal(Math.round(changed[0].jobs-zones.find(z=>z.id===105).j),50000)
for(const clause of ['jobs in Atlantis','50000 jobs','50,000 jobs in Midtown East','power outage in Nowhere'])assert.equal(parse(clause).skipped.length,1)
for(const ev of [events,stress.filter(e=>!['jobs','homes'].includes(e.kind))]){
 const {frames}=run(ev)
 assert(frames.some(f=>f.rows.some(r=>r.wait>0)))
 for(let t=1;t<72;t++)frames[t].rows.forEach((r,i)=>{
  const last=frames[t-1].rows[i]
  assert.equal(r.carry,last.wait)
  assert.equal(r.truckCarry,last.truckWait)
 })
 assert.deepEqual(frames[48].rows,baseline.frames[48].rows)
 assert(frames[71].rows.every(r=>!r.wait&&!r.truckWait))
}
assert(run(events,2).total.truckWait>run(events).total.truckWait)
assert.deepEqual(run(events).frames[8].rows.find(r=>r.id===302).pin.ids,[302,103,101])
const delta=run(events,2).total.hours-run(events).total.hours
assert(delta<0)
const flipped=require('./model').flip(events,100,delta)
assert.equal(flipped.d,95)
assert(flipped.change>0)
const {feeder}=require('./model')
assert.equal(feeder(302,1).minutes,60/6.3)
assert(feeder(105,1).minutes>feeder(502,1).minutes)
assert.throws(()=>feeder(302,-1))
assert.equal(parse('50k jobs in Midtown').events[0].amount,50000)
for(const s of ['close the Brooklyn Bridge at dawn','storm for a week','1 million jobs in NYC'])assert.equal(parse(s).events.length,0)
const {bridge,g}=require('./evidence')
assert.equal(bridge.cap,Math.max(...bridge.november.flat()))
assert.deepEqual(bridge.hourly,bridge.november[0].map((n,i)=>(n+bridge.november[1][i])/2))
assert.equal(g.filter(r=>r[4]===null).length,6)
assert(g.every(r=>(r[5]===18)===(r[4]!==null)))
const terminal=g.find(r=>r[0]===289)
assert(terminal[2]<terminal[3] && terminal[2]>terminal[4])
