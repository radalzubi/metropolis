// Platform bulletin v1. The scope is one frozen noon cohort and a single
// priority order. No search over arbitrary subsets, fares or live riders.
const Advice=(()=>{
 const C=typeof module==='undefined'?Corridor:require('./corridor')
 const feed=typeof module==='undefined'?Timetable:require('./timetable')
 const {wait,switch:alone}=C.compare({walkAtNoon:1080})
 const platform=wait.riders.flatMap(person=>{
  const state=C.position(person,C.noon)
  return state.kind==='queue'&&state.line==='L'?[{id:person.id,ready:state.from}]:[]
 }).sort((a,b)=>a.ready-b.ready||a.id-b.id)
 const size=platform.length
 const redirect={at:C.noon,route:[{line:'M',walk:1080},{line:'6',walk:feed.walk}]}

 // Stress test the identity tie-break, without changing the set of arrival
 // slots. The most crowded deadline certifies a lower bound. Independently,
 // the earliest available slot fits the first deadline it can meet. Matching
 // those two cannot reduce the number served on time (exchange argument).
 function tieBounds(original,slots){
  if(original.length!==slots.length||slots.some(t=>!Number.isFinite(t)))throw RangeError('Expected one arrival per recipient')
  const deadlines=original.map(t=>t??Infinity).sort((a,b)=>a-b)
  const arrivals=[...slots].sort((a,b)=>a-b)
  let minimum=0,witness=null,available=0,matched=0
  for(const [i,t] of deadlines.entries()){
   while(available<arrivals.length&&arrivals[available]<=t)available++
   const deficit=i+1-available
   if(deficit>minimum){
    minimum=deficit
    witness={time:t,due:i+1,available}
   }
   if(arrivals[matched]<=t)matched++
  }
  if(minimum!==slots.length-matched)throw Error('Arrival bound is not tight')
  // To maximize lateness instead, give each successively later arrival
  // to the earliest deadline it strictly misses, if there is one.
  let maximum=0
  for(const t of arrivals)if(deadlines[maximum]<t)maximum++
  return {minimum,maximum,witness}
 }
 function evaluate(k){
  if(!Number.isInteger(k)||k<0||k>size)throw RangeError('Invalid bulletin size')
  const advised=new Set(platform.slice(size-k).map(p=>p.id))
  const people=wait.riders.map(({id,start,route,exit})=>({
   id,start,route,exit,redirect:advised.has(id)?redirect:undefined
  }))
  // Dispatch the full population again, including people who arrive later.
  // A place wins no special priority on the connecting service.
  const result=C.simulate(feed.sched,people,{
   capacity:{L:14,M:12,6:8},limit:5400,block:{L:[[28800,C.noon]]}
  })
  const changes=[]
  let earlier=0,later=0,rescued=0,failed=0,seconds=0,advisedLater=0,advisedSeconds=0
  for(const [i,person] of result.riders.entries()){
   const from=wait.riders[i].finish,to=person.finish,id=person.id
   if(from===to)continue
   const told=advised.has(id)
   changes.push({id,from,to,told})
   if(from===undefined)rescued++
   else if(to===undefined)failed++
   else{
    seconds+=from-to
    if(told)advisedSeconds+=from-to
    if(to<from)earlier++
    else{
     later++
     if(told)advisedLater++
    }
   }
  }
  const before=[],after=[]
  for(const id of advised){
   before.push(wait.riders[id-1].finish)
   after.push(result.riders[id-1].finish)
  }
  const ties=tieBounds(before,after)
  const rider=result.riders.find(r=>r.id===wait.pin.id)
  const rides=rider.log.filter(leg=>leg.kind==='ride').map(leg=>{
   const train=result.services.find(s=>s.line===leg.line&&s.departure===leg.from)
   return {line:leg.line,from:leg.from,to:leg.to,place:train.boarded.indexOf(rider.id)+1}
  })
  // Trace the earliest possible connection for the advised walkers,
  // even when nobody takes it. Determine the transfer from the timetable.
  const firstM=feed.sched.M.find(([leave])=>leave>=redirect.at+redirect.route[0].walk)
  const first=line=>{
   const t=result.services.find(s=>s.line===line&&s.departure>=(line==='M'?firstM[0]:firstM[1]+feed.walk))
   return {time:t.departure,boarded:t.boarded.length,waiting:t.waiting,left:t.left}
  }
  return {k,ties,earlier,later,rescued,failed,seconds,advisedLater,advisedSeconds,
   pin:rider.finish??null,rides,changes,M:first('M'),'6':first('6')}
 }
 // Restrict both time objectives to *the same people* finishing. Additional
 // arrivals cannot be valued in minutes without a separate assumption.
 function best(rows,noHarm=false){
  return rows.filter(r=>!r.rescued&&!r.failed&&(!noHarm||!r.later))
   .reduce((a,b)=>b.seconds>a.seconds||(b.seconds===a.seconds&&b.k<a.k)?b:a)
 }
 return {size,evaluate,best,tieBounds,rank:platform.findIndex(r=>r.id===wait.pin.id)+1,
  id:wait.pin.id,stay:wait.pin.finish,solo:alone.pin.finish}
})()
if(typeof module!=='undefined')module.exports=Advice
