// Deterministic hourly corridor assignment. Counts are expected flows, not individuals.
const City = (() => {
const geo = typeof module==='undefined'?districts:require('./districts')
const names=['Citywide','Manhattan','Bronx','Brooklyn','Queens','Staten Island']
// Local bus averages by borough, NYC Comptroller, The Other Transit Crisis.
const busMph=[null,5.5,6.5,6.3,8.1,11.4]
function feeder(id,miles){
 const speed=busMph[Math.floor(id/100)]
 if(!speed||!Number.isFinite(miles)||miles<0)throw RangeError('Invalid feeder')
 return {speed,minutes:60*miles/speed}
}
const jobs=[0,2543175,360872,935266,756774,139599]
const net=typeof module==='undefined'?Network:require('./network')
const routes=net.crossings
const {edges,paths}=net.build()
const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve']
function parse(input){
 const events=[], skipped=[]
 let last=8
 for(const raw of input.replace(/(\d),(?=\d{3})/g,'$1').split(/\band\b|\bthen\b|[,;.\n]/i)){
  if(!raw.trim()) continue
  const s=raw.toLowerCase().replace(/\b(\d+)k\b/g,(_,n)=>String(n*1000)).replace(/\b[a-z]+\b/g,w=>words.includes(w)?words.indexOf(w):w)
  const kind=Object.entries({Bridge:/brooklyn bridge/,L:/\bl (train|line|subway)\b/,power:/blackout|power|outage/,storm:/storm|blizzard|snow|hurricane|flood|severe weather|heat wave/,homes:/homes?|housing|apartments?|units?/,jobs:/jobs?/,crowd:/crowd|concert|parade|festival|fans|people/,transit:/subway|transit/}).find(([,r])=>r.test(s))?.[0]
  const b=Math.max(0,names.findIndex(n=>s.includes(n.toLowerCase())))
  const areas={midtown:105,dumbo:302,williamsburg:301,harlem:110,astoria:401,flushing:407,jamaica:412}
  const alias=Object.keys(areas).find(key=>s.includes(key))
  const id=Number(s.match(/(?:cd|district)\s*(\d+)/)?.[1]||areas[alias]||0)
  const place=s.match(/\b(?:in|across|near|around)\s+(?:the )?(.+?)(?=\s+(?:at|for|until|from|starting)\b|$)/)?.[1]
  const known=place&&[...names.map(n=>n.toLowerCase()),...Object.keys(areas),'nyc','new york city','cd '+id,'district '+id,'community district '+id].includes(place.trim())
  if(place&&!known||id&&b&&Math.floor(id/100)!==b||!id&&!b&&['homes','jobs'].includes(kind)&&!/(citywide|nyc|new york city)/.test(s)){
   skipped.push(raw.trim()+' (specify borough, CD or citywide)');continue
  }
  const clock=w=>{let m=s.match(new RegExp('(?:'+w+')\\s+(noon|midnight|[0-9]+)\\s*(am|pm)?'))
   if(!m)return null
   if(m[1]==='noon')return 12
   if(m[1]==='midnight')return 0
   return m[2]?(+m[1]>12||!+m[1]?NaN:+m[1]%12+12*(m[2]==='pm')):+m[1]}
  const start=clock('at|from')??last, until=clock('until|to|till')
  const duration=Number(s.match(/(\d+)\s*(?:hours?|hrs?)\b/)?.[1]??(['jobs','homes'].includes(kind)?72:6))
  const end=until===null?start+duration:until+(until<=start?24:0)
  const amount=Number(s.match(/(?:^|\s)(\d+)\s*(?:new |more )?(?:jobs?|homes?|housing|apartments?|units?|people|fans|attendees|spectators|crowd)/)?.[1]??10000)
  if(/\b(?:at|from|until|till)\s+(?!\d|noon|midnight)/.test(s)||/\bfor\s+(?!\d+\s*(?:hours?|hrs?)\b)/.test(s)||/\b(?:million|thousand|billion)\b/.test(s)||!kind||!(start>=0&&start<24&&end>start&&end<=96&&amount<=5000000)||until>=24||/[:%]|minutes?|days?|reopen|restore|\bopen\b|\bno\b|tomorrow/.test(s)||/\b[a-z0-9] train\b/.test(s)&&kind!=='L'||id&&!geo.some(d=>d[0]===id)){skipped.push(raw.trim());continue}
  events.push({kind,b:kind==='Bridge'||kind==='L'?3:b,id,start,end:Math.min(72,end),amount:amount*(/\b(remove|lose|cut|demolish)\b/.test(s)?-1:1)})
  last=start
 }
 return {events,skipped}
}
const od=typeof module==='undefined'?commute:require('./jobs')
const dot=(typeof module==='undefined'?evidence:require('./evidence')).bridge
const workplaces=[0,0,0,0,0,0]
const hubs={},inbound={}
for(const [id,[n,flows]] of Object.entries(od)){
 const b=Math.floor(id/100)
 workplaces[b]+=n
 if(!hubs[b]||n>od[hubs[b]][0])hubs[b]=+id
 for(const [hub,count] of Object.entries(flows))inbound[hub]=(inbound[hub]||0)+count
}
const zones=geo.map(([id])=>{
 const b=Math.floor(id/100)
 const [w,dests]=od[id]
 const j=jobs[b]*w/workplaces[b]
 const base=Object.values(dests).reduce((a,b)=>a+b,0)
 const groups=Object.entries(dests).map(([hub,n])=>{
  const {car,rail,truck}=paths[id][hub]
  const bridge=car[0].edges.some(e=>e.name==='Bridge')
  return {dest:+hub,weight:n/base,inboundWeight:n/inbound[hub],bridge,car:car.concat(rail),rail:rail.concat(car),truck}
 })
 // Match public/aggregate.py. A hub is a workplace catchment proxy.
 const jobHub=[101,102,103].includes(id)?101:hubs[b]
 return {id,b,j,groups,base,jobHub}
})
// Net workplace changes locally. Journeys follow the inbound catchment column,
// never the distribution of destinations for residents of the workplace CD.
function jobChanges(active){
 const events=active.filter(e=>e.kind==='jobs')
 if(!events.length)return null
 const local=new Map(),toHub={}
 for(const event of events){
  const targets=zones.filter(z=>event.id?z.id===event.id:!event.b||z.b===event.b)
  const stock=targets.reduce((sum,z)=>sum+z.j,0)
  for(const z of targets){
   // Preserve the equal split for additions. Remove in proportion to local jobs.
   const share=event.amount<0?z.j/stock:1/targets.length
   local.set(z.id,(local.get(z.id)||0)+event.amount*share)
  }
 }
 for(const z of zones){
  if(!local.has(z.id))continue
  const change=Math.max(-z.j,local.get(z.id))
  local.set(z.id,change)
  // BLS covers more workers than this NYC-only LODES table. Even a complete
  // shutdown cannot remove trips belonging to other CDs in the same catchment.
  const journeys=Math.max(-od[z.id][0],change*.8)
  toHub[z.jobHub]=(toHub[z.jobHub]||0)+journeys
 }
 return {local,toHub}
}
const profile=[1,1,1,1,2,4,9,17,22,14,6,3,2,2,2,2,2,2,2,1,1,1,1,1]
const daily=profile.reduce((a,b)=>a+b)
const fraction=t=>profile[t%24]/daily
const index=new Map(zones.map((z,i)=>[z.id,i]))
// Cars assigned to the bridge use a time-varying split fitted to the
// two-day count profile. Outside that catchment use a synthetic prior.
const occupancy=1.2
const pool=zones.reduce((s,z)=>s+z.base*z.groups.filter(g=>g.bridge).reduce((n,g)=>n+g.weight,0),0)
const roadShare=(g,t)=>g.bridge?Math.min(.4,occupancy*dot.hourly[t%24]/(pool*fraction(t))):.4
for(const z of zones)for(const g of z.groups){
 const car=roadShare(g,8)
 for(const [type,n] of [['car',z.base*car],['rail',z.base*(1-car)],['truck',z.j*.038]])
  for(const e of g[type][0].edges)e.peak+=n*g.weight*fraction(8)
}
const plans=['Baseline','Shock','Bus lanes','Backup power','Freight first']
function run(events,plan=1,demand=1,isolate=false,baseline=null){
 if(!plan)events=[]
 let waiting=[]
 const frames=[],total={wait:0,truckWait:0,missed:0,hours:0,freight:0,offline:0,shift:0,reroute:0,cost:0,work:0}
 const residual=zones.map(()=>0)
 for(let t=0;t<72;t++){
  const active=events.filter(e=>e.start<=t&&t<e.end)
  // Share only frames starting with identical empty queues and recovered power.
  // Baseline demand, mode share and link capacity repeat every 24 hours.
  // Reuse a completed frame only when neither boundary carries a queue.
  // A waiting cohort on day two must still dispatch on day three. In
  // particular the last hour expires new unmet trips instead of queuing.
  const normal=baseline?.frames[t]??(!plan&&t>=24?frames[t-24]:null)
  if(normal&&!active.length&&!waiting.length&&!residual.some(Boolean)&&
      !normal.rows.some(r=>r.wait||r.truckWait||r.carry||r.truckCarry)){
    frames.push(normal)
    for(const r of normal.rows)for(const k in total)if(k!=='cost')total[k]+=r[k]
    continue
  }
  const jobsActive=jobChanges(active)
  const rows=zones.map((z,i)=>{
   let homes=0,crowd=0,storm=0,power=0,transit=0
   for(const e of active){
    const matches=q=>e.id?q.id===e.id:!e.b||q.b===e.b
    if(e.kind==='jobs'||!matches(z))continue
    const value=e.amount/zones.filter(matches).length
    switch(e.kind){
     case 'homes':homes+=value;break
     case 'crowd':crowd+=Math.max(0,value)/(e.end-e.start);break
     case 'power':power=.8;break
     case 'storm':storm=.45;power=Math.max(power,.22);break
     case 'transit':transit=1
    }
   }
   residual[i]=Math.max(power,residual[i]-(plan===3?.4:.15),0)
   const off=residual[i]*(plan===3?.35:1)
   const jobsHere=z.j+(jobsActive?.local.get(z.id)??0)
   const residentTrips=Math.max(0,z.base+homes*1.2)*fraction(t)*demand
   const trips=residentTrips+crowd
   return {id:z.id,trips,residentTrips,jobTrips:0,loads:jobsHere*fraction(t)*.038,jobs:jobsHere,off,offline:jobsHere*off,storm,transit,served:0,delivered:0,missed:0,freight:0,shift:0,reroute:0,hours:0,work:0}
  })
  const responding=active.length||rows.some(r=>r.off)
  const bus=plan===2&&responding
  if(responding)total.cost+=[0,0,42000,65000,8000][plan]
  const links={},space=new Float64Array(edges.length)
  const edgeLoss=(r,road)=>(1-r.storm)*(road?1-.25*r.off:(1-r.transit)*(1-r.off))
  for(const e of edges){
   const road=e.mode==='road'
   const factor=Math.min(edgeLoss(rows[index.get(e.a)],road),edgeLoss(rows[index.get(e.b)],road))
   const closed=e.name&&active.some(a=>a.kind===e.name)
   const cap=isolate||closed?0:Math.round((e.name==='Bridge'?dot.cap*occupancy:e.peak*1.06+1200)*factor*(bus?(road?.85:1.32):1))
   space[e.num]=cap
   if(e.name){
    const l=links[e.name]??={cap:0,used:0}
    l.cap+=cap
   }
  }
  const incoming=[],corridor=[]
  zones.forEach((z,i)=>{
   const r=rows[i]
   Object.assign(r,{carry:0,truckCarry:0,wait:0,truckWait:0,pin:null})
   const initial=r.trips
   for(const g of z.groups){
    if(!g.weight)continue
    const cars=roadShare(g,t)
    // Concurrent housing losses may already have removed a worker. Do not
    // consume crowd arrivals or reassign any shortfall to a different hub.
    const delta=jobsActive?Math.max(-g.weight*r.residentTrips,
     (jobsActive.toHub[g.dest]||0)*g.inboundWeight*fraction(t)*demand):0
    const trips=g.weight*initial+delta
    r.jobTrips+=delta
    incoming.push({i,type:'car',n:trips*cars,paths:g.car,born:t},
      {i,type:'rail',n:trips*(1-cars),paths:g.rail,born:t,
       trace:z.id===301&&g.dest===105?corridor:null},
      {i,type:'truck',n:r.loads*g.weight,paths:g.truck,born:t})
   }
   r.trips=Math.max(0,initial+r.jobTrips)
  })
  for(const f of waiting)rows[f.i][f.type==='truck'?'truckCarry':'carry']+=f.n
  // Keep the diagnostic cohort tied to its departure hour, excluding retries.
  for(const f of waiting)f.trace=null
  function admit(f,path,n,step){
   const r=rows[f.i],truck=f.type==='truck'
   r[truck?'delivered':'served']+=n
   if(truck)return
   const changed=(path.mode==='road')!==(f.type==='car')
   const duration=path.time+changed*9+r.storm*30
   if(changed)r.shift+=n
   if(step)r.reroute+=n
   r.hours+=n*Math.max(0,duration-f.paths[0].time)/60
   if(f.type==='car'&&f.born===t&&path.ids.at(-1)===(r.id===105?101:r.id===302?101:105)&&(!r.pin||n>r.pin.n))
    r.pin={ids:path.ids,mode:path.mode,mins:duration,n}
  }
  for(const group of [waiting,incoming]){
   if(plan===4&&responding){
    net.allocate(group.filter(f=>f.type==='truck'),space,admit)
    net.allocate(group.filter(f=>f.type!=='truck'),space,admit)
   }else net.allocate(group,space,admit)
  }
  waiting=waiting.concat(incoming).filter(f=>{
   if(f.n<=1e-8)return false
   const queue=f.born===t&&t<71
   rows[f.i][f.type==='truck'?(queue?'truckWait':'freight'):(queue?'wait':'missed')]+=f.n
   return queue
  })
  let minSpace=Infinity
  for(const e of edges){
   minSpace=Math.min(minSpace,space[e.num])
   if(e.name)links[e.name].used=links[e.name].cap
  }
  for(const e of edges)if(e.name)links[e.name].used-=space[e.num]
  for(const r of rows){
   r.hours+=r.missed+r.wait
   r.work=r.missed*(1-r.off)+r.off*r.trips
   for(const k in total)if(k!=='cost')total[k]+=r[k]
  }
  frames.push({rows,links,minSpace,corridor})
 }
 return {frames,total}
}
function compare(events,demand){
 const normal=run([],0,demand)
 return plans.map((_,i)=>i?run(events,i,demand,false,normal):normal)
}
function flip(events,selected,delta,penalty=1){
 const grid=Array.from({length:12},(_,i)=>75+i*5).filter(d=>d!==selected)
 for(const d of grid.sort((a,b)=>Math.abs(a-selected)-Math.abs(b-selected))){
  const change=value(run(events,2,d/100).total,penalty)-value(run(events,1,d/100).total,penalty)
  if((delta<0)!==(change<0))return {d,change}
 }
 return null
}
function value(total,penalty){
 if(!Number.isFinite(penalty)||penalty<0||penalty>24)throw RangeError('Invalid missed-trip hours')
 return total.hours+(penalty-1)*total.missed
}
return {compare,run,parse,zones,jobChanges,names,plans,routes,flip,feeder,value,occupancy,paths}
})()
if(typeof module!=='undefined')module.exports=City
