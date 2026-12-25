// A second implementation of proportional admission on randomized tiny networks.
// Compare every allocation and final residual. No calls into the main dispatch oracle.
const assert=require('node:assert/strict')
const City=require('./model')
const Decision=require('./decision')
const Network=require('./network')
let seed=365715
function integer(n){
 seed=(1664525*seed+1013904223)>>>0
 return Math.floor(seed/4294967296*n)
}
function near(a,b){assert(Math.abs(a-b)<1e-6, a+' != '+b)}
for(let trial=0;trial<400;trial++){
 const caps=Array.from({length:6},()=>integer(20))
 const batch=Array.from({length:1+integer(12)},(_,i)=>({
  n:integer(18),i,paths:Array.from({length:1+integer(5)},()=>({
   edges:[...new Set([integer(6),integer(6)])].map(num=>({num}))
  }))
 }))
 const expected=batch.map(f=>f.n),available=caps.slice()
 for(let step=0;step<5;step++){
  const routes=batch.map(f=>(f.paths[step]?.edges||[]).map(e=>e.num))
  const live=routes.map((r,i)=>r.length&&expected[i]>1e-8&&r.every(k=>available[k]>1e-8))
  const shares=available.map((cap,k)=>{
   const sum=expected.reduce((a,v,i)=>a+(live[i]&&routes[i].includes(k)?v:0),0)
   return sum?Math.min(1,cap/sum):0
  })
  routes.forEach((route,i)=>{
   if(!live[i])return
   const count=expected[i]*Math.min(...route.map(k=>shares[k]))
   for(const k of route)available[k]-=count
   expected[i]-=count
  })
 }
 Network.allocate(batch,caps,()=>{})
 batch.forEach((f,i)=>near(f.n,expected[i]))
 caps.forEach((cap,i)=>near(cap,available[i]))
}
for(const train of [false,true])for(const bridge of [false,true]){
 const text=Decision.text(bridge,train)
 assert.deepEqual(Decision.decode(text),{bridge,train})
}
assert.equal(Decision.decode('Shut the L train at noon'),null)
assert.equal(Decision.decode('Close JFK'),null)
for(const demand of [.75,.95,1,1.3]){
 const pair=[Decision.bridge,Decision.both].map(s=>City.compare(City.parse(s).events,demand))
 assert.deepEqual(pair[0][0],pair[1][0])
 for(const dispatch of pair){
  for(const t of [7,8,9,12,14,71]){
   for(const path of Decision.pathway(dispatch,t)){
    assert(path.remaining>=-1e-6)
    for(const [i,step] of path.steps.entries()){
     const next=path.steps[i+1]
     if(next)near(step.attempt-step.served,next.attempt)
    }
   }
  }
  for(const plan of [1,2]){
   assert.deepEqual(dispatch[plan].frames[18],dispatch[0].frames[18])
  }
 }
 if(demand===1){
  const [only,both]=pair.map(d=>Decision.contrast(d,1))
  assert.equal(Math.round(only.hours),1166)
  assert.equal(Math.round(both.hours),-13030)
  const [a,b]=Decision.pathway(pair[1],8)
  assert.equal(a.steps[0].tight.name,'L')
  assert.equal(a.steps[0].served,0)
  assert.equal(a.steps[1].tight.name,'103–105')
  assert.deepEqual([a,b].map(p=>Math.round(p.steps[1].served)),[648,2570])
 }
}
console.log('400 independent network comparisons and matched scenario checks passed')

// A warm toggle must reproduce every plan, district, edge and clock tick of
// a fresh dispatch, including changes to scale or a return from custom input.
{
 const resolve=Decision.pairedDispatch()
 let last
 for(const [scenario,scale] of [[Decision.bridge,1],[Decision.both,1],[Decision.bridge,1],
    [Decision.both,.95],['',.95],['Add 50000 jobs in Midtown',1],[Decision.both,1]]){
  const {selected,alternate}=resolve(scenario,scale)
  assert.deepEqual(selected,City.compare(City.parse(scenario).events,scale))
  if(last?.scale===scale&&last.alternate&&Decision.decode(scenario)?.bridge===Decision.decode(last.scenario).bridge){
   assert.equal(last.alternate,selected)
   assert.equal(last.selected,alternate)
  }
  if(alternate)assert.equal(selected[0],alternate[0])
  last={scenario,scale,selected,alternate}
 }
}
