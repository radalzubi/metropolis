const assert=require('node:assert/strict')
const C=require('./corridor'),D=require('./timetable')
const leg=(line,walk=0)=>({line,walk})
const one=(id,start,route=[leg('A')])=>({id,start,route})
const capacity={A:1,B:1},limit=10

// Second train leaves while rider 1 is in transit. Rider 2 started later
// and reaches B before rider 1, so can use the earlier departure.
const two=C.simulate({A:[[0,5]],B:[[3,7],[8,11],[9,14]]},[
 one(1,0,[leg('A'),leg('B',3)]),one(2,1,[leg('B')])
],{capacity,limit})
assert.deepEqual(two.riders.map(r=>r.finish),[11,7])
assert.deepEqual(two.services[1].boarded,[2])
assert.equal(C.position(two.riders[0],6).kind,'transfer')
assert.equal(C.position(two.riders[0],8).kind,'ride')
const closed=C.simulate({A:[[1,2],[2,3],[9,11],[10,13]]},
 [one(3,0),one(1,0),one(2,0)],{capacity,limit,block:{A:[[0,9]]}})
assert.deepEqual(closed.services.map(t=>t.boarded),[[],[],[1],[2]])
assert.equal(closed.riders[0].expired,10)
assert.equal(closed.riders[2].finish,13)
assert.throws(()=>C.simulate({A:[]},[one(1,0),one(1,0)],{capacity,limit}))
assert.throws(()=>C.simulate({A:[[2,2]]},[],{capacity,limit}))
assert.throws(()=>C.simulate({A:[]},[],{capacity,limit:-1}))

// Independent second-by-second reference. Unlike the engine it has no staged
// departure queues. Each clock tick scans every person's current eligibility.
function oracle(trains,input,limit,cap,open){
 const people=input.map(p=>({...p,index:0,ready:p.start+p.route[0].walk}))
 for(let t=0;t<100;t++){
  for(const line of ['A','B']){
   const service=trains[line].find(row=>row[0]===t)
   if(!service||line==='A'&&t<open)continue
   const ready=people.filter(p=>!p.done&&p.ready<=t&&p.route[p.index].line===line)
   ready.sort((a,b)=>a.ready-b.ready||a.id-b.id)
   for(const p of ready.slice(0,cap[line])){
    p.index++
    if(p.index===p.route.length){p.done=true;p.finish=service[1]}
    else p.ready=service[1]+p.route[p.index].walk
   }
  }
  for(const p of people)if(!p.done&&t===p.ready+limit){p.done=true;p.expired=t}
 }
 return people.map(p=>[p.finish,p.expired])
}
let seed=128
function int(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)}
for(let i=0;i<300;i++){
 const trains={A:[],B:[]}
 for(let t=0;t<48;t++)for(const k in trains)if(!int(3))trains[k].push([t,t+1+int(8)])
 const people=Array.from({length:20},(_,id)=>one(id,int(23),int(2)?[leg('A',int(6)),leg('B',int(5))]:[leg('B',int(4))]))
 const limit=int(14),open=int(19),capacity={A:int(5),B:int(4)}
 const run=C.simulate(trains,people,{capacity,limit,block:{A:[[0,open]]}})
 assert.deepEqual(run.riders.map(p=>[p.finish,p.expired]),oracle(trains,people,limit,capacity,open))
}

