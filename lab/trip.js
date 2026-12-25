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
let reference
let choice=params.get('via')==='M'?'switch':'wait',runs,events,frame
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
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
const finalBox=geo.getAttribute('viewBox').split(' ').map(Number)
if(!reduced.matches&&!params.has('time')){
 const start=performance.now()
 const origin=[-100,2900,1280,1053]
 function fly(now){
  const t=Math.min(1,(now-start)/1250),fraction=t*t*(3-2*t)
  geo.setAttribute('viewBox',origin.map((v,i)=>v+(finalBox[i]-v)*fraction).join(' '))
  if(t<1)requestAnimationFrame(fly)
 }
 requestAnimationFrame(fly)
}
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
function showTrain(train,rider){
 const {line,departure,waiting,boarded,left}=train
 const q=rider.log.find(e=>e.kind==='queue'&&e.line===line&&e.from<=departure&&e.to>=departure)
 const ahead=q?runs[choice].riders.filter(r=>r.log.some(e=>e.kind==='queue'&&e.line===line&&
  e.from<=departure&&e.to>=departure&&(e.from<q.from||e.from===q.from&&r.id<rider.id))).length:null
 $('stamp').textContent=(q?'Your platform · ':'Network · ')+line+' · '+fmt(departure)+(train.closed?' canceled':'')
 $('location').textContent=name(Corridor.position(rider,+$('clock').value))+(q&&+$('clock').value<departure?' · #'+(ahead+1)+' for '+boarded.length+' places':'')
 $('load').textContent=waiting+' ready · '+boarded.length+' board · '+left+' still waiting'+(train.timedOut?' · '+train.timedOut+' time out':'')
 $('queueDots').innerHTML=Array.from({length:waiting},(_,i)=>'<i class="'+(i===ahead?'mine':i<boarded.length?'seat':'')+'"></i>').join('')
 $('queueNote').textContent=(q?'At departure you’re number '+(ahead+1)+' in line. '+(boarded.includes(rider.id)?'You board. ':'You miss this departure. '):'')+'One dot per traveler. Green boards. Orange marks you.'
}
function display(){
 const time=+$('clock').value,run=runs[choice],r=run.pin
 const stage=Corridor.position(r,time)
 marker(r,stage)
 $('now').textContent=fmt(time)
 $('clock').setAttribute('aria-valuetext',fmt(time))
 $('location').textContent=name(stage)
 $('phase').textContent=(time<noon?'L suspended. ':'L reopened at noon. ')+(stage.kind==='queue'?'Waiting '+duration(time-stage.from)+'. ':stage.kind==='arrived'?'Arrived at '+fmt(r.finish)+'. ':stage.kind==='expired'?'No arrival is assumed. ':'')+(stage.to?'Next change at '+fmt(stage.to)+'.':'')
 const nextRide=r.log.find(leg=>leg.kind==='ride'&&leg.from>=time)
 const queueLine=stage.kind==='queue'?stage.line:nextRide?.line||'L'
 // Keep the first post-reopening train inspectable even if you take the M.
 const departing=run.services.find(t=>t.line===queueLine&&t.departure>=Math.max(time,queueLine==='L'?noon:0))
 if(departing)showTrain(departing,r)
 $('steps').querySelectorAll('li').forEach((li,i)=>li.classList.toggle('current',r.log[i].from<=time&&time<r.log[i].to))
 const totals=Corridor.count(run,time)
 $('inventory').innerHTML=Object.entries(totals).map(([k,n])=>'<span>'+k+' · '+n+'</span>').join('')
 $('balance').textContent=count(Object.values(totals).reduce((a,b)=>a+b))+' people accounted for at '+fmt(time)+'.'
 if(!$('link').hidden)$('link').value=shareURL()
}
function itinerary(){
 const r=runs[choice].pin
 events=[...new Set([r.start,noon,...r.log.map(e=>e.to),...runs.wait.services.filter(s=>s.line==='L'&&s.departure>=noon&&s.departure<=(r.finish??r.expired)).map(s=>s.departure)])].sort((a,b)=>a-b)
 $('steps').replaceChildren()
 $('timeline').replaceChildren()
 for(const e of r.log){
  const item=document.createElement('li')
  item.innerHTML='<button>'+fmt(e.from)+'</button><b>'+name(e)+'</b><span>'+duration(e.to-e.from)+'</span>'
  item.firstChild.onclick=()=>{pause();seek(e.from)}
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
function render(){
 const isM=choice==='switch',run=runs[choice],r=run.pin
 for(const path of $('paths').querySelectorAll('polyline[id]'))path.classList.toggle('inactive',path.id.endsWith('L')===isM)
 $('rider').textContent='Trip '+r.id+' / '+(isM?'M → 6':'L direct')
 $('homeTime').textContent=fmt(r.start)
 $('outcome').textContent=r.finish?'At work by '+fmt(r.finish):'No train in time'
 $('arrivals').innerHTML=[['normal','L without closure'],['wait','Wait at Bedford'],['switch','M and 6']].map(([key,label])=>{
  const p=runs[key].pin
  return '<div class="arrival '+(key===choice?'chosen':'')+'"><span>'+label+'</span><b>'+(p.finish?fmt(p.finish):'Timed out')+'</b></div>'
 }).join('')
 $('choose').textContent=isM?'Wait at Bedford instead →':'Take the M and 6 →'
 const other=runs[isM?'wait':'switch'].pin
 const delta=r.finish-other.finish
 $('difference').textContent=(Number.isFinite(delta)?(delta?duration(Math.abs(delta))+(delta<0?' earlier':' later')+' than the other route. ':'A tie. '):'A timed-out trip has no arrival time. ')+duration(r.wait)+' waiting on platforms.'
 $('places').textContent=$('seats').value
 const ref=reference[choice],lost=run.expired-ref.expired
 const gain=ref.pin.finish-r.finish
 const patience=$('patience')
 if(+$('limit').value===90){
  patience.textContent='Try a 30-minute wait limit. Does a shorter queue mean more people reach work?'
 }else{
  patience.textContent='Against a 90-minute limit at the same capacity, '+Math.abs(lost)+(lost>=0?' more':' fewer')+' time out. '+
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
function calculate(){
 pause()
 reference=Corridor.compare({slots:+$('seats').value})
 runs=+$('limit').value===90?reference:Corridor.compare({slots:+$('seats').value,limit:+$('limit').value})
 $('clock').min=runs.wait.pin.start
 $('clock').max=Math.max(noon+300,...Object.values(runs).map(x=>x.pin.finish??x.pin.expired))
 render()
}
function shareURL(){
 const state=new URLSearchParams({time:$('clock').value,seats:$('seats').value,limit:$('limit').value,via:choice==='wait'?'L':'M'})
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
$('reset').onclick=()=>{$('seats').value=14;$('limit').value=90;choice='wait';calculate();seek(noon)}
$('share').onclick=()=>{$('link').hidden=false;$('link').value=shareURL();$('link').select()}
calculate()
seek(noon)
restoreNumber('time',$('clock'))
display()

$('choose').disabled=false
$('dot').removeAttribute('visibility')
