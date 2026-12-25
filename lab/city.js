const $=id=>document.getElementById(id)
const fmt=n=>Math.round(n).toLocaleString('en-US')
const stamp=t=>'D'+(1+Math.floor(t/24))+' · '+String(t%24).padStart(2,'0')+':00'
const cases=[$('scenario').value,'Severe storm in Queens at 6am for 10 hours and blackout in Brooklyn for 4 hours','Add 30000 homes in Queens and 50000 jobs in Midtown','Concert with 90000 fans in Bronx at 6pm for 3 hours and transit shutdown in Bronx for two hours','Power outage in Brooklyn and shut the L train']
const colors=['#255266','#258785','#56b992','#d9cd60','#ff944f','#ff5946']
let runs,scenario,report,timer,assumptionText
const map=$('map')
const pos=id=>districts.find(d=>d[0]===id).slice(1,3)
districts.forEach(([id,x,y,path])=>{
 $('district').add(new Option(City.names[Math.floor(id/100)]+' CD '+id,id))
 map.insertAdjacentHTML('beforeend','<path fill-rule="evenodd" id="d'+id+'" d="'+path+'"><title></title></path>')
 $('d'+id).onclick=()=>{$('district').value=id;draw()}
})
$('district').value=302
map.insertAdjacentHTML('beforeend','<g id="lines"></g>'+[[166,226,'MANHATTAN'],[407,52,'BRONX'],[324,432,'BROOKLYN'],[490,320,'QUEENS'],[35,530,'STATEN IS.']].map(([x,y,s])=>'<text x="'+x+'" y="'+y+'">'+s+'</text>').join(''))
const planNames=City.plans.map((name,i)=>i===1?"No response":name)
planNames.forEach((s,i)=>$('plan').add(new Option(s,i)))
$('plan').value=1
function draw(){
 const t=+$('hour').value,p=+$('plan').value,k=$('layer').value
 const {rows,links}=runs[p].frames[t]
 if(typeof crossing==='function')crossing(t,p)
 const peak={hours:6000,wait:5000,truckWait:500,jobs:600000,missed:4000,shift:5000,offline:100000,freight:500,trips:25000}[k]
 const metric=r=>k==='hours'?City.value(r,+$('penalty').value):r[k]
 $('time').textContent=stamp(t)
 $('key').innerHTML='0 '+colors.map(c=>'<span style="color:'+c+'">■</span>').join('')+' '+fmt(peak)
 rows.forEach((r,i)=>{
  const path=$('d'+r.id)
  path.setAttribute('fill',colors[peak?Math.min(5,Math.ceil(5*Math.sqrt(Math.max(0,metric(r))/peak))):0])
  path.classList.toggle('chosen',r.id===$('district').value*1)
  path.firstChild.textContent=$('district').options[i].text+' · '+fmt(metric(r))+' '+$('layer').selectedOptions[0].text
 })
 $('lines').innerHTML=Object.entries(links).map(([key,l])=>{
  const [a,b]=City.routes[key].slice(0,2).map(pos)
  return '<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke-width="'+(l.cap?1+3*l.used/l.cap:5)+'" class="'+(l.cap?'':'closed')+'"/>'+(l.cap?'':'<text x="'+(a[0]+b[0])/2+'" y="'+(a[1]+b[1])/2+'">×</text>')
 }).join('')
 const i=$('district').selectedIndex,r=rows[i],delta=metric(r)-metric(runs[0].frames[t].rows[i])
 $('change').textContent=fmt(metric(r))+' ('+(delta>0?'+':'')+fmt(delta)+' vs base)'
 $('local').textContent=fmt(r.served)+' of '+fmt(r.trips+r.carry)+' trips served · '+fmt(r.reroute)+' rerouted · '+fmt(r.wait)+' waiting · '+fmt(r.truckWait)+' trucks queued · '+fmt(r.off*100)+'% power loss'
 const zone=City.zones[i]
 if(rows.some(x=>x.jobTrips))$('local').textContent+=' · Jobs change trips leaving this district by '+fmt(r.jobTrips)+' ('+fmt(rows.reduce((s,x)=>s+x.jobTrips,0))+' across NYC). Workplaces here route to hub '+zone.jobHub+'.'
 $('od').textContent=fmt(zone.base)+' primary workers · '+zone.groups.map(g=>'CD '+g.dest+' '+(100*g.weight).toFixed(1)+'%').join(' · ')+'. Destination districts stand in for larger catchments.'
 const base=runs[0].frames[t].rows[i].pin
 $('route').textContent='Pinned commuter · '+(r.pin?r.pin.ids.join(' → ')+' · '+r.pin.mode+' · '+fmt(r.pin.mins)+' min':'No new car trip admitted')+(base?' (base '+fmt(base.mins)+' min)':'')+'. Largest admitted car-origin group to CD '+(r.id===302||r.id===105?101:105)+'.'
 const miles=+$('miles').value,{speed,minutes}=City.feeder(r.id,miles)
 $('bus').textContent=miles+' mi at '+speed+' mph adds '+minutes.toFixed(1)+' minutes.'+(r.pin?' Total '+(minutes+r.pin.mins).toFixed(1)+' min before waiting.':'')
 if(r.pin)$('lines').insertAdjacentHTML('beforeend','<polyline fill="none" stroke="#cbfb69" stroke-width="5" points="'+r.pin.ids.map(id=>pos(id).join(',')).join(' ')+'"/>')
 if(!$('url').hidden)$('url').value=replayURL()
 const v=runs[p].total
 $('impact').innerHTML='<small>'+planNames[p].toUpperCase()+' / ALL 72 HOURS</small><strong>'+fmt(v.reroute)+' rerouted</strong>'+fmt(v.missed)+' missed trips · '+fmt(City.value(v,+$('penalty').value)-City.value(runs[0].total,+$('penalty').value))+' extra passenger hours vs baseline'
 document.querySelectorAll('footer #settings table tbody tr').forEach((tr,i)=>{tr.classList.toggle('active',i===p);tr.querySelector('button').setAttribute('aria-pressed',i===p)})
}
function simulate(reset=true){
 scenario=$('scenario').value
 const {events,skipped}=City.parse(scenario)
 const scale=+$('scale').value/100
 $('pct').textContent=$('scale').value+'%'
 const assumptions=events.map(e=>({Bridge:'Brooklyn Bridge closed',L:'L train closed',transit:'Transit closed',storm:'Severe storm',power:'Power outage'}[e.kind]||fmt(e.amount)+' '+e.kind)+' · '+(e.id?(e.id===105?'Midtown proxy · ':'')+'CD '+e.id:City.names[e.b])+' · '+stamp(e.start)+' – '+(e.end===72?'end':stamp(e.end)))
 $('parsed').textContent=assumptionText=[...assumptions,...skipped.map(s=>'Unsupported, ignored — '+s),...(!events.length?['No events applied.']:[])].join('\n')
 if(reset)$('hour').value=events[0]?.start??8
 $('scale').disabled=false
 runs=typeof pairedRuns==='function'?pairedRuns(scenario,scale):City.compare(events,scale)
 if(typeof scoreDispatch==='function')scoreDispatch()
 rescore()
 function rescore(){
 const penalty=+$('penalty').value
 $('price').textContent=penalty+' h'
 const scores=runs.map(r=>({...r.total,hours:City.value(r.total,penalty)}))
 const delta=scores[2].hours-scores[1].hours
 const diffMiss=scores[2].missed-scores[1].missed
 const threshold=penalty-delta/diffMiss
 $('ranking').textContent='Bus lanes '+(delta<0?'save ':'add ')+fmt(Math.abs(delta))+' passenger hours compared with doing nothing. '+(threshold>0&&threshold<8?'The ranking switches at '+threshold.toFixed(2)+' hours per miss.':'No crossover within this penalty range.')+' Changing the penalty preserves every physical flow.'
 $('challenge').onclick=()=>{
  $('scenario').value=cases[4];$('scale').value=120;$('penalty').value=1;$('plan').value=2
  simulate()
  $('ranking').textContent+=' Now move the penalty to 3 h.'
 }

 const keys=['missed','hours','truckWait','freight','offline','shift','cost']
 document.querySelector('tbody').innerHTML=scores.map((total,i)=>'<tr><td><button>'+planNames[i]+'</button></td>'+keys.map(k=>'<td>'+fmt(total[k])+'</td>').join('')+'</tr>').join('')
 document.querySelectorAll('footer #settings table tbody button').forEach((button,i)=>button.onclick=()=>{$('plan').value=i;draw()})
 const best=k=>runs.slice(1).reduce((a,r,j)=>r.total[k]<runs[a].total[k]?j+1:a,1)
 const win=best('missed'),freight=best('freight')
 const diff=k=>runs[win].total[k]-runs[1].total[k]
 const advice=(win===1?'No tested response cuts missed trips.':planNames[win]+(win===2?' avoid ':' avoids ')+fmt(-diff('missed'))+' missed trips at $'+fmt(diff('cost'))+(Math.round(Math.abs(diff('freight')))?' with '+fmt(Math.abs(diff('freight')))+(diff('freight')>0?' more':' fewer')+' lost loads':' with no change in rounded lost loads')+' versus shock alone.')+' '+(freight===1?'No intervention improves freight service.':planNames[freight]+' minimizes unserved freight.')+' Ties favor the first listed option.'
 $('advice').textContent=advice

 $('answer').textContent=$('flipped').textContent=''
 for(const id of ['yes','no','reveal'])$(id).onclick=()=>{
  const verdict=id==='reveal'?'':(id==='yes')===(delta<0)?'Correct. ':'Check the totals. '
  $('answer').textContent=verdict+'Bus lanes '+(delta<0?'save ':'add ')+fmt(Math.abs(delta))+' passenger hours compared with doing nothing. The missed-trip ranking may differ.'
 }
 $('flip').onclick=async function search(){
  let flip=null
  const selected=Math.round(scale*100)
  const grid=Array.from({length:12},(_,i)=>75+i*5).filter(d=>d!==selected)
  for(const d of grid.sort((a,b)=>Math.abs(a-selected)-Math.abs(b-selected))){
   $('flipped').textContent='Checking '+d+'% demand…'
   await new Promise(r=>setTimeout(r,12))
   if($('flip').onclick!==search)return
   const change=City.value(City.run(events,2,d/100).total,penalty)-City.value(City.run(events,1,d/100).total,penalty)
   if((change<0)!==(delta<0)){flip={d,change};break}
  }
  $('flipped').textContent=flip?'Nearest reversal on the 5-point demand grid at '+flip.d+'%. Bus lanes '+(flip.change<0?'save ':'add ')+fmt(Math.abs(flip.change))+' passenger hours compared with doing nothing.':'No switch in whether bus lanes save passenger time at 75–130% in 5-point steps.'
 }
 const losses=City.zones.map(({id,b},i)=>{
  const count=p=>runs[p].frames.reduce((sum,f)=>sum+f.rows[i].truckWait,0)
  return {id,b,extra:count(2)-count(1)}
 }).sort((a,b)=>b.extra-a.extra)
 const worst=losses[0]
 const harm='Bus lanes cut road slots by 15% while trucks cannot switch to transit. '+(worst.extra>.5?City.names[worst.b]+' CD '+worst.id+' takes the largest increase, '+fmt(worst.extra)+' additional one-hour truck waits versus doing nothing.':'No district gains a full truck-hour of delay.')+' Citywide, bus lanes change missed trips by '+fmt(runs[2].total.missed-runs[1].total.missed)+'.'
 $('harm').textContent=harm
 const summary=assumptionText,percent=$('pct').textContent
 report=()=>['METROPOLIS / 72 HOUR CONSULTANT BRIEF','Illustrative model. No live feeds.\n',scenario,summary,'Travel demand '+percent,'Hours per miss '+penalty,$('ranking').textContent,advice,harm,'\nPlan | '+keys.join(' | '),...scores.map((total,i)=>[planNames[i],...keys.map(k=>fmt(total[k]))].join(' | ')),'\nSensitivity — missed trips at 90% and 110% of selected commuter demand',...planNames.slice(1).map((n,j)=>n+' '+[.9,1.1].map(x=>fmt(City.run(events,j+1,scale*x).total.missed)).join(' / ')),document.querySelector('#method').textContent,'Method and sources https://github.com/radalzubi/metropolis/blob/main/CITY.md'].join('\n')
 draw()
 }
 $('penalty').oninput=rescore
}
$('save').onclick=()=>{
 const a=document.createElement('a')
 a.download='Metropolis-brief.txt'
 a.href=URL.createObjectURL(new Blob([report()],{type:'text/plain'}))
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('run').onclick=()=>simulate()
$('scale').onchange=()=>simulate(false)
$('scale').oninput=()=>$('pct').textContent=$('scale').value+'%'
$('scenario').oninput=()=>{
 const dirty=$('scenario').value!==scenario
 $('parsed').textContent=dirty?'Run to apply edits. Results still use the last run.':assumptionText
 for(const id of ['oneBridge','alsoL','riverDemand','scale'])if($(id))$(id).disabled=dirty
}
;['hour','district','layer','plan','miles'].forEach(id=>$(id).oninput=draw)
document.querySelectorAll('#examples button').forEach((b,i)=>b.onclick=()=>{$('scenario').value=cases[i];simulate()})
$('play').onclick=()=>{
 if(timer){clearInterval(timer);timer=null;$('play').textContent='▶ Play'}
 else{timer=setInterval(()=>{$('hour').value=(+$('hour').value+1)%72;draw()},750);$('play').textContent='Ⅱ Pause'}
}
function replayURL(){
 const state=new URLSearchParams({scenario})
 for(const key of ['district','layer','hour','plan','scale','miles','penalty'])state.set(key,$(key).value)
 return location.href.split('#')[0]+'#'+state
}
$('share').onclick=()=>{
 $('url').value=replayURL()
 $('url').hidden=false
 $('url').select()
}
function restore(){
 const state=new URLSearchParams(location.hash.slice(1))
 if(state.has('scenario'))$('scenario').value=state.get('scenario').slice(0,600)
 for(const key of ['district','layer','hour','plan','scale','miles','penalty']){
  const v=state.get(key),input=$(key)
  if(v&&(!input.options||Array.from(input.options).some(o=>o.value===v)))input.value=v
 }
 simulate(!state.has('hour'))
}
window.onhashchange=()=>{if(location.hash.startsWith('#scenario='))restore()}
restore()