function verify(run){
 assert.equal(run.riders.length,1141)
 assert.equal(run.arrived+run.expired,run.riders.length)
 const rides=new Set()
 for(const train of run.services){
  assert(train.boarded.length<=train.slots)
  assert.equal(train.boarded.length+train.left+train.timedOut,train.waiting)
  for(const id of train.boarded)rides.add([id,train.line,train.departure].join('/'))
 }
 for(const p of run.riders){
  let clock=p.start
  for(const e of p.log){
   assert.equal(e.from,clock)
   assert(e.to>=e.from)
   if(e.kind==='ride')assert(rides.delete([p.id,e.line,e.from].join('/')))
   clock=e.to
  }
  assert.equal(clock,p.finish??p.expired)
 }
 assert.equal(rides.size,0)
 // Reconstruct a head count each minute, including walks, transfers and timeouts.
 for(let t=7*3600;t<18*3600;t+=60){
  const buckets=C.count(run,t)
  assert.equal(Object.values(buckets).reduce((a,b)=>a+b),run.riders.length)
  assert.equal(buckets.ride,run.services.filter(s=>t>=s.departure&&t<s.arrival).reduce((n,s)=>n+s.boarded.length,0))
 }
}
const g=C.compare()
for(const r of Object.values(g))verify(r)
assert.deepEqual(Object.values(g).map(r=>C.fmt(r.pin.finish)),['11:59:30','12:47:00','12:17:30'])
assert.equal(g.wait.expired,470)
assert.equal(g.normal.expired,0)
assert.equal(C.position(g.wait.pin,C.noon).kind,'queue')
assert.equal(g.wait.pin.wait,3057)
assert.equal(g.wait.services.find(t=>t.line==='L'&&!t.closed).left,107)
assert.equal(g.wait.riders.filter((p,i)=>p.finish!==g.switch.riders[i].finish).length,11)
verify(C.compare({limit:30,slots:10}).wait)
verify(C.compare({slots:0}).wait)
assert.deepEqual(C.compare(),g)
assert.equal(D.walk,180)
assert.equal(D.sched['6'].length,162)
const deadline=C.simulate({A:[[1,2]]},[one(1,1),one(2,1)],{capacity,limit:0})
assert.equal(deadline.services[0].timedOut,1)
assert.equal(deadline.services[0].left,0)
for(const train of g.wait.services.filter(s=>s.line==='L')){
 const left=g.wait.riders.filter(p=>{
  const state=C.position(p,train.departure)
  return state.kind==='queue'&&state.line==='L'
 }).length
 assert.equal(left,train.left)
}
console.log('300 differential timetables, two exact networks and five corridor runs passed')

// The Bronx express label does not remove 6X service at these Manhattan stops.
assert.equal(C.compare({reopen:13*3600}).wait.riders[890].finish,45690)
const shorter=C.compare({limit:30}).wait
assert.equal(shorter.pin.finish,g.switch.pin.finish)
assert.equal(shorter.expired-g.wait.expired,82)
assert.equal(C.compare({limit:15}).wait.pin.expired,42363+15*60)

// A freed seat moves the cutoff on successive trains. Reconcile the manifest
// differences against rider logs independently of the service-side set diff.
const ripple=C.spillover(g)
assert.equal(ripple.earlier,10)
assert.equal(ripple.seconds,3000)
assert.equal(ripple.services.length,13)
assert.deepEqual(ripple.services.find(x=>x.line==='L'),{line:'L',time:45420,lost:[854],gained:[874]})
assert.deepEqual(ripple.changes.at(-1),{id:1002,from:49020,to:48720})
for(const slots of [8,14,36])for(const limit of [15,30,45,90,120]){
 const runs=C.compare({limit,slots})
 const diff=C.spillover(runs)
 const manifest=new Set()
 for(const {line,time,lost,gained} of diff.services){
  for(const passenger of lost)manifest.add('-'+[line,time,passenger])
  for(const passenger of gained)manifest.add('+'+[line,time,passenger])
 }
 const log=run=>new Set(run.riders.flatMap(p=>p.log.filter(e=>e.kind==='ride').map(e=>String([e.line,e.from,p.id]))))
 const a=log(runs.wait),b=log(runs.switch)
 const expected=new Set([...a].filter(key=>!b.has(key)).map(key=>'-'+key))
 for(const key of b)if(!a.has(key))expected.add('+'+key)
 assert.deepEqual(manifest,expected)
 assert.equal(diff.saved-diff.failed,runs.switch.arrived-runs.wait.arrived-
   Number(!!runs.switch.pin.finish)+Number(!!runs.wait.pin.finish))
}

// A noon decision preserves the complete history through the last canceled L.
// Synthetic transfer walk from Bedford to Marcy. A place at the departure
// second is valid, one second later means waiting for the following train.
{
 const before=C.compare({walkAtNoon:1170})
 const after=C.compare({walkAtNoon:1171})
 const standard=C.compare({walkAtNoon:1080})
 for(const run of [before,after,standard]){
  verify(run.switch)
  assert.deepEqual(run.wait,g.wait)
  const history=r=>r.services.filter(s=>s.departure<C.noon)
  assert.deepEqual(history(run.wait),history(run.switch))
  assert.equal(C.position(run.switch.pin,C.noon-1).kind,'queue')
  assert.equal(C.position(run.switch.pin,C.noon).kind,'transfer')
  assert.equal(run.switch.pin.log[1].to-run.switch.pin.log[1].from,837)
  assert.equal(run.switch.services.find(t=>t.line==='L'&&!t.closed).waiting,120)
 }
 assert.equal(before.switch.pin.finish,45690)
 assert.equal(after.switch.pin.finish,46410)
 assert.equal(standard.switch.pin.finish,45690)
 assert.equal(standard.switch.pin.wait,987)
 assert.equal(standard.wait.pin.finish-standard.switch.pin.finish,330)
 assert.equal(after.wait.pin.finish-after.switch.pin.finish,-390)
 assert.equal(C.spillover(standard).seconds,3000)
 assert.equal(C.compare({walkAtNoon:1080,limit:15}).switch.pin.finish,45690)
 assert.equal(C.compare({walkAtNoon:1080,limit:13}).switch.pin.expired,42363+13*60)
 assert.equal(C.compare({walkAtNoon:1080,reopen:8*3600}).switch.pin.finish,g.normal.pin.finish)
 // At an equal decision and departure timestamp, a platform exit is first.
 const divert=at=>C.simulate({A:[[5,8]],B:[[5,9]]},
  [{...one(9,1),redirect:{at,route:[leg('B')]}}],{capacity,limit})
 assert.equal(divert(5).riders[0].finish,9)
 assert.equal(divert(6).riders[0].finish,8)
 assert.equal(divert(0).riders[0].finish,8)
 assert.throws(()=>divert(-1),RangeError)
}

