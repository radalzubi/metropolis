// Read the same dispatch as the map. Water and lamps are illustrative.
function crossing(t,p){
 const scene=document.querySelector('[data-sky]')
 const base=runs[0].frames[t].links.Bridge.used
 const frame=runs[p].frames[t],link=frame.links.Bridge
 const parsed=City.parse(scenario).events
 const events=parsed.filter(e=>e.kind==='Bridge')
 const closed=p!==0&&events.some(e=>t>=e.start&&t<e.end)
 const next=events.filter(e=>e.end>t&&e.end<72).sort((a,b)=>a.end-b.end)[0]
 const displaced=runs[0].frames.reduce((sum,f,i)=>sum+
   (p&&events.some(e=>i>=e.start&&i<e.end)?f.links.Bridge.used:0),0)
 const one='Close the Brooklyn Bridge at 8am for six hours'
 const single=scenario===one&&p!==0
 $('oneBridge').textContent=single?'Reopen bridge →':p&&events.length?'Close bridge only →':'Close the bridge →'
 $('oneBridge').onclick=()=>{
  if(timer)$('play').click()
  $('scenario').value=single?'':one
  $('plan').value=1
  $('district').value=302
  simulate()
 }
 $('riverTime').value=t
 $('riverTime').setAttribute('aria-valuetext',stamp(t))
 $('gate').textContent=stamp(t)+' / '+(closed?'CLOSED':'OPEN')
 $('riverFlow').textContent=fmt(link.used)+' crossings this hour · '+fmt(base)+' baseline'
 $('recovery').hidden=!events.length||!p
 $('recovery').textContent=next?'Jump to reopening':'Replay closure'
 $('recovery').onclick=()=>{ $('hour').value=next?next.end:events[0].start;draw() }
 const a=runs[1].total,b=runs[2].total
 const penalty=+$('penalty').value
 const delta=City.value(b,penalty)-City.value(a,penalty)
 const trucks=b.truckWait-a.truckWait
 const pin=frame.rows.find(r=>r.id===+$('district').value).pin
 const ref=runs[0].frames[t].rows.find(r=>r.id===+$('district').value).pin
 $('riverImpact').textContent=(p===1&&scenario===cases[0]?'Bridge + L':City.plans[p])+' · '+(events.length&&p?fmt(displaced)+' baseline crossings displaced during closure':'72 h · '+fmt(runs[p].total.reroute)+' trips rerouted')
 $('riverPin').textContent='CD '+$('district').value+' · '+(pin?pin.mins.toFixed(0)+' min '+pin.mode:'No car group admitted')+(ref?' vs '+ref.mins.toFixed(0)+' min baseline':'')+
 '. Over 72 h, bus lanes '+(delta<0?'save ':'add ')+fmt(Math.abs(delta))+' burden hours and '+(trucks<0?'avoid ':'add ')+fmt(Math.abs(trucks))+' truck waits vs shock alone.'
 $('riverPlan').textContent=p===2?'Undo bus lanes':'Try bus lanes'
 $('riverPlan').onclick=()=>{$('plan').value=p===2?1:2;draw()}
 $('riverMap').onclick=()=>{ $('scenario').focus({preventScroll:true});document.querySelector('main').scrollIntoView() }
 $('riverTime').oninput=()=>{$('hour').value=$('riverTime').value;draw()}
 scene.dataset.closed=String(closed)
 scene.dataset.flow=String(link.cap?Math.min(1,link.used/link.cap):0)
 const h=t%24
 const light=scene.dataset.hour!=null&&+scene.dataset.hour!==t?
  h<5||h>=21?'night':h<8?'dawn':h>=18?'blue':'day':scene.querySelector('[data-light]').value
 scene.dataset.hour=t
 scene.setSky?.(light,closed)
}
function scoreDispatch(){
 const series=runs[0].frames.slice(0,24).map(f=>f.links.Bridge.used/City.occupancy)
 const mae=series.reduce((n,v,i)=>n+Math.abs(v-evidence.bridge.holdout[i]),0)/24
 $('dispatched').textContent='At '+$('scale').value+'% demand, the modeled baseline sends '+fmt(series.reduce((a,b)=>a+b))+' vehicle equivalents over the bridge on day one. Its hourly mean absolute error is '+fmt(mae)+'. The count profile above includes both directions all day. The model sends workers to jobs once and omits return and nonwork travel.'
}
