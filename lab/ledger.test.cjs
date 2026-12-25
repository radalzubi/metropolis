const assert=require('node:assert/strict')
const C=require('./corridor'), L=require('./ledger')
// Independent direct-line replay. Use generated start times and the timetable,
// no simulated logs, no queue data and no seats reserved on the next train.
const feed=require('./timetable')
function reference(limit,places){
 let queue=C.workers.filter(p=>p.id===854||p.id%3||p.start+360>=C.noon)
  .map(p=>({id:p.id,ready:p.start+360})).sort((a,b)=>a.ready-b.ready||a.id-b.id)
 let prev=C.noon
 return feed.sched.L.filter(([d])=>d>=C.noon).map(([time])=>{
  const early=queue.filter(p=>p.ready+limit*60<time)
  const expired=early.filter(p=>p.ready+limit*60>prev)
  queue=queue.slice(early.length)
  const ready=queue.filter(p=>p.ready<=time)
  const rank=ready.findIndex(p=>p.id===854)+1||null
  const boarding=queue.splice(0,Math.min(ready.length,places))
  const tie=queue.filter(p=>p.ready+limit*60===time).length
  queue.splice(0,tie)
  const row={previous:prev,time,ready:ready.length,places,boarded:boarding.length,
   left:ready.length-boarding.length-tie,exits:expired.length+tie,tie,rank,boards:boarding.some(p=>p.id===854)}
  prev=time
  return row
 })
}
for(const limit of [15,30,45,90,120])for(const slots of [8,14,17,36]){
 const run=C.compare({limit,slots}).wait
 const rows=L.departures(run,'L',C.noon)
 assert.deepEqual(rows,reference(limit,slots))
 for(const row of rows){
  assert.equal(row.ready,row.boarded+row.tie+row.left)
  assert(row.ready<=180)
 }
}
const r=C.compare().wait
assert.equal(L.rank(L.queues(r,'L'),854,C.noon),104)
assert.deepEqual(L.departures(r,'L',C.noon)[0],{previous:43200,time:43350,ready:121,
 places:14,boarded:14,left:107,exits:4,tie:0,rank:100,boards:false})
for(const [minutes,arrival,expired] of [[90,'12:47:00',470],[30,'12:17:30',552]]){
 const run=C.compare({limit:minutes}).wait
 assert.equal(run.riders.length,1141)
 assert.equal(run.expired,expired)
 assert.equal(C.fmt(run.pin.finish),arrival)
}
// Same deadline, one available place, lower ID wins. One other exit in the gap.
const test=C.simulate({L:[[10,11]]},[2,1,3].map(id=>({id,start:id===3?1:2,route:[{line:'L',walk:0}]})),{capacity:{L:1},limit:8})
test.pin=test.riders[1]
assert.deepEqual(L.departures(test,'L',0)[0],{previous:0,time:10,ready:2,places:1,
 boarded:1,left:0,exits:2,tie:1,rank:1,boards:true})
const alt=C.compare({walkAtNoon:1080}).switch
assert.equal(L.rank(L.queues(alt,'L'),854,42900),111)
assert.equal(L.rank(L.queues(alt,'L'),854,43200),null)
assert.equal(L.departures(alt,'L',43200)[0].exits,4)
console.log('Independent Bedford replay passed, including deadline ties and diversions')

// Cross-check total abandonments without using simulate, spillover or its logs.
// Serve one line to completion, then sort the successful M transfers for the 6.
function independentTrips(minutes){
 const l=[],m=[]
 let id=0
 feed.demand.forEach((n,h)=>{
  for(let j=0;j<n;j++){
   const ready=(8+h)*3600+Math.floor((j+.5)*3600/n)
   id++
   if(ready<43200&&id%3===0)m.push({id,at:ready+300})
   else l.push({id,at:ready})
  }
 })
 function board(line,queue,seats){
  const trips=feed.sched[line].filter(([t])=>line!=='L'||t>=43200)
   .map(([t,end])=>({t,end,seats}))
  const served=[]
  for(const p of queue.sort((a,b)=>a.at-b.at||a.id-b.id)){
   const train=trips.find(x=>x.seats&&x.t>=p.at&&x.t<=p.at+minutes*60)
   if(train){train.seats--;served.push({id:p.id,at:train.end})}
  }
  return served
 }
 const direct=board('L',l,14)
 const transfers=board('M',m,12).map(p=>({...p,at:p.at+feed.walk}))
 return [id,id-direct.length-board('6',transfers,8).length,direct.find(p=>p.id===854).at+240]
}
assert.deepEqual(independentTrips(90),[1141,470,12*3600+47*60])
assert.deepEqual(independentTrips(30),[1141,552,12*3600+17*60+30])
