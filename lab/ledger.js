// All times are seconds. Queue intervals end at boarding, diversion or expiry.
// A live position is after events. The departure census is just before boarding.
const Ledger=(()=>{
 function queues(run,line){
  return run.riders.flatMap(r=>r.log.flatMap((leg,i)=>{
   if(leg.kind!=='queue'||leg.line!==line)return []
   const end=r.log[i+1]?.kind
   return [{id:r.id,from:leg.from,to:leg.to,reason:end==='ride'?'board':end?'divert':'expire'}]
  })).sort((a,b)=>a.from-b.from||a.id-b.id)
 }
 function rank(entries,id,time,before=false){
  let n=0
  for(const e of entries){
   if(e.from>time)break
   // Same-second redirects happen before boarding. Only unsuccessful
   // deadline ties expire, after the last place has been assigned.
   if(e.to>time||before&&e.to===time&&e.reason!=='divert'){
    n++
    if(e.id===id)return n
   }
  }
  return null
 }
 function departures(run,line,start){
  const entries=queues(run,line)
  const rows=[]
  let previous=start
  for(const t of run.services){
   if(t.line!==line||t.closed||t.departure<start)continue
   const time=t.departure
   const exits=entries.filter(e=>e.reason==='expire'&&e.to>previous&&e.to<=time)
   const tie=exits.filter(e=>e.to===time).length
   const rider=run.pin
   rows.push({previous,time,ready:t.waiting,places:t.slots,boarded:t.boarded.length,
    left:t.left,exits:exits.length,tie,rank:rank(entries,rider.id,time,true),
    boards:t.boarded.includes(rider.id)})
   previous=time
  }
  return rows
 }
 return {queues,rank,departures}
})()
if(typeof module!=='undefined')module.exports=Ledger
