// Read the same dispatch as the map. Water and lamps are illustrative.
function crossing(t,p){
 const scene=document.querySelector('[data-sky]')
 if(typeof replayURL==="function"&&$("followTrip"))$("followTrip").href="trip.html#city="+encodeURIComponent(replayURL().split("#")[1])
 const base=runs[0].frames[t].links.Bridge.used
 const frame=runs[p].frames[t],link=frame.links.Bridge
 const parsed=City.parse(scenario).events
 const events=parsed.filter(e=>e.kind==='Bridge')
 const closed=p!==0&&events.some(e=>t>=e.start&&t<e.end)
 const next=events.filter(e=>e.end>t&&e.end<72).sort((a,b)=>a.end-b.end)[0]
 const displaced=runs[0].frames.reduce((sum,f,i)=>sum+
   (p&&events.some(e=>i>=e.start&&i<e.end)?f.links.Bridge.used:0),0)
 const mode=Decision.decode(scenario)
 // Replacing the example must be explicit when a custom input is pending.
 const switchCase=(bridge,train)=>{
  if(timer)$('play').click()
  $('scenario').value=Decision.text(bridge,train)
  simulate(false)
 }
 const edited=$('scenario').value!==scenario
 $('oneBridge').disabled=edited
 $('alsoL').disabled=edited
 $('oneBridge').textContent=!mode?'Load bridge example':mode.bridge?(closed?'Reopen bridge':'Remove closure'):'Close the bridge'
 $('oneBridge').onclick=()=>{
  if(!mode){$('plan').value=1;$('hour').value=8}
  switchCase(!mode?.bridge,mode?.train||false)
 }
 $('alsoL').checked=!!mode?.train
 $('lToggle').hidden=!mode
 $('alsoL').onchange=()=>switchCase(mode.bridge,!mode.train)
  $('riverTime').value=t
 $('riverTime').setAttribute('aria-valuetext',stamp(t))
 $('gate').textContent=stamp(t)+' / '+(closed?'CLOSED':'OPEN')
 $('riverFlow').textContent=fmt(link.used)+' crossings this hour · '+fmt(base)+' baseline'
 $('recovery').hidden=!events.length||!p
 $('recovery').textContent=next?'Jump to reopening':'Replay closure'
 $('recovery').onclick=()=>{ $('hour').value=next?next.end:events[0].start;draw() }
 const penalty=+$('penalty').value
 renderChoice(t,mode,penalty)
  const pin=frame.rows.find(r=>r.id===+$('district').value).pin
 const ref=runs[0].frames[t].rows.find(r=>r.id===+$('district').value).pin
 $('riverImpact').textContent=planNames[p]+' · '+(events.length&&p?fmt(displaced)+' baseline crossings displaced during closure':'72 h · '+fmt(runs[p].total.reroute)+' trips rerouted')
 $('riverPin').textContent='CD '+$('district').value+' · '+(pin?fmt(pin.mins)+' min '+pin.mode:'No car group admitted')+(ref?' vs '+fmt(ref.mins)+' min baseline':'')
 $('riverPlan').textContent=p===2?'Undo bus lanes':'Try bus lanes'
 $('riverPlan').onclick=()=>{$('plan').value=p===2?1:2;draw()}
 $('riverMap').onclick=()=>{ $('layer').focus({preventScroll:true});document.querySelector('article').scrollIntoView() }
 $('riverDemand').value=$('scale').value
 $('riverDemand').disabled=edited
 $('riverDemand').onchange=()=>{$('scale').value=$('riverDemand').value;simulate(false)}
 $('riverShare').onclick=()=>{
  $('riverURL').hidden=false
  $('riverURL').value=replayURL()
  $('riverURL').select()
 }
 if(!$('riverURL').hidden)$('riverURL').value=replayURL()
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

let sibling=null
const resolveDispatch=Decision.pairedDispatch()
function pairedRuns(scenario,scale){
 const {selected,alternate}=resolveDispatch(scenario,scale)
 sibling=alternate
 return selected
}
function renderChoice(t,mode,penalty){
 const result=Decision.contrast(runs,penalty)
 const verb=h=>Math.abs(h)<.5?'break even':(h<0?'save ':'add ')+fmt(Math.abs(h))+' passenger hours'
 const signed=n=>Math.round(n)===0?'0':(n>0?'+':'')+fmt(n)
 const active=mode?[mode.bridge?'Bridge closed 8 am to 2 pm':'',mode.train?'L closed until noon':''].filter(Boolean).join(' + ')||'No closures':'Custom scenario'
 $('laneLabel').textContent=active+' · 3 days vs no response'
 $('laneResult').textContent='Bus lanes '+verb(result.hours)
 $('laneResult').dataset.gain=String(result.hours<0)
 const alt=sibling&&Decision.contrast(sibling,penalty)
 const reversal=alt&&Math.sign(alt.hours)*Math.sign(result.hours)<0
 $('counter').textContent=(alt?(mode.train?'With the L running':'With the L suspended')+', lanes '+verb(alt.hours)+'. ':'')+
   (reversal?'With the L down, more riders need the extra transit seats. ':'')+'Truck delay here '+signed(result.freight)+' hours.'
 $('groupsCost').textContent='The model trades 15% of road capacity for 32% more transit capacity. Over three days, lanes change passenger waiting time by '+signed(result.waiting)+' hours, missed trips by '+signed(result.missed)+' and truck delays by '+signed(result.freight)+' hours. Passenger hours include detours, waiting, nine minutes per mode change and '+penalty+' hours per missed trip. The comparison excludes freight and the $'+fmt(result.cost)+' response. '+$('harm').textContent.split(' Citywide,')[0]
 const target=$('bottleneck')
 target.replaceChildren()
 if(!mode)return
 const explain=(dispatch,t,label)=>{
  const [before,after]=Decision.pathway(dispatch,t)
  const step=before.steps.findIndex(x=>x.mode==='rail'&&x.legs.every(l=>l.free>1e-8))
  const p=document.createElement('p'),title=document.createElement('b')
  title.textContent=label+' · '+stamp(t)+' · CD 301 to Midtown'
  p.append(title,document.createElement('br'))
  const a=before.steps[step],b=after.steps.find(x=>a&&x.mode===a.mode&&String(x.ids)===String(a.ids))
  if(a&&b){
   const leg=b.legs.find(l=>l.name===a.tight.name)
   p.append((step?'The L is blocked. ':'')+fmt(a.attempt)+' riders try '+a.ids.join(' → ')+'. ')
   if(a.ratio<1&&leg)p.append('The tightest link is '+a.tight.name+'. After earlier allocations, '+fmt(a.tight.requested)+' requests compete for '+fmt(a.tight.free)+' slots. Lanes leave '+fmt(leg.free)+' for '+fmt(leg.requested)+' requests. ')
   else if(a.ratio===1)p.append('This route already fits the group. ')
   p.append('Admitted on that route, '+fmt(a.served)+' → '+fmt(b.served)+'. ')
  }
  p.append('After all detours, '+fmt(before.remaining)+' → '+fmt(after.remaining)+' still unserved this hour.')
  target.append(p)
 }
 explain(runs,t,mode.train?'L suspension case':'L running')
 if(sibling)explain(sibling,t,mode.train?'L running':'L suspension case')
 if(t<8||t>=12){
  const note=document.createElement('p')
  note.textContent='The L suspension spans day one from 08:00 to noon. Scrub to 08:00 to see the detour.'
  target.prepend(note)
 }
}
for(let value=75;value<=130;value+=5)document.getElementById('riverDemand').add(new Option(value+'%',value))
