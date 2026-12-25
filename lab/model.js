// Deterministic hourly corridor assignment. Counts are expected flows, not individuals.
const City = (() => {
const geo = typeof module==='undefined'?districts:require('./districts')
const names=['Citywide','Manhattan','Bronx','Brooklyn','Queens','Staten Island']
const jobs=[0,2543175,360872,935266,756774,139599]
const routes={
  Bridge:[302,101],L:[301,106],ManhattanBridge:[302,103],EastRiver:[301,103],
  Queensboro:[402,108],QueensRail:[401,106],Harlem:[204,112],Lexington:[201,111],
  Verrazzano:[501,310],Ferry:[501,101],WestSide:[107,104],Broadway:[109,105]
}
const alternatives=[null,['WestSide','Broadway'],['Harlem','Lexington'],['Bridge','L','ManhattanBridge','EastRiver','Queensboro','QueensRail'],['Queensboro','QueensRail','ManhattanBridge','EastRiver'],['Verrazzano','Ferry']]
const road=new Set(['Bridge','ManhattanBridge','Queensboro','Harlem','Verrazzano','WestSide'])
const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve']
function parse(input){
 const events=[], skipped=[]
 let last=8
 for(const raw of input.replace(/(\d),(?=\d{3})/g,'$1').split(/\band\b|\bthen\b|[,;.\n]/i)){
  if(!raw.trim()) continue
  const s=raw.toLowerCase().replace(/\b[a-z]+\b/g,w=>words.includes(w)?words.indexOf(w):w)
  const kind=Object.entries({Bridge:/brooklyn bridge/,L:/\bl (train|line|subway)\b/,power:/blackout|power|outage/,storm:/storm|blizzard|snow|hurricane|flood|severe weather|heat wave/,homes:/homes?|housing|apartments?|units?/,jobs:/jobs?/,crowd:/crowd|concert|parade|festival|fans|people/,transit:/subway|transit/}).find(([,r])=>r.test(s))?.[0]
  const b=Math.max(0,names.findIndex(n=>s.includes(n.toLowerCase())))
  const id=Number(s.match(/(?:cd|district)\s*(\d+)/)?.[1]||0)
  const clock=w=>{let m=s.match(new RegExp('(?:'+w+')\\s+(noon|midnight|[0-9]+)\\s*(am|pm)?'))
   if(!m)return null
   if(m[1]==='noon')return 12
   if(m[1]==='midnight')return 0
   return m[2]?(+m[1]>12||!+m[1]?NaN:+m[1]%12+12*(m[2]==='pm')):+m[1]}
  const start=clock('at|from')??last, until=clock('until|to|till')
  const duration=Number(s.match(/(\d+)\s*(?:hours?|hrs?)\b/)?.[1]??(['jobs','homes'].includes(kind)?72:6))
  const end=until===null?start+duration:until+(until<=start?24:0)
  const amount=Number(s.match(/(?:^|\s)(\d+)\s*(?:new |more )?(?:jobs?|homes?|housing|apartments?|units?|people|fans|attendees|spectators|crowd)/)?.[1]??10000)
  if(!kind||!(start>=0&&start<24&&end>start&&end<=96&&amount<=5000000)||until>=24||/[:%]|minutes?|days?|reopen|restore|\bopen\b|\bno\b|tomorrow/.test(s)||/\b[a-z0-9] train\b/.test(s)&&kind!=='L'||id&&!geo.some(d=>d[0]===id)){skipped.push(raw.trim());continue}
  events.push({kind,b:kind==='Bridge'||kind==='L'?3:b,id,start,end:Math.min(72,end),amount:amount*(/\b(remove|lose|cut|demolish)\b/.test(s)?-1:1)})
  last=start
 }
 return {events,skipped}
}
const zones=geo.map(([id,x,y])=>{
 const b=Math.floor(id/100), count=geo.filter(d=>Math.floor(d[0]/100)===b).length
 const j=jobs[b]/count
 const list=alternatives[b].slice()
 if(b===3&&x<350) [list[1],list[3]]=[list[3],list[1]]
 if(b===3&&x>=350) [list[0],list[2]]=[list[2],list[0]]
 return {id,b,j,list}
})
const profile=[1,1,1,1,2,4,9,17,22,14,6,3,2,2,2,2,2,2,2,1,1,1,1,1]
const fraction=t=>profile[t%24]/profile.reduce((a,b)=>a+b)
const base=z=>3700000*(.55/59+.45*z.j/jobs.reduce((a,b)=>a+b))
const nominal=Object.fromEntries(Object.keys(routes).map(k=>[k,0]))
for(const z of zones) for(const [i,p] of [.35,.60,.05].entries()) nominal[z.list[i===1?1:0]]+=base(z)*fraction(8)*p
const plans=['Baseline','Shock','Bus lanes','Backup power','Freight first']
function run(events,plan=1,demand=1,isolate=false){
 if(!plan)events=[]
 const frames=[],total={missed:0,hours:0,freight:0,offline:0,shift:0,reroute:0,cost:0,work:0}
 const residual=zones.map(()=>0)
 for(let t=0;t<72;t++){
  const active=events.filter(e=>e.start<=t&&t<e.end)
  const rows=zones.map((z,i)=>{
   let homes=0,added=0,crowd=0,storm=0,power=0,transit=0
   for(const e of active){
    const matches=q=>e.id?q.id===e.id:!e.b||q.b===e.b
    if(!matches(z))continue
    const value=e.amount/zones.filter(matches).length
    switch(e.kind){
     case 'homes':homes+=value;break
     case 'jobs':added+=value;break
     case 'crowd':crowd+=Math.max(0,value)/(e.end-e.start);break
     case 'power':power=.8;break
     case 'storm':storm=.45;power=Math.max(power,.22);break
     case 'transit':transit=1
    }
   }
   residual[i]=Math.max(power,residual[i]-(plan===3?.4:.15),0)
   const off=residual[i]*(plan===3?.35:1)
   const jobsHere=Math.max(0,z.j+added)
   const trips=Math.max(0,base(z)+homes*1.2+Math.max(-z.j,added)*.8)*fraction(t)*demand+crowd
   return {id:z.id,trips,loads:jobsHere*fraction(t)*.038,jobs:jobsHere,off,offline:jobsHere*off,storm,transit,served:0,delivered:0,missed:0,freight:0,shift:0,reroute:0,hours:0,work:0}
  })
  const responding=active.length||rows.some(r=>r.off)
  const bus=plan===2&&responding
  if(responding)total.cost+=[0,0,42000,65000,8000][plan]
  const links={}
  for(const [k,ends] of Object.entries(routes)){
   const endpoints=rows.filter(r=>ends.includes(r.id))
   const hit=active.some(e=>e.kind===k)
   const factor=Math.min(...endpoints.map(r=>(1-r.storm)*(road.has(k)?1-.25*r.off:(1-r.transit)*(1-r.off))))
   const cap=isolate||hit?0:Math.round(nominal[k]*1.08*factor*(bus?(road.has(k)?.85:1.32):1))
   links[k]={cap,used:0}
  }
  // First allocate primary paths proportionally, then pool rejected flows by next choice.
  let pending=[]
  zones.forEach((z,i)=>{
   const r=rows[i]
   for(const [type,n] of [['car',r.trips*.4],['rail',r.trips*.6],['truck',r.loads]]){
    const paths=z.list.filter(k=>type!=='truck'||road.has(k)).sort((a,b)=>Number(road.has(b)===(type!=='rail'))-Number(road.has(a)===(type!=='rail')))
    pending.push({r,type,n,paths})
   }
  })
  for(let step=0;step<6&&pending.length;step++){
   const groups={}
   for(const f of pending){
    const k=f.paths[step]
    if(k)(groups[k]??=[]).push(f)
    else f.r[f.type==='truck'?'freight':'missed']+=f.n
   }
   pending=[]
   for(const [k,group] of Object.entries(groups)){
    const link=links[k]
    for(const batch of plan===4&&responding?[group.filter(f=>f.type==='truck'),group.filter(f=>f.type!=='truck')]:[group]){
     const need=batch.reduce((s,f)=>s+f.n,0)
     const share=need?Math.max(0,Math.min(1,(link.cap-link.used)/need)):0
     for(const f of batch){
      const {r,type}=f,truck=type==='truck'
      const n=f.n*share
      link.used+=n
      r[truck?'delivered':'served']+=n
      if(!truck){
       const changed=road.has(k)!==(type==='car')
       if(changed)r.shift+=n
       if(step)r.reroute+=n
       r.hours+=n*(step*12+changed*9+r.storm*30)/60
      }
      f.n-=n
      if(f.n>0)pending.push(f)
     }
    }
   }
  }
  for(const f of pending)f.r[f.type==='truck'?'freight':'missed']+=f.n
  for(const r of rows){
   r.hours+=r.missed
   r.work=r.missed*(1-r.off)+r.off*r.trips
   for(const k in total)if(k!=='cost')total[k]+=r[k]
  }
  frames.push({rows,links})
 }
 return {frames,total}
}
return {run,parse,zones,names,plans,routes}
})()
if(typeof module!=='undefined')module.exports=City
