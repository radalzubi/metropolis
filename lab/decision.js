// The cards on the bridge and the brief must score the same physical dispatch.
// Only changing events or demand creates a new pair. Scrubbing and valuation are pure.
const Decision=(()=>{
 const engine=typeof module==='undefined'?City:require('./model')
 const bridge='Close the Brooklyn Bridge at 8am for six hours'
 const train='Shut the L train at 8am until noon'
 const both=bridge+' and shut the L train until noon.'
 const cases=[['',train],[bridge,both]]
 function decode(text){
  const {events,skipped}=engine.parse(text)
  if(skipped.length||events.some(e=>e.start!==8||
      !(e.kind==='Bridge'&&e.end===14||e.kind==='L'&&e.end===12)))return null
  const kinds=new Set(events.map(e=>e.kind))
  if(kinds.size!==events.length)return null
  return {bridge:kinds.has('Bridge'),train:kinds.has('L')}
 }
 const text=(bridge,train)=>cases[+bridge][+train]
 function contrast(dispatch,penalty){
  const shock=dispatch[1].total,bus=dispatch[2].total
  const hours=engine.value(bus,penalty)-engine.value(shock,penalty)
  return {hours,waiting:bus.wait-shock.wait,freight:bus.truckWait-shock.truckWait,
   missed:bus.missed-shock.missed,cost:bus.cost-shock.cost}
 }
 // Reconstruct the proportional admission rule from its pre-allocation snapshot.
 // Once a leg is closed this path was excluded from the request pool.
 function examine(step){
  const fraction=leg=>leg.free<=1e-8?0:leg.requested?leg.free/leg.requested:Infinity
  const tight=step.legs.reduce((a,b)=>fraction(a)<=fraction(b)?a:b)
  const ratio=Math.min(1,fraction(tight))
  return {...step,tight,ratio,served:step.attempt*ratio}
 }
 function pathway(dispatch,hour){
  return [dispatch[1],dispatch[2]].map(run=>{
   const steps=run.frames[hour].corridor.map(examine)
   const served=steps.reduce((s,x)=>s+x.served,0)
   return {steps,served,remaining:steps[0].attempt-served}
  })
 }
 // Keep just one matched pair. The alternate needs shock and bus lanes only
 // until selected. Shared baseline frames are read-only after dispatch.
 function pairedDispatch(){
  let pair
  return (scenario,scale)=>{
   const mode=decode(scenario)
   if(!mode){
    pair=null
    return {selected:engine.compare(engine.parse(scenario).events,scale),alternate:null}
   }
   if(!pair||pair.scale!==scale||pair.bridge!==mode.bridge){
    const baseline=engine.run([],0,scale)
    pair={scale,bridge:mode.bridge,cases:[[baseline],[baseline]]}
   }
   function fill(train,length){
    const dispatch=pair.cases[+train]
    if(dispatch.length<length){
     const events=engine.parse(text(mode.bridge,train)).events
     while(dispatch.length<length){
      dispatch.push(engine.run(events,dispatch.length,scale,false,dispatch[0]))
     }
    }
    return dispatch
   }
   return {selected:fill(mode.train,engine.plans.length),alternate:fill(!mode.train,3)}
  }
 }
 return {decode,text,contrast,pathway,bridge,both,pairedDispatch}
})()
if(typeof module!=='undefined')module.exports=Decision
