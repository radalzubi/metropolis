// The view interpolates locations for illustration. Only Corridor determines
// whether a passenger is waiting, riding, walking or unable to finish.
const $=id=>document.getElementById(id)
const {fmt,noon}=Corridor
const feed=Timetable
const params=new URLSearchParams(location.hash.slice(1))
const savedCity=params.get('city')
if(savedCity?.startsWith('scenario=')){
 $('cityLink').href=$('back').href='index.html#'+savedCity
}
function restoreNumber(key,el){
 const n=Number(params.get(key))
 if(params.has(key)&&Number.isInteger(n)&&n>=+el.min&&n<=+el.max)el.value=n
}
restoreNumber('seats',$('seats'))
if([...$('limit').options].some(o=>o.value===params.get('limit')))$('limit').value=params.get('limit')
// Existing links always replay the at-home choice. The second experiment
// redirects exactly one person who is still on the platform at noon.
const standardWalk=18*60
const cutoff=feed.sched.M.find(([time])=>time>=noon+standardWalk)[0]-noon
let walkAtNoon=params.get('decision')==='noon'?standardWalk:null
if(walkAtNoon!==null&&['exact','miss'].includes(params.get('edge'))){
 walkAtNoon=cutoff+Number(params.get('edge')==='miss')
}
let reference
let choice=params.get('via')==='M'?'switch':'wait',runs,events,frame
const color={L:'#e8e5dc',M:'#ff945a',6:'#63dcac',walk:'#d4ff72'}
const count=n=>n.toLocaleString('en-US')
const duration=t=>Math.floor(t/60)+'m'+(t%60?' '+t%60+'s':'')
const project=([x,y])=>[x,3700-y]
const home=[3650,1020],work=[848,3515]
const first=line=>feed.routes[line][0],last=line=>feed.routes[line].at(-1)
function route(id,line,points,dash=false){
 const svg='<polyline id="'+id+'" points="'+points.map(p=>project(p).join(',')).join(' ')+'" stroke="'+color[line]+'" stroke-width="'+(dash?24:44)+'" '+(dash?'stroke-dasharray="38 42"':'')+'/>'
 $('paths').insertAdjacentHTML('beforeend',svg)
}
function label(point,text,x,y,anchor='start',zone=false){
 const [a,b]=project(point)
 $('names').insertAdjacentHTML('beforeend','<text x="'+(a+x)+'" y="'+(b+y)+'" text-anchor="'+anchor+'" class="'+(zone?'area':'')+'">'+text+'</text>')
}
$('shore').innerHTML=feed.shore.map(line=>'<polygon points="'+line.map(p=>project(p).join(',')).join(' ')+'" fill="url(#blocks)" stroke="#537487" stroke-width="9"/>').join('')
for(const line of ['L','M','6'])route('ride'+line,line,feed.routes[line])
for(const line of ['M','L'])route('walk'+line,'walk',[home,first(line)],true)
for(const line of ['L','6'])route('exit'+line,'walk',[last(line),work],true)
route('transferM','walk',[first('L'),first('M')],true)
route('transfer6','walk',[last('M'),first('6')],true)
$('paths').insertAdjacentHTML('beforeend','<polyline points="-20,3287 140,3450 477,3797 780,4100" stroke="#cca588" stroke-width="40"/>')
for(const [id,[name,x,y]] of Object.entries(feed.stops)){
 const [cx,cy]=project([x,y])
 $('names').insertAdjacentHTML('beforeend','<circle cx="'+cx+'" cy="'+cy+'" r="43" fill="#122131" stroke="white" stroke-width="17"/>')
}
label([120,220],'BROOKLYN BRIDGE',0,-60,'start',true)
label([750,1600],'MANHATTAN',0,0,'middle',true)
label([3430,1810],'BROOKLYN',0,0,'middle',true)
label(first('L'),'Bedford Av · L',0,-95,'middle')
label(first('M'),'Marcy Av · M',95,172,'middle')
label(first('6'),'Bleecker · 6',135,4)
label(last('M'),'Transfer',0,186,'middle')
label(home,'Home',-112,32,'end')
label(work,'Union Square · Work',140,59)
label([2140,900],'EAST RIVER',0,0,'middle',true)
const geo=$('geo')
function marker(rider,stage){
 let pos
 if(stage.kind==='home')pos=project(home)
 else if(stage.kind==='arrived')pos=project(work)
 else if(stage.kind==='queue')pos=project(first(stage.line))
 else if(stage.kind==='expired')pos=project(first(rider.log.at(-1).line))
 else{
  const path=$(stage.kind+stage.line)
  const point=path.getPointAtLength(path.getTotalLength()*stage.progress)
  pos=[point.x,point.y]
 }
 $('dot').setAttribute('transform','translate('+pos.join(' ')+')')
}
const caption={home:'At home',walk:'Walk to',transfer:'Transfer to',queue:'Wait for',ride:'Ride',exit:'Walk to work',arrived:'At work',expired:'Wait limit reached'}
function name(leg){
 return caption[leg.kind]+(['walk','queue','ride','transfer'].includes(leg.kind)?' '+leg.line:'')
}
function seek(t){
 $('clock').value=t
 display()
}
// Rebuild the departure snapshots only when the route or policy changes.
let snapshots,byLine
function drawLedger(run){
 byLine=new Map(['L','M','6'].map(line=>[line,Ledger.queues(run,line)]))
 snapshots=Ledger.departures(run,'L',noon)
 const bar=(type,count)=>'<i class="'+type+'" style="width:'+count/180*100+'%"></i>'
 $('departures').innerHTML=snapshots.slice(0,Math.max(8,snapshots.findIndex(row=>row.boards)+1)).map(row=>{
  const status=row.rank?'#'+row.rank+(row.boards?' boards':''):
    run.pin.expired<=row.time?'Timed out':run.pin.finish<=row.time?'Arrived':choice==='switch'?'Detour':'On trip'
  const values=[row.ready,row.places,row.boarded,row.left,row.exits,status]
  return '<tr><th scope="row">'+fmt(row.time)+'</th>'+values.map((v,i)=>'<td data-label="'+['Ready','Places','Board','Left','Out','854'][i]+'">'+v+'</td>').join('')+
   '<td aria-hidden="true"><div class="bars">'+bar('board',row.boarded)+bar('held',row.left)+bar('quit',row.exits)+(row.rank?'<em style="left:'+row.rank/180*100+'%"></em>':'')+'</div></td></tr>'
 }).join('')
}
function showTrain(run,stage,time){
 const r=run.pin
 const live=stage.kind==='queue'?Ledger.rank(byLine.get(stage.line),r.id,time):null
 if(live)$('location').textContent+=' · #'+live+' now'
 // Only preview a train reachable from the current queue. A future
 // transfer or a finished journey must never pick an unrelated service.
 const queue=stage.kind==='queue'?stage:r.log.find(e=>e.kind==='queue'&&e.from>=time)
 const train=queue&&run.services.find(t=>t.line===queue.line&&!t.closed&&t.departure>time&&
  t.departure>=queue.from&&t.departure<=queue.to)
 $('stamp').textContent=''
 $('load').textContent=''
 $('queueNote').textContent=''
 if(!train){
  $('stamp').textContent=queue?(r.expired===queue.to?'Wait ends before the next train':'Leave this queue at '+fmt(queue.to)):'No more departures for rider 854'
  return
 }
 const {line,departure,waiting,boarded,left}=train
 const place=Ledger.rank(byLine.get(line),r.id,departure,true)
 $('stamp').textContent='Before boarding · '+line+' · '+fmt(departure)
 $('load').textContent=waiting+' ready · '+boarded.length+' board · '+left+' still waiting'+(train.timedOut?' · '+train.timedOut+' expire at departure':'')
 $('queueNote').textContent='Rank at departure: '+place+'. '+(boarded.includes(r.id)?'Rider 854 boards.':'No place for rider 854.')
}
function display(){
 const time=+$('clock').value,run=runs[choice],r=run.pin
 const stage=Corridor.position(r,time)
 if(stage.kind==='ride'){
  const point=Corridor.track(Corridor.calls(stage.line,stage.from),time)
  stage.progress=point.progress
  $('station').textContent=point.station?
   'At '+point.station.name+' until '+fmt(point.station.leave):
   'Next · '+point.next.name+' '+fmt(point.next.arrival)
 }else $('station').textContent=''
 marker(r,stage)
 $('now').textContent=fmt(time)
 $('clock').setAttribute('aria-valuetext',fmt(time))
 $('location').textContent=name(stage)
 $('phase').textContent=(time<noon?'L suspended. ':'L reopened at noon. ')+(stage.kind==='queue'?'Waiting '+duration(time-stage.from)+'. ':stage.kind==='arrived'?'Arrived at '+fmt(r.finish)+'. ':stage.kind==='expired'?'No arrival is assumed. ':'')+(stage.to?'Next change at '+fmt(stage.to)+'.':'')
 showTrain(run,stage,time)
 $('steps').querySelectorAll('li').forEach((li,i)=>li.classList.toggle('current',r.log[i].from<=time&&time<r.log[i].to))
 const totals=Corridor.count(run,time)
 $('inventory').innerHTML=Object.entries(totals).map(([k,n])=>'<span>'+k+' · '+n+'</span>').join('')
 $('balance').textContent=count(Object.values(totals).reduce((a,b)=>a+b))+' people accounted for at '+fmt(time)+'.'
 $('bulletin').href='advice.html#trip='+encodeURIComponent(shareURL().split('#')[1])
 if(!$('link').hidden)$('link').value=shareURL()
}
function itinerary(){
 const r=runs[choice].pin
 events=[...new Set([r.start,noon,...r.log.map(e=>e.to),...runs.wait.services.filter(s=>s.line==='L'&&s.departure>=noon&&s.departure<=(r.finish??r.expired)).map(s=>s.departure)])].sort((a,b)=>a-b)
 const stopTimes=r.log.filter(e=>e.kind==='ride').flatMap(e=>
  Corridor.calls(e.line,e.from).flatMap(call=>[call.arrival,call.leave]))
 events=[...new Set([...events,...stopTimes])].sort((a,b)=>a-b)
 $('steps').replaceChildren()
 $('timeline').replaceChildren()
 for(const e of r.log){
  const item=document.createElement('li')
  item.innerHTML='<button>'+fmt(e.from)+'</button><b>'+name(e)+'</b><span>'+duration(e.to-e.from)+'</span>'
  item.firstChild.onclick=()=>{pause();seek(e.from)}
  if(e.kind==='ride'){
   const stops=Corridor.calls(e.line,e.from).slice(1,-1)
   const ribbon=document.createElement('div')
   ribbon.className='calls'
   ribbon.textContent=stops.map(stop=>stop.name+' '+fmt(stop.arrival)+
    (stop.arrival<stop.leave?' · '+(stop.leave-stop.arrival)+'s stop':'')).join(' → ')
   item.append(ribbon)
  }
  $('steps').append(item)
  const segment=document.createElement('div')
  segment.style.flexGrow=e.to-e.from
  segment.style.background=e.kind==='queue'?'#ff925d':e.kind==='ride'?'#8ed8ff':'#a4bc96'
  segment.title=name(e)+' · '+duration(e.to-e.from)
  $('timeline').append(segment)
 }
}
function renderSpillover(){
 const {services,changes,earlier,later,saved,failed,seconds}=Corridor.spillover(runs)
 const give=services.find(s=>s.line==='L'&&s.lost.includes(runs.wait.pin.id))
 const gains=give?.gained[0]
 const gain=changes.find(change=>change.id===gains)
 let handoff='You would time out before boarding the L. Switching frees no L place.'
 if(give){
  handoff='At '+fmt(give.time)+', '+(gains?'rider '+gains+' takes your place on the L.':'your L place goes unused.')
  if(gain&&gain.from!==undefined&&gain.to!==undefined){
   handoff+=' Their arrival moves from '+fmt(gain.from)+' to '+fmt(gain.to)+'.'
  }
 }
 $('handoff').textContent=handoff
 $('trade').textContent='Switching just your route makes '+earlier+' others earlier and '+later+' later. '+saved+' more finish and '+failed+' newly time out.'+
  (seconds?' Other riders who finish both times '+(seconds>0?'save ':'lose ')+duration(Math.abs(seconds))+' in total.':'')
 $('audit').textContent='Trace '+services.length+' changed departures'
 const ticket=ids=>ids.length?ids.map(id=>id===runs.wait.pin.id?'You':'#'+id).join(', '):'—'
 $('exchanges').innerHTML=services.map(({line,time,lost,gained})=>'<tr><th scope="row">'+line+' '+fmt(time)+'</th><td>'+ticket(lost)+'</td><td>'+ticket(gained)+'</td></tr>').join('')
}
function decisionTime(isM){
 const late=walkAtNoon!==null
 $('edition').textContent=late?'DECIDE AT NOON':'DECIDE AT HOME'
 $('intro').innerHTML=late?'By noon at Bedford you’ve waited <b>'+duration(noon-runs.wait.pin.log[0].to)+'</b>. Stay in line or walk to the M? Both trips have the same past.':
  'You leave home at <b>'+fmt(runs.wait.pin.start)+'</b>. Wait for the L or walk to Marcy Avenue for the M and 6. One simulated rider on a published weekday timetable.'
 $('when').textContent=late?'Decide at home instead':'What if you’ve already waited until noon?'
 $('margin').hidden=!late
 $('transferM').style.display=late?'':'none'
 $('walkM').style.display=late?'none':''
 $('walkL').classList.toggle('inactive',!late&&isM)
 $('transferM').classList.toggle('inactive',!isM)
 if(!late)return
 const departure=runs.switch.pin.log.find(e=>e.kind==='ride'&&e.line==='M').from
 const margin=cutoff-walkAtNoon
 $('window').textContent='Allow '+duration(walkAtNoon)+' to walk from Bedford to Marcy. '+
  (margin>0?'You have '+duration(margin)+' to spare. ':margin===0?'Exactly on time counts as boarding in this model. ':'One second late. You miss the '+fmt(noon+cutoff)+' train. ')+
  'Your M departs at '+fmt(departure)+'. The walk is synthetic.'
 $('edge').textContent=margin>0?'Arrive exactly at departure':margin===0?'Add one second to the walk':'Reset the walk to 18 min'
}
function render(){
 const isM=choice==='switch',run=runs[choice],r=run.pin
 for(const path of $('paths').querySelectorAll('polyline[id]'))path.classList.toggle('inactive',path.id.endsWith('L')===isM)
 $('rider').textContent='Trip '+r.id+' / '+(isM?'M → 6':'L direct')
 decisionTime(isM)
 drawLedger(run)
 $('outcome').textContent=r.finish?'At work by '+fmt(r.finish):'No train in time'
 $('arrivals').innerHTML=[['normal','L without closure'],['wait','Wait at Bedford'],['switch',walkAtNoon===null?'M and 6 from home':'M and 6 from noon']].map(([key,label])=>{
  const p=runs[key].pin
  return '<div class="arrival '+(key===choice?'chosen':'')+'"><span>'+label+'</span><b>'+(p.finish?fmt(p.finish):'Timed out')+'</b></div>'
 }).join('')
 $('choose').textContent=isM?'Wait at Bedford instead':(walkAtNoon===null?'Take the M and 6':'Leave the L at noon')
 const other=runs[isM?'wait':'switch'].pin
 const delta=r.finish-other.finish
 $('difference').textContent=(Number.isFinite(delta)?(delta?duration(Math.abs(delta))+(delta<0?' earlier':' later')+' than the other route. ':'A tie. '):'A timed-out trip has no arrival time. ')+duration(r.wait)+' waiting on platforms.'
 $('places').textContent=$('seats').value
 const ref=reference[choice],lost=run.expired-ref.expired
 const gain=ref.pin.finish-r.finish
 const patience=$('patience')
 if(+$('limit').value===90){
  patience.textContent='90 minutes per platform · '+run.expired+' timeouts. Rider 854 '+(r.finish?'arrives at '+fmt(r.finish):'times out')+'.'
 }else{
  patience.textContent=run.expired+' time out ('+Math.abs(lost)+(lost>=0?' more':' fewer')+' than at 90 min). '+(r.finish?'Rider 854 arrives at '+fmt(r.finish)+'. ':'')+
   (!Number.isFinite(gain)?'At least one arrival is missing.':gain===0?'Your arrival is unchanged.':'You arrive '+duration(Math.abs(gain))+(gain>0?' earlier.':' later.'))+
   (lost>0?' People who abandon the queue leave places for those behind them.':'')
 }
 renderSpillover()
 $('system').textContent=count(run.arrived)+' of '+count(run.riders.length)+' reach work. '+run.expired+' time out, versus '+runs.normal.expired+' without the suspension. One in three other affected riders detours. Each M has 12 spare places, each 6 has 8.'
 $('services').innerHTML=run.services.filter(s=>s.line==='L'&&s.departure>=noon&&s.departure<=+$('clock').max).map(t=>'<tr><td><button data-time="'+t.departure+'">'+fmt(t.departure)+'</button></td><td>'+t.waiting+'</td><td>'+t.boarded.length+'</td><td>'+t.left+'</td></tr>').join('')
 $('services').querySelectorAll('button').forEach(b=>b.onclick=()=>{pause();seek(+b.dataset.time)})
 itinerary()
 display()
}
// Use unrounded estimates here. Rounding people for dispatch should never
// silently change the share of estimated entries that this corridor covers.
function coverageNote(){
 const paired=feed.days.reduce((n,row)=>n+Number(row.n),0)/3
 const all=feed.coverage.reduce((n,row)=>n+row[2],0)/3
 const station=feed.coverage.reduce((n,row)=>n+row[3],0)/3
 const percent=(100*paired/all).toFixed(2)+'%'
 $('shareFill').style.width=percent
 $('scopeNote').textContent=percent+' of estimated Bedford trips end at Union Square. That’s '+count(Math.round(paired))+' of '+count(Math.round(all))+' across all destinations and directions. The green segment is the simulated cohort. Places are assumed left over for that cohort after other riders.'
 $('entries').textContent='MTA’s station series averages '+count(Math.round(station))+' entries in the same hours (08:00–15:00, Tuesday–Thursday, May 2024, weekdays weighted equally). These related sources check scale only. Neither identifies spare places on a train.'
}
coverageNote()
function matchDemand(){
 $('matchedDays').hidden=walkAtNoon===null
 if(walkAtNoon===null)return
 const slots=+$('seats').value,limit=+$('limit').value
 const outcomes=new Set()
 const arrival=t=>t===undefined?'Timeout':fmt(t)
 $('dayRows').innerHTML=['Tuesday','Wednesday','Thursday'].map(day=>{
  const test=Corridor.compareDay(day,{slots,limit,walkAtNoon})
  const left=test.wait.pin.finish,right=test.switch.pin.finish
  const winner=left===right?(left===undefined?'Neither finishes':'Tie'):
    (left??Infinity)<(right??Infinity)?'Stay':'Switch'
  outcomes.add(winner)
  const cell=(route,t)=>'<td'+(route===winner?' class="wins"':'')+'>'+arrival(t)+'</td>'
  return '<tr><th scope="row">'+day.slice(0,3)+'</th><td>'+count(test.wait.riders.length)+'</td>'+
   cell('Stay',left)+cell('Switch',right)+'</tr>'
 }).join('')
 $('dayVerdict').textContent=outcomes.size===1?[...outcomes][0]+' on all three profiles.':'The better route depends on weekday demand.'
 if(limit===90&&walkAtNoon===standardWalk&&slots!==17){
  $('dayVerdict').textContent+=' Try 17 places.'
 }
}
function calculate(){
 pause()
 reference=Corridor.compare({walkAtNoon,slots:+$('seats').value})
 runs=+$('limit').value===90?reference:Corridor.compare({walkAtNoon,slots:+$('seats').value,limit:+$('limit').value})
 matchDemand()
 $('clock').min=runs.wait.pin.start
 $('clock').max=Math.max(noon+300,...Object.values(runs).map(x=>x.pin.finish??x.pin.expired))
 render()
}
function shareURL(){
 const state=new URLSearchParams({time:$('clock').value,seats:$('seats').value,limit:$('limit').value,via:choice==='wait'?'L':'M'})
 if(walkAtNoon!==null){
  state.set('decision','noon')
  if(walkAtNoon!==standardWalk)state.set('edge',walkAtNoon===cutoff?'exact':'miss')
 }
 if(savedCity)state.set('city',savedCity)
 return location.href.split('#')[0]+'#'+state
}
function pause(){cancelAnimationFrame(frame);frame=null;$('play').textContent='Play'}
$('nextEvent').onclick=()=>{pause();seek(events.find(t=>t>+$('clock').value)??events[0])}
$('play').onclick=()=>{
 if(frame){pause();return}
 if($('clock').value===$('clock').max)seek(+$('clock').min)
 const from=+$('clock').value,start=performance.now()
 let last=0
 function step(now){
  if(now-last>65){seek(from+Math.floor((now-start)*.18));last=now}
  if($('clock').value===$('clock').max)pause()
  else frame=requestAnimationFrame(step)
 }
 $('play').textContent='Pause'
 frame=requestAnimationFrame(step)
}
$('choose').onclick=()=>{pause();choice=choice==='wait'?'switch':'wait';render()}
$('clock').oninput=()=>{pause();display()}
$('seats').oninput=calculate
$('limit').onchange=calculate
$('when').onclick=()=>{
 walkAtNoon=walkAtNoon===null?standardWalk:null
 choice='switch'
 calculate()
 seek(noon)
}
$('edge').onclick=()=>{
 walkAtNoon=walkAtNoon<cutoff?cutoff:walkAtNoon===cutoff?cutoff+1:standardWalk
 choice='switch'
 calculate()
 seek(noon+walkAtNoon)
}
$('reset').onclick=()=>{$('link').hidden=true;walkAtNoon=null;$('seats').value=14;$('limit').value=90;choice='wait';calculate();seek(noon)}
$('share').onclick=()=>{$('link').hidden=false;$('link').value=shareURL();$('link').select()}
calculate()
seek(noon)
restoreNumber('time',$('clock'))
display()

$('choose').disabled=false
$('dot').removeAttribute('visibility')
