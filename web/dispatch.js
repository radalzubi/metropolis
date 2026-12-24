'use strict';
const $=id=>document.getElementById(id), all=selector=>[...document.querySelectorAll(selector)];
const loops=['DUMBO','Atlantic Terminal'];
const fmt=t=>t==null?'Unserved':String(7+Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
const signed=n=>(n>0?'+':'')+n;
const nameOf=a=>a.loop? a.loop+' · '+fmt(a.depart):'Keep the spare';
const actionOf=a=>({loop:a.loop,depart:a.depart});
const fields=['capacity','delay','minutes','lead','seed','overrun','allow','driver','accessible'];
let forecast=null,locked=false,route=loops[0],depart=33,cut=15,focus='R021',mode='base',filter='all',t=32;
let running=false,frame,oldTime,slots=[],revision=0,ready=false;
async function call(path,payload){
  const response=await fetch('/api/'+path,{method:'POST',body:JSON.stringify(payload),
    headers:{'Content-Type':'application/json','X-Local':'1'}});
  const value=await response.json();
  if(!response.ok)throw Error(value.error||'Reload to reconnect.');
  return value
}
function config(){
  const rules={now:cut};
  for(const key of fields){
    const el=$(key);
    if(!el.checkValidity()||el.value==='')throw Error('Check the values in operating limits.');
    rules[key]=el.type==='number'?Number(el.value):el.type==='checkbox'?el.checked:el.value
  }
  const {seed,overrun}=rules;delete rules.seed;delete rules.overrun;
  return {rules,seed,overrun}
}
function warn(error){
  $('message').textContent=error.message+' Check the local server or settings, then try again.';
  $('message').hidden=false;
}
function setMode(next){
  mode=next;
  all('[data-mode]').forEach(b=>{b.disabled=!locked&&b.dataset.mode==='branch';b.setAttribute('aria-pressed',b.dataset.mode===mode)});
  draw()
}
function draw(){
  if(!forecast)return;
  const data=forecast[mode];
  const q=CityMap.draw($('map'),data,t,locked?focus:null,forecast.config.rules.capacity);
  if(!q)return;
  $('qd').textContent=q[0];$('qa').textContent=q[1];
  $('now').textContent=fmt(t);$('scrub').value=Math.floor(t);$('scrub').setAttribute('aria-valuetext',fmt(t));
  const event=data.trips.filter(p=>p.depart<=t).at(-1);
  $('event').textContent=event?fmt(event.depart)+' · '+event.loop+' · '+event.board.length+' boarded · '+event.left+' left':'First trips leave at 07:20';
  $('branch').disabled=t<15||t>=49||forecast.config.sample===true;
  $('branch').title='Fork regular service at '+fmt(t)+' · cut between 07:15 and 07:48'
}
function pause(){
  running=false;cancelAnimationFrame(frame);$('play').textContent='▶';$('play').setAttribute('aria-label','Play shift')
}
function run(){
  if(running){pause();return}
  if(t>=100)t=cut;
  oldTime=performance.now();running=true;$('play').textContent='Ⅱ';$('play').setAttribute('aria-label','Pause shift');
  function tick(stamp){
    if(!running)return;
    t=Math.min(100,t+Math.min(100,stamp-oldTime)/335);oldTime=stamp;draw();
    if(t>=100)pause();else frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
}
function choose(){
  if(!forecast)return;
  const allowed=forecast.options.filter(a=>a.loop);
  all('[data-route]').forEach(b=>{
    const key=b.dataset.route;
    b.disabled=!!key&&!allowed.some(a=>a.loop===key);
    b.setAttribute('aria-pressed',(route||'')===key)
  });
  slots=allowed.filter(a=>a.loop===route).map(a=>a.depart);
  if(route&&!slots.length){route=allowed[0]?.loop||null;choose();return}
  $('timing').hidden=!route;
  if(route){
    if(!slots.includes(depart))depart=slots.reduce((a,b)=>Math.abs(b-depart)<Math.abs(a-depart)?b:a,slots[0]);
    const index=slots.indexOf(depart);
    $('slot').max=slots.length-1;$('slot').value=index;$('clock').textContent=fmt(depart);
    $('slot').setAttribute('aria-valuetext',fmt(depart));$('prev').disabled=index===0;$('next').disabled=index===slots.length-1;
  }
  const rules=forecast.config.rules;
  const custom=rules.delay!==($('challenge').value==='quiet'?0:9)||rules.capacity!==($('challenge').value==='quiet'?100:22);
  if(custom)$('problem').textContent='Custom shift · '+rules.capacity+' seats per trip. An affected rider walks '+(rules.delay+3)+' minutes to the stop. Get as many people as possible to work by 08:00.';
  else $('problem').textContent=$('challenge').value==='quiet'?'The F is running. Every bus has 100 seats. Can an extra departure help anyone make the 08:00 shift?':'Imagine the F skips York St. You have one spare shuttle. Get as many of the 156 workers as possible to the Navy Yard by 08:00.';
  $('constraint').textContent=allowed.length?
    allowed.length+' feasible trips · '+rules.capacity+' seats'+(route?' · '+(route===loops[0]?19:23)+' min scheduled':' · no extra vehicle'):
    'No spare can run under these limits. You can keep it parked or change the constraints.';
  $('fork').textContent=fmt(cut)+'  /  DECISION'
}
function jump(id){$(id).scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
function showTab(tab,scroll=false){
  all('#review article').forEach(el=>el.hidden=el.id!==tab);
  all('[data-tab]').forEach(b=>{b.classList.toggle('selected',b.dataset.tab===tab);b.setAttribute('aria-pressed',b.dataset.tab===tab)});
  if(tab==='risk')Coverage.open(forecast);
  if(scroll)jump('review')
}
async function refresh(race=false,action=null,sample=null){
  pause();const rev=++revision;ready=false;$('race').disabled=true;$('message').hidden=true;
  try{
    const args=config();
    if(race)args.action=action||{loop:route,depart:route?depart:null};
    if(sample!=null){args.seed=sample;delete args.overrun}
    const result=await call(sample!=null?'sample':race?'race':'preview',args);
    if(rev!==revision)return;
    forecast=result;locked=race;ready=true;
    $('setup').hidden=race;$('outcome').hidden=!race;$('review').hidden=!race;
    if(race){
      route=result.user.loop;depart=result.user.depart||33;
      filter='all';focus=result.changes.harmed[0]||'R021';
      $('fork').textContent=sample==null?fmt(cut)+'  /  DECISION':((sample>=2300||sample>=1300&&sample<1400)?'SURGE':'HOLDOUT')+'  /  '+sample;
      if(!result.branch.riders[focus])focus=Object.keys(result.branch.riders)[0];
      t=Math.max(cut,(result.user.depart||32)-1);
      setMode('branch');score();story();log();risk();options();showTab('rider');
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)run();
      if(window.innerWidth<781)jump('outcome')
    }else{
      setMode('base');choose()
    }
  }catch(error){
    if(rev===revision){warn(error);if(!race){$('review').hidden=true;$('outcome').hidden=true;$('setup').hidden=false}}
  }finally{if(rev===revision)$('race').disabled=!ready}
}
function reset(quiet=false){
  for(const f of fields){
    const el=$(f);
    if(el.type==='checkbox')el.checked=true;else if(f==='allow')el.value='both';else el.value=el.defaultValue
  }
  $('challenge').value=quiet?'quiet':'york';
  if(quiet){$('delay').value=0;$('capacity').value=100}
  $('advanced').open=false;cut=15;t=32;route=loops[0];depart=33;refresh()
}
function score(){
  const {user:u,baseline:b,best:o,fixed:p,prospective:r}=forecast;
  const diff=u.on-b.on;
  const row=(txt,sub,a)=>'<div class="split row"><span>'+txt+'<small>'+sub+'</small></span><b>'+a.on+'</b></div>';
  const headline=(!diff&&!o.loop)?'No gain from a spare.':diff<0?'A costly detour.':u.on===o.on?'Top score.':u.on===p.on?'A tie with the planner.':u.on>p.on?'You beat the planner.':'Room to improve.';
  const storyLink=u.harmed?'Follow a newly late rider':u.depart===33&&u.loop===loops[0]&&forecast.branch.riders.R021?.arrive!=null&&forecast.branch.riders.R021.arrive<forecast.base.riders.R021.arrive?'How did R021 gain time?':'Compare rider timelines';
  $('outcome').innerHTML='<h1>'+headline+'</h1><div class="score">'+u.on+'<small> / '+Object.keys(forecast.branch.riders).length+' on time</small></div>'+
    '<p><b class="'+(diff<0?'loss':'win')+'">'+signed(diff)+' net</b> · '+u.saved+' newly on time · '+u.harmed+' newly late</p>'+
    row('Your call',nameOf(u),u)+row('Regular service','No spare',b)+row('Planner · trained on '+r.seeds.length+' shifts',nameOf(p),p)+
    row('Hindsight · full manifest',nameOf(o),o)+
    '<p class="detail">'+(forecast.config.sample?'Held replay · DUMBO '+signed(forecast.config.traffic[0])+' min · Atlantic '+signed(forecast.config.traffic[1])+' min · spare +'+forecast.config.overrun+' min. Change plan returns to the original challenge.':'These scores use the same shift. Only hindsight saw its outcome before picking.')+'</p>'+
    '<button class="primary" data-act="story">'+storyLink+' <span>↓</span></button>'+
    '<div class="actions"><button data-act="again">Change plan</button><button data-act="risk">Stress test</button>'+
    '<button data-act="export">Save replay</button></div><div class="actions">'+
    (forecast.options.some(x=>x.loop===loops[1]&&x.depart===39)?'<button data-act="detour">Try Atlantic 07:39</button>':'')+
    '<button data-act="quiet">Try challenge 02</button></div>'
}
function story(){
  const f=forecast, r=f.branch.riders[focus],b=f.base.riders[focus];
  const groups={all:'All riders',saved:'Newly on time',harmed:'Newly late',earlier:'Earlier, same status',later:'Later, same status',same:'Same arrival'};
  const people=Object.keys(f.branch.riders).sort();
  const set=filter==='all'?people:f.changes[filter].slice().sort();
  const tags=Object.entries(groups).map(([key,txt])=>{
    const n=key==='all'?people.length:f.changes[key].length;
    return '<option value="'+key+'" '+(key===filter?'selected':'')+(n?'':' disabled')+'>'+txt+' ('+n+')</option>'
  }).join('');
  function card(label,view,item){
    const trips=f[view].trips.filter(p=>p.loop===item.loop), boarded=trips.find(p=>p.id===item.trip);
    const skipped=trips.filter(p=>p.depart>=item.ready&&(!boarded||p.depart<item.depart));
    const moment=(txt,time)=>'<div class="split row"><span>'+txt+'</span>'+(time==null?'<b>—</b>':'<button class="plain" data-view="'+view+'" data-time="'+time+'">'+fmt(time)+'</button>')+'</div>';
    const ahead=item.pos-trips.filter(p=>p.depart<item.ready).reduce((n,p)=>n+p.board.length,0);
    return '<div class="story"><span class="tag">'+label+'</span><h3>'+fmt(item.arrive)+' · '+(item.on?'on time':'late')+'</h3>'+
      moment('Transfer · '+item.walk+' min walk',item.transfer)+moment('Joins queue · '+ahead+' ahead',item.ready)+
      skipped.map(p=>moment('Full · '+p.left+' left waiting',p.depart)).join('')+
      (boarded?moment((boarded.spare?'Spare':'Regular')+' · seat '+(boarded.board.indexOf(focus)+1),item.depart)+
      moment('Arrives at work',item.arrive):'<p>Still waiting after service ends.</p>')+'</div>'
  }
  const spare=f.branch.trips.find(p=>p.spare);
  const note=spare&&spare.loop===r.loop&&spare.depart<r.ready&&r.arrive!=null&&(b.arrive==null||b.arrive>r.arrive)?
    focus+' reached the stop '+(r.ready-spare.depart)+' min after the spare left. It took '+spare.board.length+' people out of the queue, freeing space on a later regular trip.':
    spare&&spare.id===r.trip&&b.on&&!r.on?'The spare came first, so '+focus+' boarded. Its longer run crossed the deadline. Waiting for the regular bus would have worked.':
    'Follow each event on the shared clock. '+(r.delay?'The missed stop adds '+r.delay+' minutes to this walk.':'This rider has a three-minute transfer.');
  $('rider').innerHTML='<div class="filter"><select id="group" aria-label="Filter riders">'+tags+'</select><select id="person" aria-label="Rider">'+set.map(id=>'<option '+(id===focus?'selected':'')+'>'+id+'</option>').join('')+'</select></div>'+
    '<h2>'+focus+' · '+r.loop+'</h2><p>'+note+'</p><div class="paired">'+card('Regular service','base',b)+card('Your shift','branch',r)+'</div><p class="detail">Select a time to see that event on the map. Ties in the queue follow the same seeded order in both worlds.</p>';
  $('group').onchange=e=>{filter=e.target.value;focus=filter==='all'?(f.branch.riders.R021?'R021':people[0]):f.changes[filter][0];story();draw();$('group').focus()};
  $('person').onchange=e=>{focus=e.target.value;story();draw();$('person').focus()}
}
const table=(head,rows)=>'<div class="scroll" tabindex="0"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function log(){
  $('fleet').innerHTML='<h2>Every seat, in boarding order.</h2><p>Trips on your shift. Select a departure to inspect its queue, then select a passenger.</p>'+
   table(['Departure','Route','Queue','Boarded','Left','Arrival'],forecast.branch.trips.map((p,i)=>[
    '<button data-trip="'+i+'">'+fmt(p.depart)+'</button>',p.loop+(p.spare?' +1':''),p.before,p.board.length+'/'+forecast.config.rules.capacity,p.left,fmt(p.arrive)]))+'<div id="manifest"></div>'
}
function risk(){
  const r=forecast.prospective;
  const panel=(name,trial)=>{
    const m=trial.means;
    return '<div><h3>'+name+'</h3><p>'+m.demand.toFixed(1)+' riders per shift on average. The fixed choice beat the equal-resource plan '+trial.wins+' times, tied '+trial.ties+' and lost '+trial.losses+'.</p>'+
    table(['Plan','Mean on time'],[['Regular',m.normal],['Simple',m.simple],['Frozen',m.fixed],['Hindsight',m.hindsight]])+
    '<p class="detail">Worse than regular on '+trial.lower_than_base+' of 32 shifts. Mean newly late '+m.harmed+'. Duty overrun on '+trial.late_shifts+' shifts.</p></div>'
  };
  $('risk').innerHTML='<section id="coverage" aria-label="Compare delay limits"></section><span class="tag">Paired test · Synthetic demand and traffic</span><h2>Does the plan travel?</h2><p>Training seeds 1000–1031 picked <b>'+nameOf(r.policy)+'</b>. The simple rule chooses the permitted DUMBO departure nearest 07:35, falling back to Atlantic, or parks if neither works. Here it picked <b>'+nameOf(r.heuristic)+'</b>.</p>'+
   '<div class="analytics">'+panel('Fresh shifts · 1100–1131',r.held)+panel('Surge · 1300–1331',r.shock)+'</div>'+
   '<p>Fresh shifts vary the number of riders and driving time. The surge adds 28 percentage points to the demand rates, 2 minutes to both routes and a 5–9 minute spare delay. Hindsight optimizes each shift separately.</p>'+
   '<h3>One more minute on the spare</h3><p>Your exact manifest. Only the spare’s total extra delay changes. A late departure can lose all its benefit at once.</p>'+
   table(['Delay','Yours','Frozen','Simple','DUMBO 07:41'],forecast.sensitivity.map(s=>['+'+s.extra+' min',s.yours,s.fixed,s.simple,s.nominal??'Infeasible']))+
   '<h3>Replay a stress case</h3><p>Worst outcomes first. Open the frozen choice on any of these shifts to follow the people behind the average.</p>'+
   table(['Shift','Riders','Regular','Frozen','Harmed','Hindsight'],[...r.held.rows,...r.shock.rows].sort((a,b)=>(a.fixed-a.normal)-(b.fixed-b.normal)||b.harmed-a.harmed).map(s=>[
      '<button data-sample="'+s.seed+'">'+(s.seed>=1300?'Surge ':'Fresh ')+s.seed+'</button>',s.demand,s.normal,s.fixed,s.harmed,s.hindsight]))+
   '<p class="detail">Recorded seeds, assumptions and individual outcomes are in Save replay.</p>'
}
function options(){
  $('plans').innerHTML='<h2>What else could have worked?</h2><p>Each row scores this same manifest. Select a row to replay its decision.</p>'+
    table(['Choice','On time','Saved','Harmed','Net'],forecast.options.map((a,i)=>({a,i})).sort((p,q)=>q.a.on-p.a.on||p.a.harmed-q.a.harmed).map(({a,i})=>[
    '<button data-plan="'+i+'">'+nameOf(a)+'</button>',a.on,a.saved,a.harmed,signed(a.on-forecast.baseline.on)]))
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn)return;
  const d=btn.dataset;
  if('route' in d){route=d.route||null;choose()}
  if('mode' in d)setMode(d.mode);
  if('tab' in d)showTab(d.tab);
  if('trip' in d){
    const trip=forecast.branch.trips[Number(d.trip)];
    pause();t=trip.depart;setMode('branch');
    $('manifest').innerHTML='<h3>'+trip.id+' · '+trip.board.length+' seats used</h3><div class="people">'+trip.board.map(id=>'<button data-person="'+id+'">'+id+'</button>').join('')+'</div>'+(trip.board.length?'':'No riders waiting.');
    jump('manifest')
  }
  if('person' in d){filter='all';focus=d.person;story();draw();showTab('rider',true)}
  if('time' in d){pause();t=Number(d.time);setMode(d.view);jump('map')}
  const sample=forecast?.config.sample?forecast.config.seed:null;
  if('panelSeed' in d){refresh(true,actionOf(forecast.options[Number(d.pick)]),Number(d.panelSeed));jump('fork')}
  if('sample' in d){refresh(true,actionOf(forecast.fixed),Number(d.sample));jump('fork')}
  if('plan' in d){refresh(true,actionOf(forecast.options[Number(d.plan)]),sample);jump('fork')}
  switch(d.act){
    case 'story':showTab('rider',true);break;
    case 'risk':showTab('risk',true);break;
    case 'again':refresh();break;
    case 'quiet':reset(true);break;
    case 'detour':refresh(true,{loop:loops[1],depart:39},sample);break;
    case 'export':{
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(forecast,null,2)],{type:'application/json'}));
      a.download='shift-'+forecast.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);break;
    }
  }
});
$('slot').oninput=e=>{depart=slots[+e.target.value];choose()};
$('prev').onclick=()=>{depart=slots[+$('slot').value-1];choose()};
$('next').onclick=()=>{depart=slots[+$('slot').value+1];choose()};
$('race').onclick=()=>{if(ready)refresh(true)};
$('reset').onclick=()=>reset();$('challenge').onchange=e=>reset(e.target.value==='quiet');
$('play').onclick=run;$('scrub').oninput=e=>{pause();t=+e.target.value;draw()};
$('branch').onclick=()=>{cut=Math.floor(t);refresh();jump('fork')};
$('about').onclick=$('source').onclick=()=>$('guide').showModal();$('close').onclick=()=>$('guide').close();
fields.forEach(k=>{$(k).onchange=()=>refresh()});
new ResizeObserver(draw).observe($('map'));document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
reset()