// Check every scheduled stop and the motion between calls, including dwells.
for(const [line,trains] of Object.entries(D.sched)){
 for(const [departure,arrival] of trains){
  const calls=C.calls(line,departure)
  assert.equal(C.track(calls,departure-1),null)
  assert.equal(C.track(calls,arrival+1),null)
  let last=-1
  for(const stop of calls){
   assert.equal(C.track(calls,stop.arrival).progress,stop.at)
   assert.equal(C.track(calls,stop.leave).progress,stop.at)
   assert(stop.arrival<=stop.leave)
  }
  for(let t=departure;t<=arrival;t++){
   const value=C.track(calls,t).progress
   assert(value>=last&&value<=1)
   last=value
  }
 }
}
const crossing=C.calls('M',44370)
assert.equal(C.track(crossing,44820).station.name,'Delancey St-Essex St')
assert.equal(C.track(crossing,44820).station.leave,44850)
assert.throws(()=>C.calls('M',44371),RangeError)

// Independent direct-route oracle. Compute the rank from aggregate weekday
// rows and subtract both timed-out riders and train capacity up to boarding.
function boarding(day,slots){
 const ready=[]
 for(let hour=8;hour<=14;hour++){
  const count=Math.round(+D.days.find(v=>v.day_of_week===day&&+v.hour_of_day===hour).n)
  for(let i=1;i<=count;i++)ready.push(hour*3600+Math.floor((2*i-1)*1800/count))
 }
 const index=ready.findIndex(t=>t>=42363)
 let first=0
 for(const [departure,arrival] of D.sched.L){
  if(departure<C.noon)continue
  while(first<index&&ready[first]<departure-5400)first++
  if(departure>42363+5400)return undefined
  // Among earlier index positions every third traveler detours. The
  // pinned traveler is always in line, even at an ID divisible by three.
  let rank=index-first+1-(Math.floor(index/3)-Math.floor(first/3))
  if(rank<=slots)return arrival+240
  for(let n=0;n<slots;first++)if((first+1)%3!==0)n++
 }
}
for(const [day,n] of [['Tuesday',1144],['Wednesday',1169],['Thursday',1114]]){
 for(const slots of [8,14,16,17,18,36]){
  const run=C.compareDay(day,{slots,walkAtNoon:1080})
  assert.equal(run.wait.riders.length,n)
  assert.equal(run.wait.pin.start,C.pinned.start)
  assert.equal(run.wait.pin.finish,boarding(day,slots))
  assert.equal(run.switch.pin.finish,45690)
  if(slots===17)assert.equal(run.wait.pin.finish>run.switch.pin.finish,day==='Wednesday')
 }
}
assert.throws(()=>C.compareDay('Friday'),RangeError)

// A matched denominator uses the same 21 weekday-hour cells as the OD pair.
assert.equal(D.coverage.length,21)
assert.equal(new Set(D.coverage.map(([day,h])=>day+h)).size,21)
for(const [day,h,all,station] of D.coverage){
 const od=D.days.find(row=>row.day_of_week===day&&+row.hour_of_day===h)
 assert(+od.n>0&&+od.n<=all&&station>0)
}
const column=k=>D.coverage.reduce((s,row)=>s+row[k],0)/3
assert.equal(Math.round(column(2)),11502)
assert.equal(Math.round(column(3)),11481)
assert.equal((100*D.days.reduce((s,r)=>s+Number(r.n),0)/3/column(2)).toFixed(2),'9.92')
