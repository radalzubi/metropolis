// Noon crossing v1. Integer people, times in seconds after midnight.
// A departure can consume places on its own train only. Nobody can reserve a
// connecting train before finishing both the previous ride and transfer walk.
const Corridor=(()=>{
 const feed=typeof module==='undefined'?Timetable:require('./timetable')
 const hour=3600,noon=12*hour
 const fmt=t=>[Math.floor(t/hour),Math.floor(t/60)%60,t%60].map(x=>String(x).padStart(2,'0')).join(':')
 const valid=n=>Number.isSafeInteger(n)&&n>=0
 const order=(a,b)=>a.ready-b.ready||a.id-b.id
 function simulate(schedule,people,{capacity,limit,block={}}){
  if(!valid(limit))throw RangeError('Invalid wait limit')
  const queues=new Map(),services=[]
  for(const [line,trains] of Object.entries(schedule)){
   if(!valid(capacity[line]))throw RangeError('Invalid train capacity')
   queues.set(line,[])
   for(const [departure,arrival] of trains){
    if(!valid(departure)||!valid(arrival)||arrival<=departure)throw RangeError('Invalid clock')
    const closed=block[line]?.some(([a,b])=>a<=departure&&departure<b)||false
    services.push({line,departure,arrival,closed,slots:closed?0:capacity[line]})
   }
  }
  services.sort((a,b)=>a.departure-b.departure)
  const ids=new Set()
  const diversions=[]
  const riders=people.map(({id,start,route,exit=0,redirect})=>{
   if(!valid(id)||ids.has(id)||!valid(start)||!valid(exit)||!route.length||
      route.some(leg=>!queues.has(leg.line)||!valid(leg.walk)))throw RangeError('Invalid passenger')
   ids.add(id)
   const rider={id,start,route,exit,log:[],wait:0}
   if(redirect){
    if(!valid(redirect.at)||!redirect.route.length||
       redirect.route.some(leg=>!queues.has(leg.line)||!valid(leg.walk)))throw RangeError('Invalid diversion')
    diversions.push({rider,departure:redirect.at,route:redirect.route})
   }
   return rider
  })
  function append(rider,kind,from,to,line){
   rider.log.push({kind,from,to,line})
  }
  function join(rider,step,at){
   const {line,walk}=rider.route[step]
   const ready=at+walk
   append(rider,step?'transfer':'walk',at,ready,line)
   queues.get(line).push({id:rider.id,rider,step,ready})
  }
  function expire({rider,ready,step}){
   rider.expired=ready+limit
   rider.wait+=limit
   append(rider,'queue',ready,rider.expired,rider.route[step].line)
  }
  for(const rider of riders)join(rider,0,rider.start)
  // A decision can only remove someone currently in the first queue.
  // Process these decisions before same-second departures. A passenger
  // already aboard or past their deadline cannot be recalled.
  function redirect({departure,rider,route}){
   const queue=queues.get(rider.route[0].line)
   const i=queue.findIndex(entry=>entry.rider===rider&&entry.step===0)
   if(i<0)return
   const {ready}=queue[i]
   if(departure<ready||departure>ready+limit)return
   queue.splice(i,1)
   rider.wait+=departure-ready
   append(rider,'queue',ready,departure,rider.route[0].line)
   rider.route=[rider.route[0],...route]
   join(rider,1,departure)
  }
  const calendar=diversions.length?[...diversions,...services].sort((a,b)=>a.departure-b.departure):services
  for(const train of calendar){
   if(train.rider){redirect(train);continue}
   const {line,departure,arrival,slots}=train
   const queue=queues.get(line).sort(order)
   // Exactly at the deadline boarding is permitted. Later departures cannot
   // revive anyone. Timeouts are effective at the deadline, even in a gap.
   let index=0
   while(index<queue.length&&queue[index].ready+limit<departure)expire(queue[index++])
   let end=index
   while(end<queue.length&&queue[end].ready<=departure)end++
   train.waiting=end-index
   train.boarded=[]
   const cutoff=Math.min(end,index+slots)
   for(;index<cutoff;index++){
    const {rider,ready,step}=queue[index]
    train.boarded.push(rider.id)
    rider.wait+=departure-ready
    append(rider,'queue',ready,departure,line)
    append(rider,'ride',departure,arrival,line)
    if(step+1<rider.route.length)join(rider,step+1,arrival)
    else{
     rider.finish=arrival+rider.exit
     append(rider,'exit',arrival,rider.finish,line)
    }
   }
   train.unboarded=train.waiting-train.boarded.length
   // At equal timestamps all departures precede expiration. Distinguish
   // unsuccessful attempts from people who remain available for another train.
   let leaving=index
   while(leaving<end&&queue[leaving].ready+limit===departure)leaving++
   train.timedOut=leaving-index
   train.left=train.unboarded-train.timedOut
   queue.splice(0,index)
  }
  for(const queue of queues.values())for(const entry of queue)expire(entry)
  return {riders,services,arrived:riders.filter(r=>r.finish!==undefined).length,
   expired:riders.filter(r=>r.expired!==undefined).length,wait:riders.reduce((n,r)=>n+r.wait,0)}
 }
 function position(rider,t){
  if(t<rider.start)return {kind:'home'}
  const leg=rider.log.find(segment=>t>=segment.from&&t<segment.to)
  if(leg)return {...leg,progress:(t-leg.from)/(leg.to-leg.from)}
  return {kind:rider.finish===undefined?'expired':'arrived'}
 }
 function count(run,t){
  const state={home:0,walk:0,queue:0,ride:0,transfer:0,exit:0,arrived:0,expired:0}
  for(const rider of run.riders)state[position(rider,t).kind]++
  return state
 }
 const direct=[{line:'L',walk:360}],detour=[{line:'M',walk:660},{line:'6',walk:feed.walk}]
 function cohort(volumes=feed.demand){
  const people=[]
  volumes.forEach((volume,h)=>{
   // Arrival times are spread evenly inside each observed hour. The six
   // minutes of access are backed out so the L entry remains in that hour.
   for(let i=0;i<volume;i++){
    const start=(8+h)*hour+Math.floor((i+.5)*hour/volume)-direct[0].walk
    people.push({id:people.length+1,start})
   }
  })
  return people
 }
 const workers=cohort()
 const pinned=workers.find(r=>r.start>=11*hour+40*60)
 function compare(options={}){
  return dispatch(workers,options)
 }
 // A matched departure, not a longitudinal passenger. Replace the first
 // synthetic start at or after 11:40:03 so no extra demand is introduced.
 function compareDay(day,{slots,limit,walkAtNoon}={}){
  const values=feed.days.filter(row=>row.day_of_week===day)
    .sort((a,b)=>Number(a.hour_of_day)-Number(b.hour_of_day))
  if(values.length!==7||values.some((v,i)=>Number(v.hour_of_day)!==8+i))throw RangeError('Missing weekday')
  const passengers=cohort(values.map(v=>Math.round(Number(v.n))))
  const matched=passengers.find(r=>r.start>=pinned.start)
  matched.start=pinned.start
  return dispatch(passengers,{slots,limit,walkAtNoon,person:matched.id})
 }
 function dispatch(workers,{slots=14,limit=90,person=pinned.id,reopen=noon,walkAtNoon=null}){
  if(!valid(person)||!workers[person-1]||!valid(reopen))throw RangeError('Unknown trip or closure')
  const run=(normal,switchOne)=>{
   const people=workers.map(r=>{
    if(!normal&&switchOne&&r.id===person&&walkAtNoon!==null){
     const redirect={at:noon,route:[{line:'M',walk:walkAtNoon},detour[1]]}
     return {...r,route:direct,exit:240,redirect}
    }
    const inClosure=r.start+direct[0].walk<reopen
    const divert=!normal&&(r.id===person?switchOne:inClosure&&r.id%3===0)
    return {...r,route:divert?detour:direct,exit:240}
   })
   const dispatch=simulate(feed.sched,people,{capacity:{L:slots,M:12,6:8},limit:limit*60,
     block:normal?{}:{L:[[8*hour,reopen]]}})
   return {...dispatch,pin:dispatch.riders[person-1]}
  }
  return {normal:run(true,false),wait:run(false,false),switch:run(false,true)}
 }
 // Compare the same people in the same service order. Do not convert a
 // timeout into a fictitious arrival or include it in minutes saved.
 function spillover({wait, switch:alternate}){
  const changes=[]
  let seconds=0,earlier=0,later=0,saved=0,failed=0
  for(const [i,before] of wait.riders.entries()){
   const after=alternate.riders[i]
   if(before.id!==after.id)throw Error('Mismatched rider cohorts')
   if(before.id===wait.pin.id||before.finish===after.finish)continue
   changes.push({id:before.id,from:before.finish,to:after.finish})
   if(before.finish===undefined)saved++
   else if(after.finish===undefined)failed++
   else{
    seconds+=before.finish-after.finish
    if(before.finish>after.finish)earlier++
    else later++
   }
  }
  const services=[]
  for(const [i,train] of wait.services.entries()){
   const other=alternate.services[i]
   if(train.line!==other.line||train.departure!==other.departure)throw Error('Mismatched timetable')
   const lost=train.boarded.filter(id=>!other.boarded.includes(id))
   const gained=other.boarded.filter(id=>!train.boarded.includes(id))
   if(lost.length||gained.length)services.push({line:train.line,time:train.departure,lost,gained})
  }
  return {changes,services,seconds,earlier,later,saved,failed}
 }
 // Arrival and departure clocks are observations in the published timetable.
 // Only the position between stations is interpolated along the track shape.
 function calls(line,departure){
  const index=feed.sched[line].findIndex(train=>train[0]===departure)
  if(index<0)throw RangeError('Unscheduled departure')
  const last=feed.sched[line][index][1]
  const offsets=feed.profiles[line][index]
  return feed.legs[line].map((stop,i,stops)=>{
   const endpoint=i===0?departure:i===stops.length-1?last:null
   return {name:feed.stops[stop][0],at:feed.progress[line][i],
    arrival:endpoint??(departure+offsets[2*i-2]),leave:endpoint??(departure+offsets[2*i-1])}
  })
 }
 function track(stops,time){
  if(time<stops[0].arrival||time>stops.at(-1).leave)return null
  for(const [i,stop] of stops.entries()){
   if(time<stop.arrival){
    const prev=stops[i-1]
    const fraction=(time-prev.leave)/(stop.arrival-prev.leave)
    return {progress:prev.at+fraction*(stop.at-prev.at),next:stop}
   }
   if(time<stop.leave||i===stops.length-1)return {progress:stop.at,station:stop}
  }
 }
 return {simulate,compare,compareDay,position,count,workers,pinned,noon,fmt,spillover,calls,track}
})()
if(typeof module!=='undefined')module.exports=Corridor
