// Topology from NYC Planning shared boundaries plus explicit schematic crossings.
const Network=(()=>{
const adjacent=typeof module==='undefined'?neighbors:require('./neighbors')
const points=typeof module==='undefined'?districts:require('./districts')
const commuteTable=typeof module==='undefined'?commute:require('./jobs')
const crossings={
 Bridge:[302,101,'car',6],L:[301,106,'rail',6],
 ManhattanBridge:[302,103,'both',9],Williamsburg:[301,103,'both',10],
 Queensboro:[402,108,'road',11],QueensRail:[401,106,'rail',10],
 Harlem:[204,112,'both',9],Lexington:[201,111,'both',6],
 Verrazzano:[501,310,'road',14],Ferry:[501,101,'rail',25],
 Pulaski:[301,402,'both',9],Ridgewood:[304,405,'both',8],
 CrossBay:[414,410,'both',16],Flushing:[407,403,'both',12],Astoria:[401,402,'both',7]
}
function build(){
 const edges=[],paths={},nodes=new Map(points.map(([id,x,y])=>[id,{id,x,y,out:[]}]))
 const add=(a,b,mode,mins,name,carOnly=false)=>{
  const edge={a,b,mode,mins,name,carOnly,num:edges.length,peak:0}
  edges.push(edge)
  nodes.get(a).out.push(edge)
  nodes.get(b).out.push(edge)
 }
 for(const mode of ['road','rail']){
  for(const [a,b] of adjacent){
   const m=nodes.get(a),n=nodes.get(b)
   add(a,b,mode,Math.round(3+Math.hypot(m.x-n.x,m.y-n.y)/(mode==='road'?7:9)))
  }
  for(const [name,[a,b,kind,time]] of Object.entries(crossings))
   if(kind==='both'||kind===mode||kind==='car'&&mode==='road')add(a,b,mode,time,name,kind==='car')
 }
 for(const id of nodes.keys()){
  paths[id]={}
  for(const destination of Object.keys(commuteTable[id][1])){
   const dest=Number(destination)
   const route=paths[id][dest]={}
   for(const kind of ['car','truck','rail']){
    const mode=kind==='rail'?'rail':'road'
    if(id===dest){
     // A same-hub journey still consumes a local service slot.
     if(kind!=='truck')add(id,id,mode,10)
     route[kind]=[{ids:[id],edges:[edges.at(-1)],time:10,mode}]
     continue
    }
    const eligible=e=>e.mode===mode&&!(kind==='truck'&&e.carOnly)
    const first=shortest(nodes,id,dest,eligible)
    if(!first)throw Error('Disconnected '+id+' '+kind+' to '+dest)
    const crossing=first.edges.find(e=>e.name&&Math.floor(e.a/100)!==Math.floor(e.b/100))
    const alt=[]
    for(const banned of new Set([crossing,first.edges[0],first.edges.at(-1)])){
     if(!banned)continue
     const other=shortest(nodes,id,dest,e=>e!==banned&&eligible(e))
     if(other&&!alt.some(p=>p.ids.join()===other.ids.join()))alt.push(other)
    }
    route[kind]=[first,...alt.sort((a,b)=>a.time-b.time).slice(0,2)]
   }
  }
 }
 return {edges,paths}
}
function shortest(nodes,start,end,eligible){
 const best=new Map([[start,0]]),todo=new Set([start]),parent=new Map()
 while(todo.size){
  let u
  for(const id of todo)if(u===undefined||best.get(id)<best.get(u))u=id
  todo.delete(u)
  if(u===end){
   const ids=[u],edges=[]
   while(u!==start){
    const [prev,e]=parent.get(u)
    ids.unshift(prev);edges.unshift(e);u=prev
   }
   return {ids,edges,time:best.get(end),mode:edges[0]?.mode}
  }
  for(const e of nodes.get(u).out){
   if(!eligible(e))continue
   const v=e.a===u?e.b:e.a,t=best.get(u)+e.mins
   if(t<(best.get(v)??Infinity)){best.set(v,t);parent.set(v,[u,e]);todo.add(v)}
  }
 }
}
// A path is admitted only if every edge has space. Each pass shares bottlenecks
// proportionally. Rejected demand tries the next route before it joins the queue.
function allocate(batch,space,admit){
 const requested=new Float64Array(space.length)
 for(let i=0;i<6;i++){
  requested.fill(0)
  let any=false
  for(const f of batch){
   const path=f.paths[i]
   if(!path||f.n<=1e-8)continue
   // A blocked route must not dilute another cohort's share of an open edge.
   // Still advance the round when every route here is blocked. Its demand
   // can take the next alternative. Blocked edges retain a zero share below.
   any=true
   if(path.edges.some(e=>space[e.num]<=1e-8))continue
   for(const e of path.edges)requested[e.num]+=f.n
  }
  if(!any)break
  // Snapshot shared requests BEFORE mutating residuals. The trace is observational.
  // A rejected path can have zero requests because a different edge is closed.
  for(const f of batch){
   const path=f.trace&&f.paths[i]
   if(!path||f.n<=1e-8)continue
   const legs=path.edges.map(e=>({
    name:e.name||[e.a,e.b].join('–'),free:space[e.num],requested:requested[e.num]
   }))
   f.trace.push({mode:path.mode,ids:path.ids,attempt:f.n,legs})
  }
  for(let j=0;j<space.length;j++)if(requested[j])requested[j]=Math.max(0,Math.min(1,space[j]/requested[j]))
  for(const f of batch){
   const path=f.paths[i]
   if(!path||f.n<=1e-8)continue
   let share=1
   for(const e of path.edges)share=Math.min(share,requested[e.num])
   const n=f.n*share
   if(!n)continue
   for(const e of path.edges)space[e.num]-=n
   f.n-=n
   admit(f,path,n,i)
  }
 }
}
return {crossings,build,shortest,allocate}
})()
if(typeof module!=='undefined')module.exports=Network
